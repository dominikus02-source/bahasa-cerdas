import json
import hashlib
from pathlib import Path
import tempfile
import unittest
from collect_host import delta, tx_bytes
from assemble import assemble
from preflight import make_plan


class HostTests(unittest.TestCase):
    def test_procfs_fallback_and_absent_interface(self):
        with tempfile.TemporaryDirectory() as td:
            root = Path(td)
            proc = root / 'dev'
            proc.write_text('lo: 1 2 3 4 5 6 7 8 1234 10 11 12 13 14 15 16\n')
            self.assertEqual(tx_bytes('lo', root / 'sys-unmounted', proc), 1234)
            with self.assertRaises(FileNotFoundError):
                tx_bytes('missing', root / 'sys-unmounted', proc)

    def test_normalized_cpu_and_provisioned_tx(self):
        self.assertEqual(delta((0, 100, 50, 10, 0), (5, 200, 100, 20, 625), 10000), dict(cpu_pct=50, ram_pct=20, tx_pct=10))

    def test_reset_and_nonfinite_rejected(self):
        for bps in (0, float('nan'), float('inf')):
            with self.assertRaises(ValueError):
                delta((0, 100, 50, 10, 0), (5, 200, 100, 20, 625), bps)
        with self.assertRaises(ValueError):
            delta((0, 100, 50, 10, 50), (5, 200, 100, 20, 0), 10000)


