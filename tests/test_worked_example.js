'use strict';
// Worked-example layers: scaffold level follows mastery evidence
// (unseen -> full example, learning -> completion, mastered -> folded),
// examples never reuse the current question, and both surfaces wire
// the shared module in.
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');

class El{
  constructor(tag){
    this.tagName=tag;this.children=[];this.dataset={};this.style={};
    this.attrs={};this.value='';this.open=false;this.parent=null;
    this._text='';this._classes=new Set();
    this.classList={add:c=>this._classes.add(c),
      toggle:(c,on)=>on?this._classes.add(c):this._classes.delete(c),
      contains:c=>this._classes.has(c)};
  }
  set className(v){this._classes=new Set(String(v).split(/\s+/).filter(Boolean));}
  get className(){return [...this._classes].join(' ');}
  set textContent(v){this._text=String(v);this.children=[];}
  get textContent(){return this._text+this.children.map(c=>c.textContent).join('');}
  append(...nodes){nodes.forEach(n=>this.appendChild(n));}
  appendChild(n){
    if(n.parent)n.parent.children=n.parent.children.filter(c=>c!==n);
    n.parent=this;this.children.push(n);return n;
  }
  replaceChildren(...nodes){
    this.children.forEach(c=>{c.parent=null;});
    this.children=[];this._text='';this.append(...nodes);
  }
  remove(){if(this.parent)this.parent.children=
    this.parent.children.filter(c=>c!==this);this.parent=null;}
  setAttribute(k,v){this.attrs[k]=String(v);}
  focus(){this.focused=true;}
  scrollIntoView(){}
}
const walk=(root,out=[])=>{out.push(root);
  root.children.forEach(c=>walk(c,out));return out;};
const byClass=(root,cls)=>walk(root).filter(n=>n._classes?.has(cls));
const add=(p,tag,cls='',value)=>{
  const n=new El(tag);n.className=cls;
  if(value!=null)n.textContent=value;
  p.append(n);return n;
};
const button=(p,label,cls,fn)=>{const b=add(p,'button',cls,label);
  b.onclick=fn;return b;};
const load=(...files)=>{
  const window={};
  for(const file of files)
    vm.runInNewContext(fs.readFileSync(file,'utf8'),{window});
  return window;
};
const example={prompt:'Convert 1010 to denary.',answer:'10',
  explanation:'Place values are 8, 4, 2 and 1. Add the set bits: 8 + 2. The total is 10.'};

test('levelFor fades the scaffold as evidence grows',()=>{
  const {WorkedExample}=load('web/school-ui/worked-example.js');
  assert.equal(WorkedExample.levelFor('unseen'),'worked');
  assert.equal(WorkedExample.levelFor(undefined),'worked');
  assert.equal(WorkedExample.levelFor('completed'),'completion');
  assert.equal(WorkedExample.levelFor('corrected'),'completion');
  assert.equal(WorkedExample.levelFor('learning'),'completion');
  assert.equal(WorkedExample.levelFor('independent'),'independent');
  assert.equal(WorkedExample.levelFor('delayed'),'independent');
  assert.equal(WorkedExample.levelFor('mastered'),'independent');
});

test('pickExample never returns the current question or an unexplained item',()=>{
  const {WorkedExample}=load('web/school-ui/worked-example.js');
  const items=[{prompt:'A',explanation:'Why A.'},
    {prompt:'B',explanation:'  '},
    {prompt:'C',explanation:'Why C.'}];
  assert.equal(WorkedExample.pickExample(items,0).index,2);
  assert.equal(WorkedExample.pickExample(items,2).index,0);
  assert.equal(WorkedExample.pickExample([items[0]],0),null);
  assert.equal(WorkedExample.pickExample([],0),null);
  assert.equal(WorkedExample.pickExample(null,0),null);
  // Equivalent variants must not reveal the current answer: same
  // prompt, or a different prompt with the same answer.
  const twins=[{prompt:'Code for Y?',answer:'1011001',explanation:'Why.'},
    {prompt:'Code for Y?',answer:'1011001',explanation:'Why.'},
    {prompt:'Reversed operands?',answer:'1011001',explanation:'Why.'},
    {prompt:'Code for A?',answer:'1000001',explanation:'Why.'}];
  assert.equal(WorkedExample.pickExample(twins,0).index,3);
  assert.equal(WorkedExample.pickExample(twins.slice(0,3),0),null);
});

