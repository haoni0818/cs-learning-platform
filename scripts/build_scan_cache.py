"""Offline only. Build a private, pixel-verified WebP sidecar for a reviewed release.

Run with a local Pillow build that includes WebP support:
    python scripts/build_scan_cache.py /private/catalog.sqlite3
Keep catalog.scans.sqlite3 outside the web root, mounted read-only beside the
catalogue. Only approve the reported manifest digest after verifying the build.
"""
from __future__ import annotations

import argparse
from concurrent.futures import ThreadPoolExecutor
from contextlib import closing
from hashlib import sha256
from io import BytesIO
import json
import os
from pathlib import Path
import sqlite3
import sys
import tempfile

from PIL import Image, features

if __name__ == "__main__":
    sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from question_bank import Catalog
from scripts.publish_full_bank import EXPECTED, inspect_bank


def encode(png):
    with Image.open(BytesIO(png), formats=["PNG"]) as source:
        if source.n_frames != 1 or max(source.size) > 16383:
            return None
        buffer = BytesIO()
        source.save(buffer, "WEBP", lossless=True, exact=True, method=3, quality=80)
        data = buffer.getvalue()
        # A variant must save both 10% of the source and at least 1 KiB.
        if len(png) - len(data) < 1024 or len(data) * 10 > len(png) * 9:
            return None
        with Image.open(BytesIO(data), formats=["WEBP"]) as decoded:
            if decoded.size != source.size or decoded.n_frames != 1:
                raise ValueError("WebP dimensions or frame count changed")
            # Compare every channel, including RGB behind fully transparent pixels.
            # Bounded strips avoid two additional full-size RGBA working copies.
            for y in range(0, source.height, 256):
                box = (0, y, source.width, min(y + 256, source.height))
                if (source.crop(box).convert("RGBA").tobytes() !=
                        decoded.crop(box).convert("RGBA").tobytes()):
                    raise ValueError("WebP pixel verification failed")
    return data


def build(bank, workers, replace=False):
    if not features.check("webp"):
        raise RuntimeError("Pillow requires local WebP support")
    target = bank.path.with_suffix(".scans.sqlite3")
    if target.is_symlink() or target == bank.path:
        raise ValueError("Invalid sidecar location")
    if target.exists():
        if not replace:
            raise FileExistsError("A scan cache exists. Use --replace to rebuild it.")
        with closing(sqlite3.connect(target.as_uri() + "?mode=ro&immutable=1", uri=True)) as old:
            if old.execute("PRAGMA application_id").fetchone()[0] != 0x5343414E:
                raise ValueError("Refusing to replace an unrelated database")
    _, approved, _ = inspect_bank(bank, EXPECTED)

    def prepare(qid):
        png = bank.get_image(qid, published_only=False)
        key = approved[qid]["png_sha256"]
        if not png or sha256(png).hexdigest() != key:
            raise ValueError("Source changed after release verification")
        return key, len(png), encode(png)

    source_bytes = delivery_bytes = eligible = 0
    entries = {}
    fd, temp = tempfile.mkstemp(prefix=".scans-", suffix=".tmp", dir=target.parent)
    os.close(fd)
    try:
        with closing(sqlite3.connect(temp)) as db:
            db.executescript("""
                PRAGMA application_id = 0x5343414E;
                CREATE TABLE scans (png_sha256 TEXT PRIMARY KEY, webp BLOB NOT NULL) WITHOUT ROWID;
                CREATE TABLE manifest (id INTEGER PRIMARY KEY CHECK(id=1), content BLOB NOT NULL);
            """)
            with ThreadPoolExecutor(max_workers=workers) as pool:
                for key, size, data in pool.map(prepare, approved):
                    source_bytes += size
                    delivery_bytes += len(data) if data else size
                    if data:
                        eligible += 1
                        if key not in entries:
                            entries[key] = sha256(data).hexdigest()
                            db.execute("INSERT INTO scans VALUES (?,?)", (key, data))
            manifest = json.dumps(entries, sort_keys=True, separators=(",", ":")).encode("ascii")
            db.execute("INSERT INTO manifest VALUES (1,?)", (manifest,))
            db.commit()
        os.replace(temp, target)
    finally:
        Path(temp).unlink(missing_ok=True)
    return dict(questions=len(approved), webp_questions=eligible, distinct_scans=len(entries),
                source_bytes=source_bytes, delivery_bytes=delivery_bytes,
                savings_percent=round(100 * (1 - delivery_bytes / source_bytes), 2),
                cache_bytes=target.stat().st_size, manifest_sha256=sha256(manifest).hexdigest())


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("catalog", type=Path)
    parser.add_argument("--workers", type=int, choices=range(1, 5), default=3)
    parser.add_argument("--replace", action="store_true", help="Atomically refresh the existing sidecar")
    args = parser.parse_args()
    print(json.dumps(build(Catalog(args.catalog), args.workers, args.replace), indent=2))
