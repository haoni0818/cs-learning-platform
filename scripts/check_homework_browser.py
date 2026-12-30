"""Week 1 regression checks. Run like check_weekly_browser.py under emulators:exec.

Only synthetic image data and deliberately incomplete examples enter this test.
"""
from base64 import b64encode
from pathlib import Path
import sys

from playwright.sync_api import expect

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from scripts import check_weekly_browser as ui
from scripts.provision_paper_homework import PACK, QUESTIONS, strings


def seed_paper(page, user):
    root = "/" + PACK
    ui.fixture(root + "/internal/access", {"roles": {"mapValue": {
        "fields": {user["uid"]: {"stringValue": "student"}}}}})
    ui.fixture(root, {"ids": strings(QUESTIONS), "title": {"stringValue": "Week 1"},
                      "format": {"stringValue": "cs-paper-pack-v1"}})
    # Reproduce the reviewed scan sizes without redistributing the papers.
    sizes = [(1429, 1756), (1325, 984), (1325, 1593), (1429, 1738),
             (1325, 1306), (1325, 1320), (1429, 3138), (1429, 3494)]
    for (qid, marks), (width, height) in zip(QUESTIONS.items(), sizes, strict=True):
        url = sample_image(page, width, height)
        ui.fixture(root + "/items/" + qid, {"id": {"stringValue": qid},
                   "marks": {"integerValue": str(marks)}, "images": strings([url])})


def sample_image(page, width, height):
    page.set_viewport_size({"width": width, "height": height})
    page.set_content("<h1>Sample only</h1><p>(a) First part</p><p style='margin-top:1450px'>(b) Last part</p>")
    data = page.screenshot()
    # The paper reader accepts only single frame PNGs without ancillary metadata.
    png, pos = data[:8], 8
    while pos < len(data):
        end = pos + int.from_bytes(data[pos:pos+4], "big") + 12
        if data[pos+4:pos+8] in (b"IHDR", b"IDAT", b"IEND"):
            png += data[pos:end]
        pos = end
    return "data:image/png;base64," + b64encode(png).decode("ascii")


def size(page, width):
    page.set_viewport_size({"width": width, "height": 820})
    assert page.evaluate("document.documentElement.scrollWidth<=innerWidth"), width


def step(page, number):
    page.locator(".hw-steps button").nth(number-1).click()
    expect(page.locator(".hw-steps [aria-current]")).to_have_text(str(number))


def toggle_pair(page, left, right):
    board = page.locator(".hw-scan-keys")
    board.locator(".sd-left").nth(left-1).click()
    board.locator(".sd-right").nth(right-1).click()


def expect_pairs(page, count):
    expect(page.locator(".hw-scan-keys svg path")).to_have_count(count)
    expect(page.locator(".hw-match input:checked")).to_have_count(count)


def on_paper(page, count):
    expect(page.locator(".hw-paper-grid.hw-on-paper")).to_be_visible()
    expect(page.locator(".hw-writes textarea.hw-ink")).to_have_count(count)
    expect(page.locator(".hw-paper-group textarea").first).to_be_hidden()
    expect(page.get_by_role("button", name="Highlight", exact=True)).to_be_visible()


