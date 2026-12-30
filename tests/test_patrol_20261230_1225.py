"""Patrol 2026-12-30 12:25 regressions.

- The Chapter 1 warm-up toggle showed/hid its drill panel with no
  aria-expanded/aria-controls, and the question-list expand button only
  gained aria-expanded after its first click.
- Four decorative icons built in JS (question-list state icon, journal
  chevron, records summary chevron, personal-set tag) lacked the
  aria-hidden the literal-HTML icons already carry.
- <time> elements for attempt stamps and invite expiry had no datetime
  attribute; table headers in the demo editors/eval panel and the
  teacher insights tables had no scope.
- The width splitter exposed a bare number with no aria-valuetext; the
  zoom <output> and the daily-XP meter had no contextual label; the
  focusable answer-editor section was unnamed; voice buttons put the
  microphone emoji into their accessible name.
- Smooth scrolling ignored prefers-reduced-motion, and 14px search
  fields made iOS zoom the page on focus (other fields are 16px).
- The production index must send exactly one copy of each policy
  header, including those applied globally by RequestLimits.
- Dead CSS for removed UI (cc-tail, pf-answer-box/pf-ans-label,
  tn-retrieval, practice-group) and a code-like voice question input
  without autocapitalize="none".
"""
import re
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


def read(*parts):
    return ROOT.joinpath(*parts).read_text("utf8")


class DisclosureStateTests(unittest.TestCase):
    def test_warmup_toggle_reports_expanded_state(self):
        js = read("web", "school-ui", "revision.js")
        self.assertIn("start.setAttribute('aria-expanded','false')", js)
        self.assertIn("start.setAttribute('aria-controls','rv-drill')", js)
        self.assertIn(
            "start.setAttribute('aria-expanded',String(!box.hidden))", js)

    def test_question_list_toggle_declares_state_up_front(self):
        html = read("web", "school.html")
        expand = re.search(r'<button[^>]*id="expand"[^>]*>', html)
        self.assertIsNotNone(expand)
        self.assertIn('aria-expanded="false"', expand.group(0))
        self.assertIn('aria-controls="navigator"', expand.group(0))
        collapse = re.search(r'<button[^>]*id="collapse"[^>]*>', html)
        self.assertIsNotNone(collapse)
        self.assertIn('aria-controls="navigator"', collapse.group(0))


class DecorativeIconTests(unittest.TestCase):
    def test_js_built_icons_are_aria_hidden(self):
        cases = [
            (("web", "school-ui", "navigation.js"),
             "icon.setAttribute('aria-hidden','true')"),
            (("web", "school-ui", "navigation.js"),
             "chevron.setAttribute('aria-hidden','true')"),
            (("web", "school-ui", "revision.js"),
             "node(summary,'i','','ti ti-chevron-right')"
             ".setAttribute('aria-hidden','true')"),
            (("web", "school-ui", "practice-sets.js"),
             "tagIcon.setAttribute('aria-hidden','true')"),
        ]
        for parts, needle in cases:
            self.assertIn(needle, read(*parts), "/".join(parts))


class SemanticMarkupTests(unittest.TestCase):
    def test_time_elements_carry_datetime(self):
        self.assertIn("stamp.dateTime=date.toISOString()",
                      read("web", "school.js"))
        self.assertIn("expiryTime.dateTime=expiry.toISOString()",
                      read("web", "school-ui", "accounts.js"))

    def test_table_headers_have_scope(self):
        editors = read("web", "editors.js")
        self.assertEqual(editors.count("th.scope='col'"), 2)
        self.assertIn("cell.scope='row'", editors)
        self.assertIn("th.scope='col'", read("web", "app.js"))
        insights = read("web", "school-ui", "insights.js")
        self.assertIn("node(tr,'th','',itemLabel).scope='col'", insights)
        self.assertIn("node(tr,'th','',name(r.view)).scope='row'", insights)

    def test_splitter_and_meters_have_text_labels(self):
        self.assertIn("aria-valuetext", read("web", "school-ui",
                                             "navigation.js"))
        self.assertIn("'Zoom level'",
                      read("web", "school-ui", "paper-drill.js"))
        self.assertIn("'XP today · '",
                      read("web", "school-ui", "community.js"))

    def test_answer_editor_group_is_named(self):
        editors = read("web", "editors.js")
        self.assertIn("node.setAttribute('role','group')", editors)
        self.assertIn("node.setAttribute('aria-label','Answer editor')",
                      editors)

    def test_voice_button_name_skips_emoji(self):
        self.assertIn("label.replace(/^[^A-Za-z]+/,'')",
                      read("web", "workspace.js"))


