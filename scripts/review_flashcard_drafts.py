"""Build a private teacher worksheet for the pinned flashcard contribution."""
import argparse
import ast
from base64 import b64encode
from hashlib import sha256
import json
from pathlib import Path
import re


ROOT = Path(__file__).resolve().parents[1]
COMMIT = "abf8e9ca58bef80c00f84fd4df0fce710627b566"


def read_cards():
    # Read the merged literals even in a shallow clone or a source archive.
    # Do not execute the contribution or add draft topics to the AS syllabus.
    source = (ROOT / "cards_paper3.py").read_text("utf-8")
    values = {}
    for item in ast.parse(source).body:
        if (isinstance(item, ast.Assign) and len(item.targets) == 1
                and isinstance(item.targets[0], ast.Name)
                and item.targets[0].id in {"CARDS", "CHAPTERS"}):
            key = item.targets[0].id
            if key in values:
                raise ValueError("Duplicate flashcard data")
            values[key] = ast.literal_eval(item.value)
    cards, chapters = values.get("CARDS"), values.get("CHAPTERS")
    if not isinstance(chapters, dict) or set(chapters) != set(range(13, 18)):
        raise ValueError("Unexpected Paper 3 chapters")
    topics = [(n, topic) for n, group in chapters.items() for topic in group]
    if not isinstance(cards, list) or len(cards) != 380:
        raise ValueError("Unexpected draft count")
    seen = set()
    for card in cards:
        if (not isinstance(card, dict) or set(card) != {"id", "front", "back", "topic"}
                or not all(isinstance(v, str) and v.strip() and len(v) <= 3000 for v in card.values())
                or not re.fullmatch(r"p3-1[3-7]-\d{2}", card["id"])
                or not card["topic"].startswith(card["id"][3:5] + ".")
                or card["id"] in seen):
            raise ValueError("Invalid flashcard data")
        seen.add(card["id"])
    if len(topics) != 67 or set(topics) != {(int(c["id"][3:5]), c["topic"]) for c in cards}:
        raise ValueError("Unexpected Paper 3 topic mapping")
    return cards


STYLE = """
*{box-sizing:border-box}[hidden]{display:none!important}
body{margin:0;background:#f4f7f5;color:#173b35;font:16px/1.55 system-ui,sans-serif}
main{max-width:1010px;margin:auto;padding:28px 20px 60px}
header,nav,.bar,.actions,.choices{display:flex;align-items:center;gap:10px;flex-wrap:wrap}
header,nav,.bar{justify-content:space-between}
h1,h2,p{margin:0}h1{font-size:28px;letter-spacing:-.04em}
h2{font-size:22px;line-height:1.28;letter-spacing:-.025em;margin:14px 0 22px}
small,label,#summary,#where,#topic,#message{font-size:14px;color:#526b64}
small,label,button{font-weight:600}
button,input,select,textarea{color:inherit;font:inherit;background:#fff;border:1px solid #cddcd6;border-radius:10px;min-width:0;padding:9px 12px}
button{cursor:pointer;font-size:14px;min-height:42px;font-weight:650}
button:enabled:hover,button[aria-pressed=true]{border-color:#13775d;background:#e7f4ed}
button:disabled{opacity:.45;cursor:default}
#export,button[aria-pressed=true]:enabled{background:#096750;color:white}
:focus-visible{outline:3px solid #1c7caa;outline-offset:2px}
#message{min-height:24px;margin-top:6px}
#summary{margin:20px 0 8px}
.filters{display:grid;grid-template-columns:1.35fr .8fr 1.25fr .9fr;gap:10px;margin-bottom:17px}
input,select,textarea{width:100%;display:block;font-size:16px;margin-top:3px;font-weight:400}
article,#empty{background:#fff;border:1px solid #d9e6df;padding:24px;border-radius:18px;overflow-wrap:anywhere}
#topic{font-weight:620;color:#0c6d59;margin-top:12px}
#back{white-space:pre-wrap}
#flags{font-size:13px;color:#985019}
.panel{display:grid;grid-template-columns:minmax(0,1.5fr) minmax(0,1fr);gap:24px}
aside{border-left:1px solid #dae7e1;padding-left:22px;min-width:0}
.choices{margin:10px 0 14px;gap:6px}
.choices button{flex:1 0 auto;padding-inline:8px}
textarea{resize:vertical}
aside p{font-size:13px;color:#526b64;margin-top:14px}
nav{margin-bottom:18px}
#jump{margin:0;flex:1;width:auto}
#where{margin-bottom:8px}
@media(max-width:780px){.panel{grid-template-columns:1fr}aside{border:0;border-top:1px solid #dae7e1;padding:15px 0 0}.filters{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media(max-width:520px){main{padding:14px 10px 42px}article{padding:15px}h1{font-size:24px}h2{font-size:20px}input,select{padding:8px 4px}nav{gap:6px}#jump{flex-basis:100%;order:-1}#next{margin-left:auto}#summary{margin-top:10px}.choices button{padding:8px 6px}}
"""

