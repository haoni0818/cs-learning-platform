'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const vm=require('node:vm'),{readFileSync}=require('node:fs');
const src=name=>readFileSync(__dirname+'/../deploy/vercel/'+name+'.js','utf8');

// Reopen a checked question while its successor is in progress.
function previous(){
  const nodes=[],pending=[];
  const node=()=>({isConnected:true,dataset:{},classList:{add(){}},
    append(el){el.parentNode=this;nodes.push(el);},querySelector(){return null;},
    focus(){},remove(){this.isConnected=false;},scrollIntoView(){}});
  const window={addEventListener(){},LocalProfiles:{id:'one'},WeekOne:{items:[]},GuestRecall:{recalledLater:()=>false},
    PaperFocus:{variantLabel:()=>undefined},
    PromptDraft:{readChoice(meta,right,show){pending.push({meta,right,show});}},
    RepairCoach:{focusFeedback(){},step(){window.steps=(window.steps||0)+1;}}};
  const run={day:6,ids:[0,1,2],pos:1,results:[false],history:[{id:0,index:0,correct:false}]};
  const item={format:'choice',prompt:'First item out of a queue?',options:['Oldest','Newest'],
    answer:'Oldest',tips:['','Newest describes a stack.'],explanation:'A queue is FIFO.',check:{}};
  const question=node(),root=node(),action=node();root.append(question);question.append(action);
  const context={window,document:{createElement:node,querySelector:node,querySelectorAll:()=>[],addEventListener(){}},
    history:{},location:{hash:'#today'},run,item,question,root,action};
  vm.runInNewContext(src('networks'),context);
  vm.runInNewContext(src('study').replace('  init();',`
    terms=(el,txt)=>el.textContent=txt;
    topics=[{skills:[{items:[item]}]}];
    session=run;slot='daily';
    dailyBack(action,question,{textContent:'2 / 3'});
    window.reference=(kind,n)=>{slot=kind;state.tries[0]=n;return choiceRef(run,0,0,0,item).run;};
    window.book=()=>missedExamples(root,0,[{index:0,corrected:true}]);
  `),context);
  return {window,run,question,pending,find:s=>nodes.find(n=>n.textContent===s||n.className===s)};
}

test('a repeated retry invalidates the old pick but does not erase the Daily attempt',()=>{
  const {window}=previous();
  assert.notEqual(window.reference('single',1),window.reference('single',2));
  assert.equal(window.reference('daily',1),window.reference('daily',2));
});

test('Previous restores the selected distractor and tip, with no second check or progress change',()=>{
  const {window,run,question,pending,find}=previous(),before=JSON.stringify(run);
  find('Previous').onclick();
  assert.equal(question.hidden,true);
  assert.equal(find('network-answer fb-answer').textContent,'Oldest');
  assert.equal(pending[0].meta.slot,'daily');
  assert.equal(pending[0].right,false);
  pending[0].show('Newest');
  assert.equal(find('network-tip').textContent,'Newest describes a stack.');
  assert.equal(find('network-miss').textContent,'Newest');
  assert.equal(window.steps,undefined);
  find('Next').onclick();
  assert.equal(question.hidden,false);
  assert.equal(JSON.stringify(run),before);
});

test('a corrected mistake shows the original choice on demand, separate from the solution',()=>{
  const {window,pending,find}=previous();
  window.book();
  const detail=find('Missed question').parentNode;
  assert.equal(pending.length,0);
  detail.open=true;detail.ontoggle();
  assert.equal(pending[0].meta.slot,'mistake');
  pending[0].show('Newest');
  assert.equal(find('network-tip').parentNode,find('book-choice'));
  assert.equal(find('book-choice').hidden,false);
  assert.ok(!find('Show solution').parentNode.open);
  assert.equal(find('network-answer fb-answer').parentNode,find('book-solution'));
  detail.ontoggle();
  assert.equal(pending.length,1);
});

test('feedback never appends a pending pick after a profile change',()=>{
  const {window,pending,find}=previous();
  find('Previous').onclick();window.book();
  const detail=find('Missed question').parentNode;
  detail.open=true;detail.ontoggle();
  window.LocalProfiles.id='two';
  for(const read of pending)read.show('Newest');
  assert.equal(find('network-tip'),undefined);
  assert.equal(find('book-choice').hidden,true);
});
