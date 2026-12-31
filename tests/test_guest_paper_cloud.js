'use strict';

// Load the production browser client with only a scripted fetch. All records
// are synthetic, including missing documents and changes between read and commit.
const assert=require('node:assert/strict');
const test=require('node:test');
const vm=require('node:vm');
const {readFileSync}=require('node:fs');
const path=require('node:path');
const client=readFileSync(path.join(__dirname,'../deploy/vercel/cloud.js'),'utf8');
const root='projects/__PUBLIC_PROJECT__/databases/(default)/documents';
const pack='/paperPacks/ch1-week-01-original',uid='fixture-student',profile='CS-AAAAAAAA';
const key=(group,v=1,owner=uid)=>pack+'/'+group+'/'+owner+'_'+v;
const draft=root+key('markDrafts'),feedback=root+key('feedback');
const accountPath=pack+'/studentDrafts/'+uid,draftHeader=accountPath+'?mask.fieldPaths=version';
const stamp='2026-12-22T08:30:00.123456Z',later='2026-12-22T08:30:00.123457Z';
const received='2026-12-22T08:30:00.123Z';
const str=stringValue=>({stringValue}),num=n=>({integerValue:String(n)});
const plain=x=>JSON.parse(JSON.stringify(x));
const first='9618_s24_13_q1';
const items=Object.fromEntries(Object.entries({
  [first]:7,'9618_w22_13_q9':4,'9618_w23_12_q3':6,'9618_s25_12_q2':7,
  '9618_s22_11_q1':5,'9618_s23_12_q4':6,'9618_s26_13_q6':8,'9618_w25_11_q1':7
}).map(([k,mark])=>[k,{mark,comment:k===first?'Show your steps.':''}]));
const partial={...items,[first]:{mark:null,comment:''}};
const options={publish:true,draftStamp:null,feedbackStamp:null};
function receipt(v,owner=uid){
  return {name:root+key('handins',v,owner),fields:{uid:str(owner),version:num(v),submitted:num(Date.parse(received)),
    received:{timestampValue:stamp},answers:{mapValue:{fields:{[first]:str('Answer '+v)}}}}};
}
function marks(isDraft=false,v=1){
  const rows=Object.entries(isDraft?partial:items).map(([k,{mark,comment}])=>[k,
    {mapValue:{fields:{mark:mark===null?{nullValue:null}:num(mark),comment:str(comment)}}}]);
  return {name:root+key(isDraft?'markDrafts':'feedback',v),updateTime:stamp,
    fields:{uid:str(uid),version:num(v),items:{mapValue:{fields:Object.fromEntries(rows)}}}};
}
const packNames=[root+pack,...Object.keys(items).map(id=>root+pack+'/items/'+id)];
const studentNames=['handins','feedback'].flatMap(group=>Array.from({length:10},(_,i)=>root+key(group,i+1)));
const readOnly=c=>c.method==='GET'||(c.method==='POST'&&c.path===':batchGet'&&
  c.body.documents.every(d=>packNames.includes(d)||studentNames.includes(d))&&!c.body.writes);
const png='data:image/png;base64,iVBORw0KGgo';
function fixture(withPack=false,createImageBitmap){
  const window={},calls=[],queue=[],draftReads=[];
  const scans={revision:stamp,denied:false,unsupported:false,transform:rows=>rows,webp:{}};
  const history={unsupported:false,transform:rows=>rows};
  function document(name,mask){
    const id=name.split('/').at(-1),updateTime=id===first?scans.revision:stamp;
    const fields=name===root+pack?{format:str('cs-paper-pack-v1'),title:str('Example'),
      ids:{arrayValue:{values:Object.keys(items).map(str)}}}:{id:str(id),marks:num(cloud.paperMaxima[id])};
    if(mask.includes('images')&&name!==root+pack)fields.images={arrayValue:{values:[str(png+updateTime)]}};
    if(mask.includes('webp')&&scans.webp[id])fields.webp={bytesValue:scans.webp[id]};
    return {name,fields,updateTime};
  }
  const enqueue=(data,status=200)=>queue.push({data,status});
  const enqueueDraft=(data,status=200)=>draftReads.push({data,status});
  async function fetch(url,opts){
    const reply=(data,status=200)=>({ok:status===200,status,json:async()=>data});
    if(url.includes('accounts:signInWithPassword?'))return reply({localId:uid,idToken:'session'});
    const base='https://firestore.googleapis.com/v1/'+root;
    assert.ok(url.startsWith(base));
    assert.equal(opts.headers.Authorization,'Bearer session');
    assert.equal(opts.credentials,'omit');
    assert.equal(opts.cache,'no-store');
    assert.equal(opts.referrerPolicy,'no-referrer');
    calls.push({path:url.slice(base.length),method:opts.method,body:opts.body&&JSON.parse(opts.body)});
    if(url===base+accountPath||url===base+draftHeader){
      const {data,status}=draftReads.shift()||{data:{},status:404};
      return reply(await data,status);
    }
    if(url===base+':batchGet'&&studentNames.includes(calls.at(-1).body.documents[0])){
      if(history.unsupported)return reply({},405);
      const {documents}=calls.at(-1).body,rows=[];
      for(const name of documents){
        if(name.includes('/handins/')&&rows.at(-1)?.missing){rows.push({missing:name});continue;}
        assert.ok(studentNames.includes(name)&&queue.length);
        const {data,status}=queue.shift(),doc=await data;
        if(status===404)rows.push({missing:name});
        else if(status===200)rows.push({found:{name,...doc}});
        else return reply({},status);
      }
      return reply(history.transform(rows.reverse()));
    }
    if(withPack&&url===base+':batchGet'){
      if(scans.denied||scans.unsupported)return reply({},scans.denied?403:405);
      const {documents,mask}=calls.at(-1).body;
      const rows=documents.map(name=>({found:document(name,mask.fieldPaths)}));
      return reply(scans.transform(rows.reverse()));
    }
    const name=root+calls.at(-1).path.split('?')[0];
    if(withPack&&packNames.includes(name))
      return scans.denied?reply({},403):reply(document(name,new URL(url).searchParams.getAll('mask.fieldPaths')));
    assert.ok(queue.length,'Unexpected Firestore request');
    const {data,status}=queue.shift();
    return reply(await data,status);
  }
  vm.runInNewContext(client,{window,fetch,location:{href:'https://example.invalid/'},URL,AbortController,
    setTimeout,clearTimeout,atob,btoa,Blob,createImageBitmap,sessionStorage:{removeItem(){}}});
  const cloud=window.ClassCloud;
  async function login(role,course='g11'){
    enqueue({fields:{role:str(role),code:str(profile),course:str(course)}});
    await cloud[role+'Login'](profile,'fixture');
    calls.length=0;
  }
  function roster(docs=[receipt(1)],drafts=[],published=[],peerCode='CS-BBBBBBBB'){
    const member=(id,code,role='student')=>({name:root+'/members/'+id,fields:{role:str(role),code:str(code)}});
    const senior=member('senior','CS-DDDDDDDD');
    senior.fields.course=str('g12');
    enqueue({documents:[member('peer',peerCode),member(uid,profile),member('staff','CS-CCCCCCCC','teacher'),senior]});
    for(const documents of [docs,drafts,published])enqueue({documents});
    return cloud.readPapers();
  }
  return {cloud,login,enqueue,enqueueDraft,calls,roster,scans,history};
}

