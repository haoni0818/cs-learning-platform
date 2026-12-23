'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm'), fs = require('node:fs'), path = require('node:path');
const source = ['g12-focus', 'g12-insights', 'g12-teacher']
  .map(name => fs.readFileSync(path.join(__dirname, '../deploy/vercel/' + name + '.js'), 'utf8')).join('\n');

function fixture() {
  const all = node => node.children.flatMap(child => [child, ...all(child)]);
  const element = tag => ({
    tag, children:[], append(child){ this.children.push(child); },
    set value(v){ this.textValue = String(v); }, get value(){ return this.textValue || ''; },
    replaceChildren(...children){ this.children = children; },
    setAttribute(name, value){ this[name] = value; },
    contains(child){ return all(this).includes(child); },
    querySelectorAll(tags){ return all(this).filter(child => tags.split(',').includes(child.tag)); },
    querySelector(name){
      if (name.startsWith('[aria-pressed=true]')) {
        const active = all(this).find(n => n['aria-pressed'] === 'true');
        return name.includes(' ') ? active.querySelector(name.split(' ')[1]) : active;
      }
      return all(this).find(n => n.tag === name ||
        (name.startsWith('.') && n.className?.split(' ').includes(name.slice(1))));
    },
    addEventListener(){}, focus(){},
  });
  const panel = element('section');
  const document = {createElement:element, getElementById:id => id === 'g12-teacher' ? panel : element('button')};
  const week = {total:10, items:[{id:'book', title:'Book', marks:5}, {id:'log', title:'Log', marks:5}]};
  const previous = {version:1, received:'2026-12-21T10:00:00Z', answers:{book:'  pass', log:'none'},
    feedback:{stamp:'first', marks:{book:0, log:3}, comment:'First return', notes:{book:'Use private fields.'}}};
  const latest = {version:2, received:'2026-12-22T10:00:00Z', answers:{book:'    pass', log:'none'},
    feedback:{stamp:'old', marks:{book:1, log:3}, comment:'Overall'}};
  const calls = [];
  const cloud = {
    async g12Roster(){ return structuredClone([{code:'CS-AAAAAAAA', versions:[previous, latest]}]); },
    async g12Mark(code, version, marks, comment, stamp, notes) {
      calls.push(structuredClone({code, version, marks, comment, stamp, notes}));
      return {marks, comment, stamp:'new', notes};
    },
  };
  const window = {G12Week:week, ClassCloud:cloud, addEventListener(){}, confirm:()=>true};
  vm.runInNewContext(source, {document, window});
  const get = name => panel.querySelector(name);
  const open = async () => { await window.G12Teacher.refresh(); get('.g12-roster').querySelector('button').onclick(); };
  const send = () => all(panel).find(n => ['Update feedback', 'Return feedback'].includes(n.textContent));
  const write = text => {
    const note = get('.g12-question-note');
    note.value = text;
    note.oninput();
  };
  const marks = () => all(panel).filter(n => n['aria-label']?.startsWith('Mark for Q'));
  const reuse = () => get('.g12-reuse')?.querySelector('button');
  const keep = () => get('.g12-save-draft');
  const mark = (i, v) => { marks()[i].value = v; marks()[i].onchange(); };
  return {get, open, send, write, previous, latest, calls, marks, reuse, api:window.G12Teacher,
    keep, mark, cloud, panel, all};
}

test('class review skips pending revisions and drafts, comparing the latest two returns only', async () => {
  const {get, api, cloud, previous, latest} = fixture();
  const pending = {...latest, feedback:null, markingDraft:latest.feedback};
  const revision = {...latest, version:3, feedback:{...latest.feedback, marks:{book:2, log:2}}};
  const first = {...previous, feedback:{...previous.feedback, marks:{book:5, log:4}}};
  cloud.g12Roster = async () => [
    {code:'CS-AAAAAAAA', versions:[previous, pending, revision]},
    {code:'CS-BBBBBBBB', versions:[first]},
    {code:'CS-CCCCCCCC', versions:[previous, pending]},
    {code:'CS-DDDDDDDD', versions:[]},
  ];
  await api.refresh();
  const review = get('.g12-insights');
  assert.equal(review.open, false);
  assert.equal(review.querySelector('strong').textContent, 'Class review · 2 of 3 returned');
  assert.match(review.querySelector('p').textContent, /1 awaiting marks/);
  assert.deepEqual(review.querySelector('tbody').children.map(row => row.children.map(n => n.textContent)), [
    ['Q2', '2 of 2', '3.0 / 5', '0 of 1'],
    ['Q1', '1 of 2', '3.5 / 5', '1 of 1'],
  ]);
  assert.match(review.querySelectorAll('p').at(-1).textContent, /1 of 1 scored higher overall/);
  const link = review.querySelector('a');
  assert.equal(link.href, './?v=98#skill/86');
  assert.equal(link.target, '_blank');
  assert.equal(link.rel, 'noopener noreferrer');
  assert.doesNotMatch(JSON.stringify(review), /CS-|Overall|First return|private fields|pass|2026-/);
  api.reset();
  assert.equal(review.hidden, true);
  assert.equal(review.children.length, 0);
});

