'use strict';

const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');

// School graded feedback: locate the loss, take a next step, then reveal
// the score. Extract the real renderers from web/school.js and run them
// against a minimal fake DOM.
function node(tag){
  const n={tag,children:[],dataset:{},hidden:false,attributes:{},listeners:{},_text:'',_classes:new Set(),
    setAttribute(k,v){this.attributes[k]=v;},
    addEventListener(k,fn){this.listeners[k]=fn;},
    append(...items){for(const item of items){
      const child=typeof item==='string'?{tag:'#text',children:[],_text:item,get textContent(){return this._text;}}:item;
      child.parent=this;this.children.push(child);}},
    replaceChildren(){this.children=[];this._text='';},
    focus(){this.focused=true;},
    click(){this.listeners.click?.();}};
  Object.defineProperty(n,'textContent',{
    get(){return this._text+this.children.map(c=>c.textContent).join('');},
    set(v){this._text=v==null?'':String(v);this.children=[];}});
  Object.defineProperty(n,'className',{
    get(){return [...this._classes].join(' ');},
    set(v){this._classes=new Set(String(v).split(' ').filter(Boolean));}});
  n.classList={add:c=>n._classes.add(c),contains:c=>n._classes.has(c),
    toggle:(c,on)=>{if(on)n._classes.add(c);else n._classes.delete(c);}};
  return n;
}
function load(){
  const source=fs.readFileSync('web/school.js','utf8');
  const start=source.indexOf('// Feedback in three stages');
  const end=source.indexOf('function renderRows');
  assert.ok(start>=0&&end>start,'feedback renderers present in school.js');
  const document={createElement:node};
  const text=(parent,tag,content)=>{const n=document.createElement(tag);n.textContent=content;parent.append(n);return n;};
  const context={document,text,window:{SubmissionEdit:{show(){}}}};
  vm.runInNewContext(source.slice(start,end)+'\nthis.showAIResult=showAIResult;this.updateAttempt=updateAttempt;',context);
  return context;
}
const all=n=>[n,...n.children.flatMap(all)];
const headings=host=>all(host).filter(n=>n.tag==='h4').map(n=>n.textContent);
const scoreBox=host=>all(host).find(n=>n.className.split(' ').includes('fb-score-box'));
const showButton=host=>all(host).find(n=>n.tag==='button'&&n.textContent==='Show score');

test('AI feedback locates the loss and gives a next step before the score',()=>{
  const {showAIResult}=load();
  const host=node('div');
  showAIResult(host,{ai_score:2,max_marks:4,study_tip:'Check the units.',
    ai_feedback:'Part (b) is missing the unit.',
    ai_points:[{part:'(a)',awarded:2,feedback:'Evidence: "A, B"'},{part:'(b)',awarded:0,feedback:'No verified marking point for this part.'}]});
  assert.deepEqual(headings(host),['1 · Where marks were lost','2 · Next step','3 · Score']);
  assert.match(host.textContent,/Part \(b\) is missing the unit\./);
  assert.match(host.textContent,/No credit yet/);
  assert.match(host.textContent,/Check the units\./);
  assert.equal(scoreBox(host).hidden,true);
  assert.equal(showButton(host).attributes['aria-expanded'],'false');
  // The numeric score and per-part awards live only in the hidden stage 3.
  const before=host.children.filter(n=>n!==scoreBox(host).parent);
  assert.doesNotMatch(before.map(n=>n.textContent).join(''),/2 \/ 4|2 marks/);
  showButton(host).click();
  assert.equal(scoreBox(host).hidden,false);
  assert.equal(scoreBox(host).focused,true);
  assert.match(scoreBox(host).textContent,/AI mark · 2 \/ 4 marks/);
  assert.match(scoreBox(host).textContent,/\(a\)2 marks/);
});

test('full-credit AI feedback still stages feedback before the score',()=>{
  const {showAIResult}=load();
  const host=node('div');
  showAIResult(host,{ai_score:4,max_marks:4,study_tip:null,ai_feedback:'All parts are complete.',ai_points:[]});
  assert.deepEqual(headings(host),['1 · What earned credit','2 · Next step','3 · Score']);
  assert.match(host.textContent,/different data/);
  assert.equal(scoreBox(host).hidden,true);
  showButton(host).click();
  assert.match(scoreBox(host).textContent,/AI mark · 4 \/ 4 marks/);
});

