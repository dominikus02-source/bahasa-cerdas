#!/usr/bin/env python3
"""Linux SFU-host counters. No network calls. Keep generator metrics separate."""
import argparse
import json
import math
from pathlib import Path
import re
import time


def tx_bytes(iface, sys_root=Path('/sys/class/net'), proc_dev=Path('/proc/net/dev')):
    try:
        return int((sys_root / iface / 'statistics/tx_bytes').read_text())
    except FileNotFoundError:
        # Some Linux containers expose procfs without a sysfs network mount.
        # An absent interface remains absent; never substitute a zero counter.
        for line in proc_dev.read_text().splitlines():
            name, separator, values = line.rpartition(':')
            if separator and name.strip() == iface:
                fields = values.split()
                if len(fields) != 16:
                    raise ValueError('invalid procfs network counters')
                return int(fields[8])
        raise FileNotFoundError('requested network interface counter unavailable')


def snapshot(iface):
    if not re.fullmatch(r'[A-Za-z0-9][A-Za-z0-9_.:-]{0,63}', iface):
        raise ValueError('invalid interface name')
    cpu = list(map(int, Path('/proc/stat').read_text().splitlines()[0].split()[1:9]))
    mem = {k.rstrip(':'): int(v[0]) for k, *v in map(str.split, Path('/proc/meminfo').read_text().splitlines())}
    tx = tx_bytes(iface)
    return time.monotonic(), sum(cpu), cpu[3] + cpu[4], 100 * (1 - mem['MemAvailable'] / mem['MemTotal']), tx


def delta(a, b, bps):
    dt, total, idle = b[0] - a[0], b[1] - a[1], b[2] - a[2]
    if not math.isfinite(bps) or bps <= 0 or dt <= 0 or total <= 0 or not 0 <= idle <= total or b[4] < a[4] or not 0 <= b[3] <= 100:
        raise ValueError('counter reset or invalid delta')
    return dict(cpu_pct=100 * (1 - idle / total), ram_pct=b[3], tx_pct=100 * (b[4] - a[4]) * 8 / dt / bps)


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('--iface', required=True)
    p.add_argument('--link-bps', type=int, required=True, help='provisioned outbound capacity, not observed peak')
    p.add_argument('--samples', type=int, default=240)
    p.add_argument('--interval', type=float, default=5)
    p.add_argument('--run-id', required=True)
    p.add_argument('--host-id', required=True)
    p.add_argument('--scope', choices=['local', 'staging'], default='local')
    a = p.parse_args()
    if a.link_bps <= 0 or a.samples < 1 or not math.isfinite(a.interval) or a.interval <= 0:
        p.error('invalid configuration')
    try:
        old = snapshot(a.iface)
    except (OSError, ValueError, KeyError):
        print(json.dumps({'run_id': a.run_id, 'scope': a.scope, 'host_id': a.host_id, 'timestamp_ms': int(time.time() * 1000), 'cpu_pct': None, 'ram_pct': None, 'tx_pct': None, 'status': 'NOT_RUN', 'error': 'required Linux host counters unavailable'}))
        return 2
    errors = 0
    for _ in range(a.samples):
        time.sleep(a.interval)
        row = {'run_id': a.run_id, 'scope': a.scope, 'host_id': a.host_id, 'timestamp_ms': int(time.time() * 1000), 'iface': a.iface, 'link_bps': a.link_bps, 'accounting': 'whole-linux-host'}
        try:
            new = snapshot(a.iface)
        except (OSError, ValueError, KeyError):
            row.update(cpu_pct=None, ram_pct=None, tx_pct=None, error='Linux host counters unavailable')
            print(json.dumps(row, allow_nan=False), flush=True)
            return 2
        try:
            row.update(delta(old, new, a.link_bps))
        except ValueError as exc:
            row.update(cpu_pct=None, ram_pct=None, tx_pct=None, error=str(exc))
            errors += 1
        old = new
        print(json.dumps(row, allow_nan=False), flush=True)
    return 1 if errors else 0


if __name__ == '__main__':
    raise SystemExit(main())
