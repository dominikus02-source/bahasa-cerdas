#!/usr/bin/env bash
set -euo pipefail
# Only a fresh loopback SFU; no inherited credentials or endpoints.
for tool in livekit-server lk timeout openssl; do
  command -v "$tool" >/dev/null || { echo "NOT_RUN: required local binary unavailable: $tool" >&2; exit 2; }
done
[[ "$(livekit-server --version)" =~ 1\.13\.10([^0-9]|$) ]] || { echo 'Use pinned LiveKit 1.13.10.' >&2; exit 2; }
[[ "$(lk --version)" =~ 2\.19\.1([^0-9]|$) ]] || { echo 'Use pinned lk 2.19.1.' >&2; exit 2; }
work=$(mktemp -d); echo "Evidence: $work"
cd "$work"
cat > server.yml <<'EOF'
port: 17880
rtc:
  tcp_port: 17881
  udp_port: 17882
  use_external_ip: false
  node_ip: 127.0.0.1
  enable_loopback_candidate: true
  interfaces:
    includes: [lo]
  ips:
    includes: [127.0.0.0/8]
room:
  max_participants: 100
limit:
  num_tracks: 400
EOF
unset LIVEKIT_TOKEN LIVEKIT_PROJECT LIVEKIT_CONFIG LIVEKIT_CONFIG_BODY
export LIVEKIT_URL=http://127.0.0.1:17880 LIVEKIT_API_KEY=jumpa_bench_local
LIVEKIT_API_SECRET=$(openssl rand -hex 32)
export LIVEKIT_API_SECRET
export LIVEKIT_KEYS="$LIVEKIT_API_KEY: $LIVEKIT_API_SECRET"
livekit-server --bind 127.0.0.1 --config server.yml --node-ip 127.0.0.1 >server.log 2>&1 &
srv=$!; bench=''
cleanup() {
  if [[ -n "$bench" ]]; then kill "$bench" 2>/dev/null || true; wait "$bench" 2>/dev/null || true; fi
  kill "$srv" 2>/dev/null || true
  wait "$srv" 2>/dev/null || true
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
ready=0
for i in $(seq 1 20); do
  if ! kill -0 "$srv" 2>/dev/null; then
    echo 'NOT_RUN: local SFU could not start; no participant load launched.' >&2
    tail -20 server.log >&2
    exit 2
  fi
  if lk room list --json >/dev/null 2>&1; then ready=1; break; fi
  sleep .5
done
if [[ "$ready" != 1 ]]; then echo 'NOT_RUN: local SFU readiness unavailable.' >&2; tail -20 server.log >&2; exit 2; fi
room=jumpa-local-50
(timeout 120 lk load-test --room "$room" --identity-prefix sample50 --duration 80s --video-publishers 10 --audio-publishers 40 --subscribers 10 --video-codec vp8 --video-resolution medium --layout 3x3 --num-per-second 5 >load.log 2>&1) &
bench=$!; peak=0
while kill -0 "$bench" 2>/dev/null; do
 roster=$(timeout 4 lk room participants list "$room" 2>/dev/null || true); count=$(grep -c sample50 <<< "$roster" || true); (( count > peak )) && peak=$count
 printf '%s,%s\n' "$(date -u +%FT%TZ)" "$count" >>roster.csv
 sleep 3
done
wait "$bench"; bench=''; test "$peak" = 50
echo 'LOCAL_ONLY: peak roster 50; not staging QA'
