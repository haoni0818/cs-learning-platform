"""Run the built class site in Chromium against fresh local Firebase emulators.

See docs/WEEKLY.md for the full command. This test never uses a live project.
"""
import csv
from datetime import datetime, timedelta, timezone
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from io import StringIO
import json
import os
from pathlib import Path
import secrets
import sys
from tempfile import TemporaryDirectory
from threading import Thread
from urllib.error import HTTPError
from urllib.parse import urlsplit
from urllib.request import ProxyHandler, Request, build_opener

from playwright.sync_api import expect, sync_playwright

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from scripts import build_class_pages as site
from tests.test_weekly_python import SOURCES

PROJECT = "demo-weekly-9618"
AUTH = "http://127.0.0.1:9099"
STORE = "http://127.0.0.1:8188"
DOCS = f"{STORE}/v1/projects/{PROJECT}/databases/(default)/documents"
KEY = "AIza" + "x" * 35
SHEET = "/classWeeks/g12/sheets/2026-w2"
COMMENT = "Good wraparound. Explain the empty case."
local = build_opener(ProxyHandler({}))


def request(url, token=None, data=None, method="GET", status=200):
    req = Request(url, method=method, headers={"Content-Type": "application/json"})
    if token:
        req.add_header("Authorization", "Bearer " + token)
    if data is not None:
        req.data = json.dumps(data).encode()
    try:
        with local.open(req, timeout=12) as reply:
            assert reply.status == status, f"Expected {status}, got {reply.status}"
            return json.load(reply)
    except HTTPError as error:
        if error.code != status:
            raise


def fixture(path, fields):
    # Emulator admin access is limited to seeding members and advancing the
    # age of the test records. Browser requests always use Auth-issued tokens.
    request(DOCS + path, "owner", {"fields": fields}, "PATCH")


def account(code, course, role="student"):
    password = secrets.token_urlsafe(20)
    user = request(f"{AUTH}/identitytoolkit.googleapis.com/v1/accounts:signUp?key={KEY}",
                   data={"email": code.lower() + "@class.invalid", "password": password,
                         "returnSecureToken": True}, method="POST")
    fixture("/members/" + user["localId"], {k: {"stringValue": v} for k, v in
            {"code": code, "course": course, "role": role}.items()})
    return dict(code=code, password=password, uid=user["localId"], token=user["idToken"])


def build(directory):
    index = site.build(directory, {"project": site.PROJECT, "key": KEY})
    # Change only this temporary build. Keep the real CSP, app and REST adapter.
    for path in (index, index.parent / "teacher.html", index.parent / "cloud.js"):
        script = path.name == "cloud.js"
        source = path.read_text(encoding="utf-8").replace(site.PROJECT, PROJECT)
        for hostname in ("identitytoolkit.googleapis.com", "securetoken.googleapis.com",
                         "firestore.googleapis.com"):
            origin = "https://" + hostname
            assert origin in source, f"Check Firebase endpoint in {path.name}"
            replacement = STORE if hostname.startswith("firestore.") else AUTH
            if script and replacement == AUTH:
                replacement += "/" + hostname
            source = source.replace(origin, replacement)
        path.write_text(source, encoding="utf-8")
    return index.parent


class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def click(scope, label):
    scope.get_by_role("button", name=label, exact=True).click()


def homework_page(teacher):
    teacher.locator('[data-section="homework"]').click()
    expect(teacher.locator("#class-course")).to_have_value("g11")
    expect(teacher.locator("#teacher-papers")).to_be_visible()


def weekly_page(teacher):
    teacher.locator('[data-tab="weekly"]').click()
    tools = teacher.locator("#weekly-tools")
    expect(tools).to_be_visible()
    return tools


def sign_in(page, base, user, first=True, route="weekly"):
    page.goto(base + "/#" + route)
    click(page, "Sign in to open homework")
    page.fill("#student-code", user["code"])
    page.fill("#student-password", user["password"])
    page.locator(".student-login button[type=submit]").click()
    if first:
        click(page, "Not now")
    if route != "weekly":
        return
    click(page, "Open assignment →")
    return page.locator(".wk-student")


def publish(tools, grade, week=2):
    tools.get_by_label("School year starts in").fill("2026")
    tools.get_by_label("Week number").fill(str(week))
    click(tools, "Publish to " + grade)
    expect(tools.get_by_role("button", name="Submissions & checks")).to_have_count(week - 1)


