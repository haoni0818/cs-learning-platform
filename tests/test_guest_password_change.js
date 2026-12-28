'use strict';

const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const path=require('node:path');
const test=require('node:test');
const vm=require('node:vm');
const script=readFileSync(path.join(__dirname,'../deploy/vercel/cloud.js'),'utf8');
const code='CS-'+'A'.repeat(8);
const oldSecret='mock previous',newSecret='mock replacement';
const reply=(label,uid='fixture')=>({localId:uid,idToken:label,refreshToken:label+'-renewal'});
const error=(status,message)=>({status,data:{error:{message,status:'INVALID_ARGUMENT'}}});
const denied=kind=>e=>e.code===kind&&!e.message.includes(oldSecret)&&!e.message.includes(newSecret);

// No requests leave this mock. Use a controllable clock and a fresh global
// scope on reload so only the tab storage can survive across page loads.
function fixture(){
  const tab=new Map(),queue=[],calls=[];
  let now=5000,failWrites=false;
  const sessionStorage={
    getItem:key=>tab.get(key)??null,
    removeItem:key=>tab.delete(key),
    setItem(key,value){
      if(failWrites)throw Error('quota');
      tab.set(key,value);
    }
  };
  const fetch=async(url,opts)=>{
    const target=new URL(url);
    const body=opts.body&&JSON.parse(opts.body);
    assert.equal(opts.redirect,'error');
    assert.equal(opts.credentials,'omit');
    assert.equal(opts.referrerPolicy,'no-referrer');
    calls.push({path:target.pathname.split('/documents').at(-1),token:opts.headers.Authorization,body});
    assert(queue.length);
    const res=await queue.shift();
    if(res instanceof Error)throw res;
    return {ok:!res.status,status:res.status||200,json:async()=>res.data??res};
  };
  function load(){
    const window={};
    vm.runInNewContext(script,{window,fetch,URL,location:{href:'https://example.invalid/'},sessionStorage,
      Date:{now:()=>now},AbortController,setTimeout,clearTimeout});
    return window.ClassCloud;
  }
  const api=load();
  async function signIn(role='student'){
    queue.push(reply('initial'),{fields:{code:{stringValue:code},role:{stringValue:role}}});
    await api[role+'Login'](code,oldSecret);
    calls.length=0;
  }
  return {api,load,queue,calls,signIn,advance:ms=>{now+=ms;},failWrites:()=>{failWrites=true;},
    stored:()=>[...tab.values()].map(JSON.parse)};
}

test('only student preferences use the server time and duplicate dismissals are harmless',async()=>{
  const {api,queue,calls,signIn,stored}=fixture();
  for(const f of [api.passwordPromptNeeded,api.dismissPasswordPrompt,()=>api.changePassword(null,newSecret)])
    await assert.rejects(f());
  assert.equal(calls.length,0);
  await signIn();
  queue.push(error(404),{},error(409),{fields:{offered:{timestampValue:'2026-12-22T00:00:00Z'}}},{});
  assert.equal(await api.passwordPromptNeeded(),true);
  assert.equal(await api.dismissPasswordPrompt(),true);
  assert.equal(await api.dismissPasswordPrompt(),true);
  assert.equal(await api.passwordPromptNeeded(),false);
  assert.equal(calls[0].path,'/studentPreferences/fixture');
  const write=calls[1].body.writes[0];
  assert.deepEqual(write,{
    update:{name:'projects/__PUBLIC_PROJECT__/databases/(default)/documents/studentPreferences/fixture',fields:{}},
    currentDocument:{exists:false},updateTransforms:[{fieldPath:'offered',setToServerValue:'REQUEST_TIME'}]
  });
  assert.deepEqual(calls[2].body,calls[1].body);
  assert.deepEqual(stored(),[]);
  await signIn('teacher');
  for(const f of [api.passwordPromptNeeded,api.dismissPasswordPrompt,()=>api.changePassword(oldSecret,newSecret)])
    await assert.rejects(f());
  assert.equal(calls.length,0);
});

test('changing a test password preserves the preview flag across reloads',async()=>{
  const {api,queue,calls,load}=fixture();
  queue.push(reply('initial'),{fields:{code:{stringValue:code},role:{stringValue:'student'},preview:{booleanValue:true}}},reply('new'));
  await api.studentLogin(code,oldSecret);
  await api.changePassword(null,newSecret);
  assert.equal(api.previewStudent,true);
  api.persist();
  const next=load();
  assert.equal(next.resume(),code);
  assert.equal(next.previewStudent,true);
  await assert.rejects(next.vote('a'.repeat(32),3),/Test accounts/);
  assert.equal(calls.length,3);
});

