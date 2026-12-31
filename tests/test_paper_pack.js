'use strict';

const assert=require('node:assert/strict');
const test=require('node:test');
const {readFileSync}=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const source=readFileSync(path.join(__dirname,'../deploy/vercel/paper-pack.js'),'utf8');
const profile='CS-'+'A'.repeat(8), context={profile,storageKey:'fixture/path'};
const image='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
const ids=['9618_s24_13_q1','9618_w22_32_q2'];
const input=()=>({format:'cs-paper-pack-v1',title:'Practice · May',items:ids.map(id=>({id,marks:8,images:[image]}))});
const file=value=>{
  const data=Buffer.from(JSON.stringify(value));
  return {name:'paper.json',size:data.length,arrayBuffer:async()=>Uint8Array.from(data).buffer};
};
function client(){
  const window={},store=new Map();
  const localStorage={get length(){return store.size;},key:i=>[...store.keys()][i],
    getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v),removeItem:k=>store.delete(k)};
  vm.runInNewContext(source,{window,localStorage,Blob,TextDecoder,atob,btoa});
  const api=window.PaperPack;
  return {api,store,localStorage,pack:api.parsePack(input())};
}

test('only bounded paper JSON and still PNG images enter the viewer',async()=>{
  const {api}=client();
  const pack=await api.parse(file(input()));
  assert.equal(pack.items.length,2);
  assert.equal(pack.items[0].blob.type,'image/png');
  assert.equal(pack.items[0].width,1);
  const data=file(input());
  let read=false;
  await assert.rejects(api.parse({...data,size:16*1024*1024+1,arrayBuffer:()=>{read=true;}}));
  assert.equal(read,false);
  for(const change of [
    p=>p.format='other',p=>p.title='<img onerror="x">',p=>p.title=profile,p=>p.title='A'.repeat(61),
    p=>p.items=[],p=>p.items.push(p.items[0]),p=>p.items=Array(13).fill(p.items[0]),
    p=>p.items[0].id='__proto__',p=>p.items[0].id='9618_s24_13_q1_a',
    p=>p.items[0].marks=0,p=>p.items[0].marks=1.5,p=>p.items[0].answer='key',
    p=>p.items[0].images.push(image),p=>p.items[0].images=['https://example.invalid/'],
    p=>p.items[0].images=['data:image/png;base64,PHN2Zz4='],
    p=>p.items[0].images=[image.replace('png','svg+xml')],
    p=>p.items[0].images=[image.slice(0,-12)],
  ]){
    const row=input();change(row);assert.throws(()=>api.parsePack(row));
  }
  for(const [w,h] of [[0,1],[12001,1],[4001,4000]]){
    const row=input(),png=Buffer.from(image.split(',')[1],'base64');
    png.writeUInt32BE(w,16);png.writeUInt32BE(h,20);
    row.items[0].images=['data:image/png;base64,'+png.toString('base64')];
    assert.throws(()=>api.parsePack(row));
  }
});

test('draft and immutable submission history are scoped to this alias and paper, without scans',async()=>{
  const {api,store,pack}=client();
  const book=api.archive(pack,context), answers=book.answers;
  answers[ids[0]]='IF x < 2 THEN\n    OUTPUT x\n\tOUTPUT "ok"\nENDIF\n';
  book.draft(ids[1],answers);
  const resumed=api.archive(pack,context);
  assert.equal(resumed.current,ids[1]);
  assert.equal(resumed.answers[ids[0]],answers[ids[0]]);
  assert.equal(api.archive(pack,{...context,profile:'CS-'+'B'.repeat(8)}).answers[ids[0]],'');
  assert.equal(api.archive({...pack,title:'Another assignment'},context).answers[ids[0]],'');
  await resumed.submit();
  assert.throws(()=>book.draft(ids[0],answers),/Another tab/);
  answers[ids[1]]='<script>example</script>';
  resumed.draft(ids[1],answers);
  const first=resumed.exportFile();
  assert.equal(first.format,'cs-paper-submission-v1');
  assert.equal(first.profile,profile);
  assert.equal(first.versions[0].answers[ids[1]],'');
  assert.equal(first.versions[0].answers[ids[0]],answers[ids[0]]);
  await resumed.submit();
  const record=api.archive(pack,context).exportFile();
  assert.equal(record.versions[1].answers[ids[1]],answers[ids[1]]);
  assert.equal(record.versions[1].version,2);
  assert.ok(Number.isFinite(Date.parse(record.versions[1].submitted)));
  assert.doesNotMatch(JSON.stringify(record),/draft|images|base64|blob/);
  assert.doesNotMatch(JSON.stringify([...store]),/data:image|base64|blob/);
});

