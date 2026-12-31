'use strict';

// Synthetic marking sheet and adapter. No credentials, web service or browser profile.
const test=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const source=require('node:fs').readFileSync(require('node:path').join(__dirname,'../deploy/vercel/teacher-assist.js'),'utf8');
const tick=()=>new Promise(done=>setImmediate(done));
const valid={mark:1,comment:'Show the steps.',points:[
  {part:'a',awarded:1,max:1,feedback:'Correct.'},{part:'b',awarded:0,max:1,feedback:'Check this.'}
]};
function fixture({hosted=false,grade=async()=>valid,changedIds,preview=rows=>rows}={}){
  function element(tag){
    return {tag,children:[],value:'',textContent:'',isConnected:true,
      append(n){n.parentElement=this;this.children.push(n);},
      replaceChildren(){this.children=[];},setAttribute(){},focus(){},
      querySelectorAll(){return [];},showModal(){this.open=true;},close(){this.open=false;},
      remove(){this.isConnected=false;this.parentElement.children=this.parentElement.children.filter(n=>n!==this);}};
  }
  const body=element('body'),dashboard=element('main'),host=element('div');
  body.append(dashboard);dashboard.append(host);
  const nodes=(root=body)=>[root,...root.children.flatMap(nodes)];
  const get=id=>nodes().find(n=>n.id===id);
  const select=cls=>nodes().filter(n=>n.className?.split(' ').includes(cls));
  const actions=[],applied=[];
  let checks=0;
  const cloud=hosted?{}:{async assist(action,data){
    actions.push([action,JSON.parse(JSON.stringify(data))]);
    if(action==='grade')return grade(data);
    checks++;
    const rows=data.rows.map(({id,answer,slot})=>answer==='blocked'?{id,slot,blocked:true}:
      {id,slot,answer:answer.replace('sensitive','removed'),redacted:true,blocked:false,
        ticket:id+checks+(slot?'-'+slot:''),model:'fixture',max:2,parts:{a:1,b:1},images:0});
    return {rows:preview(rows)};
  }};
  const window={ClassCloud:cloud,addEventListener(){},removeEventListener(){}};
  const document={body,createElement:element,getElementById:()=>dashboard};
  class MutationObserver{constructor(fn){this.fn=fn;}observe(){window.observe=this.fn;}disconnect(){}}
  vm.runInNewContext(source,{window,document,MutationObserver});
  const answers={one:'sensitive',two:'example',three:'blocked',four:'  ',five:'graded',six:'noted',seven:'assigned'};
  const questions=Object.keys(answers).map(id=>({id,marks:2}));
  const items=Object.fromEntries(questions.map(q=>[q.id,{mark:null,comment:''}]));
  items.five.mark=0;items.six.comment='Teacher note';items.seven.skill=0;
  let mounted=0;
  const mount=(target,version=2)=>{
    const panel=++mounted;
    host.replaceChildren();
    window.PaperAssist.mount(host,{version,id:'one',questions,answers,items:target,changedIds,comparedVersion:1,
      ownsSheet:()=>!dashboard.hidden,active:()=>panel===mounted,apply(...args){applied.push(args);return true;}});
  };
  const entry=(slot,props={})=>({
    slot,label:'Answer '+String.fromCharCode(64+slot),version:2,items:{one:{mark:null,comment:''}},
    answer:'Example '+slot,changed:true,ownsSheet:()=>!dashboard.hidden,
    apply(mark,comment){applied.push([slot,mark,comment]);return true;},...props
  });
  const group=(entries,refresh)=>{
    const panel=++mounted;
    host.replaceChildren();
    return window.PaperAssist.mountGroup(host,{question:questions[0],number:1,entries,refresh,
      active:()=>panel===mounted});
  };
  mount(items);
  const click=async id=>{get('paper-ai-'+id).onclick();await tick();};
  const confirm=()=>{const box=get('paper-ai-consent');box.checked=true;box.onchange();};
  return {host,dashboard,window,nodes,get,select,actions,applied,click,confirm,items,mount,entry,group};
}