test('teacher feedback delays the published mark behind Show score',()=>{
  const {updateAttempt}=load();
  const outcome=node('div');
  const view={outcome,row:{},forward:{hidden:false}};
  const row={id:1,question_id:'q1',phase:'published',revision:1,score:3,max_marks:5,
    feedback:'The explanation stops before the effect.',study_tip:null,status_message:'Marked by teacher',
    self_feedback:null,ai_score:null,ai_feedback:null,ai_points:[],practice_only:false,
    teacher_points:[{part:'(a)',awarded:2,max_marks:2},{part:'(b)',awarded:1,max_marks:3}]};
  updateAttempt(view,row);
  assert.deepEqual(headings(outcome),['1 · Where marks were lost','2 · Next step','3 · Score']);
  assert.match(outcome.textContent,/stops before the effect/);
  assert.equal(scoreBox(outcome).hidden,true);
  assert.doesNotMatch(outcome.children.filter(n=>n!==scoreBox(outcome).parent)
    .map(n=>n.textContent).join(''),/3 \/ 5|\(b\) {2}1\/3/);
  showButton(outcome).click();
  assert.equal(scoreBox(outcome).hidden,false);
  assert.match(scoreBox(outcome).textContent,/Teacher mark · 3 \/ 5 marks/);
  assert.match(scoreBox(outcome).textContent,/\(b\) {2}1\/3/);
  // A repeat sync with identical data does not rebuild or re-hide the score.
  updateAttempt(view,row);
  assert.equal(scoreBox(outcome).hidden,false);
});

test('zero is a valid published mark, missing marks never produce a blank fraction',()=>{
  const {updateAttempt}=load();
  const outcome=node('div'),view={outcome,row:{},forward:{}};
  const row={phase:'published',revision:1,score:0,max_marks:3,feedback:'Explain the unit.'};
  updateAttempt(view,row);
  assert.equal(scoreBox(outcome).hidden,true);
  showButton(outcome).click();
  assert.match(scoreBox(outcome).textContent,/0 \/ 3/);
  for(const score of [null,undefined,-1,4]){
    updateAttempt(view,{...row,revision:2,score});
    assert.equal(showButton(outcome),undefined);
    assert.match(outcome.textContent,/Explain the unit/);
    assert.match(outcome.textContent,/No mark available/);
  }
});

test('question tooltips and My answers give status without leaking a score',()=>{
  const source=fs.readFileSync('web/school-ui/navigation.js','utf8');
  const label=vm.runInNewContext(source.slice(source.indexOf('function resultLabel('),
    source.indexOf('function adjacent('))+'\nresultLabel');
  assert.equal(label({revision:1,score:3,max_marks:5}),'Teacher feedback ready');
  assert.equal(label({phase:'assessed',ai_score:0,max_marks:5}),'AI feedback ready');
  assert.equal(label({phase:'review',status_message:'Pending'}),'Pending');
});

test('the homework receipt observes the published comment or score, never the earlier AI panel',()=>{
  const source=fs.readFileSync('web/school-ui/homework-editor.js','utf8');
  for(const feedback of ['Check the unit.','']){
    const context=load(),outcome=node('div'),view={outcome,row:{},forward:{}};
    context.updateAttempt(view,{id:1,revision:2,phase:'published',score:1,max_marks:3,
      feedback,ai_feedback:'Earlier suggestion',ai_score:2});
    // Walk the actual stage hierarchy from the renderer above.
    outcome.querySelector=selector=>{
      let candidates=[outcome],direct=false;
      for(const token of selector.split(' ').slice(1)){
        if(token==='>'){direct=true;continue;}
        candidates=candidates.flatMap(n=>direct?n.children:all(n).slice(1)).filter(n=>
          token.startsWith('.')?n.classList?.contains(token.slice(1)):n.tag===token);
        direct=false;
      }
      return candidates[0];
    };
    let observed;
    Object.assign(context,{current:'q',leaving:false,clearTimeout,studentCards:new Map([[1,view]]),
      IntersectionObserver:class{observe(n){observed=n;}}});
    context.document.hidden=true;
    context.window.addEventListener=context.document.addEventListener=()=>{};
    vm.runInContext(source.slice(source.indexOf('window.HomeworkFeedback='),
      source.indexOf('window.SubmissionEdit=')),context);
    context.window.HomeworkFeedback.snapshot([{attempt_id:1,question_id:'q',revision:2}]);
    assert.equal(observed?.tag,feedback?'pre':'strong');
    assert.equal(observed.textContent,feedback||'Teacher mark · 1 / 3 marks');
  }
});
