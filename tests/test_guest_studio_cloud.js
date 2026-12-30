'use strict';

// Exercise the browser REST contract against scripted responses. No SDK,
// project configuration, real network, customer data or saved session.
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const path=require('node:path');
const test=require('node:test');
const vm=require('node:vm');
const client=readFileSync(path.join(__dirname,'../deploy/vercel/cloud.js'),'utf8');
const root='projects/__PUBLIC_PROJECT__/databases/(default)/documents';
const first='a'.repeat(32),second='b'.repeat(32);
const recipe='2/2/3/0',wording='Convert the byte to a denary number.';
const stamp='2026-12-22T08:30:00.123456Z';
const received='2026-12-22T08:30:00.123Z';
const str=stringValue=>({stringValue}),num=n=>({integerValue:String(n)});
const serverTime=fieldPath=>[{fieldPath,setToServerValue:'REQUEST_TIME'}];
const draft={id:first,recipe,wording,state:'pending',received,stamp,ratings:[]};
function submitted(id=first,when=received){
  return {name:root+'/studioSubmissions/'+id,updateTime:stamp,fields:{
    owner:str('hidden-author'),recipe:str(recipe),wording:str(wording),state:str('pending'),received:{timestampValue:when}
  }};
}
function fixture(){
  const window={},calls=[],queue=[];
  const uid='fixture-user',code='CS-'+'A'.repeat(8);
  async function fetch(url,options){
    const {method,headers,body}=options;
    const input=body&&JSON.parse(body);
    const reply=(value,status=200)=>({ok:status===200,status,json:async()=>value});
    if(url.includes('accounts:signInWithPassword?')){
      return reply({localId:uid,idToken:'session',refreshToken:'refresh'});
    }
    assert.equal(headers.Authorization,'Bearer session');
    assert.equal(options.referrerPolicy,'no-referrer');
    assert.equal(options.credentials,'omit');
    assert.equal(options.cache,'no-store');
    const endpoint='https://firestore.googleapis.com/v1/'+root;
    assert(url.startsWith(endpoint));
    calls.push({path:url.slice(endpoint.length),method,body:input});
    assert(queue.length,'unexpected network request');
    const {response,status}=queue.shift();
    return reply(await response,status);
  }
  const context={window,fetch,location:{href:'https://example.invalid/'},URL,AbortController,setTimeout,clearTimeout,
    sessionStorage:{removeItem(){}},crypto:{getRandomValues:bytes=>bytes.fill(170)}};
  vm.runInNewContext(client,context);
  const cloud=window.ClassCloud;
  function enqueue(response,status=200){queue.push({response,status});}
  async function login(role,course,preview=false){
    const fields={role:str(role),code:str(code)};
    if(course)fields.course=str(course);
    if(preview)fields.preview={booleanValue:true};
    enqueue({fields});
    await cloud[role+'Login'](code,'mock');
    calls.length=0;
  }
  return {cloud,login,calls,enqueue,uid};
}
const plain=value=>JSON.parse(JSON.stringify(value));

test('Studio requests require the correct role and reject malformed identifiers before any request',async()=>{
  const {cloud,login,calls}=fixture();
  const student=[()=>cloud.propose(recipe),()=>cloud.myProposals(),()=>cloud.proposalStatus(first),()=>cloud.vote(first,3)];
  const teacher=[()=>cloud.reviewQueue(),()=>cloud.decide(draft,'approved')];
  for(const fn of [...student,...teacher,()=>cloud.classQuestions()])await assert.rejects(fn,/Sign in/);
  assert.equal(calls.length,0);
  await login('student');
  for(const fn of teacher)await assert.rejects(fn,/Sign in/);
  for(const bad of [first+'/x',first.toUpperCase(),'1','',null]){
    await assert.rejects(cloud.proposalStatus(bad));
    await assert.rejects(cloud.vote(bad,1));
  }
  for(const stars of [0,6,3.5,'4',null])await assert.rejects(cloud.vote(first,stars));
  assert.equal(calls.length,0);
  await login('teacher');
  for(const fn of student)await assert.rejects(fn,/Sign in/);
  for(const [state,action] of [['pending','withdrawn'],['approved','declined'],['declined','approved'],['withdrawn','approved']]){
    await assert.rejects(cloud.decide({...draft,state},action));
  }
  assert.equal(calls.length,0);
});