test('a failed local write, blank paper, unchanged revision or oversized field never replaces a saved version',async()=>{
  const {api,pack,localStorage}=client();
  const book=api.archive(pack,context),a=book.answers;
  book.draft(ids[0],a);
  await assert.rejects(book.submit(),/at least/);
  a[ids[0]]='x'.repeat(4001);
  assert.throws(()=>book.draft(ids[0],a));
  a[ids[0]]='x'.repeat(4000);
  book.draft(ids[0],a);await book.submit();
  book.draft(ids[0],a);
  await assert.rejects(book.submit(),/Change an answer/);
  a[ids[1]]='new';
  book.draft(ids[1],a);
  localStorage.setItem=()=>{throw Error('quota');};
  await assert.rejects(book.submit(),/quota/);
  assert.equal(book.latest().version,1);
  assert.equal(api.archive(pack,context).answers[ids[1]],'new');
});

test('Today only summarises the current class draft and never includes answer text',()=>{
  const {api,pack,store,localStorage}=client();
  const status=()=>api.draftInfo(profile,context.storageKey,[...ids].reverse());
  const options={...context,cloud:{}};
  const a={[ids[0]]:'private text',[ids[1]]:'  '};
  for(const opts of [context,{...options,profile:'CS-BBBBBBBB'},{...options,storageKey:'other'}]){
    api.archive(pack,opts).draft(ids[1],a);
  }
  assert.equal(status(),null);
  const book=api.archive(pack,options);
  book.draft(ids[1],book.answers);
  assert.equal(status(),null);
  book.draft(ids[1],a);
  assert.deepEqual({...status()},{base:0,question:2,answered:1});
  assert.equal(api.draftInfo(profile,context.storageKey,[ids[0]]),null);
  const before=new Map(store);
  localStorage.getItem=()=>{throw Error('storage denied');};
  assert.deepEqual({...status()},{unavailable:true});
  assert.deepEqual(store,before);
});

test('a lost receipt clears only a draft matching the latest server version',()=>{
  const {api,pack,store}=client();
  const options={...context,cloud:{}},book=api.archive(pack,options);
  const answers={[ids[0]]:'draft',[ids[1]]:''};
  book.draft(ids[0],answers);
  const first={version:1,submitted:'2026-12-17T10:05:00.000Z',answers};
  const later={...first,version:2,answers:{...answers,[ids[1]]:'new'}};
  const pending=api.archive(pack,options,[first,later]);
  assert.equal(pending.stale,true);
  assert.equal(store.size,1);
  api.archive(pack,options,[first,later,{...first,version:3}]);
  assert.equal(store.size,0);
  assert.equal(api.draftInfo(profile,context.storageKey,ids),null);
  assert.match(api.receivedAt('2026-12-17T22:05:00.000Z'),/18 Dec.*06:05 Shanghai/);
  assert.equal(api.receivedAt(null),'');
});

test('class work waits for confirmation, keeps failed drafts private and sends only one version',async()=>{
  const {api,store,pack}=client();
  let resolve;
  const sent=[];
  const cloud={submit:row=>{sent.push(row);return new Promise(r=>{resolve=r;});}};
  const options={...context,cloud};
  const book=api.archive(pack,options), a=book.answers;
  a[ids[0]]='answer one';
  book.draft(ids[0],a);
  const failed=book.submit();
  assert.equal(book.latest(),undefined);
  await assert.rejects(book.submit());
  assert.equal(sent.length,1);
  resolve(false);
  await assert.rejects(failed,/not confirmed/);
  assert.equal(api.archive(pack,options).answers[ids[0]],'answer one');
  assert.equal(api.archive(pack,context).answers[ids[0]],'');
  const pending=book.submit();
  assert.equal(book.latest(),undefined);
  assert.deepEqual(Object.keys(sent[1]).sort(),['answers','submitted','version']);
  resolve(true);await pending;
  assert.equal(book.latest().version,1);
  assert.equal(store.size,0);
  const reloaded=api.archive(pack,options,[sent[1]]);
  assert.equal(reloaded.editing,false);
  assert.equal(reloaded.answers[ids[0]],a[ids[0]]);
  assert.throws(()=>api.archive(pack,options,[{...sent[1],extra:'field'}]));
});

