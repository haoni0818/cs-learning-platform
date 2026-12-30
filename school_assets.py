"""Bundle the school page assets in source order.

web/school.html references dozens of stylesheets and deferred scripts; script
order is the dependency graph (modules publish window.* globals), so bundles
concatenate files in the exact order the page lists them. The JS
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
        base, relative = root / "web" / "school-ui", url[4:]
    else:
        base, relative = root / "web", url[1:]
    candidate = base / relative
    # A doubled slash ("//etc/x.css") makes `relative` absolute, which
    # would discard `base` entirely; ".." segments escape the same way.
    # Asset URLs must stay inside their base directory.
    if not candidate.resolve().is_relative_to(base.resolve()):
        raise ValueError(f"Asset URL escapes its directory: {url}")
    return candidate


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


# Match quoted strings as units. A CSS string can contain comment delimiters
# and backslash-continued lines. Keep legal notices and all inline comments.
_CSS_TOKEN = re.compile(rb"""'(?:[^'\\]|\\.)*'|"(?:[^"\\]|\\.)*"|/\*.*?\*/""", re.S)


def _compact_css(data):
    def keep(match):
        value = match[0]
        if (not value.startswith(b"/*") or value.startswith(b"/*!")
                or (match.start() and data[match.start() - 1] != 10)
                or data[match.end():match.end() + 1] not in (b"\n", b"\r", b"")
                or re.search(rb"copyright|licen[cs]e|@preserve|sourceMappingURL", value, re.I)):
            return value
        return b""
    return _CSS_TOKEN.sub(keep, data)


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
        content = path.read_bytes()
        if kind == "css" and not path.name.endswith(".min.css"):
            content = _compact_css(content)
        parts.append(b"/* " + url.encode() + b" */\n" + content)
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
    if "</head>" not in html:
        raise ValueError("school.html asset tags not found; review the page template")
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