test('A different example must not give away the answer in its question or reasoning',()=>{
  const {pickExample}=load('web/school-ui/worked-example.js').WorkedExample;
  const task={prompt:'Which protocol keeps folders in sync?',answer:'IMAP'};
  const unsafe={prompt:'How do servers send mail?',answer:'SMTP',
    explanation:'Students can later use imap to read messages.'};
  const fresh={prompt:'Which protocol transfers files?',answer:'FTP',
    explanation:'Commands and data are sent over separate connections.'};
  assert.equal(pickExample([task,unsafe,fresh],0).index,2);
  assert.equal(pickExample([task,unsafe],0),null);
  assert.equal(pickExample([{...task,answer:'MAR ← [PC]'},
    {...fresh,prompt:'What happens after MAR ← [PC]?'}],0),null);
  assert.equal(pickExample([{...task,answer:'10110001'},
    {...fresh,explanation:'In groups, 1011 0001.'}],0),null);
  assert.equal(pickExample([{...task,answer:'PROM'},
    {...fresh,explanation:'An EPROM is erasable.'}],0).index,1);
  assert.equal(pickExample([task,fresh],42),null);
});

test('a pinned teacher question stays independent and normal examples follow the same operation',()=>{
  const {reserved,pickExample}=load('web/school-ui/worked-example.js').WorkedExample;
  const sessions={daily:{ids:[2,3,5],variants:{3:0}}};
  assert.equal(reserved(sessions,'daily',3),true);
  assert.equal(reserved(sessions,'daily',5),false);
  const items=['Encode a value','Decode a value','Read another value'].map((prompt,i)=>
    ({prompt,answer:String(731+i),explanation:'Use one group per digit.'}));
  assert.equal(pickExample(items,1,i=>i>0).index,2);
  assert.equal(pickExample(items,1,i=>i===1),null);
});

test('A paused chapter check protects current and future questions until judged',()=>{
  const {pickExample}=load('web/school-ui/worked-example.js').WorkedExample;
  const items=['A','B','C','D'].map((prompt,i)=>({prompt,answer:String(731+i),
    explanation:'Use one group per digit.'}));
  const first={items:[{skill:0,variant:0},{skill:0,variant:1}],results:[]};
  const chapterChecks={1:{first}};
  const pick=()=>pickExample(items,3,undefined,{id:0,chapterChecks});
  assert.equal(pickExample(items,3,undefined,{id:0}).index,0);
  assert.equal(pick().index,2);
  assert.deepEqual(first.results,[]);
  first.results.push(false);
  first.feedback=true;
  assert.equal(pick().index,0);
  assert.equal(pickExample(items,0,undefined,{id:0,chapterChecks}).index,2);
  first.results.push(true);
  assert.equal(pickExample(items,0,undefined,{id:0,chapterChecks}).index,1);
});

test('The follow-up protects equivalent variants and reasoning without switching operation',()=>{
  const {pickExample}=load('web/school-ui/worked-example.js').WorkedExample;
  const items=[
    {prompt:'What is the code for A?',answer:'1000001'},
    {prompt:'What is the code for B?',answer:'1000010'},
    {prompt:'What is the code FOR  B?',answer:'another format'},
    {prompt:'Encode the second letter.',answer:'1000010'},
    {prompt:'What follows 100 0010?',answer:'1000011'},
    {prompt:'Encode C.',answer:'1000011',explanation:'Add one to 100 0010.'},
    {prompt:'Decode 1000100.',answer:'D'},
    {prompt:'Encode E.',answer:'1000101'}
  ].map(row=>({explanation:'Use seven bits.',...row}));
  const retry={items:[{skill:5,variant:1}],results:[]};
  const first={items:[{skill:5,variant:0}],results:[false]};
  const context={id:5,chapterChecks:{1:{first,retry}}};
  assert.equal(pickExample(items,0,i=>i!==6,context).index,7);
  assert.equal(pickExample(items.slice(0,7),0,i=>i!==6,context),null);
});

test('Only shared prompts reserve examples across skills',()=>{
  const {pickExample}=load('web/school-ui/worked-example.js').WorkedExample;
  const items=[{prompt:'Stack',answer:'LIFO'},
    {prompt:'Queue',answer:'FIFO',explanation:'Front item first.'},
    {prompt:'Head pointer',answer:'1',explanation:'First position.'}];
  const topics=[{skills:[{}, {items:[{prompt:'Ｑueue',answer:'FIFO'},
    {prompt:'Set bits in 1000',answer:'1'}]}]}];
  const first={items:[{skill:1,variant:0},{skill:1,variant:1}],results:[]};
  assert.equal(pickExample(items,0,undefined,{id:0,topics,chapterChecks:{2:{first}}}).index,2);
});