test('a paper opens in one batch, rechecks every permission and only reloads changed scans',async()=>{
  const {cloud,login,calls,scans}=fixture(true);
  await login('teacher');
  const pack=await cloud.paperQuestions();
  assert.deepEqual(plain(pack.items.map(q=>q.id)),Object.keys(items));
  assert.equal(calls.length,1);
  assert.deepEqual(calls[0].body.documents,packNames);
  assert.ok(calls[0].body.mask.fieldPaths.includes('images'));
  pack.items[0].images[0]='mutated';
  assert.equal((await cloud.paperQuestions()).items[0].images[0],png+stamp);
  assert.equal(calls.length,2);
  assert.deepEqual(calls[1].body.documents,packNames);
  assert.ok(!calls[1].body.mask.fieldPaths.includes('images'));
  scans.revision=later;
  assert.equal((await cloud.paperQuestions()).items[0].images[0],png+later);
  assert.equal(calls.length,4);
  assert.deepEqual(calls[3].body.documents,[packNames[1]]);
  assert.ok(calls[3].body.mask.fieldPaths.includes('images'));
  assert.ok(calls.every(readOnly));
  cloud.logout();
  await login('teacher');
  await cloud.paperQuestions();
  assert.ok(calls[0].body.mask.fieldPaths.includes('images'));
});

test('incomplete or revoked paper access never returns a saved scan and fallback still checks authorisation',async()=>{
  const {cloud,login,calls,scans}=fixture(true);
  await login('teacher');
  await cloud.paperQuestions();
  for(const transform of [r=>r.slice(1),r=>[r[0],...r.slice(0,-1)],r=>[{missing:r[0].found.name},...r.slice(1)]]){
    scans.transform=transform;
    await assert.rejects(cloud.paperQuestions(),/Incomplete/);
  }
  scans.transform=rows=>rows;
  await cloud.paperQuestions();
  scans.denied=true;
  await assert.rejects(cloud.paperQuestions(),{status:403});
  assert.equal(calls.at(-1).path,pack);
  scans.denied=false;
  await cloud.paperQuestions();
  assert.ok(calls.at(-1).body.mask.fieldPaths.includes('images'));
  scans.unsupported=true;
  assert.equal((await cloud.paperQuestions()).items.length,8);
  assert.deepEqual(calls.slice(-9).map(c=>root+c.path.split('?')[0]),packNames);
  assert.ok(calls.slice(-8).every(c=>c.path.includes('mask.fieldPaths=images')&&!c.path.includes('webp')));
  assert.ok(calls.every(readOnly));
});

// Header fixtures for a simulated decoder. No real question pixels.
const webpPrefix='data:image/webp;base64,';
function compact(width,height){
  const bytes=Buffer.alloc(28);
  bytes.write('RIFF');bytes.writeUInt32LE(20,4);bytes.write('WEBPVP8L',8);
  bytes.writeUInt32LE(8,16);bytes[20]=47;
  bytes.writeUInt32LE((width-1)|((height-1)<<14),21);
  return bytes;
}

