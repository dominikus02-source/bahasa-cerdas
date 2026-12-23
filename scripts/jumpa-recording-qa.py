"""Inspect a local, trusted MP4 from a controlled JUMPA test with continuous
motion and tone. python3 scripts/jumpa-recording-qa.py file.mp4 --seconds 90
Report evidence only. Silence or a static slide can be intentional in real calls.
No API access or automatic staging certification.
"""
import argparse
import json
import math
from pathlib import Path
import re
import subprocess


def run(*args):
    result = subprocess.run(args, capture_output=True, text=True)
    if result.returncode:
        raise SystemExit(result.stderr[-800:] or "Media tool failed")
    return result


def inspect(path, expected):
    source = ("-protocol_whitelist", "file", "-f", "mov", "-i", str(path.resolve()))
    meta = json.loads(run("ffprobe", "-v", "error", *source, "-show_entries",
                          "stream=codec_type,duration,start_time,codec_name:format=duration",
                          "-of", "json").stdout)
    streams = meta["streams"]
    if not all(any(s["codec_type"] == k for s in streams) for k in ("audio", "video")):
        raise SystemExit("Audio and video required")
    report = {"scope": "diagnostic", "streams": streams, "expected_seconds": expected,
              "duration_delta_seconds": float(meta["format"]["duration"]) - expected}
    # Only detect candidate intervals. A 100 ms window is not a release threshold.
    log = run("ffmpeg", "-nostdin", "-hide_banner", "-nostats", "-xerror", *source,
              "-map", "0:v:0", "-map", "0:a:0", "-vf", "freezedetect=n=-60dB:d=0.1",
              "-af", "silencedetect=n=-50dB:d=0.1", "-f", "null", "-").stderr
    for key in ("silence", "freeze"):
        intervals = []
        for event, value in re.findall(key + r"_(start|end)[:=]\s*([0-9eE.+-]+)", log):
            if event == "start":
                intervals.append({"start": float(value), "end": None})
            elif intervals:
                intervals[-1]["end"] = float(value)
        report[key] = intervals
    return report


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("mp4", type=Path)
    parser.add_argument("--seconds", type=float, required=True)
    args = parser.parse_args()
    if not args.mp4.is_file() or not math.isfinite(args.seconds) or args.seconds <= 0:
        parser.error("Supply a local MP4 and a positive reference duration")
    print(json.dumps(inspect(args.mp4, args.seconds), indent=2, allow_nan=False))