test('class review pauses roster refresh while visible and drops obsolete examples', async () => {
  const {get, api, latest, cloud} = fixture();
  let reads = 0;
  const read = cloud.g12Roster;
  cloud.g12Roster = () => { reads++; return read(); };
  await api.refresh();
  get('details').open = true;
  const review = get('.g12-insights');
  review.open = true;
  assert.equal(review.querySelector('a').href, './?v=98#skill/84');
  assert(api.reviewing());
  await api.refresh(true);
  assert.equal(reads, 1);
  review.open = false;
  latest.feedback.marks = {book:5, log:5};
  await api.refresh(true);
  assert.equal(reads, 2);
  assert.equal(review.querySelector('a'), undefined);
  assert.equal(review.querySelector('span').textContent, 'Full marks throughout');
  latest.feedback = null;
  await api.refresh(true);
  assert.equal(review.querySelector('table'), undefined);
  assert.equal(review.querySelector('strong').textContent, 'Class review · 0 of 1 returned');
  cloud.g12Roster = async () => [{code:'CS-AAAAAAAA', versions:[]}];
  await api.refresh(true);
  assert.equal(review.hidden, true);
});

test('only a confirmed return updates the class review, without another roster request', async () => {
  const {get, open, latest, mark, send, keep, cloud, calls} = fixture();
  let reads = 0;
  const read = cloud.g12Roster;
  cloud.g12Roster = () => { reads++; return read(); };
  latest.feedback = null;
  cloud.g12SaveMarkingDraft = async (code, version, marks, comment) => ({stamp:'draft', marks, comment});
  await open();
  const review = get('.g12-insights');
  mark(0, 0);
  mark(1, 5);
  await keep().onclick();
  assert.equal(review.querySelector('table'), undefined);
  await send().onclick();
  assert.equal(calls.length, 1);
  assert.equal(review.querySelector('strong').textContent, 'Class review · 1 of 1 returned');
  assert.equal(review.querySelector('a').href, './?v=98#skill/84');
  mark(0, 5);
  assert.equal(review.querySelector('a').href, './?v=98#skill/84');
  await send().onclick();
  assert.equal(review.querySelector('a'), undefined);
  assert.equal(reads, 1);
});

test('watch an open roster, pausing on a selected receipt or an unsaved edit', async () => {
  const {get,api,cloud,write,latest,all,panel}=fixture();
  const read=cloud.g12Roster;
  let reads=0;
  cloud.g12Roster=async()=>{reads++;return read();};
  await api.refresh();
  get('details').open=true;
  latest.feedback=null;
  await api.refresh(true);
  assert.match(get('.badge').textContent,/1 to mark/);
  assert.equal(reads,2);
  get('.g12-roster').querySelector('button').onclick();
  assert(api.reviewing());
  await api.refresh(true);
  assert.equal(reads,2);
  write('Private draft');
  all(panel).find(n=>n.textContent==='Back to roster').onclick();
  assert(!api.reviewing());
  assert(api.editing());
  await api.refresh(true);
  assert.equal(reads,2);
  get('.g12-roster').querySelector('button').onclick();
  assert.equal(get('.g12-question-note').value,'Private draft');
});

test('a note-only edit on a legacy return preserves scores and clears as a sparse map', async () => {
  const {get, open, send, write, calls} = fixture();
  await open();
  assert.equal(get('.g12-field').hidden, true);
  assert.equal(get('.g12-question-note').maxLength, 300);
  assert.equal(get('.g12-save-draft').hidden, true);
  assert.equal(send().disabled, true);
  assert.equal(get('.g12-reuse'), undefined);
  write('Use self.');
  assert.equal(send().disabled, false);
  await send().onclick();
  assert.deepEqual(calls[0], {code:'CS-AAAAAAAA', version:2, marks:{book:1, log:3},
    comment:'Overall', stamp:'old', notes:{book:'Use self.'}});
  assert.equal(get('.g12-question-note').value, 'Use self.');
  write('  ');
  await send().onclick();
  assert.deepEqual(calls[1].notes, {});
  assert.equal(calls[1].stamp, 'new');
});

