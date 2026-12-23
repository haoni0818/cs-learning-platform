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
  const localStorage={getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v),removeItem:k=>store.delete(k)};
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
