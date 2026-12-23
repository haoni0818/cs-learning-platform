'use strict';

// The real adapter and class are never loaded. These fixtures exercise the
// same private, inline scripts as the teacher build.
const test=require('node:test'),assert=require('node:assert/strict');
const vm=require('node:vm'),{readFileSync}=require('node:fs'),path=require('node:path');
const source=['teacher-marking','teacher-papers'].map(name=>
  readFileSync(path.join(__dirname,'../deploy/vercel',name+'.js'),'utf8')).join('\n');
const tick=()=>new Promise(r=>setImmediate(r));
const roster=['CS-AAAAAAAA','CS-BBBBBBBB'];
const iso=n=>'2027-01-01T00:00:0'+n+'.123456Z';
const items=[9,4,6,7,5,6,8,7].map((marks,i)=>({
  id:'9618_s24_13_q'+(i+1),marks,images:['data:image/png;base64,iVBORw0KGgoAAA=']
}));
const pack={format:'cs-paper-pack-v1',items};
const version=n=>({version:n,submitted:iso(0),received:iso(0),answers:Object.fromEntries(items.map(q=>[q.id,'Answer']))});

async function mount(){
  const events={},nodes=new Map(),calls=[],confirmations=[];
  const data={roster,homework:roster.map(profile=>({profile,versions:[version(1),version(2)]}))};
  const cloud={
    readPapers:async()=>structuredClone(data),
    paperQuestions:async()=>pack,
    async savePaperMarks(code,n,items,options){
      calls.push({code,n,items,options});
      const v=data.homework.find(row=>row.profile===code).versions[n-1];
      const doc={items,version:n,stamp:iso(calls.length)};
      if(options.publish){v.feedback=doc;v.draft=null;}
      else v.draft=doc;
      return structuredClone({draft:v.draft||null,feedback:v.feedback||null});
    }
  };
  function createElement(tag){
    return {
      tag,textContent:'',children:[],
      get firstChild(){return this.children[0];},
      set id(key){nodes.set(key,this);},
      get value(){return this.current ?? this.firstChild?.value ?? '';},
      set value(value){this.current=value;},
      append(n){this.children.push(n);},
      setAttribute(key,value){this[key]=value;},
      addEventListener(key,fn){this[key]=fn;},
      replaceChildren(){this.children=[];delete this.current;},
      focus(){},scrollIntoView(){}
    };
  }
  const get=id=>{
    if(!nodes.has(id))createElement('div').id=id;
    return nodes.get(id);
  };
  const window={ClassCloud:cloud,confirm:msg=>{confirmations.push(msg);return window.approve;},
    addEventListener:(key,fn)=>events[key]=fn};
  class MutationObserver{constructor(fn){events.refresh=fn;}observe(){}}
  vm.runInNewContext(source,{MutationObserver,Reader:{time:x=>x},window,document:{getElementById:get,createElement}});
  const change=(id,value)=>{const e=get('paper-'+id);e.value=value;(e.onchange||e.oninput)();};
  const click=id=>get('paper-'+id).onclick();
  const open=async index=>{get('paper-accounts').children[index].onclick();await tick();};
  const warned=()=>{let yes=false;events.beforeunload({preventDefault:()=>{yes=true;}});return yes;};
  events.refresh();await tick();await open(0);
  return {cloud,get,open,change,click,events,data,calls,window,warned,confirmations};
}

test('drafts stay separate across questions, versions and accounts, including preview and refresh',async()=>{
  const {get,open,change,click,events,calls,warned}=await mount();
  assert.equal(get('paper-mark').children.length,11);
  assert.equal(get('paper-return-marks').hidden,true);
  change('mark','0');change('comment','A'.repeat(410));
  assert.equal(get('paper-comment').value.length,400);
  assert.equal(warned(),true);
  click('next-mark');
  assert.equal(get('paper-question').value,items[1].id);
  assert.equal(get('paper-mark').value,'');
  change('mark','3');change('comment','Try again.');
  change('version','0');
  assert.equal(get('paper-comment').value,'');
  change('mark','1');
  await open(1);
  assert.equal(get('paper-mark').value,'');
  await open(0);
  assert.equal(get('paper-mark').value,'0');
  change('question',items[1].id);
  click('preview');await tick();
  assert.equal(get('paper-view').children.at(-1).children.length,1);
  events.refresh();await tick();
  get('paper-review').open=false;get('paper-review').ontoggle();await tick();
  assert.equal(get('paper-comment').value,'Try again.');
  assert.equal(calls.length,0);
  await click('save-marks');
  assert.equal(calls[0].options.publish,false);
  assert.equal(calls[0].n,2);
  assert.equal(Object.keys(calls[0].items).length,8);
  assert.equal(calls[0].items[items[2].id].mark,null);
  assert.equal(warned(),true);
  change('version','0');
  assert.equal(get('paper-mark').value,'1');
  await click('save-marks');
  assert.equal(warned(),false);
});

