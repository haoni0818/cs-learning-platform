"""The committed tabler.min.css is a pruned subset, not the full framework.

Regenerate with scripts/audit_tabler_usage.py from a pristine upstream
copy; see docs/tabler-usage.md for the usage audit behind the subset.
"""
import gzip
import importlib.util
import re
import unittest
from pathlib import Path

import school_assets

ROOT = Path(__file__).resolve().parent.parent
SUBSET = ROOT / "web" / "school-ui" / "tabler.min.css"

spec = importlib.util.spec_from_file_location(
    "audit_tabler_usage", ROOT / "scripts" / "audit_tabler_usage.py")
audit = importlib.util.module_from_spec(spec)
spec.loader.exec_module(audit)

# Classes the school and voice pages actually render with; losing any of
# these rules is a visual regression.
CORE_CLASSES = {
    "btn", "btn-primary", "btn-outline-primary", "btn-outline-danger",
    "btn-sm", "card", "card-body", "form-control", "form-select",
    "form-check-input", "form-label", "list-group", "list-group-flush",
    "navbar", "input-icon", "input-icon-addon", "visually-hidden", "w-100",
}


class TablerSubset(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.css = SUBSET.read_text("utf8")
        cls.defined = audit.defined_classes(cls.css)

    def test_license_header_kept(self):
        self.assertIn("Tabler v1.8.2", self.css[:512])
        self.assertIn("Licensed under MIT", self.css[:512])
        self.assertTrue((SUBSET.parent / "LICENSE-Tabler.txt").exists())

    def test_subset_is_small(self):
        # Full framework: 764,517 bytes. Subset ceiling leaves headroom
        # for a few more used components without silently regrowing.
        self.assertLess(len(self.css.encode()), 120_000)

    def test_core_classes_still_defined(self):
        self.assertEqual(CORE_CLASSES - self.defined, set())
        self.assertEqual(
            {"show", "active", "is-invalid", "was-validated",
             "theme-dark", "form-check"} - self.defined, set())

    def test_every_scanned_used_class_is_defined(self):
        # Scan against the subset's own class set: any class the app uses
        # that Tabler defines must survive pruning. (Classes whose only
        # upstream selectors also name an unused component, e.g. .copied
        # in .code-block-copy.copied, never applied and are excluded by
        # construction; CORE_CLASSES pins the ones that must exist.)
        used = audit.scan_usage(self.defined)
        self.assertTrue(CORE_CLASSES <= set(used))
        self.assertEqual(set(used) - self.defined, set())

    def test_no_dead_component_selectors(self):
        keep = set(audit.scan_usage(self.defined)) | set(audit.MANUAL_KEEP)
        present = audit.present_data_attributes()
        def check(css):
            for prelude, body in audit.parse_rules(css):
                stripped = re.sub(r"/\*.*?\*/", "", prelude,
                                  flags=re.S).strip()
                if body is None:
                    continue
                if stripped.startswith("@"):
                    if not stripped.startswith("@keyframes"):
                        check(body)
                    continue
                for selector in audit.split_top(stripped):
                    self.assertTrue(
                        audit._keep_selector(selector, keep, present),
                        selector)
        check(self.css)

    def test_referenced_variables_are_defined(self):
        own = ""
        for path in (ROOT / "web").rglob("*.css"):
            if path.name != "tabler.min.css":
                own += path.read_text("utf8", errors="ignore")
        defined = set(re.findall(r"(--[\w-]+)\s*:", self.css + own))
        # Only references without a fallback must resolve; upstream
        # references e.g. var(--tblr-link-opacity,1) whose definition
        # lives in the unused .link-opacity-* utilities, and the app sets
        # some of its own variables from JS.
        referenced = set(re.findall(r"var\(\s*(--[\w-]+)\s*\)", self.css))
        self.assertEqual(referenced - defined, set())

    def test_animation_names_have_keyframes(self):
        upstream = {
            "animated-dots", "blink", "gradient-animation", "otp-caret-blink",
            "placeholder-glow", "placeholder-wave", "progress-bar-stripes",
            "progress-indeterminate", "pulse", "rotate-360", "shake",
            "spinner-border", "spinner-grow", "status-pulsate-main",
            "status-pulsate-secondary", "status-pulsate-tertiary", "tada",
            "text-shimmer", "text-shimmer-in", "vector-map-line",
        }
        referenced = set()
        for value in re.findall(r"animation(?:-name)?:([^;}]+)", self.css):
            referenced.update(upstream & set(audit.TOKEN_RE.findall(value)))
        keyframes = set(re.findall(r"@keyframes ([\w-]+)", self.css))
        self.assertEqual(referenced - keyframes, set())

    def test_bundle_contains_subset_and_shrinks(self):
        _name, data = school_assets.bundle("css")
        self.assertIn(b"/* /ui/tabler.min.css */\n" + self.css.encode(), data)
        # Pre-subset bundle: 1,164,622 bytes raw, 184,832 gzip.
        self.assertLess(len(data), 1_164_622 - 500_000)
        self.assertLess(len(gzip.compress(data, 9)), int(184_832 * 0.6))

    def test_bundle_has_no_dead_today_classes(self):
        # The goals banner / guided hero / ritual card were removed from
        # the Today renderers; their CSS must not creep back into the
        # bundle (it pushed the gzip size over the budget above).
        _name, data = school_assets.bundle("css")
        for dead in (b".sp-goals", b".sp-goal-count", b".sp-goal-track",
                     b".sp-route", b".sp-copy", b".sp-actions", b".sp-hero",
                     b".sp-ritual", b".sp-daily-body", b".cr-banner", b".cr-node", b".cr-preview"):
            self.assertNotIn(dead, data)


if __name__ == "__main__":
    unittest.main()