test('a newer draft cannot be erased by a pending class receipt, and the version limit is enforced',async()=>{
  const {api,pack}=client();
  let resolve;
  const options={...context,cloud:{submit:()=>new Promise(r=>{resolve=r;})}};
  const one=api.archive(pack,options),a=one.answers;
  a[ids[0]]='first';
  one.draft(ids[0],a);
  const wait=one.submit();
  const two=api.archive(pack,options);
  two.draft(ids[0],{...a,[ids[0]]:'later'});
  resolve(true);await wait;
  const three=api.archive(pack,options,[one.latest()]);
  assert.ok(three.stale);
  assert.equal(three.answers[ids[0]],'later');
  const local=api.archive(pack,context);
  for(let n=1;n<=10;n++){
    a[ids[0]]=String(n);
    local.draft(ids[0],a);await local.submit();
  }
  local.draft(ids[0],{...a,[ids[0]]:'11'});
  await assert.rejects(local.submit(),/10 versions/);
  assert.equal(local.latest().version,10);
});

test('a stale draft keeps a newer submission’s other answers without overwriting either revision',async()=>{
  const {api,pack,store}=client();
  const submitted=[],options={...context,cloud:{submit:async data=>submitted.push(data)}};
  const v=(n,a,b)=>({version:n,submitted:'2026-12-01T00:00:00.000Z',answers:{[ids[0]]:a,[ids[1]]:b}});
  const versions=[v(1,'initial','original'),v(2,'initial','edited'),v(3,'initial','newest')];
  const book=api.archive(pack,options,versions.slice(0,1));
  book.draft(ids[0],{...book.answers,[ids[0]]:'corrected'});
  const next=api.archive(pack,options,versions);
  assert.equal(next.conflicts.length,0);
  assert.throws(()=>next.draft(ids[0],book.answers),/latest version/);
  await assert.rejects(next.submit(),/latest version/);
  next.rebase();
  assert.equal(next.stale,false);
  const stored=JSON.parse([...store.values()][0]);
  assert.equal(stored.draft.base,3);
  assert.equal(stored.versions.length,0);
  const resumed=api.archive(pack,options,versions);
  await resumed.submit();
  assert.equal(submitted.length,1);
  assert.equal(submitted[0].version,4);
  assert.deepEqual({...submitted[0].answers},{[ids[0]]:'corrected',[ids[1]]:'newest'});
  assert.equal(versions[2].answers[ids[0]],'initial');
});

test('conflicting first drafts require a choice for each answer and survive failed resolution',async()=>{
  const {api,pack,store,localStorage}=client();
  const options={...context,cloud:{}};
  const versions=[{version:1,submitted:'2026-12-01T00:00:00.000Z',
    answers:{[ids[0]]:'new A',[ids[1]]:'new B'}}];
  api.archive(pack,options).draft(ids[1],{[ids[0]]:'my A',[ids[1]]:'my B'});
  const first=api.archive(pack,options,versions),original=[...store.values()][0];
  assert.deepEqual([...first.conflicts],ids);
  for(const choices of [{},{[ids[0]]:'latest'},{[ids[0]]:'latest',[ids[1]]:'foreign'}]){
    assert.throws(()=>first.rebase(choices));
    assert.equal([...store.values()][0],original);
  }
  const resolve={[ids[0]]:'draft',[ids[1]]:'latest'};
  const write=localStorage.setItem;
  localStorage.setItem=()=>{throw Error('quota');};
  assert.throws(()=>first.rebase(resolve),/quota/);
  assert.equal(first.stale,true);
  assert.equal([...store.values()][0],original);
  localStorage.setItem=write;
  const other=api.archive(pack,options,versions);
  other.rebase(resolve);
  assert.throws(()=>first.rebase(resolve),/Another tab/);
  assert.deepEqual({...other.answers},{[ids[0]]:'my A',[ids[1]]:'new B'});
});

