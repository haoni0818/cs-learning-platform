'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {readFileSync}=require('node:fs'),path=require('node:path'),vm=require('node:vm');

function fixture(){
  const window={},stored=new Map(),writes=[],reads=[],shown=[],late=[];
  let profile='guest-one',defer=false,saves=0,attempts=0;
  const items=['First','Second'].map(prompt=>({prompt,format:'choice',options:['X','Y','Z'],
    answer:'X',tips:[null,prompt+' Y tip',prompt+' Z tip']}));
  const refs=items.map((q,variant)=>({skill:0,chapter:1,topic:'A',variant,key:q.prompt}));
  const topics=[{skills:[{name:'Trace',items}]}];
  const state={chapterChecks:{1:{seq:7,first:{items:[refs[0]],results:[]}}}};
  window.ChapterBank={build:()=>({items:refs,seen:[],weak:[],exclude:[]})};
  window.GuestRecall={remember(){attempts++;}};
  const key=meta=>JSON.stringify([meta.profile,meta.slot,meta.run,meta.id,meta.index]);
  window.PromptDraft={
    bind(){},
    recordChoice(meta,answer,right){
      writes.push({meta,answer,right});
      stored.set(key(meta),{answer,right});
    },
    readChoice(meta,right,show){
      reads.push(meta);
      const entry=stored.get(key(meta));
      if(!entry||entry.right!==right)return;
      const deliver=()=>{show(entry.answer);show(entry.answer);};
      if(defer)late.push(deliver);
      else deliver();
    }
  };
  for(const file of ['web/school-ui/chapter-check','deploy/vercel/chapter-round']){
    vm.runInNewContext(readFileSync(path.join(__dirname,'..',file+'.js'),'utf8'),{window});
  }
  const networks={
    choices(form){form.value='';},
    read:form=>form.value,
    explain(host,item,answer,right,used,helpers){
      helpers.add(host,'strong','result');
      if(!right&&answer!==undefined)this.picked(host,item,answer,helpers);
    },
    picked(host,item,answer){
      shown.push([answer,item.tips[item.options.indexOf(answer)]]);
    }
  };
  function mount(pending){
    const ui={};
    function add(parent,tag,cls){
      const node={classList:{add(){}},setAttribute(){},focus(){},showModal(){this.open=true;},
        close(){this.open=false;this.onclose();},children:[],
        get isConnected(){return !this.removed&&parent.isConnected;},
        remove(){this.removed=true;},
        replaceChildren(){for(const child of this.children)child.remove();this.children=[];}};
      parent.children.push(node);
      parent.firstElementChild??=node;
      if(tag==='form')ui.form=node;
      return node;
    }
    const button=(parent,cls,text,click)=>{ui[cls]=click;return add(parent,'button',cls);};
    const host={isConnected:true,children:[]};
    window.ChapterRound.mount(host,{state,chapter:1,topics,networks,pending,profile:()=>profile,
      add,button,daily(){},day:()=>100,terms(){},resume(){},save(){saves++;},check:(q,a)=>q.answer===a});
    ui.submit=value=>{ui.form.value=value;ui.form.onsubmit({preventDefault(){}});};
    return ui;
  }
  return {mount,state,writes,reads,shown,late,counts:()=>[attempts,saves],
    switchProfile:()=>{profile='guest-two';},defer:()=>{defer=true;}};
}

test('a paused Daily takes precedence over the same check prompt and old explanation',()=>{
  for(const status of ['question','feedback','review']){
    const f=fixture(),run=f.state.chapterChecks[1].first;
    if(status!=='question')run.results=[false];
    run.feedback=status==='feedback';
    const before=JSON.stringify(f.state);
    let continued=0;
    const ui=f.mount(({skill,variant})=>skill===0&&variant===0?
      {note:'Question 1 of 3.',label:'Continue Daily three',go:()=>continued++}:null);
    if(status==='review')ui['cc-answer']();
    assert.equal(ui.form?.onsubmit,undefined);
    assert.equal(f.reads.length,0);
    assert.equal(f.shown.length,0);
    assert.equal(continued,0);
    ui['cc-next']();
    assert.equal(continued,1);
    assert.deepEqual(f.counts(),[0,0]);
    assert.equal(JSON.stringify(f.state),before);
  }
});

