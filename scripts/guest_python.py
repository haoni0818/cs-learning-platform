"""Build an isolated, on-demand Python worker for the public study client."""
from base64 import b64encode
from hashlib import sha256
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1] / "deploy/vercel"
ASSETS = {"python-runner.html", "python-notices.txt", "python-0295.bin"}


def runtime():
    raw = (ROOT / "python-0295.bin").read_bytes()
    if sha256(raw).hexdigest() != "97d13d5e4b632d4c77c998070f12fdeb18fdc28e780c1b995d8f1bdeebbc5b52":
        raise ValueError("Unexpected Python runtime")
    source = (ROOT / "oop-check.py").read_text("utf-8")
    worker = (ROOT / "python-worker.js").read_text("utf-8").replace("/*PROGRAM*/null", json.dumps(source))
    script = (ROOT / "python-host.js").read_text("utf-8").replace("/*WORKER*/null", json.dumps(worker))
    if "</script" in script.lower():
        raise ValueError("Bad host code")
    digest = b64encode(sha256(script.encode()).digest()).decode()
    frame = f"""<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="referrer" content="no-referrer">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'sha256-{digest}' 'wasm-unsafe-eval'; worker-src blob:; connect-src 'none'; base-uri 'none'; form-action 'none'">
<title>Python practice worker</title></head><body><script>{script}</script></body></html>"""
    return {"python-runner.html": frame.encode(), "python-0295.bin": raw,
            "python-notices.txt": (ROOT / "python-notices.txt").read_bytes().replace(b"\r\n", b"\n")}
