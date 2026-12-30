"""Package the class build with fictional browser-only data for a local walkthrough."""
import base64
from pathlib import Path
import json
import re
import sys
from tempfile import TemporaryDirectory

here=Path(__file__).resolve().parent
sys.path.insert(0,str(here.parent))
from scripts.build_class_pages import PROJECT,build
from scripts.build_vercel import inline_avatar, inline_checks

assets=here.parent/'deploy'/'vercel'
mock=(here/'desk-preview.js').read_text('utf8')
encode=lambda data:base64.b64encode(data).decode('ascii')
css="""
#demo-bar{box-sizing:border-box;display:flex;align-items:center;flex-wrap:wrap;gap:5px 15px;width:min(94%,900px);margin:10px auto 0;color:var(--muted,#536e69);font:13px/1.45 "Segoe UI",system-ui,sans-serif}
#demo-bar>span{margin-right:auto}
#demo-bar a,#demo-bar button,#demo-bar select{color:var(--leaf,#096a55);font:inherit;font-weight:650;background:transparent;border:0;padding:3px 0;min-height:32px;cursor:pointer}
#demo-bar a:hover,#demo-bar button:hover{text-decoration:underline}
#demo-bar [hidden]{display:none}
"""
def script(code):
    assert '</script' not in code.lower()
    return '<script>'+code+'</script>'
def page_links(s):
    return s.replace('href="./"','href="?view=home#today"').replace('href="./notes.html"','href="?view=notes"').replace('href="./park-sample.html?example=1"','href="?view=park&amp;example=1"').replace('href="/#community"','href="?view=home#community"').replace('href="/?view=teacher"','href="?view=teacher"')
def student(site):
    html=page_links((site/'index.html').read_text(encoding='utf-8'))
    html=re.sub(r'<meta http-equiv="Content-Security-Policy".*?>|<link rel="icon".*?>|<script src=.*?</script>','',html)
    html=re.sub('<link rel="stylesheet".*?>',lambda _: '<style>'+(site/'study.css').read_text(encoding='utf-8')+css+'</style>',html)
    html=html.replace('</header>','''</header>
<aside id="demo-bar" aria-label="Local preview">
<span>Local preview · No work is sent to school</span>
<select id="demo-student" aria-label="Demo student"><option value="A">Student A</option><option value="B">Student B</option></select>
<a href="?view=student#homework">Week 1</a><a href="?view=weekly#weekly">Weekly assignments</a>
<a href="?view=teacher">Teacher preview</a><button id="demo-timer" type="button" hidden></button></aside>''')
    art={p.stem:'data:image/svg+xml;base64,'+encode(p.read_bytes()) for p in site.glob('*.svg')}
    bank='<script type="application/json" id="offline-bank">'+(site/'bank.json').read_text(encoding='utf-8').replace('<',r'\u003c')+'</script>'
    js=(site/'study.js').read_text(encoding='utf-8')
    # Keep the production routes, UI and draft format, with the same keys as the earlier demo.
    js=js.replace("storageKey:profileKey(),resume,","storageKey:local?profileKey():'desk-demo',resume,due:local?'':window.ClassCloud.previewDue,modes:{'9618_s26_11_q3':'code'},initialQuestion:new URLSearchParams(location.search).get('view')==='code'?'9618_s26_11_q3':null,")
    js=js.replace("draftInfo(profiles.id,profileKey(),","draftInfo(profiles.id,'desk-demo',")
    js=js.replace('52 marks','10 marks').replace('8 full questions','3 sample questions').replace(' of 8 answered',' of 3 answered').replace(' / 52',' / 10')
    js=js.replace('Student account · Sign out on shared devices','Local preview · Saved in this browser only').replace('Synced with your account','Saved in this browser').replace('Your teacher can see which daily goals you complete while signed in. Sign out before leaving a shared device.','This is a demo profile. Switch students to try a separate set of notes and homework.').replace("'Sign out', () => ctx.logout()", "'Switch demo student', () => ctx.logout()")
    start=js.index("    button(body, 'secondary student-change-password'")
    js=js[:start]+js[js.index("    button(body, 'student-signout'",start):]
    js=js.replace(' to your teacher?', ' in this browser only?').replace('Submitted to your teacher','Saved in the local preview').replace('Saved to your account','Saved in this browser')
    recall=(site/'recall.js').read_text(encoding='utf-8').replace('Your teacher can now see','In this local preview you can see').replace('Submit your answers to your teacher','Save your submission in this browser')
    recall=inline_checks(recall,(site/'choice-checks.json').read_bytes())
    recall=recall.replace("if(!book.editing)return receipt();","if(!book.editing&&!initialQuestion)return receipt();")
    # Use the original sandboxed runner, worker and licence notices without network access.
    runtime=encode((site/'python-0295.bin').read_bytes())
    runner=encode((site/'python-runner.html').read_bytes())
    notices=encode((site/'python-notices.txt').read_bytes())
    start=recall.index("      const file=await fetch('./python-0295.bin'")
    end=recall.index('      if(bundle.byteLength',start)
    recall=recall[:start]+"      const bundle=Uint8Array.from(atob('"+runtime+"'),c=>c.charCodeAt(0)).buffer;\n"+recall[end:]
    recall=re.sub(r"host\.src='\./python-runner\.html[^']+';","host.srcdoc=new TextDecoder().decode(Uint8Array.from(atob('"+runner+"'),c=>c.charCodeAt(0)));",recall)
    html=html.replace('</footer>', '<a download="python-notices.txt" href="data:text/plain;base64,'+notices+'">Python notices</a></footer>')
    lessons=script((site/'course.js').read_text(encoding='utf-8'))
    content=bank+script('window.GuestArt='+json.dumps(art)+';')+lessons+script(inline_avatar(recall))+script(mock)+script(js)
    return html.replace('</body>',content+'</body>')