test('revision planning follows the latest returned gaps across draft saves without changing any answers',()=>{
  const {api,store}=client();
  const questions=[...ids,'9618_s24_13_q3','9618_s24_13_q4'];
  const pack=api.parsePack({...input(),items:questions.map(id=>({id,marks:8,images:[image]}))});
  const byId=values=>Object.fromEntries(questions.map((id,i)=>[id,values[i]]));
  const submitted='2026-12-01T00:00:00.000Z';
  const answers=byId(['A\r\n  B','right','', 'final']);
  const versions=[{version:1,submitted,answers}];
  const marked={version:1,review:[0,2,3],items:byId([4,8,0,1].map(mark=>({mark,comment:''})))};
  const options={...context,cloud:{}};
  const book=api.archive(pack,options,versions);
  const indices=[0,2,3];
  function expect(edited,remaining,resume){
    const saved=[...store];
    const reopened=api.archive(pack,options,versions);
    assert.deepEqual(structuredClone(api.plan(pack,reopened,marked)),{indices,edited,remaining,resume});
    assert.deepEqual([...store],saved);
    assert.deepEqual({...reopened.answers},{...book.answers});
  }
  expect([],indices,0);
  const draft=byId(['\n A\n  B \t','changed full marks',' \t','']);
  book.draft(questions[2],draft);
  expect([],indices,2);
  draft[questions[2]]='0';
  book.draft(questions[2],draft);
  expect([2],[0,3],3);
  draft[questions[3]]='different';
  book.draft(questions[3],draft);
  expect([2,3],[0],0);
  draft[questions[0]]='A\n    B';
  book.draft(questions[0],draft);
  expect(indices,[],null);
  draft[questions[2]]='  ';
  book.draft(questions[1],draft);
  expect([0,3],[2],2);
  assert.equal(answers[questions[0]],'A\r\n  B');
});

test('revision planning is unavailable for stale, incomplete, capped or unrelated returns',()=>{
  const {api,pack}=client(),options={...context,cloud:{}};
  const versions=Array.from({length:10},(_,i)=>({
    version:i+1,submitted:'2026-12-01T00:00:00.000Z',answers:{[ids[0]]:String(i),[ids[1]]:'B'}
  }));
  const marked={version:2,review:[1],items:{[ids[0]]:{mark:8,comment:''},[ids[1]]:{mark:7,comment:''}}};
  const book=api.archive(pack,options,versions.slice(0,2));
  assert.equal(api.plan(pack,book,marked).resume,1);
  assert.equal(api.plan(pack,null,marked),null);
  assert.equal(api.plan(pack,api.archive(pack,options),marked),null);
  for(const row of [null,{}, {...marked,version:1},{...marked,version:3},{...marked,items:{}},
    ...[[],[1,1],[0],[2]].map(review=>({...marked,review})),
    {...marked,review:[],items:{...marked.items,[ids[1]]:{mark:8,comment:''}}}]){
    assert.equal(api.plan(pack,book,row),null);
  }
  assert.equal(api.plan(pack,api.archive(pack,options,versions),{...marked,version:10}),null);
  book.draft(ids[1],{...book.answers,[ids[1]]:'modified on this device'});
  const stale=api.archive(pack,options,versions.slice(0,3));
  assert.equal(stale.stale,true);
  assert.equal(api.plan(pack,stale,{...marked,version:3}),null);
});