BODY = """
<main>
<header>
<div><small>G12 · 9618 Paper 3 · PR #1</small><h1>Flashcard review</h1><small>Original drafts by Zhao Jiachen · Chapters 13–17</small></div>
<div class="actions"><input id="restore" type="file" accept=".json" hidden>
<button id="import">Restore review</button><button id="export">Export review</button></div>
</header>
<p id="message" role="status">Export before closing. Your decisions stay in this tab.</p>
<p id="summary"></p>
<div class="filters">
<label>Search<input id="query" type="search" placeholder="Word or card ID" maxlength="120"></label>
<label>Chapter<select id="chapter"><option value="">All chapters</option></select></label>
<label>Length<select id="length"><option value="">All cards</option><option value="answer">Answer &gt;240</option><option value="title">Topic &gt;64</option></select></label>
<label>Decision<select id="status"><option value="">Any</option><option value="pending">Pending</option>
<option value="accept">Accept</option><option value="edit">Needs edits</option><option value="skip">Skip</option></select></label>
</div>
<p id="empty" hidden>No cards match these filters.</p>
<article id="sheet">
<p id="where"></p>
<nav><button id="prev">Previous</button><select id="jump" aria-label="Choose a card"></select><button id="next">Next</button></nav>
<div class="panel">
<section><div class="bar"><small id="card"></small><span id="flags"></span></div>
<p id="topic"></p><h2 id="front"></h2><small>Draft answer</small><p id="back"></p></section>
<aside><small>Teacher decision</small>
<div class="choices" role="group" aria-label="Teacher decision">
<button data-choice="accept">Accept</button><button data-choice="edit">Needs edits</button><button data-choice="skip">Skip</button>
</div>
<label>Review note<textarea id="note" rows="5" maxlength="900" placeholder="What should change? Omit student details."></textarea></label>
<p>Choose the same decision again to clear it. Accepting a draft does not publish it. Export your review to keep a copy.</p>
<p id="revision"></p>
</aside>
</div>
</article>
</main>
"""

