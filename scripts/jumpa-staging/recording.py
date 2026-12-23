#!/usr/bin/env python3
"""Validate an already downloaded recording without connecting to any service.

This is file evidence, not a JUMPA recording or staging certification. A clean
decode cannot prove correct content, playback, continuity, or product controls.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import math
import shutil
import subprocess
import sys
from pathlib import Path
from typing import Any


CONTAINERS = {".mp4", ".m4v", ".mov", ".mkv", ".webm"}
SCOPES = {"local", "fixture", "staging"}


def positive_number(value: object, label: str, *, allow_zero: bool = False) -> float:
    if isinstance(value, bool) or not isinstance(value, (float, int)):
        raise ValueError(f"{label} must be a finite number")
    number = float(value)
    if not math.isfinite(number) or number < 0 or (number == 0 and not allow_zero):
        raise ValueError(f"{label} must be {'nonnegative' if allow_zero else 'positive'} and finite")
    return number


def sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for block in iter(lambda: handle.read(1024 * 1024), b""):
            digest.update(block)
    return digest.hexdigest()


def input_options(path: Path) -> list[str]:
    # Whitelist demuxers as well as protocols. Renaming an HLS/concat playlist
    # to .mp4 must not enable a second file or network request. MOV's external
    # data references are explicitly disabled, including absolute aliases.
    options = ["-protocol_whitelist", "file", "-format_whitelist", "mov,matroska,webm"]
    if path.suffix.lower() in {".mp4", ".m4v", ".mov"}:
        options.extend(["-enable_drefs", "0", "-use_absolute_path", "0"])
    return options


def local_recording(path: str | Path) -> Path:
    raw = str(path)
    if not raw or "://" in raw or raw.startswith(("-", "//", "\\\\")):
        raise ValueError("Only a local recording file is accepted; URLs, stdin, and network paths are rejected")
    # file:, pipe:, crypto:, data: and other FFmpeg protocols are not paths.
    if ":" in raw:
        raise ValueError("Protocol and drive-prefixed inputs are not accepted; use a local POSIX path")
    selected = Path(raw).expanduser()
    if selected.suffix.lower() not in CONTAINERS:
        raise ValueError("Use a self-contained MP4, MOV, MKV, or WebM; playlists and streams are rejected")
    resolved = selected.resolve(strict=True)
    if not resolved.is_file():
        raise ValueError("The recording must be a regular file")
    return resolved


def verify_recording(
    path: str | Path,
    *,
    scope: str,
    run_id: str,
    expected_duration_seconds: float | None = None,
    duration_tolerance_seconds: float = 2,
    decode_timeout_seconds: float = 600,
) -> dict[str, Any]:
    if scope not in SCOPES:
        raise ValueError("scope must be local, fixture, or staging")
    if not isinstance(run_id, str) or not run_id.strip() or len(run_id) > 160:
        raise ValueError("run_id must be a nonempty string of at most 160 characters")
    tolerance = positive_number(duration_tolerance_seconds, "duration tolerance", allow_zero=True)
    timeout = positive_number(decode_timeout_seconds, "decode timeout")
    if timeout > 3600:
        raise ValueError("decode timeout must be at most 3600 seconds")
    expected = None if expected_duration_seconds is None else positive_number(expected_duration_seconds, "expected duration")
    report: dict[str, Any] = {
        "schema_version": 1,
        "kind": "recording_file_verification",
        "scope": scope,
        "run_id": run_id,
        "status": "NOT_RUN",
        "technical_status": "NOT_RUN",
        "checks": {},
        "human_playback": {"status": "NOT_RUN", "evidence": []},
        "continuity_review": {"status": "NOT_RUN", "evidence": []},
        "product_integration": {"status": "NOT_RUN", "evidence": []},
        "limitations": [
            "A valid file does not prove the JUMPA start/stop/download controls work.",
            "A full decode does not prove visible content, audible speech, A/V synchronization, or reconnect continuity.",
            "Human playback and continuity evidence remain required for staging recording PASS.",
        ],
    }

    def fail(check: str, reason: str) -> dict[str, Any]:
        report["checks"][check] = {"status": "FAIL", "reason": reason}
        report["status"] = report["technical_status"] = "FAIL"
        return report

    try:
        selected = local_recording(path)
    except FileNotFoundError:
        report["checks"]["file"] = {"status": "NOT_RUN", "reason": "Recording file does not exist"}
        return report
    except (ValueError, OSError) as error:
        return fail("file", str(error))
    file_size = selected.stat().st_size
    report["file"] = {"name": selected.name, "size_bytes": file_size, "sha256": sha256(selected)}
    if file_size == 0:
        return fail("file", "Recording is empty")
    report["checks"]["file"] = {"status": "PASS"}
    ffprobe, ffmpeg = shutil.which("ffprobe"), shutil.which("ffmpeg")
    if not ffprobe or not ffmpeg:
        report["checks"]["tools"] = {"status": "NOT_RUN", "reason": "ffprobe and ffmpeg are both required"}
        return report
    report["checks"]["tools"] = {"status": "PASS"}
    probe_command = [ffprobe, "-v", "error", *input_options(selected), "-show_format", "-show_streams", "-of", "json", "-i", str(selected)]
    try:
        probe = subprocess.run(probe_command, capture_output=True, text=True, timeout=min(timeout, 60), check=False)
    except (OSError, subprocess.TimeoutExpired) as error:
        return fail("container", f"Probe failed: {type(error).__name__}")
    if probe.returncode != 0:
        return fail("container", "ffprobe rejected the container; it may be corrupt, truncated, or unsupported")
    try:
        metadata = json.loads(probe.stdout)
        duration = positive_number(float(metadata.get("format", {}).get("duration", "nan")), "file duration")
        streams = metadata.get("streams", [])
        if not isinstance(streams, list) or any(not isinstance(item, dict) for item in streams):
            raise ValueError("Invalid stream metadata")
    except (ValueError, TypeError, AttributeError):
        return fail("container", "Container has no valid positive duration or stream metadata")
    report["duration_seconds"] = duration
    report["format"] = metadata.get("format", {}).get("format_name")
    report["streams"] = [{"type": item.get("codec_type"), "codec": item.get("codec_name"), "index": item.get("index")} for item in streams if isinstance(item, dict)]
    report["checks"]["container"] = {"status": "PASS"}
    # An attached cover image does not count as a recording video stream.
    audio = [item for item in streams if item.get("codec_type") == "audio"]
    video = [item for item in streams if item.get("codec_type") == "video" and not item.get("disposition", {}).get("attached_pic")]
    if not audio or not video:
        return fail("audio_video", "A recording must contain both audio and moving-video streams")
    report["checks"]["audio_video"] = {"status": "PASS", "audio_streams": len(audio), "video_streams": len(video)}
    if expected is None:
        report["checks"]["planned_duration"] = {"status": "NOT_RUN", "reason": "No expected duration supplied"}
    else:
        difference = abs(duration - expected)
        report["checks"]["planned_duration"] = {"status": "PASS" if difference <= tolerance else "FAIL", "expected_seconds": expected, "difference_seconds": difference, "tolerance_seconds": tolerance, "policy": "Operator-selected QA parameter; not an agreed historical threshold"}
        if difference > tolerance:
            return fail("planned_duration", f"File duration differs by {difference:.3f}s, exceeding configured tolerance {tolerance:.3f}s")
    # Decode every audio and video stream, not merely the header or first frame.
    # -xerror turns decoder errors into a failing process status.
    decode_command = [ffmpeg, "-nostdin", "-v", "error", "-xerror", "-err_detect", "explode", *input_options(selected), "-i", str(selected), "-map", "0:a", "-map", "0:V", "-progress", "pipe:1", "-f", "null", "-"]
    try:
        decode = subprocess.run(decode_command, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True, timeout=timeout, check=False)
    except (OSError, subprocess.TimeoutExpired) as error:
        return fail("full_decode", f"Full decode failed: {type(error).__name__}")
    if decode.returncode != 0:
        return fail("full_decode", "ffmpeg could not fully decode every audio and video stream")
    progress = dict(line.split("=", 1) for line in decode.stdout.splitlines() if "=" in line)
    try:
        frames = int(progress.get("frame", "0"))
        decoded_seconds = int(progress.get("out_time_us", "0")) / 1_000_000
    except ValueError:
        return fail("full_decode", "ffmpeg did not return valid decode progress")
    if progress.get("progress") != "end" or frames < 1 or decoded_seconds <= 0:
        return fail("full_decode", "No complete moving-video decode was observed")
    report["checks"]["full_decode"] = {"status": "PASS", "decoded_video_frames": frames, "output_duration_seconds": decoded_seconds}
    report["technical_status"] = "PASS"
    report["status"] = "NOT_RUN" if scope == "staging" else "LOCAL_ONLY"
    return report


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("file", help="Already downloaded local MP4/MOV/MKV/WebM")
    parser.add_argument("--scope", choices=sorted(SCOPES), required=True)
    parser.add_argument("--run-id", required=True)
    parser.add_argument("--expected-duration-seconds", type=float)
    parser.add_argument("--duration-tolerance-seconds", type=float, default=2)
    parser.add_argument("--decode-timeout-seconds", type=float, default=600)
    parser.add_argument("--output", type=Path)
    args = parser.parse_args(argv)
    try:
        report = verify_recording(args.file, scope=args.scope, run_id=args.run_id, expected_duration_seconds=args.expected_duration_seconds, duration_tolerance_seconds=args.duration_tolerance_seconds, decode_timeout_seconds=args.decode_timeout_seconds)
    except ValueError as error:
        parser.error(str(error))
    encoded = json.dumps(report, indent=2, allow_nan=False) + "\n"
    if args.output:
        if args.output.resolve() == Path(args.file).resolve():
            parser.error("Output must not overwrite the recording")
        args.output.parent.mkdir(parents=True, exist_ok=True)
        args.output.write_text(encoded, encoding="utf-8")
    print(encoded, end="")
    # 0 means only that the local file passed technical checks, never staging.
    return 0 if report["technical_status"] == "PASS" else 1 if report["technical_status"] == "FAIL" else 2


if __name__ == "__main__":
    sys.exit(main())