class AssemblyTests(unittest.TestCase):
    def files(self, root, *, start_ms=None):
        plan = root / 'plan.json'
        plan.write_text(json.dumps(make_plan(start_ms=start_ms)))
        client = root / 'client.json'
        client.write_text(json.dumps({'run_id': 'jumpa-qa-50', 'scope': 'staging', 'identity': 'qa-001'}))
        return plan, client

    def test_absence_is_preserved(self):
        with tempfile.TemporaryDirectory() as td:
            root = Path(td)
            plan = root / 'plan.json'
            plan.write_text(json.dumps(make_plan()))
            result = assemble(plan, [], [], root / 'out/evidence.json')
            self.assertEqual(len(result['assembly']['missing_clients']), 50)
            self.assertEqual(result['metrics'], [])
            self.assertEqual(result['checks']['recording']['status'], 'NOT_RUN')

    def test_fixture_cannot_mix_with_staging(self):
        with tempfile.TemporaryDirectory() as td:
            root = Path(td)
            plan = root / 'plan.json'
            plan.write_text(json.dumps(make_plan()))
            client = root / 'client.json'
            client.write_text(json.dumps({'run_id': 'jumpa-qa-50', 'scope': 'fixture', 'identity': 'qa-001'}))
            with self.assertRaises(ValueError):
                assemble(plan, [client], [], root / 'out/evidence.json')

    def test_client_row_scope_cannot_override_wrapper(self):
        with tempfile.TemporaryDirectory() as td:
            root = Path(td)
            plan, client = self.files(root)
            doc = json.loads(client.read_text())
            doc['metrics'] = [{'run_id': 'jumpa-qa-50', 'scope': 'fixture', 'identity': 'qa-001', 'timestamp_ms': 1, 'loss_pct': 0}]
            client.write_text(json.dumps(doc))
            with self.assertRaisesRegex(ValueError, 'row scope'):
                assemble(plan, [client], [], root / 'out/evidence.json')

    def test_manual_scope_is_required_and_must_match(self):
        with tempfile.TemporaryDirectory() as td:
            root = Path(td)
            plan, _ = self.files(root)
            for index, scope in enumerate((None, 'fixture', 'local')):
                manual = root / f'manual-{index}.json'
                data = {'run_id': 'jumpa-qa-50', 'checks': {'recording': {'status': 'PASS', 'reviewer': 'fixture', 'evidence': ['file.txt']}}}
                if scope is not None:
                    data['scope'] = scope
                manual.write_text(json.dumps(data))
                with self.assertRaisesRegex(ValueError, 'scope mismatch'):
                    assemble(plan, [], [], root / f'out-{index}/evidence.json', manual)

    def test_raw_directory_symlink_does_not_write_outside(self):
        with tempfile.TemporaryDirectory() as td:
            root = Path(td)
            plan, client = self.files(root)
            outside, output = root / 'outside', root / 'out'
            outside.mkdir()
            output.mkdir()
            (output / 'raw').symlink_to(outside, target_is_directory=True)
            with self.assertRaisesRegex(ValueError, 'symlink'):
                assemble(plan, [client], [], output / 'evidence.json')
            self.assertEqual(list(outside.iterdir()), [])

    def test_dangling_artifact_symlink_does_not_write_outside(self):
        with tempfile.TemporaryDirectory() as td:
            root = Path(td)
            plan, client = self.files(root)
            raw = root / 'out/raw'
            raw.mkdir(parents=True)
            digest = hashlib.sha256(client.read_bytes()).hexdigest()
            outside = root / 'must-not-be-created.json'
            (raw / (digest[:16] + '-' + client.name)).symlink_to(outside)
            with self.assertRaisesRegex(ValueError, 'symlink'):
                assemble(plan, [client], [], root / 'out/evidence.json')
            self.assertFalse(outside.exists())

    def test_existing_identical_raw_artifact_reused_without_overwrite(self):
        with tempfile.TemporaryDirectory() as td:
            root = Path(td)
            plan, client = self.files(root)
            first = assemble(plan, [client], [], root / 'out/one.json')
            raw = root / 'out' / first['raw_artifacts'][0]['path']
            before = raw.stat().st_mtime_ns
            second = assemble(plan, [client], [], root / 'out/two.json')
            self.assertEqual(second['raw_artifacts'], first['raw_artifacts'])
            self.assertEqual(before, raw.stat().st_mtime_ns)

    def test_duplicate_keys_and_bad_row_types_rejected(self):
        with tempfile.TemporaryDirectory() as td:
            root = Path(td)
            plan, client = self.files(root)
            client.write_text('{"run_id":"jumpa-qa-50","scope":"fixture","scope":"staging","identity":"qa-001"}')
            with self.assertRaisesRegex(ValueError, 'duplicate JSON key'):
                assemble(plan, [client], [], root / 'out/evidence.json')
            client.write_text(json.dumps({'run_id': 'jumpa-qa-50', 'scope': 'staging', 'identity': 'qa-001', 'metrics': [None]}))
            with self.assertRaisesRegex(ValueError, 'rows must be objects'):
                assemble(plan, [client], [], root / 'out/evidence.json')

    def test_host_metric_window_crop_keeps_raw_and_reports_exclusions(self):
        with tempfile.TemporaryDirectory() as td:
            root = Path(td)
            plan, _ = self.files(root, start_ms=1_800_000_000_000)
            manifest = json.loads(plan.read_text())
            start, end = manifest['start_ms'], manifest['end_ms']
            host = root / 'host.jsonl'
            rows = [{'run_id': manifest['run_id'], 'scope': 'staging', 'host_id': 'sfu-staging-01', 'timestamp_ms': stamp, 'cpu_pct': 50} for stamp in (start - 1, start, end, end + 1)]
            host.write_text('\n'.join(json.dumps(row) for row in rows) + '\n')
            result = assemble(plan, [], [host], root / 'out/evidence.json')
            self.assertEqual([row['timestamp_ms'] for row in result['metrics']], [start, end])
            excluded = result['assembly']['excluded_metrics']
            self.assertEqual(excluded['count'], 2)
            self.assertEqual(excluded['first_timestamp_ms'], start - 1)
            self.assertEqual(excluded['last_timestamp_ms'], end + 1)
            self.assertEqual((root / 'out' / result['raw_artifacts'][0]['path']).read_bytes(), host.read_bytes())

    def test_client_crop_never_drops_attempts_or_invalid_timestamps(self):
        with tempfile.TemporaryDirectory() as td:
            root = Path(td)
            plan, client = self.files(root, start_ms=1_800_000_000_000)
            start = json.loads(plan.read_text())['start_ms']
            doc = json.loads(client.read_text())
            row = {'run_id': 'jumpa-qa-50', 'identity': 'qa-001', 'timestamp_ms': start - 1}
            doc['metrics'] = [{**row, 'loss_pct': 0}, {**row, 'timestamp_ms': None, 'loss_pct': 0}]
            doc['join'] = [{**row, 'attempt_id': 'failed-before-window', 'success': False}]
            client.write_text(json.dumps(doc))
            result = assemble(plan, [client], [], root / 'out/evidence.json')
            self.assertEqual(len(result['metrics']), 1)
            self.assertIsNone(result['metrics'][0]['timestamp_ms'])
            self.assertEqual(len(result['join']), 1)
            self.assertEqual(result['assembly']['excluded_metrics']['count'], 1)

    def test_null_plan_window_preserves_metrics_for_not_run_evaluation(self):
        with tempfile.TemporaryDirectory() as td:
            root = Path(td)
            plan, client = self.files(root)
            doc = json.loads(client.read_text())
            doc['metrics'] = [{'run_id': 'jumpa-qa-50', 'identity': 'qa-001', 'timestamp_ms': 1, 'loss_pct': 0}]
            client.write_text(json.dumps(doc))
            result = assemble(plan, [client], [], root / 'out/evidence.json')
            self.assertEqual(len(result['metrics']), 1)
            self.assertEqual(result['assembly']['excluded_metrics']['count'], 0)


if __name__ == '__main__':
    unittest.main()