CLIENT = r"""
'use strict';
const byId=id=>document.getElementById(id);
const {cards,commit}=JSON.parse(byId('data').textContent);
const choices=[...document.querySelectorAll('[data-choice]')];
const ids=new Set(cards.map(c=>c.id));
const decisions=new Set(choices.map(b=>b.dataset.choice));
const jump=byId('jump'),note=byId('note'),chapter=byId('chapter');
for(const n of new Set(cards.map(c=>c.id.slice(3,5)))){
  chapter.add(new Option('Ch. '+n,n));
}
byId('revision').textContent='Source revision '+commit.slice(0,10);
let review=new Map(),active,visible=[],dirty=false;
const say=msg=>byId('message').textContent=msg;
function refresh(){
  const totals={accept:0,edit:0,skip:0};
  for(const item of review.values())if(item.decision)totals[item.decision]++;
  const count=totals.accept+totals.edit+totals.skip;
  byId('summary').textContent=count+' / '+cards.length+' reviewed  ·  '+totals.accept+' accepted  ·  '+totals.edit+' need edits  ·  '+totals.skip+' skipped';
  if(!active)return;
  const item=review.get(active.id);
  for(const btn of choices)btn.setAttribute('aria-pressed',String(btn.dataset.choice===item?.decision));
}
function show(card){
  active=card;
  byId('sheet').hidden=!card;
  byId('empty').hidden=!!card;
  refresh();
  if(!card)return;
  const i=visible.indexOf(card);
  jump.selectedIndex=i;
  byId('prev').disabled=i===0;
  byId('next').disabled=i===visible.length-1;
  byId('where').textContent='Card '+(i+1)+' of '+visible.length+' in this selection';
  byId('card').textContent=card.id;
  byId('flags').textContent=[card.back.length>240?'Long answer':'',card.topic.length>64?'Long topic':''].filter(Boolean).join(' · ');
  for(const key of ['topic','front','back'])byId(key).textContent=card[key];
  note.value=review.get(card.id)?.note||'';
}
function filter(keep){
  const query=byId('query').value.trim().toLowerCase();
  const size=byId('length').value,status=byId('status').value;
  visible=cards.filter(c=>(!chapter.value||c.id.slice(3,5)===chapter.value)&&
    (!size||(size==='answer'?c.back.length>240:c.topic.length>64))&&
    (!status||(review.get(c.id)?.decision||'pending')===status)&&
    (!query||Object.values(c).some(s=>s.toLowerCase().includes(query))));
  jump.replaceChildren(...visible.map(c=>new Option(c.id+' · '+c.front,c.id)));
  show(keep&&visible.includes(keep)?keep:visible[0]);
}
function move(i){
  const card=visible[i];
  if(card)filter(card);
}
byId('prev').onclick=()=>move(jump.selectedIndex-1);
byId('next').onclick=()=>move(jump.selectedIndex+1);
jump.onchange=()=>move(jump.selectedIndex);
for(const id of ['query','chapter','length','status'])byId(id).oninput=()=>filter(active);
function save(decision){
  if(decision||note.value)review.set(active.id,{decision,note:note.value});
  else review.delete(active.id);
  dirty=true;
  say('Unsaved changes · Export before closing.');
  refresh();
}
note.oninput=()=>save(review.get(active.id)?.decision||'');
for(const b of choices)b.onclick=()=>save(review.get(active.id)?.decision===b.dataset.choice?'':b.dataset.choice);
byId('export').onclick=()=>{
  const json=JSON.stringify({format:1,commit,entries:Object.fromEntries(review)},null,2);
  const url=URL.createObjectURL(new Blob([json],{type:'application/json'}));
  const link=document.createElement('a');
  link.href=url;
  link.download='PR-1-review-'+commit.slice(0,8)+'.json';
  link.click();
  setTimeout(()=>URL.revokeObjectURL(url),20000);
  dirty=false;
  say('Export requested. Check your downloads before closing.');
};
const restore=byId('restore');
byId('import').onclick=()=>restore.click();
restore.onchange=async()=>{
  const file=restore.files[0];restore.value='';
  if(!file)return;
  try{
    if(file.size>2400000)throw Error();
    const data=JSON.parse(await file.text());
    if(data.format!==1||data.commit!==commit||!data.entries||Array.isArray(data.entries)||typeof data.entries!=='object')throw Error();
    const next=new Map();
    for(const [id,item] of Object.entries(data.entries)){
      if(!ids.has(id)||!item||Object.keys(item).length!==2||typeof item.note!=='string'||
          item.note.length>900||!(item.decision===''||decisions.has(item.decision)))throw Error();
      next.set(id,{decision:item.decision,note:item.note});
    }
    if(review.size&&!confirm('Replace this tab’s decisions and notes with the selected file?'))return;
    review=next;dirty=false;filter(active);
    say('Review restored from this revision.');
  }catch{say('Choose an exported review for this revision. Existing decisions are unchanged.');}
};
window.addEventListener('beforeunload',e=>{if(dirty){e.preventDefault();e.returnValue=true;}});
filter();
"""


def build(out):
    if out.resolve().is_relative_to(ROOT) or out.suffix.lower() != ".html":
        raise ValueError("Choose a private .html output outside the repository")
    payload = json.dumps({"commit": COMMIT, "cards": read_cards()}, ensure_ascii=True)
    payload = payload.replace("<", "\\u003c").replace(">", "\\u003e").replace("&", "\\u0026")
    digest = b64encode(sha256(CLIENT.encode()).digest()).decode()
    styles = b64encode(sha256(STYLE.encode()).digest()).decode()
    html = f"""<!DOCTYPE html><html lang="en"><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'sha256-{digest}'; style-src 'sha256-{styles}'; base-uri 'none'; form-action 'none'">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>PR #1 · Review flashcards</title><style>{STYLE}</style></head><body>{BODY}
<script type="application/json" id="data">{payload}</script>
<script>{CLIENT}</script></body></html>"""
    out.write_bytes(html.encode("utf-8"))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--out", required=True, type=Path)
    build(parser.parse_args().out)
