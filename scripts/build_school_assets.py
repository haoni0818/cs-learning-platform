"""Write the hashed school CSS/JS bundles and a manifest to a directory.

The school service bundles in memory (see school_assets.py); this script is
for inspecting or pre-building the same artefacts. Output is generated and
must not be committed. Set CS_SCHOOL_ASSETS=direct on the service to bypass
bundling while debugging.
"""
import argparse
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
if not __package__:
    sys.path.insert(0, str(ROOT))

import school_assets


def build(out):
    out = Path(out)
    out.mkdir(parents=True, exist_ok=True)
    css_urls, js_urls = school_assets.collect()
    manifest = {"css": None, "js": None, "sources": {"css": css_urls, "js": js_urls}}
    for kind in ("css", "js"):
        name, data = school_assets.bundle(kind)
        (out / name).write_bytes(data)
        manifest[kind] = {"file": name, "bytes": len(data)}
    (out / "manifest.json").write_text(
        json.dumps(manifest, indent=2) + "\n", "utf8")
    return manifest


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--out", type=Path, default=ROOT / "web" / "bundles",
                        help="Output directory (default: web/bundles, gitignored)")
    args = parser.parse_args()
    result = build(args.out)
    for kind in ("css", "js"):
        print(f"{result[kind]['file']}  {result[kind]['bytes']} bytes  "
              f"from {len(result['sources'][kind])} files")
