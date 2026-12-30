"""Teacher-only Meshy v2 asset preparation. See docs/MESHY.md.

No network without live=True. A paid stage also needs approve=True.
Never print or persist request bodies, provider responses or signed URLs.
"""
from __future__ import annotations

import argparse
from contextlib import closing
import getpass
from hashlib import sha256
import http.client
import json
import os
from pathlib import Path
import re
import sqlite3
import struct
import sys
import tempfile
from urllib.parse import urlsplit


ROOT = Path(__file__).resolve().parents[1]
TYPES = {"preview": "text-to-3d", "refine": "retexture"}
ACTIONS = (*TYPES, "status", "download", "recover")
MAX_GLB = 40 * 1024 * 1024 - 1
ID = re.compile(r"[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}")
STATES = {"PENDING", "IN_PROGRESS", "SUCCEEDED", "FAILED", "CANCELED"}


class AssetError(Exception):
    """Only fixed, non-sensitive messages may reach the local UI."""


def _require(ok, message="Invalid or unsupported Meshy response."):
    if not ok:
        raise AssetError(message)


def _brief(text):
    message = "Use a teacher-reviewed English art brief of 1–800 characters with no personal details or links."
    _require(isinstance(text, str) and 1 <= len(text) <= 800, message)
    clean = " ".join(text.split())
    clean = clean.translate(str.maketrans({"’": "'", "‘": "'", "“": '"', "”": '"', "–": "-", "—": "-"}))
    _require(clean.isascii() and clean.isprintable() and re.search("[A-Za-z]", clean), message)
    # Submission still requires a human review. Names cannot be reliably detected.
    sensitive = (r"@|://|www\.|[a-z0-9-]+\.[a-z]{2,}\b|(?:\d[\s().+-]*){7}|"
                 r"\b(?:my name|student id|student number|password|e-?mail|contact me|"
                 r"home address|api[_ -]?key|bearer|msy_|sk-)[\w-]*")
    _require(not re.search(sensitive, clean, re.I), message)
    return clean


def _http(host, path, limit, *, key=None, body=None):
    # Fixed HTTPS hosts. http.client follows no redirects or environment proxies.
    headers = {"Accept-Encoding": "identity"}
    if key:
        headers["Authorization"] = "Bearer " + key
    if body is not None:
        headers["Content-Type"] = "application/json"
    with closing(http.client.HTTPSConnection(host, timeout=40)) as connection:
        connection.request("POST" if body is not None else "GET", path, body, headers)
        with connection.getresponse() as response:
            _require(response.status in (200, 202), f"Meshy request returned HTTP {response.status}.")
            _require(response.getheader("Content-Encoding", "identity").lower() == "identity")
            length = response.getheader("Content-Length")
            if length is not None:
                _require(0 < int(length) <= limit, "Response size exceeds the limit.")
            data = response.read(limit + 1)
            _require(0 < len(data) <= limit and (length is None or len(data) == int(length)),
                     "Incomplete or oversized response.")
            delay = response.getheader("Retry-After", "")
            # Clamp provider Retry-After: 0 would poll every second and
            # an astronomical value would look like a hung studio.
            return data, min(300, max(5, int(delay))) if re.fullmatch(r"[0-9]{1,6}", delay) else 5


def _api(key, path, body=None):
    raw, delay = _http("api.meshy.ai", "/openapi/v2/" + path, 2 * 1024 * 1024, key=key, body=body)
    task = json.loads(raw)
    _require(isinstance(task, dict))
    return task, delay


def _download(url):
    error = "Expected a signed HTTPS asset from assets.meshy.ai."
    _require(isinstance(url, str) and url.isascii() and url.isprintable()
             and len(url) < 16384 and "\\" not in url and " " not in url, error)
    parts = urlsplit(url)
    _require(parts.scheme == "https" and parts.netloc == "assets.meshy.ai" and not parts.fragment
             and parts.path.startswith("/") and not parts.path.startswith("//") and parts.query, error)
    data, _ = _http("assets.meshy.ai", parts.path + "?" + parts.query, MAX_GLB)
    return data