test('previous evidence stays separate, and a newer return locks the local note without losing it', async () => {
  const {get, open, send, write, latest, api} = fixture();
  await open();
  const compare = get('.g12-tools').querySelector('button');
  assert.match(compare.textContent, /^Changed/);
  compare.onclick();
  assert.equal(get('.g12-past').hidden, false);
  assert.equal(get('.g12-past').querySelector('pre').textContent, '  pass');
  assert.match(get('.g12-past').querySelector('strong').textContent, /0 \/ 5/);
  assert.match(get('.g12-past').querySelector('p').textContent, /private fields/);
  write('My edit');
  latest.feedback.stamp = 'remote';
  latest.feedback.notes = {book:'Other edit'};
  await api.refresh();
  assert.equal(get('.g12-question-note').value, 'My edit');
  assert.equal(get('.g12-question-note').readOnly, true);
  assert.equal(send().hidden, true);
  api.reset();
  assert.equal(get('.g12-question-note'), undefined);
});

test('explicit reuse skips changed indentation and carries a zero with its question note only', async () => {
  const {get, open, latest, previous, calls, send, marks, reuse, write} = fixture();
  latest.feedback = null;
  previous.feedback.marks.log = 0;
  previous.feedback.notes.log = 'Keep the old page.';
  await open();
  assert.equal(reuse().textContent, 'Reuse 1 unchanged mark');
  assert.deepEqual(marks().map(m => m.value), ['', '']);
  write('Unsaved decision for Q1');
  reuse().onclick();
  assert.deepEqual(marks().map(m => m.value), ['', '0']);
  assert.equal(get('.g12-overall').value, '');
  assert.equal(get('.g12-question-note').value, 'Unsaved decision for Q1');
  assert.equal(get('.g12-reuse').hidden, true);
  assert.match(get('.g12-reused').textContent, /V1 · Q2 0\/5 \+ note/);
  assert.equal(send().disabled, true);
  assert.equal(calls.length, 0);
  marks()[0].value = '4';
  marks()[0].onchange();
  marks()[1].value = '2';
  marks()[1].onchange();
  assert.match(get('.g12-reused').textContent, /V1 · Q2 note/);
  await send().onclick();
  assert.deepEqual(calls, [{code:'CS-AAAAAAAA', version:2, marks:{book:4, log:2},
    comment:'', stamp:null, notes:{book:'Unsaved decision for Q1', log:'Keep the old page.'}}]);
});

test('reuse protects existing marks, pending comments, prior versions and stale controls', async () => {
  const {get, open, latest, previous, write, marks, reuse} = fixture();
  latest.feedback = null;
  latest.answers.book = previous.answers.book;
  await open();
  const action = reuse();
  assert.equal(action.textContent, 'Reuse 2 unchanged marks');
  write('Teacher has started Q1');
  assert.equal(action.textContent, 'Reuse 1 unchanged mark');
  marks()[1].value = '0';
  marks()[1].onchange();
  assert.equal(get('.g12-reuse').hidden, true);
  action.onclick();
  assert.deepEqual(marks().map(m => m.value), ['', '0']);
  assert.equal(get('.g12-question-note').value, 'Teacher has started Q1');
  write('');
  const history = get('.g12-receipt').querySelector('select');
  history.value = 1;
  history.onchange();
  assert.equal(reuse(), undefined);
  action.onclick();
  const next = get('.g12-receipt').querySelector('select');
  next.value = 2;
  next.onchange();
  assert.deepEqual(marks().map(m => m.value), ['', '0']);
  assert.equal(get('.g12-question-note').value, '');
});

test('partial saves survive sign-out and even a complete saved draft needs an explicit return', async () => {
  const {get, open, latest, api, cloud, keep, mark, marks, write, send} = fixture();
  latest.feedback = null;
  const saves = [], returns = [];
  cloud.g12SaveMarkingDraft = async (code, version, marks, comment, stamp, notes) => {
    saves.push(structuredClone({code, version, marks, comment, stamp, notes}));
    latest.markingDraft = {marks, comment, stamp:'draft-'+saves.length, notes};
    return latest.markingDraft;
  };
  cloud.g12Mark = async (...args) => {
    returns.push(structuredClone(args));
    return {marks:args[2], comment:args[3], stamp:'published', notes:args[5]};
  };
  await open();
  assert.equal(keep().disabled, true);
  write('Check the constructor.');
  assert.equal(keep().disabled, false);
  assert.equal(send().disabled, true);
  await keep().onclick();
  assert.deepEqual(saves[0], {code:'CS-AAAAAAAA', version:2, marks:{}, comment:'', stamp:null,
    notes:{book:'Check the constructor.'}});
  assert.equal(get('.g12-unsaved').hidden, true);
  assert.match(get('.g12-private').textContent, /0 of 2 marked/);
  api.reset();
  await open();
  assert.equal(get('.g12-question-note').value, 'Check the constructor.');
  mark(0,0);
  await keep().onclick();
  assert.equal(saves[1].stamp, 'draft-1');
  assert.deepEqual(saves[1].marks, {book:0});
  mark(0,'');
  write('');
  await keep().onclick();
  assert.deepEqual(saves[2].marks, {});
  assert.deepEqual(saves[2].notes, {});
  assert.equal(send().disabled, true);
  mark(0,0);
  mark(1,5);
  const overall = get('.g12-overall');
  overall.value = 'Try the constructor again.';
  overall.oninput();
  await keep().onclick();
  api.reset();
  await open();
  assert.equal(returns.length, 0);
  assert.equal(keep().disabled, true);
  assert.equal(send().disabled, false);
  assert.deepEqual(marks().map(m => m.value), ['0','5']);
  await send().onclick();
  assert.deepEqual(returns, [['CS-AAAAAAAA', 2, {book:0, log:5}, overall.value, null, {}, 'draft-4']]);
  assert.equal(keep().hidden, true);
  assert.equal(get('.g12-private'), undefined);
  assert.equal(send().disabled, true);
});