test('weekly and library suggestions fill only empty draft fields after explicit review',async()=>{
  for(const library of [false,true]){
    const {host,window,get,click,confirm,actions,select}=fixture();
    const material={course:library?'g12':'g11',question:'Checked task',guide:library?'':'Teacher guide',marks:2};
    const build=(id,number,props)=>({id,number,marks:2,material,answer:'Answer '+number,...props});
    const questions=[build(library?'book':'q1',1),build(library?'log':'q2',2),
      build('q3',3,{changed:false}),build('q4',4,{material:null}),build('q5',5,{answer:'  '}),
      build('q6',6),build('q7',7)];
    const draft=Object.fromEntries(questions.map(q=>[q.id,{mark:null,comment:''}]));
    draft.q6.mark=0;draft.q7.comment='Teacher comment';
    const writes=[];
    window.ClassCloud.g12Mark=window.ClassCloud.g12SaveMarkingDraft=()=>writes.push('write');
    const sheet={privateData:'Never sent'};
    const mount=(version=1)=>{
      host.replaceChildren();
      window.PaperAssist.mountClass(host,{sheet,version,questions,active:()=>true,read:q=>draft[q.id],
        apply(q,mark,comment){draft[q.id]={mark,comment};return true;}});
    };
    mount();
    get('class-ai-check').onclick();await tick();
    assert.deepEqual(actions,[['preview',{rows:questions.slice(0,2).map(({id,answer})=>({id,answer,material}))}]]);
    await click('submit');assert.equal(actions.length,1);
    confirm();await click('submit');
    assert.equal(actions.length,3);
    assert.equal(draft[questions[0].id].mark,null);
    assert.equal(select('ai-use').length,2);
    draft[questions[1].id].comment='Teacher correction';
    select('ai-use')[0].onclick();
    select('ai-use')[1].onclick();
    assert.deepEqual(draft[questions[0].id],{mark:1,comment:valid.comment});
    assert.deepEqual(draft[questions[1].id],{mark:null,comment:'Teacher correction'});
    assert.equal(draft.q6.mark,0);assert.equal(draft.q7.comment,'Teacher comment');
    assert.deepEqual(writes,[]);
    get('paper-ai-dialog').onclose();mount();
    get('class-ai-recall').onclick();await tick();
    assert.equal(actions.length,3);
    assert.equal(select('ai-use').length,2);
    assert.ok(select('ai-use').every(n=>n.disabled));
    get('paper-ai-dialog').onclose();mount(2);
    assert.equal(get('class-ai-recall').hidden,true);
  }
});