def teacher(site):
    base=(site/'teacher.html').read_text(encoding='utf-8')
    style=base.split('<style>',1)[1].split('</style>')[0]
    header=base[base.index('<main>'):base.index('<form class="panel signin"')]
    dashboard=base[base.index('<section id="dashboard"'):base.index('  <details id="teacher-goals"')]
    dashboard=dashboard.replace('id="dashboard" hidden','id="dashboard"').replace('id="weekly-teacher"','id="weekly-teacher" open')
    dashboard=dashboard.replace('<p id="class-status"></p>','<p id="class-status">Teacher preview · Weekly assignments only. Changes stay in this browser.</p>')
    modules='oop-tasks answer-editors weekly weekly-python weekly-process weekly-bank weekly-code-bank weekly-variants weekly-examples verification-priority weekly-review weekly-report weekly-brief weekly-teacher'
    js='\n;\n'.join((assets/(name+'.js')).read_text(encoding='utf-8') for name in modules.split())
    js=js.replace("if(entry?.python&&course==='g12')","if(entry?.compose)return compose(all);\n      if(entry?.python&&course==='g12')")
    start=js.index("    if(grade==='g11')return {title:'Storage units and bitmap images'")
    end=js.index("    return {title:'Python methods and object state'",start)
    js=js[:start]+r"""    if(grade==='g11')return {title:'Algorithms and storage',questions:[
      'Write pseudocode to count the positive values in a list.', 'One byte contains ___ bits. One KiB contains ___ bytes.'
    ],cards:['How do you initialise the counter?\nHow does a loop stop?\nHow do you ignore zero?',
      'How many bits are in two bytes?\nHow many bytes are in two KiB?\nHow would you convert bits to KiB?']};
"""+js[end:]
    js=js.replace("if(demo){\n        demo.ontoggle", """if(demo){
        const examples=select(format,'Try a sample question',{'':'Choose a format',code:'Pseudocode',match:'Matching',fill:'Fill in the blanks',text:'Written answer'},'');
        format.prepend(examples.parentElement);
        examples.onchange=()=>{
          if(!examples.value)return;
          const sampleText={code:'Write pseudocode to count the positive values in a list.',match:'Match each term to a description.\\nStack | Indexed elements\\nArray | Last in, first out',fill:'One byte contains ___ bits. One KiB contains ___ bytes.',text:'Explain the purpose of a loop in pseudocode.'};
          q.value=sampleText[examples.value];q.oninput();demo.open=true;
        };
        if(!rows.length&&course==='g11')demo.open=true;
        demo.ontoggle""")
    js=js.replace("'Publish to '","'Publish locally to '").replace("'Publish '+W.titleOf(s)","'Publish in this browser only? '+W.titleOf(s)")
    js+="""
    document.getElementById('refresh-class').onclick=()=>location.reload();
    window.WeeklyTeacher.start('g11',{compose:true});
    """
    return ('<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>CS Learning · Teacher preview</title><style>'+style+css+'</style></head><body>'+header+
      '<div id="demo-bar"><a href="?view=home#today">‹ Today</a><a href="?view=student#homework">Week 1</a><a href="?view=weekly#weekly">Student assignments</a></div>'+dashboard+'</section></main>'+script(mock)+script(js)+'</body></html>')
def render():
    with TemporaryDirectory() as tmp:
        site=build(Path(tmp)/'class',{'project':PROJECT,'key':'AIza'+'0'*35}).parent
        pages={'student':student(site),'teacher':teacher(site),'notes':page_links((site/'notes.html').read_text(encoding='utf-8')),'park':page_links((site/'park-sample.html').read_text(encoding='utf-8'))}
        return (here/'desk-preview.html').read_text(encoding='utf-8').replace('/* PAGES */',json.dumps({k:encode(v.encode()) for k,v in pages.items()}))
if __name__=='__main__':
    if len(sys.argv)!=2:raise SystemExit('Usage: python scripts/preview_desk.py <output.html>')
    Path(sys.argv[1]).write_text(render(),encoding='utf8')
