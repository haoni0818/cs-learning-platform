"""Check both static catalogues without downloading questions or student data."""
import json
import os
from pathlib import Path
import shutil
import subprocess
from tempfile import TemporaryDirectory
import unittest

from scripts import build_class_pages, build_cloud_teacher


REVIEWS = json.loads((Path(__file__).parents[1] / "bank_data/paper_chapters_v1.json").read_text("utf-8"))


class PaperChapterPages(unittest.TestCase):
    def test_both_pages_embed_only_the_public_fields(self):
        module = build_cloud_teacher.past_papers()
        self.assertNotIn("/*PAPER_CHAPTERS*/", module)
        payload = module.split("const chapterReviews=", 1)[1].split(";\n", 1)[0]
        fields = {"marks", "fromChapters", "chapters", "topic", "removeTags", "addTags"}
        self.assertEqual(json.loads(payload), {k: {f: v[f] for f in fields} for k, v in REVIEWS.items()})
        with TemporaryDirectory() as root:
            site = Path(root) / "class"
            build_class_pages.build(site, dict(project=build_class_pages.PROJECT, key="AIza" + "x" * 35))
            for name in ("study.js", "teacher.html"):
                page = (site / name).read_text("utf-8")
                self.assertEqual(page.count(module), 1)
                self.assertFalse(any(row["fingerprint"] in page for row in REVIEWS.values()))

    def check_catalogue(self, rows):
        # Exercise the actual listing and search projection without exposing it on window.
        module = build_cloud_teacher.past_papers().replace("Object.freeze({mount,stop})", "{item}")
        script = r"""
const assert = require('node:assert/strict');
const {source,rows,reviews} = JSON.parse(require('node:fs').readFileSync(0, 'utf8'));
const paperMaxima = {};
const window = {ClassCloud:{paperMaxima}, addEventListener(){}};
new Function('window', source)(window);
const {item} = window.PastPapers;
const before = JSON.stringify(rows);
for (const teacher of [false, true]) {
  let changed = 0, primary = 0;
  for (const r of Object.values(rows)) {
    const q = item(r,teacher,'g12'), edit = reviews[r.id];
    assert.equal(q.locked,!teacher && r.locked);
    if (!edit) { assert.equal(q.meta,r); continue; }
    assert.ok(!r.locked);
    assert.equal(q.topic,edit.topic);
    assert.deepEqual(q.chapters,edit.chapters);
    assert.deepEqual(q.meta,{...r,topic:edit.topic,chapters:edit.chapters,
      tags:[...new Set([...r.tags.filter(t=>!edit.removeTags.includes(t)),...edit.addTags])]});
    assert.equal(item(q.meta,teacher,'g11').meta,q.meta);
    if (q.topic !== r.topic) primary++;
    if (q.meta !== r) changed++;
  }
  assert.equal(changed,Object.keys(reviews).length);
  assert.equal(primary,11);
  const row = rows['9618_s26_33_q2'];
  const q = item(row,teacher,'g11');
  assert.match(q.index,/\bch14\b/);
  assert.doesNotMatch(q.index,/\b(ch19|algorithms)\b/);
  for (const change of [{locked:true},{marks:5},{topic:'Chapter 14 · Another edition'},
      {chapters:[19]},{chapters:[14,19]},{tags:['Algorithms']}]) {
    const stale = {...row,...change};
    assert.equal(item(stale,teacher,'g11').meta,stale);
  }
  paperMaxima[row.id] = row.marks;
  const locked = item(row,teacher,'g11');
  assert.equal(locked.meta,row);
  assert.equal(locked.locked,!teacher);
  delete paperMaxima[row.id];
}
assert.equal(JSON.stringify(rows),before);
"""
        subprocess.run(["node", "-e", script], check=True,
                       input=json.dumps(dict(source=module, rows=rows, reviews=REVIEWS)).encode())

    @unittest.skipUnless(shutil.which("node"), "Requires Node")
    def test_ordered_chapters_tag_removal_and_locks(self):
        rows = {}
        for qid, edit in REVIEWS.items():
            original = edit["fromChapters"]
            topic = edit["topic"] if original[0] == edit["chapters"][0] else f"Chapter {original[0]} · Example"
            rows[qid] = dict(id=qid, marks=edit["marks"], topic=topic, chapters=original,
                             tags=["Keep", *edit["removeTags"]], locked=False)
        self.check_catalogue(rows)

    @unittest.skipUnless(shutil.which("node") and os.getenv("SCHOOL_TEST_PAPER_METADATA"),
                         "Set SCHOOL_TEST_PAPER_METADATA to the local ID-keyed display catalogue")
    def test_full_catalogue(self):
        rows = json.loads(Path(os.environ["SCHOOL_TEST_PAPER_METADATA"]).read_text("utf-8"))
        self.assertEqual(len(rows), 970)
        self.assertEqual(sum(row["locked"] for row in rows.values()), 8)
        self.check_catalogue(rows)
