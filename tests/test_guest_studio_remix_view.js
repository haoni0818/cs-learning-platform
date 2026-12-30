'use strict';

const test=require('node:test'),assert=require('node:assert/strict');
const vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const source=['studio-remix','studio-remix-view'].map(name=>
  fs.readFileSync(path.join(__dirname,'../deploy/vercel',name+'.js'),'utf8')).join('\n');
const prompt='How many more bytes are in 4 KiB than in 4 kB?';
const revised='How many extra bytes does 4 KiB have compared with 4 kB?';

function fixture({skill=0,index=0,sourceItem,style=0,initialWording,guest=false,previewStudent=false,drafts,revisionId}={}){
  const element=(tag,cls='',text='')=>({
    tag,className:cls,textContent:text,isConnected:true,children:[],classList:{add(){}},
    append(child){child.parent=this;this.children.push(child);},
    setAttribute(k,v){this[k]=v;},focus(){this.focused=true;},
    remove(){this.isConnected=false;this.parent.children=this.parent.children.filter(c=>c!==this);},
    replaceChildren(){this.children=[];},
  });
  function add(parent,...args){const node=element(...args);parent.append(node);return node;}
  function button(parent,cls,text,fn){const b=add(parent,'button',cls,text);b.onclick=fn;return b;}
  const panel=element('section'),all=node=>node.children.flatMap(n=>[n,...all(n)]);
  const get=cls=>all(panel).find(n=>n.className===cls);
  const action=text=>all(panel).find(n=>n.tag==='button'&&n.textContent===text);
  const calls=[],shared=[],views=[];
  const window={ClassCloud:{validProposal:(recipe,text)=>!text.includes('@')},confirm:()=>true};
  vm.runInNewContext(source,{window});
  const item={prompt,answer:'96',format:'denary',unit:'bytes',explanation:'4 × 24 = 96',hint:'Compare one unit first.',...sourceItem};
  if(skill===18)Object.assign(item,{
    prompt:'A sound clip lasts 2 ms and has two channels. Each channel is sampled at 8 kHz (8 samples per ms) using 8 bits per sample. How many bytes of uncompressed audio are needed for both channels in total?',
    answer:'32',
  });
  const topics=[];
  topics[Math.floor(skill/4)]={skills:[]};
  const items=[];
  items[index]=item;
  topics[Math.floor(skill/4)].skills[skill%4]={name:'Size',items};
  const api={skill,index,topics,initialWording,style,drafts,revisionId,add,button,cloud:{previewStudent},terms:(n,v)=>{n.textContent=v;},
    share:s=>shared.push(s),viewSubmissions:()=>views.push(true),
    suggest:guest?undefined:async(text,choice)=>{calls.push([text,choice]);return api.result;},result:true};
  window.StudioRemixView.edit(panel,api);
  const section=get('remix-suggestion'),form=all(panel).find(n=>n.tag==='form');
  const input=all(panel).find(n=>n.tag==='textarea');
  function open(){section.open=true;section.ontoggle();}
  function preview(text){
    if(!section.open)open();
    if(text!==undefined){input.value=text;input.oninput();}
    action('Preview wording').onclick();
  }
  function confirm(){
    const checkbox=all(panel).find(n=>n.type==='checkbox');
    checkbox.checked=true;checkbox.onchange();
  }
  const submit=()=>form.onsubmit({preventDefault(){}});
  return {api,item,section,form,input,get,action,preview,confirm,submit,shared,calls,views};
}

function tab(store=new Map(),crypto=require('node:crypto').webcrypto){
  const window={StudioCodes:{}};
  const sessionStorage={getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v),removeItem:k=>store.delete(k)};
  vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../deploy/vercel/studio-drafts.js'),'utf8'),
    {window,sessionStorage,crypto,TextEncoder});
  const editor=async({profile='first-profile',...props}={})=>{
    const drafts=window.StudioDrafts.drafts(profile);
    const f=fixture({...props,drafts});
    const context={skill:0,index:0,original:prompt,prior:props.initialWording,revisionId:props.revisionId};
    await drafts.wording(context)?.ready;
    return f;
  };
  return {...window.StudioDrafts,editor};
}

