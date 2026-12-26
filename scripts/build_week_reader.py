"""Build a standalone reader for Week 1 homework and anonymous study feedback."""

import argparse
from base64 import b64encode
from hashlib import sha256
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]

READER = r"""
'use strict';

const Reader = (() => {
  const week = window.WeekOne;
  const deadline = Date.parse('2026-12-30T23:59:59.999+08:00');
  const limit = 256 * 1024;
  const keys = week.items.map(item => item.id);
  const records = new Map(), conflicts = new Map();
  const ratings = new Map(), ratingConflicts = new Set();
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
  function readFeedback(data) {
    requireThat(exact(data, ['format','ratings']), 'Unexpected feedback fields.');
    requireThat(Array.isArray(data.ratings) && data.ratings.length >= 1 && data.ratings.length <= 60,
      'Expected 1 to 60 ratings.');
    for (const r of data.ratings) {
      requireThat(exact(r, ['id','day','activity','stars','comment']), 'Unexpected rating fields.');
      requireThat(typeof r.id === 'string' && /^[a-f0-9]{32}$/.test(r.id), 'Invalid rating ID.');
      requireThat(typeof r.day === 'string' && /^\d{4}-\d\d-\d\d$/.test(r.day) &&
        Number.isFinite(Date.parse(r.day)) && new Date(r.day).toISOString().slice(0, 10) === r.day,
        'Invalid feedback date.');
      requireThat(r.activity === 'daily' || r.activity === 'practice', 'Unknown activity.');
      requireThat(Number.isInteger(r.stars) && r.stars >= 1 && r.stars <= 5, 'Expected 1 to 5 stars.');
      requireThat(typeof r.comment === 'string' && r.comment.length <= 300 &&
        !/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(r.comment) &&
        (r.stars !== 5 || r.comment === ''), 'Invalid comment.');
    }
    return data;
  }
  function read(text) {
    const data = decode(text);
    if (data?.format === 'cs-learning-feedback-v1') return readFeedback(data);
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
    const input = read(text);
    // Validation covers the entire file before any mutation. An ambiguous
    // rating ID affects only that rating, never a learner's homework.
    if (input.ratings) {
      for (const r of input.ratings) {
        if (ratingConflicts.has(r.id)) continue;
        const prior = ratings.get(r.id);
        if (!prior) ratings.set(r.id, r);
        else if (['day','activity','stars','comment'].some(field => prior[field] !== r[field])) {
          ratings.delete(r.id);
          ratingConflicts.add(r.id);
        }
      }
      return 'feedback';
    }
    const {code, versions} = input;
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
  function feedback() {
    return ['daily','practice'].map(activity => {
      const votes = [...ratings.values()].filter(r => r.activity === activity);
      const count = votes.length;
      const mean = count ? votes.reduce((total, r) => total + r.stars, 0) / count : null;
      const distribution = [0,0,0,0,0];
      for (const vote of votes) distribution[vote.stars - 1]++;
      const comments = votes.filter(r => r.comment.trim())
        .sort((a, b) => b.day.localeCompare(a.day) || a.id.localeCompare(b.id))
        .map(({day, stars, comment}) => ({day, stars, comment}));
      return {activity, count, mean, distribution, comments};
    }).filter(row => row.count);
  }
  // Recompute from accepted histories. A conflict can remove a previously
  // accepted code, and repeated imports must never add another learner.
  function questions() {
    if (!records.size) return [];
    const rows = keys.map((_, index) => ({
      index, total:records.size, first:0, latest:0, corrected:0, still:[], newly:[], missed:0,
    }));
    for (const [code, versions] of records) {
      const start = versions[0].points, end = versions[versions.length - 1].points;
      for (const row of rows) {
        const i = row.index;
        row.first += start[i];
        row.latest += end[i];
        if (!end[i]) {
          row.missed++;
          (start[i] ? row.newly : row.still).push(code);
        } else if (!start[i]) {
          row.corrected++;
        }
      }
    }
    for (const row of rows) {
      row.still.sort();
      row.newly.sort();
    }
    return rows.sort((a, b) => b.missed - a.missed || b.still.length - a.still.length || a.index - b.index);
  }
  function questionCsv() {
    const rows = [['Question','Topic','Source','Learners','First correct','Latest correct',
      'Corrected','Still incorrect','Newly incorrect','Latest incorrect']];
    for (const q of questions()) {
      const item = week.items[q.index];
      rows.push([q.index + 1, item.topic, item.source, q.total, q.first, q.latest,
        q.corrected, q.still.length, q.newly.length, q.missed]);
    }
    return spreadsheet(rows);
  }
  function csv(receipts) {
    // No paths, file names, raw answers, free text or unverified scores.
    const columns = receipts ? ['Last received (UTC+8)','Device time (UTC+8)','Device timing'] :
      ['Submitted (UTC+8)','Timing'];
    const rows = [['Code','Version',...columns,'First score','Latest score','Out of',...keys]];
    for (const [code, versions] of records) {
      const last = versions[versions.length - 1];
      const received = receipts ? [receipts.get(code) || 'Unavailable'] : [];
      rows.push([code, last.version, ...received, time(last.stamp), last.late ? 'Late' : 'On time',
        versions[0].score, last.score, keys.length, ...last.points]);
    }
    return spreadsheet(rows);
  }
  function spreadsheet(rows) {
    function quote(value) {
      const cell = String(value);
      requireThat(!/^\s*[=+\-@]/.test(cell) && !/[\u0000-\u001F]/.test(cell), 'Unsafe spreadsheet value.');
      return '"' + cell.replaceAll('"','""') + '"';
    }
    return '\uFEFF' + rows.map(row => row.map(quote).join(',')).join('\r\n') + '\r\n';
  }
  function clear() {
    records.clear(); conflicts.clear();
    ratings.clear(); ratingConflicts.clear();
  }
  return {records, conflicts, merge, read, clear, time, csv, questions, questionCsv,
    feedback, ratingConflicts, limit};
})();
"""

