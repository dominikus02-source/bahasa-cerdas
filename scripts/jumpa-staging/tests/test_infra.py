"""Local infrastructure rendering tests. No Docker, DNS, or deployment."""
import copy
import json
from pathlib import Path
import stat
import tempfile
import unittest
from unittest.mock import patch

from render_infra import render_infrastructure


class InfraTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.root = Path(self.temp.name)
        self.config = json.loads((Path(__file__).resolve().parents[1] / 'config/staging.example.json').read_text())
        self.config['allowed_ips'] = ['192.0.2.10', '192.0.2.11']
        for key in self.config['isolation']:
            if isinstance(self.config['isolation'][key], bool):
                self.config['isolation'][key] = True
        self.config['isolation']['reviewer'] = 'fixture only'
        self.config['isolation']['evidence'] = 'fixture-isolation.txt'
        tls = self.root / 'tls'
        tls.mkdir()
        (tls / 'fullchain.pem').write_text('Fixture presence check; not a real TLS certificate.\n')
        (tls / 'privkey.pem').write_text('Fixture only; not a real private key.\n')
        self.settings = {'node_ip': '192.0.2.10', 'bind_ip': '192.0.2.10', 'turn_bind_ip': '192.0.2.10',
                         'turn_tls_directory': str(tls), 'redis_image': 'redis@sha256:' + 'a' * 64,
                         'egress_image': 'livekit/egress@sha256:' + 'b' * 64}
        self.env = {'JUMPA_QA_LIVEKIT_API_KEY': 'qa_fixture_key',
                    'JUMPA_QA_LIVEKIT_API_SECRET': 'a' * 40,
                    'JUMPA_QA_REDIS_PASSWORD': 'b' * 40}
        self.output = self.root / 'rendered'

    def tearDown(self):
        self.temp.cleanup()

    def render(self):
        return render_infrastructure(self.config, self.settings, self.output, environ=self.env)

    def test_render_is_local_private_and_structurally_isolated(self):
        with patch('socket.getaddrinfo', side_effect=AssertionError('No DNS allowed')):
            result = self.render()
        self.assertEqual(result['status'], 'RENDERED_NOT_DEPLOYED')
        self.assertEqual(result['network_contact'], 'none')
        self.assertEqual(result['services_provisioned'], [])
        self.assertFalse(result['docker_started'])
        compose = json.loads((self.output / 'compose.json').read_text())
        self.assertEqual(compose['name'], 'jumpa-qa-jumpa-staging')
        self.assertEqual(set(compose['services']), {'livekit', 'redis', 'egress'})
        self.assertEqual(compose['services']['livekit']['image'], 'livekit/livekit-server:v1.13.10')
        self.assertTrue(compose['networks']['control']['internal'])
        self.assertNotIn('ports', compose['services']['redis'])
        self.assertNotIn('ports', compose['services']['egress'])
        api = next(p for p in compose['services']['livekit']['ports'] if isinstance(p, dict) and p['target'] == 7880)
        self.assertEqual(api['host_ip'], '127.0.0.1')
        for volume in compose['volumes'].values():
            self.assertNotIn('external', volume)
            self.assertTrue(Path(volume['driver_opts']['device']).is_relative_to(self.output))
        for file in self.output.rglob('*'):
            expected = 0o700 if file.is_dir() else 0o600
            self.assertEqual(stat.S_IMODE(file.stat().st_mode), expected)
        livekit = json.loads((self.output / 'runtime/livekit.yaml').read_text())
        egress = json.loads((self.output / 'runtime/egress.yaml').read_text())
        self.assertEqual(livekit['turn']['domain'], 'turn.staging.example.invalid')
        self.assertEqual(livekit['turn']['tls_port'], 5349)
        self.assertEqual(livekit['redis'], egress['redis'])
        self.assertFalse(egress['insecure'])
        self.assertEqual(egress['ws_url'], self.config['endpoints']['livekit'])
        self.assertNotIn(self.env['JUMPA_QA_LIVEKIT_API_SECRET'], json.dumps(result))

    def test_turn_port_must_match_declared_endpoint(self):
        self.config['endpoints']['turn'] = 'turns://turn.staging.example.invalid:443'
        with self.assertRaisesRegex(ValueError, 'separate bind IP'):
            self.render()
        self.settings['turn_bind_ip'] = '192.0.2.11'
        result = self.render()
        self.assertEqual(result['turn_tls_port'], 443)
        compose = json.loads((self.output / 'compose.json').read_text())
        port = next(p for p in compose['services']['livekit']['ports'] if isinstance(p, dict) and p['target'] == 443)
        self.assertEqual(port['host_ip'], '192.0.2.11')
        self.assertEqual(port['published'], '443')

    def test_production_and_mapped_production_ips_rejected(self):
        for ip in ('103.129.222.182', '::ffff:103.129.222.182', '103.146.202.77'):
            self.settings['node_ip'] = ip
            self.config['allowed_ips'] = ['192.0.2.10', ip]
            with self.assertRaises(ValueError):
                self.render()
            self.assertFalse(self.output.exists())

    def test_wildcard_loopback_and_unapproved_bind_rejected(self):
        for ip in ('0.0.0.0', '::', '127.0.0.1', '192.0.2.200'):
            self.settings['bind_ip'] = ip
            with self.assertRaises(ValueError):
                self.render()
            self.assertFalse(self.output.exists())

    def test_missing_secret_never_falls_back_to_production_env(self):
        self.env = {'LIVEKIT_API_KEY': 'ignored', 'LIVEKIT_API_SECRET': 'x' * 50, 'REDIS_PASSWORD': 'y' * 50}
        with self.assertRaisesRegex(ValueError, 'JUMPA_QA_LIVEKIT_API_KEY'):
            self.render()
        self.assertFalse(self.output.exists())

    def test_secret_text_cannot_inject_redis_configuration(self):
        self.env['JUMPA_QA_REDIS_PASSWORD'] = 'x' * 32 + '\nprotected-mode no'
        with self.assertRaises(ValueError):
            self.render()
        self.assertFalse(self.output.exists())

    def test_unpinned_images_rejected_without_any_output(self):
        for image in ('redis:latest', 'redis:7', 'redis:7.4', 'unreviewed/redis:7.4.2'):
            self.settings['redis_image'] = image
            with self.assertRaises(ValueError):
                self.render()
            self.assertFalse(self.output.exists())

    def test_complete_version_tags_are_accepted_as_operator_input(self):
        # Tags are fixtures that test syntax, not proof these images were pulled.
        self.settings['redis_image'] = 'redis:7.4.2-alpine'
        self.settings['egress_image'] = 'livekit/egress:v1.9.0'
        self.assertEqual(self.render()['status'], 'RENDERED_NOT_DEPLOYED')

    def test_existing_output_is_not_replaced(self):
        self.render()
        original = (self.output / 'runtime/livekit.yaml').read_bytes()
        with self.assertRaisesRegex(ValueError, 'already exists'):
            self.render()
        self.assertEqual((self.output / 'runtime/livekit.yaml').read_bytes(), original)

    def test_output_symlinks_and_parent_symlinks_are_refused(self):
        self.output.symlink_to(self.root / 'missing', target_is_directory=True)
        with self.assertRaisesRegex(ValueError, 'Symlinks'):
            self.render()
        self.output.unlink()
        (self.root / 'linked').symlink_to(self.root, target_is_directory=True)
        self.output = self.root / 'linked' / 'new-output'
        with self.assertRaisesRegex(ValueError, 'Symlinks'):
            self.render()

    def test_tls_files_must_be_explicit_and_present(self):
        (Path(self.settings['turn_tls_directory']) / 'privkey.pem').unlink()
        with self.assertRaises(ValueError):
            self.render()
        self.assertFalse(self.output.exists())

    def test_unverified_isolation_template_stays_blocked(self):
        self.config['isolation']['separate_credentials'] = False
        with self.assertRaisesRegex(ValueError, 'Offline staging preflight blocked'):
            self.render()
        self.assertFalse(self.output.exists())


if __name__ == '__main__':
    unittest.main()
