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
function fixture({hosted=false,grade=async()=>valid,changedIds}={}){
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
    return {rows:data.rows.map(({id,answer})=>answer==='blocked'?{id,blocked:true}:
      {id,answer:answer.replace('sensitive','removed'),redacted:true,blocked:false,
        ticket:id+checks,model:'fixture',max:2,parts:{a:1,b:1},images:0})};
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
  mount(items);
  const click=async id=>{get('paper-ai-'+id).onclick();await tick();};
  const confirm=()=>{const box=get('paper-ai-consent');box.checked=true;box.onchange();};
  return {dashboard,window,nodes,get,select,actions,applied,click,confirm,items,mount};
}

test('hosted teachers get local launch instructions only',()=>{
  const {nodes,actions}=fixture({hosted:true});
  assert.ok(nodes().some(n=>n.textContent.includes('CS Teacher AI.cmd')));
  assert.ok(nodes().every(n=>!['input','button','textarea'].includes(n.tag)));
  assert.deepEqual(actions,[]);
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
  assert.deepEqual(actions.slice(2),[['grade',{ticket:'one2',confirmed:true}],['grade',{ticket:'two2',confirmed:true}]]);
  assert.equal(applied.length,0);
  items.two.comment='Manual change';
  await click('apply');await click('apply');
  assert.deepEqual(applied,[['one',1,'Show the steps.']]);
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