def coding(page, second_page, base, teacher, learner, peer):
    work = sign_in(page, base, learner)
    source = work.locator(".wk-source")
    answer = SOURCES["queue"]
    broken = answer.replace("(self.front + self.count) % len(self.jobs)",
                            "self.front + self.count\n        if rear >= len(self.jobs):\n            return False")
    source.fill(broken)
    click(work, "Save private draft")
    expect(work).to_contain_text("Answers saved privately")
    draft = DOCS + SHEET + "/drafts/" + learner["uid"]
    request(draft, teacher["token"], status=403)
    request(draft, peer["token"], status=403)
    request(DOCS + SHEET + "/private/prompts", learner["token"], status=403)
    assert "process" not in request(draft, learner["token"])["fields"]
    other = sign_in(second_page, base, learner, first=False)
    expect(other.locator(".wk-source")).to_have_value(broken)
    source.fill(broken + "# Saved from the first tab")
    click(work, "Save private draft")
    expect(work).to_contain_text("Answers saved privately")
    other.locator(".wk-source").fill("# Unsaved work on the second device")
    click(other, "Save private draft")
    expect(other).to_contain_text("Account copy · Private draft V1")
    expect(other).to_contain_text("Saved from the first tab")
    expect(other.locator(".wk-source")).to_have_value("# Unsaved work on the second device")
    print("Private draft, concurrent edits and teacher-only prompts checked")
    click(work, "Check code")
    expect(work.locator(".wk-report")).to_contain_text("4 / 5", timeout=20000)
    source.fill(answer)
    click(work, "Check code")
    expect(work.locator(".wk-report")).to_contain_text("5 / 5", timeout=20000)
    click(work, "Trace one case")
    for guess in ("3", "1"):
        work.locator(".wk-plan input").fill(guess)
        click(work, "Check prediction")
    expect(work.locator(".wk-plan:has(input)")).to_contain_text("Correct.")
    work.get_by_text("Review my answer · optional").click()
    click(work, "I need help")
    work.locator("select").select_option("debug")
    click(work, "Share summary with teacher")
    click(work, "Submit V1")
    expect(work).to_contain_text("Submitted to your teacher")
    version = DOCS + SHEET + "/versions/" + learner["uid"] + "_1"
    request(version, peer["token"], status=403)
    request(draft, learner["token"], status=404)
    fields = request(version, teacher["token"])["fields"]
    assert fields["answers"]["arrayValue"]["values"][0]["stringValue"].strip() == answer.strip()
    assert fields["help"]["arrayValue"]["values"] == [{"stringValue": "debug"}]
    assert len(fields["process"]["arrayValue"]["values"]) == 1
    print("G12 queue tested in Chromium (4/5 → 5/5), trace corrected, V1 persisted with consent")


def follow_up(tools, student, learner):
    expect(tools.get_by_role("button", name="Send to student")).to_have_count(0)
    # Age just the two timestamps checked by the rules. The new retest and its
    # createTime must come from a normal teacher write under the actual rules.
    stamp = (datetime.now(timezone.utc) - timedelta(days=8)).isoformat()
    key = learner["uid"] + "_1"
    for target in ("versions/" + key, "checks/" + key + "_now"):
        fixture(f"{SHEET}/{target}?updateMask.fieldPaths=received",
                {"received": {"timestampValue": stamp}})
    click(tools, "Refresh submissions")
    click(tools, learner["code"] + " · V1 · Returned")
    current = tools.locator(".wk-check[open]")
    expect(current.locator("summary").first).to_contain_text("After 7 days")
    click(current, "Send to student")
    expect(tools).to_contain_text("Question sent.")
    work = student.locator(".wk-student")
    click(work, "‹ All weeks")
    expect(work.locator(".wk-receipt")).to_contain_text("Feedback ready")
    expect(work.get_by_role("button", name="Open check →")).to_be_visible()
    click(work, "‹ Today")
    check = student.locator(".wk-next-lead")
    expect(check).to_contain_text("Open check")
    check.click()
    expect(work.locator(".wk-prompt")).to_contain_text("after a removal")
    expect(work.locator(".wk-prompt")).not_to_contain_text("front = 0 and count = 1")
    work.get_by_label("Your answer").fill("front=0, count=1")
    work.get_by_label("Show one step").fill("The head wraps because (3 + 1) MOD 4 = 0.")
    work.get_by_label("AI use for this check").select_option("none")
    click(work, "Submit check")
    expect(work).to_contain_text("Check sent to your teacher")
    click(tools, "Refresh submissions")
    click(tools, "Review reply · " + learner["code"] + " · Day 7 · V1 · Q1")
    expect(current).to_contain_text("The head wraps")
    click(current, "Demonstrated")
    expect(tools).to_contain_text("Check saved. Marks unchanged.")
    expect(tools).to_contain_text("1 of 1 now demonstrated the same skill")
    print("Day 7 retest issued, answered and paired with the initial observation")