def _validate_glb(data, private_text=()):
    """Require a static GLB 2.0 with one BIN chunk and embedded PNG/JPEG images."""
    error = "Expected a static self-contained GLB 2.0 under 40 MiB with embedded PNG or JPEG textures."
    _require(28 <= len(data) <= MAX_GLB and len(data) % 4 == 0, error)
    magic, version, size, n, kind = struct.unpack_from("<4sIII4s", data)
    _require((magic, version, size, kind) == (b"glTF", 2, len(data), b"JSON")
             and 0 < n <= min(len(data)-28, 4*1024*1024) and n % 4 == 0, error)
    length, chunk = struct.unpack_from("<I4s", data, 20+n)
    _require(chunk == b"BIN\0" and length == size - n - 28 and length > 0, error)
    doc = json.loads(data[20:20+n].decode("utf-8"))
    _require(doc["asset"]["version"] == "2.0" and doc.get("meshes")
             and not doc.get("skins") and not doc.get("animations"), error)
    stack = [doc]
    while stack:
        obj = stack.pop()
        if isinstance(obj, dict):
            _require(not ({"uri", "url", "targets"} & obj.keys()), error)
            stack.extend(obj.values())
        elif isinstance(obj, list):
            stack.extend(obj)
        elif isinstance(obj, str):
            _require(not re.search(r"assets\.meshy\.ai|data:|signature=", obj, re.I)
                     and not any(value and value in obj for value in private_text), error)
    buffers, views = doc["buffers"], doc["bufferViews"]
    used = buffers[0]["byteLength"]
    _require(len(buffers) == 1 and type(used) is int and 0 <= length-used <= 3, error)
    for view in views:
        start, count = view.get("byteOffset", 0), view["byteLength"]
        _require(view["buffer"] == 0 and type(start) is int and type(count) is int
                 and start >= 0 and count > 0 and start+count <= used, error)
    for image in doc.get("images", []):
        index = image["bufferView"]
        _require(type(index) is int and 0 <= index < len(views), error)
        view = views[index]
        start = 28 + n + view.get("byteOffset", 0)
        magic = {"image/png": b"\x89PNG\r\n\x1a\n", "image/jpeg": b"\xff\xd8\xff"}.get(image["mimeType"])
        _require(magic and view["byteLength"] >= len(magic) and data.startswith(magic, start), error)
    for mesh in doc["meshes"]:
        _require(mesh["primitives"], error)
        for primitive in mesh["primitives"]:
            index = primitive["attributes"]["POSITION"]
            _require(type(index) is int and 0 <= index < len(doc["accessors"]), error)
            position = doc["accessors"][index]
            _require(position["type"] == "VEC3" and type(position["count"]) is int
                     and 0 < position["count"] <= used, error)


def _save(path, data, private_text):
    _validate_glb(data, private_text)
    digest = sha256(data).hexdigest()
    if path.exists():
        _require(_matches(path, digest), "An unrelated file occupies the output path.")
        return digest
    fd, temp = tempfile.mkstemp(dir=path.parent, prefix=".meshy-")
    try:
        with os.fdopen(fd, "wb") as stream:
            stream.write(data)
            stream.flush()
            os.fsync(stream.fileno())
        os.link(temp, path)  # Publish atomically and never replace an existing file.
    finally:
        Path(temp).unlink(missing_ok=True)
    return digest


def _matches(path, digest):
    if not digest or path.is_symlink() or not path.is_file() or path.stat().st_size > MAX_GLB:
        return False
    with path.open("rb") as file:
        return sha256(file.read(MAX_GLB + 1)).hexdigest() == digest


def _request(stage, brief, db, folder):
    if stage == "preview":
        return dict(prompt=brief, ai_model="meshy-t2.5", target_polycount=25000,
                    should_texture=False, moderation=True, target_formats=["glb"])
    preview = db.execute("SELECT task_id, digest FROM jobs WHERE stage='preview'").fetchone()
    _require(preview and preview[0] and _matches(folder / "preview.glb", preview[1]),
             "Download and review this job's preview before approving textures.")
    return dict(input_task_id=preview[0], texture_model="meshy-7", texture_prompt=brief,
                enable_pbr=True, texture_resolution="2k", target_formats=["glb"])


def _encode(obj):
    return json.dumps(obj, sort_keys=True, separators=(",", ":")).encode("ascii")


def _result(stage, status, task_id=None, progress=0, delay=0, downloaded=False):
    return dict(stage=stage, status=status, task_id=task_id, progress=progress,
                retry_after=delay, downloaded=downloaded, filename=stage + ".glb")


