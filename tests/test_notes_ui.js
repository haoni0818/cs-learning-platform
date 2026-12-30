'use strict';
// Notes debt batch regressions: retrieval self-check controls,
// Past papers filter preselect from a notes section, and StudyMap
// no longer sharing (and clearing) the mastery-map host.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

class El {
  constructor(tag) {
    this.tagName = tag; this.children = []; this.dataset = {};
    this.style = {}; this.attrs = {}; this.value = ''; this.hidden = false;
    this.disabled = false; this._text = ''; this.parent = null;
    this._classes = new Set();
    this.classList = {
      add: c => this._classes.add(c),
      toggle: (c, on) => on ? this._classes.add(c) : this._classes.delete(c),
      contains: c => this._classes.has(c),
    };
  }
  set className(v) { this._classes = new Set(String(v).split(/\s+/).filter(Boolean)); }
  get className() { return [...this._classes].join(' '); }
  set textContent(v) { this._text = String(v); this.children = []; }
  get textContent() { return this._text + this.children.map(c => c.textContent).join(''); }
  append(...nodes) { nodes.forEach(n => this.appendChild(n)); }
  appendChild(n) {
    if (n.parent) n.parent.children = n.parent.children.filter(c => c !== n);
    n.parent = this; this.children.push(n); return n;
  }
  replaceChildren(...nodes) {
    this.children.forEach(c => { c.parent = null; });
    this.children = []; this._text = ''; this.append(...nodes);
  }
  remove() { if (this.parent) this.parent.children = this.parent.children.filter(c => c !== this); this.parent = null; }
  setAttribute(k, v) { this.attrs[k] = String(v); }
  removeAttribute(k) { delete this.attrs[k]; }
  addEventListener() {}
  querySelectorAll() { return []; }
  querySelector() { return null; }
  focus() { this.focused = true; }
  scrollIntoView() {}
}
const walk = (root, out = []) => { out.push(root); root.children.forEach(c => walk(c, out)); return out; };
const byClass = (root, cls) => walk(root).filter(n => n._classes?.has(cls));
const add = (p, tag, cls = '', value) => {
  const n = new El(tag); n.className = cls;
  if (value != null) n.textContent = value;
  p.append(n); return n;
};
const button = (p, label, cls, fn) => { const b = add(p, 'button', cls, label); b.onclick = fn; return b; };

test('retrieval checks get attempt-first reveal controls like cards', async () => {
  const window = {};
  vm.runInNewContext(fs.readFileSync('web/school-ui/notes.js', 'utf8'), { window });
  const calls = [];
  const api = async (path, method, body) => { calls.push([path, method, body]); return { answer: 'Model answer text' }; };
  const host = new El('div');
  window.TopicNotes.render(host, {
    chapter: 15,
    sections: [{
      number: 2, title: 'Boolean algebra', syllabus: '15.2', focus: '',
      must_know: ['Know it'], exam_lock: '', body: [], examples: [],
      cards: [{ id: 'ch15-s2-1', title: 't', teach: 'x', refs: '', question: 'Card question?', example: '' }],
      checks: [{ question: 'Q1. Retrieval question?' }],
    }],
  }, { add, button, api, syllabus: '15.2', onPractice() {}, onBack() {} });

  const inputs = byClass(host, 'tn-attempt');
  const reveals = byClass(host, 'tn-reveal');
  assert.equal(inputs.length, 2); // card + retrieval check
  assert.equal(reveals.length, 2);

  // Empty attempt: no reveal call, nudge instead (server rule mirror).
  await reveals[1].onclick();
  assert.equal(calls.length, 0);
  assert.match(inputs[1].placeholder, /Write something first/);
  inputs[0].value = '   ';
  await reveals[0].onclick();
  assert.equal(calls.length, 0);

  // Both a Boolean expression and a truth-table entry can be one character.
  inputs[0].value = ' A ';
  await reveals[0].onclick();
  inputs[1].value = '0';
  await reveals[1].onclick();
  assert.equal(JSON.stringify(calls), JSON.stringify([
    ['/v1/notes/15/reveal', 'POST', { card_id: 'ch15-s2-1', attempt: 'A' }],
    ['/v1/notes/15/reveal', 'POST', { card_id: 'check-2-1', attempt: '0' }]]));
  assert.match(host.textContent, /Model answer text/);
});