test('compact images are decoded and closed once, with PNG requested only for affected questions',async()=>{
  const closed=[];
  const {cloud,login,calls,scans}=fixture(true,async blob=>{
    const bits=Buffer.from(await blob.arrayBuffer()).readUInt32LE(21);
    const width=1+(bits&16383),height=1+(bits>>>14);
    if(height===1320)throw Error('Unsupported');
    return {width,height:height===3138?100:height,close(){closed.push(height);}};
  });
  const ids=Object.keys(items);
  const sizes=[[1429,1756],null,[1325,1593],[10,10],[1325,1306],[1325,1320],[1429,3138],[1429,3494]];
  sizes.forEach((size,i)=>{if(size)scans.webp[ids[i]]=compact(...size).toString('base64');});
  scans.webp[ids[4]]='invalid';
  await login('teacher');
  const pack=await cloud.paperQuestions();
  assert.equal(calls.length,2);
  assert.ok(calls[0].body.mask.fieldPaths.includes('webp')&&!calls[0].body.mask.fieldPaths.includes('images'));
  assert.deepEqual(calls[1].body.documents,[2,4,5,6,7].map(i=>packNames[i]));
  assert.ok(calls[1].body.mask.fieldPaths.includes('images')&&!calls[1].body.mask.fieldPaths.includes('webp'));
  assert.deepEqual(plain(pack.items.map(q=>q.images)),ids.map((k,i)=>
    [[0,2,7].includes(i)?webpPrefix+scans.webp[k]:png+stamp]));
  assert.deepEqual(plain(await cloud.paperQuestions()),plain(pack));
  assert.deepEqual(closed,[1756,1593,3138,3494]);
  assert.equal(calls.length,3);
  assert.ok(!calls[2].body.mask.fieldPaths.some(key=>['images','webp'].includes(key)));
  scans.revision=later;
  delete scans.webp[first];
  assert.deepEqual(plain((await cloud.paperQuestions()).items[0].images),[png+later]);
  assert.deepEqual(calls.slice(-2).map(r=>r.body.documents),[[packNames[1]],[packNames[1]]]);
  assert.ok(calls.every(readOnly));
});

test('the lossless reader admits one bounded VP8L chunk with no extension or trailing data',()=>{
  const {cloud}=fixture();
  const parse=buf=>cloud.losslessImage(webpPrefix+buf.toString('base64'));
  const {width,height,blob}=parse(compact(1429,1756));
  assert.deepEqual([width,height,blob.type],[1429,1756,'image/webp']);
  for(const [offset,value] of [[0,0],[4,12],[15,88],[16,6],[20,0],[24,32]]){
    const buf=compact(1429,1756);buf[offset]=value;
    assert.throws(()=>parse(buf));
  }
  assert.throws(()=>parse(compact(4000,4001)));
  assert.throws(()=>parse(Buffer.alloc(310000)));
});

test('students reauthorise each scheme and teachers reuse only their current sign-in copy',async()=>{
  const {cloud,login,enqueue,calls}=fixture();
  const path=pack+'/schemes/10/items/'+first;
  const parts=[{part:'(a)',max:7,answer:'Example',criteria:''},{part:'(b)(iii)',max:2,answer:'',criteria:'Example'}];
  const images=['data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a4xUAAAAASUVORK5CYII=',
    webpPrefix+compact(10,20).toString('base64')];
  const fields={id:str(first),parts:str(JSON.stringify(parts)),images:{arrayValue:{values:images.map(str)}}};
  for(const url of images)assert.equal(cloud.schemeImage(url),true);
  assert.throws(()=>cloud.schemeImage('data:image/svg+xml,<svg/>'));
  const doc={name:root+path,fields};
  await assert.rejects(cloud.paperScheme(first,10));
  await login('student','g12');
  await assert.rejects(cloud.paperScheme(first,10));
  assert.equal(calls.length,0);
  for(const role of ['student','teacher']){
    await login(role);
    for(const version of ['01','1.0',0,11,'../1',null,[1]])await assert.rejects(cloud.paperScheme(first,version));
    await assert.rejects(cloud.paperScheme('another',1));
    assert.equal(calls.length,0);
    enqueue(doc);
    if(role==='teacher'){
      const results=await Promise.all([cloud.paperScheme(first,10),cloud.paperScheme(first,'10')]);
      assert.deepEqual(plain(results),[{parts,images},{parts,images}]);
      assert.deepEqual(plain(await cloud.paperScheme(first,10)),{parts,images});
      assert.deepEqual(calls.map(c=>[c.method,c.path]),[['GET',path]]);
      await login('teacher');
      enqueue({},403);
      await assert.rejects(cloud.paperScheme(first,10),{status:403});
      continue;
    }
    assert.deepEqual(plain(await cloud.paperScheme(first,10)),{parts,images});
    enqueue({...doc,fields:{...fields,images:{arrayValue:{}}}});
    assert.deepEqual(plain(await cloud.paperScheme(first,'10')),{parts,images:[]});
    enqueue({},403);
    await assert.rejects(cloud.paperScheme(first,10),{status:403});
    assert.deepEqual(calls.map(c=>[c.method,c.path]),Array.from({length:3},()=>['GET',path]));
  }
  for(const change of [{id:str('other')},{extra:str('no')},{parts:str('{')},
    {parts:str(JSON.stringify([{...parts[0],max:8}]))},
    ...[['data:image/svg+xml,<svg/>'],['data:image/png;base64,bad'],Array(7).fill(images[0])].map(values=>
      ({images:{arrayValue:{values:values.map(str)}}}))]){
    enqueue({...doc,fields:{...fields,...change}});
    await assert.rejects(cloud.paperScheme(first,10));
  }
});

