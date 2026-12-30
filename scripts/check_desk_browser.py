"""Exercise the merged answer tools with generated images and emulator-only accounts."""
from pathlib import Path
import sys
from playwright.sync_api import expect

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from scripts import check_weekly_browser as ui
from scripts import check_homework_browser as paper
from scripts.provision_paper_homework import PACK, QUESTIONS

CREDIT = "Jenny Jia · Class of 2028"
PRIVATE = "Only in this notebook"


def check_avatar(container, size=24):
    avatar = container.locator("img.sd-avatar")
    expect(avatar).to_have_count(1)
    expect(avatar).to_have_attribute("alt", "")
    assert avatar.evaluate("""async img => {
        await img.decode();
        const box = img.getBoundingClientRect();
        return [box.width, box.height, getComputedStyle(img).borderRadius, img.naturalWidth > 0];
    }""") == [size, size, "50%", True]


def check_notes(page):
    expect(page.locator(".sd-dock > .sd-credit")).to_contain_text(CREDIT)
    check_avatar(page.locator(".sd-dock > .sd-credit"))
    ui.click(page, "My notes")
    notes = page.locator(".sd-notes")
    expect(notes.locator(".sd-credit")).to_contain_text(CREDIT)
    check_avatar(notes)
    notes.get_by_label("Note title").fill("Revision")
    notes.get_by_label("Note text").fill(PRIVATE)
    ui.click(notes, "Mistakes")
    ui.click(notes, "All notes (1)")
    notes.get_by_label("Filter notes by category").select_option("Mistakes")
    notes.get_by_text("Revision", exact=False).first.click()
    expect(notes.get_by_label("Note text")).to_have_value(PRIVATE)
    ui.click(notes, "Close notes")


def highlight(page):
    ui.click(page, "Highlight")
    ui.click(page, "Cancel highlight")
    expect(page.locator(".cb-draw")).to_be_hidden()
    ui.click(page, "Highlight")
    frame = page.locator(".pp-view")
    frame.scroll_into_view_if_needed()
    box = frame.bounding_box()
    x, y = box["x"]+30, box["y"]+34
    page.mouse.move(x, y)
    page.mouse.down()
    page.mouse.move(x+105, y+22, steps=4)
    page.mouse.up()
    form = page.locator(".cb-form")
    form.get_by_label("Concept", exact=True).fill("Number systems")
    form.get_by_label("Note (optional)", exact=True).fill(PRIVATE)
    ui.click(form, "Save")
    expect(page.locator(".cb-region")).to_have_count(1)
    expect(page.locator(".cb-draw")).to_be_hidden()
    expect(page.locator("#pp-answer")).to_have_value("")


