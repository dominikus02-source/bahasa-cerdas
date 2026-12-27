import hashlib
import importlib.util
import json
from pathlib import Path
import tempfile
import unittest

path = Path(__file__).resolve().parents[2] / "ops/vps/verify-buku-original-snapshot.py"
spec = importlib.util.spec_from_file_location("snapshot", path)
mod = importlib.util.module_from_spec(spec)
spec.loader.exec_module(mod)


class SnapshotTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.root = Path(self.tmp.name)
        self.media = self.root / "media"
        self.media.mkdir(mode=0o700)
        self.key = "00000000-0000-4000-8000-000000000001"
        self.asset = self.media / (self.key + ".media")
        self.write(self.asset, b"synthetic")
        self.write(self.root / "catalog.dump", b"synthetic archive fixture only")
        self.row = dict(id=self.key, sha256=hashlib.sha256(b"synthetic").hexdigest(),
                        size_bytes=9, status="PUBLISHED")
        self.catalog([self.row])

    def tearDown(self):
        self.tmp.cleanup()

    def write(self, path, data):
        path.write_bytes(data)
        path.chmod(0o600)

    def catalog(self, rows):
        self.write(self.root / "catalog.json", json.dumps(rows).encode())
        self.write(self.root / "manifest.json", json.dumps({
            n: mod.sha256(self.root / n) for n in ("catalog.json", "catalog.dump")
        }).encode())

    def test_valid_and_missing(self):
        self.assertEqual(mod.verify(self.root), 1)
        self.asset.unlink()
        with self.assertRaises(ValueError): mod.verify(self.root)

    def test_tampered(self):
        self.write(self.asset, b"synthetix")
        with self.assertRaises(ValueError): mod.verify(self.root)

    def test_incomplete_and_symlink(self):
        self.catalog([{**self.row, "status":"UPLOADING"}])
        with self.assertRaises(ValueError): mod.verify(self.root)
        self.catalog([self.row])
        self.asset.unlink()
        self.asset.symlink_to(self.root / "catalog.dump")
        with self.assertRaises(ValueError): mod.verify(self.root)

    def test_wrong_permissions_and_manifest(self):
        self.asset.chmod(0o644)
        with self.assertRaises(ValueError): mod.verify(self.root)
        self.asset.chmod(0o600)
        self.write(self.root / "catalog.dump", b"corrupt")
        with self.assertRaises(ValueError): mod.verify(self.root)

    def test_extra_and_duplicate(self):
        self.write(self.media / "extra.part", b"not complete")
        with self.assertRaises(ValueError): mod.verify(self.root)
        (self.media / "extra.part").unlink()
        self.catalog([self.row,self.row])
        with self.assertRaises(ValueError): mod.verify(self.root)


if __name__ == "__main__": unittest.main()
