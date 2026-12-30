"""UI naming stays unified and every school hash route has a title.

The registry is docs/ui-naming.md; the school route table is
web/school-ui/route-titles.js. A new route or a deprecated display name
must fail here instead of drifting back in.
"""
import re
import shutil
import subprocess
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SCHOOL_UI = [ROOT / "web/school.html", ROOT / "web/school.js",
             *sorted((ROOT / "web/school-ui").glob("*.js"))]
PUBLIC_UI = [ROOT / "deploy/vercel/index.html",
             *sorted((ROOT / "deploy/vercel").glob("*.js"))]

# Every school hash route, enumerated from the route handlers in
# web/school.js and web/school-ui/*.js. Sub-paths (#papers/<id>,
# #chapter1-papers/<unit>) share their base route's title.
EXPECTED_ROUTES = {
    "today", "tasks", "map", "parts", "progress", "library", "records",
    "recall", "quick-review", "flashcards", "chapter1", "chapter2",
    "chapter1-papers", "chapter2-papers", "papers", "answers", "community",
    "achievements", "creator", "impact", "relay", "checkpoint", "timed",
    "daily", "daily-history", "quick-check", "materials", "class",
    "chapter-class", "marking", "bank", "insights", "verification", "aggregate", "transfer",
    "daily-review",
}
# Hash-looking literals that are not page routes: the preview/invite
# fragment selectors, an aria-labelledby id, and the '#chapter' + n prefix.
NON_ROUTES = {"view", "invite", "co-modal-title", "chapter"}

DEPRECATED = [
    r"\bMistake book\b",
    r"\bMy progress\b",
    r"\bClass feed\b",
    r"\bStudy history\b",
    r"\bMy feedback\b",
    r"\bTimed paper\b",
    r"""['"]Feed['"]""",
    r"""['"]Papers['"]""",
]
# Reasonable exceptions: an action on the student's data, not an entry name.
ALLOWED = {"deploy/vercel/import-profile.js": ["Copy my progress"]}


def route_table():
    source = (ROOT / "web/school-ui/route-titles.js").read_text("utf-8")
    titles = {(a or b or ""): c for a, b, c in
              re.findall(r"^\s{4}(?:'([\w-]+)'|(\w+)|''):\s*'([^']+)'",
                         source.split("const aliases")[0], re.M)}
    aliases = {(a or b): c for a, b, c in
               re.findall(r"^\s{4}(?:'([\w-]+)'|(\w+)):\s*'([\w-]+)'",
                          source.split("const aliases")[1], re.M)}
    return source, titles, aliases


