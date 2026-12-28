"""Assemble a private no-login review page with the classroom renderer."""
import argparse
from base64 import b64encode
from hashlib import sha256
import json
from pathlib import Path
import re
import sys

if not __package__:
    sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from scripts.p3_round_pack import ROOT, client, compact, manifest, pin


def digest(text):
    return "sha256-" + b64encode(sha256(text.encode("utf-8")).digest()).decode()


def build(pack, out):
    if out.resolve().is_relative_to(ROOT) or out.suffix.lower() != ".html":
        raise ValueError("Choose a private HTML location outside this repository")
    source = json.loads(pack.read_text(encoding="utf-8"))
    if (set(source) != {"revision", "items"} or source["revision"] != "round1"
            or pin(source["items"]) != manifest()):
        raise ValueError("Use the complete, unedited round1 file")
    assets = ROOT / "deploy/vercel"
    html = '''<!doctype html>
<html lang="zh-CN"><head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src '__JS__'; style-src '__CSS__'; img-src data:; connect-src 'none'; form-action 'none'; base-uri 'none'">
<title>Paper 3 · G12 快练与选题</title>
<style>
'''+(assets/'p3-round.css').read_text('utf-8')+'''
*{box-sizing:border-box}body{background:#f0f4f5;margin:0;color:#19364a;font:15px/1.65 system-ui,-apple-system,"Microsoft YaHei",sans-serif}
main{max-width:900px;margin:auto;padding:25px clamp(14px,4vw,35px) 50px}
header{display:flex;justify-content:space-between;align-items:center;gap:10px;color:#576c78;font-size:13px;margin-bottom:20px}
header b{font:700 14px/1.65 system-ui;color:#0d6557;letter-spacing:1.4px}
header span{padding:4px 11px;border:1px solid #bed8cf;background:#e3f3ed;border-radius:20px;color:#136252}
main>h1{line-height:1.2;letter-spacing:-1px;font-size:clamp(25px,4vw,34px);margin:15px 0 8px}
main>p{margin:0 0 18px;color:#516879}
#player .p3-tile,.box{padding:clamp(14px,3.3vw,30px);border:1px solid #d6e3e5;box-shadow:0 6px 20px #26485a07;background:#fff;border-radius:19px}
#player .p3-menu{padding:4px 0 0}
#player>.p3-tile>.flex{border-bottom:1px solid #e4ecee;padding-bottom:17px}
#player>.p3-tile>.flex button{display:none}
#player .p3-focus button{min-height:90px}
.box{margin-top:15px}
summary{cursor:pointer;color:#17433b;font-weight:650;line-height:1.5}
.box summary small{font-weight:450;color:#566f7c;margin-left:10px;font-size:13px}
.box p{font-size:14px}
#code{min-width:0;font:13px/1.5 ui-monospace,monospace}
#notice,#saved{color:#835327;font-size:13px}
#local{padding-bottom:0}
#log .p3-result{flex-wrap:wrap}
footer{color:#526a76;font-size:13px;margin:19px auto;line-height:1.8}
#view{display:flex;align-items:center;justify-content:space-between;gap:14px;flex-wrap:wrap;padding:11px 15px;background:#e0f0eb;border-radius:12px;margin-top:15px;color:#125f54}
#view button{border:none;background:none;text-decoration:underline;cursor:pointer;color:#125f54}
</style></head>
<body><main>
<header><b>CS 9618 &nbsp; / &nbsp; G12</b><span>教师离线预览</span></header>
<h1>四张短卡，一道应用题</h1>
<p>先试 K-map 或 RPN。翻卡后自己判断是否记住，练习题会按作答过程给出反馈。</p>
<div id="view" hidden>正在预览你的选题 <button id="all">恢复全部预览</button></div>
<div id="player" lang="en"></div>
<div id="notice" role="status"></div>
<details class="box" id="review"><summary>教师选题 <small>逐题看答案，复制一行选题码</small></summary>
<p>初始未勾选任何题目。用 Include 选中当前题，Include visible 选中筛选出来的所有题。这里只生成本轮选题清单，不会发布，也不会覆盖以前的批注。</p>
<div id="local" class="p3-round p3-editor">
<div class="flex wrap"><button id="try" class="primary">试刷选中的题</button><button id="copy">复制选题码</button></div>
<div class="flex wrap selectrow"><input id="code" aria-label="选题码" spellcheck="false"><button id="apply">从选题码恢复</button></div>
<div id="saved" role="status"></div><div id="editor" lang="en"></div>
</div></details>
<details class="box" id="report"><summary>查看试刷记录 <small>只统计这个浏览器里的练习</small></summary>
<p>首次核对正确、改后答对、查看解法和自行核对分开显示。开放题不计入自动判对。每题保留首次和最近一次结果，标记是否用过提示或解法，不保存输入的文本。</p>
<div class="p3-round" id="log"></div></details>
<footer>根据 Zhao Jiachen 的 Paper 3 闪卡整理。题库包含 305 张短卡和 55 道常规练习。<br>本页无需登录，断网可用。记录保存在当前浏览器。换设备前请复制选题码。</footer>
</main>
<script type="application/json" id="pack">'''+compact(source).replace('<','\\u003c')+'''</script>
<script>
'''+client()+';\n'+';\n'.join((assets/(name+'.js')).read_text('utf-8') for name in ('p3-practice','p3-pairs','p3-round','p3-teacher'))+r'''
;(()=>{
 const $=id=>document.getElementById(id);
 const all=JSON.parse($('pack').textContent).items;
 const key='9618-round1-private-study',selectionKey='9618-round1-private-choice';
 const read=k=>{try{return localStorage.getItem(k)}catch{return null}};
 const write=(k,v)=>{try{localStorage.setItem(k,v);return true}catch{$('notice').textContent='浏览器未允许保存。请在关闭前复制选题码。';return false}};
 const state={};
 try{state.paperRound=P3Round.clean(JSON.parse(read(key)))}catch{}
 const day=()=>Math.floor((Date.now()+8*3600000)/86400000);
 const save=()=>{write(key,JSON.stringify(state.paperRound));return true};
 function show(items){
   P3Round.mount($('player'),{state,save,today:day,preview:items});
   $('view').style.display=items===all?'none':'flex';
 }
 let selected=[],chosen=new Set();
 try{if(read(selectionKey))chosen=P3Teacher.selectionKeys(read(selectionKey))}catch{}
 const apply=P3Teacher.editor($('editor'),all,[...chosen],(list,code,edited)=>{
   selected=list;$('code').value=code;
   $('try').disabled=!list.length;
   if(edited)$('saved').textContent=write(selectionKey,code)?'已保存在此浏览器，共选中 '+list.length+' 项。':'请复制选题码。';
 });
 $('try').onclick=()=>{show(selected);$('review').open=false;window.scrollTo(0,0)};
 $('all').onclick=()=>show(all);
 $('apply').onclick=()=>{try{apply($('code').value.trim())}catch{$('saved').textContent='选题码无效，请检查是否完整。'}};
 $('copy').onclick=async()=>{
   const el=$('code');el.value=P3Teacher.selectionCode(new Set(selected.map(c=>c.key)));
   el.focus();el.select();
   try{await navigator.clipboard.writeText(el.value);$('saved').textContent='已复制。直接粘贴到聊天里即可。'}
   catch{$('saved').textContent='选题码已选中。按 Ctrl+C 或 ⌘C 复制，手机可长按复制。'}
 };
 function report(){
   const log=$('log');log.replaceChildren();
   const rows=state.paperRound||{},done=all.filter(c=>rows[c.key]);
   const label={known:'自评记住',again:'还要再练',first:'首次正确',corrected:'重做正确',self:'自行核对',miss:'首次未通过',shown:'查看解法'};
   const {div}=P3Practice;
   if(!done.length)div(log,'hint','完成第一题后，这里会显示记录。');
   for(const c of done){
     const r=rows[c.key],line=div(log,'p3-result');
     div(line,'',c.unit+' · '+(c.title||c.q));
     div(line,r.stage?'tea':'coral',label[r.initial]+' → '+label[r.last]+(r.assisted&&r.last!=='shown'?' · 看过解法':''));
   }
 }
 $('report').ontoggle=report;
 document.addEventListener('close',report,true);
 show(all);
})();
</script></body></html>'''

    for tag, slot in (("style", "__CSS__"), ("script", "__JS__")):
        content, = re.findall(f"<{tag}>(.*?)</{tag}>", html, re.S)
        html = html.replace(slot, digest(content))
    with out.open("x", encoding="utf-8", newline="\n") as handle:
        handle.write(html)


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("--pack", required=True, type=Path)
    cli.add_argument("--out", required=True, type=Path)
    args = cli.parse_args()
    build(args.pack, args.out)