REVIEW_VIEW = r"""
const Review = (() => {
  const el = id => document.getElementById(id);
  const {records, conflicts, merge, time} = Reader;
  const picker = el('files'), drop = el('drop'), status = el('status');
  let busy = false, receipts = null;
  const downloads = new Set();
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
  function stamp(v) {
    return (receipts ? 'Device · ' : '') + time(v.stamp) + (v.late ? ' · Late' : ' · On time');
  }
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
    if (receipts) action(top, 'Close submission', () => {
      host.hidden = true;
      host.replaceChildren();
      const selected = el('rows').querySelector('button[aria-pressed="true"]');
      if (selected) {
        selected.setAttribute('aria-pressed','false');
        selected.focus({preventScroll:true});
        selected.scrollIntoView({block:'nearest'});
      }
    });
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
  function explain(row, host) {
    const item = window.WeekOne.items[row.index];
    add(host, 'small', item.source);
    add(host, 'h3', item.prompt);
    add(host, 'p', 'Answer · ' + item.answer + '. ' + item.explanation);
    const counts = add(host, 'div', undefined, 'counts');
    for (const [label, count] of [
      ['Corrected', row.corrected], ['Still incorrect', row.still.length], ['Newly incorrect', row.newly.length]
    ]) {
      const cell = add(counts, 'div');
      add(cell, 'strong', count);
      add(cell, 'span', label);
    }
    window.ClassFocus?.attach(host, Reader, row);
    if (!row.missed) return;
    add(host, 'h3', 'Who to follow up with');
    add(host, 'p', 'Latest answers for this question', 'hint');
    const list = add(host, 'ul', undefined, 'follow-up');
    for (const codes of [row.still, row.newly]) {
      for (const code of codes) {
        const versions = records.get(code);
        if (!versions) continue;
        const last = versions[versions.length - 1];
        const line = add(list, 'li');
        add(line, 'b', code);
        add(line, 'span', versions.length === 1 ? 'One submission' :
          codes === row.still ? 'Still incorrect' : 'Newly incorrect');
        add(line, 'code', last.answers[row.index]);
      }
    }
  }
  function drawQuestions() {
    const target = el('questions');
    target.replaceChildren();
    el('class-review').hidden = !records.size;
    el('save-questions').disabled = busy || !records.size;
    const rows = Reader.questions();
    const note = el('question-note');
    note.replaceChildren();
    if (!rows.length) return;
    const learners = records.size + (records.size === 1 ? ' learner' : ' learners');
    note.textContent = learners + ' · ' + (rows[0].missed ?
      'Most missed on the latest submission first. Open a question to see who needs help.' :
      'All latest answers are correct. Open a question to see earlier mistakes.');
    for (const row of rows) {
      const item = window.WeekOne.items[row.index];
      const question = add(target, 'details', undefined, 'question');
      const summary = add(question, 'summary');
      const title = add(summary, 'span', undefined, 'topic');
      add(title, 'b', 'Q' + (row.index + 1));
      add(title, 'strong', item.topic);
      const movement = add(summary, 'span', undefined, 'movement');
      add(movement, 'span', row.first + ' / ' + row.total + ' → ');
      add(movement, 'strong', row.latest + ' / ' + row.total);
      add(movement, 'span', ' correct');
      add(summary, 'span', row.missed ? row.missed + ' missed' : 'All correct',
        row.missed ? 'badge needs' : 'badge');
      const body = add(question, 'div', undefined, 'breakdown');
      question.ontoggle = () => {
        body.replaceChildren();
        if (question.open && question.isConnected && !busy) explain(row, body);
      };
    }
  }
  function drawFeedback() {
    const target = el('activities');
    target.replaceChildren();
    const reports = Reader.feedback(), excluded = Reader.ratingConflicts.size;
    el('feedback').hidden = !reports.length && !excluded;
    el('rating-conflicts').textContent = excluded ? excluded +
      (excluded === 1 ? ' conflicting rating excluded.' : ' conflicting ratings excluded.') +
      (picker ? ' Clear the list to start again.' : '') : '';
    for (const report of reports) {
      const panel = add(target, 'details', undefined, 'activity');
      const summary = add(panel, 'summary');
      add(summary, 'strong', report.activity === 'daily' ? 'Daily three' : 'Practice');
      add(summary, 'b', report.mean.toFixed(1) + ' / 5');
      const n = report.comments.length;
      add(summary, 'small', report.count + (report.count === 1 ? ' rating' : ' ratings') +
        ' · ' + n + (n === 1 ? ' comment' : ' comments'));
      const body = add(panel, 'div', undefined, 'breakdown');
      panel.ontoggle = () => {
        body.replaceChildren();
        if (!panel.open || !panel.isConnected || busy) return;
        const distribution = add(body, 'div', undefined, 'distribution');
        for (let i = 5; i >= 1; i--) {
          const part = add(distribution, 'span');
          add(part,'small', i + (i === 1 ? ' star' : ' stars'));
          add(part,'b', report.distribution[i - 1]);
        }
        for (const {day, stars, comment} of report.comments) {
          const entry = add(body, 'article');
          add(entry, 'small', day + ' · ' + stars + ' / 5');
          const note = add(entry, 'p', comment);
          note.dir = 'auto';
        }
      };
    }
  }
  function draw(received = null) {
    receipts = received;
    drawQuestions();
    drawFeedback();
    el('results').hidden = !records.size;
    el('conflict').hidden = !conflicts.size;
    el('save').disabled = busy || !records.size;
    if (picker) el('clear').disabled = busy || !(records.size || conflicts.size || !el('feedback').hidden || status.textContent);
    el('total').textContent = receipts ? 'Submitted work' :
      records.size + (records.size === 1 ? ' learner' : ' learners');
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
      if (receipts) add(row, 'td', receipts.get(code) || 'Unavailable');
      add(row, 'td', time(last.stamp));
      add(row, 'td', last.late ? 'Late' : 'On time', last.late ? 'wrong' : 'right');
    }
    el('details').hidden = true;
    el('details').replaceChildren();
  }
  function reset() {
    Reader.clear();
    for (const url of downloads) URL.revokeObjectURL(url);
    downloads.clear();
    draw();
  }
  function download(makeCsv, name) {
    if (busy || !records.size) return;
    const url = URL.createObjectURL(new Blob([makeCsv()], {type:'text/csv;charset=utf-8'}));
    downloads.add(url);
    const link = add(document.body, 'a');
    link.href = url;
    link.download = name;
    link.click();
    link.remove();
    setTimeout(() => {
      if (downloads.delete(url)) URL.revokeObjectURL(url);
    }, 10000);
  }
  el('save').onclick = () => download(() => Reader.csv(receipts), 'chapter-1-week-1-results.csv');
  el('save-questions').onclick = () => download(Reader.questionCsv, 'chapter-1-week-1-questions.csv');
  draw();
"""

