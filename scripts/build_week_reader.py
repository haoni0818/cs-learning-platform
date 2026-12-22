"""Build a standalone teacher reader for the Chapter 1 practice exports."""

import argparse
from base64 import b64encode
from hashlib import sha256
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]

READER = r"""
'use strict';

const Reader = (() => {
  const week = window.WeekOne;
  const deadline = Date.parse('2026-12-28T23:59:59.999+08:00');
  const limit = 256 * 1024;
  const keys = week.items.map(item => item.id);
  const records = new Map(), conflicts = new Map();
  function requireThat(ok, reason) {
    if (!ok) throw new Error(reason);
  }
  function exact(value, fields) {
    return value && typeof value === 'object' && !Array.isArray(value) &&
      Object.keys(value).length === fields.length && fields.every(k => Object.hasOwn(value, k));
  }
  function decode(text) {
    requireThat(typeof text === 'string' && text.length <= limit, 'File too large.');
    let payload;
    try { payload = JSON.parse(text); }
    catch { throw new Error('Invalid JSON.'); }
    // JSON.parse keeps only the final copy of a repeated field. Check the
    // original tokens too, including equivalent spellings with Unicode escapes.
    const stack = [];
    let lastToken;
    for (const [token] of text.matchAll(/"(?:[^"\\]|\\.)*"|[{}[\]:]/g)) {
      if (token === '{' || token === '[') {
        requireThat(stack.length < 4, 'Unexpected nested data.');
        stack.push(new Set());
      } else if (token === '}' || token === ']') {
        stack.pop();
      } else if (token === ':') {
        const name = JSON.parse(lastToken);
        const names = stack[stack.length - 1];
        requireThat(!names.has(name), 'Duplicate JSON field.');
        names.add(name);
      }
      lastToken = token;
    }
    return payload;
  }
  function read(text) {
    const data = decode(text);
    requireThat(exact(data, ['format', 'assignment', 'profile', 'versions']), 'Unexpected file fields.');
    requireThat(data.format === 'cs-learning-homework-v1' && data.assignment === week.id,
      'Wrong export format or homework set.');
    requireThat(typeof data.profile === 'string' && /^CS-[A-F0-9]{8}$/.test(data.profile),
      'Invalid anonymous code.');
    requireThat(Array.isArray(data.versions) && data.versions.length > 0 && data.versions.length <= 100,
      'Expected 1 to 100 versions.');
    const versions = data.versions.map((item, index) => {
      requireThat(exact(item, ['version','submitted','answers']) && item.version === index + 1,
        'Versions must start at 1 and run in order.');
      const stamp = item.submitted;
      requireThat(typeof stamp === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(stamp) &&
        Number.isFinite(Date.parse(stamp)) && new Date(stamp).toISOString() === stamp,
        'Invalid UTC submission time.');
      requireThat(exact(item.answers, keys), 'Expected exactly eight answer fields.');
      const answers = keys.map(id => {
        const answer = item.answers[id];
        requireThat(week.validate(id, answer) === '', 'Missing or malformed answer in version ' + item.version + '.');
        return answer;
      });
      const points = answers.map((answer, i) => Number(week.check(keys[i], answer)));
      return {version:item.version, stamp, late:Date.parse(stamp) > deadline, answers,
        points, score:points.reduce((sum, n) => sum + n, 0)};
    });
    return {code:data.profile, versions};
  }
  function merge(text) {
    const {code, versions} = read(text);
    const prior = records.get(code) || [];
    requireThat(!conflicts.has(code), code + ' is excluded until cleared.');
    for (let i = 0; i < Math.min(prior.length, versions.length); i++) {
      const a = prior[i], b = versions[i];
      if (a.stamp !== b.stamp || a.answers.some((x, j) => x !== b.answers[j])) {
        // No first-file-wins behaviour. Neither history can count until resolved.
        records.delete(code);
        conflicts.set(code, i + 1);
        throw new Error(code + ' has conflicting copies of version ' + (i + 1) + '.');
      }
    }
    if (versions.length <= prior.length) return 'duplicate';
    records.set(code, versions);
    return prior.length ? 'updated' : 'added';
  }
  function time(stamp) {
    return new Date(Date.parse(stamp) + 8 * 3600000).toISOString().slice(0, 19).replace('T', ' ');
  }
  function csv() {
    // No paths, file names, raw answers, free text or unverified scores.
    const rows = [['Code','Version','Submitted (UTC+8)','Timing','First score','Latest score','Out of',...keys]];
    for (const [code, versions] of records) {
      const last = versions[versions.length - 1];
      rows.push([code, last.version, time(last.stamp), last.late ? 'Late' : 'On time',
        versions[0].score, last.score, keys.length, ...last.points]);
    }
    function quote(value) {
      const cell = String(value);
      requireThat(!/^\s*[=+\-@]/.test(cell) && !/[\u0000-\u001F]/.test(cell), 'Unsafe spreadsheet value.');
      return '"' + cell.replaceAll('"','""') + '"';
    }
    return '\uFEFF' + rows.map(row => row.map(quote).join(',')).join('\r\n') + '\r\n';
  }
  function clear() { records.clear(); conflicts.clear(); }
  return {records, conflicts, merge, read, clear, time, csv, limit};
})();
"""