test('G12 students cannot read, publish or vote in G11 Studio, even with an otherwise valid request',async()=>{
  const {cloud,login,calls}=fixture();
  await login('student','g12');
  assert.equal(cloud.g12,true);
  for(const fn of [()=>cloud.propose(recipe,wording),()=>cloud.proposalStatus(first),
    ()=>cloud.myProposals(),()=>cloud.myProposals({includeWording:true}),()=>cloud.classQuestions(),
    ()=>cloud.vote(first,5)])await assert.rejects(fn,/G11/);
  for(const fn of [()=>cloud.reviewQueue(),()=>cloud.decide(draft,'approved')])await assert.rejects(fn,/Sign in/);
  assert.deepEqual(calls,[]);
});

test('test accounts can read their class questions but cannot contribute to live queues or ratings',async()=>{
  const {cloud,login,calls,enqueue}=fixture();
  for(const course of ['g12','g11']){
    await login('student',course,true);
    assert.equal(cloud.previewStudent,true);
    await assert.rejects(cloud.rate(second,'daily',1,'Preview'),/Test accounts/);
    for(const op of [()=>cloud.propose(recipe,wording),()=>cloud.propose(recipe),()=>cloud.vote(first,5)]){
      await assert.rejects(op,course==='g12'?/G11/:/Test accounts/);
    }
    assert.deepEqual(calls,[]);
  }
  const doc=submitted();
  doc.fields.published={timestampValue:received};
  enqueue({documents:[doc]});
  assert.equal((await cloud.classQuestions())[0].wording,wording);
  assert.equal(calls.length,1);
  await login('student','g11');
  assert.equal(cloud.previewStudent,false);
  enqueue({});
  assert.equal(await cloud.propose(recipe),first);
});

test('the two bounded recipe versions allow a rewritten question only for a remix',async()=>{
  const {cloud,login,calls}=fixture();
  await login('student');
  for(const id of ['1/0/0/0/0','1/5/31/31/67108863','2/0/0/0','2/23/15/1'])assert(cloud.validProposal(id));
  for(let skill=0;skill<24;skill++){
    const size=({0:13,1:20,2:20,3:24,5:20,6:24,14:24,16:9}[skill]??16);
    for(let i=0;i<=24;i++)assert.equal(cloud.validProposal('2/'+skill+'/'+i+'/1'),i<size);
  }
  for(const id of ['1/6/0/0/0','1/0/32/0/0','1/0/0/32/0','1/0/0/0/67108864','2/0/0/2','2/24/15/1',
    '2/12/16/0','2/0/00/0',recipe+'/0',recipe+'\n',null,{}])await assert.rejects(cloud.propose(id));
  await assert.rejects(cloud.propose('1/0/0/0/1',wording));
  const code='CS-'+'A'.repeat(8);
  for(const text of ['Too short',wording+'\n',wording+' '+code,wording+' https://example.invalid',
    wording+' x@example.invalid',wording+' +86 138 0000 0000',wording+' <script>',wording+' @handle','x'.repeat(361)]){
    await assert.rejects(cloud.propose(recipe,text));
  }
  assert(cloud.validProposal(recipe,'Write the denary equivalent of 11000001.'));
  assert.equal(calls.length,0);
});

test('student creates one private submission, reads its status and lists only their own submissions',async()=>{
  const {cloud,login,enqueue,calls,uid}=fixture();
  await login('student');
  enqueue({});
  assert.equal(await cloud.propose(recipe,wording),first);
  assert.deepEqual(calls[0],{path:':commit',method:'POST',body:{writes:[{
    update:{name:root+'/studioSubmissions/'+first,fields:{owner:str(uid),recipe:str(recipe),wording:str(wording),state:str('pending')}},
    updateTransforms:serverTime('received'),currentDocument:{exists:false}
  }]}});
  enqueue(submitted());
  assert.equal(await cloud.proposalStatus(first),'pending');
  assert.equal(calls[1].path,'/studioSubmissions/'+first+'?mask.fieldPaths=state');
  const later=submitted(second,'2026-12-23T08:30:00Z');
  later.fields.wording=str('');
  enqueue([{document:submitted()},{document:later},{readTime:stamp}]);
  assert.deepEqual(plain(await cloud.myProposals()),[
    {id:second,recipe,state:'pending',received:'2026-12-23T08:30:00.000Z',custom:false},
    {id:first,recipe,state:'pending',received,custom:true}
  ]);
  const query=calls[2];
  assert.equal(query.path,':runQuery');
  assert.deepEqual(query.body.structuredQuery.from,[{collectionId:'studioSubmissions'}]);
  assert.deepEqual(query.body.structuredQuery.where,{fieldFilter:{field:{fieldPath:'owner'},op:'EQUAL',value:str(uid)}});
  enqueue([{readTime:stamp}]);
  assert.deepEqual(plain(await cloud.myProposals()),[]);
  enqueue({},403);
  await assert.rejects(cloud.proposalStatus(second),e=>e.status===403);
});