test('failed delivery survives a reload as editable wording with the chosen style but no consent',async()=>{
  const store=new Map(),a=await tab(store).editor({style:1});
  a.preview(revised);a.confirm();a.api.result=false;await a.submit();
  assert.equal(a.calls.length,1);
  assert.doesNotMatch([...store.keys()].join(),/first-profile|KiB/);
  assert.doesNotMatch([...store.values()].join(),/first-profile|How many more bytes/);
  const next=tab(store);
  assert.equal((await next.editor({profile:'second-profile'})).input.value,prompt);
  const b=await next.editor();
  assert.equal(b.input.value,revised);assert.equal(b.section.open,true);
  assert.equal(b.get('remix-proof').hidden,true);
  assert.equal(b.action('Step by step')['aria-pressed'],true);
  assert.equal(b.action('Send for teacher review'),undefined);
  b.preview();await b.submit();assert.deepEqual(b.calls,[]);
  assert.equal(b.action('Send for teacher review').disabled,true);
  b.confirm();await b.submit();
  assert.deepEqual(b.calls,[[revised,1]]);
  assert.equal((await tab(store).editor()).input.value,prompt);
});

test('a revision belongs to the original receipt and only the sent edit may be removed',async()=>{
  const store=new Map(),client=tab(store),id='a'.repeat(32);
  const revision={initialWording:revised,revisionId:id};
  const a=await client.editor(revision),text=revised.replace('extra','additional');
  a.preview(text);a.confirm();
  let deliver;
  a.api.result=new Promise(resolve=>{deliver=resolve;});
  const sending=a.submit();a.form.isConnected=false;
  assert.equal((await client.editor({...revision,revisionId:'b'.repeat(32)})).input.value,revised);
  assert.equal((await client.editor()).input.value,prompt);
  const b=await client.editor(revision);
  assert.equal(b.input.value,text);
  b.input.value=revised.replace('extra','further');b.input.oninput();
  deliver(true);await sending;
  const c=await tab(store).editor(revision);
  assert.equal(c.input.value,b.input.value);
  c.action('Discard draft').onclick();
  assert.equal(c.input.value,revised);
  assert.equal((await tab(store).editor(revision)).input.value,revised);
});

test('late reads, missing storage and sign-out preserve privacy and do not undo typing',async()=>{
  const store=new Map(),client=tab(store),ref={skill:0,index:0,original:prompt};
  const first=await client.editor();first.preview(revised);
  for(const other of [{skill:1},{index:1},{original:'Another question'}]){
    const entry=client.drafts('first-profile').wording({...ref,...other});
    await entry.ready;assert.equal(entry.value,null);
  }
  const next=tab(store),drafts=next.drafts('first-profile'),page=fixture({drafts});
  page.input.value='unfinished';page.input.oninput();
  await drafts.wording(ref).ready;
  assert.equal(page.input.value,'unfinished');
  assert.equal((await tab(store).editor()).input.value,'unfinished');
  next.clearWording();
  page.input.value=revised;page.input.oninput();
  assert.equal(store.size,0);
  assert.equal((await next.editor()).input.value,prompt);
  const memory=tab(store,null),a=await memory.editor();a.preview(revised);
  assert.match(a.get('remix-range').textContent,/Memory only/);
  assert.equal((await memory.editor()).input.value,revised);
  assert.equal((await tab(store).editor()).input.value,prompt);
});

test('custom preview checks the original answer and selected hint without sharing or saving',async()=>{
  const {get,preview,action,input,confirm,submit,shared,calls,views}=fixture({style:1});
  preview(revised);
  assert.equal(get('remix-auto').hidden,true);
  const proof=get('remix-proof');
  assert.equal(proof.children[0].children[1].textContent,revised);
  assert.match(proof.children[0].children[3].textContent,/Find the difference/);
  assert.match(get('remix-key').textContent,/96 bytes/);
  assert.equal(action('Send for teacher review').disabled,true);
  await submit();
  assert.deepEqual(calls,[]);
  confirm();
  action('Edit wording').onclick();
  assert.equal(input.value,revised);
  assert.equal(proof.hidden,true);
  await submit();
  assert.deepEqual(calls,[]);
  preview();
  confirm();
  await Promise.all([submit(),submit()]);
  assert.deepEqual(shared,[]);
  assert.deepEqual(calls,[[revised,1]]);
  assert.match(get('remix-status').textContent,/Sent for teacher review/);
  assert.equal(action('Send for teacher review'),undefined);
  action('My questions').onclick();
  assert.deepEqual(views,[true]);
});

test('a test student can preview and revise custom wording without a send control',async()=>{
  const {action,get,input,preview,submit,calls}=fixture({previewStudent:true});
  preview(revised);
  assert.match(get('remix-key').textContent,/96 bytes/);
  assert.ok(get('remix-proof').children.some(n=>n.textContent.includes('Test account')));
  assert.equal(action('Send for teacher review'),undefined);
  await submit();
  assert.deepEqual(calls,[]);
  action('Edit wording').onclick();
  assert.equal(input.value,revised);
});

