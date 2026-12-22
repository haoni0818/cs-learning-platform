"""Export the authored 9618 teacher warm-ups to one self-contained HTML file."""
import argparse
from base64 import b64encode
from hashlib import sha256
import json
from pathlib import Path
import re
import sys


ROOT = Path(__file__).resolve().parents[1]
if not __package__:
    sys.path.insert(0, str(ROOT))

import teacher_daily
import teacher_lessons


def _hash(text):
    return "'sha256-" + b64encode(sha256(text.encode("utf-8")).digest()).decode("ascii") + "'"


def _lessons():
    # The English display dictionary is the only input from the school catalog.
    source = (ROOT/"web"/"school-catalog.js").read_text("utf-8")
    labels = re.search(r"const labels=new Map\((\[.*?\])\);", source)
    if not labels:
        raise ValueError("Review the English syllabus labels before exporting")
    names = dict(json.loads(labels[1]))
    lessons = teacher_daily.library(teacher_lessons.lesson)
    for row in lessons:
        if set(row) != {"topic", "skill", "label", "lesson"} or set(row["lesson"]) != {
                "prompt", "solution", "unit", "options"}:
            raise ValueError("Unexpected fields in the warm-up library")
        for field in ("topic","label"):
            row[field] = names.get(row[field], row[field])
    if len(lessons) != 58 or len({row["lesson"]["prompt"] for row in lessons}) != 58:
        raise ValueError("Expected the complete reviewed collection")
    bank = json.dumps(lessons, ensure_ascii=False, separators=(",", ":"))
    if re.search(r"[\u3400-\u9fff]|https?://|/v1/|@", bank):
        raise ValueError("Review the display text before exporting")
    return bank.replace("<", r"\u003c")


STYLE = """
[hidden]{display:none!important}
*{box-sizing:border-box}
html{background:#f5f8f4}
body{margin:0;font:16px/1.55 system-ui,sans-serif;color:#163c32}
main{width:min(94%,1010px);margin:clamp(14px,7vh,86px) auto}
.wu-title{display:flex;align-items:center;justify-content:space-between;padding:6px 0 20px;gap:15px}
.wu-title img{width:min(27vw,192px)}
.wu-title span{color:#17614e;font-size:13px;font-weight:700;letter-spacing:.09em}
.wu-title h1{font-size:clamp(25px,4vw,41px);line-height:1.25;margin:5px 0}
.dbf-hero{grid-template-columns:minmax(0,1fr) minmax(220px,30%)}
.ix .dbf-preview{font-size:clamp(17px,2vw,21px)}
.dbf .dbf-period .ti{display:none}
.ix .dbf-top{margin:0 0 15px}
.ix .dbf-choose{min-height:44px}
.ix .dbf-picker input{font-size:16px}
.ix p.wu-help{margin:22px auto;text-align:center;font-size:14px;color:#4c665e}
@media(max-width:800px){.dbf-hero{grid-template-columns:1fr}.dbf .dbf-context{display:none}}
@media(max-width:540px){main{width:92%;margin-top:25px}.wu-title span{font-size:11px}.ix p.wu-help{font-size:13px}}
"""


def render():
    ui = ROOT/"web"/"school-ui"
    icons = (ui/"icons.css").read_text("utf-8")
    glyphs = b64encode((ui/"tabler-icons.woff2").read_bytes()).decode("ascii")
    icons = icons.replace("./tabler-icons.woff2", "data:font/woff2;base64," + glyphs)
    art = b64encode((ui/"study-tools.svg").read_bytes()).decode("ascii")
    style = icons+"\n"+"\n".join((ui/f).read_text("utf-8") for f in (
        "insights.css", "daily-brief.css", "class-screen.css"))+"\n"+STYLE
    script = """'use strict';
const role='teacher',leaving=false;
const names={'Linked list':'Linked lists','Circular queue':'Circular queues',Stack:'Stacks',
             'Constructs and loops':'Control structures'};
window.CSEnglish={text:value=>value};
window.StudyPlan={topicName:t=>names[t]||t};
""" + (ui/"class-screen.js").read_text("utf-8") + "\n" + (ui/"daily-brief.js").read_text("utf-8") + """
const rows=JSON.parse(document.getElementById('warmups').textContent);
window.DailyBrief.render(document.getElementById('library'),
  {skills:[],libraryOnly:rows.length+' warm-ups'},[],
  lesson=>window.ClassScreen.present(lesson),async()=>rows);
"""
    if ("</script" in script.lower() or "</style" in style.lower() or
            re.search(r"\b(?:fetch|XMLHttpRequest|WebSocket|localStorage|sessionStorage|api)\b|/v1/", script)
            or re.search(r'''url\(["']?(?!data:)[a-zA-Z./]''', style)):
        raise ValueError("Review the client dependencies before offline export")
    policy = (f"default-src 'none'; script-src {_hash(script)}; style-src {_hash(style)}; "
              "font-src data:; img-src data:; connect-src 'none'; form-action 'none'; base-uri 'none'")
    return f"""<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="{policy}">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Class warm-ups · Cambridge 9618</title><style>{style}</style></head>
<body><main class="ix">
<header class="wu-title"><div><span>CAMBRIDGE 9618 · TEACHER EDITION</span>
<h1>Class warm-ups</h1></div><img alt="" src="data:image/svg+xml;base64,{art}"></header>
<section id="library" aria-label="Question library"></section>
<p class="wu-help">Works offline. Use the right and left arrow keys to show or hide the answer while presenting.</p>
<noscript>Open this file in a browser with JavaScript enabled.</noscript></main>
<script type="application/json" id="warmups">{_lessons()}</script>
<script>{script}</script></body></html>
"""


def build(target):
    target = Path(target).resolve()
    if target.suffix.lower() != ".html" or target.is_relative_to(ROOT):
        raise ValueError("Choose a new HTML file outside the checkout")
    data = render().encode("utf-8")
    with target.open("xb") as handle:
        handle.write(data)
    return target


if __name__=="__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--out", required=True, type=Path)
    args = parser.parse_args()
    try:
        print(build(args.out))
    except (OSError, ValueError) as error:
        parser.error(str(error))