test('A paused practice or Daily session protects only unanswered skill slots and never card IDs',()=>{
  const {reserved}=load('web/school-ui/worked-example.js').WorkedExample;
  const sessions={daily:{ids:[0,64,85],results:[false],pos:1,item:0},
    cards1:{ids:[0,1],cards:true,results:[]},'skills-16':{ids:[64,65],results:[]}};
  assert.equal(reserved(sessions,'skills-16',64),true);
  assert.equal(reserved(sessions,'daily',64),true);
  assert.equal(reserved(sessions,'skills-16',85),true);
  assert.equal(reserved(sessions,'skills-16',65),false);
  assert.equal(reserved(sessions,'skills-16',0),false);
  assert.equal(reserved(sessions,'skills-16',1),false);
  sessions.daily.results.push(true);
  assert.equal(reserved(sessions,'skills-16',64),false);
});

test('maskLastStep holds back only the final step',()=>{
  const {WorkedExample}=load('web/school-ui/worked-example.js');
  const masked=WorkedExample.maskLastStep(example.explanation);
  assert.match(masked.shown,/Place values/);
  assert.doesNotMatch(masked.shown,/total is 10/);
  assert.equal(masked.hidden,'The total is 10.');
  // Decimals are not sentence breaks; single steps cannot be masked.
  assert.equal(WorkedExample.maskLastStep('It is 3.5 bytes.'),null);
  assert.equal(WorkedExample.maskLastStep(''),null);
});

test('worked level shows prompt, answer and full explanation',()=>{
  const {WorkedExample}=load('web/school-ui/worked-example.js');
  const host=new El('div');
  const card=WorkedExample.render(host,
    {level:'worked',example,add,button});
  assert.ok(card._classes.has('we-worked'));
  assert.match(host.textContent,/Convert 1010/);
  assert.match(host.textContent,/Answer: 10/);
  assert.match(host.textContent,/total is 10/);
  assert.equal(byClass(host,'we-attempt').length,0);
});

test('completion blanks the final step until the learner attempts it',()=>{
  const {WorkedExample}=load('web/school-ui/worked-example.js');
  const host=new El('div');
  WorkedExample.render(host,{level:'completion',example,add,button});
  assert.match(host.textContent,/Final step:/);
  assert.doesNotMatch(host.textContent,/total is 10/);
  assert.doesNotMatch(host.textContent,/Answer: 10/);
  const input=byClass(host,'we-attempt')[0];
  const reveal=byClass(host,'we-reveal')[0];
  reveal.onclick(); // no attempt yet: stays hidden, input focused
  assert.doesNotMatch(host.textContent,/total is 10/);
  assert.equal(input.focused,true);
  input.value='8 + 2 = 10';
  reveal.onclick();
  assert.match(host.textContent,/total is 10/);
  assert.match(host.textContent,/Answer: 10/);
  // Attempt stays for comparison; focus moves to the revealed step.
  assert.equal(input.disabled,true);
  assert.equal(byClass(host,'we-revealed')[0].focused,true);
});

test('completion folds when the shown steps already state the answer',()=>{
  const {WorkedExample}=load('web/school-ui/worked-example.js');
  const host=new El('div');
  WorkedExample.render(host,{level:'completion',add,button,
    example:{prompt:'Q?',answer:'42',
      explanation:'The result is 42. Ordinary binary would differ.'}});
  assert.equal(byClass(host,'we-fold').length,1);
  assert.equal(byClass(host,'we-attempt').length,0);
});

test('completion folds a single-step explanation instead of masking it all',()=>{
  const {WorkedExample}=load('web/school-ui/worked-example.js');
  const host=new El('div');
  WorkedExample.render(host,{level:'completion',add,button,
    example:{prompt:'Q?',answer:'A',explanation:'Because reasons.'}});
  const fold=byClass(host,'we-fold')[0];
  assert.equal(fold.tagName,'details');
  assert.equal(fold.open,false);
});

test('independent level folds the example away, closed by default',()=>{
  const {WorkedExample}=load('web/school-ui/worked-example.js');
  const host=new El('div');
  const card=WorkedExample.render(host,
    {level:'independent',example,add,button});
  assert.equal(card.tagName,'details');
  assert.equal(card.open,false);
  assert.match(host.textContent,/optional/);
  assert.match(host.textContent,/try independently first/i);
});