def exercise(base, new_page):
    j = ui.account("CS-12ABCDEF", "g11")
    s = ui.account("CS-ABCDEF11", "g12")
    t = ui.account("CS-ABCD0123", "g11", "teacher")
    p = new_page()
    paper.seed_paper(p, j)
    ui.fixture("/" + PACK + "/internal/access", {"roles": {"mapValue": {"fields": {
        j["uid"]: {"stringValue": "student"}, t["uid"]: {"stringValue": "teacher"}}}}})
    paper.size(p, 360)
    p.goto(base + "/#homework")
    expect(p.locator(".paper-gate .sd-credit")).to_contain_text(CREDIT)
    check_avatar(p.locator(".paper-gate"))
    ui.click(p, "Contributors")
    expect(p.locator("dialog[open]")).to_contain_text(CREDIT)
    check_avatar(p.locator("dialog[open]"), 48)
    expect(p.locator("dialog[open] strong").filter(has_text=CREDIT).locator("img")).to_be_visible()
    expect(p.locator("dialog[open]")).to_contain_text("Zhao Jiachen · @ElizabethZHAO")
    expect(p.locator("dialog[open]")).to_contain_text("380 Paper 3 flashcard drafts")
    expect(p.locator("dialog[open]").get_by_role("link", name="View pull request #1 ↗")).to_have_attribute(
        "href", "https://github.com/haoni0818/cs-learning-platform/pull/1")
    expect(p.locator("dialog[open]").get_by_role("link", name="View pull request #24 ↗")).to_have_attribute(
        "href", "https://github.com/haoni0818/cs-learning-platform/pull/24")
    ui.click(p, "Close contributors")
    ui.sign_in(p, base, j, route="homework")
    p.wait_for_selector(".pp-view canvas[data-ready]")
    expect(p.locator(".sd-due")).to_contain_text("Due Wed 30 Dec · 23:59 Shanghai")
    check_notes(p)
    paper.size(p, 320)
    paper.step(p, 7)
    p.wait_for_selector(".pp-view canvas[data-ready]")
    paper.on_paper(p, 2)
    highlight(p)
    expect(p.locator(".hw-match input")).to_have_count(24)
    expect(p.locator(".hw-match-grid + .sd-credit")).to_contain_text(CREDIT)
    check_avatar(p.locator(".hw-match-grid + .sd-credit"))
    expect(p.locator(".sd-mode")).to_have_count(0)
    paper.toggle_pair(p, 1, 5)
    ui.click(p, "Enlarge")
    paper.toggle_pair(p, 1, 4)
    paper.expect_pairs(p, 2)
    ui.click(p, "Back to answer")
    expect(p.locator("#pp-answer")).to_have_value("(a) L1 -> R4, R5")
    p.locator(".pp-quick-save").click()
    expect(p.locator(".pp-answer-line")).to_contain_text("Saved to account")
    p.locator(".pp-transfer summary").click()
    p.get_by_label("Auto-save edits", exact=False).check()
    ui.click(p, "(d) Box 3")
    expect(p.locator(".hw-choice :checked")).to_have_count(1)
    expect(p.locator(".sd-sync")).to_contain_text("Saved to your account")
    draft = ui.DOCS + "/" + PACK + "/studentDrafts/" + j["uid"]
    copy = ui.request(draft, j["token"])
    fields = copy["fields"]
    assert "atDeadline" not in fields and PRIVATE not in str(copy) and "Number systems" not in str(copy)
    assert fields["answers"]["mapValue"]["fields"][list(QUESTIONS)[6]]["stringValue"] == \
        "(a) L1 -> R4, R5\n(d) Box 3 from the top"
    ui.request(draft, t["token"], status=403)
    p.reload()
    paper.expect_pairs(p, 2)
    expect(p.locator(".cb-region")).to_have_count(1)
    expect(p.locator(".hw-paper-tick").nth(2)).to_have_attribute("aria-pressed", "true")
    expect(p.locator("#pp-answer")).to_have_value("(a) L1 -> R4, R5\n(d) Box 3 from the top")
    ui.click(p, "My notes")
    expect(p.get_by_label("Note text")).to_have_value(PRIVATE)
    ui.click(p, "Close notes")
    assert ui.request(draft, j["token"]) == copy
    g = new_page(390)
    ui.sign_in(g, base, s, route="homework")
    expect(g.locator(".library-note").filter(has_text="Due Wed 30 Dec · 23:59 Shanghai")).to_be_visible()
    ui.click(g, "Start homework →")
    check_notes(g)
    expect(g.locator(".library-bar")).to_contain_text(CREDIT)
    paper.step(g, 3)
    g.fill("#part-a", "My unsubmitted answer")
    expect(g.locator(".library-bar")).to_contain_text("Draft saved to your account")
    print("Both grade credits, notes, continued private drafts and G11 multiple matches passed")

    teacher = new_page()
    teacher.goto(base + "/teacher.html")
    teacher.fill("#teacher-code", t["code"])
    teacher.fill("#teacher-password", t["password"])
    teacher.click("#teacher-login")
    ui.homework_page(teacher)
    expect(teacher.locator("#paper-card-teacher .pct-credit")).to_contain_text("Original drafts by Zhao Jiachen")
    for course, selector, student in [("g11", "#paper-deadlines", j), ("g12", "#g12-teacher .receipt-check", s)]:
        teacher.locator("#class-course").select_option(course)
        check = teacher.locator(selector)
        expect(check).to_be_visible()
        expect(check).to_contain_text("Not submitted · 1", timeout=15000)
        expect(check.locator("summary")).to_have_text("Deadline check · 2026-12-30 at 23:59 Shanghai")
        expect(check).to_contain_text(student["code"])
        expect(check).to_contain_text("On time · 0")
        expect(check).to_contain_text("Late only · 0")
    print("Two private drafts omitted from teacher deadline checks")
    teacher.locator("#class-course").select_option("g11")
    tools = ui.weekly_page(teacher)
    expect(tools).to_contain_text("G11 · Weekly assignments")
    ui.click(tools, "New assignment")
    expect(tools.locator(".sd-credit")).to_contain_text(CREDIT)
    check_avatar(tools.locator(".sd-credit"))
    ui.click(tools, "Add question")
    prompts = ["One byte contains ___ bits. A nibble contains ___ bits.",
               "Match each label to a description.\nQueue | LIFO\nStack | FIFO",
               "Write pseudocode to count positive values."]
    for n, prompt in enumerate(prompts, 1):
        tools.get_by_label(f"Q{n} · Student question").fill(prompt)
        demo = tools.locator(".sd-teacher-preview").nth(n-1)
        demo.locator("summary").click()
        expect(demo.locator([".sd-inline", ".sd-port", ".sd-code"][n-1])).to_have_count([2, 4, 1][n-1])
    tools.locator(".sd-sample .sd-inline").first.fill("PREVIEW_ONLY")
    tools.get_by_label("Due date", exact=False).fill("2027-02-01")
    ui.publish(tools, "G11")
    sheet = ui.DOCS + "/classWeeks/g11/sheets/2026-w2"
    assert "PREVIEW_ONLY" not in str(ui.request(sheet, t["token"]))
    w = new_page(360)
    work = ui.sign_in(w, base, j, first=False)
    expect(work.locator(".sd-dock > .sd-credit")).to_contain_text(CREDIT)
    expect(work).not_to_contain_text("submitted at the deadline")
    expect(work.locator(".sd-inline").first).to_have_value("")
    work.locator(".sd-inline").first.fill("8")
    work.locator(".sd-inline").last.fill("4")
    # Standard weekly matches still replace the previous link from a left box.
    ui.click(work, "Left A Queue")
    ui.click(work, "Right 1 LIFO")
    expect(work.locator(".sd-board path")).to_have_count(1)
    ui.click(work, "Left A Queue")
    ui.click(work, "Right 2 FIFO")
    expect(work.locator(".sd-board path")).to_have_count(1)
    ui.click(work, "Left B Stack")
    ui.click(work, "Right 1 LIFO")
    expect(work.locator(".sd-board path")).to_have_count(2)
    code = work.locator(".sd-code")
    code.fill("IF a > 0 THEN")
    code.press("End")
    code.press("Enter")
    expect(code).to_have_value("IF a > 0 THEN\n    ")
    code.press_sequentially("x ")
    ui.click(work, "←")
    expect(code).to_have_value("IF a > 0 THEN\n    x ←")
    code.press_sequentially(" 1")
    code.press("Enter")
    code.press_sequentially("ENDIF")
    pseudo = "IF a > 0 THEN\n    x ← 1\nENDIF"
    expect(code).to_have_value(pseudo)
    for width in (320, 390, 1100):
        paper.size(w, width)
    expect(work).to_contain_text("Saved automatically")
    path = sheet + "/drafts/" + j["uid"]
    doc = ui.request(path, j["token"])
    assert set(doc["fields"]) == {"uid", "version", "received", "answers"}
    assert [v["stringValue"] for v in doc["fields"]["answers"]["arrayValue"]["values"]] == \
        ["[1] 8\n[2] 4", "A → 2\nB → 1", pseudo]
    ui.request(path, t["token"], status=403)
    ui.request(sheet + "/versions/" + j["uid"] + "_1", j["token"], status=404)
    # The assignment route survives reload. No second trip through the list.
    expect(w).to_have_url(base + "/#weekly/g11/2026-w2")
    w.reload()
    expect(code).to_have_value(pseudo)
    expect(work.locator(".sd-board path")).to_have_count(2)
    expect(work.locator(".sd-inline").last).to_have_value("4")
    assert ui.request(path, j["token"]) == doc
    for disclosure in work.get_by_label("AI use for this answer").all():
        disclosure.select_option("none")
    ui.click(work, "Submit V1")
    expect(work).to_contain_text("Submitted to your teacher")
    receipt = ui.request(sheet + "/versions/" + j["uid"] + "_1", t["token"])
    assert receipt["fields"]["answers"] == doc["fields"]["answers"]
    assert "Jenny Jia" not in str(receipt) and PRIVATE not in str(receipt)
    ui.click(tools, "Learning report")
    expect(tools.locator(".wk-learning .sd-credit")).to_contain_text(CREDIT)
    print("Teacher preview, weekly editors, mobile layout, private autosave, receipt and report credits passed")


if __name__ == "__main__":
    ui.main(exercise)
