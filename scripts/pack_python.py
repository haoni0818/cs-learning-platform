"""Reproduce the on-demand browser runtime from the pinned, unmodified npm files.

Run with a local copy of pyodide-0.29.5.tgz. No installation or downloads.
"""
import gzip
from hashlib import sha256
import io
from pathlib import Path
import sys
import tarfile

SOURCE_SHA256 = "6749b10ee515a1458ecea36d860c8ce2a48366e85b3f92d749ad1840e4aff181"
NAMES = ("pyodide.js", "pyodide.asm.js", "pyodide.asm.wasm", "python_stdlib.zip", "pyodide-lock.json")


def pack(path):
    source = path.read_bytes()
    if sha256(source).hexdigest() != SOURCE_SHA256:
        raise ValueError("Expected the published pyodide 0.29.5 npm archive")
    data = io.BytesIO()
    with tarfile.open(fileobj=io.BytesIO(source), mode="r:gz") as tar:
        for name in NAMES:
            raw = tar.extractfile("package/" + name).read()
            data.write(len(raw).to_bytes(4, "little"))
            data.write(raw)
    return gzip.compress(data.getvalue(), mtime=0)


if __name__ == "__main__":
    if len(sys.argv) != 2:
        raise SystemExit("Usage: python scripts/pack_python.py <pyodide-0.29.5.tgz>")
    runtime = pack(Path(sys.argv[1]))
    target = Path(__file__).resolve().parents[1] / "deploy/vercel/python-0295.bin"
    target.write_bytes(runtime)
    print(target.name, len(runtime), sha256(runtime).hexdigest())