test('a private copy is manual, survives an interrupted hand-in and follows the next version',async()=>{
  const {api,pack,store}=client();
  const copies=[],submissions=[];
  const cloud={
    async saveDraft(d,stamp){
      assert.equal(stamp,null);
      const saved={...d,stamp:'2026-12-21T12:00:00.12345'+d.base+'Z'};
      copies.push(saved);
      return saved;
    },
    async submit(row,stamp){
      assert.equal(stamp,copies.at(-1).stamp);
      submissions.push(row);
      return submissions.length>1;
    },
    async removeDraft(stamp){assert.equal(stamp,copies.at(-1).stamp);}
  };
  const options={...context,cloud},first=api.archive(pack,options);
  first.draft(ids[1],{...first.answers,[ids[0]]:'school'});
  assert.equal(copies.length,0);
  await first.syncCopy();
  const {api:other,store:otherStore}=client();
  const next=other.archive(pack,options,[],copies[0]);
  assert.equal(next.current,ids[1]);
  assert.equal(next.answers[ids[0]],'school');
  assert.equal(otherStore.size,0);
  next.draft(ids[1],{...next.answers,[ids[1]]:'home'});
  assert.equal(next.copy.matches,false);
  assert.equal(copies.length,1);
  const resumed=other.archive(pack,options,[],copies[0]);
  assert.equal(resumed.comparison,null);
  await assert.rejects(resumed.submit(),/not confirmed/);
  assert.equal(resumed.copy.saved,true);
  await resumed.submit();
  assert.equal(resumed.copy.saved,false);
  assert.equal(otherStore.size,0);
  resumed.draft(ids[0],{...resumed.answers,[ids[0]]:'revision'});
  await resumed.syncCopy();
  assert.equal(copies[1].base,1);
  assert.equal(resumed.exportFile().versions[0].answers[ids[0]],'school');
  await resumed.syncCopy(true);
  assert.equal(resumed.copy.saved,false);
  assert.equal(other.archive(pack,options,[resumed.latest()]).answers[ids[0]],'revision');
  assert.ok(store.size>0);
});

for(const base of [0,1])test(base?'reverting a revision stays on the submitted text':'clearing the last answer stays blank after reopening',async()=>{
  const {api,pack,store}=client();
  const options={...context,cloud:{}};
  const a=ids[0],b=ids[1];
  const reset={[a]:base?'first submitted answer':'',[b]:''};
  const versions=base?[{version:1,submitted:'2026-12-20T12:01:00.000Z',answers:reset}]:[];
  const remote={base,current:a,answers:{...reset,[a]:'old private copy'},stamp:'2026-12-21T12:01:00.000001Z'};
  const original=JSON.stringify({versions,remote});
  const first=api.archive(pack,options,versions,remote);
  assert.equal(first.answers[a],remote.answers[a]);
  assert.equal(store.size,0);
  first.draft(a,reset);
  const open=()=>api.archive(pack,options,versions,remote);
  const reopened=open();
  assert.equal(reopened.comparison,null);
  assert.equal(reopened.answers[a],reset[a]);
  assert.equal(reopened.editing,!base);
  assert.equal(reopened.copy.saved,true);
  assert.equal(reopened.copy.matches,false);
  assert.equal(reopened.copy.changed,false);
  assert.doesNotMatch([...store.values()].join(''),/private copy|submitted answer/);
  const other=api.archive(pack,{...options,profile:'CS-'+'B'.repeat(8)},versions,remote);
  assert.equal(other.answers[a],remote.answers[a]);
  const changed={...remote,stamp:'2026-12-21T12:01:00.000002Z',answers:{...remote.answers,[b]:'new on tablet'}};
  const next=api.archive(pack,options,versions,changed);
  assert.equal(next.comparison.local.answers[a],reset[a]);
  assert.equal(next.comparison.remote.answers[b],'new on tablet');
  assert.equal(next.comparison.reset,true);
  await assert.rejects(next.submit(),/Compare/);
  next.applyCopy(next.comparison.local);
  assert.equal(api.archive(pack,options,versions,changed).answers[a],reset[a]);
  const newer=[...versions,{version:base+1,submitted:'2026-12-22T13:01:00.000Z',answers:{...reset,[a]:'new submission'}}];
  const fresh=api.archive(pack,options,newer,{...changed,base:base+1});
  assert.equal(fresh.answers[b],'new on tablet');
  assert.equal(fresh.comparison,null);
  assert.equal(JSON.stringify({versions,remote}),original);
});

