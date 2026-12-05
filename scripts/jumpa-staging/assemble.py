#!/usr/bin/env python3
"""Combine raw client and host evidence without converting absent data to success."""
from __future__ import annotations
import argparse
import copy
import hashlib
import json
import math
from pathlib import Path


def strict_json(contents):
    def unique_keys(pairs):
        result = {}
        for key, value in pairs:
            if key in result:
                raise ValueError(f'duplicate JSON key: {key}')
            result[key] = value
        return result
    def reject_constant(value):
        raise ValueError(f'nonfinite JSON value: {value}')
    return json.loads(contents, object_pairs_hook=unique_keys, parse_constant=reject_constant)


def read_artifact(path):
    source = Path(path).resolve(strict=True)
    if not source.is_file():
        raise ValueError('artifact must be a regular local file')
    return source, source.read_bytes()


def assemble(plan_path, client_paths, host_paths, output, checks_path=None):
    _, contents = read_artifact(plan_path)
    plan = strict_json(contents)
    if not isinstance(plan, dict) or plan.get('scope') not in ('staging', 'fixture', 'local'):
        raise ValueError('plan must be an object with a valid scope')
    identities = plan.get('expected_identities')
    if (not isinstance(identities, list) or not identities
            or any(not isinstance(identity, str) or not identity for identity in identities)
            or len(set(identities)) != len(identities)):
        raise ValueError('plan expected_identities must be unique nonempty strings')
    if not isinstance(plan.get('checks'), dict):
        raise ValueError('plan checks must be an object')
    output = Path(output)
    if output.exists() or output.is_symlink():
        raise ValueError('output already exists; use a new run directory')
    output.parent.mkdir(parents=True, exist_ok=True)
    # Resolve the selected root once, then keep all generated paths underneath
    # it. An existing raw symlink must never redirect evidence writes elsewhere.
    root = output.parent.resolve(strict=True)
    output = root / output.name
    evidence = copy.deepcopy(plan)
    evidence.update(metrics=[], join=[], reconnect=[], raw_artifacts=[])
    raw = root / 'raw'
    if raw.is_symlink():
        raise ValueError('raw evidence directory must not be a symlink')
    raw.mkdir(exist_ok=True)
    if not raw.is_dir() or not raw.resolve(strict=True).is_relative_to(root):
        raise ValueError('raw evidence directory escapes the selected output root')

    def preserve(source, contents):
        digest = hashlib.sha256(contents).hexdigest()
        destination = raw / (digest[:16] + '-' + source.name)
        if raw.is_symlink() or destination.is_symlink() or not destination.resolve().is_relative_to(root):
            raise ValueError('artifact destination must not be a symlink or escape output root')
        if destination.exists():
            if not destination.is_file() or hashlib.sha256(destination.read_bytes()).hexdigest() != digest:
                raise ValueError('artifact collision')
        else:
            # Exclusive creation does not follow an existing/dangling symlink.
            # These are the same bytes parsed below, so mutation of a source
            # after reading cannot silently change the preserved evidence.
            with destination.open('xb') as handle:
                handle.write(contents)
        reference = str(destination.relative_to(root))
        evidence['raw_artifacts'].append({'path': reference, 'sha256': digest})
        return reference

    excluded = {'count': 0, 'first_timestamp_ms': None, 'last_timestamp_ms': None,
                'by_origin': {'client': 0, 'host': 0}}
    start, end = plan.get('start_ms'), plan.get('end_ms')
    valid_time = lambda value: type(value) in (int, float) and math.isfinite(value)
    has_window = valid_time(start) and valid_time(end) and start < end

    def append_metric(row, origin):
        stamp = row.get('timestamp_ms')
        if has_window and valid_time(stamp) and not start <= stamp <= end:
            excluded['count'] += 1
            excluded['by_origin'][origin] += 1
            first, last = excluded['first_timestamp_ms'], excluded['last_timestamp_ms']
            excluded['first_timestamp_ms'] = stamp if first is None else min(first, stamp)
            excluded['last_timestamp_ms'] = stamp if last is None else max(last, stamp)
        else:
            # Invalid/missing timestamps remain visible to the evaluator; no
            # fake window is invented for an unexecuted plan with null times.
            evidence['metrics'].append(row)

    seen_identities = set()
    for path in client_paths:
        source, contents = read_artifact(path)
        doc = strict_json(contents)
        if not isinstance(doc, dict):
            raise ValueError('client evidence must be an object')
        if doc.get('run_id') != plan.get('run_id') or doc.get('scope') != plan.get('scope'):
            raise ValueError('mixed client run_id or scope')
        identity = doc.get('identity')
        if not isinstance(identity, str) or identity not in identities or identity in seen_identities:
            raise ValueError('duplicate or unexpected client identity')
        seen_identities.add(identity)
        ref = preserve(source, contents)
        for field in ('metrics', 'join', 'reconnect'):
            rows = doc.get(field, [])
            if not isinstance(rows, list):
                raise ValueError(f'client {field} must be an array')
            for original in rows:
                if not isinstance(original, dict):
                    raise ValueError(f'client {field} rows must be objects')
                row = copy.deepcopy(original)
                if row.get('run_id') != plan['run_id'] or row.get('identity') != identity:
                    raise ValueError('mixed row run or identity')
                if 'scope' in row and row['scope'] != plan['scope']:
                    raise ValueError('mixed row scope')
                if field != 'metrics':
                    row['evidence'] = [ref]
                    evidence[field].append(row)
                else:
                    append_metric(row, 'client')
    for path in host_paths:
        source, contents = read_artifact(path)
        preserve(source, contents)
        for line in contents.decode('utf-8').splitlines():
            row = strict_json(line)
            if not isinstance(row, dict):
                raise ValueError('host evidence rows must be objects')
            if row.get('run_id') != plan.get('run_id') or row.get('scope') != plan.get('scope'):
                raise ValueError('mixed host run_id or scope')
            append_metric(row, 'host')
    if checks_path:
        source, contents = read_artifact(checks_path)
        checked = strict_json(contents)
        if not isinstance(checked, dict):
            raise ValueError('manual checks must be an object')
        if checked.get('run_id') != plan.get('run_id') or checked.get('scope') != plan.get('scope'):
            raise ValueError('manual check run or scope mismatch')
        if 'target' in checked and checked['target'] != plan.get('target'):
            raise ValueError('manual check target mismatch')
        checks = checked.get('checks', {})
        if not isinstance(checks, dict):
            raise ValueError('manual checks field must be an object')
        for check in checks.values():
            if not isinstance(check, dict):
                raise ValueError('manual gate must be an object')
            if 'scope' in check and check['scope'] != plan['scope']:
                raise ValueError('manual gate scope mismatch')
            if 'run_id' in check and check['run_id'] != plan['run_id']:
                raise ValueError('manual gate run mismatch')
        evidence['checks'].update(checks)
        preserve(source, contents)
    evidence['assembly'] = {'expected_clients': len(plan['expected_identities']), 'received_clients': len(seen_identities), 'missing_clients': sorted(set(plan['expected_identities']) - seen_identities),
                            'excluded_metrics': excluded, 'metric_window_filter': 'applied' if has_window else 'not_applied_missing_or_invalid_window'}
    serialized = json.dumps(evidence, indent=2, allow_nan=False) + '\n'
    with output.open('x') as f:
        f.write(serialized)
    return evidence


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('--plan', required=True)
    p.add_argument('--clients', nargs='*', default=[])
    p.add_argument('--host', nargs='*', default=[])
    p.add_argument('--checks')
    p.add_argument('--output', required=True)
    a = p.parse_args()
    evidence = assemble(a.plan, a.clients, a.host, a.output, a.checks)
    print(json.dumps({'status': 'ASSEMBLED_NOT_CERTIFIED', **evidence['assembly']}))


if __name__ == '__main__':
    try:
        main()
    except (ValueError, OSError, KeyError) as exc:
        raise SystemExit(f'assembly blocked: {exc}')
