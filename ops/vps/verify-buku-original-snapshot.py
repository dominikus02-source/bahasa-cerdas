#!/usr/bin/env python3
"""Verify a quiesced, isolated book-media snapshot, never restoring live data."""
import argparse
import hashlib
import json
import os
import re
import stat
from pathlib import Path

UUID = re.compile(r"[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}")
SHA = re.compile(r"[0-9a-f]{64}")
COMPLETE = {"PENDING", "VERIFIED", "PUBLISHED", "RETIRED"}


def private_path(path, directory=False):
    if path.resolve(strict=True) != path.absolute():
        raise ValueError("noncanonical or symlink path")
    mode = path.lstat().st_mode
    if mode & 0o077 or not (stat.S_ISDIR(mode) if directory else stat.S_ISREG(mode)):
        raise ValueError("non-private or unexpected file type")


def sha256(path):
    with path.open("rb") as f:
        return hashlib.file_digest(f, "sha256").hexdigest()


def verify(root):
    root = root.absolute()
    private_path(root, True)
    catalog = root / "catalog.json"
    dump = root / "catalog.dump"
    index = root / "manifest.json"
    media = root / "media"
    for path in (catalog, dump, index):
        private_path(path)
    private_path(media, True)
    manifest = json.loads(index.read_text())
    if set(manifest) != {"catalog.json", "catalog.dump"}:
        raise ValueError("unexpected manifest")
    if not dump.stat().st_size:
        raise ValueError("empty database archive")
    for path in (catalog, dump):
        if sha256(path) != manifest[path.name]:
            raise ValueError("catalog or dump hash mismatch")
    rows = json.loads(catalog.read_text())
    if not isinstance(rows, list):
        raise ValueError("catalog must contain a row list")
    expected = {}
    seen = set()
    for row in rows:
        key = row["id"]
        if not UUID.fullmatch(key) or key in seen or not SHA.fullmatch(row["sha256"]):
            raise ValueError("invalid or duplicate catalog asset")
        seen.add(key)
        size = row["size_bytes"]
        if type(size) is not int or not 1 <= size <= 33554432:
            raise ValueError("invalid catalog asset size")
        status = row["status"]
        if status in COMPLETE:
            expected[key + ".media"] = (size, row["sha256"])
        elif status != "FAILED":
            raise ValueError("unresolved uploading or unknown status")
    if set(os.listdir(media)) != set(expected):
        raise ValueError("unexpected, partial or missing files; reconcile manually")
    for filename, (size, checksum) in expected.items():
        path = media / filename
        private_path(path)
        if path.stat().st_size != size or sha256(path) != checksum:
            raise ValueError("asset integrity mismatch")
    return len(expected)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("snapshot", type=Path)
    try:
        print(f"Verified private snapshot: {verify(parser.parse_args().snapshot)} complete assets.")
    except (OSError, ValueError, KeyError, TypeError) as exc:
        # Error text deliberately excludes asset metadata / filenames.
        parser.exit(1, f"Snapshot verification failed ({type(exc).__name__}); reconcile privately.\n")