for(const base of [0,1])test('a missing draft read cannot undo a local reset at version '+base,async()=>{
  const {api,pack,store}=client();
  const [a,b]=ids,options={...context,cloud:{}};
  const initial={[a]:base?'submitted answer':'',[b]:''};
  const versions=base?[{version:1,submitted:'2026-12-20T12:01:00.000Z',answers:initial}]:[];
  const account={base,current:a,answers:{...initial,[b]:'private copy'},stamp:'2026-12-21T12:01:00.001Z'};
  const open=remote=>api.archive(pack,options,versions,remote);
  const offline=()=>api.archive(pack,{...options,draftUnavailable:true},versions);
  // Simply visiting another question must not count as a reset.
  const first=offline();
  first.draft(a,first.answers);
  assert.equal(open(account).answers[b],'private copy');
  open(account).draft(b,initial);
  const navigating=offline();
  navigating.draft(a,navigating.answers);
  navigating.draft(b,navigating.answers);
  assert.equal(open(account).answers[b],'');
  assert.equal(open(account).comparison,null);
  const changed={...account,stamp:'2026-12-21T12:01:00.002Z'};
  assert.equal(open(changed).comparison.reset,true);
  // If the learner clears a real edit during the outage, no draft revision
  // has been checked. Compare before restoring any private account answer.
  navigating.draft(b,{...initial,[b]:'temporary edit'});
  navigating.draft(b,initial);
  offline().draft(a,initial);
  assert.doesNotMatch([...store.values()].join(''),/private copy|temporary edit|submitted answer/);
  const next=open(account);
  assert.equal(next.comparison.local.answers[b],'');
  assert.equal(next.comparison.remote.answers[b],'private copy');
  await assert.rejects(next.submit(),/Compare/);
  next.applyCopy(next.comparison.remote);
  assert.equal(open(account).answers[b],'private copy');
});

test('a different server revision needs comparison before editing, submitting or replacing a copy',async()=>{
  const {api,pack}=client();
  let calls=0;
  const options={...context,cloud:{
    async submit(){calls++;},
    async saveDraft(d,stamp){calls++;return {...d,stamp:'2026-12-21T12:01:00.000123Z'};}
  }};
  const one=api.archive(pack,options);
  one.draft(ids[0],{...one.answers,[ids[0]]:'school'});
  await one.syncCopy();
  one.draft(ids[0],{...one.answers,[ids[1]]:'another edit'});
  const remote={base:0,current:ids[1],answers:{[ids[0]]:'home',[ids[1]]:''},stamp:'2026-12-21T12:01:00.000124Z'};
  const next=api.archive(pack,options,[],remote);
  const {local}=next.comparison;
  assert.equal(local.answers[ids[0]],'school');
  await assert.rejects(next.submit(),/Compare/);
  await assert.rejects(next.syncCopy(),/Compare/);
  await assert.rejects(next.syncCopy(true),/Compare/);
  assert.throws(()=>next.draft(ids[0],remote.answers),/Compare/);
  next.applyCopy({...local,answers:{...local.answers,[ids[0]]:'home'}});
  assert.equal(calls,1);
  const chosen=api.archive(pack,options,[],remote);
  assert.equal(chosen.comparison,null);
  assert.equal(chosen.answers[ids[1]],'another edit');
  assert.equal(chosen.answers[ids[0]],'home');
  assert.throws(()=>api.archive(pack,options,[],{...remote,base:1}));
});

test('background sync does not freeze edits or acknowledge a later answer',async()=>{
  const {api,pack}=client();
  let release;
  const writes=[];
  const cloud={async saveDraft(d,stamp,atDeadline){
    assert.equal(atDeadline,undefined);
    writes.push({d,stamp});
    if(writes.length===1)await new Promise(done=>{release=done;});
    return {...d,stamp:'2026-12-24T09:00:0'+writes.length+'.000Z'};
  }};
  const book=api.archive(pack,{...context,cloud});
  book.draft(ids[0],{...book.answers,[ids[0]]:'first'});
  const pending=book.syncCopy(false,true);
  book.draft(ids[1],{...book.answers,[ids[1]]:'second'});
  release();await pending;
  assert.equal(book.copy.matches,false);
  await book.syncCopy(false,true);
  assert.equal(book.copy.matches,true);
  assert.equal(writes[1].stamp,'2026-12-24T09:00:01.000Z');
  assert.equal(writes[1].d.answers[ids[1]],'second');
});