test('only the student can read their latest status, without fetching answers, draft text or prior feedback',async()=>{
  const {cloud,login,enqueue,calls}=fixture();
  await assert.rejects(cloud.paperStatus(),/Sign in/);
  await login('teacher');
  await assert.rejects(cloud.paperStatus(),/Sign in/);
  await login('student');
  await assert.rejects(cloud.readPapers(),/Sign in/);
  await assert.rejects(cloud.savePaperMarks(profile,1,items,options),/Sign in/);
  for(const v of [1,2])enqueue({fields:{uid:str(uid),version:num(v),received:{timestampValue:v===2?stamp:'2026-12-21T08:30:00Z'}}});
  enqueue({},404);
  enqueue(marks(false,2));
  const summary={version:2,received,total:50,returnedDay:Math.floor((Date.parse(stamp)+28800000)/86400000),gaps:[{id:first,mark:7,max:9}]};
  for(const row of await Promise.all([cloud.paperStatus(),cloud.paperStatus()]))assert.deepEqual(plain(row),summary);
  assert.deepEqual(calls.map(c=>c.path),[':batchGet',draftHeader,':batchGet',
    key('feedback',2)+'?mask.fieldPaths=uid&mask.fieldPaths=version'+
      Object.keys(items).flatMap(k=>['mark','skill'].map(f=>'&mask.fieldPaths=items.%60'+k+'%60.'+f)).join('')]);
  for(const i of [0,2])assert.deepEqual(calls[i].body,{documents:studentNames.slice(i,i+2),
    mask:{fieldPaths:['uid','version','received']}});
  assert.ok(calls.every(readOnly));
  cloud.logout();
  await login('student');
  enqueue({},404);
  assert.deepEqual(plain(await cloud.paperStatus()),{version:0});
  assert.equal(calls.length,2);
});

test('pending feedback, invalid receipt or mark references and sign-out are distinct states',async()=>{
  const {cloud,login,enqueue}=fixture();
  await login('student');
  enqueue(receipt(1));enqueue({},404);enqueue({},404);
  assert.deepEqual(plain(await cloud.paperStatus()),{version:1,received});
  for(const bad of [receipt(2),receipt(1,'peer')]){
    await login('student');enqueue(bad);enqueue({},404);
    await assert.rejects(cloud.paperStatus(),/receipt/i);
  }
  await login('student');
  enqueue(receipt(1));enqueue({},404);enqueue(marks(false,2));
  await assert.rejects(cloud.paperStatus(),/verify returned marks/);
  await login('student');
  let finish;
  enqueue(new Promise(resolve=>{finish=resolve;}),404);
  const pending=cloud.paperStatus();
  await new Promise(resolve=>setImmediate(resolve));
  cloud.logout();finish({});
  await assert.rejects(pending);
});

test('receipt reads reject gaps, duplicates and lost rows, and GET fallback keeps the same masks',async()=>{
  const {cloud,login,enqueue,calls,history}=fixture();
  await login('student');
  for(const transform of [rows=>rows.slice(1),rows=>[rows[1],rows[1]],
    ()=>[{missing:studentNames[0]},{found:receipt(2)}]]){
    history.transform=transform;
    enqueue(receipt(1));enqueue({},404);
    await assert.rejects(cloud.paperStatus(true),/receipt/i);
  }
  history.unsupported=true;
  enqueue(receipt(1));enqueue({},404);enqueue({},404);
  assert.equal((await cloud.paperStatus(true)).version,1);
  assert.deepEqual(calls.filter(c=>c.path.includes('/handins/')).map(c=>c.path),[1,2].map(v=>
    key('handins',v)+'?mask.fieldPaths=uid&mask.fieldPaths=version&mask.fieldPaths=received'));
});

test('a long history reopens in one receipt read and one feedback read without caching either body',async()=>{
  const {cloud,login,enqueue,calls}=fixture(true);
  await login('student');
  for(const firstOpen of [true,false]){
    calls.length=0;
    for(let n=1;n<=10;n++)enqueue(receipt(n));
    for(let n=1;n<=10;n++)if(n===10&&!firstOpen)enqueue(marks(false,n));else enqueue({},404);
    const copy=await cloud.paperWork().load();
    assert.equal(copy.versions.length,10);
    assert.equal(copy.feedback.length,firstOpen?0:1);
    const batches=calls.filter(c=>c.body?.documents?.some(d=>studentNames.includes(d)));
    assert.equal(batches.length,firstOpen?6:2);
    assert.deepEqual(batches.flatMap(c=>c.body.documents),studentNames);
  }
});

test('explicit refresh can see another tab’s new receipt without downloading answers or using the local clock',async()=>{
  const {cloud,login,enqueue,calls}=fixture();
  await login('student');
  enqueue({},404);
  assert.deepEqual(plain(await cloud.paperStatus()),{version:0});
  assert.deepEqual(plain(await cloud.paperStatus({type:'focus'})),{version:0});
  assert.equal(calls.length,2);
  const one=receipt(1);
  one.fields.submitted=num(0);
  enqueue(one);enqueue({},404);enqueue({},404);
  const [fresh,cached]=await Promise.all([cloud.paperStatus(true),cloud.paperStatus()]);
  assert.deepEqual(plain(fresh),{version:1,received});
  assert.equal(fresh,cached);
  assert.equal(calls.length,6);
  for(const call of calls.filter(c=>c.path.includes('/handins/')))
    assert.match(call.path,/\?mask.fieldPaths=uid&mask.fieldPaths=version&mask.fieldPaths=received$/);
  for(const value of [undefined,{timestampValue:'invalid'},{timestampValue:'2026-02-31T00:00:00Z'}]){
    one.fields.received=value;
    enqueue(one);enqueue({},404);enqueue({},404);
    assert.deepEqual(plain(await cloud.paperStatus(true)),{version:1});
  }
});