def exports(page, tools, weeks=1):
    report = tools.locator(".wk-learning")
    expect(report).to_contain_text(f"Received 1 / Expected {2 * weeks}")
    expect(report).to_contain_text("1 were edited and rechecked")
    for label, ext in (("Export one-page PDF", "pdf"), ("Export summary CSV", "csv")):
        with page.expect_download() as download:
            click(report, label)
        item = download.value
        assert item.suggested_filename.startswith("9618-g12-2026-w2")
        assert item.suggested_filename.endswith("." + ext)
        payload = item.path().read_bytes()
        for value in ("CS-BBBBBBBB", "class PrintQueue", COMMENT, "The head wraps"):
            assert value.encode() not in payload
        if ext == "pdf":
            assert payload.startswith(b"%PDF-1.4") and b"/Count 1 " in payload
            assert f"(1 / {2 * weeks})".encode() in payload
        else:
            rows = list(csv.DictReader(StringIO(payload.decode("utf-8-sig"))))
            group = "2026-w2" if weeks == 1 else "All selected weeks"
            metrics = {r["Measure"]: (r["Value"], r["Denominator"]) for r in rows if r["Week"] == group}
            assert metrics["Submissions"] == ("1", str(2 * weeks))
            for name in ("Passed all checks after revision", "Correct after retry", "Full marks but needs practice",
                         "Explained by day 7", "Checked after reported AI help", "Requested help"):
                assert metrics[name] == ("1", "1"), (name, metrics[name])
    print(f"Checked PDF, CSV and report counts across {weeks} week(s)")


def period_report(page, tools):
    click(tools, "All weeks")
    click(tools, "New assignment")
    publish(tools, "G12", 3)
    click(tools, "Period report")
    click(tools, "2026 · W2")
    click(tools, "2026 · W3")
    replies = []
    def capture(response):
        if response.url.startswith(DOCS + "/"):
            replies.append(response)

    page.on("response", capture)
    click(tools, "Generate report")
    exports(page, tools, 2)
    page.remove_listener("response", capture)
    # Inspect the actual server responses to the report's masked queries.
    allowed = {"members": {"role", "course", "preview"}, "versions": {"uid", "version", "received", "help", "process"},
               "returns": {"uid", "version", "marks"}, "checks": {"uid", "question", "stage", "version",
                                                                    "received", "variant", "focus", "outcome"}}
    seen = set()
    for response in replies:
        collection = urlsplit(response.url).path.split("/")[-1]
        assert collection in allowed, collection
        for doc in response.json().get("documents", []):
            assert set(doc["fields"]) <= allowed[collection]
            seen.add(collection)
    assert seen == set(allowed)
    print("Period report read no answers, comments, retest replies or student codes")


def written(tools, page, base, junior):
    tools.page.locator("#class-course").select_option("g11")
    expect(tools).to_contain_text("G11 · Weekly assignments")
    click(tools, "New assignment")
    publish(tools, "G11")
    request(DOCS + SHEET, junior["token"], status=403)
    work = sign_in(page, base, junior)
    expect(work.locator("textarea")).to_have_count(2)
    for i, answer in enumerate(("7168 / 1024 = 7 KiB", "80 * 40 * 4 / 8 = 1600 bytes")):
        work.locator("textarea").nth(i).fill(answer)
        work.locator("select").nth(i).select_option("none")
    click(work, "Submit V1")
    expect(work).to_contain_text("Submitted to your teacher")
    version = DOCS + "/classWeeks/g11/sheets/2026-w2/versions/" + junior["uid"] + "_1"
    assert "process" not in request(version, junior["token"])["fields"]
    click(work, "‹ All weeks")
    expect(work.locator(".wk-receipt")).to_contain_text("V1 received")
    click(work, "‹ Today")
    lead = page.locator(".wk-next-lead")
    expect(lead).to_contain_text("V1 received")
    lead.click()
    expect(work).to_contain_text("Submitted to your teacher")
    assert urlsplit(page.url).fragment == "weekly/g11/2026-w2"
    click(tools, "Learning report")
    expect(tools.locator(".wk-learning")).to_contain_text("Received 1 / Expected 1")
    print("G11 written answers submitted on a narrow screen without sharing a summary")