VIEW = r"""
(() => {
  const el = id => document.getElementById(id);
  const {records, conflicts, merge, time} = Reader;
  const picker = el('files'), drop = el('drop'), status = el('status');
  let busy = false;
  function add(parent, tag, value, cls) {
    const n = document.createElement(tag);
    if (value !== undefined) n.textContent = value;
    if (cls) n.className = cls;
    parent.append(n);
    return n;
  }
  function action(parent, name, fn) {
    const button = add(parent, 'button', name);
    button.type = 'button';
    button.onclick = fn;
    return button;
  }
  function stamp(v) { return time(v.stamp) + (v.late ? ' · Late' : ' · On time'); }
  function score(v) { return v.score + ' / ' + window.WeekOne.items.length; }
  function show(code) {
    const versions = records.get(code);
    if (!versions) return;
    for (const button of el('rows').querySelectorAll('button')) {
      button.setAttribute('aria-pressed', String(button.textContent === code));
    }
    const host = el('details');
    host.replaceChildren();
    host.hidden = false;
    const top = add(host, 'div', undefined, 'detail-head');
    const title = add(top, 'h2', code);
    const label = add(top, 'label', 'Submission ');
    const choose = add(label, 'select');
    for (const v of [...versions].reverse()) {
      const opt = add(choose, 'option', 'v' + v.version + ' · ' + score(v) + ' · ' + stamp(v));
      opt.value = String(v.version);
    }
    const detail = add(host, 'div');
    function render() {
      const index = Number(choose.value) - 1;
      const v = versions[index], old = versions[index - 1];
      detail.replaceChildren();
      const changes = old && v.answers.filter((value, i) => value !== old.answers[i]).length;
      const caption = old ? changes + (changes === 1 ? ' answer changed' : ' answers changed') +
        ' since v' + old.version + ' · ' + score(old) + ' → ' + score(v) : 'First submission · ' + score(v);
      add(detail, 'p', caption, 'change');
      for (const [i, q] of window.WeekOne.items.entries()) {
        const row = add(detail, 'section', undefined, 'field');
        const body = add(row, 'div');
        add(body, 'small', q.source);
        add(body, 'h3', (i + 1) + '. ' + q.topic);
        add(body, 'p', q.prompt);
        const changed = old && old.answers[i] !== v.answers[i];
        const result = add(row, 'div', undefined, 'answer');
        add(result, 'b', v.points[i] ? 'Correct · 1 / 1' : 'Incorrect · 0 / 1', v.points[i] ? 'right' : 'wrong');
        add(result, 'p', 'Answer  ' + v.answers[i]);
        if (changed) add(result, 'small', 'Was ' + old.answers[i] + ' · ' + old.points[i] + ' / 1');
        const solution = add(row, 'details');
        add(solution, 'summary', 'Key and explanation');
        add(solution, 'p', q.answer + ' · ' + q.explanation);
      }
    }
    choose.value = String(versions.length);
    choose.onchange = render;
    render();
    title.tabIndex = -1;
    title.focus({preventScroll:true});
    host.scrollIntoView({block:'nearest'});
  }
  function draw() {
    el('results').hidden = !records.size;
    el('conflict').hidden = !conflicts.size;
    el('save').disabled = busy || !records.size;
    el('clear').disabled = busy || !(records.size || conflicts.size || status.textContent);
    el('total').textContent = records.size + (records.size === 1 ? ' learner' : ' learners');
    const excluded = el('excluded');
    excluded.replaceChildren();
    for (const [code, version] of conflicts) add(excluded, 'li', code + ' · Conflict at version ' + version);
    const list = el('rows');
    list.replaceChildren();
    for (const [code, versions] of records) {
      const row = add(list, 'tr'), last = versions[versions.length - 1];
      const link = action(add(row,'td'), code, () => show(code));
      link.setAttribute('aria-pressed','false');
      add(row, 'td', 'v' + last.version);
      add(row, 'td', score(versions[0]));
      add(row, 'td', score(last));
      add(row, 'td', time(last.stamp));
      add(row, 'td', last.late ? 'Late' : 'On time', last.late ? 'wrong' : 'right');
    }
    el('details').hidden = true;
    el('details').replaceChildren();
  }
  async function load(files) {
    if (!files.length || busy) return;
    status.replaceChildren();
    if (files.length > 100 || files.reduce((n, file) => n + file.size, 0) > 10 * 1024 * 1024) {
      add(status, 'p', 'Select up to 100 files and 10 MiB per batch.', 'wrong');
      return;
    }
    busy = picker.disabled = el('save').disabled = el('clear').disabled = true;
    const count = {added:0, updated:0, duplicate:0};
    const errors = [];
    try {
      for (const [index, file] of files.entries()) {
        try {
          if (!/\.json$/i.test(file.name) || !file.size || file.size > Reader.limit) {
            throw new Error('Choose a non-empty JSON file of up to 256 KiB.');
          }
          const bytes = await file.arrayBuffer();
          const text = new TextDecoder('utf-8', {fatal:true}).decode(bytes);
          count[merge(text)]++;
        } catch (e) {
          errors.push('File ' + (index + 1) + ' · ' + (e.name === 'Error' ? e.message : 'Unable to read UTF-8 JSON.'));
        }
      }
    } finally {
      busy = picker.disabled = false;
      add(status, 'p', count.added + ' added · ' + count.updated + ' updated · ' +
        count.duplicate + ' duplicate' + (count.duplicate === 1 ? '' : 's') + ' · ' + errors.length + ' rejected');
      if (errors.length) {
        const list = add(status, 'ul', undefined, 'wrong');
        for (const line of errors) add(list, 'li', line);
      }
      draw();
    }
  }
  picker.onchange = () => {
    const files = Array.from(picker.files);
    picker.value = '';
    load(files);
  };
  document.addEventListener('dragover', e => e.preventDefault());
  document.addEventListener('drop', e => e.preventDefault());
  drop.ondragover = e => {e.preventDefault();drop.classList.add('over');};
  drop.ondragleave = () => drop.classList.remove('over');
  drop.ondrop = e => {
    e.preventDefault();
    drop.classList.remove('over');
    load(Array.from(e.dataTransfer.files));
  };
  el('clear').onclick = () => {Reader.clear();status.replaceChildren();draw();};
  el('save').onclick = () => {
    if (busy || !records.size) return;
    const url = URL.createObjectURL(new Blob([Reader.csv()], {type:'text/csv;charset=utf-8'}));
    const link = add(document.body, 'a');
    link.href = url;
    link.download = 'chapter-1-week-1-results.csv';
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  };
  draw();
})();
"""