test('fresh login replaces tokens in memory, without consuming the guest import window or saving secrets',async()=>{
  const {api,queue,calls,signIn,stored}=fixture();
  await signIn();
  for(const bad of ['short',' '.repeat(9),'x'.repeat(129),null]){
    await assert.rejects(api.changePassword(null,bad),denied('policy'));
  }
  assert.equal(calls.length,0);
  queue.push(reply('new'),error(404));
  assert.equal(await api.changePassword(null,newSecret),true);
  assert.equal(calls[0].path,'/v1/accounts:update');
  assert.deepEqual(calls[0].body,{idToken:'initial',password:newSecret,returnSecureToken:true});
  assert.equal(await api.snapshot(),null);
  assert.equal(calls[1].token,'Bearer new');
  await assert.rejects(api.changePassword(null,oldSecret),denied('reauth'));
  assert.deepEqual(stored(),[]);
  api.persist();
  const [saved]=stored();
  assert.equal(saved.token,'new');assert.equal(saved.refresh,'new-renewal');
  assert(![newSecret,oldSecret].some(s=>JSON.stringify(saved).includes(s)));
});

test('persisted and restored sessions require the current password and the same verified UID',async()=>{
  const {api,load,queue,calls,signIn,stored}=fixture();
  await signIn();api.persist();
  const before=stored();
  await assert.rejects(api.changePassword(null,newSecret),denied('reauth'));
  const restored=load();
  assert.equal(restored.resume(),code);
  await assert.rejects(restored.changePassword(null,newSecret),denied('reauth'));
  await assert.rejects(restored.changePassword(oldSecret,oldSecret),denied('policy'));
  assert.equal(calls.length,0);
  queue.push(error(400,'INVALID_LOGIN_CREDENTIALS'),reply('other','mismatched'));
  await assert.rejects(restored.changePassword(oldSecret,newSecret),denied('current'));
  await assert.rejects(restored.changePassword(oldSecret,newSecret),denied('reauth'));
  assert(calls.every(r=>r.path==='/v1/accounts:signInWithPassword'));
  assert.deepEqual(stored(),before);
  queue.push(reply('verified'),reply('replacement'),error(404));
  assert.equal(await restored.changePassword(oldSecret,newSecret),true);
  assert.deepEqual(calls[2].body,{email:code.toLowerCase()+'@class.invalid',password:oldSecret,returnSecureToken:true});
  assert.deepEqual(calls[3].body,{idToken:'verified',password:newSecret,returnSecureToken:true});
  const [saved]=stored();
  assert.equal(saved.token,'replacement');assert.equal(saved.refresh,'replacement-renewal');
  assert.equal(saved.until,before[0].until);
  assert(![newSecret,oldSecret].some(s=>JSON.stringify(saved).includes(s)));
  const again=load();assert.equal(again.resume(),code);
  await again.snapshot();
  assert.equal(calls.at(-1).token,'Bearer replacement');
});

test('failed Auth requests use fixed messages and never automatically repeat an uncertain update',async()=>{
  const {api,queue,calls,signIn,advance}=fixture();
  await signIn();
  queue.push(error(400,'WEAK_PASSWORD : '+newSecret),new Error(newSecret));
  await assert.rejects(api.changePassword(null,newSecret),denied('policy'));
  await assert.rejects(api.changePassword(null,newSecret),denied('uncertain'));
  await assert.rejects(api.changePassword(null,newSecret),denied('reauth'));
  assert.equal(calls.length,2);
  queue.push(new Error(oldSecret));
  await assert.rejects(api.changePassword(oldSecret,newSecret),denied('network'));
  await signIn();advance(301000);
  await assert.rejects(api.changePassword(null,newSecret),denied('reauth'));
  assert.equal(calls.length,0);
  await signIn();
  queue.push(error(400,'CREDENTIAL_TOO_OLD_LOGIN_AGAIN'));
  await assert.rejects(api.changePassword(null,newSecret),denied('reauth'));
});

test('a duplicate change, logout or storage failure cannot restore stale credentials',async()=>{
  const {api,queue,signIn,stored,failWrites}=fixture();
  await signIn();
  let resolve;
  queue.push(new Promise(r=>{resolve=r;}));
  const first=api.changePassword(null,newSecret);
  await assert.rejects(api.changePassword(null,newSecret),denied('busy'));
  api.logout();
  resolve(reply('late'));
  await assert.rejects(first,denied('changed'));
  assert.equal(api.code,undefined);assert.deepEqual(stored(),[]);
  await signIn();api.persist();failWrites();
  queue.push(reply('verified'),reply('replacement'));
  await assert.rejects(api.changePassword(oldSecret,newSecret),denied('changed'));
  assert.deepEqual(stored(),[]);
});

test('a delayed token renewal cannot overwrite a newer password change',async()=>{
  const {api,queue,signIn,advance,stored}=fixture();
  await signIn();api.persist();advance(3400000);
  let resolve;
  queue.push(new Promise(r=>{resolve=r;}),reply('verified'),reply('replacement'));
  const stale=api.snapshot();
  await api.changePassword(oldSecret,newSecret);
  resolve({user_id:'fixture',id_token:'late',refresh_token:'outdated'});
  await assert.rejects(stale,/sign in again/i);
  assert.equal(stored()[0].token,'replacement');
});