class Naming(unittest.TestCase):
    def test_registry_document_exists_and_names_the_pairs(self):
        doc = (ROOT / "docs/ui-naming.md").read_text("utf-8")
        for canonical, deprecated in [
                ("Community", "Feed"), ("Mistakes", "Mistake book"),
                ("Past papers", "Papers"), ("Progress", "My progress"),
                ("History", "Study history"), ("Today", None),
                ("Homework", None), ("Flashcards", None)]:
            self.assertIn(canonical, doc)
            if deprecated:
                self.assertIn(deprecated, doc)

    def test_every_school_route_has_a_title(self):
        _, titles, aliases = route_table()
        self.assertTrue(EXPECTED_ROUTES <= titles.keys(),
                        EXPECTED_ROUTES - titles.keys())
        self.assertTrue(all(titles.values()))
        # Scan the UI sources so a newly added route cannot slip in
        # without a title (or an alias) registered.
        found = set()
        for path in SCHOOL_UI:
            text = path.read_text("utf-8")
            found.update(re.findall(r"'#([a-z][a-z0-9-]*)'", text))
            found.update(re.findall(r"'#([a-z][a-z0-9-]*)/'", text))
        # Colour literals such as '#fff' are not routes; every real route
        # name contains a non-hex letter.
        found = {name for name in found
                 if not re.fullmatch(r"[0-9a-f]{3,8}", name)}
        unknown = found - titles.keys() - aliases.keys() - NON_ROUTES
        self.assertEqual(unknown, set())

    def test_aliases_land_on_registered_routes(self):
        _, titles, aliases = route_table()
        self.assertEqual(aliases.get("feed"), "community")
        for alias, target in aliases.items():
            self.assertIn(target, titles, alias)
            self.assertNotIn(alias, titles, alias)

    def test_no_deprecated_display_names_in_ui_sources(self):
        # Phrase names match in any case; the quoted-label patterns stay
        # case-sensitive so internal keys such as view==='feed' pass.
        patterns = [re.compile(p, re.I) if "\\b" in p else re.compile(p)
                    for p in DEPRECATED]
        offences = []
        for path in SCHOOL_UI + PUBLIC_UI:
            relative = path.relative_to(ROOT).as_posix()
            for number, line in enumerate(
                    path.read_text("utf-8").splitlines(), 1):
                if any(ok in line for ok in ALLOWED.get(relative, [])):
                    continue
                if any(p.search(line) for p in patterns):
                    offences.append(f"{relative}:{number}: {line.strip()}")
        self.assertEqual(offences, [])

    def test_title_format_and_wiring(self):
        source, _, _ = route_table()
        self.assertIn(" · CS Learning", source)
        page = (ROOT / "web/school.html").read_text("utf-8")
        self.assertLess(page.index("/ui/route-titles.js"),
                        page.index("/school.js"))
        # The /ui/ allowlist must serve the new script.
        api = (ROOT / "production_api.py").read_text("utf-8")
        self.assertIn("'route-titles.js':'text/javascript'", api)
        # Public titles all use the same format.
        study = (ROOT / "deploy/vercel/study.js").read_text("utf-8")
        for line in study.splitlines():
            if "document.title=" in line:
                self.assertIn("CS Learning", line, line)

    @unittest.skipUnless(shutil.which("node"), "node is required")
    def test_route_titles_behaviour(self):
        script = r"""
const fs = require('fs');
const vm = require('vm');
const listeners = {};
const replaced = [];
const sandbox = {
  console,
  HashChangeEvent: class { constructor(type) { this.type = type; } },
  document: {title: ''},
  location: {hash: '#feed', pathname: '/', search: '?x=1'},
  history: {
    state: {keep: 1},
    pushState(state, title, url) { sandbox.location.hash = url.slice(url.indexOf('#')); },
    replaceState(state, title, url) {
      replaced.push(url);
      const at = url.indexOf('#');
      sandbox.location.hash = at < 0 ? '' : url.slice(at);
    }
  },
  window: null
};
sandbox.window = {
  addEventListener: (type, fn) => { listeners[type] = fn; },
  dispatchEvent: event => { listeners[event.type]?.(); return true; }
};
sandbox.window.window = sandbox.window;
vm.createContext(sandbox);
vm.runInContext(fs.readFileSync(process.argv[1], 'utf8'), sandbox);
const assert = require('assert');
// #feed redirects to Community on load, preserving path and query.
assert.equal(sandbox.location.hash, '#community');
assert.equal(replaced[0], '/?x=1#community');
assert.equal(sandbox.document.title, 'Community · CS Learning');
const routes = sandbox.window.RouteTitles;
assert.equal(routes.titleFor('#recall'), 'Mistakes · CS Learning');
assert.equal(routes.titleFor('#papers/9618_s22_13_q1'), 'Past papers · CS Learning');
assert.equal(routes.titleFor('#past-papers/9618_s22_13_q1'), 'Past papers · CS Learning');
assert.equal(routes.canonical('#past-papers/9618_s22_13_q1'), '#papers/9618_s22_13_q1');
assert.equal(routes.canonical('#mistakes'), '#recall');
assert.equal(routes.canonical('#homework'), '#tasks');
assert.equal(routes.canonical('#today'), null);
assert.equal(routes.titleFor(''), 'CS Learning · Cambridge 9618');
// pushState navigation (no hashchange) still updates the title.
sandbox.history.pushState(null, '', '#progress');
assert.equal(sandbox.document.title, 'Progress · CS Learning');
// The preview selector fragment is never rewritten or retitled.
sandbox.location.hash = '#view=' + 'a'.repeat(32);
routes.apply();
assert.equal(sandbox.document.title, 'Progress · CS Learning');
// A later hashchange to an alias redirects and retitles.
sandbox.location.hash = '#mistakes';
listeners.hashchange();
assert.equal(sandbox.location.hash, '#recall');
assert.equal(sandbox.document.title, 'Mistakes · CS Learning');
"""
        result = subprocess.run(
            ["node", "-e", script,
             str(ROOT / "web/school-ui/route-titles.js")],
            capture_output=True, text=True)
        self.assertEqual(result.returncode, 0, result.stderr)


if __name__ == "__main__":
    unittest.main()
