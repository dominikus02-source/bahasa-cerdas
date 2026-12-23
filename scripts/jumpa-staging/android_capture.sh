#!/usr/bin/env bash
# Capture evidence from one explicitly selected Android test device.
# The default is a plan only. This script never changes app/network permissions.
set -euo pipefail
umask 077

serial=''
run_id=''
output=''
package_name='com.bahasacerdas.app'
capture='metadata'
seconds=15
execute=0

usage() {
  cat <<'EOF'
Usage: bash android_capture.sh --serial DEVICE --run-id ID [options]
  --output DIR            New evidence directory; existing directories refused
  --package NAME          Default: com.bahasacerdas.app
  --capture TYPE          metadata (default), screenshot, or video
  --seconds N             Video length 1..60 seconds (default 15)
  --execute               Perform capture; otherwise print DRY_RUN only

Requires local adb, python3, and GNU timeout for --execute. Select a staging
test room on the device before capture. No room URL, token, or account is read.
EOF
}

die() { printf '%s\n' "$*" >&2; exit 2; }
while [[ $# -gt 0 ]]; do
  case "$1" in
    --serial|--run-id|--output|--package|--capture|--seconds)
      [[ $# -ge 2 ]] || die "Missing value for $1"
      case "$1" in
        --serial) serial=$2 ;;
        --run-id) run_id=$2 ;;
        --output) output=$2 ;;
        --package) package_name=$2 ;;
        --capture) capture=$2 ;;
        --seconds) seconds=$2 ;;
      esac
      shift 2
      ;;
    --execute) execute=1; shift ;;
    -h|--help) usage; exit 0 ;;
    *) die "Unknown argument: $1" ;;
  esac
done

[[ "$serial" =~ ^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$ ]] || die 'An explicit valid device serial is required'
[[ "$run_id" =~ ^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$ ]] || die 'An explicit valid run ID is required'
[[ "$package_name" =~ ^[A-Za-z][A-Za-z0-9_]*(\.[A-Za-z][A-Za-z0-9_]*)+$ ]] || die 'Invalid Android package name'
[[ "$capture" == metadata || "$capture" == screenshot || "$capture" == video ]] || die 'Capture must be metadata, screenshot, or video'
[[ "$seconds" =~ ^[1-9][0-9]?$ ]] && ((seconds <= 60)) || die 'Video duration must be 1..60 seconds'
[[ -n "$output" ]] || output="artifacts/android-${run_id}-$(date -u +%Y%m%dT%H%M%SZ)"

if [[ "$execute" != 1 ]]; then
  printf 'DRY_RUN: capture=%s; video_seconds=%s; package=%s; output=%s\n' "$capture" "$seconds" "$package_name" "$output"
  printf '%s\n' 'No adb commands executed; no evidence captured; Android QA remains NOT_RUN.'
  exit 0
fi

for binary in adb python3 timeout; do
  command -v "$binary" >/dev/null || die "Missing dependency: $binary"
done
adb_selected() { timeout 15s adb -s "$serial" "$@"; }
[[ "$(adb_selected get-state | tr -d '\r')" == device ]] || die 'Selected device is not connected and authorized'
qemu="$(adb_selected shell getprop ro.kernel.qemu | tr -d '\r\n')"
hardware="$(adb_selected shell getprop ro.hardware | tr -d '\r\n')"
model="$(adb_selected shell getprop ro.product.model | tr -d '\r\n')"
android_release="$(adb_selected shell getprop ro.build.version.release | tr -d '\r\n')"
android_sdk="$(adb_selected shell getprop ro.build.version.sdk | tr -d '\r\n')"
case "$serial:$qemu:$hardware:$model" in
  emulator-*|*:1:*|*goldfish*|*ranchu*|*sdk_gphone*|*Android\ SDK*)
    die 'Emulator detected; physical Android QA cannot be certified from this device'
    ;;
esac
# The package command is read only; retain only version fields, never a full
# package dump or logcat that could contain unrelated application data.
app_version="$(adb_selected shell dumpsys package "$package_name" | python3 -c 'import re,sys; s=sys.stdin.read(); names=re.findall(r"versionName=([^\r\n]+)",s); codes=re.findall(r"versionCode=([0-9]+)",s); print((names[0].strip() if names else "unknown")+" / "+(codes[0] if codes else "unknown"))')"
[[ "$app_version" != 'unknown / unknown' ]] || die 'Target application package was not found on selected device'
[[ ! -e "$output" ]] || die 'Output already exists; choose a new evidence directory'
mkdir -p -- "$(dirname -- "$output")"
mkdir -- "$output"

remote_dir=''
cleanup() {
  if [[ -n "$remote_dir" ]]; then
    # Delete only the one temporary file/directory created by this capture.
    adb_selected shell rm -f "$remote_dir/capture.mp4" >/dev/null 2>&1 || true
    adb_selected shell rmdir "$remote_dir" >/dev/null 2>&1 || true
  fi
}
trap cleanup EXIT

case "$capture" in
  screenshot)
    adb_selected exec-out screencap -p > "$output/screenshot.png"
    [[ -s "$output/screenshot.png" ]] || die 'Empty screenshot capture'
    ;;
  video)
    candidate_dir="/data/local/tmp/jumpa-qa-${run_id}-$$"
    adb_selected shell mkdir "$candidate_dir"
    # Arm cleanup only after successful creation; never remove an existing
    # directory if a previous capture happened to use the same name.
    remote_dir=$candidate_dir
    timeout "$((seconds + 15))s" adb -s "$serial" shell screenrecord --time-limit "$seconds" "$remote_dir/capture.mp4"
    adb_selected pull "$remote_dir/capture.mp4" "$output/screen.mp4" >/dev/null
    [[ -s "$output/screen.mp4" ]] || die 'Empty video capture'
    ;;
esac

python3 - "$output" "$serial" "$run_id" "$model" "$android_release" "$android_sdk" "$hardware" "$package_name" "$app_version" "$capture" <<'PY'
import datetime
import hashlib
import json
import sys
from pathlib import Path

destination, serial, run_id, model, release, sdk, hardware, package, version, capture = sys.argv[1:]
root = Path(destination)
artifacts = []
for item in root.iterdir():
    if item.is_file():
        artifacts.append({"path": item.name, "size_bytes": item.stat().st_size, "sha256": hashlib.sha256(item.read_bytes()).hexdigest()})
metadata = {
    "schema_version": 1,
    "run_id": run_id,
    "captured_at": datetime.datetime.now(datetime.timezone.utc).isoformat(),
    "status": "NOT_RUN",
    "capture_status": "CAPTURED",
    "capture_type": capture,
    "device": {
        "serial_sha256": hashlib.sha256(serial.encode()).hexdigest(),
        "model": model,
        "android_release": release,
        "android_sdk": sdk,
        "hardware": hardware,
        "emulator_indicators_detected": False,
        "physical_device_confirmed_by_reviewer": False,
    },
    "app": {"package": package, "version": version},
    "artifacts": artifacts,
    "limitations": ["Device properties only screen for known emulator indicators; reviewer must confirm physical device.", "A local screen capture does not prove the remote participant received the presentation.", "No application, connectivity, permission, or production state was changed by the capture script.", "Android screenrecord is display evidence, not a meeting recording or microphone/audio validation."],
}
(root / "device.json").write_text(json.dumps(metadata, indent=2) + "\n", encoding="utf-8")
print(f"Evidence captured at {root}; Android functional QA remains NOT_RUN.")
PY
