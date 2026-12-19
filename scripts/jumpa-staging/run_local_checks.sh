#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
out="${1:-artifacts/local-$(date -u +%Y%m%dT%H%M%SZ)}"
if [[ -e "$out" ]]; then echo 'Use a fresh output directory.' >&2; exit 2; fi
mkdir -p "$out"
out="$(cd "$out" && pwd)"
python3 -m unittest discover -s tests -p 'test_*.py' -v > "$out/python-tests.log" 2>&1
node --test tests/*.test.mjs > "$out/node-tests.log" 2>&1
bash -n local-load.sh android_capture.sh run_local_checks.sh
for script in ./*.py; do python3 -m py_compile "$script"; done
for script in ./*.mjs browser/*.mjs; do node --check "$script"; done
source_sha="$(git rev-parse HEAD 2>/dev/null || true)"
source_sha="${source_sha:-4a306eee03ef2823c0416205e8f0341bd122f350}"
for target in 50 100 150; do
  python3 preflight.py --plan "$out/plan-$target.json" --target "$target" --run-id "not-run-$target" --source-sha "$source_sha" > "$out/plan-$target.log"
  rc=0
  python3 qa.py "$out/plan-$target.json" --output "$out/report-$target.json" --markdown "$out/report-$target.md" || rc=$?
  [[ "$rc" -eq 2 ]] || { echo "Empty plan unexpectedly evaluated with exit $rc" >&2; exit 1; }
done
rc=0
node run_browser.mjs --config config/staging.example.json --plan "$out/plan-50.json" > "$out/preflight-blocked.log" 2>&1 || rc=$?
[[ "$rc" -eq 2 ]] || { echo 'Template must remain blocked.' >&2; exit 1; }
printf 'Local checks complete. Staging 50/100/150 remain NOT_RUN. Evidence: %s\n' "$out"