test('server times stay separate from strict paper versions and survive missing feedback',async()=>{
  const {cloud,login,enqueue,calls}=fixture(true);
  await login('student');
  const work=cloud.paperWork();
  const local='2026-12-21T00:00:00.000Z';
  const one=receipt(1),two=receipt(2);
  one.fields.received={timestampValue:local};two.fields.submitted=num(Date.parse(local));
  enqueue(one);enqueue(two);enqueue({},404);enqueue({},404);enqueue({},404);
  const result=await work.load();
  assert.deepEqual(plain(result.versions),[
    {version:1,submitted:received,answers:{[first]:'Answer 1'}},
    {version:2,submitted:local,answers:{[first]:'Answer 2'}}
  ]);
  assert.deepEqual(plain(result.received),{1:local,2:received});
  const reads=calls.length;
  assert.deepEqual(plain(await cloud.paperStatus()),{version:2,received});
  assert.equal(calls.length,reads);
  delete one.fields.received;
  enqueue(one);enqueue(two);enqueue({},404);enqueue({},503);enqueue({},404);
  const incomplete=await work.load();
  assert.equal(incomplete.feedbackUnavailable,true);
  assert.deepEqual(plain(incomplete.received),{2:received});
  assert.deepEqual(plain(incomplete.versions),plain(result.versions));
});

test('a new receipt uses the server transform and a lost one must match every answer and submission time',async()=>{
  const {cloud,login,enqueue,calls}=fixture(true);
  await login('student');
  const work=cloud.paperWork();
  enqueue({},404);
  await work.load();
  const answers=Object.fromEntries(Object.keys(items).map(k=>[k,'Example']));
  const submitted='2026-12-20T15:59:59.999Z';
  enqueue({writeResults:[{updateTime:submitted,transformResults:[{timestampValue:stamp}]}]});
  assert.deepEqual(plain(await work.submit({version:1,answers,submitted})),{received});
  const write=calls.at(-1).body.writes[0];
  assert.deepEqual(write.updateTransforms,[{fieldPath:'received',setToServerValue:'REQUEST_TIME'}]);
  assert.deepEqual(write.currentDocument,{exists:false});
  enqueue({writeResults:[{updateTime:submitted}]});
  const confirmed=receipt(2);
  confirmed.fields.submitted=num(Date.parse(submitted));
  confirmed.fields.answers.mapValue.fields=Object.fromEntries(Object.keys(items).map(k=>[k,str(answers[k])]));
  enqueue(confirmed);
  assert.deepEqual(plain(await work.submit({version:2,answers,submitted})),{received});
  assert.equal(calls.at(-1).path,key('handins',2));
  const actual=receipt(3);
  actual.fields.answers.mapValue.fields=Object.fromEntries(Object.keys(items).map(k=>[k,str(answers[k])]));
  const lost=()=>{enqueue({},503);enqueue(actual);return work.submit({version:3,answers,submitted});};
  await assert.rejects(lost());
  actual.fields.submitted=num(Date.parse(submitted));
  actual.fields.answers.mapValue.fields[first]=str('Another version');
  await assert.rejects(lost());
  actual.fields.answers.mapValue.fields[first]=str(answers[first]);
  assert.deepEqual(plain(await lost()),{received});
});

const responses=Object.fromEntries(Object.keys(items).map(k=>[k,k===first?'A first line':'']));
const pending={base:0,current:first,answers:responses};
const upload={version:1,submitted:received,answers:responses};
function exactReceipt(version=1){
  const doc=receipt(version);
  doc.fields.answers.mapValue.fields=Object.fromEntries(Object.entries(responses).map(([k,v])=>[k,str(v)]));
  return doc;
}

test('an uncertain submit can be checked read-only and updates the version and status exactly once',async()=>{
  const {cloud,login,enqueue,calls,enqueueDraft}=fixture(true);
  await login('student');
  const work=cloud.paperWork();
  enqueue({},404);enqueueDraft(accountCopy());
  await work.load();
  calls.length=0;
  enqueue({writeResults:[{updateTime:stamp}]});enqueue({},503);
  await assert.rejects(work.submit(upload,stamp),{code:'unavailable',stage:'receipt',sendCode:'unavailable',receiptCode:'503'});
  enqueue({},404);
  assert.equal(await work.checkReceipt(upload),null);
  enqueue(exactReceipt());
  assert.deepEqual(plain(await work.checkReceipt(upload)),{received});
  assert.deepEqual(calls.map(c=>c.method),['POST','GET','GET','GET']);
  assert.ok(calls.slice(1).every(c=>c.path===key('handins')&&!c.body));
  await assert.rejects(work.submit(upload,stamp),{code:'conflict'});
  enqueue(exactReceipt());enqueue({},404);enqueue({},404);
  assert.deepEqual(plain(await cloud.paperStatus()),{version:1,received});
  enqueue({writeResults:[{updateTime:later}]});
  assert.equal((await work.saveDraft({...pending,base:1},null)).stamp,later);
  enqueue(exactReceipt());
  await work.checkReceipt(upload);
  await assert.rejects(work.submit({...upload,version:2},null),{code:'conflict'});
});

