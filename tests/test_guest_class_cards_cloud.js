'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const vm=require('node:vm');

const script=readFileSync(join(__dirname,'../deploy/vercel/cloud.js'),'utf8');
const path='/g12Weeks/library/collections/pr1';
const revision='abf8e9ca58bef80c00f84fd4df0fce710627b566';
const stamp='2026-12-23T05:10:04.012345Z',later='2026-12-23T05:10:04.012346Z';
const card={id:'p3-13-01',topic:'13.1 · Example',front:'Fixture prompt',back:'Two lines\nwith "quotes".'};
const str=stringValue=>({stringValue});
const selection=(cards=[card])=>({updateTime:stamp,fields:{revision:str(revision),
  cards:str(JSON.stringify(cards)),published:{timestampValue:stamp}}});
const plain=x=>JSON.parse(JSON.stringify(x));

async function fixture(role='student',course='g12'){
  const replies=[],calls=[],code='CS-AAAA0000',uid='mock-user';
  const window={PaperCardPack:{async validate(rows){
    for(const row of rows)if(JSON.stringify(card)!==JSON.stringify(row))throw Error('Mismatch');
    return rows;
  }}};
  async function fetch(url,options){
    const reply=(data,status=200)=>({ok:status===200,status,json:async()=>data});
    if(url.includes('accounts:signInWithPassword?'))return reply({localId:uid,idToken:'mock-token'});
    if(url.split('?')[0].endsWith('/members/'+uid))return reply({fields:{role:str(role),course:str(course),code:str(code)}});
    assert.equal(options.headers.Authorization,'Bearer mock-token');
    calls.push({path:url.split('/documents').at(-1),method:options.method,body:options.body&&JSON.parse(options.body)});
    assert.ok(replies.length,'Unexpected request');
    const data=await replies.shift();
    return data.http?reply({error:{status:data.reason}},data.http):reply(data);
  }
  vm.runInNewContext(script,{window,fetch,location:{href:'https://example.invalid/'},URL,
    AbortController,setTimeout,clearTimeout,sessionStorage:{removeItem(){}}});
  const api=window.ClassCloud;
  if(role)await api[role+'Login'](code,'test');
  return {api,window,replies,calls};
}

test('only G12 and teachers can open the exact selection and students cannot publish',async()=>{
  for(const role of [null,'student']){
    const {api,calls}=await fixture(role,'g11');
    await assert.rejects(api.paperCards());
    await assert.rejects(api.publishPaperCards([],null));
    assert.equal(calls.length,0);
  }
  const {api,calls,replies}=await fixture();
  await assert.rejects(api.publishPaperCards([card],null));
  replies.push({http:404},selection(),{http:403});
  assert.deepEqual(plain(await api.paperCards()),{cards:[],stamp:null});
  assert.deepEqual(plain(await api.paperCards()),{cards:[card],stamp});
  await assert.rejects(api.paperCards(),{status:403});
  assert.deepEqual(calls,Array(3).fill({path,method:'GET',body:undefined}));
});

test('first publication and withdrawal are compare-and-set replacements with no owner or review data',async()=>{
  const {api,calls,replies}=await fixture('teacher','g11');
  replies.push({http:404},{writeResults:[{updateTime:stamp}]},{writeResults:[{updateTime:later}]});
  const empty=await api.paperCards();
  const saved=await api.publishPaperCards([card],empty.stamp);
  assert.deepEqual(plain(saved),{cards:[card],stamp});
  assert.deepEqual(plain(await api.publishPaperCards([],saved.stamp)),{cards:[],stamp:later});
  for(const [i,rows] of [[1,[card]],[2,[]]]){
    const call=calls[i];
    assert.equal(call.path,':commit');
    assert.equal(call.method,'POST');
    assert.equal(call.body.writes.length,1);
    const [write]=call.body.writes;
    assert.ok(write.update.name.endsWith('/documents'+path));
    assert.deepEqual(write.update.fields,{revision:str(revision),cards:str(JSON.stringify(rows))});
    assert.deepEqual(write.currentDocument,i===1?{exists:false}:{updateTime:stamp});
    assert.deepEqual(write.updateTransforms,[{fieldPath:'published',setToServerValue:'REQUEST_TIME'}]);
    assert.ok(!JSON.stringify(call.body).includes('mock-user'));
  }
});

test('stale publications never retry unconditionally',async()=>{
  const {api,calls,replies}=await fixture('teacher');
  replies.push({http:409},{http:400,reason:'FAILED_PRECONDITION'},{http:403});
  await assert.rejects(api.publishPaperCards([card],null),{code:'conflict'});
  await assert.rejects(api.publishPaperCards([],stamp),{code:'conflict'});
  await assert.rejects(api.publishPaperCards([],stamp),{status:403});
  assert.equal(calls.length,3);
});

test('reject invalid revisions, malformed lists, extra fields and changed text on both paths',async()=>{
  const {api,calls,replies,window}=await fixture('teacher');
  const invalid={code:'invalid'};
  const bad=[null,{},[card,card],[{...card,note:'private'}],[{...card,front:'modified'}],
    [{...card,topic:'14.1'}],[{...card,id:'not-a-card'}],[{...card,back:'x'.repeat(3001)}]];
  for(const cards of bad)await assert.rejects(api.publishPaperCards(cards,null),invalid);
  for(const stale of [undefined,0,'','bad'])await assert.rejects(api.publishPaperCards([],stale),invalid);
  assert.equal(calls.length,0);
  for(const document of [...bad.map(selection),...[
    {revision:str('stale')},{cards:str('[')},{owner:str('private')},{published:{}}].map(fields=>
      ({updateTime:stamp,fields:{...selection().fields,...fields}}))]){
    replies.push(document);
    await assert.rejects(api.paperCards(),invalid);
  }
  delete window.PaperCardPack;
  replies.push(selection());
  await assert.rejects(api.paperCards(),invalid);
  await assert.rejects(api.publishPaperCards([],stamp),invalid);
});

test('a changed session cannot finish opening or publishing a previous selection',async()=>{
  for(const action of ['read','publish']){
    const {api,calls,replies,window}=await fixture('teacher');
    window.PaperCardPack.validate=async rows=>{api.logout();return rows;};
    if(action==='read')replies.push(selection());
    await assert.rejects(action==='read'?api.paperCards():api.publishPaperCards([card],stamp),/Signed out/);
    assert.ok(calls.every(c=>c.method==='GET'));
  }
  const {api,replies}=await fixture();
  replies.push(Promise.resolve().then(()=>{api.logout();return {http:404};}));
  await assert.rejects(api.paperCards(),/Signed out/);
});
