#!/usr/bin/env python3
"""Read-only structural preflight for an approved digital-book image bundle."""
import argparse
import json
from pathlib import Path
import re
import sys

SKUS = re.compile(r"(?:TERANG-KATA-[1-6]|JELAJAH-KATA-[7-9]|CAKRAWALA-KATA-1[0-2])-(?:UMUM|KK)")
MAX_SIZE = 4 * 1024 * 1024


def validate(root: Path, sku: str) -> int:
    if not SKUS.fullmatch(sku):
        raise ValueError("Kode edisi tidak terdaftar")
    book = root / sku
    if book.is_symlink() or not book.is_dir():
        raise ValueError("Folder edisi harus berupa direktori privat asli")
    index = book / "index.json"
    if index.is_symlink() or not index.is_file() or index.stat().st_size > 1024:
        raise ValueError("index.json hilang atau tidak valid")
    manifest = json.loads(index.read_bytes())
    total = manifest.get("halaman") if isinstance(manifest, dict) else None
    if type(total) is not int or not 1 <= total <= 600:
        raise ValueError("Jumlah halaman di indeks harus 1–600")
    expected = {f"{n:03}.jpg" for n in range(1, total + 1)} | {"index.json"}
    actual = {p.name for p in book.iterdir()}
    missing, extra = expected - actual, actual - expected
    if missing or extra:
        raise ValueError(f"Berkas kurang: {len(missing)}; tambahan: {len(extra)}")
    for n in range(1, total + 1):
        page = book / f"{n:03}.jpg"
        if page.is_symlink() or not page.is_file() or not 4 <= page.stat().st_size <= MAX_SIZE:
            raise ValueError(f"Berkas halaman {n} tidak valid")
        with page.open("rb") as stream:
            start = stream.read(2)
            stream.seek(-2, 2)
            if start != bytes((255, 216)) or stream.read(2) != bytes((255, 217)):
                raise ValueError(f"Halaman {n} bukan JPEG utuh")
    return total


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("root", type=Path, help="Direktori induk aset privat")
    parser.add_argument("edisi", nargs="+", help="Satu atau lebih kode edisi yang disetujui")
    args = parser.parse_args()
    try:
        root = args.root.resolve(strict=True)
        for edition in args.edisi:
            print(f"LULUS struktur {edition}: {validate(root, edition)} halaman")
    except (OSError, ValueError) as exc:
        print(f"GAGAL preflight: {exc}", file=sys.stderr)
        return 1
    print("Tetap periksa kesesuaian edisi dan hasil visual terhadap sumber yang disetujui.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