test('AS practice follows the selected section without guessing a previous topic',()=>{
  const window={},host=new El('div'),chosen=[];
  vm.runInNewContext(fs.readFileSync('web/school-ui/notes.js','utf8'),{window});
  const sections=['Images','Sound','Multimedia'].map((title,i)=>({
    title,number:i+1,syllabus:'1.2',must_know:[],body:[],cards:[],examples:[],checks:[]
  }));
  const topics=[{id:'img',label:'Images',state:'Learning'},{id:'wav',label:'Sound',state:'Mastered'}];
  const page=window.TopicNotes.render(host,{chapter:1,sections},{
    add,button,topics,initialTopic:'wav',onPractice:(section,id)=>chosen.push([section.title,id])
  });
  assert.match(byClass(host,'tn-focus')[0].textContent,/Mastered/);
  byClass(host,'tn-practice')[0].onclick();
  page.show(sections[0]);
  byClass(host,'tn-practice').at(-1).onclick();
  page.show(sections[2]);
  const go=byClass(host,'tn-practice')[0],select=byClass(host,'form-select')[0];
  assert.ok(go.disabled);
  select.value='wav';select.onchange();go.onclick();
  assert.deepEqual(chosen,[['Sound','wav'],['Images','img'],['Multimedia','wav']]);
});

test('paper filter show(chapter, section) preselects and clears stale filters', () => {
  const ids = ['pf-freq-grid', 'pf-f-chapter', 'pf-f-section', 'pf-f-year',
    'pf-f-season', 'pf-f-kw', 'pf-reset', 'pf-list', 'pf-count', 'study',
    'staff', 'revision', 'journal', 'paper-filter-page', 'paper-filter-link', 'topbar'];
  const els = Object.fromEntries(ids.map(id => [id, new El('div')]));
  els['paper-filter-page'].hidden = true;
  const group = (gid, section) => ({
    gid, chapter: 15, section, fine_codes: [], secondary: '',
    sources: [{ label: '9618/31/M/J/2021 Q1', year: '2021', season: 'M/J' }],
  });
  const window = {
    PAPER_FILTER: {
      total_seasons: 8,
      chapters: { '15': { name: 'Hardware', sections: [
        { code: '15.1', name: 'Processors', groups: 1, seasons: 1 },
        { code: '15.2', name: 'Boolean algebra', groups: 1, seasons: 1 }] } },
      section_names: { '15.1': 'Processors', '15.2': 'Boolean algebra' },
      groups: [group('g1', '15.1'), group('g2', '15.2')],
    },
  };
  const document = {
    readyState: 'complete',
    getElementById: id => els[id] || null,
    createElement: tag => new El(tag),
    querySelectorAll: () => [],
    addEventListener() {},
  };
  vm.runInNewContext(fs.readFileSync('web/school-ui/paper-filter.js', 'utf8'), {
    window, document, location: { hash: '' },
    history: { state: {}, replaceState() {} },
    MutationObserver: class { observe() {} },
  });

  window.PaperFilter.show(15, '15.2');
  assert.equal(els['pf-f-chapter'].value, '15');
  assert.equal(els['pf-f-section'].value, '15.2');
  assert.equal(els['pf-count'].textContent, '1 of 2 question groups');
  assert.equal(els['paper-filter-page'].hidden, false);

  // Unknown section (e.g. notes appendix): chapter only, stale
  // keyword cleared so the preset is not hidden.
  els['pf-f-kw'].value = 'zzz-no-match';
  window.PaperFilter.show(15, '');
  assert.equal(els['pf-f-chapter'].value, '15');
  assert.equal(els['pf-f-section'].value, '');
  assert.equal(els['pf-f-kw'].value, '');
  assert.equal(els['pf-count'].textContent, '2 of 2 question groups');
});

test('study map renders in its own host, not the mastery host', () => {
  // StudyMap.render() clears its root; mounting it on panes.map wiped
  // the mastery thumbnail/notes. Guard the separation at source level
  // (full StudyPlan mount needs the whole school shell).
  const src = fs.readFileSync('web/school-ui/study-plan.js', 'utf8');
  assert.doesNotMatch(src, /StudyMap\.mount\(panes\.map\)/);
  assert.match(src, /masteryHost=div\(panes\.map,'sp-mastery'\);\s*\n\s*window\.StudyMap\.mount\(div\(panes\.map,'sm-host'\)\);/);
  // Notes practice: A2 preselects the section being read.
  assert.match(src, /PaperFilter\.show\(node\.chapter,section\?\.syllabus\)/);
});