class MotionAndZoomTests(unittest.TestCase):
    def test_smooth_scroll_respects_reduced_motion(self):
        for name in ("editors.js", "workspace.js"):
            js = read("web", name)
            self.assertNotIn("behavior:'smooth'", js, name)
            self.assertIn("prefers-reduced-motion", js, name)

    def test_search_fields_are_16px_on_touch(self):
        for name, selector in [
                ("card-trail.css", ".cp-search input"),
                ("creator.css", ".cs-search input"),
                ("study-map.css", ".sm .sm-search input"),
                ("exam-badges.css", ".eb-search input")]:
            css = read("web", "school-ui", name)
            self.assertIn("@media(pointer:coarse){" + selector, css, name)
            self.assertIn("font-size:16px", css, name)


class ResponseHeaderTests(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        import httpx
        from production_api import app

        self.client = await self.enterAsyncContext(httpx.AsyncClient(
            transport=httpx.ASGITransport(app=app), base_url="http://test", trust_env=False))

    def check_headers(self, response, cache="no-store"):
        for name, value in [
            ("cache-control", cache), ("x-content-type-options", "nosniff"),
            ("referrer-policy", "no-referrer"), ("x-frame-options", "DENY"),
        ]:
            self.assertEqual(response.headers.get_list(name), [value], name)

    async def test_index_sends_nosniff_and_no_referrer(self):
        response = await self.client.get("/")
        self.assertEqual(response.status_code, 200)
        self.check_headers(response)
        self.assertIn("frame-ancestors 'none'", response.headers["content-security-policy"])

    async def test_only_successful_versioned_bundles_allow_public_caching(self):
        import school_assets

        for kind in ("css", "js"):
            name, data = school_assets.bundle_cached(kind)
            response = await self.client.get("/ui/" + name)
            self.assertEqual(response.status_code, 200)
            self.assertEqual(response.content, data)
            self.check_headers(response, school_assets.IMMUTABLE)
            stale = name.replace(name.split(".")[1], "000000000000")
            error = await self.client.get("/ui/" + stale)
            self.assertEqual(error.status_code, 404)
            self.check_headers(error)
        for path in ("/ui/icons.css", "/school.js", "/health/live"):
            response = await self.client.get(path)
            self.assertEqual(response.status_code, 200)
            self.check_headers(response)

    async def test_early_rejection_keeps_the_default_policy(self):
        result = await self.client.post("/health/live", content=b"x" * 65537)
        self.assertEqual(result.status_code, 413)
        self.check_headers(result)

    async def test_a_filename_or_cache_header_alone_cannot_make_a_response_public(self):
        import httpx
        import school_assets
        from production_api import RequestLimits, ui_asset
        from starlette.responses import Response

        async def dispatch(scope, receive, send):
            response = Response(headers={"Cache-Control": school_assets.IMMUTABLE})
            if scope["query_string"] == b"cookie":
                scope["endpoint"] = ui_asset
                response.headers["set-cookie"] = "example=1"
            await response(scope, receive, send)

        transport = httpx.ASGITransport(app=RequestLimits(dispatch))
        async with httpx.AsyncClient(transport=transport, base_url="http://test", trust_env=False) as client:
            path = "/ui/" + school_assets.bundle_cached("js")[0]
            self.check_headers(await client.get(path))
            self.check_headers(await client.get(path + "?cookie"))


class HeaderAndInputTests(unittest.TestCase):

    def test_voice_question_input_skips_autocapitalise(self):
        html = read("web", "school-voice.html")
        tag = re.search(r'<input[^>]*id="question"[^>]*>', html)
        self.assertIsNotNone(tag)
        self.assertIn('autocapitalize="none"', tag.group(0))


class DeadCssTests(unittest.TestCase):
    def test_removed_ui_styles_stay_removed(self):
        self.assertNotIn(".cc-tail",
                         read("web", "school-ui", "chapter-class.css"))
        paper_filter = read("web", "school-ui", "paper-filter.css")
        self.assertNotIn(".pf-answer-box", paper_filter)
        self.assertNotIn(".pf-ans-label", paper_filter)
        self.assertNotIn(".tn-retrieval",
                         read("web", "school-ui", "notes.css"))
        self.assertNotIn(".practice-group", read("web", "style.css"))


if __name__ == "__main__":
    unittest.main()