OFFLINE_FILES = r"""
  async function load(files) {
    if (!files.length || busy) return;
    status.replaceChildren();
    if (files.length > 100 || files.reduce((n, file) => n + file.size, 0) > 10 * 1024 * 1024) {
      add(status, 'p', 'Select up to 100 files and 10 MiB per batch.', 'wrong');
      return;
    }
    busy = picker.disabled = el('save').disabled = el('save-questions').disabled = el('clear').disabled = true;
    const count = {added:0, updated:0, duplicate:0, feedback:0};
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
      const summary = [];
      if (count.added || count.updated || count.duplicate) {
        summary.push('Homework · ' + count.added + ' added · ' + count.updated + ' updated · ' +
          count.duplicate + ' duplicate' + (count.duplicate === 1 ? '' : 's'));
      }
      if (count.feedback) summary.push(count.feedback + (count.feedback === 1 ? ' feedback file' : ' feedback files'));
      if (errors.length) summary.push(errors.length + ' rejected');
      add(status, 'p', summary.join(' · '));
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
  el('clear').onclick = () => {status.replaceChildren();reset();};
"""

REVIEW_END = r"""
  return {draw, reset, exporting:() => downloads.size > 0};
})();
"""

VIEW = REVIEW_VIEW + OFFLINE_FILES + REVIEW_END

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
.hint,#question-note{font-size:.89rem}
.question{border-top:1px solid #d9e5dc;font-variant-numeric:tabular-nums}
.question summary{display:grid;grid-template-columns:minmax(0,1fr) 12rem 6rem .9rem;align-items:center;gap:10px;padding:12px 4px;list-style:none;cursor:pointer}
.question summary::-webkit-details-marker{display:none}
.question summary::after{content:"";width:8px;height:8px;border:solid #4f665c;border-width:0 2px 2px 0;transform:translateY(-2px) rotate(45deg)}
.question[open] summary::after{transform:translateY(2px) rotate(225deg)}
.question summary:hover,.question[open] summary{color:#096854;background:#f8faf6}
.topic{display:flex;align-items:baseline;gap:10px}
.topic b{color:#096854;font-size:.85rem}
.movement{color:#4f665c;font-size:.91rem}
.movement strong{color:#183b32}
.badge{border-radius:20px;font-size:.81rem;font-weight:680;padding:4px 9px;justify-self:end;background:#e4f5ed;color:#08654a;white-space:nowrap}
.badge.needs{background:#fff1df;color:#8a380f}
.breakdown{padding:14px clamp(10px,3vw,32px) 18px;background:#f8faf6}
.breakdown h3{margin-bottom:4px}
.counts{display:flex;flex-wrap:wrap;gap:8px 22px;margin-top:15px;color:#4f665c;font-size:.89rem}
.counts strong{color:#183b32;margin-right:6px}
.counts+h3{margin-top:16px}
.follow-up{list-style:none;padding:0;margin:0;font-size:.9rem}
.follow-up li{display:grid;grid-template-columns:9rem 10rem minmax(0,1fr);gap:8px;padding:8px 0;border-top:1px solid #d9e5dc;align-items:baseline}
.follow-up span{color:#4f665c}
.follow-up code{white-space:pre-wrap;overflow-wrap:anywhere}
.activity{border-top:1px solid #d9e5dc}
.activity summary{padding:12px 4px;cursor:pointer;color:#096854}
.activity summary b{margin-left:14px;font-variant-numeric:tabular-nums;color:#183b32}
.activity summary small{float:right}
.activity article{border-top:1px solid #d9e5dc;margin-top:12px;padding-top:12px}
.activity article p{white-space:pre-wrap;overflow-wrap:anywhere;tab-size:4;color:#183b32;margin:4px 0 0}
.distribution{display:flex;flex-wrap:wrap;gap:12px 22px}
.distribution b{display:block}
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
@media(max-width:740px){
 .question summary{grid-template-columns:minmax(0,1fr) auto .75rem;gap:2px 8px;padding:12px 0}
 .question .movement{grid-column:1;grid-row:2;font-size:.83rem}
 .question .badge{grid-column:2;grid-row:1/3}
 .question summary::after{grid-column:3;grid-row:1/3}
 .question .topic{gap:6px;font-size:.93rem;overflow-wrap:anywhere}
 .follow-up li{grid-template-columns:1fr auto;gap:4px}
 .follow-up span{font-size:.81rem}
 .follow-up code{grid-column:1/-1}
 .activity summary small{display:block;float:none;margin-left:18px}
 .bar{margin-bottom:10px;gap:4px 10px}
}
@media(max-width:660px){
 .field{display:block}.answer{margin:10px 0}.detail-head label,.detail-head select{display:block;width:100%}
 #drop{padding:18px}.panel{padding:14px}
}
"""

CLASS_PANELS = """
<section class="panel" id="feedback" hidden>
  <h2>Activity feedback</h2>
  <p class="hint">Each rating represents one session. Open an activity to read comments. Feedback stays separate from scores and CSV files.</p>
  <p class="wrong" id="rating-conflicts"></p>
  <div id="activities"></div>
</section>
<section class="panel" id="class-review" hidden>
  <div class="bar"><h2>Class review · Week 1</h2><button id="save-questions" disabled>Export questions to CSV</button></div>
  <p id="question-note"></p>
  <p class="hint">Correct answers · first → latest. A single submission counts as both.</p>
  <div id="questions"></div>
</section>
"""

PAGE = """<!doctype html>
<html lang="en-GB">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src '__JS_HASH__'; style-src '__CSS_HASH__'; img-src data:; connect-src 'none'; form-action 'none'; base-uri 'none'; object-src 'none'; frame-src 'none'">
<meta name="viewport" content="width=device-width, initial-scale=1">
<link rel="icon" href="data:,">
<title>Homework &amp; feedback · Offline review</title>
<style>__CSS__</style>
</head>
<body>
<main>
<header>CS Learning · Teacher <span>Offline review</span></header>
<h1>Homework &amp; feedback</h1>
<p>Import Week 1 homework, anonymous activity feedback or both. Files stay in this tab.</p>
<label id="drop">
  <input id="files" type="file" multiple accept=".json,application/json" aria-label="Choose homework or feedback JSON files">
  <span class="choose">Choose JSON files</span>
  <small>or drop them here · 256 KiB per file · 100 files and 10 MiB per batch</small>
</label>
<div id="status" role="status" aria-live="polite"></div>
<section class="panel" id="conflict" hidden>
  <h2>Conflicting histories excluded</h2>
  <p>Check the files with the learner. Clear this list and import a consistent history for each code.</p>
  <ul id="excluded"></ul>
</section>
""" + CLASS_PANELS + """
<section class="panel" id="results" hidden>
  <div class="bar"><h2 id="total">Results</h2><button id="save" disabled>Export scores to CSV</button></div>
  <p class="hint">Chapter 1 · Due Wednesday 30 December 2026, end of day (UTC+8). One practice point per answer. Codes and submission times are unverified. Practice scores are unofficial.</p>
  <p>Select a learner code to see individual answers and earlier versions.</p>
  <div class="scroll"><table>
    <thead><tr><th>Code</th><th>Latest</th><th>First score</th><th>Latest score</th><th>Submitted (UTC+8)</th><th>Timing</th></tr></thead>
    <tbody id="rows"></tbody>
  </table></div>
</section>
<section class="panel" id="details" hidden></section>
<footer>
  <span>Reloading clears this tab. The question CSV contains class counts. The score CSV includes codes, times and scores. Neither includes answers.</span>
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
