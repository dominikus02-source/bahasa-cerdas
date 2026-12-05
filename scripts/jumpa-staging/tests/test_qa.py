"""Regression tests against misleading QA PASS reports; all data are fixtures."""

from __future__ import annotations

import copy
import hashlib
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from qa import LIMITS, MANUAL_GATES, evaluate, load_json, p95


def fixture(target: int = 50, scope: str = "fixture", start: int = 1_800_000_000_000) -> dict:
    ids = [f"participant-{i:03d}" for i in range(target)]
    run_id = f"fixture-{target}-{start}"
    result = {
        "schema_version": 1, "run_id": run_id, "scope": scope, "target": target,
        "scenario": "network-reconnect", "start_ms": start, "end_ms": start + 120_000,
        "expected_identities": ids,
        "manifest": {"interval_ms": 5_000, "steady_start_ms": start + 10_000,
                     "steady_end_ms": start + 110_000, "source_sha": "a" * 40,
                     "environment_id": "fixture-isolated-staging", "expected_host_ids": ["sfu-01"]},
        "metrics": [], "join": [], "reconnect": [],
        "checks": {name: {"status": "PASS", "reviewer": "fixture reviewer", "evidence": ["trace.txt"]}
                   for name in MANUAL_GATES},
    }
    for identity in ids:
        for index in range(20):
            result["metrics"].append({"run_id": run_id, "identity": identity,
                                      "timestamp_ms": start + 10_000 + index * 5_000,
                                      "loss_pct": 1, "jitter_ms": 30, "rtt_ms": 150})
        for name in ("join", "reconnect"):
            result[name].append({"run_id": run_id, "identity": identity,
                                 "attempt_id": f"{name}-{identity}", "timestamp_ms": start + 1_000,
                                 "success": True, "media_received": True, "fault_observed": True,
                                 "duration_ms": 1_000, "evidence": ["trace.txt"]})
    for index in range(20):
        result["metrics"].append({"run_id": run_id, "host_id": "sfu-01",
                                  "timestamp_ms": start + 10_000 + index * 5_000,
                                  "cpu_pct": 70, "ram_pct": 80, "tx_pct": 60})
    return result


class EvidenceTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.base = Path(self.temp.name)
        (self.base / "trace.txt").write_text("Explicit synthetic test evidence. Not a staging observation.\n")
        self.data = fixture()

    def tearDown(self):
        self.temp.cleanup()

    def evaluate(self, data=None, **kwargs):
        return evaluate(self.data if data is None else data, self.base, **kwargs)

    def test_nearest_rank_and_invalid_numbers(self):
        self.assertEqual(p95(list(range(1, 101))), 95)
        self.assertEqual(p95([1] * 19 + [9]), 1)
        for samples in ([], [None], [True], [float("nan")], [float("inf")], [-1], [10 ** 400]):
            with self.assertRaises(ValueError):
                p95(samples)

    def test_full_fixture_is_never_staging_pass(self):
        report = self.evaluate()
        self.assertEqual(report["status"], "LOCAL_ONLY")
        self.assertTrue(all(x["status"] == "PASS" for x in report["checks"].values()))
        self.data["scope"] = "local"
        self.assertEqual(self.evaluate()["status"], "LOCAL_ONLY")

    def test_complete_declared_staging_evidence_passes_at_inclusive_boundaries(self):
        # This is an evaluator fixture; changing the schema scope tests the branch,
        # not a statement that any live staging session was run.
        self.data["scope"] = "staging"
        report = self.evaluate()
        self.assertEqual(report["status"], "PASS")
        for key, value in LIMITS.items():
            self.assertEqual(report["checks"][key]["value"], value)

    def test_missing_data_cannot_pass(self):
        report = self.evaluate({"target": 50, "scope": "staging"})
        self.assertEqual(report["status"], "NOT_RUN")
        self.assertEqual(report["checks"]["loss_pct"]["status"], "NOT_RUN")
        self.assertEqual(self.evaluate([])["status"], "INVALID")

    def test_null_identity_manifest_is_invalid(self):
        self.data["expected_identities"] = None
        self.assertEqual(self.evaluate()["status"], "INVALID")

    def test_unobserved_plan_timestamps_are_not_run(self):
        self.data["start_ms"] = None
        self.data["end_ms"] = None
        self.data["manifest"]["steady_start_ms"] = None
        self.data["manifest"]["steady_end_ms"] = None
        self.assertEqual(self.evaluate()["status"], "NOT_RUN")

    def test_source_sha_requires_full_commit(self):
        self.data["manifest"]["source_sha"] = "4a306ee"
        self.assertEqual(self.evaluate()["checks"]["metadata"]["status"], "INVALID")

    def test_sdk_reconnect_does_not_replace_real_network_evidence(self):
        self.data["scenario"] = "sdk-full-reconnect"
        self.data["checks"].pop("network_reconnect")
        report = self.evaluate()
        self.assertEqual(report["checks"]["reconnect"]["status"], "PASS")
        self.assertEqual(report["checks"]["network_reconnect"]["status"], "NOT_RUN")
        self.assertEqual(report["status"], "NOT_RUN")

    def test_missing_whole_participant_is_not_hidden_by_large_pooled_sample_count(self):
        self.data["metrics"] = [x for x in self.data["metrics"] if x.get("identity") != "participant-000"]
        report = self.evaluate()
        self.assertEqual(report["checks"]["loss_pct"]["status"], "NOT_RUN")
        self.assertEqual(report["status"], "NOT_RUN")

    def test_missing_expected_host_blocks(self):
        self.data["manifest"]["expected_host_ids"].append("sfu-02")
        self.assertEqual(self.evaluate()["checks"]["cpu_pct"]["status"], "NOT_RUN")

    def test_duplicates_do_not_inflate_sample_count(self):
        self.data["metrics"].append(copy.deepcopy(self.data["metrics"][0]))
        self.assertEqual(self.evaluate()["checks"]["loss_pct"]["status"], "INVALID")

    def test_missing_and_invalid_sample_values_are_distinct(self):
        self.data["metrics"][0]["jitter_ms"] = None
        self.assertEqual(self.evaluate()["checks"]["jitter_ms"]["status"], "NOT_RUN")
        for value in (-1, float("nan"), float("inf"), True, "5", 101):
            self.data["metrics"][0]["loss_pct"] = value
            self.assertEqual(self.evaluate()["checks"]["loss_pct"]["status"], "INVALID")

    def test_sample_cannot_belong_to_another_run(self):
        self.data["metrics"][0]["run_id"] = "unrelated-run"
        self.assertEqual(self.evaluate()["status"], "INVALID")

    def test_outside_run_and_sparse_window_are_rejected(self):
        self.data["metrics"][0]["timestamp_ms"] = self.data["start_ms"] - 1
        self.assertEqual(self.evaluate()["status"], "INVALID")
        self.data = fixture()
        self.data["manifest"]["steady_end_ms"] += 5_000
        self.assertEqual(self.evaluate()["checks"]["cpu_pct"]["status"], "NOT_RUN")

    def test_large_gap_blocks_even_with_enough_samples(self):
        rows = [x for x in self.data["metrics"] if x.get("identity") == "participant-000"]
        # Twenty samples cover both ends, but most are crammed into the beginning.
        for i, row in enumerate(rows[:-1]):
            row["timestamp_ms"] = self.data["start_ms"] + 10_000 + i * 100
        self.assertEqual(self.evaluate()["checks"]["loss_pct"]["status"], "NOT_RUN")

    def test_ram_is_max_not_p95(self):
        self.data["metrics"][-1]["ram_pct"] = 81
        self.assertEqual(self.evaluate()["checks"]["ram_pct"]["value"], 81)
        self.assertEqual(self.evaluate()["checks"]["ram_pct"]["status"], "FAIL")

    def test_idle_hosts_cannot_hide_one_overloaded_sfu(self):
        original = [copy.deepcopy(x) for x in self.data["metrics"] if "host_id" in x]
        for row in self.data["metrics"]:
            if "host_id" in row:
                row["cpu_pct"] = 90
        for index in range(21):
            host = f"idle-sfu-{index}"
            self.data["manifest"]["expected_host_ids"].append(host)
            for row in original:
                self.data["metrics"].append({**row, "host_id": host, "cpu_pct": 5})
        gate = self.evaluate()["checks"]["cpu_pct"]
        self.assertEqual(gate["pooled_value"], 5)
        self.assertEqual(gate["value"], 90)
        self.assertEqual(gate["status"], "FAIL")

    def test_join_retries_stay_in_denominator(self):
        failed = copy.deepcopy(self.data["join"][0])
        failed.update(attempt_id="failed-first-attempt", success=False, media_received=False)
        self.data["join"].append(failed)
        gate = self.evaluate()["checks"]["join"]
        self.assertEqual(gate["attempt_count"], 51)
        self.assertEqual(gate["success_count"], 50)
        self.assertEqual(gate["status"], "FAIL")

    def test_exact_99_percent_passes(self):
        self.data = fixture(target=100)
        self.data["join"][0].update(success=False, media_received=False)
        gate = self.evaluate()["checks"]["join"]
        self.assertEqual(gate["value"], 99)
        self.assertEqual(gate["status"], "PASS")
        self.assertEqual(self.evaluate()["checks"]["progression"]["status"], "NOT_RUN")

    def test_connection_event_without_media_is_failure(self):
        self.data["join"][0]["media_received"] = False
        self.assertEqual(self.evaluate()["checks"]["join"]["status"], "FAIL")

    def test_reconnect_without_observed_fault_is_failure(self):
        self.data["reconnect"][0]["fault_observed"] = False
        self.assertEqual(self.evaluate()["checks"]["reconnect"]["status"], "FAIL")

    def test_duplicate_attempt_ids_are_invalid(self):
        self.data["join"][1]["attempt_id"] = self.data["join"][0]["attempt_id"]
        self.assertEqual(self.evaluate()["checks"]["join"]["status"], "INVALID")

    def test_missing_attempt_and_wrong_participant_are_distinct(self):
        self.data["reconnect"].pop()
        self.assertEqual(self.evaluate()["checks"]["reconnect"]["status"], "NOT_RUN")
        self.data["join"][0]["identity"] = "not-in-plan"
        self.assertEqual(self.evaluate()["checks"]["join"]["status"], "INVALID")

    def test_missing_reviewer_or_evidence_blocks_manual_gate(self):
        del self.data["checks"]["android"]["reviewer"]
        self.assertEqual(self.evaluate()["checks"]["android"]["status"], "NOT_RUN")
        self.data["checks"]["recording"]["evidence"] = ["missing.webm"]
        self.assertEqual(self.evaluate()["checks"]["recording"]["status"], "NOT_RUN")
        self.data["checks"]["recording"]["status"] = "FAIL"
        self.assertEqual(self.evaluate()["checks"]["recording"]["status"], "FAIL")

    def test_relative_evidence_path_cannot_escape(self):
        for path in ("../trace.txt", "/etc/passwd", "http://example.test/recording", "..\\trace.txt"):
            self.data["checks"]["recording"]["evidence"] = [path]
            self.assertNotEqual(self.evaluate()["checks"]["recording"]["status"], "PASS")

    def test_evidence_symlink_escape_is_invalid(self):
        (self.base / "outside.txt").symlink_to(Path(__file__).resolve())
        self.data["checks"]["recording"]["evidence"] = ["outside.txt"]
        self.assertEqual(self.evaluate()["checks"]["recording"]["status"], "INVALID")

    def test_duplicate_keys_and_nonstandard_json_numbers_are_rejected(self):
        path = self.base / "bad.json"
        for raw in ('{"a":1,"a":2}', '{"a":NaN}'):
            path.write_text(raw)
            with self.assertRaises(ValueError):
                load_json(path)

    def save_report_fixture(self, data, name, previous=None):
        evidence = self.base / f"{name}-evidence.json"
        evidence.write_text(json.dumps(data))
        report = evaluate(data, self.base, previous=previous)
        report["source"] = {"evidence_file": evidence.name,
                            "sha256": hashlib.sha256(evidence.read_bytes()).hexdigest()}
        if previous:
            report["previous_report"] = previous.name
        path = self.base / f"{name}-report.json"
        path.write_text(json.dumps(report))
        return path, evidence

    def test_forged_pass_without_original_evidence_does_not_unlock(self):
        self.data = fixture(target=100)
        previous = self.base / "previous.json"
        previous.write_text(json.dumps({"target": 50, "scope": "staging", "status": "PASS",
                                        "environment_id": self.data["manifest"]["environment_id"]}))
        self.assertEqual(self.evaluate(previous=previous)["checks"]["progression"]["status"], "NOT_RUN")

    def test_previous_stage_re_evaluation_and_150_chain(self):
        start = self.data["start_ms"]
        fifty = fixture(50, "staging", start)
        r50, _ = self.save_report_fixture(fifty, "50")
        hundred = fixture(100, "staging", start + 200_000)
        self.assertEqual(evaluate(hundred, self.base, previous=r50)["status"], "PASS")
        r100, _ = self.save_report_fixture(hundred, "100", r50)
        hundred_fifty = fixture(150, "staging", start + 400_000)
        self.assertEqual(evaluate(hundred_fifty, self.base, previous=r100)["status"], "PASS")
        r50.unlink()
        self.assertEqual(evaluate(hundred_fifty, self.base, previous=r100)["checks"]["progression"]["status"], "FAIL")

    def test_altered_prior_source_hash_is_invalid(self):
        prior = fixture(50, "staging")
        path, evidence = self.save_report_fixture(prior, "prior")
        evidence.write_text(evidence.read_text() + "\n")
        current = fixture(100, "staging", prior["end_ms"] + 1)
        self.assertEqual(evaluate(current, self.base, previous=path)["checks"]["progression"]["status"], "INVALID")

    def test_altered_prior_trace_file_is_invalid(self):
        prior = fixture(50, "staging")
        path, _ = self.save_report_fixture(prior, "prior")
        (self.base / "trace.txt").write_text("Changed raw evidence, while input JSON is unchanged.\n")
        current = fixture(100, "staging", prior["end_ms"] + 1)
        self.assertEqual(evaluate(current, self.base, previous=path)["checks"]["progression"]["status"], "INVALID")

    def test_prior_local_scope_or_other_environment_cannot_unlock(self):
        prior = fixture(50, "local")
        path, _ = self.save_report_fixture(prior, "prior")
        current = fixture(100, "staging", prior["end_ms"] + 1)
        self.assertEqual(evaluate(current, self.base, previous=path)["checks"]["progression"]["status"], "FAIL")
        prior["scope"] = "staging"
        path, _ = self.save_report_fixture(prior, "prior")
        current["manifest"]["environment_id"] = "different-hosts"
        self.assertEqual(evaluate(current, self.base, previous=path)["checks"]["progression"]["status"], "FAIL")

    def test_cli_output_and_nonzero_fixture_exit(self):
        evidence = self.base / "evidence.json"
        evidence.write_text(json.dumps(self.data))
        output, md = self.base / "report.json", self.base / "report.md"
        run = subprocess.run([sys.executable, str(Path(__file__).resolve().parents[1] / "qa.py"),
                              str(evidence), "--output", str(output), "--markdown", str(md)],
                             capture_output=True, text=True, check=False)
        self.assertEqual(run.returncode, 2, run.stderr)
        report = load_json(output)
        self.assertEqual(report["status"], "LOCAL_ONLY")
        self.assertEqual(report["source"]["sha256"], hashlib.sha256(evidence.read_bytes()).hexdigest())
        self.assertIn("LOCAL_ONLY", md.read_text())


if __name__ == "__main__":
    unittest.main()