def paper(page, base, new_page):
    user = ui.account("CS-AAAABBBB", "g11")
    seed_paper(page, user)
    size(page, 1320)
    ui.sign_in(page, base, user, route="homework")
    page.wait_for_selector(".pp-view canvas[data-ready]")
    area = page.locator("#pp-answer")
    on_paper(page, 10)
    blank = page.get_by_label("(a) Blank 1", exact=True)
    row = page.get_by_label("(d)(i) Row 2", exact=True)
    blank.fill("Sample")
    row.fill("Second")
    expect(area).to_have_value("(a) Blank 1: Sample\n(d)(i) Row 2: Second")
    ui.click(page, "By part")
    expect(page.locator(".hw-paper-group textarea").first).to_have_value("Blank 1: Sample")
    expect(page.locator(".hw-paper-group textarea").nth(3)).to_have_value("Row 2: Second")
    ui.click(page, "On paper")
    expect(blank).to_have_value("Sample")
    expect(row).to_have_value("Second")
    blank.fill("")
    row.fill("")
    expect(area).to_have_value("")
    ui.click(page, "By part")
    for width in (1320, 1024, 940):
        size(page, width)
        lhs = page.locator(".hw-paper-source").bounding_box()
        rhs = page.locator(".pp-response").bounding_box()
        assert rhs["x"] >= lhs["x"]+lhs["width"] and abs(lhs["y"]-rhs["y"]) < 2
    for width in (320, 390):
        size(page, width)
    ui.click(page, "Enlarge")
    expect(page.locator(".pp-fit")).to_have_text("200%")
    ui.click(page, "Back to answer")
    ui.click(page, "Answer")
    expect(page.locator(".hw-paper-group textarea").first).to_be_in_viewport()
    ui.click(page, "Plain text")
    ui.click(page, "Insert (d)(i)")
    expect(page.locator(".pp-all-questions")).to_contain_text("0/8")
    area.press_sequentially("Working")
    expect(area).to_have_value("(d)(i) Working")
    ui.click(page, "By part")
    expect(page.locator(".hw-paper-group textarea").nth(3)).to_have_value("Working")
    # A legacy part can be read without guessing which table cell it belongs to.
    ui.click(page, "On paper")
    expect(page.locator(".hw-ink")).to_have_count(0)
    expect(page.locator(".hw-paper-mode")).to_contain_text("Existing answer kept by part")
    expect(area).to_have_value("(d)(i) Working")
    for n, count in enumerate([5, 3, 5, 4, 4, 4, 4, 5], 1):
        step(page, n)
        page.wait_for_selector(".pp-view canvas[data-ready]")
        if n > 1:
            on_paper(page, [10, 4, 6, 7, 6, 6, 2, 6][n-1])
            ui.click(page, "By part")
        else:
            expect(page.locator(".hw-paper-group textarea").nth(3)).to_have_value("Working")
        expect(page.locator(".hw-paper-group")).to_have_count(count)
        for width in (320, 1280):
            size(page, width)
            # A short answer should not inherit the full paper editor's height.
            for field in page.locator('.hw-paper-group textarea[rows="1"]').all():
                assert 40 <= field.bounding_box()["height"] < 90, (n, width)
    step(page, 7)
    size(page, 390)
    page.wait_for_selector(".pp-view canvas[data-ready]")
    on_paper(page, 2)
    board = page.locator(".hw-scan-keys")
    expect(board.locator("span")).to_have_count(14)
    expect(board.locator(".sd-left")).to_have_count(4)
    expect(board.locator(".sd-right")).to_have_count(6)
    ui.click(page, "View part (d)")
    ticks = board.locator(".hw-paper-tick")
    expect(ticks).to_have_count(4)
    # At phone width much of page two fits before the frame can scroll halfway.
    # Assert the actual choice controls are in view instead of a fixed offset.
    expect(ticks.first).to_be_in_viewport()
    expect(ticks.last).to_be_in_viewport()
    ui.click(page, "(d) Box 1")
    ui.click(page, "(d) Box 3")
    expect(ticks.nth(0)).to_have_attribute("aria-pressed", "false")
    expect(ticks.nth(2)).to_have_attribute("aria-pressed", "true")
    expect(area).to_have_value("(d) Box 3 from the top")
    ui.click(page, "(d) Box 3")
    expect(area).to_have_value("")
    ui.click(page, "View part (a)")
    expect(board.locator(".sd-left").first).to_be_in_viewport()
    expect_pairs(page, 0)
    expect(page.locator(".hw-match")).to_be_hidden()
    board.locator(".sd-left").nth(1).drag_to(board.locator(".sd-right").nth(2))
    expect_pairs(page, 1)
    expect(area).to_have_value("(a) L2 -> R3")
    expect(board.locator(".sd-left[aria-pressed=true]")).to_have_count(0)
    ui.click(page, "Remove L2 to R3")
    expect_pairs(page, 0)
    expect(area).to_have_value("")
    toggle_pair(page, 1, 6)
    toggle_pair(page, 1, 1)
    expect_pairs(page, 2)
    expect(area).to_have_value("(a) L1 -> R1, R6")
    # A right box may be shared. Removing one line must preserve the others.
    toggle_pair(page, 4, 6)
    expect_pairs(page, 3)
    expect(area).to_have_value("(a) L1 -> R1, R6\nL4 -> R6")
    toggle_pair(page, 1, 6)
    expect_pairs(page, 2)
    expect(area).to_have_value("(a) L1 -> R1\nL4 -> R6")
    # Edits in the alternative grid must redraw the same on-paper board.
    page.locator(".hw-match-grid summary").click()
    expect(page.get_by_label("L4 to R6", exact=True)).to_be_checked()
    page.get_by_label("L4 to R6", exact=True).uncheck()
    page.get_by_label("L4 to R4", exact=True).check()
    page.get_by_label("L1 to R6", exact=True).check()
    expect_pairs(page, 3)
    expect(area).to_have_value("(a) L1 -> R1, R6\nL4 -> R4")
    page.locator(".hw-match-grid summary").click()
    ui.click(page, "By part")
    page.locator(".pp-answer-line label").click()
    page.get_by_label("Box 2", exact=True).check()
    ui.click(page, "Clear choice")
    expect(page.locator(".hw-choice :checked")).to_have_count(0)
    page.get_by_label("Box 2", exact=True).check()
    page.get_by_label("Box 3", exact=True).check()
    expect(page.locator(".hw-choice :checked")).to_have_count(1)
    ui.click(page, "Plain text")
    expect(area).to_have_value("(a) L1 -> R1, R6\nL4 -> R4\n(d) Box 3 from the top")
    ui.click(page, "By part")
    expect_pairs(page, 3)
    expect(page.get_by_label("Box 3", exact=True)).to_be_checked()
    page.locator(".hw-paper-group textarea").first.fill("Step one\n  Step two")
    ui.click(page, "On paper")
    expect(ticks.nth(2)).to_have_attribute("aria-pressed", "true")
    expect(board.locator(".hw-ink").first).to_have_value("Step one\n  Step two")
    expect_pairs(page, 3)
    step(page, 8)
    ui.click(page, "Plain text")
    area.fill("Last\n  line")
    step(page, 1)
    expect(area).to_have_value("(d)(i) Working")
    page.locator(".pp-quick-save").click()
    expect(page.locator(".pp-answer-line")).to_contain_text("Saved to account")
    # A second context has no access to the first context's local draft.
    other = new_page(390)
    ui.sign_in(other, base, user, first=False, route="homework")
    expect(other.locator("#pp-answer")).to_have_value("(d)(i) Working")
    step(other, 7)
    on_paper(other, 2)
    expect_pairs(other, 3)
    expect(other.locator("#pp-answer")).to_have_value(
        "(a) L1 -> R1, R6\nL4 -> R4\n(b) Step one\n  Step two\n(d) Box 3 from the top")
    expect(other.locator(".hw-ink").first).to_have_value("Step one\n  Step two")
    expect(other.locator(".hw-paper-tick").nth(2)).to_have_attribute("aria-pressed", "true")
    ui.click(other, "By part")
    expect(other.locator(".hw-paper-group textarea").first).to_have_value("Step one\n  Step two")
    expect(other.get_by_label("Box 3", exact=True)).to_be_checked()
    step(other, 8)
    expect(other.locator("#pp-answer")).to_be_visible()
    expect(other.locator(".hw-ink")).to_have_count(0)
    expect(other.locator(".hw-paper-mode")).to_contain_text("Original text layout preserved")
    expect(other.locator("#pp-answer")).to_have_value("Last\n  line")
    expect(other.locator(".pp-all-questions")).to_contain_text("1/8")
    other.locator(".pp-all-questions").click()
    expect(other.locator(".hw-omissions")).to_contain_text("Q7 (a), (c)")
    ui.click(other, "Go to Q1")
    expect(other.locator(".hw-paper-group textarea").nth(3)).to_have_value("Working")
    other.locator(".pp-all-questions").click()
    other.locator(".hw-preview summary").click()
    expect(other.locator(".hw-preview pre").last).to_have_text("Last\n  line")
    send = other.get_by_role("button", name="Submit version 1")
    expect(send).to_be_disabled()
    other.locator(".pp-confirm-blanks input").check()
    send.click()
    expect(other.locator(".pp-heading")).to_contain_text("Submitted")
    print("G11 layout, labels, private draft, second device, partial submission passed")


