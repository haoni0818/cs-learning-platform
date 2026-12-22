"""Only local synthetic fixtures. Never load the production cloud adapter."""

from pathlib import Path
import re
import shutil
import subprocess
import unittest

from scripts import build_cloud_teacher, build_week_reader


class CloudTeacherTest(unittest.TestCase):
    def test_locked_page_has_one_adapter_and_no_embedded_class_or_file_upload(self):
        page = build_cloud_teacher.render()
        self.assertIn('<section id="dashboard" hidden', page)
        self.assertIn('<script src="./cloud.js"></script>\n<script>', page)
        self.assertNotRegex(page, r'\b(?:localStorage|sessionStorage|fetch|XMLHttpRequest)\b|type="file"|CS-[A-F0-9]{8}')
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
const Review = {draw(value) {receipts=value;}, reset() {Reader.clear(); receipts=null;}};
window.ClassCloud = {
  async teacherLogin(user, password) {
    if (user!=='TEST' || password!=='synthetic') throw Error('private error');
  },
  async readClass() {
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
  assert.ok(el('dashboard').hidden);
  assert.ok(!el('signin-status').textContent.includes('private'));
  await login('synthetic');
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
})().catch(e=>{console.error(e);process.exitCode=1;});
"""
        script = "\n".join((fixture, (assets / "week-one.js").read_text("utf-8"),
                            build_week_reader.READER, (assets / "teacher.js").read_text("utf-8"), checks))
        proc = subprocess.run(["node", "-"], input=script.encode("utf-8"), capture_output=True, timeout=15)
        self.assertEqual(proc.returncode, 0, proc.stderr.decode("utf-8", errors="replace"))
