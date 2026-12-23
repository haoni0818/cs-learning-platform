'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const vm=require('node:vm');
const client=readFileSync(join(__dirname,'../deploy/vercel/cloud.js'),'utf8');
const uid='fixture',code='CS-AAAAAAAA',path='/g12Weeks/library/';
const stamp='2026-12-24T02:03:04.000Z';
const str=stringValue=>({stringValue});
const answers={book:'first',log:'second',clauses:'third',rules:'fourth',trace:'fifth',program:'sixth'};
const fields={uid:str(uid),version:{integerValue:'1'},answers:{mapValue:{fields:
  Object.fromEntries(Object.entries(answers).map(([k,v])=>[k,str(v)]))}},received:{timestampValue:stamp}};
async function fixture(course='g12',role='student'){
  const replies=[],calls=[],window={G12Week:{items:Object.keys(answers).map(id=>({id}))}};
  async function fetch(url,options){
    const reply=(data,status=200)=>({ok:status===200,status,json:async()=>data});
    if(url.includes('accounts:signInWithPassword?'))return reply({localId:uid,idToken:'fixture'});
    if(url.endsWith('/members/'+uid))return reply({fields:{role:str(role),code:str(code),course:str(course)}});
    calls.push({url:url.split('/documents').at(-1),body:options.body&&JSON.parse(options.body)});
    if(!replies.length)throw Error('Unexpected call');
    const data=replies.shift();
    return typeof data==='number'?reply({},data):reply(data);
  }
  vm.runInNewContext(client,{window,fetch,location:{href:'https://example.invalid/'},URL,AbortController,
    setTimeout,clearTimeout,sessionStorage:{removeItem(){}}});
  const api=window.ClassCloud;
  await api[role+'Login'](code,'fixture');
  return {api,calls,replies};
}
test('course membership selects the homework, independently of the chapter',async()=>{
  const {api,calls}=await fixture('g11');
  assert.equal(api.g12,false);
  assert.throws(()=>api.g12Work());
  assert.equal(calls.length,0);
});
test('submission consumes exactly the saved draft and reconciles a lost receipt',async()=>{
  const {api,calls,replies}=await fixture();
  const session=api.g12Work();
  replies.push({writeResults:[{updateTime:stamp}]},503,{fields,updateTime:stamp});
  const saved=await session.save(1,answers,null);
  const receipt=await session.submit(1,answers,saved);
  const [write,remove]=calls[1].body.writes;
  assert.deepEqual(calls[0].body.writes[0].currentDocument,{exists:false});
  assert.equal(write.currentDocument.exists,false);
  assert.deepEqual(write.update.fields.answers,fields.answers);
  assert.equal(write.updateTransforms[0].setToServerValue,'REQUEST_TIME');
  assert.equal(remove.currentDocument.updateTime,stamp);
  assert.ok(remove.delete.endsWith(path+'drafts/'+uid));
  assert.equal(calls[2].url,path+'versions/'+uid+'_1');
  assert.equal(receipt.received,stamp);
  replies.push(409,{fields,updateTime:stamp});
  await assert.rejects(session.submit(1,{...answers,book:'different'},saved),{code:'conflict'});
});
test('a draft changed on another device requires comparison before overwrite',async()=>{
  const {api,replies}=await fixture();
  replies.push(409,{fields,updateTime:stamp});
  await assert.rejects(api.g12Work().save(1,{...answers,book:'other'},null),{code:'conflict'});
});
const marks=Object.fromEntries(Object.keys(answers).map(k=>[k,k==='book'?2:5]));
const returned={fields:{version:{integerValue:'1'},comment:str('Check the constructor.'),
  marks:{mapValue:{fields:Object.fromEntries(Object.entries(marks).map(([k,v])=>[k,{integerValue:String(v)}]))}},
  notes:{mapValue:{fields:{book:str('Store each title on its book.')}}}},updateTime:stamp};
test('Today and Mistakes share a masked lookup and separate pending versions from previous marks',async()=>{
  const {api,calls,replies}=await fixture();
  const receipt=n=>({fields:{version:{integerValue:String(n)},received:fields.received}});
  replies.push(404,receipt(1),receipt(2),404,404,{...returned,updateTime:'2026-12-23T16:01:00Z'});
  const [today,book]=await Promise.all([api.g12Work().overview(),api.g12Work().overview()]);
  assert.equal(today,book);
  assert.equal(today.version,2);
  assert.equal(today.graded,1);
  assert.equal(today.returnedDay,Date.UTC(2026,11,24)/86400000);
  assert.equal(today.marks.book,2);
  assert.equal(calls.length,6);
  assert.equal(JSON.stringify(today).includes('constructor'),false);
  for(const {url} of calls){
    const mask=new URL(url,'https://example.invalid').searchParams.getAll('mask.fieldPaths');
    assert.deepEqual(mask,url.includes('/feedback/')?['version','marks']:
      url.includes('/drafts/')?['version']:['version','received']);
  }
});
test('an overview error is retryable and a full return includes only saved notes',async()=>{
  const {api,replies}=await fixture();
  const session=api.g12Work();
  replies.push(503,404);
  await assert.rejects(session.overview());
  replies.push(404,404);
  assert.equal((await session.overview()).version,0);
  replies.push({fields},404,404,returned);
  const {versions}=await session.load();
  assert.deepEqual(Object.keys(versions[0].feedback.notes),['book']);
  assert.equal(versions[0].feedback.notes.book,'Store each title on its book.');
});
test('teacher roster excludes G11 and reads submissions without reading student drafts',async()=>{
  const {api,calls,replies}=await fixture('g11','teacher');
  const member=(name,course)=>({name,fields:{role:str('student'),code:str(code),course:str(course)}});
  replies.push({documents:[member('members/another','g11'),member('members/'+uid,'g12')]},
    {documents:[{name:'versions/'+uid+'_1',fields,updateTime:stamp}]},{});
  const roster=await api.g12Roster();
  assert.equal(roster.length,1);
  assert.equal(roster[0].versions[0].answers.log,answers.log);
  assert.equal(calls.some(c=>c.url.includes('/drafts')),false);
  replies.push(409);
  await assert.rejects(api.g12Mark(code,1,{},'',stamp),{code:'conflict'});
  assert.equal(calls.at(-1).body.writes[0].currentDocument.updateTime,stamp);
  replies.push({writeResults:[{updateTime:stamp}]});
  const note={book:'Keep each title private.'};
  const saved=await api.g12Mark(code,1,marks,'Try again',null,note);
  const write=calls.at(-1).body.writes[0];
  assert.equal(write.currentDocument.exists,false);
  assert.deepEqual(write.update.fields.notes.mapValue.fields,{book:str(note.book)});
  assert.equal(saved.notes.book,note.book);
  replies.push({writeResults:[{updateTime:stamp}]});
  await api.g12Mark(code,1,marks,'Try again',stamp,{});
  assert.equal(Object.hasOwn(calls.at(-1).body.writes[0].update.fields,'notes'),false);
});