def _execute(db, folder, action, stage, brief, key, task_id):
    path = folder / (stage + ".glb")
    db.execute("PRAGMA trusted_schema=OFF")
    db.execute("PRAGMA synchronous=FULL")
    db.execute("""CREATE TABLE IF NOT EXISTS jobs(
        stage TEXT PRIMARY KEY, request_hash TEXT NOT NULL, task_id TEXT UNIQUE, digest TEXT)""")
    row = db.execute("SELECT request_hash, task_id, digest FROM jobs WHERE stage=?", (stage,)).fetchone()
    sending = action in TYPES
    if sending:
        _require(not row, "Stage already reserved. Use status or recover instead of submitting again.")
        _require(not path.exists() and not path.is_symlink(), "Choose a new private job folder.")
        body = _encode(_request(stage, brief, db, folder))
        # Commit a unique reservation before the only paid POST. A crash or
        # timeout leaves the reservation in place, even if no ID was received.
        with db:
            db.execute("INSERT INTO jobs(stage,request_hash) VALUES (?,?)", (stage, sha256(body).hexdigest()))
        try:
            task, delay = _api(key, TYPES[stage], body)
            task_id = task.get("id")
            _require(isinstance(task_id, str) and ID.fullmatch(task_id))
        except (AssetError, ValueError, OSError, http.client.HTTPException):
            raise AssetError("Creation unconfirmed. Check Meshy history and use recover. Do not resubmit.") from None
    else:
        _require(row, "No local reservation for this stage.")
        if action == "recover":
            _require(not row[1], "Task ID already recorded. Use status.")
        else:
            task_id = row[1]
        _require(isinstance(task_id, str) and ID.fullmatch(task_id),
                 "No confirmed task ID. Check Meshy history and use recover.")
        task, delay = _api(key, "tasks/" + task_id)
        _require(task.get("id") == task_id)
        if action == "recover":
            _require(sha256(_encode(task.get("input"))).hexdigest() == row[0],
                     "Task input is unavailable or does not match this reservation.")
    _require(task.get("type") == TYPES[stage] and task.get("status") in STATES)
    if sending or action == "recover":
        with db:
            linked = db.execute("UPDATE jobs SET task_id=? WHERE stage=? AND task_id IS NULL", (task_id, stage))
            _require(linked.rowcount == 1, "Task already linked. Use status.")
    status = task["status"]
    progress = task.get("progress", 0)
    progress = progress if type(progress) is int and 0 <= progress <= 100 else 0
    downloaded = bool(row and _matches(path, row[2]))
    if action == "download" and status == "SUCCEEDED" and not downloaded:
        data = _download(task["output"]["model_urls"]["glb"])
        inputs = task.get("input") or {}
        digest = _save(path, data, (key, inputs.get("prompt"), inputs.get("texture_prompt")))
        with db:
            db.execute("UPDATE jobs SET digest=? WHERE stage=?", (digest, stage))
        downloaded = True
    waiting = status in ("PENDING", "IN_PROGRESS")
    return _result(stage, status, task_id, 100 if status == "SUCCEEDED" else progress,
                   max(1, delay) if waiting else 0, downloaded)


def run(action, out, *, brief=None, stage="preview", live=False, approve=False, task_id=None):
    """Synchronous teacher tool. Use a worker thread, with one directory per asset."""
    try:
        _require(action in ACTIONS and stage in TYPES, "Unknown action or stage.")
        stage = action if action in TYPES else stage
        if action in TYPES:
            brief = _brief(brief)
        path = Path(out)
        _require(path.is_absolute() and not str(path).startswith(("//", "\\\\")),
                 "Choose an absolute local directory outside the repository.")
        folder = path.resolve()
        _require(not folder.is_relative_to(ROOT) and folder.parent != folder,
                 "Choose a dedicated directory outside the repository.")
        if live is not True:
            return _result(stage, "DRY_RUN")
        _require(action not in TYPES or approve is True, "A paid stage requires explicit teacher approval.")
        key = os.environ.get("MESHY_API_KEY", "")
        _require(re.fullmatch(r"[!-~]{1,512}", key), "Set MESHY_API_KEY on the teacher machine.")
        database = folder / "meshy.jobs.sqlite3"
        _require(not database.is_symlink(), "Invalid job database location.")
        if action == "preview":
            folder.mkdir(mode=0o700, parents=True, exist_ok=True)
        else:
            _require(database.is_file(), "No job database in this directory.")
        with closing(sqlite3.connect(database)) as db:
            return _execute(db, folder, action, stage, brief, key, task_id)
    except AssetError:
        raise
    except (OSError, ValueError, TypeError, AttributeError, KeyError, IndexError, RecursionError,
            sqlite3.Error, http.client.HTTPException, struct.error, OverflowError):
        raise AssetError("Operation incomplete. Check the job directory and retry status before any new work.") from None


class _Parser(argparse.ArgumentParser):
    def error(self, message):
        # Never echo a brief or credential accidentally pasted as an option.
        self.exit(2, "Invalid arguments. See --help. Read the brief from standard input.\n")


def main():
    parser = _Parser(description=__doc__)
    parser.add_argument("action", choices=ACTIONS)
    parser.add_argument("--out", type=Path, required=True)
    parser.add_argument("--stage", choices=TYPES, default="preview")
    parser.add_argument("--task-id", help="Only for recovering a reserved job")
    parser.add_argument("--live", action="store_true", help="Allow network access")
    parser.add_argument("--approve", action="store_true", help="Approve this brief and one paid creation")
    args = vars(parser.parse_args())
    if args["action"] in TYPES:
        args["brief"] = (getpass.getpass("Teacher-reviewed English art brief (hidden): ")
                         if sys.stdin.isatty() else sys.stdin.read(802).rstrip("\r\n"))
    try:
        print(json.dumps(run(**args)))
    except AssetError as exc:
        parser.exit(1, str(exc) + "\n")


if __name__ == "__main__":
    main()
