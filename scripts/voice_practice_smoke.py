"""Check the real practice → voice handoff using a synthetic student and fake microphone.

Pass the isolated student bearer on stdin. It isn't stored or printed.
"""
import argparse
import asyncio
import json
import os
from pathlib import Path
import sys
from urllib.parse import urlsplit

from playwright.async_api import async_playwright, expect


async def run(args):
    if urlsplit(args.api_url).hostname != "127.0.0.1":
        raise ValueError("Use a lab server on loopback")
    token = sys.stdin.read().strip()
    if not token:
        raise ValueError("A synthetic student bearer is required on stdin")
    requests = []
    async with async_playwright() as p:
        browser = await p.chromium.launch(executable_path=os.environ.get("CHROMIUM_PATH"), headless=True,
            args=["--use-fake-device-for-media-stream","--use-fake-ui-for-media-stream",
                  "--disable-background-networking"])
        ctx = await browser.new_context(permissions=["microphone"])
        await ctx.add_init_script("""{
          window.testMicCalls = 0;
          const original = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
          navigator.mediaDevices.getUserMedia = (...args) => { window.testMicCalls++; return original(...args); };
        }""")
        ctx.on("request", lambda req: requests.append(req) if req.url.endswith("/v1/voice/tickets") else None)
        page = await ctx.new_page()
        await page.goto(args.api_url)
        await page.locator("#credential").fill(token)
        await page.locator("#student-login button").click()
        await expect(page.locator("#question")).to_be_visible()
        question = await page.locator("#item").input_value()
        async with page.expect_popup() as pop:
            await page.locator("#open-voice").click()
        voice = await pop.value
        await expect(voice.locator("#question")).to_have_value(question)
        await expect(voice.locator("#token")).to_be_hidden()
        assert not requests and await voice.evaluate("window.testMicCalls") == 0
        assert voice.url.endswith("/v1/voice/") and token not in voice.url
        assert await voice.locator("#token").input_value() == ""
        assert await voice.evaluate("localStorage.length + sessionStorage.length") == 0
        await voice.locator("#consent").check()
        await voice.locator("#start").click()
        await expect(voice.locator("#state")).to_have_text("通话中。", timeout=15000)
        assert len(requests) == 1 and requests[0].post_data_json == {"question_id":question,"consent":True}
        assert requests[0].frame.page == page  # the parent signs, no bearer in the child
        assert await voice.evaluate("window.testMicCalls") == 1
        await voice.locator("#stop").click()
        await expect(voice.locator("#state")).to_have_text("服务器已关闭本次 OpenAI 语音连接。")
        await page.locator("#out").click()
        await expect(voice.locator("#token")).to_be_visible()
        await expect(voice.locator("#question")).to_have_value("")
        await browser.close()
        return {"selected_question_bound":True,"ticket_issued_by_original_page":True,
                "credential_in_popup":False,"microphone_before_start":0,"microphone_after_start":1,
                "confirmed_close":True,"parent_logout_detached":True}


if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--api-url", required=True)
    p.add_argument("--output", type=Path)
    args = p.parse_args()
    result = json.dumps(asyncio.run(run(args)), indent=2)
    print(result)
    if args.output:
        args.output.write_text(result+"\n",encoding="utf-8")