def library(page, base, new_page):
    user = ui.account("CS-CCCCDDDD", "g12")
    ui.sign_in(page, base, user, route="homework")
    ui.click(page, "Start homework →")
    raw = page.locator("#library-answer")
    for i in (1, 2):
        if i == 2:
            step(page, i)
        starter = page.evaluate(f"window.G12Week.items[{i-1}].starter")
        expect(raw).to_have_value(starter)
        # CodeMirror owns the visible Python input and mirrors the draft field.
        editor = page.locator(".library-grid .py-surface .cm-content")
        editor.click()
        editor.press("ControlOrMeta+a")
        changed = starter.replace("pass", "return None", 1)
        page.keyboard.insert_text(changed)
        expect(raw).to_have_value(changed)
        ui.click(page, "Check code")
        expect(page.locator(".coach-summary")).to_contain_text("checks passed", timeout=30000)
    step(page, 3)
    for width in (1280, 960, 768, 390, 320):
        size(page, width)
    ui.click(page, "Answer")
    expect(page.locator("#part-a")).to_be_in_viewport()
    page.fill("#part-a", "Working\nsecond line")
    ui.click(page, "All questions")
    expect(page.locator(".hw-omissions")).to_contain_text("Q3 (b), (c)")
    ui.click(page, "Continue · Q3")
    page.fill("#part-b", "Part B")
    page.fill("#part-c", "open(Blue).")
    ui.click(page, "Check answer")
    ui.click(page, "Go to (c)")
    expect(page.locator("#part-c")).to_be_focused()
    ui.click(page, "Plain text")
    expect(page.locator(".library-result .coach-line")).to_have_count(0)
    expect(raw).to_have_value("(a) Working\nsecond line\n(b) Part B\n(c) open(Blue).")
    ui.click(page, "By part")
    page.fill("#part-c", "x"*6000)
    expect(page.locator(".hw-parts-note")).to_contain_text("not saved")
    expect(page.locator("#part-c")).to_have_value("open(Blue).")
    step(page, 4)
    ui.click(page, "Plain text")
    old = "Rule: offer(A,B) IF free(B).\n  earlier answer"
    raw.fill(old)
    ui.click(page, "Check answer")
    expect(page.locator(".library-check")).to_be_visible()
    step(page, 5)
    size(page, 390)
    ui.click(page, "Answer")
    page.fill("#load-1-1", "206")
    ui.click(page, "+ Add row")
    page.fill("#load-2-2", "42")
    ui.click(page, "+ Add row")
    ui.click(page, "Remove last row")
    page.fill("#final-total", "7")
    page.fill("#trace-reason", "First line\n  second line")
    ui.click(page, "Check answer")
    expect(page.locator(".library-check")).to_be_visible()
    ui.click(page, "Plain text")
    trace = "(a)  | 206 | \n |  | 42\n(b) 7\nFirst line\n  second line"
    expect(raw).to_have_value(trace)
    ui.click(page, "Use table")
    expect(page.locator("#load-2-2")).to_have_value("42")
    step(page, 6)
    size(page, 320)
    raw.fill("LDD #220\nEND")
    ui.click(page, "Check answer")
    expect(page.locator(".library-check")).to_have_attribute("data-status", "review")
    ui.click(page, "Review answers")
    expect(page.locator(".library-bar")).to_contain_text("Draft saved to your account")
    other = new_page()
    ui.sign_in(other, base, user, first=False, route="homework")
    other.locator(".library-row").nth(3).click()
    expect(other.locator("#library-answer")).to_have_value(old)
    step(other, 5)
    expect(other.locator("#trace-reason")).to_have_value("First line\n  second line")
    ui.click(other, "All questions")
    ui.click(other, "Review & submit")
    confirm = other.get_by_role("button", name="Confirm submission · V1")
    expect(confirm).to_be_visible()
    expect(other.locator(".hw-preview pre").nth(4)).to_have_text(trace)
    ui.click(other, "Keep editing")
    expect(confirm).to_be_hidden()
    ui.click(other, "Review & submit")
    confirm.click()
    expect(other.locator(".library-received strong")).to_contain_text("V1 · Received")
    other.locator(".library-row").nth(4).click()
    expect(other.locator(".library-grid>div:last-child pre")).to_have_text(trace)
    expect(other.locator(".library-grid textarea")).to_have_count(0)
    print("G12 all six editors, checks, plain text, recovery, preview, submission passed")


def exercise(base, new_page):
    paper(new_page(), base, new_page)
    library(new_page(), base, new_page)


if __name__ == "__main__":
    ui.main(exercise)