test('only an explicit author request returns verified custom text and never the author identity',async()=>{
  const {cloud,login,calls,enqueue,uid}=fixture();
  await login('student','g11');
  const own=submitted();
  own.fields.owner=str(uid);
  own.fields.state=str('declined');
  const base={id:first,recipe,state:'declined',received,custom:true};
  for(const opts of [undefined,null,{},true,{includeWording:'true'},Object.create({includeWording:true})]){
    enqueue([{document:own}]);
    assert.deepEqual(plain(await cloud.myProposals(opts)),[base]);
    assert.deepEqual(calls.at(-1).body.structuredQuery.select.fields.map(f=>f.fieldPath),
      ['recipe','wording','state','received']);
  }
  const plainRecipe=submitted(second);
  plainRecipe.fields.owner=str(uid);
  plainRecipe.fields.wording=str('');
  const invalid=submitted('c'.repeat(32));
  invalid.fields.owner=str(uid);
  invalid.fields.wording=str(wording+' x@example.invalid');
  const wrongKind=submitted('d'.repeat(32));
  wrongKind.fields.owner=str(uid);
  wrongKind.fields.recipe=str('1/1/0/0/1');
  const missingOwner=submitted('e'.repeat(32));
  delete missingOwner.fields.owner;
  const foreign=submitted('f'.repeat(32));
  enqueue([own,plainRecipe,invalid,wrongKind,missingOwner,foreign].map(document=>({document})));
  assert.deepEqual(plain(await cloud.myProposals({includeWording:true,owner:'other'})),[
    {...base,wording},{id:second,recipe,state:'pending',received,custom:false},
    {...base,id:invalid.name.split('/').at(-1),state:'pending'},
    {...base,id:wrongKind.name.split('/').at(-1),state:'pending',recipe:'1/1/0/0/1'}
  ]);
  const query=calls.at(-1).body.structuredQuery;
  assert.deepEqual(query.select.fields.map(f=>f.fieldPath),['recipe','wording','state','received','owner','reason']);
  assert.deepEqual(query.where,{fieldFilter:{field:{fieldPath:'owner'},op:'EQUAL',value:str(uid)}});
  let complete;
  enqueue(new Promise(resolve=>{complete=resolve;}));
  const pending=cloud.myProposals({includeWording:true});
  await new Promise(resolve=>setImmediate(resolve));
  cloud.logout();complete([{document:own}]);
  await assert.rejects(pending,/Signed out/);
});

test('the teacher sees no identities, votes are aggregated and state transitions are single CAS commits',async()=>{
  const {cloud,login,enqueue,calls}=fixture();
  await login('teacher');
  const review=(id,stars)=>({name:root+'/studioVotes/'+id+'_'+first,fields:{question:str(first),stars:num(stars)}});
  enqueue({documents:[submitted()],nextPageToken:'next page'});
  enqueue({documents:[review('x',5),review('y',2),review('z',9)]});
  enqueue({documents:[submitted(second,'2026-12-23T12:00:00Z')]});
  const rows=await cloud.reviewQueue();
  assert.equal(rows[0].id,second);
  assert.deepEqual(plain(rows[1]),{...draft,ratings:[2,5]});
  assert.equal(calls[0].path.includes('owner'),false);
  assert(calls[2].path.endsWith('pageToken=next%20page'));
  const status=action=>({update:{name:root+'/studioSubmissions/'+first,fields:{state:str(action)}},
    updateMask:{fieldPaths:['state']},currentDocument:{updateTime:stamp}});
  const name=root+'/studioPublished/'+first;
  enqueue({});
  await cloud.decide(rows[1],'approved');
  assert.deepEqual(calls[3],{path:':commit',method:'POST',body:{writes:[status('approved'),{
    update:{name,fields:{recipe:str(recipe),wording:str(wording)}},
    currentDocument:{exists:false},updateTransforms:serverTime('published')
  }]}});
  enqueue({error:{status:'FAILED_PRECONDITION'}},400);
  await assert.rejects(cloud.decide(draft,'declined'),e=>e.reason==='FAILED_PRECONDITION');
  assert.deepEqual(calls[4].body.writes,[status('declined')]);
  enqueue({});
  await cloud.decide({...draft,state:'approved'},'withdrawn');
  assert.deepEqual(calls[5].body.writes,[status('withdrawn'),{delete:name,currentDocument:{exists:true}}]);
});

