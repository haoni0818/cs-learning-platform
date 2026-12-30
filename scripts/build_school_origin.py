"""Package the approved static classroom build with the school-only Node gateway."""

import argparse
import hashlib
import json
from pathlib import Path
import re
import shutil
import tempfile

REPO = Path(__file__).resolve().parents[1]
PROJECT = "cs9618-feedback-7i6ef1"
ASSETS = frozenset("""
bank.json bit-stack.svg board.html cards.svg chapter-flag.svg choice-checks.json cloud.js coast.svg course.js grove.svg
index.html jenny-jia.webp meadow.svg notes.html park-sample.html pyright-1403.js python-0295.bin
python-editor.js python-notices.txt python-runner.html recall.js sprout.svg starlight.svg
study.css study.js summit.svg teacher.html
""".split())


def replace_once(text, old, new):
    if text.count(old) != 1:
        raise ValueError("Unexpected frontend version. Check the school integration before building.")
    return text.replace(old, new)


def transform(client, origin):
    key = re.search(r"const project='" + PROJECT + r"',key='([A-Za-z0-9_-]{30,80})';", client)
    if not key:
        raise ValueError("Expected the configured classroom project.")
    client = replace_once(client, key[0], f"const project='{PROJECT}';")
    client = replace_once(client, "'https://firestore.googleapis.com/v1/'+documents", "'/_school/db'")
    client = replace_once(client, "'https://identitytoolkit.googleapis.com/v1/accounts:'", "'/_school/auth/'")
    client = replace_once(client, "'https://securetoken.googleapis.com/v1/token?key='+key", "'/_school/token'")
    if client.count("?key='+key") != 4:
        raise ValueError("Unexpected authentication call sites.")
    client = client.replace("?key='+key", "'")
    # Some browsers send Origin: null on same-origin POSTs with no-referrer.
    # Send only the origin, never a path, query or fragment.
    client = replace_once(client, "referrerPolicy:'no-referrer',signal:controller.signal,\n        body:form",
                          "referrerPolicy:'origin',signal:controller.signal,\n        body:form")
    client = replace_once(client, "'https://'+project+'.web.app'", json.dumps(origin))
    client = replace_once(client, "'https://learn9618.web.app'", "projectOrigin")
    if "googleapis.com" in client or key[1] in client:
        raise ValueError("Direct Firebase access remains.")
    return client.encode(), key[1]


def build(source, dest, origin):
    source, dest = source.resolve(strict=True), dest.resolve()
    if not re.fullmatch(r"https://(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}", origin):
        raise ValueError("Supply a dedicated HTTPS hostname without a trailing slash.")
    if (dest.exists() or dest.is_relative_to(source) or dest.is_relative_to(REPO)
            or any((p / ".git").exists() for p in dest.parents)):
        raise ValueError("Choose a new folder outside the input and any repository.")
    # Direct classroom builds contain an empty Pages marker. Staged
    # classroom exports omit it. Never serve or copy the marker.
    files = list(source.iterdir())
    if any(p.is_symlink() or not p.is_file() for p in files):
        raise ValueError("Expected only regular classroom assets.")
    assets = {p.name for p in files}
    if ".nojekyll" in assets and (source / ".nojekyll").stat().st_size == 0:
        assets.remove(".nojekyll")
    if assets != ASSETS:
        raise ValueError("Expected only the reviewed static classroom assets, without links or folders.")
    cloud, key = transform((source / "cloud.js").read_text(encoding="utf-8"), origin)
    version = hashlib.sha256(cloud).hexdigest()[:12]
    dest.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=dest.parent) as tmp:
        root = Path(tmp) / "gateway"
        public = root / "public"
        public.mkdir(parents=True)
        for name in assets:
            target = public / name
            if name == "cloud.js":
                target.write_bytes(cloud)
            elif name in {"index.html", "teacher.html"}:
                text = (source / name).read_bytes().decode("utf-8")
                text, count = re.subn(r"connect-src [^;\"]*googleapis\.com[^;\"]*", "connect-src 'self'", text)
                text, refs = re.subn(r"cloud\.js\?v=[a-f0-9]{12}", "cloud.js?v=" + version, text)
                if count != 1 or refs != 1 or "googleapis.com" in text:
                    raise ValueError("Check page CSP and cloud.js script path.")
                target.write_bytes(text.encode())
            else:
                shutil.copyfile(source / name, target)
        config = root / "config.json"
        config.write_text(json.dumps({"origin": origin, "webKey": key, "assets": sorted(assets)}), encoding="utf-8")
        config.chmod(0o600)
        for name in ("server.cjs", "encoding.cjs", "configure-origin.cjs", "README.md"):
            shutil.copyfile(REPO / "deploy/school_origin" / name, root / name)
        root.rename(dest)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--input", type=Path, required=True)
    parser.add_argument("--out", type=Path, required=True)
    parser.add_argument("--origin", required=True)
    args = parser.parse_args()
    build(args.input, args.out, args.origin)
