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

    @unittest.skipUnless(shutil.which("node"), "Requires Node to run the embedded reader")
    def test_reader_contract_history_conflicts_and_csv(self):
        bundle = reader.render().split("<script>", 1)[1].split("</script>", 1)[0]
        bank_and_logic = bundle.removesuffix(reader.VIEW)
        self.assertNotEqual(bundle, bank_and_logic)
        tests = r"""
const assert = require('node:assert/strict');
const {read, merge, clear, records, conflicts, csv} = Reader;
const code='CS-4A7B81EF', week=window.WeekOne;
const key=week.items[0].id;
function exportFile() {
  const answers = Object.fromEntries(week.items.map(item => [item.id, item.answer]));
  return {format:'cs-learning-homework-v1', assignment:week.id, profile:code, versions:[
    {version:1, submitted:'2026-12-28T15:59:59.999Z', answers:{...answers, [key]:'3000'}},
    {version:2, submitted:'2026-12-28T16:00:00.000Z', answers},
  ]};
}
const two=exportFile(), one=exportFile();
one.versions.pop();
const first=JSON.stringify(one), both=JSON.stringify(two);
assert.equal(merge(first), 'added');
assert.equal(merge(both), 'updated');
assert.equal(merge(first), 'duplicate');
two.versions[0].answers = Object.fromEntries(Object.entries(two.versions[0].answers).reverse());
assert.equal(merge(JSON.stringify(two)), 'duplicate');
assert.deepEqual(records.get(code).map(v => [v.late, v.score]), [[false,7],[true,8]]);
assert.equal(Reader.time(records.get(code)[1].stamp), '2026-12-29 00:00:00');
const exported=csv();
assert.equal(exported.charCodeAt(0), 0xfeff);
assert.match(exported, /"CS-4A7B81EF","2","2026-12-29 00:00:00","Late","7","8","8"/);
assert.ok(!exported.includes('3000') && !exported.includes('3072'));
for (const mutate of [
  p=>p.profile='=CMD()', p=>p.profile='CS-4a7b81ef', p=>p.assignment='other',
  p=>p.format='v2', p=>p.learner='extra', p=>p.versions=[], p=>p.versions[1].score=99,
  p=>p.versions[0].answers.other='0', p=>delete p.versions[1].answers[key],
  p=>p.versions[1].version=3, p=>p.versions[0].version='1',
  p=>p.versions[1].answers[key]=null, p=>p.versions[0].answers[key]='=SUM(1,2)',
  p=>p.versions[0].submitted='2026-02-29T12:00:00.123Z',
  p=>p.versions[0].submitted='2026-12-28T23:59:59.999+08:00',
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
  v=>v.answers[key]='3001', v=>v.submitted='2026-12-28T15:59:59.998Z'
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
"""
        proc = subprocess.run(["node", "-"], input=("const window={};\n" + bank_and_logic + tests).encode("utf-8"),
                              capture_output=True, timeout=15)
        self.assertEqual(proc.returncode, 0, proc.stderr.decode("utf-8", errors="replace"))