test('only eight valid marks and explicit confirmation return a version, including corrections',async()=>{
  const {get,change,click,calls,confirmations,window,warned}=await mount();
  change('mark','0');await click('save-marks');
  change('mark','10');await click('return-marks');
  assert.equal(confirmations.length,0);
  for(const [i,q] of items.entries()){
    change('mark',String(q.marks));
    if(i<7)click('next-mark');
  }
  assert.equal(get('paper-return-marks').hidden,false);
  await click('return-marks');
  assert.equal(calls.length,1);
  assert.match(confirmations[0],/CS-AAAAAAAA.*Version 2.*52\/52/);
  window.approve=true;
  await click('return-marks');
  assert.equal(calls[1].options.publish,true);
  assert.equal(calls[1].options.draftStamp,iso(1));
  assert.equal(warned(),false);
  assert.equal(get('paper-return-marks').disabled,true);
  change('comment','Corrected');change('mark','6');
  await click('return-marks');
  assert.match(confirmations.at(-1),/Replace.*51\/52/);
  assert.equal(calls[2].options.feedbackStamp,iso(2));
  assert.equal(calls[2].options.draftStamp,null);
});

test('a conflict never retries automatically or discards local edits when the class is refreshed',async()=>{
  const {cloud,get,change,click,events,calls,data}=await mount();
  change('mark','1');await click('save-marks');
  change('mark','2');change('comment','Keep this edit');
  const save=cloud.savePaperMarks;
  cloud.savePaperMarks=async()=>{throw Object.assign(Error('private'),{code:'conflict'});};
  await click('save-marks');
  assert.equal(get('paper-save-marks').disabled,true);
  const remote=data.homework[0].versions[1].draft;
  remote.stamp=iso(7);remote.items[items[0].id].mark=3;
  remote.items[items[1].id].comment='Another teacher edit';
  events.refresh();await tick();
  assert.equal(get('paper-comment').value,'Keep this edit');
  assert.equal(get('paper-mark').value,'2');
  const compare=get('paper-marking').children.at(-1);
  assert.match(compare.children[1].textContent,/3\/9/);
  compare.children.at(-1).children[0].onclick();
  assert.equal(calls.length,1);
  cloud.savePaperMarks=save;
  await click('save-marks');
  assert.equal(calls[1].options.draftStamp,iso(7));
  assert.equal(calls[1].items[items[0].id].mark,2);
  assert.equal(calls[1].items[items[1].id].comment,'Another teacher edit');
});

test('a slow class refresh cannot undo a newer save and a failed write leaves the draft available',async()=>{
  const {get,change,click,events,cloud,warned,data}=await mount();
  let resolve;
  const read=cloud.readPapers,stale=structuredClone(data);
  cloud.readPapers=()=>new Promise(done=>{resolve=done;});
  events.refresh();
  change('mark','7');await click('save-marks');
  cloud.readPapers=read;
  resolve(stale);await tick();
  assert.equal(get('paper-mark').value,'7');
  cloud.savePaperMarks=async()=>{throw Error('Private network details');};
  change('mark','8');await click('save-marks');
  assert.match(get('paper-mark-status').textContent,/unconfirmed/);
  assert.equal(warned(),true);
  events.refresh();await tick();
  assert.equal(get('paper-mark').value,'8');
  assert.equal(get('paper-save-marks').disabled,false);
});

test('sign-out and role loss wipe edits and ignore a delayed write',async()=>{
  const {get,change,click,events,cloud,open,warned}=await mount();
  let finish;
  cloud.savePaperMarks=()=>new Promise(resolve=>{finish=resolve;});
  change('mark','1');change('comment','Private note');
  const saving=click('save-marks');
  assert.equal(get('paper-mark').disabled,true);
  get('sign-out').click();
  finish(null);await saving;
  assert.equal(warned(),false);
  assert.equal(get('paper-view').children.length,0);
  events.refresh();await tick();await open(0);
  assert.equal(get('paper-comment').value,'');
  cloud.savePaperMarks=async()=>{throw Object.assign(Error(),{status:403});};
  change('mark','0');await click('save-marks');
  assert.equal(warned(),false);
  assert.equal(get('paper-view').children.length,0);
});
