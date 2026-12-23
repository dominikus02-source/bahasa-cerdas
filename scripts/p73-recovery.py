"""Synthetic ONE-speaker lab only. Never overwrite an original or accept uploaded media."""
import importlib.util
import json
import math
import os
from pathlib import Path
import subprocess

spec = importlib.util.spec_from_file_location("probe", Path(__file__).with_name("jumpa-recording-qa.py"))
probe = importlib.util.module_from_spec(spec)
spec.loader.exec_module(probe)
out = Path(os.environ['OUTPUT'])
session = json.loads((out/'session.json').read_text())
start, length = session['offset'], session['length']
if not (session.get('synthetic') is True and math.isfinite(start) and 0 < start < 30 and 30 < length < 200):
    raise SystemExit("Missing synthetic session clock")


def longest(intervals):
    last = worst = 0.0
    for x in intervals:
        if x["end"] is None:
            raise SystemExit("Open-ended interruption")
        if x['start'] > last + .01:
            begin = x['start']
        elif not last:
            begin = x['start']
        last = x['end']
        worst = max(worst, last - begin)
    return round(worst, 4)


def summary(name):
    meta = probe.inspect(out/name, length)
    print(name, "duration delta", round(meta['duration_delta_seconds'], 3),
          "max silence", longest(meta["silence"]), "max freeze", longest(meta["freeze"]))
    return meta


original = summary("guru.mp4")
if abs(original["duration_delta_seconds"]) > .25:
    raise SystemExit("Unexpected server clock")
# Use the continuous single-source timeline for the full interval. No silence
# insertion, synthesized words, duplicate content, or cross-speaker splicing.
subprocess.run(["ffmpeg", "-v", "error", "-nostdin", "-n", "-i", str(out/"source.webm"),
                "-ss", str(start), "-t", str(length), "-map", "0:v:0", "-map", "0:a:0",
                "-c:v", "libx264", "-preset", "veryfast", "-c:a", "aac",
                "-movflags", "+faststart", str(out/"candidate.mp4")], check=True)
candidate = summary("candidate.mp4")
for stream in candidate['streams']:
    if abs(float(stream['duration'])-length) > .15 or abs(float(stream['start_time'])) > .1:
        raise SystemExit("Incomplete source coverage")
if candidate['silence'] or longest(candidate['freeze']) > .25:
    raise SystemExit("Candidate did not meet synthetic continuity checks")
print("QA synthetic candidate passed; originals intact. Not a room recording.")
