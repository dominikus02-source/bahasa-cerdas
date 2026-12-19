import importlib.util
import json
import os
import shutil
import subprocess
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch


ROOT = Path(__file__).resolve().parents[1]
SPEC = importlib.util.spec_from_file_location("recording", ROOT / "recording.py")
recording = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(recording)


class RecordingInputTests(unittest.TestCase):
    def test_missing_recording_is_not_run(self):
        report = recording.verify_recording("/missing/jumpa-recording.mp4", scope="local", run_id="fixture-missing")
        self.assertEqual(report["status"], "NOT_RUN")

    def test_network_and_playlist_inputs_rejected_before_subprocess(self):
        with patch.object(recording.subprocess, "run") as run:
            for path in ("https://production.invalid/recording.mp4", "file:/etc/passwd", "pipe:0", "//host/share/test.mp4", "test.m3u8", "test.ffconcat", "-"):
                report = recording.verify_recording(path, scope="fixture", run_id="fixture-input")
                self.assertEqual(report["status"], "FAIL", path)
            run.assert_not_called()

    def test_invalid_numeric_options_rejected(self):
        for key, value in (("expected_duration_seconds", float("nan")), ("expected_duration_seconds", -2), ("duration_tolerance_seconds", float("inf")), ("decode_timeout_seconds", 0), ("expected_duration_seconds", True), ("decode_timeout_seconds", 3601)):
            with self.assertRaises(ValueError):
                recording.verify_recording("missing.mp4", scope="fixture", run_id="invalid", **{key: value})

    def test_empty_file_fails(self):
        with tempfile.TemporaryDirectory() as folder:
            file = Path(folder) / "empty.mp4"
            file.touch()
            report = recording.verify_recording(file, scope="fixture", run_id="empty")
            self.assertEqual(report["status"], "FAIL")


@unittest.skipUnless(shutil.which("ffmpeg") and shutil.which("ffprobe"), "ffmpeg + ffprobe unavailable")
class RecordingMediaTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.directory = tempfile.TemporaryDirectory()
        cls.root = Path(cls.directory.name)
        cls.media = cls.root / "synthetic.mp4"
        subprocess.run(["ffmpeg", "-nostdin", "-v", "error", "-f", "lavfi", "-i", "color=c=blue:s=160x120:r=10", "-f", "lavfi", "-i", "sine=frequency=440:sample_rate=8000", "-t", "1", "-c:v", "mpeg4", "-c:a", "aac", "-threads", "1", str(cls.media)], check=True, timeout=30)
        cls.audio = cls.root / "audio-only.mp4"
        subprocess.run(["ffmpeg", "-nostdin", "-v", "error", "-i", str(cls.media), "-vn", "-c:a", "copy", str(cls.audio)], check=True, timeout=30)

    @classmethod
    def tearDownClass(cls):
        cls.directory.cleanup()

    def test_synthetic_media_passes_technical_checks_without_staging_pass(self):
        report = recording.verify_recording(self.media, scope="fixture", run_id="synthetic", expected_duration_seconds=1, duration_tolerance_seconds=0.2)
        self.assertEqual(report["technical_status"], "PASS")
        self.assertEqual(report["status"], "LOCAL_ONLY")
        self.assertEqual(report["human_playback"]["status"], "NOT_RUN")
        self.assertEqual(len(report["file"]["sha256"]), 64)
        self.assertEqual(report["checks"]["full_decode"]["status"], "PASS")

    def test_file_alone_cannot_certify_staging(self):
        report = recording.verify_recording(self.media, scope="staging", run_id="still-unverified")
        self.assertEqual(report["technical_status"], "PASS")
        self.assertEqual(report["status"], "NOT_RUN")
        self.assertEqual(report["product_integration"]["status"], "NOT_RUN")

    def test_audio_only_fails(self):
        report = recording.verify_recording(self.audio, scope="fixture", run_id="audio-only")
        self.assertEqual(report["status"], "FAIL")
        self.assertEqual(report["checks"]["audio_video"]["status"], "FAIL")

    def test_truncated_media_fails(self):
        file = self.root / "truncated.mp4"
        file.write_bytes(self.media.read_bytes()[:128])
        self.assertEqual(recording.verify_recording(file, scope="fixture", run_id="truncated")["status"], "FAIL")

    def test_disguised_playlist_fails(self):
        file = self.root / "playlist.mp4"
        file.write_text("#EXTM3U\n#EXTINF:1,\nhttps://production.invalid/never-request.mp4\n")
        self.assertEqual(recording.verify_recording(file, scope="fixture", run_id="playlist")["status"], "FAIL")

    def test_expected_duration_failure(self):
        report = recording.verify_recording(self.media, scope="fixture", run_id="duration", expected_duration_seconds=60, duration_tolerance_seconds=0.2)
        self.assertEqual(report["status"], "FAIL")

    def test_missing_tools_block_technical_checks(self):
        with patch.object(recording.shutil, "which", return_value=None):
            report = recording.verify_recording(self.media, scope="fixture", run_id="missing-tools")
        self.assertEqual(report["status"], "NOT_RUN")
        self.assertEqual(report["technical_status"], "NOT_RUN")

    def test_cli_writes_machine_report(self):
        output = self.root / "cli-report.json"
        result = subprocess.run(["python3", str(ROOT / "recording.py"), str(self.media), "--scope", "fixture", "--run-id", "cli-fixture", "--output", str(output)], text=True, capture_output=True, check=False, timeout=30)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(json.loads(output.read_text())["status"], "LOCAL_ONLY")