test('receipt lookup rejects foreign, partial or modified receipts and survives a confirmed miss',async()=>{
  const {cloud,login,enqueue,calls}=fixture(true);
  await login('student');
  const work=cloud.paperWork();
  enqueue({},404);await work.load();calls.length=0;
  for(const change of [
    d=>d.name+='-other',d=>d.fields.uid=str('other'),d=>d.fields.version=num(2),
    d=>d.fields.submitted=num(Date.parse(received)+1),
    d=>d.fields.answers.mapValue.fields[first]=str('different'),
    d=>delete d.fields.answers.mapValue.fields[first],d=>d.fields.answers.mapValue.fields.extra=str('extra')
  ]){
    const doc=exactReceipt();change(doc);enqueue(doc);
    await assert.rejects(work.checkReceipt(upload),{code:'conflict',receiptCode:'conflict'});
  }
  const absent=exactReceipt();delete absent.fields.received;enqueue(absent);
  await assert.rejects(work.checkReceipt(upload),{code:'unavailable'});
  const n=calls.length;
  for(const value of [{version:11},{version:'../other'},{submitted:'bad'},{answers:{}}])
    await assert.rejects(work.checkReceipt({...upload,...value}),{code:'invalid'});
  assert.equal(calls.length,n);
  enqueue({},404);
  assert.equal(await work.checkReceipt(upload),null);
  assert.ok(calls.every(c=>c.method==='GET'&&c.path===key('handins')));
  enqueue({writeResults:[{updateTime:stamp,transformResults:[{timestampValue:stamp}]}]});
  assert.deepEqual(plain(await work.submit(upload)),{received});
  assert.equal(calls.filter(c=>c.method==='POST').length,1);
});

test('failed checks never disclose transport details or infer a missing receipt from a session change',async()=>{
  const {cloud,login,enqueue,calls}=fixture(true);
  await login('student');
  const work=cloud.paperWork();
  enqueue({},404);await work.load();
  for(const [status,code] of [[403,'permission'],[429,'quota'],[503,'unavailable'],[401,'session']]){
    enqueue({error:{message:'private data'}},status);
    await assert.rejects(work.checkReceipt(upload),e=>e.code===code&&e.stage==='receipt'&&e.status===status&&e.receiptCode===String(status)&&
      !String(e).includes('private data')&&!JSON.stringify(e).includes(uid));
  }
  for(const [name,code] of [['AbortError','timeout'],['TypeError','network']]){
    const interrupted={then(resolve,reject){reject(Object.assign(Error('private data'),{name}));}};
    enqueue(interrupted);enqueue({},404);
    await assert.rejects(work.submit(upload),{code,stage:'submit',sendCode:code,receiptCode:'404'});
    enqueue(interrupted);
    await assert.rejects(work.checkReceipt(upload),{code,stage:'receipt',receiptCode:code});
    enqueue({},429);enqueue(interrupted);
    await assert.rejects(work.submit(upload),{code,stage:'receipt',sendCode:'429',receiptCode:code});
  }
  enqueue({error:{status:'INVALID_ARGUMENT',message:'private data'}},400);enqueue({},404);
  await assert.rejects(work.submit(upload),{code:'invalid',stage:'submit',sendCode:'400',receiptCode:'404'});
  enqueue({error:{message:'private data'}},400);enqueue({error:{message:'private data'}},503);
  await assert.rejects(work.submit(upload),e=>e.sendCode==='400'&&e.receiptCode==='503'&&
    !String(e).includes('private data')&&!JSON.stringify(e).includes('private data'));
  enqueue({},409);enqueue({},404);
  await assert.rejects(work.submit(upload),{code:'conflict',sendCode:'409',receiptCode:'404'});
  enqueue({},503);enqueue(receipt(1));
  await assert.rejects(work.submit(upload),{code:'conflict',sendCode:'503',receiptCode:'conflict'});
  await login('student');
  await assert.rejects(work.checkReceipt(upload),{code:'session'});
  await assert.rejects(work.submit(upload),{code:'session'});
  assert.equal(calls.length,0);
});

function accountCopy(version=1,updateTime=stamp){
  const fields=Object.fromEntries(Object.entries(responses).map(([k,v])=>[k,str(v)]));
  return {name:root+accountPath,updateTime,fields:{version:num(version),current:str(first),
    updated:{timestampValue:received},answers:{mapValue:{fields}}}};
}

test('an explicit account save writes only answers and position then clears on the same hand-in',async()=>{
  const {cloud,login,enqueue,enqueueDraft,calls}=fixture(true);
  await login('student');
  const work=cloud.paperWork();
  await assert.rejects(work.saveDraft(pending,null),{code:'conflict'});
  enqueue({},404);
  const {accountDraft,draftUnavailable}=await work.load();
  assert.equal(accountDraft,null);
  assert.equal(draftUnavailable,false);
  assert.ok(calls.every(readOnly));
  const {updated,...fields}=accountCopy().fields;
  enqueue({writeResults:[{updateTime:stamp}]});
  const saved=await work.saveDraft({...pending,notes:'never send this'},null);
  assert.deepEqual(plain(saved),{...pending,stamp});
  assert.deepEqual(calls.at(-1).body.writes,[{update:{name:root+accountPath,fields},
    currentDocument:{exists:false},updateTransforms:[{fieldPath:'updated',setToServerValue:'REQUEST_TIME'}]}]);
  enqueue({},404);enqueueDraft({name:root+accountPath,fields:{version:num(1)}});
  assert.deepEqual(plain(await cloud.paperStatus()),{version:0,draftVersion:1});
  assert.equal(calls.at(-1).path,draftHeader);
  enqueue({writeResults:[{updateTime:later}]});
  const revised={...responses,[first]:'Another line'};
  await work.saveDraft({...pending,answers:revised},stamp);
  assert.deepEqual(calls.at(-1).body.writes[0].currentDocument,{updateTime:stamp});
  await assert.rejects(work.submit(upload,stamp),{code:'conflict'});
  enqueue({writeResults:[{updateTime:later,transformResults:[updated]},{}]});
  assert.deepEqual(plain(await work.submit({...upload,answers:revised},later)),{received});
  const [write,remove]=calls.at(-1).body.writes;
  assert.equal(write.update.name,root+key('handins'));
  assert.deepEqual(write.currentDocument,{exists:false});
  assert.deepEqual(remove,{delete:root+accountPath,currentDocument:{updateTime:later}});
  enqueue(receipt(1));enqueue({},404);enqueue({},404);
  assert.deepEqual(plain(await cloud.paperStatus()),{version:1,received});
});

