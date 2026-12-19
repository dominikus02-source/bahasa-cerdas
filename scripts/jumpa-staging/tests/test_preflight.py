import copy
import json
from pathlib import Path
import socket
import tempfile
import unittest
from preflight import make_plan, read_json, validate


class PreflightTests(unittest.TestCase):
    def setUp(self):
        self.config = json.loads((Path(__file__).parents[1] / "config/staging.example.json").read_text())

    def test_example_cannot_execute(self):
        result = validate(self.config, execute=True, resolver=lambda *a, **k: self.fail("placeholder must not be resolved"))
        self.assertEqual(result["status"], "BLOCKED")

    def test_dry_run_never_resolves(self):
        self.assertEqual(validate(self.config, resolver=lambda *a, **k: self.fail("network call"))["network_contact"], "none")

    def test_production_even_if_allowlisted(self):
        self.config["endpoints"]["livekit"] = "wss://jumpa.bahasacerdas.com"
        self.config["allowed_hosts"].append("jumpa.bahasacerdas.com")
        self.assertTrue(any("production" in x for x in validate(self.config)["errors"]))

    def test_database_credentials_not_allowed_in_plan(self):
        self.config["endpoints"]["database"] = "postgresql://user:secret@db.staging.example.invalid/db"
        errors = validate(self.config)["errors"]
        self.assertTrue(any("database" in x for x in errors))
        self.assertNotIn("secret", str(errors))

    def test_observed_production_auth_endpoint_denied(self):
        self.config['endpoints']['auth'] = 'https://api.bahasacerdas.com/auth/v1'
        self.config['allowed_hosts'].append('api.bahasacerdas.com')
        self.assertTrue(any('auth: target not allowed or is production' in x for x in validate(self.config)['errors']))

    def test_known_prod_ip_denied(self):
        self.config["allowed_ips"] = ["103.129.222.182"]
        self.assertIn("known production IP in allowed_ips", validate(self.config)["errors"])

    def execution_fixture(self, folder):
        config = copy.deepcopy(self.config)
        for name, endpoint in config['endpoints'].items():
            config['endpoints'][name] = endpoint.split('://')[0] + '://svc.staging.internal'
        config['allowed_hosts'] = ['svc.staging.internal']
        config['allowed_ips'] = ['192.0.2.20']
        for key, value in config['isolation'].items():
            if isinstance(value, bool):
                config['isolation'][key] = True
        config['isolation']['reviewer'] = 'fixture-reviewer'
        artifact = Path(folder) / 'isolation.md'
        artifact.write_text('Local fixture; not real isolation evidence')
        config['isolation']['evidence'] = str(artifact)
        return config

    def test_ipv4_mapped_production_literals_blocked_before_dns(self):
        with tempfile.TemporaryDirectory() as folder:
            for address in ('::ffff:103.129.222.182', '::ffff:6781:deb6'):
                config = self.execution_fixture(folder)
                config['allowed_hosts'] = [address]
                config['allowed_ips'] = [address]
                for role, endpoint in config['endpoints'].items():
                    config['endpoints'][role] = endpoint.split('://')[0] + '://[' + address + ']'
                result = validate(config, execute=True, resolver=lambda *a, **k: self.fail('blocked target must not be resolved'))
                self.assertEqual(result['status'], 'BLOCKED')
                self.assertIn('known production IP in allowed_ips', result['errors'])

    def test_dns_mapped_production_ip_blocked(self):
        with tempfile.TemporaryDirectory() as folder:
            config = self.execution_fixture(folder)
            resolver = lambda *a, **k: [(socket.AF_INET6, socket.SOCK_STREAM, 6, '', ('::ffff:103.129.222.182', 443, 0, 0))]
            self.assertEqual(validate(config, execute=True, resolver=resolver)['status'], 'BLOCKED')

    def test_equivalent_nonproduction_ip_forms_match(self):
        with tempfile.TemporaryDirectory() as folder:
            config = self.execution_fixture(folder)
            resolver = lambda *a, **k: [(socket.AF_INET6, socket.SOCK_STREAM, 6, '', ('::ffff:192.0.2.20', 443, 0, 0))]
            result = validate(config, execute=True, resolver=resolver)
            self.assertEqual(result['status'], 'READY_FOR_EXPLICIT_EXECUTION')
            self.assertEqual(result['resolved']['livekit'], ['192.0.2.20'])

    def test_malformed_configuration_types_block_cleanly(self):
        cases = [('allowed_ips', None), ('allowed_ips', True), ('allowed_ips', {}), ('allowed_ips', '192.0.2.20'), ('allowed_ips', [True]), ('allowed_ips', [123]), ('isolation', None), ('isolation', []), ('isolation', True), ('endpoints', []), ('allowed_hosts', None)]
        for key, value in cases:
            config = copy.deepcopy(self.config)
            config[key] = value
            self.assertEqual(validate(config)['status'], 'BLOCKED', (key, value))
        self.config['endpoints']['livekit'] = ['invalid']
        self.assertEqual(validate(self.config)['status'], 'BLOCKED')

    def test_invalid_port_is_rejected_in_plan(self):
        self.config['endpoints']['livekit'] = 'wss://media.staging.example.invalid:abc'
        result = validate(self.config, resolver=lambda *a, **k: self.fail('planning must not resolve'))
        self.assertEqual(result['status'], 'BLOCKED')
        self.assertTrue(any('livekit:' in error for error in result['errors']))

    def test_duplicate_config_keys_rejected(self):
        with tempfile.TemporaryDirectory() as folder:
            config = Path(folder) / 'config.json'
            config.write_text('{"environment":"production","environment":"staging"}')
            with self.assertRaises(ValueError):
                read_json(config)

    def test_unknown_dependency_cannot_be_omitted(self):
        del self.config["endpoints"]["auth"]
        self.assertTrue(any("endpoints" in x for x in validate(self.config)["errors"]))

    def test_profiles_keep_audio_camera_overlap(self):
        for n in (50, 100, 150):
            p = make_plan(n, start_ms=1_800_000_000_000)
            w = p["workload"]
            self.assertEqual(w["audio_including_camera"] + w["subscribe_only"], n)
            self.assertEqual(len(set(p["expected_identities"])), n)
            self.assertTrue(all(c["status"] == "NOT_RUN" for c in p["checks"].values()))

    def test_invalid_plan_values(self):
        for kwargs in ({"target": True}, {"target": 60}, {"run_id": "../../prod"}, {"interval_s": float("nan")}, {"duration_s": 10}):
            with self.assertRaises(ValueError):
                make_plan(**kwargs)


if __name__ == "__main__":
    unittest.main()
