#!/usr/bin/env python3
"""Offline, fail-closed JUMPA staging evidence evaluation (stdlib only).

Input evidence is not an attestation. A reviewer must verify the source files and
the isolated environment; this program never connects to a test endpoint.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import math
from pathlib import Path
import re
from typing import Any

SCHEMA_VERSION = 1
EVALUATOR_VERSION = "0.3.0"
LIMITS = {"loss_pct": 1, "jitter_ms": 30, "rtt_ms": 150,
          "cpu_pct": 70, "ram_pct": 80, "tx_pct": 60}
CLIENT_METRICS = ("loss_pct", "jitter_ms", "rtt_ms")
MANUAL_GATES = ("isolation", "admission", "recording", "android", "sustained_roster", "network_reconnect")
TARGETS = (50, 100, 150)


def number(value: Any) -> bool:
    if type(value) not in (int, float):
        return False
    try:
        return math.isfinite(value)
    except OverflowError:
        return False


def p95(values: list[float]) -> float:
    """Nearest-rank percentile; missing/nonfinite/negative values are not zero."""
    if not values or any(not number(v) or v < 0 for v in values):
        raise ValueError("p95 requires finite nonnegative numeric samples")
    return sorted(values)[math.ceil(0.95 * len(values)) - 1]


def check(status: str, *reasons: str, **details: Any) -> dict[str, Any]:
    result: dict[str, Any] = {"status": status, **details}
    if reasons:
        result["reasons"] = list(reasons[:20])
        if len(reasons) > 20:
            result["additional_reason_count"] = len(reasons) - 20
    return result


def combined_status(states: list[str], scope: str | None) -> str:
    for status in ("INVALID", "FAIL", "NOT_RUN"):
        if status in states:
            return status
    return "PASS" if scope == "staging" else "LOCAL_ONLY"


def nonempty_string(value: Any) -> bool:
    return isinstance(value, str) and bool(value.strip())


def unique_strings(value: Any) -> bool:
    return (isinstance(value, list) and bool(value)
            and all(nonempty_string(v) for v in value)
            and len(set(value)) == len(value))


def evidence_refs(value: Any, base: Path) -> tuple[list[str], list[str]]:
    """Return (missing, invalid); relative, contained, nonempty files only."""
    if value is None or value == []:
        return ["Evidence references are missing"], []
    if not isinstance(value, list) or any(not nonempty_string(x) for x in value):
        return [], ["Evidence must be an array of relative file paths"]
    missing, invalid = [], []
    root = base.resolve()
    for ref in value:
        path = Path(ref)
        if (path.is_absolute() or ".." in path.parts or "\\" in ref
                or re.match(r"^[a-zA-Z][a-zA-Z0-9+.-]*:", ref)):
            invalid.append(f"Unsafe evidence path: {ref}")
            continue
        target = (root / path).resolve()
        if not target.is_relative_to(root):
            invalid.append(f"Evidence path leaves evidence directory: {ref}")
        elif not target.is_file() or target.stat().st_size == 0:
            missing.append(f"Evidence file absent or empty: {ref}")
    return missing, invalid


def metadata_check(data: dict[str, Any]) -> dict[str, Any]:
    missing, invalid = [], []
    required = ("schema_version", "run_id", "scope", "target", "scenario",
                "start_ms", "end_ms", "expected_identities", "manifest")
    missing.extend(f"Missing {k}" for k in required if k not in data)
    if "schema_version" in data and (type(data["schema_version"]) is not int
                                      or data["schema_version"] != SCHEMA_VERSION):
        invalid.append("Unsupported schema_version")
    for key in ("run_id", "scenario"):
        if key in data and not nonempty_string(data[key]):
            invalid.append(f"Invalid {key}")
    if "scope" in data and data["scope"] not in ("fixture", "local", "staging"):
        invalid.append("scope must be fixture, local, or staging")
    target = data.get("target")
    if "target" in data and (type(target) is not int or target not in TARGETS):
        invalid.append("target must be 50, 100, or 150")
    ids = data.get("expected_identities")
    if "expected_identities" in data and (not unique_strings(ids) or len(ids) != target):
        invalid.append("expected_identities must contain exactly target unique identities")
    for key in ("start_ms", "end_ms"):
        if key in data and data[key] is None:
            missing.append(f"{key} has not been observed")
        elif key in data and (not number(data[key]) or data[key] < 0):
            invalid.append(f"{key} must be a nonnegative epoch timestamp in milliseconds")
    start, end = data.get("start_ms"), data.get("end_ms")
    if number(start) and number(end) and end <= start:
        invalid.append("end_ms must be after start_ms")
    manifest = data.get("manifest")
    if manifest is None:
        missing.append("Missing manifest")
    elif not isinstance(manifest, dict):
        invalid.append("manifest must be an object")
    else:
        keys = ("interval_ms", "steady_start_ms", "steady_end_ms", "source_sha",
                "environment_id", "expected_host_ids")
        missing.extend(f"Missing manifest.{k}" for k in keys if k not in manifest)
        for key in ("interval_ms", "steady_start_ms", "steady_end_ms"):
            if key in manifest and manifest[key] is None:
                missing.append(f"manifest.{key} has not been observed")
            elif key in manifest and (not number(manifest[key]) or manifest[key] < 0):
                invalid.append(f"Invalid manifest.{key}")
        interval = manifest.get("interval_ms")
        first, last = manifest.get("steady_start_ms"), manifest.get("steady_end_ms")
        if number(interval) and interval <= 0:
            invalid.append("interval_ms must be greater than zero")
        if all(number(v) for v in (first, last, start, end)):
            if not start <= first < last <= end:
                invalid.append("Steady window must be inside the run window")
        for key in ("source_sha", "environment_id"):
            if key in manifest and manifest[key] is None:
                missing.append(f"Missing manifest.{key}")
            elif key in manifest and not nonempty_string(manifest[key]):
                invalid.append(f"Invalid manifest.{key}")
        sha = manifest.get("source_sha")
        if isinstance(sha, str) and re.fullmatch(r"(?:[0-9a-f]{40}|[0-9a-f]{64})", sha) is None:
            invalid.append("manifest.source_sha must be a full lowercase hexadecimal Git commit SHA")
        if "expected_host_ids" in manifest and not unique_strings(manifest["expected_host_ids"]):
            invalid.append("manifest.expected_host_ids must contain unique host identifiers")
    return check("INVALID" if invalid else "NOT_RUN" if missing else "PASS", *(invalid + missing))


def metric_check(data: dict[str, Any], metric: str) -> dict[str, Any]:
    limit = LIMITS[metric]
    aggregation = "max" if metric == "ram_pct" else "p95_nearest_rank"
    details = {"limit": limit, "comparison": "<=", "aggregation": aggregation}
    manifest = data.get("manifest", {})
    if not isinstance(manifest, dict):
        return check("NOT_RUN", "Manifest is unavailable", **details)
    interval, first, last = (manifest.get(k) for k in
                             ("interval_ms", "steady_start_ms", "steady_end_ms"))
    owner_key = "identity" if metric in CLIENT_METRICS else "host_id"
    owners = data.get("expected_identities") if owner_key == "identity" else manifest.get("expected_host_ids")
    if not unique_strings(owners) or not all(number(x) for x in (interval, first, last)):
        return check("NOT_RUN", "Expected identities/hosts and steady window are required", **details)
    if interval <= 0 or last <= first:
        return check("INVALID", "Invalid steady window", **details)
    rows = data.get("metrics")
    if rows is None or rows == []:
        return check("NOT_RUN", "No metric samples", **details)
    if not isinstance(rows, list):
        return check("INVALID", "metrics must be an array of sample objects", **details)
    invalid, missing = [], []
    samples: dict[str, dict[float, float]] = {owner: {} for owner in owners}
    for index, row in enumerate(rows):
        if not isinstance(row, dict):
            invalid.append(f"metrics[{index}] is not an object")
            continue
        if metric not in row:
            continue
        owner, stamp, value = row.get(owner_key), row.get("timestamp_ms"), row[metric]
        if row.get("run_id") != data.get("run_id"):
            invalid.append(f"metrics[{index}] belongs to a different or missing run_id")
            continue
        if not isinstance(owner, str) or owner not in samples:
            invalid.append(f"metrics[{index}] has an unexpected or missing {owner_key}")
            continue
        if not number(stamp) or stamp < 0:
            invalid.append(f"metrics[{index}] has an invalid timestamp_ms")
            continue
        run_start, run_end = data.get("start_ms"), data.get("end_ms")
        if all(number(x) for x in (run_start, run_end)) and not run_start <= stamp <= run_end:
            invalid.append(f"metrics[{index}] is outside the run window")
            continue
        if not first <= stamp <= last:
            continue  # Ramp and cooldown are retained in source but not in steady p95.
        if value is None:
            missing.append(f"{owner}: {metric} is null at {stamp}")
            continue
        if (not number(value) or value < 0
                or (metric in ("loss_pct", "cpu_pct", "ram_pct") and value > 100)):
            invalid.append(f"metrics[{index}] has an invalid {metric}")
            continue
        if stamp in samples[owner]:
            invalid.append(f"{owner}: duplicate {metric} timestamp {stamp}")
            continue
        samples[owner][stamp] = value
    expected_samples = max(20, math.floor((last - first) / interval))
    summaries, pooled = {}, []
    for owner, points in samples.items():
        times = sorted(points)
        values = list(points.values())
        if len(times) < expected_samples:
            missing.append(f"{owner}: {len(times)} samples, need at least {expected_samples}")
        if times:
            if times[0] > first + interval or times[-1] < last - interval:
                missing.append(f"{owner}: samples do not cover both ends of the steady window")
            if any(b - a > 2 * interval for a, b in zip(times, times[1:])):
                missing.append(f"{owner}: sample gap exceeds twice interval_ms")
            value = max(values) if metric == "ram_pct" else p95(values)
            summaries[owner] = {"sample_count": len(values), "value": value}
            pooled.extend(values)
        else:
            summaries[owner] = {"sample_count": 0, "value": None}
    pooled_value = (max(pooled) if metric == "ram_pct" else p95(pooled)) if pooled else None
    worst = max((x["value"] for x in summaries.values() if x["value"] is not None), default=None)
    # Every SFU must meet the server limit. Pooling many idle servers must not
    # hide one saturated host. Client metrics keep the agreed pooled percentile.
    value = worst if owner_key == "host_id" else pooled_value
    details.update(value=value, sample_count=len(pooled), expected_samples_per_group=expected_samples,
                   groups=summaries, worst_group_value=worst, pooled_value=pooled_value,
                   threshold_scope="each_host" if owner_key == "host_id" else "all_participant_samples")
    status = "INVALID" if invalid else "FAIL" if value is not None and value > limit else "NOT_RUN" if missing else "PASS"
    return check(status, *(invalid + missing), **details)


def attempt_check(data: dict[str, Any], name: str, base: Path) -> dict[str, Any]:
    rows = data.get(name)
    planned = data.get("expected_identities")
    if not unique_strings(planned):
        return check("NOT_RUN", "Planned participant identities unavailable", limit=99, comparison=">=")
    if rows is None or rows == []:
        return check("NOT_RUN", f"No {name} attempts", limit=99, comparison=">=")
    if not isinstance(rows, list):
        return check("INVALID", f"{name} must be an array", limit=99, comparison=">=")
    invalid, missing = [], []
    seen, attempted, succeeded = set(), set(), set()
    successes, failures, durations = 0, 0, []
    for i, row in enumerate(rows):
        prefix = f"{name}[{i}]"
        if not isinstance(row, dict):
            invalid.append(f"{prefix} is not an object")
            continue
        identity, attempt_id = row.get("identity"), row.get("attempt_id")
        if row.get("run_id") != data.get("run_id"):
            invalid.append(f"{prefix} belongs to a different or missing run_id")
        if not isinstance(identity, str) or identity not in planned:
            invalid.append(f"{prefix} has unexpected identity")
            continue
        if not nonempty_string(attempt_id) or attempt_id in seen:
            invalid.append(f"{prefix} has missing or duplicate attempt_id")
            continue
        seen.add(attempt_id)
        attempted.add(identity)
        stamp = row.get("timestamp_ms")
        if not number(stamp) or stamp < 0:
            invalid.append(f"{prefix} has invalid timestamp_ms")
        elif all(number(data.get(k)) for k in ("start_ms", "end_ms")) and not data["start_ms"] <= stamp <= data["end_ms"]:
            invalid.append(f"{prefix} is outside the run window")
        for key in ("success", "media_received"):
            if type(row.get(key)) is not bool:
                invalid.append(f"{prefix}.{key} must be boolean")
        absent, unsafe = evidence_refs(row.get("evidence"), base)
        missing.extend(f"{prefix}: {x}" for x in absent)
        invalid.extend(f"{prefix}: {x}" for x in unsafe)
        ok = row.get("success") is True and row.get("media_received") is True
        if name == "reconnect":
            if type(row.get("fault_observed")) is not bool:
                invalid.append(f"{prefix}.fault_observed must be boolean")
            duration = row.get("duration_ms")
            if not number(duration) or duration < 0:
                invalid.append(f"{prefix}.duration_ms must be finite and nonnegative")
            else:
                durations.append(duration)
            ok = ok and row.get("fault_observed") is True
        if ok:
            successes += 1
            succeeded.add(identity)
        else:
            failures += 1
    missing_ids = sorted(set(planned) - attempted)
    if missing_ids:
        missing.append(f"{len(missing_ids)} planned identities have no attempt")
    attempts = successes + failures
    rate = 100 * successes / attempts if attempts else None
    failed = bool(attempts and successes * 100 < 99 * attempts)
    details: dict[str, Any] = {"value": rate, "limit": 99, "comparison": ">=",
                               "attempt_count": attempts, "success_count": successes,
                               "failure_count": failures, "missing_identities": missing_ids,
                               "unique_identities_attempted": len(attempted),
                               "unique_identities_successful": len(succeeded)}
    if durations:
        details["duration_p95_ms"] = p95(durations)
        details["duration_max_ms"] = max(durations)
    status = "INVALID" if invalid else "FAIL" if failed else "NOT_RUN" if missing or not attempts else "PASS"
    return check(status, *(invalid + missing), **details)


def manual_check(data: dict[str, Any], name: str, base: Path) -> dict[str, Any]:
    gates = data.get("checks", {})
    if not isinstance(gates, dict):
        return check("INVALID", "checks must be an object")
    gate = gates.get(name)
    if gate is None:
        return check("NOT_RUN", f"No {name} review evidence")
    if not isinstance(gate, dict):
        return check("INVALID", f"checks.{name} must be an object")
    state = gate.get("status")
    if state in (None, "NOT_RUN", "BLOCKED"):
        return check("NOT_RUN", str(gate.get("reason", f"{name} has not been verified")))
    if state not in ("PASS", "FAIL"):
        return check("INVALID", f"Unknown {name} status")
    missing, invalid = evidence_refs(gate.get("evidence"), base)
    if not nonempty_string(gate.get("reviewer")):
        missing.append("Reviewer identity is required")
    status = "INVALID" if invalid else "FAIL" if state == "FAIL" else "NOT_RUN" if missing else "PASS"
    return check(status, *(invalid + missing), reviewer=gate.get("reviewer"), evidence=gate.get("evidence", []))


def load_json(path: Path) -> Any:
    def unique_pairs(pairs: list[tuple[str, Any]]) -> dict[str, Any]:
        result: dict[str, Any] = {}
        for key, value in pairs:
            if key in result:
                raise ValueError(f"Duplicate JSON key: {key}")
            result[key] = value
        return result

    def reject_constant(value: str) -> None:
        raise ValueError(f"Invalid JSON numeric value: {value}")

    return json.loads(path.read_text(encoding="utf-8"), object_pairs_hook=unique_pairs,
                      parse_constant=reject_constant)


def digest(path: Path) -> str:
    result = hashlib.sha256()
    with path.open("rb") as handle:
        for block in iter(lambda: handle.read(1024 * 1024), b""):
            result.update(block)
    return result.hexdigest()


def evidence_inventory(data: dict[str, Any], base: Path) -> dict[str, Any]:
    """Hash distinct, contained evidence files once, including large recordings."""
    refs: set[str] = set()
    rows: list[Any] = []
    for name in ("join", "reconnect"):
        if isinstance(data.get(name), list):
            rows.extend(data[name])
    gates = data.get("checks")
    if isinstance(gates, dict):
        rows.extend(gates.values())
    for row in rows:
        if isinstance(row, dict) and isinstance(row.get("evidence"), list):
            refs.update(x for x in row["evidence"] if isinstance(x, str))
    result = {}
    for ref in sorted(refs):
        missing, invalid = evidence_refs([ref], base)
        if not missing and not invalid:
            path = (base / ref).resolve()
            result[ref] = {"sha256": digest(path), "size_bytes": path.stat().st_size}
    return result


def progression_check(data: dict[str, Any], previous: Path | None = None,
                      visited: set[Path] | None = None) -> dict[str, Any]:
    """Read-only preflight for a runner before starting a 100/150 load test."""
    visited = visited or set()
    target = data.get("target")
    if target == 50:
        return check("PASS", "Initial 50-participant stage needs no preceding capacity report")
    if target not in (100, 150):
        return check("NOT_RUN", "Valid target required for progression")
    if previous is None:
        return check("NOT_RUN", f"Verified preceding staging report for {target - 50} participants required")
    path = Path(previous).resolve()
    if path in visited:
        return check("INVALID", "Cycle in previous report chain")
    if not path.is_file():
        return check("NOT_RUN", "Previous report file is unavailable")
    try:
        report = load_json(path)
        if not isinstance(report, dict):
            raise ValueError("Previous report is not an object")
        manifest = data.get("manifest", {})
        environment = manifest.get("environment_id") if isinstance(manifest, dict) else None
        if (report.get("status") != "PASS" or report.get("scope") != "staging"
                or report.get("target") != target - 50):
            return check("FAIL", "Preceding capacity stage is not a staging PASS")
        if report.get("environment_id") != environment:
            return check("FAIL", "Preceding stage used a different environment_id")
        source = report.get("source", {})
        if not isinstance(source, dict) or not nonempty_string(source.get("evidence_file")):
            return check("NOT_RUN", "Previous report does not link its original evidence file")
        source_path = (path.parent / source["evidence_file"]).resolve()
        if not source_path.is_file():
            return check("NOT_RUN", "Original evidence for preceding stage is unavailable")
        if source.get("sha256") != digest(source_path):
            return check("INVALID", "Original evidence hash differs from preceding report")
        prior_data = load_json(source_path)
        if not isinstance(prior_data, dict):
            raise ValueError("Previous evidence is not an object")
        if prior_data.get("run_id") == data.get("run_id"):
            return check("INVALID", "Capacity stages must have separate run_id values")
        if number(prior_data.get("end_ms")) and number(data.get("start_ms")) and prior_data["end_ms"] > data["start_ms"]:
            return check("FAIL", "Preceding stage ended after the current stage began")
        chain = report.get("previous_report")
        prior_report = (path.parent / chain).resolve() if isinstance(chain, str) else None
        actual = evaluate(prior_data, source_path.parent, previous=prior_report, visited=visited | {path})
        if actual["status"] != "PASS" or actual["scope"] != "staging" or actual["target"] != target - 50:
            return check("FAIL", f"Preceding evidence re-evaluates as {actual['status']}")
        if actual.get("environment_id") != environment:
            return check("FAIL", "Original preceding evidence has a different environment_id")
        if not isinstance(report.get("evidence_inventory"), dict) or not report["evidence_inventory"]:
            return check("NOT_RUN", "Preceding report lacks evidence-file integrity hashes")
        if actual.get("evidence_inventory") != report["evidence_inventory"]:
            return check("INVALID", "A referenced evidence file changed after the preceding report")
        return check("PASS", "Original preceding evidence re-evaluated successfully",
                     previous_run_id=actual["run_id"], previous_target=actual["target"])
    except (OSError, ValueError, TypeError) as error:
        return check("INVALID", f"Cannot validate preceding stage: {error}")


def evaluate(data: Any, evidence_base: Path | str = ".", *, previous: Path | None = None,
             visited: set[Path] | None = None) -> dict[str, Any]:
    base = Path(evidence_base)
    if not isinstance(data, dict):
        return {"schema_version": SCHEMA_VERSION, "evaluator_version": EVALUATOR_VERSION,
                "status": "INVALID", "checks": {"metadata": check("INVALID", "Evidence must be an object")}}
    manifest = data.get("manifest", {})
    checks = {"metadata": metadata_check(data)}
    checks.update({key: metric_check(data, key) for key in LIMITS})
    checks.update({key: attempt_check(data, key, base) for key in ("join", "reconnect")})
    checks.update({key: manual_check(data, key, base) for key in MANUAL_GATES})
    checks["progression"] = progression_check(data, previous, visited or set())
    scope = data.get("scope")
    return {"schema_version": SCHEMA_VERSION, "evaluator_version": EVALUATOR_VERSION,
            "run_id": data.get("run_id"), "target": data.get("target"), "scope": scope,
            "scenario": data.get("scenario"), "start_ms": data.get("start_ms"), "end_ms": data.get("end_ms"),
            "environment_id": manifest.get("environment_id") if isinstance(manifest, dict) else None,
            "status": combined_status([item["status"] for item in checks.values()], scope),
            "checks": checks,
            "evidence_inventory": evidence_inventory(data, base),
            "limitations": ["Evidence files and reviewer assertions are not cryptographic proof of execution.",
                            "LOCAL_ONLY, fixture data, and incomplete runs cannot certify staging.",
                            "Only the named scenario and environment are covered by this report."]}


def markdown(report: dict[str, Any]) -> str:
    def cell(value: Any) -> str:
        return str(value).replace("|", "\\|").replace("\n", " ")

    lines = ["# Laporan QA JUMPA", "", f"**Status: {cell(report['status'])}**", "",
             f"Target: {cell(report.get('target'))} peserta; cakupan: {cell(report.get('scope'))}; "
             f"skenario: {cell(report.get('scenario'))}.", "",
             "| Pemeriksaan | Status | Nilai | Ambang | Catatan |",
             "|---|---|---:|---:|---|"]
    for name, result in report["checks"].items():
        value = result.get("value")
        value_text = "—" if value is None else f"{value:.6g}" if number(value) else cell(value)
        limit = f"{result.get('comparison', '')} {result['limit']}" if "limit" in result else "—"
        reasons = "; ".join(result.get("reasons", [])[:3])
        lines.append(f"| {cell(name)} | {result['status']} | {value_text} | {limit} | {cell(reasons)} |")
    lines.extend(["", "p95 memakai nearest-rank atas sampel valid pada jendela steady-state; RAM memakai maksimum.",
                  "Data yang tidak tersedia tidak diubah menjadi nol. Percobaan ulang join/reconnect tetap masuk denominator.", "",
                  "Laporan ini memeriksa kelengkapan dan konsistensi bukti; reviewer tetap harus memverifikasi asal bukti.", ""])
    return "\n".join(lines)


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("input", type=Path)
    parser.add_argument("--output", type=Path)
    parser.add_argument("--markdown", type=Path)
    parser.add_argument("--target", type=int, choices=TARGETS, help="Optional consistency check; does not override evidence")
    parser.add_argument("--previous", type=Path, help="Original preceding-stage report; evidence is re-evaluated")
    args = parser.parse_args()
    try:
        data = load_json(args.input)
        report = evaluate(data, args.input.parent, previous=args.previous)
        if args.target is not None and report.get("target") != args.target:
            report["status"] = "INVALID"
            report["checks"]["target_argument"] = check("INVALID", "--target differs from evidence.target")
        output_base = args.output.parent.resolve() if args.output else Path.cwd()
        import os
        report["source"] = {"evidence_file": os.path.relpath(args.input.resolve(), output_base),
                            "sha256": digest(args.input)}
        if args.previous:
            report["previous_report"] = os.path.relpath(args.previous.resolve(), output_base)
    except (OSError, ValueError, TypeError) as error:
        report = {"schema_version": SCHEMA_VERSION, "evaluator_version": EVALUATOR_VERSION,
                  "status": "INVALID", "checks": {"input": check("INVALID", str(error))}}
    encoded = json.dumps(report, indent=2, ensure_ascii=False, allow_nan=False) + "\n"
    if args.output:
        args.output.parent.mkdir(parents=True, exist_ok=True)
        args.output.write_text(encoded, encoding="utf-8")
    else:
        print(encoded, end="")
    if args.markdown:
        args.markdown.parent.mkdir(parents=True, exist_ok=True)
        args.markdown.write_text(markdown(report), encoding="utf-8")
    return 0 if report["status"] == "PASS" else 2 if report["status"] in ("NOT_RUN", "LOCAL_ONLY") else 1


if __name__ == "__main__":
    raise SystemExit(main())