CSS = """
*{box-sizing:border-box}
:root{font:16px/1.45 system-ui,sans-serif;color:#183b32;background:#f4f7f2}
body{margin:0}
main{max-width:1060px;margin:auto;padding:clamp(18px,4vw,50px) 18px}
header,.detail-head,footer,.bar{display:flex;align-items:center;gap:12px;justify-content:space-between;flex-wrap:wrap}
header{font-weight:750;color:#096854;margin-bottom:30px}
header span{padding:5px 12px;border-radius:18px;background:#e3eee4;font-size:.84rem}
h1,h2,h3,p{margin:0 0 8px}
h1{font-size:clamp(1.8rem,4vw,2.5rem);line-height:1.15;letter-spacing:-.04em}
h2{font-size:1.38rem}
h3{font-size:1rem;margin-top:3px}
p,small,footer{color:#4f665c}
button,select,.choose{border-radius:10px;border:1px solid #ccded3;background:white;color:#145744;font:inherit;font-size:.93rem;font-weight:650;padding:10px 14px;cursor:pointer}
button:hover,button[aria-pressed=true]{background:#e1f4ea}
button:disabled{opacity:.5;cursor:default}
input:focus-visible + .choose,:focus-visible{outline:3px solid #2b9883;outline-offset:3px}
#drop{position:relative;display:flex;align-items:center;gap:15px;padding:28px;flex-wrap:wrap;border-radius:20px;background:#e4f4e8;border:2px dashed #96bca0;margin-top:26px;cursor:pointer}
#drop.over,#drop:hover{background:#d7efde;border-color:#116651}
#files{position:absolute;opacity:0;inset:0;width:100%;height:100%;cursor:pointer}
.choose{border-color:#096854;color:white;background:#096854}
#status{margin-top:14px;font-size:.9rem}
.panel{padding:clamp(15px,3vw,28px);background:white;border:1px solid #d9e5dc;border-radius:20px;margin-top:20px}
#conflict{background:#fff5e4;border-color:#ecce96}
#conflict h2{color:#80380d}
.scroll{overflow:auto}
table{border-collapse:collapse;width:100%;text-align:left;font-variant-numeric:tabular-nums;white-space:nowrap}
td,th{border-bottom:1px solid #d9e5dc;padding:10px 12px}
th{font-size:.84rem;color:#4f665c}
td:first-child,th:first-child{padding-left:0}
tbody button{padding:8px 12px}
.right{color:#08654a}.wrong{color:#aa3719}
.field{display:grid;grid-template-columns:1fr minmax(180px,30%);gap:8px 24px;padding:18px 0;border-top:1px solid #d9e5dc}
.field details{grid-column:1/-1;font-size:.9rem}
.field summary{color:#096854;cursor:pointer}
.field details p{margin-top:6px}
.change{margin:12px 0}
.answer{overflow-wrap:anywhere}
.answer p,.answer small{white-space:pre-wrap;margin:3px 0}
footer{margin-top:18px;font-size:.85rem}
footer span{flex:1 1 26rem}
@media(max-width:660px){
 .field{display:block}.answer{margin:10px 0}.detail-head label,.detail-head select{display:block;width:100%}
 #drop{padding:18px}.panel{padding:14px}
}
"""