test('quick-check and follow-up restore only their own wrong choice and tip, without recording it again',()=>{
  const f=fixture();
  let ui=f.mount();
  ui.submit('Y');
  assert.deepEqual(f.shown,[['Y','First Y tip']]);
  assert.equal(f.reads.length,0);
  assert.equal(f.writes[0].meta.slot,'quick');
  assert.equal(f.writes[0].meta.profile,'guest-one');
  assert.equal(f.writes[0].right,false);
  const first=JSON.stringify(f.state);
  ui['cc-close']();ui=f.mount();
  assert.deepEqual(f.shown.slice(1),[['Y','First Y tip']]);
  assert.equal(JSON.stringify(f.state),first);
  assert.deepEqual(f.counts(),[1,1]);
  ui['cc-next']();ui['cc-retry']();
  assert.equal(ui.form.value,'');
  ui.submit('Z');
  assert.notEqual(f.writes[1].meta.run,f.writes[0].meta.run);
  const prior=f.counts();
  ui['cc-close']();f.defer();ui=f.mount();
  assert.equal(f.late.length,1);
  f.late.shift()();
  assert.deepEqual(f.shown.slice(2),[['Z','Second Z tip'],['Z','Second Z tip']]);
  assert.deepEqual(f.counts(),prior);
  assert.equal(f.writes.length,2);
  assert.doesNotMatch(JSON.stringify(f.state),/First|Second|"Y"|"Z"|answer|options/);
});

test('late callbacks cannot populate another question, a closed dialog or a different profile',()=>{
  for(const change of ['skip','close','switch']){
    const f=fixture();
    let ui=f.mount();
    ui.submit('Y');ui['cc-close']();
    f.defer();ui=f.mount();
    if(change==='skip'){
      ui['cc-next']();ui['cc-retry']();
    }else if(change==='close')ui['cc-close']();
    else f.switchProfile();
    f.late.shift()();
    assert.deepEqual(f.shown,[['Y','First Y tip']]);
    assert.equal(f.writes.length,1);
    if(change==='skip')assert.equal(ui.form.value,'');
  }
});

test('a new sequence, another profile or a correct choice never replays an earlier wrong answer',()=>{
  for(const change of ['sequence','profile','correct']){
    const f=fixture(),ui=f.mount();
    ui.submit(change==='correct'?'X':'Y');ui['cc-close']();
    assert.equal(f.writes.length,change==='correct'?0:1);
    if(change==='sequence')f.state.chapterChecks[1].seq++;
    if(change==='profile')f.switchProfile();
    f.mount();
    assert.equal(f.shown.length,change==='correct'?0:1);
    assert.equal(f.reads.length,change==='correct'?0:1);
    assert.deepEqual(f.counts(),[1,1]);
  }
});

test('both finished rounds open their own question and choice without grading again',()=>{
  const f=fixture(),ui=f.mount();
  ui.submit('Y');ui['cc-next']();
  ui['cc-retry']();ui.submit('Z');ui['cc-next']();
  const state=JSON.stringify(f.state),counts=f.counts();
  f.shown.length=0;
  ui['cc-answer']();
  assert.deepEqual(f.shown,[['Z','Second Z tip']]);
  ui['cc-next']();ui['cc-other']();ui['cc-answer']();
  assert.deepEqual(f.shown.at(-1),['Y','First Y tip']);
  ui['cc-next']();ui['cc-other']();ui['cc-answer']();
  assert.deepEqual(f.shown.at(-1),['Z','Second Z tip']);
  assert.deepEqual(f.counts(),counts);
  assert.equal(JSON.stringify(f.state),state);
  assert.equal(f.writes.length,2);
});

test('result review ignores a late choice after returning, closing or switching profile',()=>{
  for(const change of ['return','close','profile']){
    const f=fixture(),ui=f.mount();
    ui.submit('Y');ui['cc-next']();f.defer();
    ui['cc-answer']();
    if(change==='return')ui['cc-next']();
    else if(change==='close')ui['cc-close']();
    else f.switchProfile();
    f.late.shift()();
    assert.deepEqual(f.shown,[['Y','First Y tip']]);
    assert.deepEqual(f.counts(),[1,2]);
  }
});