def exercise(base, new_page):
    teacher = account("CS-AAAAAAAA", "g11", "teacher")
    learner = account("CS-BBBBBBBB", "g12")
    junior = account("CS-CCCCCCCC", "g11")
    peer = account("CS-DDDDDDDD", "g12")
    # These two sign-ins must stay out of normal class report denominators.
    for code, course in (("CS-FAFAFAFA", "g12"), ("CS-CACACACA", "g11")):
        test_user = account(code, course)
        fixture("/members/" + test_user["uid"] + "?updateMask.fieldPaths=preview",
                {"preview": {"booleanValue": True}})
    t = new_page()
    t.goto(base + "/teacher.html")
    t.fill("#teacher-code", teacher["code"])
    t.fill("#teacher-password", teacher["password"])
    t.click("#teacher-login")
    homework_page(t)
    tools = weekly_page(t)
    t.locator("#class-course").select_option("g12")
    expect(tools).to_contain_text("G12 · Weekly assignments")
    click(tools, "Python tasks")
    click(tools, "Start assignment")
    publish(tools, "G12")
    print("Teacher signed in and published G12")
    s = new_page()
    coding(s, new_page(), base, teacher, learner, peer)
    click(tools, "Submissions & checks")
    click(tools, "Asked for help · CS-BBBBBBBB · Q1")
    click(tools, "Needs practice")
    expect(tools).to_contain_text("Check saved. Marks unchanged.")
    tools.get_by_label("Q1 mark").select_option("5")
    tools.get_by_label("Comment for the student").fill(COMMENT)
    click(tools, "Return feedback")
    expect(tools).to_contain_text("Feedback returned")
    s.reload()
    expect(s.locator(".wk-student")).to_contain_text(COMMENT)
    assert urlsplit(s.url).fragment == "weekly/g12/2026-w2"
    print("Teacher recorded support, returned marks and feedback, student reloaded receipt")
    follow_up(tools, s, learner)
    click(tools, "Learning report")
    exports(t, tools)
    period_report(t, tools)
    written(tools, new_page(390), base, junior)


def main(scenario=None):
    if not __debug__:
        raise SystemExit("Run without Python optimization so assertions are active.")
    if (os.getenv("GCLOUD_PROJECT") != PROJECT or
            os.getenv("FIRESTORE_EMULATOR_HOST") != "127.0.0.1:8188" or
            os.getenv("FIREBASE_AUTH_EMULATOR_HOST") != "127.0.0.1:9099"):
        raise SystemExit("Run under emulators:exec for demo-weekly-9618 with Auth and Firestore.")
    with TemporaryDirectory() as tmp, sync_playwright() as pw:
        root = build(Path(tmp) / "site")
        server = ThreadingHTTPServer(("127.0.0.1", 0), partial(QuietHandler, directory=root))
        Thread(target=server.serve_forever, daemon=True).start()
        base = f"http://127.0.0.1:{server.server_port}"
        browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH"), headless=True)
        print(f"Chromium {browser.version} · {PROJECT}")
        expect.set_options(timeout=12000)
        pages, issues = [], []

        def only_local(route):
            url = urlsplit(route.request.url)
            if url.scheme + "://" + url.netloc in (base, AUTH, STORE):
                return route.continue_()
            issues.append("Blocked unexpected origin " + url.netloc)
            route.abort()

        def new_page(width=1280):
            page = browser.new_page(viewport={"width": width, "height": 850})
            pages.append(page)
            page.context.route("**/*", only_local)
            page.set_default_timeout(12000)
            page.on("dialog", lambda dialog: dialog.accept())
            page.on("pageerror", lambda error: issues.append(str(error)))
            return page

        try:
            (scenario or exercise)(base, new_page)
            assert not issues, issues
            print("Homework browser checks passed" if scenario else "Weekly browser checks passed")
        except Exception:
            for page in pages:
                print(page.locator("body").inner_text()[-650:])
            print("Browser issues:", issues)
            raise
        finally:
            browser.close()
            server.shutdown()
            server.server_close()


if __name__ == "__main__":
    main()
