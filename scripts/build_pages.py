"""Build a self-contained, ungraded GitHub Pages project site in a new directory."""
import argparse
from hashlib import sha256
from pathlib import Path
import sys
from tempfile import TemporaryDirectory

ROOT = Path(__file__).resolve().parents[1]
if not __package__:
    sys.path.insert(0, str(ROOT))

from scripts import build_vercel


PUBLISHED = (build_vercel.PUBLISHED - {"vercel.json"}) | {".nojekyll"}


def _replace(text, old, new, count=1):
    if text.count(old) != count:
        raise ValueError(f"Review the updated guest template before publishing: {old}")
    return text.replace(old, new)


def _render(bundle):
    def read(name):
        return (bundle / name).read_text("utf-8")

    home = read("index.html")
    # All links resolve from the current project directory, including nested
    # previews and a custom domain. No school origin is supplied to the builder.
    for name in ("", "bit-stack.svg", "study.css", "park-sample.html?example=1", "notes.html"):
        home = _replace(home, f'href="/{name}"', f'href="./{name}"', 2 if name == "notes.html" else 1)
    for name in ("recall.js", "study.js"):
        home = _replace(home, f'src="/{name}"', f'src="./{name}"')

    # A newly loaded page must not mix a cached scheduler with a later client.
    version = sha256(b"\0".join((bundle / name).read_bytes() for name in
                                ("study.js", "study.css", "recall.js", "bank.json"))).hexdigest()[:12]
    for name in ("study.css", "recall.js", "study.js"):
        home = _replace(home, f'"./{name}"', f'"./{name}?v={version}"')
    client = _replace(read("study.js"), "fetch('/bank.json'", f"fetch('./bank.json?v={version}'")
    client = _replace(client, "'/'+file+'.svg'", "'./'+file+'.svg'")
    # Projects under one github.io origin otherwise share the same progress key.
    client = _replace(client, "const key='cs-guest-ch1-v1';",
                      "const key='cs-guest-ch1-v1:'+new URL('./',location.href).pathname;")

    notes = _replace(read("notes.html"), "\n  CS Learning\n", '\n  <a href="./#today">← Today</a>\n')
    notes = _replace(notes, 'href="park-sample.html?', 'href="./park-sample.html?')

    # Preserve the reviewed scene and its exact script hash. park-sample.html
    # selects the in-memory demo. Its CSP permits only blob connections.
    park = _replace(read("park-sample.html"), 'href="/#chapter1" hidden id="back">← Chapter 1',
                    'href="./#today" id="back">← Today')
    park = _replace(park, 'Each chapter earns you one addition to a place your whole class shares.',
                    'Try one addition per sample student. Reload to reset this preview.')
    park = _replace(park, 'Everyone in this class can see it.', 'Only visible in this tab.')
    park = _replace(park, '<a href="https://kenney.nl/assets/nature-kit" target="_blank" rel="noreferrer">Kenney</a>',
                    'Kenney Nature Kit (CC0)')
    if ('location.pathname.endsWith("/park-sample.html")' not in park
            or "connect-src blob:;" not in park or "script-src 'sha256-" not in park):
        raise ValueError("Review the offline park mode and CSP before publishing")
    pages = {"index.html": home, "notes.html": notes, "park-sample.html": park}
    for name, html in pages.items():
        if html.count('http-equiv="Content-Security-Policy"') != 1:
            raise ValueError(f"Missing or ambiguous security policy in {name}")
        pages[name] = _replace(html, '<meta charset="utf-8">',
                               '<meta charset="utf-8"><meta name="referrer" content="no-referrer">')
    return {**pages, "study.js": client, ".nojekyll": ""}


def build(out):
    path = Path(out).expanduser()
    target = path.resolve()
    if target.is_relative_to(ROOT) or target.exists() or path.is_symlink():
        raise ValueError("--out must be a new directory outside the repository")
    target.parent.mkdir(parents=True, exist_ok=True)
    with TemporaryDirectory(dir=target.parent) as temp:
        bundle = build_vercel.build(Path(temp) / "guest").parent
        edits = _render(bundle)
        target.mkdir()
        for name in sorted(PUBLISHED):
            data = edits[name].encode("utf-8") if name in edits else (bundle / name).read_bytes()
            with (target / name).open("xb") as stream:
                stream.write(data)
    return target / "index.html"


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--out", type=Path, required=True, help="New directory outside the repository")
    args = parser.parse_args()
    try:
        index = build(args.out)
    except (OSError, ValueError) as exc:
        parser.error(str(exc))
    print(f"Built {index.parent} ({len(PUBLISHED)} public files)")