const notesData=()=>({chapter:15,sections:[{
  number:1,title:'Virtual machines',syllabus:'15.1',focus:'',
  must_know:['Know it'],exam_lock:'',body:[],cards:[],checks:[],
  examples:['A hypervisor shares one host. Each guest sees its own '+
    'hardware. So two operating systems run side by side.'],
}]});
const renderNotes=state=>{
  const window=load('web/school-ui/worked-example.js',
    'web/school-ui/notes.js');
  const host=new El('div');
  window.TopicNotes.render(host,notesData(),
    {add,button,api:async()=>({}),state,syllabus:'15.1'});
  return host;
};

test('notes examples fade with topic state on the school surface',()=>{
  const unseen=renderNotes('unseen');
  assert.equal(byClass(unseen,'tn-completion').length,0);
  assert.equal(byClass(unseen,'tn-examples-folded').length,0);
  assert.match(unseen.textContent,/side by side/);

  const learning=renderNotes('corrected');
  assert.equal(byClass(learning,'tn-completion').length,1);
  assert.doesNotMatch(learning.textContent,/side by side/);
  const input=byClass(learning,'tn-attempt')[0];
  input.value='they share the host';
  byClass(learning,'tn-reveal')[0].onclick();
  assert.match(learning.textContent,/side by side/);

  const mastered=renderNotes('delayed');
  const folded=byClass(mastered,'tn-examples-folded')[0];
  assert.equal(folded.tagName,'details');
  assert.equal(folded.open,false);

  // No state (older callers) keeps the full example, as before.
  const legacy=renderNotes(undefined);
  assert.equal(byClass(legacy,'tn-completion').length,0);
  assert.match(legacy.textContent,/side by side/);
});

test('changing AS notes uses the selected skill, even with a shared syllabus code',()=>{
  const window=load('web/school-ui/worked-example.js','web/school-ui/notes.js');
  const sections=['Images','Sound','Multimedia'].map((title,i)=>({
    ...notesData().sections[0],number:i+1,syllabus:'1.2',title
  }));
  const host=new El('div');
  const topics=[{id:'img',label:'Images',state:'Learning',evidence:'corrected'},
    {id:'wav',label:'Sound',state:'Mastered',evidence:'delayed'}];
  const page=window.TopicNotes.render(host,{chapter:1,sections},{
    add,button,api:async()=>({}),state:'delayed',topics,initialTopic:'wav'
  });
  assert.equal(byClass(host,'tn-examples-folded').length,1);
  page.show(sections[0]);
  assert.equal(byClass(host,'tn-completion').length,1);
  page.show(sections[2]);
  assert.equal(byClass(host,'tn-completion').length,0);
  assert.equal(byClass(host,'tn-examples-folded').length,0);
});

test('notes section switch falls back to the full example',()=>{
  const window=load('web/school-ui/worked-example.js',
    'web/school-ui/notes.js');
  const data=notesData();
  data.sections.push({...data.sections[0],number:2,syllabus:'15.2',
    title:'Other section'});
  const host=new El('div');
  const view=window.TopicNotes.render(host,data,
    {add,button,api:async()=>({}),state:'delayed',syllabus:'15.1'});
  assert.equal(byClass(host,'tn-examples-folded').length,1);
  view.show(data.sections[1]); // evidence unknown for this section
  assert.equal(byClass(host,'tn-examples-folded').length,0);
  assert.match(host.textContent,/side by side/);
});

test('both surfaces wire the shared module in',()=>{
  const guest=fs.readFileSync('deploy/vercel/study.js','utf8');
  assert.match(guest,/WorkedExample\.levelFor/);
  // Scheduled (delayed) checks must stay independent: no example first,
  // and none while a review of the skill is due or waiting either.
  assert.match(guest,/assessed&&!scheduled&&!reviewPending/);
  assert.match(guest,/focus\?\.id!==id/);
  assert.match(guest,/WorkedExample\.reserved\(state\.sessions,slot,id\)/);
  assert.match(guest,/\{id,chapterChecks:state\.chapterChecks,topics\}/);
  const build=fs.readFileSync('scripts/build_vercel.py','utf8');
  assert.match(build,/web\/school-ui\/worked-example\.js/);
  assert.match(build,/web\/school-ui\/worked-example\.css/);
  const school=fs.readFileSync('web/school.html','utf8');
  assert.match(school,/\/ui\/worked-example\.js/);
  assert.match(school,/\/ui\/worked-example\.css/);
  const api=fs.readFileSync('production_api.py','utf8');
  assert.match(api,/'worked-example\.js':'text\/javascript'/);
  const plan=fs.readFileSync('web/school-ui/study-plan.js','utf8');
  assert.match(plan,/state:node\.state/);
});