test('a private return note is a preset on a single decline and remains scoped to the author',async()=>{
  const {cloud,login,enqueue,calls,uid}=fixture();
  await login('teacher');
  for(const reason of ['anything else','__proto__','constructor',null,{},['conditions']])
    await assert.rejects(cloud.decide(draft,'declined',reason),/revision note/);
  await assert.rejects(cloud.decide(draft,'approved','conditions'),/revision note/);
  await assert.rejects(cloud.decide({...draft,state:'approved'},'withdrawn','unit'),/revision note/);
  assert.equal(calls.length,0);
  assert(Object.isFrozen(cloud.studioReasons));
  enqueue({});
  await cloud.decide(draft,'declined','conditions');
  assert.deepEqual(calls[0].body.writes,[{update:{name:root+'/studioSubmissions/'+first,
    fields:{state:str('declined'),reason:str('conditions')}},
    updateMask:{fieldPaths:['state','reason']},currentDocument:{updateTime:stamp}}]);
  const doc=submitted();
  Object.assign(doc.fields,{state:str('declined'),reason:str('conditions'),owner:str(uid)});
  enqueue({documents:[doc]});enqueue({});
  assert.equal((await cloud.reviewQueue())[0].reason,'conditions');
  await login('student');
  const mine=async options=>{enqueue([{document:doc}]);return (await cloud.myProposals(options))[0];};
  const options={includeWording:true};
  assert.equal((await mine()).reason,undefined);
  assert.equal((await mine(options)).reason,'conditions');
  doc.fields.reason=str('untrusted');
  assert.equal((await mine(options)).reason,undefined);
  doc.fields.reason=str('answer');doc.fields.state=str('approved');
  assert.equal((await mine(options)).reason,undefined);
  doc.fields.state=str('declined');doc.fields.owner=str('other');
  assert.equal(await mine(options),undefined);
});

test('a ratings outage does not block review or masquerade as zero votes',async()=>{
  const {cloud,login,enqueue}=fixture();
  await login('teacher');
  for(const status of [408,429,503]){
    enqueue({documents:[submitted()]});enqueue({},status);
    assert.deepEqual(plain(await cloud.reviewQueue()),[{...draft,ratings:null}]);
  }
  enqueue({documents:[submitted()]});enqueue({},403);
  await assert.rejects(cloud.reviewQueue(),e=>e.status===403);
  enqueue({},503);enqueue({});
  await assert.rejects(cloud.reviewQueue(),e=>e.status===503);
});

test('class copies contain no private metadata and a score change writes the same document',async()=>{
  const {cloud,login,calls,enqueue,uid}=fixture();
  await login('student');
  const doc=submitted();
  doc.fields.published={timestampValue:received};
  doc.fields.stars=num(4);
  enqueue({documents:[doc]});
  assert.deepEqual(plain(await cloud.classQuestions()),[{id:first,recipe,wording,published:received}]);
  assert(calls[0].path.startsWith('/studioPublished?'));
  for(const stars of [1,5]){
    enqueue({});
    await cloud.vote(first,stars);
    assert.deepEqual(calls.at(-1).body.writes,[{
      update:{name:root+'/studioVotes/'+uid+'_'+first,fields:{question:str(first),stars:num(stars)}},
      updateTransforms:serverTime('received')
    }]);
  }
  enqueue({},403);
  await assert.rejects(cloud.vote(second,2),e=>e.status===403);
  let complete;
  enqueue(new Promise(resolve=>{complete=resolve;}));
  const reading=cloud.classQuestions();
  await new Promise(resolve=>setImmediate(resolve));
  cloud.logout();complete({documents:[doc]});
  await assert.rejects(reading,/Signed out/);
});