test('hosted teachers get local launch instructions only',()=>{
  const {nodes,actions,group,entry}=fixture({hosted:true});
  assert.ok(nodes().some(n=>n.textContent.includes('CS Teacher AI.cmd')));
  group([entry(1)]);
  assert.ok(nodes().every(n=>!['input','button','textarea'].includes(n.tag)));
  assert.deepEqual(actions,[]);
});
test('group review skips ineligible work, matches reversed slots and applies individual suggestions only',async()=>{
  const {group,entry,click,get,confirm,select,actions,applied}=fixture({
    preview:rows=>rows.reverse(),grade:async({ticket})=>({...valid,comment:'Checked '+ticket})
  });
  let refreshed=0;
  const touched=value=>({items:{one:{mark:null,comment:'',...value}}});
  group([entry(1,{answer:'sensitive'}),entry(2,{answer:'  '}),entry(3,{changed:false}),
    entry(4,touched({comment:'Check'})),entry(5,touched({mark:0})),entry(6,touched({skill:1})),
    entry(7,{version:1})],()=>refreshed++);
  assert.equal(get('paper-ai-group-check').textContent,'Check 2 answers with AI');
  await click('group-check');
  assert.deepEqual(actions[0],['preview',{rows:[
    {id:'one',answer:'sensitive',slot:1},{id:'one',answer:'Example 7',slot:7}
  ]}]);
  assert.deepEqual(select('ai-preview').map(n=>n.value),['removed','Example 7']);
  const text=select('ai-preview')[1];
  confirm();text.value='Edited';text.oninput();
  await click('submit');
  assert.equal(actions.length,1);
  await click('check');
  assert.deepEqual(actions[1],['preview',{rows:[
    {id:'one',answer:'removed',slot:1},{id:'one',answer:'Edited',slot:7}
  ]}]);
  confirm();await click('submit');
  assert.deepEqual(actions.slice(2),[
    ['grade',{ticket:'one2-1',confirmed:true,triage:true}],['grade',{ticket:'one2-7',confirmed:true,triage:true}]
  ]);
  assert.deepEqual(applied,[]);
  assert.equal(get('paper-ai-apply'),undefined);
  select('ai-use')[1].onclick();
  assert.deepEqual(applied,[[7,1,'Checked one2-7']]);
  assert.equal(refreshed,1);
});
test('ambiguous group slots, tickets and wrong questions fail before any grade request',async()=>{
  for(const corrupt of [{slot:1},{slot:undefined},{slot:'2'},{id:'two'},{ticket:'one1-1'}]){
    const {group,entry,click,get,actions}=fixture({preview:rows=>[rows[0],{...rows[1],...corrupt}]});
    group([entry(1),entry(1)]);
    assert.equal(get('paper-ai-group-check'),undefined);
    group([entry(1),entry(2)]);
    await click('group-check');
    assert.equal(get('paper-ai-consent'),undefined);
    assert.ok(get('paper-ai-retry'));
    assert.equal(actions.length,1);
  }
});
test('a pending class request follows the original sheet when switching views and reuses its result by identity',async()=>{
  let finish,editable=true;
  const {group,entry,items,mount,click,confirm,get,actions,select,applied,window}=fixture({
    grade:()=>new Promise(done=>{finish=done;})
  });
  const first=entry(1,{items,answer:'sensitive',editable:()=>editable}),next=entry(2);
  group([first,next]);
  await click('group-check');confirm();await click('submit');
  mount(items);
  window.observe();
  assert.equal(get('paper-ai-dialog'),undefined);
  assert.equal(get('paper-ai-one').disabled,true);
  editable=false;
  finish(valid);await tick();
  assert.equal(get('paper-ai-recall').disabled,false);
  await click('recall');
  assert.equal(select('ai-use').length,1);
  get('paper-ai-dialog').onclose();
  const refresh=group([{...next,slot:1},{...first,slot:2}]);
  assert.equal(get('paper-ai-group-recall').hidden,true);
  editable=true;refresh();
  assert.equal(get('paper-ai-group-check').textContent,'Check 1 answer with AI');
  await click('group-recall');
  select('ai-use')[0].onclick();
  assert.deepEqual(applied,[[1,1,valid.comment]]);
  assert.equal(actions.length,2);
});
test('a late grade cannot be kept or forwarded to another answer if its originating sheet expires',async()=>{
  let finish,owned=true;
  const {group,entry,click,confirm,get,actions}=fixture({grade:()=>new Promise(done=>{finish=done;})});
  const original=entry(1,{ownsSheet:()=>owned});
  const refresh=group([original,entry(2)]);
  await click('group-check');confirm();await click('submit');
  owned=false;finish(valid);await tick();
  assert.equal(get('paper-ai-dialog'),undefined);
  owned=true;refresh();
  assert.equal(get('paper-ai-group-recall').hidden,true);
  assert.equal(actions.length,2);
});
test('group reuse of an individual suggestion respects manual changes and ownership',async()=>{
  const {entry,group,items,click,get,confirm,select,applied,actions}=fixture();
  await click('one');confirm();await click('submit');
  get('paper-ai-dialog').onclose();
  let owned=true;
  const refresh=group([entry(2,{items,answer:'sensitive',ownsSheet:()=>owned}),entry(5)]);
  assert.equal(get('paper-ai-group-recall').textContent,'Review suggestions (1)');
  await click('group-recall');
  items.one.comment='Teacher edit';
  select('ai-use')[0].onclick();
  items.one.comment='';owned=false;
  select('ai-use')[0].onclick();
  assert.equal(get('paper-ai-dialog'),undefined);
  refresh();
  assert.equal(get('paper-ai-group-recall').hidden,true);
  assert.deepEqual(applied,[]);
  assert.equal(actions.length,2);
});
test('only unmarked answers are screened, changed text requires a new check and consent, application is explicit',async()=>{
  const {click,actions,select,get,confirm,items,applied}=fixture();
  await click('all');
  assert.deepEqual(actions[0],['preview',{rows:[{id:'one',answer:'sensitive'},{id:'two',answer:'example'},{id:'three',answer:'blocked'}]}]);
  const [first,,third]=select('ai-preview');
  assert.equal(first.value,'removed');assert.equal(third.value,'');
  confirm();first.value='edited';first.oninput();
  assert.equal(get('paper-ai-consent').checked,false);
  await click('submit');
  assert.equal(actions.length,1);
  await click('check');
  assert.deepEqual(actions[1],['preview',{rows:[{id:'one',answer:'edited'},{id:'two',answer:'example'}]}]);
  await click('submit');assert.equal(actions.length,2);
  confirm();await click('submit');
  assert.deepEqual(actions.slice(2),[['grade',{ticket:'one2',confirmed:true,triage:true}],['grade',{ticket:'two2',confirmed:true,triage:true}]]);
  assert.equal(applied.length,0);
  items.two.comment='Manual change';
  select('ai-use')[0].onclick();select('ai-use')[1].onclick();
  assert.deepEqual(applied,[['one',1,'Show the steps.']]);
});
test('a verified fixed answer goes to the draft while an unverified answer needs a teacher mark',async()=>{
  const manual={mark:null,comment:'',points:[
    {part:'a',awarded:1,max:1,feedback:'Exact match.'},{part:'b',awarded:null,max:1,feedback:''}
  ],review:{a:{status:'verified',choices:[1]},b:{status:'needs_review',choices:[0,1]}}};
  const fixed={...valid,review:{a:{status:'verified',choices:[1]},b:{status:'verified',choices:[0]}}};
  const f=fixture({preview:rows=>rows.map(r=>({...r,fixed:r.id==='one'})),
    grade:async({ticket})=>ticket.startsWith('one')?fixed:manual});
  await f.click('all');
  f.confirm();await f.click('submit');
  assert.deepEqual(f.applied,[['one',1,'Show the steps.']]);
  assert.equal(f.select('ai-card')[0].hidden,true);
  assert.equal(f.select('ai-use')[1].hidden,true);
  const form=f.select('ai-card')[1].children.find(n=>n.tag==='details'&&
    n.children[0].textContent==='Choose a mark or write feedback');
  const fields=f.nodes(form);
  const picks=fields.filter(n=>n.tag==='select');
  picks[1].value='1';picks[1].onchange();
  fields.find(n=>n.tag==='textarea').value='The explanation earns the second point.';
  f.select('ai-manual-save')[0].onclick();
  assert.deepEqual(f.applied.at(-1),['two',2,'The explanation earns the second point.']);
});
test('mismatched evidence cannot be applied',async()=>{
  const {click,confirm,select,applied}=fixture({grade:async()=>({...valid,mark:2})});
  await click('one');confirm();await click('submit');
  assert.equal(select('ai-use').length,0);
  assert.equal(select('ai-problem').length,1);
  assert.deepEqual(applied,[]);
});
test('revision batches exclude untouched answers and evidence can be reviewed again at no cost',async()=>{
  const {click,get,confirm,actions,select,items,mount,applied}=fixture({changedIds:['two','four','five']});
  assert.equal(get('paper-ai-all').textContent,'Changed only (1)');
  await click('all');
  assert.deepEqual(actions[0],['preview',{rows:[{id:'two',answer:'example'}]}]);
  confirm();await click('submit');
  get('paper-ai-dialog').onclose();
  mount(items);
  assert.equal(get('paper-ai-all').hidden,true);
  await click('recall');
  assert.equal(select('ai-use').length,1);
  assert.equal(get('paper-ai-submit'),undefined);
  select('ai-use')[0].onclick();
  assert.deepEqual(applied,[['two',1,'Show the steps.']]);
  assert.equal(actions.length,2);
  get('paper-ai-dialog').onclose();
  mount({...items});
  assert.equal(get('paper-ai-recall').hidden,true);
  mount(items,3);
  assert.equal(get('paper-ai-recall').hidden,true);
});
test('changing question during a request keeps one result on the same sheet and stops the batch',async()=>{
  let finish;
  const {click,get,confirm,actions,items,mount,select}=fixture({grade:()=>new Promise(done=>{finish=done;})});
  await click('all');confirm();await click('submit');
  get('paper-ai-dialog').onclose();
  mount(items);
  assert.equal(get('paper-ai-all').disabled,true);
  await click('all');
  assert.equal(actions.length,2);
  finish(valid);await tick();
  assert.equal(get('paper-ai-recall').disabled,false);
  await click('recall');
  assert.equal(select('ai-use').length,1);
  assert.equal(actions.length,2);
});
test('one uncertain answer stays empty while the remaining approved answer is marked',async()=>{
  let calls=0;
  const {click,confirm,select,applied}=fixture({grade:async()=>{
    if(++calls===1)throw Object.assign(new Error(),{code:'unverified'});
    return valid;
  }});
  await click('all');confirm();await click('submit');
  assert.equal(select('ai-problem').length,1);
  assert.equal(select('ai-use').length,1);
  select('ai-use')[0].onclick();
  assert.deepEqual(applied,[['two',1,'Show the steps.']]);
});
test('stop and sign-out prevent sending the rest of a batch or applying stale results',async()=>{
  for(const logout of [false,true]){
    let finish;
    const {click,confirm,window,dashboard,get,actions,applied,select}=fixture({grade:()=>new Promise(done=>{finish=done;})});
    await click('all');confirm();await click('submit');
    if(logout){dashboard.hidden=true;window.observe();}
    else await click('stop');
    finish(valid);await tick();
    assert.equal(actions.length,2);
    assert.equal(select('ai-use').length,logout?0:1);
    if(logout)assert.equal(get('paper-ai-dialog'),undefined);
    assert.deepEqual(applied,[]);
  }
});
