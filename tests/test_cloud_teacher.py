"""Only local synthetic fixtures. Never load the production cloud adapter."""

from pathlib import Path
import re
import shutil
import subprocess
import unittest

from scripts import build_cloud_teacher, build_week_reader


class CloudTeacherTest(unittest.TestCase):
    def test_locked_page_has_one_adapter_and_roster_import_stays_local(self):
        page = build_cloud_teacher.render()
        self.assertIn('<section id="dashboard" hidden', page)
        self.assertIn('<script src="./cloud.js"></script>\n<script>', page)
        self.assertIn('G11 · Week 1 · Original papers', page)
        archive = page.split('<details id="adapted-practice" class="panel">')[1].split('</details>')[0]
        for panel in ('delivery', 'waiting', 'results', 'class-review'):
            self.assertIn('id="' + panel + '"', archive)
        self.assertNotIn('id="feedback"', archive)
        alias_source = (Path(build_week_reader.ROOT) / 'deploy/vercel/teacher-aliases.js').read_text('utf-8')
        self.assertIn(alias_source, page)
        self.assertNotRegex(alias_source, r'\b(?:fetch|XMLHttpRequest|sendBeacon|WebSocket)\b|ClassCloud\?*\.(?:read|write|save|assist)')
        self.assertEqual(re.findall(r'<input[^>]*type="file"[^>]*>', page), [
            '<input id="teacher-alias-file" type="file" accept=".json,application/json">',
        ])
        self.assertNotRegex(page.replace(alias_source, ''), r'\b(?:localStorage|sessionStorage|fetch|XMLHttpRequest)\b|CS-[A-F0-9]{8}')
        [connect] = re.findall(r'connect-src ([^;]+);', page)
        self.assertEqual(set(connect.split()), {
            'https://identitytoolkit.googleapis.com', 'https://firestore.googleapis.com',
            'https://securetoken.googleapis.com',
        })
        for tag in ("script", "style"):
            [source] = re.findall(f"<{tag}>(.*?)</{tag}>", page, re.S)
            self.assertIn("'" + build_week_reader.digest(source) + "'", page)
        self.assertNotIn("unsafe-inline", page)

    @unittest.skipUnless(shutil.which("node"), "Requires Node for the local teacher controller")
    def test_mock_login_roster_receipts_feedback_and_sign_out_during_read(self):
        assets = Path(build_week_reader.ROOT, "deploy/vercel")
        fixture = r"""
const assert = require('node:assert/strict');
const window = {addEventListener(type, fn) { this[type] = fn; }};
window.self = window.top = window;
const fields = {};
function node() {
  return {value:'', textContent:'', children:[], append(child) {this.children.push(child);},
    replaceChildren() {this.children=[]; this.textContent='';}, reset(){}, focus(){}};
}
const el = key => fields[key] ??= node();
const document = {getElementById:el, createElement:node};
el('dashboard').hidden = true;
let receipts, reads=0, revoked=0, delayed;
let primed=0, shown=0;
const summary={ready:Promise.resolve([])};
window.TeacherDashboard={
  prepare(){assert.ok(el('dashboard').hidden);primed++;return summary;},
  start(){assert.ok(!el('dashboard').hidden);},reset(){},
  refresh(auto,opening){
    assert.equal(auto,false);
    assert.equal(opening.summary,summary);
    assert.deepEqual(Object.keys(opening.rosters),['g11','g12']);
    shown++;
  }
};
const Review = {draw(value) {receipts=value;}, reset() {Reader.clear(); receipts=null;}};
window.ClassCloud = {
  async teacherLogin(user, password) {
    if (user!=='TEST' || password!=='synthetic') throw Error('private error');
  },
  async readClass() {
    assert.equal(primed,1);
    if (++reads>1) return new Promise(resolve=>{delayed=resolve;});
    return snapshot;
  },
  logout() {revoked++;}
};
"""
        checks = r"""
const week=window.WeekOne;
const roster=Array.from('1234567',d=>'CS-'+d.repeat(8));
const correct=Object.fromEntries(week.items.map(q=>[q.id,q.answer]));
const item={profile:roster[0],assignment:week.id,format:'cs-learning-homework-v1',
  versions:[{version:1,submitted:'2026-12-23T05:00:00.000Z',answers:correct}]};
const snapshot={roster,homework:[item,item,{...item,profile:'CS-FFFFFFFF'}],
  received:{[roster[0]]:'2026-12-24T01:01:22.000000Z'},
  feedback:Array.from({length:81},(_,i)=>({id:i.toString(16).padStart(32,'0'),activity:'daily',
    day:'2026-12-22',stars:4,comment:'feedback-only'}))};
async function login(pass) {
  el('teacher-code').value='test';el('teacher-password').value=pass;
  await el('signin-form').onsubmit({preventDefault(){}});
}
(async()=>{
  await login('invalid');
  assert.equal(reads,0);
  assert.equal(primed,0);
  assert.ok(el('dashboard').hidden);
  assert.ok(!el('signin-status').textContent.includes('private'));
  await login('synthetic');
  assert.equal(shown,1);
  assert.equal(el('teacher-password').value,'');
  assert.ok(!el('dashboard').hidden);
  assert.equal(el('submitted-count').textContent,'1 of 7 submitted');
  assert.deepEqual(el('waiting').children.slice(1).map(e=>e.textContent),roster.slice(1));
  assert.equal(Reader.feedback()[0].count,81);
  assert.equal(Reader.records.size,1);
  const csv=Reader.csv(receipts);
  assert.match(csv,/"2026-12-24 09:01:22","2026-12-23 13:00:00"/);
  assert.ok(!csv.includes('feedback-only'));
  el('refresh-class').onclick();
  el('sign-out').onclick();
  delayed(snapshot);
  await new Promise(resolve=>setImmediate(resolve));
  assert.ok(el('dashboard').hidden);
  assert.equal(el('waiting').children.length,0);
  assert.equal(Reader.records.size,0);
  assert.deepEqual(Reader.feedback(),[]);
  assert.equal(revoked,2);
  assert.equal(receipts,null);
  assert.deepEqual([primed,shown],[1,1]);
})().catch(e=>{console.error(e);process.exitCode=1;});
"""
        script = "\n".join((fixture, (assets / "week-one.js").read_text("utf-8"),
                            build_week_reader.READER, (assets / "teacher.js").read_text("utf-8"), checks))
        proc = subprocess.run(["node", "-"], input=script.encode("utf-8"), capture_output=True, timeout=15)
        self.assertEqual(proc.returncode, 0, proc.stderr.decode("utf-8", errors="replace"))

    @unittest.skipUnless(shutil.which("node"), "Requires Node for the local teacher controller")
    def test_auto_refresh_watches_an_open_roster_but_pauses_during_a_review(self):
        controller = Path(build_week_reader.ROOT, "deploy/vercel/teacher.js").read_text("utf-8")
        fixture = r"""
const assert = require('node:assert/strict');
const fields = {}, events = {};
const el = name => fields[name] ??= {
  value:'', textContent:'', replaceChildren(){}, focus(){}, reset(){}
};
const document = { getElementById:el, addEventListener(name, fn){events[name]=fn;} };
const windowEvents = {};
const window = {addEventListener(name,fn){windowEvents[name]=fn;},getSelection(){return {isCollapsed:!selecting};}};
window.self=window.top=window;
el('dashboard').hidden=true;
el('dashboard').querySelectorAll=()=>[{parentElement:el('g12-teacher'),getClientRects:()=>[{}]}];
const Reader={clear(){},records:new Map(),time:()=> '12:00'};
const Review={draw(){},reset(){},exporting:()=>false};
let timer, review=false, edits=false, selecting=false, reads=0, papers=0, roster=0;
const setTimeout=(fn,ms)=>timer={fn,ms};
const clearTimeout=()=>{timer=null;};
window.ClassCloud={
  teacherLogin:async()=>{},logout(){},
  async readClass(){reads++;return {roster:[],homework:[],feedback:[],received:{}};}
};
window.PaperTeacher={reset(){},editing:()=>false,async refresh(allowed){assert(allowed());papers++;return true;}};
window.G12Teacher={reset(){},editing:()=>edits,reviewing:()=>review,
  async refresh(automatic,allowed){assert(allowed());roster++;return true;}};
"""
        assertions = r"""
(async()=>{
  el('teacher-code').value='example';
  el('teacher-password').value='synthetic';
  await el('signin-form').onsubmit({preventDefault(){}});
  assert.deepEqual([reads,papers,roster],[1,1,1]);
  assert.ok(timer.ms>89000 && timer.ms<=90000);
  // Focus can stay on the grade selector after a keyboard class change.
  const picker=el('class-course');
  picker.matches=selector=>selector.includes('select');
  document.activeElement=picker;
  timer.fn();
  await new Promise(resolve=>setImmediate(resolve));
  assert.deepEqual([reads,papers,roster],[2,2,2]);
  for (const state of ['review open','unsaved marks','text selected']) {
    review=state==='review open';edits=state==='unsaved marks';selecting=state==='text selected';
    events.selectionchange();
    assert.ok(el('class-status').textContent.includes('Auto-refresh paused · '+state));
    timer.fn();
    assert.equal(timer.ms,10000);
    assert.deepEqual([reads,papers,roster],[2,2,2]);
  }
  selecting=false;
  document.activeElement={matches:picker.matches};
  events.focusin();
  assert.match(el('class-status').textContent,/paused · control in use/);
  timer.fn();
  assert.deepEqual([reads,papers,roster],[2,2,2]);
  document.activeElement=picker;
  timer.fn();
  await new Promise(resolve=>setImmediate(resolve));
  assert.deepEqual([reads,papers,roster],[3,3,3]);
  assert.match(el('class-status').textContent,/90 seconds/);
  // Ignore the previous automatic response even if the user changes
  // grade via a native picker with no key or pointer event.
  let finish;
  window.ClassCloud.readClass=()=>new Promise(resolve=>{reads++;finish=resolve;});
  timer.fn();
  windowEvents.change({target:picker});
  finish({roster:[],homework:[],feedback:[],received:{}});
  await new Promise(resolve=>setImmediate(resolve));
  assert.deepEqual([reads,papers,roster],[4,3,3]);
  el('sign-out').onclick();
  assert.equal(timer,null);
})().catch(e=>{console.error(e);process.exitCode=1;});
"""
        proc = subprocess.run(["node", "-"], input="\n".join((fixture, controller, assertions)).encode("utf-8"),
                              capture_output=True, timeout=15)
        self.assertEqual(proc.returncode, 0, proc.stderr.decode("utf-8", errors="replace"))