PAGE = """<!doctype html>
<html lang="en-GB">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src '__JS_HASH__'; style-src '__CSS_HASH__'; img-src data:; connect-src 'none'; form-action 'none'; base-uri 'none'; object-src 'none'; frame-src 'none'">
<meta name="viewport" content="width=device-width, initial-scale=1">
<link rel="icon" href="data:,">
<title>Week 1 homework · Offline review</title>
<style>__CSS__</style>
</head>
<body>
<main>
<header>CS Learning · Teacher <span>Offline review</span></header>
<h1>Chapter 1 · Week 1 homework</h1>
<p>Due 28 December 2026, end of day (UTC+8). Each of the eight answer fields earns one practice point.</p>
<p>The browser reports the learner code and submission time. Neither is verified. Practice scores are unofficial.</p>
<label id="drop">
  <input id="files" type="file" multiple accept=".json,application/json" aria-label="Choose homework JSON files">
  <span class="choose">Choose JSON files</span>
  <small>or drop them here · 256 KiB per file · 100 files and 10 MiB per batch</small>
</label>
<div id="status" role="status" aria-live="polite"></div>
<section class="panel" id="conflict" hidden>
  <h2>Conflicting histories excluded</h2>
  <p>Check the files with the learner. Clear this list and import a consistent history for each code.</p>
  <ul id="excluded"></ul>
</section>
<section class="panel" id="results" hidden>
  <div class="bar"><h2 id="total">Results</h2><button id="save" disabled>Export scores to CSV</button></div>
  <p>Select a learner code to see individual answers and earlier versions.</p>
  <div class="scroll"><table>
    <thead><tr><th>Code</th><th>Latest</th><th>First score</th><th>Latest score</th><th>Submitted (UTC+8)</th><th>Timing</th></tr></thead>
    <tbody id="rows"></tbody>
  </table></div>
</section>
<section class="panel" id="details" hidden></section>
<footer>
  <span>Files remain in this tab. Reloading clears all imports. The CSV includes codes, times and scores only.</span>
  <button id="clear" disabled>Clear list</button>
</footer>
</main>
<script>__JS__</script>
</body>
</html>
"""


def digest(text):
    return "sha256-" + b64encode(sha256(text.encode("utf-8")).digest()).decode("ascii")


def render():
    bank = (ROOT / "deploy/vercel/week-one.js").read_text("utf-8")
    script = bank + "\n" + READER + "\n" + VIEW
    if "</script" in script.lower() or "</style" in CSS.lower():
        raise ValueError("Unexpected inline markup")
    return (PAGE.replace("__CSS_HASH__", digest(CSS)).replace("__JS_HASH__", digest(script))
            .replace("__CSS__", CSS).replace("__JS__", script))


def build(out):
    path = Path(out).expanduser()
    if path.suffix.lower() != ".html" or path.is_symlink():
        raise ValueError("Choose a new .html file")
    data = render().encode("utf-8")
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("xb") as output:
        output.write(data)
    return path.resolve()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--out", type=Path, required=True)
    options = parser.parse_args()
    try:
        print(build(options.out))
    except (OSError, ValueError) as exc:
        parser.error(str(exc))
