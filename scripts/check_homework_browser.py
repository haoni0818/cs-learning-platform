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
    page.set_viewport_size({"width": 980, "height": 1750})
    page.set_content("<h1>Sample only</h1><p>(a) First part</p><p style='margin-top:1450px'>(b) Last part</p>")
    data = page.screenshot()
    # The paper reader accepts only single frame PNGs without ancillary metadata.
    png, pos = data[:8], 8
    while pos < len(data):
        end = pos + int.from_bytes(data[pos:pos+4], "big") + 12
        if data[pos+4:pos+8] in (b"IHDR", b"IDAT", b"IEND"):
            png += data[pos:end]
        pos = end
    url = "data:image/png;base64," + b64encode(png).decode("ascii")
    for qid, marks in QUESTIONS.items():
        ui.fixture(root + "/items/" + qid, {"id": {"stringValue": qid},
                   "marks": {"integerValue": str(marks)}, "images": strings([url])})


def size(page, width):
    page.set_viewport_size({"width": width, "height": 820})
    assert page.evaluate("document.documentElement.scrollWidth<=innerWidth"), width


def step(page, number):
    page.locator(".hw-steps button").nth(number-1).click()
    expect(page.locator(".hw-steps [aria-current]")).to_have_text(str(number))


def paper(page, base, new_page):
    user = ui.account("CS-AAAABBBB", "g11")
    seed_paper(page, user)
    size(page, 1320)
    ui.sign_in(page, base, user, route="homework")
    page.wait_for_selector(".pp-view canvas[data-ready]")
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
    area = page.locator("#pp-answer")
    expect(area).to_be_in_viewport()
    ui.click(page, "Insert (a)")
    expect(page.locator(".pp-all-questions")).to_contain_text("0/8")
    ui.click(page, "Insert (i)")
    area.press_sequentially("Working")
    expect(area).to_have_value("(a) (i) Working")
    step(page, 8)
    area.fill("Last\n  line")
    step(page, 1)
    expect(area).to_have_value("(a) (i) Working")
    page.locator(".pp-quick-save").click()
    expect(page.locator(".pp-answer-line")).to_contain_text("Saved to account")
    # A second context has no access to the first context's local draft.
    other = new_page(390)
    ui.sign_in(other, base, user, first=False, route="homework")
    expect(other.locator("#pp-answer")).to_have_value("(a) (i) Working")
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
        expect(raw).to_have_value(page.evaluate(f"window.G12Week.items[{i-1}].starter"))
        raw.fill(raw.input_value().replace("pass", "return None", 1))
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
    ui.click(page, "Go to Q3")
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
    expect(other.locator(".library-received")).to_contain_text("V1 received")
    other.locator(".library-row").nth(4).click()
    expect(other.locator(".library-grid>div:last-child pre")).to_have_text(trace)
    expect(other.locator(".library-grid textarea")).to_have_count(0)
    print("G12 all six editors, checks, plain text, recovery, preview, submission passed")


def exercise(base, new_page):
    paper(new_page(), base, new_page)
    library(new_page(), base, new_page)


if __name__ == "__main__":
    ui.main(exercise)
