'use strict';

// Patrol 2026-12-30 19:25 regressions (JS): catalog publish/reload race,
// flashcard arrow-key rating scope, breakpoint focus theft, evidence
// badge aria role, question-load failure title, mastery/notes race and
// progress-card dialog surviving background redraws.

const test = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = file => readFileSync(path.join(__dirname, file), 'utf8');
const school = name => source('../web/school-ui/' + name);

test('catalog publish locks reload and topics input until it settles', () => {
  const catalog = source('../web/school-catalog.js');
  assert.match(catalog, /el\('bank-reload-map'\)\.disabled = true;/);
  assert.match(catalog, /el\('bank-topics'\)\.disabled = true;/);
  assert.match(catalog, /el\('bank-reload-map'\)\.disabled = false;/);
  assert.match(catalog, /el\('bank-topics'\)\.disabled = false;/);
  assert.match(catalog,
    /if \(el\('bank-publish'\)\.disabled && revision !== null\) return;/);
});

test('flashcard arrow rating only from card face or rating buttons', () => {
  const community = school('community.js');
  assert.match(community,
    /e\.target\.closest\('\.co-flip,\.co-again,\.co-know'\)/);
  assert.doesNotMatch(community,
    /if\(!front&&\['ArrowLeft','ArrowRight'\]\.includes\(e\.key\)\)\{/);
});

test('crossing the drawer breakpoint does not move focus', () => {
  const navigation = school('navigation.js');
  assert.match(navigation, /function drawer\(open, moveFocus = true\)/);
  assert.match(navigation,
    /narrow\.addEventListener\('change',\(\)=>drawer\(!narrow\.matches,false\)\)/);
  // User-initiated open/close still transfers focus.
  assert.match(navigation, /el\('expand'\)\.onclick=\(\)=>drawer\(true\);/);
  assert.match(navigation, /if \(!moveFocus\) return;/);
});

test('evidence badge and legend carry roles for their aria-labels', () => {
  const window = {};
  class El {
    constructor() {
      this.children = []; this.dataset = {}; this.attrs = {};
      this.ownerDocument = document;
    }
    append(...kids) { this.children.push(...kids); }
    setAttribute(name, value) { this.attrs[name] = value; }
  }
  const document = {createElement: () => new El()};
  vm.runInNewContext(school('evidence-signal.js'), {window, document});
  const host = new El();
  const badge = window.EvidenceSignal.badge(host, 'delayed');
  assert.equal(badge.attrs.role, 'img');
  assert.match(badge.attrs['aria-label'], /later day/);
  const legendHost = new El();
  window.EvidenceSignal.legend(legendHost);
  assert.equal(legendHost.children[0].attrs.role, 'group');
  assert.ok(legendHost.children[0].attrs['aria-label']);
});

test('question load failure replaces the Loading title', () => {
  const schoolJs = source('../web/school.js');
  assert.match(schoolJs,
    /el\('title'\)\.textContent='Could not load this question';/);
  assert.match(schoolJs, /if \(!id\) \{ el\('title'\)\.textContent=''; return; \}/);
});

test('mastery background fetch cannot overwrite open notes', () => {
  const plan = school('study-plan.js');
  assert.match(plan, /const epoch=\+\+masteryEpoch;masteryNotes=true;/);
  assert.match(plan, /function loadMastery\(claim=false\)/);
  assert.match(plan, /if\(masteryHost&&epoch===masteryEpoch&&!masteryNotes\)\{/);
  assert.match(plan, /loadMastery\(true\);/);
  // Thumbnail refresh stays a non-claiming call.
  assert.match(plan, /loadMastery\(\)\?\.then\(model=>\{/);
});

test('background redraw defers while progress-card dialog is open', () => {
  const plan = school('study-plan.js');
  assert.match(plan, /if\(side\?\.querySelector\('dialog\[open\]'\)\)return;/);
  assert.match(plan, /dlg\.onclose=\(\)=>\{dlg\.remove\(\);draw\(\);/);
});