class AndroidCaptureTests(unittest.TestCase):
    def fake_adb(self, directory):
        binary = Path(directory) / "adb"
        binary.write_text('''#!/usr/bin/env python3
import os,sys
a=sys.argv[3:]
if a == ["get-state"]: print("device")
elif a[:2] == ["shell", "getprop"]:
    print({"ro.kernel.qemu": os.environ.get("JUMPA_QA_FAKE_QEMU", "0"), "ro.hardware":"fixture-hardware", "ro.product.model":"fixture-device", "ro.build.version.release":"16", "ro.build.version.sdk":"36"}.get(a[2], ""))
elif a[:3] == ["shell", "dumpsys", "package"]: print("versionName=fixture\nversionCode=123")
elif a == ["exec-out", "screencap", "-p"]: sys.stdout.buffer.write(bytes([137,80,78,71,13,10,26,10]))
else: sys.exit(9)
'''.replace('"versionName=fixture\nversionCode=123"', '"versionName=fixture\\nversionCode=123"'))
        binary.chmod(0o700)
        return {**os.environ, "PATH": str(directory) + os.pathsep + os.environ["PATH"]}

    def test_dry_run_does_not_require_adb_or_create_evidence(self):
        with tempfile.TemporaryDirectory() as folder:
            output = Path(folder) / "capture"
            result = subprocess.run(["bash", str(ROOT / "android_capture.sh"), "--serial", "fixture-serial", "--run-id", "qa-local", "--output", str(output)], text=True, capture_output=True, check=False, timeout=10)
            self.assertEqual(result.returncode, 0, result.stderr)
            self.assertIn("DRY_RUN", result.stdout)
            self.assertFalse(output.exists())

    def test_invalid_adb_argument_rejected(self):
        result = subprocess.run(["bash", str(ROOT / "android_capture.sh"), "--serial", "bad;command", "--run-id", "qa-local"], text=True, capture_output=True, check=False, timeout=10)
        self.assertNotEqual(result.returncode, 0)

    def test_stub_capture_writes_metadata_but_never_functional_pass(self):
        with tempfile.TemporaryDirectory() as folder:
            output = Path(folder) / "evidence"
            environment = self.fake_adb(folder)
            result = subprocess.run(["bash", str(ROOT / "android_capture.sh"), "--serial", "fixture-device", "--run-id", "qa-local", "--output", str(output), "--capture", "screenshot", "--execute"], env=environment, text=True, capture_output=True, check=False, timeout=15)
            self.assertEqual(result.returncode, 0, result.stderr)
            data = json.loads((output / "device.json").read_text())
            self.assertEqual(data["status"], "NOT_RUN")
            self.assertEqual(data["capture_status"], "CAPTURED")
            self.assertFalse(data["device"]["physical_device_confirmed_by_reviewer"])
            self.assertEqual(len(data["artifacts"]), 1)
            self.assertEqual(len(data["device"]["serial_sha256"]), 64)
            self.assertNotIn("serial", data["device"])

    def test_stub_emulator_rejected_before_creating_evidence(self):
        with tempfile.TemporaryDirectory() as folder:
            output = Path(folder) / "evidence"
            environment = {**self.fake_adb(folder), "JUMPA_QA_FAKE_QEMU": "1"}
            result = subprocess.run(["bash", str(ROOT / "android_capture.sh"), "--serial", "fixture-device", "--run-id", "qa-local", "--output", str(output), "--execute"], env=environment, text=True, capture_output=True, check=False, timeout=15)
            self.assertNotEqual(result.returncode, 0)
            self.assertIn("Emulator detected", result.stderr)
            self.assertFalse(output.exists())

    def test_existing_capture_directory_is_preserved(self):
        with tempfile.TemporaryDirectory() as folder:
            output = Path(folder) / "evidence"
            output.mkdir()
            saved = output / "device.json"
            saved.write_text("original")
            result = subprocess.run(["bash", str(ROOT / "android_capture.sh"), "--serial", "fixture-device", "--run-id", "qa-local", "--output", str(output), "--execute"], env=self.fake_adb(folder), text=True, capture_output=True, check=False, timeout=15)
            self.assertNotEqual(result.returncode, 0)
            self.assertEqual(saved.read_text(), "original")


if __name__ == "__main__":
    unittest.main()