test('a size rewrite keeps the requested unit and all raw bitmap conditions',async()=>{
  const file=fixture({index:9,sourceItem:{prompt:'A file contains 8192 bytes. Calculate its size in KiB.',
    unit:'KiB',answer:'8'}});
  file.preview('Convert 8192 kB to KiB.');
  assert.equal(file.get('remix-proof').hidden,true);
  file.preview('Convert 8192 bytes to KiB.');
  assert.equal(file.get('remix-proof').hidden,false);
  assert.match(file.get('remix-key').textContent,/8 KiB/);
  for(const [index,h,unit,answer] of [[16,4,'bits','64'],[20,6,'bytes','12']]){
    const given='A bitmap is 8 × '+h+' pixels at 2 bits per pixel. ';
    const condition=' Ignore metadata, padding and compression.';
    const original=given+'Calculate the size of the pixel data in '+unit+'.'+condition;
    const revised=given+'How many '+unit+' does the pixel data occupy?'+condition;
    const view=fixture({skill:14,index,sourceItem:{prompt:original,unit,answer}});
    for(const bad of [revised.replace(condition,''),revised.replace('2 bits per pixel','2 bytes per pixel'),
      revised.replace('many '+unit,unit==='bits'?'many bytes':'many bits')]){
      view.preview(bad);
      assert.equal(view.get('remix-proof').hidden,true);
      await view.submit();
      assert.deepEqual(view.calls,[]);
    }
    view.preview(revised);
    assert.equal(view.get('remix-proof').hidden,false);
    assert.ok(view.get('remix-key').textContent.endsWith(answer+' '+unit));
    view.confirm();await view.submit();
    assert.deepEqual(view.calls,[[revised,0]]);
  }
});

test('rewording cannot bypass privacy checks, omit givens or send a stale preview',async()=>{
  const {input,get,preview,submit,confirm,calls}=fixture();
  for(const text of ['','      ',prompt,prompt.toUpperCase().replace(' ','   '),revised+' name@example.com',
    revised.replace('4','8'),revised.replace('KiB','kB'),revised+'\nTry this.']){
    preview(text);
    assert.ok(get('remix-status').textContent,text);
    assert.equal(get('remix-proof').hidden,true);
    await submit();
  }
  preview(revised);confirm();
  input.value+=' Change after preview.';
  await submit();
  assert.match(get('remix-status').textContent,/Preview/);
  assert.deepEqual(calls,[]);
  const clip=fixture({skill:18});
  clip.preview(clip.item.prompt.replace('two channels','stereo sound'));
  assert.match(clip.get('remix-status').textContent,/two channels/);
  clip.preview(clip.item.prompt.replace('two channels','2 channels').replace('lasts','runs for'));
  assert.equal(clip.get('remix-proof').hidden,false);
});

test('a returned proposal opens for revision and an existing copy links to My questions',async()=>{
  for(const result of ['pending','approved']){
    const {api,section,input,preview,action,get,confirm,submit,views}=fixture({initialWording:revised});
    assert.equal(section.open,true);
    assert.equal(input.value,revised);
    preview();
    assert.match(get('remix-status').textContent,/Revise/);
    preview(revised.replace('extra','additional'));
    confirm();api.result=result;await submit();
    assert.match(get('remix-status').textContent,result==='approved'?/already approved/:/already waiting/);
    action('My questions').onclick();
    assert.equal(views.length,1);
  }
});

test('an unsuccessful send retains the draft and retries only at the author’s request',async()=>{
  const {api,preview,confirm,get,submit,action,calls}=fixture();
  preview(revised);confirm();api.result=false;
  await submit();
  assert.match(get('remix-status').textContent,/still here/);
  assert.equal(action('Send for teacher review').disabled,false);
  assert.equal(calls.length,1);
  api.result=true;
  await submit();
  assert.equal(calls.length,2);
  assert.match(get('remix-status').textContent,/Sent for teacher review/);
});

test('automatic templates keep their single-step preview, including for guests',()=>{
  for(const guest of [true,false]){
    const {action,shared,section}=fixture({guest});
    assert.equal(!!section,!guest);
    action('Preview changes').onclick();
    action('Step by step').onclick();
    action('Preview changes').onclick();
    assert.deepEqual(shared,[0,1]);
  }
});
