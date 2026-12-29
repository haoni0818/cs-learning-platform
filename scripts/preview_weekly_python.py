"""Create an offline G12 rehearsal with the same pinned Python worker as the class site."""
import argparse
from base64 import b64encode
from html import escape
from pathlib import Path
import sys

if not __package__:
    sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from scripts import guest_python
from scripts.preview_weekly import ASSETS, ROOT, THEME, digest, modules

LAB = """
:root{--leaf:#08624e;--line:#c7dad1;--muted:#435f54}
main{width:min(100%,900px);padding-top:20px}
#lab h1{font-size:clamp(1.26rem,3vw,1.64rem);letter-spacing:-.025em;margin-bottom:14px}
#lab .lab-bar{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
#lab .lab-bar label{flex:1 1 215px;min-width:0}
#lab select{width:100%;min-width:0;max-width:100%}
#lab .lab-tabs{display:flex;gap:6px;flex-wrap:wrap}
#lab .lab-bar button{padding:8px 12px}
#lab #hint{margin-top:12px}
#lab summary{font-size:.84rem}
#lab details label{display:block;max-width:240px}
#student{margin-top:14px}
#student .wk-student{max-width:100%}
#student .wk-box{margin:14px 0}
#student .wk-notice{padding-block:10px;margin:8px 0}
#student .wk-notice p{margin:4px 0}
#student .wk .wk-source{background:#112e28;color:#f2f8ed;caret-color:#d6f480;
  border:1px solid #224b40;box-shadow:inset 0 0 0 4px #112e28}
#student .wk .wk-source::selection{background:#456c59}
footer{color:#436456;font-size:.85rem;margin-top:28px}
footer summary{padding:10px 0;cursor:pointer}
footer pre{white-space:pre-wrap;overflow-wrap:anywhere;max-height:300px;overflow:auto}
@media(max-width:550px){#lab .lab-tabs{width:100%}#lab .lab-tabs button{flex:1}#lab .lab-bar button{padding:8px}}
"""


def client():
    assets = guest_python.runtime()
    frame = assets["python-runner.html"].decode()
    host = frame.split("<script>")[1].split("</script>")[0]
    if digest(host) not in frame:
        raise ValueError("Unrecognised Python host")
    raw = (ASSETS / "python-client.js").read_text("utf8")
    begin = raw.index("        const file=await fetch(")
    end = raw.index("        if(bundle.byteLength", begin)
    raw = (raw[:begin] +
           """      const data=document.getElementById('python-data').textContent;
      const bundle=Uint8Array.from(atob(data),c=>c.charCodeAt(0)).buffer;
""" + raw[end:])
    src = "host.src='./python-runner.html';"
    if raw.count(src) != 1 or "fetch(" in raw or "sandbox','allow-scripts'" not in raw:
        raise ValueError("Review the Python client before inlining")
    # srcdoc inherits the page CSP in addition to the frame's own CSP.
    # Both allow the exact same host script. No remote assets are needed.
    encoded = b64encode(frame.encode()).decode()
    raw = raw.replace(src, "host.srcdoc=new TextDecoder().decode(Uint8Array.from(atob('" +
                      encoded + "'),c=>c.charCodeAt(0)));")
    return raw, digest(host), assets


def page(*, report=False):
    runner, host, assets = client()
    style = THEME + (ASSETS / "oop.css").read_text("utf8") + (ASSETS / "weekly.css").read_text("utf8") + LAB
    demo = (ROOT / "scripts/weekly-report-lab.js").read_text("utf8") if report else "const reportLab=null;"
    script = "\n".join([runner, *modules(), demo, (ROOT / "scripts/weekly-lab.js").read_text("utf8")])
    title = "学习过程汇报 · 模拟班级" if report else "Python 编程作业"
    if "</script" in script.lower() or "</style" in style.lower():
        raise ValueError("Check inline assets")
    policy = (f"default-src 'none'; script-src '{digest(script)}' '{host}' 'wasm-unsafe-eval'; "
              f"style-src '{digest(style)}'; worker-src blob:; frame-src 'self'; connect-src 'none'; "
              "form-action 'none'; base-uri 'none'")
    data = b64encode(assets["python-0295.bin"]).decode()
    licenses = escape(assets["python-notices.txt"].decode())
    return f"""<!doctype html>
<html lang="zh-CN"><head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="{policy}">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>9618 · G12 {title}</title>
<style>{style}</style></head>
<body><main>
<header><strong>9618 &nbsp; / &nbsp; Paper 4</strong><span>G12 · 离线模拟</span></header>
<nav id="lab" aria-label="模拟班级">
<h1>{title}</h1>
<div class="lab-bar">
<label><select id="lab-task" aria-label="选择模拟作业"></select></label>
<div class="lab-tabs">
{'<button id="report" type="button">过程汇报</button>' if report else ''}
<button id="learner" type="button">学生 C</button>
<button id="teacher" type="button">教师复核</button>
<button id="bank" type="button">选题组卷</button>
</div></div>
<p id="hint" role="status">正在准备模拟作业…</p>
<details><summary>复测时间与演示说明</summary>
<p>作业、草稿和提交记录只保存在当前页面，刷新后重置。使用虚构数据，切换身份前请先保存。实际班级版按账号区分教师和学生。</p>
<label>模拟时间<select id="clock"><option value="0">提交当天</option><option value="2">两天后</option><option value="7">七天后</option></select></label>
</details></nav>
<details id="weekly-teacher" hidden lang="en"><summary>G12 · Weekly assignments</summary><div id="weekly-tools" class="wk"></div></details>
<div id="student" lang="en"></div>
<noscript>请在支持 JavaScript 和 WebAssembly 的浏览器中打开此文件。</noscript>
<footer>仅供试用 · 请勿填写真实学生信息。刷新后恢复初始示例。
<details><summary>Python runtime · Licences</summary><pre>{licenses}</pre></details></footer>
</main>
<script type="application/octet-stream" id="python-data">{data}</script>
<script>{script}</script></body></html>"""


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--out", required=True, type=Path)
    parser.add_argument("--report", action="store_true", help="Start with two weeks of fictional evidence")
    args = parser.parse_args()
    target = args.out.resolve()
    if target.is_relative_to(ROOT) or target.suffix.lower() != ".html":
        parser.error("Use a new HTML file outside the checkout")
    content = page(report=args.report).encode()
    with target.open("xb") as stream:
        stream.write(content)
    print(target)
