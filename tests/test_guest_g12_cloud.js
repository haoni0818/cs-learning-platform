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
async function fixture(course='g12',role='student',query='',preview=false){
  const replies=[],calls=[],window={G12Week:{items:Object.keys(answers).map(id=>({id}))}};
  async function fetch(url,options){
    const reply=(data,status=200)=>({ok:status===200,status,json:async()=>data});
    if(url.includes('accounts:signInWithPassword?'))return reply({localId:uid,idToken:'fixture'});
    if(url.split('?')[0].endsWith('/members/'+uid))return reply({fields:{role:str(role),code:str(code),course:str(course),preview:{booleanValue:preview}}});
    calls.push({url:url.split('/documents').at(-1),body:options.body&&JSON.parse(options.body)});
    if(!replies.length)throw Error('Unexpected call');
    const data=replies.shift();
    return typeof data==='number'?reply({},data):reply(data);
  }
  vm.runInNewContext(client,{window,fetch,location:{href:'https://example.invalid/'+query},URL,AbortController,
    setTimeout,clearTimeout,sessionStorage:{removeItem(){}}});
  const api=window.ClassCloud;
  await api[role+'Login'](code,'fixture');
  return {api,calls,replies};
}
test('only teachers can opt into a roster that includes test work',async()=>{
  const testStudent={name:'members/'+uid,fields:{role:str('student'),course:str('g12'),code:str(code),preview:{booleanValue:true}}};
  const enrolled={name:'members/regular',fields:{role:str('student'),course:str('g12'),code:str('CS-BBBBBBBB')}};
  for(const show of [false,true]){
    const {api,calls,replies}=await fixture('g11','teacher',show?'?includeTest=1':'');
    replies.push({documents:[enrolled,testStudent]},{documents:[{name:'versions/'+uid+'_1',fields,updateTime:stamp}]},{},{});
    const rows=await api.g12Roster();
    assert.equal(api.includesTest,show);
    assert.equal(rows.length,show?2:1);
    assert.equal(rows.filter(row=>row.versions.length).length,show?1:0);
    if(!show)assert.match(calls[0].url,/mask.fieldPaths=preview/);
  }
  const {api}=await fixture('g12','student','?includeTest=1',true);
  assert.equal(api.includesTest,false);
  assert.equal(api.previewStudent,true);
  await assert.rejects(api.g12Roster());
});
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
    {documents:[{name:'versions/'+uid+'_1',fields,updateTime:stamp}]},{},{});
  const roster=await api.g12Roster();
  assert.equal(roster.length,1);
  assert.equal(roster[0].versions[0].answers.log,answers.log);
  assert.equal(calls.some(c=>c.url.includes('/drafts')),false);
  replies.push(409);
  await assert.rejects(api.g12Mark(code,1,marks,'',stamp),{code:'conflict'});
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

test('private G12 marking drafts keep explicit zeroes and stay separate from complete returns',async()=>{
  const {api,calls,replies}=await fixture('g11','teacher');
  const version={name:'versions/'+uid+'_1',fields,updateTime:stamp};
  const member={name:'members/'+uid,fields:{role:str('student'),code:str(code),course:str('g12')}};
  const roster=async (feedback,drafts)=>{
    replies.push({documents:[member]},{documents:[version]},{documents:feedback},{documents:drafts});
    return (await api.g12Roster())[0].versions[0];
  };
  assert.equal((await roster([],[])).markingDraft,null);
  assert.ok(calls.at(-1).url.startsWith(path+'markingDrafts?'));
  const save=api.g12SaveMarkingDraft;
  const partial={book:0,rules:4},notes={trace:'Check the second load.'};
  await assert.rejects(api.g12Mark(code,1,partial,'',null),/Check marks/);
  await assert.rejects(save(code,1,{book:6},'',null),/Check marks/);
  await assert.rejects(save(code,1,{},'',null,{extra:'text'}),/Check marks/);
  assert.equal(calls.length,4);
  replies.push({writeResults:[{updateTime:stamp}]});
  const saved=await save(code,1,partial,'To review',null,notes);
  const [write]=calls.at(-1).body.writes;
  assert.equal(write.currentDocument.exists,false);
  assert.ok(write.update.name.endsWith(path+'markingDrafts/'+uid+'_1'));
  assert.deepEqual(write.update.fields.marks.mapValue.fields,{book:{integerValue:'0'},rules:{integerValue:'4'}});
  assert.equal(Object.hasOwn(write.update.fields,'answers'),false);
  const persisted={...write.update,updateTime:stamp};
  const noteOnly={...persisted,fields:{...persisted.fields,marks:{mapValue:{}}}};
  assert.equal(Object.keys((await roster([],[noteOnly])).markingDraft.marks).length,0);
  const resumed=await roster([],[persisted]);
  assert.equal(resumed.feedback,null);
  assert.deepEqual(JSON.parse(JSON.stringify(resumed.markingDraft)),{marks:partial,notes,comment:'To review',stamp});
  replies.push(409);
  await assert.rejects(save(code,1,{book:2},'',stamp),{code:'conflict'});
  assert.equal(calls.at(-1).body.writes[0].currentDocument.updateTime,stamp);
  replies.push(503,persisted);
  const recovered=await save(code,1,partial,'To review',null,notes);
  assert.equal(recovered.stamp,saved.stamp);
  assert.equal(calls.at(-1).url,path+'markingDrafts/'+uid+'_1');
  replies.push(403);
  await assert.rejects(api.g12Mark(code,1,marks,'',null),{code:'conflict'});
  replies.push({writeResults:[{updateTime:stamp},{}]});
  await api.g12Mark(code,1,marks,'Final',null,{},stamp);
  const [publish,consume]=calls.at(-1).body.writes;
  assert.equal(publish.currentDocument.exists,false);
  assert.ok(publish.update.name.endsWith(path+'feedback/'+uid+'_1'));
  assert.deepEqual(consume,{delete:write.update.name,currentDocument:{updateTime:stamp}});
  const returnedVersion=await roster([{...publish.update,updateTime:stamp}],[persisted]);
  assert.equal(returnedVersion.markingDraft,null);
  assert.equal(returnedVersion.feedback.comment,'Final');
});

test('students cannot open the private review channel from a browser session',async()=>{
  const {api,calls}=await fixture();
  await assert.rejects(api.g12Roster());
  await assert.rejects(api.g12SaveMarkingDraft(code,1,{},'',null));
  assert.equal(calls.length,0);
});
