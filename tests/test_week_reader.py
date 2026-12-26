"""Synthetic export files only. No network requests or school data."""
from base64 import b64encode
from hashlib import sha256
from pathlib import Path
import re
import shutil
import subprocess
from tempfile import TemporaryDirectory
import unittest

from scripts import build_week_reader as reader


class WeekReaderTest(unittest.TestCase):
    def test_standalone_html_checksums_and_no_overwrite(self):
        with TemporaryDirectory() as root:
            output = Path(root, "teacher.html")
            reader.build(output)
            text = output.read_text("utf-8")
            self.assertEqual(text, reader.render())
            self.assertIn("connect-src 'none'", text)
            self.assertIn("default-src 'none'", text)
            self.assertNotRegex(text, r"https?://|\bfetch\(|localStorage|sessionStorage")
            for tag in ("script", "style"):
                [source] = re.findall(f"<{tag}>(.*?)</{tag}>", text, re.S)
                digest = b64encode(sha256(source.encode("utf-8")).digest()).decode("ascii")
                self.assertIn(f"{tag}-src 'sha256-{digest}'", text)
            with self.assertRaises(FileExistsError):
                reader.build(output)

    def check_logic(self, tests):
        if not shutil.which("node"):
            self.skipTest("Requires Node to run the embedded reader")
        bundle = reader.render().split("<script>", 1)[1].split("</script>", 1)[0]
        bank_and_logic = bundle.removesuffix(reader.VIEW)
        self.assertNotEqual(bundle, bank_and_logic)
        setup = r"""
const assert = require('node:assert/strict');
const {read, merge, clear, records, conflicts, csv} = Reader;
const code='CS-4A7B81EF', week=window.WeekOne;
const key=week.items[0].id;
function exportFile() {
  const answers = Object.fromEntries(week.items.map(item => [item.id, item.answer]));
  return {format:'cs-learning-homework-v1', assignment:week.id, profile:code, versions:[
    {version:1, submitted:'2026-12-30T15:59:59.999Z', answers:{...answers, [key]:'3000'}},
    {version:2, submitted:'2026-12-30T16:00:00.000Z', answers},
  ]};
}
const two=exportFile(), one=exportFile();
one.versions.pop();
const first=JSON.stringify(one), both=JSON.stringify(two);
"""
        proc = subprocess.run(["node", "-"], input=("const window={};\n" + bank_and_logic + setup + tests).encode("utf-8"),
                              capture_output=True, timeout=15)
        self.assertEqual(proc.returncode, 0, proc.stderr.decode("utf-8", errors="replace"))

    def test_reader_contract_history_conflicts_and_csv(self):
        self.check_logic(r"""
assert.equal(merge(first), 'added');
assert.equal(merge(both), 'updated');
assert.equal(merge(first), 'duplicate');
two.versions[0].answers = Object.fromEntries(Object.entries(two.versions[0].answers).reverse());
assert.equal(merge(JSON.stringify(two)), 'duplicate');
assert.deepEqual(records.get(code).map(v => [v.late, v.score]), [[false,7],[true,8]]);
assert.equal(Reader.time(records.get(code)[1].stamp), '2026-12-31 00:00:00');
const exported=csv();
assert.equal(exported.charCodeAt(0), 0xfeff);
assert.match(exported, /"CS-4A7B81EF","2","2026-12-31 00:00:00","Late","7","8","8"/);
assert.ok(!exported.includes('3000') && !exported.includes('3072'));
for (const mutate of [
  p=>p.profile='=CMD()', p=>p.profile='CS-4a7b81ef', p=>p.assignment='other',
  p=>p.format='v2', p=>p.learner='extra', p=>p.versions=[], p=>p.versions[1].score=99,
  p=>p.versions[0].answers.other='0', p=>delete p.versions[1].answers[key],
  p=>p.versions[1].version=3, p=>p.versions[0].version='1',
  p=>p.versions[1].answers[key]=null, p=>p.versions[0].answers[key]='=SUM(1,2)',
  p=>p.versions[0].submitted='2026-02-29T12:00:00.123Z',
  p=>p.versions[0].submitted='2026-12-30T23:59:59.999+08:00',
]) {
  const file=exportFile();
  mutate(file);
  assert.throws(()=>merge(JSON.stringify(file)));
}
assert.throws(()=>merge(first.replace('{"format"', '{"\\u0066ormat":"x","format"')), /Duplicate/);
assert.throws(()=>read(' '.repeat(Reader.limit+1)));
const many=exportFile();
many.versions=Array.from({length:100}, (_,i)=>({...many.versions[0],version:i+1}));
assert.equal(read(JSON.stringify(many)).versions.length,100);
many.versions.push({...many.versions[0],version:101});
assert.throws(()=>read(JSON.stringify(many)));
assert.equal(csv(),exported);
for (const change of [
  v=>v.answers[key]='3001', v=>v.submitted='2026-12-30T15:59:59.998Z'
]) {
  clear();
  const other=exportFile();
  other.profile='CS-ABCDEF01';
  merge(JSON.stringify(other));
  const mismatch=exportFile();
  change(mismatch.versions[0]);
  merge(JSON.stringify(mismatch));
  assert.throws(()=>merge(first), /conflicting/);
  assert.equal(conflicts.get(code),1);
  assert.equal(records.size,1);
  assert.equal(records.has(code),false);
  assert.ok(!csv().includes(code));
  assert.throws(()=>merge(both), /excluded/);
}
clear();
assert.equal(records.size+conflicts.size,0);
""")

    def test_class_review_counts_each_code_once_even_after_conflicts(self):
        self.check_logic(r"""
const {questions,questionCsv}=Reader;
assert.deepEqual(questions(), []);
merge(first);
merge(both);
merge(both);
const b=exportFile(), c=exportFile(), d=exportFile();
b.profile='CS-00000002';
c.profile='CS-00000003';
d.profile='CS-00000004';
b.versions.pop();
c.versions.reverse();
c.versions.forEach((v,i)=>v.version=i+1);
d.versions.push({...d.versions[0],version:3,answers:{...d.versions[0].answers}});
for (const file of [b,c,d]) {
  file.versions.at(-1).answers[week.items[7].id]='68';
  merge(JSON.stringify(file));
}
const report=questions();
assert.equal(report.length,8);
assert.deepEqual(report[0], {index:0,total:4,first:1,latest:1,corrected:1,
  still:[b.profile,d.profile],newly:[c.profile],missed:3});
assert.deepEqual(report[1], {index:7,total:4,first:3,latest:1,corrected:0,
  still:[b.profile],newly:[c.profile,d.profile],missed:3});
assert.deepEqual(report.slice(2).map(r=>r.index),[1,2,3,4,5,6]);
const sheet=questionCsv();
assert.equal(sheet.charCodeAt(0),0xfeff);
assert.equal(sheet.trim().split('\r\n').length,9);
assert.match(sheet, /"1","Storage units",[^,]*,"4","1","1","1","2","1","3"/);
assert.doesNotMatch(sheet, /CS-|3000|3072|001000101110/);
const other=exportFile();
other.versions[0].answers[key]='4000';
assert.throws(()=>merge(JSON.stringify(other)),/conflicting/);
assert.equal(questions()[0].total,3);
assert.equal(questions()[0].corrected,0);
assert.equal(questions()[0].latest,0);
clear();
assert.deepEqual(questions(), []);
assert.equal(questionCsv().trim().split('\r\n').length,1);
""")

    def test_feedback_is_anonymous_and_independent_from_homework(self):
        self.check_logic(r"""
const {feedback,ratingConflicts,questionCsv}=Reader;
const profile=code;
const note='=1+2\n<img src=x>\tSynthetic feedback';
const daily={id:'a'.repeat(32),day:'2026-12-22',activity:'daily',stars:3,comment:note};
const practice={id:'b'.repeat(32),day:'2026-12-23',activity:'practice',stars:5,comment:''};
const extra={...daily,id:'c'.repeat(32),stars:1,comment:''};
const file=(ratings,more={})=>JSON.stringify({format:'cs-learning-feedback-v1',ratings,...more});
assert.deepEqual(feedback(),[]);
merge(both);
const scores=csv(), questions=questionCsv();
merge(file([daily,practice,daily]));
merge(file([practice,extra,daily]));
assert.deepEqual(feedback(), [
  {activity:'daily',count:2,mean:2,distribution:[1,0,1,0,0],comments:[{day:daily.day,stars:3,comment:note}]},
  {activity:'practice',count:1,mean:5,distribution:[0,0,0,0,1],comments:[]},
]);
assert.equal(csv(), scores);
assert.equal(questionCsv(), questions);
const baseline=feedback();
for (const bad of [
  {id:'A'.repeat(32)}, {id:'f'.repeat(31)}, {id:'g'.repeat(32)}, {day:'2026-02-29'}, {day:'2026-2-01'},
  {day:null}, {stars:0}, {stars:6}, {stars:2.5}, {stars:'3'}, {stars:true}, {stars:5},
  {activity:'other'}, {comment:null}, {comment:'\u0000'}, {comment:'a'.repeat(301)}, {profile}
]) {
  assert.throws(()=>merge(file([{...daily,comment:'Must not cause a conflict'}, {...daily,...bad}])));
}
assert.throws(()=>merge(file([daily], {profile})));
assert.throws(()=>merge(file([])));
assert.throws(()=>merge(file(Array(61).fill(daily))));
assert.throws(()=>merge(file([daily]).replace('"stars":3','"stars":4,"stars":3')),/Duplicate/);
assert.deepEqual(feedback(),baseline);
assert.equal(ratingConflicts.size,0);
merge(file([{...daily,comment:'Changed'},practice]));
assert.equal(ratingConflicts.size,1);
merge(file([daily]));
assert.equal(feedback()[0].count,1);
assert.deepEqual(feedback()[0].comments,[]);
assert.equal(csv(),scores);
assert.equal(questionCsv(),questions);
for (const change of [{stars:2},{day:'2026-12-25'},{activity:'practice'}]) {
  clear();
  merge(file([{...daily,...change},daily]));
  assert.equal(ratingConflicts.size,1);
  assert.deepEqual(feedback(),[]);
}
clear();
assert.equal(ratingConflicts.size,0);
merge(file(Array.from({length:60},(_,i)=>({...daily,id:i.toString(16).padStart(32,'0'),comment:'x'.repeat(300)}))));
assert.equal(feedback()[0].count,60);
assert.equal(records.size,0);
assert.deepEqual(Reader.questions(),[]);
""")