test('an older private draft is read-only and cannot supply marks to a resubmission', async () => {
  const {get, open, previous, latest, marks, keep, send, reuse} = fixture();
  previous.feedback = latest.feedback = null;
  previous.markingDraft = {stamp:'d1', marks:{log:1}, notes:{log:'Revisit log.'}, comment:'Private'};
  await open();
  assert.equal(reuse(), undefined);
  assert.deepEqual(marks().map(m => m.value), ['', '']);
  assert.equal(get('.g12-overall').value, '');
  const history = get('.g12-receipt').querySelector('select');
  history.value = 1;
  history.onchange();
  assert.match(get('.g12-private').textContent, /Private draft.*Read only/);
  assert.deepEqual(marks().map(m => m.value), ['', '1']);
  assert.ok(marks().every(m => m.disabled));
  assert.equal(get('.g12-overall').readOnly, true);
  assert.equal(get('.g12-question-note').value, 'Revisit log.');
  assert.equal(send().hidden, true);
  assert.equal(keep().hidden, true);
});

test('stale draft save locks writes until reload and lets the teacher compare before discarding', async () => {
  const {get, open, latest, keep, send, write, api, cloud, panel, all} = fixture();
  latest.feedback = null;
  await open();
  write('Local note');
  cloud.g12SaveMarkingDraft = async () => { throw Object.assign(Error(), {code:'conflict'}); };
  await keep().onclick();
  assert.match(get('.g12-note').textContent, /Refresh class/);
  assert.equal(keep().disabled, true);
  assert.equal(get('.g12-question-note').value, 'Local note');
  latest.markingDraft = {stamp:'other', marks:{book:0}, notes:{book:'Remote note'}, comment:''};
  await api.refresh();
  assert.equal(get('.g12-question-note').value, 'Local note');
  assert.equal(get('.g12-question-note').readOnly, true);
  assert.equal(get('.g12-compare').querySelector('p').textContent, 'Remote note');
  assert.equal(keep().hidden, true);
  assert.equal(send().hidden, true);
  all(panel).find(n => n.textContent === 'Discard edits and open latest').onclick();
  assert.equal(get('.g12-question-note').value, 'Remote note');
  assert.equal(keep().disabled, true);
});

test('a newer submission cannot inherit unsaved notes from an older draft', async () => {
  const {get, open, latest, previous, keep, send, api, cloud, write} = fixture();
  latest.feedback = null;
  latest.markingDraft = {stamp:'draft', marks:{}, notes:{book:'Saved'}, comment:''};
  await open();
  write('My edit');
  const next = {...latest, version:3, markingDraft:null};
  cloud.g12Roster = async () => [{code:'CS-AAAAAAAA', versions:[previous, latest, next]}];
  await api.refresh();
  assert.equal(get('.g12-question-note').value, 'My edit');
  assert.equal(keep().hidden, true);
  assert.equal(send().hidden, true);
  get('.g12-roster').querySelector('button').onclick();
  assert.equal(get('.g12-question-note').value, '');
  assert.equal(keep().disabled, true);
});

test('an in-flight save cannot repopulate a signed-out dashboard', async () => {
  const {get, open, latest, keep, write, api, cloud} = fixture();
  latest.feedback = null;
  await open();
  write('Private');
  let complete;
  cloud.g12SaveMarkingDraft = () => new Promise(resolve => { complete = resolve; });
  const action = keep().onclick();
  api.reset();
  complete({stamp:'saved', marks:{}, comment:'', notes:{book:'Private'}});
  await action;
  assert.equal(get('.g12-question-note'), undefined);
  assert.equal(get('.g12-private'), undefined);
});
