"""Bundle the school page assets without changing their order or content.

web/school.html references dozens of stylesheets and deferred scripts; script
order is the dependency graph (modules publish window.* globals), so bundles
concatenate the exact files in the exact order the page lists them. The JS
bundle is deliberately not split by role: one page serves students and
teachers and the role is only known after sign-in, so a role split would
either reorder execution or still download every bundle.

Bundles are generated, never committed. Names carry a content hash, which is
what makes the immutable cache header safe: changed content, new URL.
"""
import hashlib
import os
import re
from pathlib import Path

ROOT = Path(__file__).parent
PAGE = ROOT / "web" / "school.html"
ASSET_TAG = re.compile(
    r'<link rel="stylesheet" href="(?P<css>/[^"]+\.css)">'
    r'|<script src="(?P<js>/[^"]+\.js)" defer></script>\n?')
BUNDLE_NAME = re.compile(r"^bundle\.([a-f0-9]{12})\.(css|js)$")
IMMUTABLE = "public, max-age=31536000, immutable"


def mode():
    """CS_SCHOOL_ASSETS=direct restores one request per source file."""
    return "direct" if os.environ.get("CS_SCHOOL_ASSETS") == "direct" else "bundle"


def _source(url, root=ROOT):
    if url.startswith("/ui/"):
        return root / "web" / "school-ui" / url[4:]
    return root / "web" / url[1:]


def collect(html=None, root=ROOT):
    """Asset URLs in page order, split by kind, order preserved per kind."""
    if html is None:
        html = (root / "web" / "school.html").read_text("utf8")
    css, js = [], []
    for match in ASSET_TAG.finditer(html):
        (css if match.group("css") else js).append(match.group("css") or match.group("js"))
    if not css or not js:
        raise ValueError("school.html asset tags not found; review the page template")
    return css, js


def bundle(kind, root=ROOT):
    """Return (filename, bytes) for the css or js bundle."""
    css, js = collect(root=root)
    urls = css if kind == "css" else js
    separator = b"\n" if kind == "css" else b"\n;\n"
    parts = []
    for url in urls:
        path = _source(url, root)
        if path.resolve(strict=True) != path or not path.is_file():
            raise ValueError(f"Expected a regular source file at {url}")
        parts.append(b"/* " + url.encode() + b" */\n" + path.read_bytes())
    data = separator.join(parts)
    digest = hashlib.sha256(data).hexdigest()[:12]
    return f"bundle.{digest}.{kind}", data


_cache = {}


def bundle_cached(kind):
    if kind not in _cache:
        _cache[kind] = bundle(kind)
    return _cache[kind]


def render(html=None):
    """Page HTML with every asset tag replaced by the two bundle tags."""
    if html is None:
        html = PAGE.read_text("utf8")
    if mode() == "direct":
        return html
    css_name, _ = bundle_cached("css")
    js_name, _ = bundle_cached("js")
    tags = (f'<link rel="stylesheet" href="/ui/{css_name}">\n'
            f'<script src="/ui/{js_name}" defer></script>\n')
    rendered, count = ASSET_TAG.subn("", html)
    if count < 2:
        raise ValueError("school.html asset tags not found; review the page template")
    return rendered.replace("</head>", tags + "</head>", 1)


def lookup(asset):
    """Bundle bytes for a hashed bundle filename, else None."""
    match = BUNDLE_NAME.match(asset)
    if not match:
        return None
    name, data = bundle_cached(match.group(2))
    return data if name == asset else None