test('a revision draft stays separate from receipts, and removal is conditional on its precise stamp',async()=>{
  const {cloud,login,enqueue,enqueueDraft,calls}=fixture(true);
  await login('student');
  const work=cloud.paperWork();
  enqueue(receipt(1));enqueue({},404);enqueue({},404);enqueueDraft(accountCopy(2));
  const data=await work.load(),reads=calls.length;
  assert.deepEqual(plain(data.accountDraft),{...pending,base:1,stamp});
  assert.equal(data.versions[0].answers[first],'Answer 1');
  assert.deepEqual(plain(await cloud.paperStatus()),{version:1,received,draftVersion:2});
  await assert.rejects(work.submit({...upload,version:2}),{code:'conflict'});
  await assert.rejects(work.removeDraft(later),{code:'conflict'});
  await assert.rejects(work.saveDraft(pending,stamp),{code:'conflict'});
  assert.equal(calls.length,reads);
  enqueue({writeResults:[{}]});
  assert.equal(await work.removeDraft(stamp),null);
  assert.deepEqual(calls.at(-1).body.writes,[{delete:root+accountPath,currentDocument:{updateTime:stamp}}]);
  enqueue(receipt(1));enqueue({},404);enqueue({},404);
  assert.deepEqual(plain(await cloud.paperStatus()),{version:1,received});
});

test('an unreadable or foreign draft keeps the paper editable locally and blocks unreviewed writes',async()=>{
  const {cloud,login,enqueue,enqueueDraft,calls}=fixture(true);
  await login('student');
  const work=cloud.paperWork();
  const bad=accountCopy();
  bad.fields.answers.mapValue.fields[first]=str('x'.repeat(4001));
  for(const row of [null,bad,accountCopy(2),{...accountCopy(),name:root+accountPath+'-other'}]){
    enqueue({},404);enqueueDraft(row,row?200:503);
    const page=await work.load();
    assert.equal(page.pack.items.length,8);
    assert.equal(page.accountDraft,null);
    assert.equal(page.draftUnavailable,true);
    await assert.rejects(work.saveDraft(pending,null),{code:'conflict'});
    await assert.rejects(work.submit(upload),{code:'conflict'});
    await assert.rejects(work.removeDraft(stamp),{code:'conflict'});
  }
  assert.ok(calls.every(readOnly));
  enqueue({},404);
  await work.load();
  await login('student','g12');
  await assert.rejects(work.saveDraft(pending,null),/Signed out/);
  assert.throws(()=>cloud.paperWork(),/G11/);
  await assert.rejects(cloud.paperStatus(),/G11/);
  assert.equal(calls.length,0);
});

test('a dropped response acknowledges only an identical draft and leaves a newer device copy untouched',async()=>{
  const {cloud,login,enqueue,enqueueDraft,calls}=fixture(true);
  await login('student');
  const work=cloud.paperWork();
  enqueue({},404);
  await work.load();
  for(const answers of [{}, {...responses,extra:'x'}, {...responses,[first]:'\x00'},{...responses,[first]:' '}]){
    await assert.rejects(work.saveDraft({...pending,answers},null),/answers/);
  }
  assert.ok(calls.every(readOnly));
  enqueue({},503);enqueueDraft(accountCopy());
  assert.deepEqual(plain(await work.saveDraft(pending,null)),{...pending,stamp});
  const newer=accountCopy(1,later);
  newer.fields.current=str(Object.keys(items)[1]);
  enqueue({},409);enqueueDraft(newer);
  await assert.rejects(work.saveDraft(pending,stamp),{code:'conflict'});
  enqueue({},409);enqueueDraft(newer);
  await assert.rejects(work.removeDraft(stamp),{code:'conflict'});
  enqueue({},403);enqueue({},404);
  await assert.rejects(work.submit(upload,stamp),{code:'conflict'});
  assert.equal(calls.filter(c=>c.method==='POST'&&!readOnly(c)).length,4);
});

test('teacher joins drafts and feedback to the exact roster receipt and rejects ambiguous codes',async()=>{
  const {login,roster,calls}=fixture();
  await login('teacher');
  const joined=await roster([receipt(2),receipt(1,'other'),receipt(1)],[marks(true,2)],[marks()]);
  const row=version=>({version,submitted:received,received,answers:{[first]:'Answer '+version}});
  assert.deepEqual(plain(joined),{roster:[profile,'CS-BBBBBBBB'],homework:[{profile,versions:[
    {...row(1),feedback:{version:1,items,stamp}},{...row(2),draft:{version:2,items:partial,stamp}}
  ]}]});
  assert.match(calls[0].path,/^\/members\?.*mask.fieldPaths=role&mask.fieldPaths=code&mask.fieldPaths=course&mask.fieldPaths=preview$/);
  await assert.rejects(roster([],[],[],profile),/Duplicate/);
  await assert.rejects(roster([{...receipt(1),name:root+key('handins',2)}]),/Invalid submission/);
});

