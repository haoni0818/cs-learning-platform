"""Optional read-only transport variants for already authorised exam PNGs."""
from __future__ import annotations

from contextlib import closing
from functools import lru_cache
from hashlib import sha256
import json
from pathlib import Path
import re
import sqlite3


# Pin the offline builder's verified PNG -> WebP digest map independently of SQLite.
# A different encoder version may require a new reviewed digest before deployment.
MANIFEST_SHA256 = "0c78f009e5ba8ce3e01d5f39a5d5c49bec0ca26428704486d17a2d23e4446ea3"


def accepts_webp(accept: str) -> bool:
    """Opt in only for an explicit, positive image/webp preference."""
    if not isinstance(accept, str):
        return False
    preferred = False
    for entry in accept.lower().split(","):
        media, sep, options = entry.strip().partition(";")
        if media.strip() != "image/webp":
            continue
        if sep:
            # Accept-params other than q (e.g. level=1) are legal and
            # must not veto an otherwise positive WebP preference, but
            # parameters without any q stay malformed (never opt in).
            saw_quality = False
            for param in options.split(";"):
                name, eq, value = param.partition("=")
                if name.strip() != "q":
                    continue
                saw_quality = True
                quality = eq and re.fullmatch(
                    r"\s*(0(?:\.\d{0,3})?|1(?:\.0{0,3})?)\s*", value)
                if not quality or float(quality[1]) == 0:
                    return False
            if not saw_quality:
                return False
        preferred = True
    return preferred


@lru_cache(maxsize=1)
def _approved(content: bytes, expected: str):
    if sha256(content).hexdigest() != expected:
        raise ValueError("Unrecognised scan manifest")
    return json.loads(content)


def read_webp(catalog: str | None, png: bytes) -> bytes | None:
    """A miss or unavailable cache must leave the verified original usable."""
    if not catalog:
        return None
    try:
        path = Path(catalog).resolve(strict=True).with_suffix(".scans.sqlite3")
        if path.is_symlink() or not path.is_file():
            return None
        key = sha256(png).hexdigest()
        uri = path.as_uri() + "?mode=ro&immutable=1"
        with closing(sqlite3.connect(uri, uri=True, timeout=0.05)) as db:
            db.execute("PRAGMA trusted_schema=OFF")
            db.setlimit(sqlite3.SQLITE_LIMIT_LENGTH, 8 * 1024 * 1024)
            proof = db.execute("SELECT content FROM manifest WHERE id=1 AND length(content)<=262144").fetchone()
            if not proof:
                return None
            expected = _approved(proof[0], MANIFEST_SHA256).get(key)
            if not expected:
                return None
            row = db.execute("SELECT webp FROM scans WHERE png_sha256=? AND length(webp)<?",
                             (key, len(png))).fetchone()
            if row and sha256(row[0]).hexdigest() == expected:
                return row[0]
    except (OSError, sqlite3.Error, TypeError, ValueError, RecursionError, AttributeError):
        pass
    return None