test('a teacher must load the roster and provide a valid version, mode and marks before writing',async()=>{
  const {cloud,login,roster,calls}=fixture();
  await login('teacher');
  const save=(v,rows=items,opts=options)=>cloud.savePaperMarks(profile,v,rows,opts);
  await assert.rejects(save(1),/Select/);
  await roster();calls.length=0;
  for(const v of [0,11,1.5,'1'])await assert.rejects(save(v),/Select/);
  await assert.rejects(save(1,items,{...options,publish:'false'}),/Select/);
  await assert.rejects(cloud.savePaperMarks('other',1,items,options),/Select/);
  for(const bad of [partial,{...items,extra:{}},...[-1,10,1.5,'0'].map(mark=>({...items,[first]:{mark,comment:''}})),
    {...items,[first]:{mark:1,comment:'x'.repeat(401)}},{...items,[first]:{mark:1,comment:'\x00'}}]){
    await assert.rejects(save(1,bad),/marks and comments/);
  }
  assert.equal(calls.length,0);
});

test('teacher writes atomically verify the untouched record without a privileged server lock',async()=>{
  const {cloud,login,roster,enqueue,calls}=fixture();
  await login('teacher');await roster();calls.length=0;
  const save=(rows,opts)=>cloud.savePaperMarks(profile,1,rows,opts);
  const write=(isDraft,pre)=>({update:{name:isDraft?draft:feedback,fields:marks(isDraft).fields},
    currentDocument:pre,updateTransforms:[{fieldPath:'received',setToServerValue:'REQUEST_TIME'}]});
  const commit=writes=>({method:'POST',path:':commit',body:{writes}});
  enqueue({writeResults:[{updateTime:stamp},{}]});
  assert.deepEqual(plain(await save(partial,{...options,publish:false})),{draft:{version:1,items:partial,stamp},feedback:null});
  assert.deepEqual(calls.splice(0),[commit([write(true,{exists:false}),{verify:feedback,currentDocument:{exists:false}}])]);
  enqueue({writeResults:[{updateTime:later},{}]});
  assert.deepEqual(plain(await save(items,{...options,draftStamp:stamp})),{draft:null,feedback:{version:1,items,stamp:later}});
  assert.deepEqual(calls.splice(0),[commit([write(false,{exists:false}),{delete:draft,currentDocument:{updateTime:stamp}}])]);
  enqueue({writeResults:[{updateTime:later}]});
  await save(items,{...options,feedbackStamp:stamp});
  assert.deepEqual(calls.splice(0),[commit([write(false,{updateTime:stamp}),{verify:draft,currentDocument:{exists:false}}])]);
  const feedbackSnapshot={version:1,items,stamp:later};
  enqueue({writeResults:[{updateTime:stamp},{}]});
  assert.deepEqual(plain(await save(partial,{...options,publish:false,feedbackStamp:later,feedbackSnapshot})),
    {draft:{version:1,items:partial,stamp},feedback:feedbackSnapshot});
  assert.deepEqual(calls,[commit([write(true,{exists:false}),{verify:feedback,currentDocument:{updateTime:later}}])]);
});

test('stale drafts, stale feedback and aborted commits cannot overwrite another tab',async()=>{
  const {cloud,login,roster,enqueue,calls}=fixture();
  await login('teacher');await roster();calls.length=0;
  for(const change of [{draftStamp:later},{feedbackStamp:later},{draftStamp:null},{}]){
    enqueue({error:{status:'ABORTED'}},409);
    await assert.rejects(cloud.savePaperMarks(profile,1,items,{publish:true,draftStamp:stamp,feedbackStamp:stamp,...change}),
      e=>e.code==='conflict');
    assert.deepEqual(calls.splice(0).map(c=>c.path),[':commit']);
  }
});

test('bulk return checks that a newer submission has not appeared in the same atomic request',async()=>{
  const {cloud,login,roster,enqueue,calls}=fixture();
  await login('teacher');await roster();calls.length=0;
  enqueue({error:{status:'FAILED_PRECONDITION'}},400);
  await assert.rejects(cloud.savePaperMarks(profile,1,items,{...options,latestOnly:true}),{code:'conflict'});
  assert.equal(calls.length,1);
  assert.equal(calls[0].path,':commit');
  assert.deepEqual(calls[0].body.writes.at(-1),
    {verify:root+key('handins',2),currentDocument:{exists:false}});
});

test('copied marks are bound to a specific earlier return for this learner',async()=>{
  const {cloud,login,roster,enqueue,calls}=fixture();
  await login('teacher');await roster([receipt(1),receipt(2)],[],[marks()]);calls.length=0;
  const save=previous=>cloud.savePaperMarks(profile,2,items,{...options,previous});
  for(const version of [0,2,3,'1'])await assert.rejects(save({version,stamp}),/earlier/);
  assert.equal(calls.length,0);
  const target=root+key('feedback',2),scratch=root+key('markDrafts',2);
  enqueue({error:{status:'FAILED_PRECONDITION'}},400);
  await assert.rejects(save({version:1,stamp:later}),e=>e.code==='conflict');
  assert.deepEqual(calls.map(c=>c.path),[':commit']);
  assert.deepEqual(calls[0].body.writes[2].currentDocument,{updateTime:later});
  calls.length=0;
  enqueue({writeResults:[{updateTime:later},{},{}]});
  const fresh=await save({version:1,stamp});
  assert.equal(fresh.feedback.version,2);
  assert.deepEqual(calls[0].body.writes.map(w=>w.update?.name||w.verify),[target,scratch,feedback]);
  assert.deepEqual(calls[0].body.writes[2].currentDocument,{updateTime:stamp});
});
