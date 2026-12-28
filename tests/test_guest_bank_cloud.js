'use strict';

// This fixture cannot reach an external account, bucket or Firestore server.
const assert=require('node:assert/strict');
const test=require('node:test');
const vm=require('node:vm');
const {readFileSync}=require('node:fs');
const path=require('node:path');
const source=readFileSync(path.join(__dirname,'../deploy/vercel/cloud.js'),'utf8');
const root='projects/__PUBLIC_PROJECT__/databases/(default)/documents';
const bank='/paperBanks/9618-v1',uid='fixture',code='CS-AAAAAAAA';
const main='9618_w23_41_q1',assigned='9618_s24_13_q1',duplicate='9618_w23_41_q2';
const question=id=>bank+'/questions/'+id,scheme=(id,i)=>bank+'/schemes/'+id+'/chunks/'+i;
const receipt=bank+'/attempts/'+uid+'/questions/'+main;
const stamp='2026-12-21T08:00:00Z',str=stringValue=>({stringValue});
const doc=(url,data,locked)=>({name:root+url,fields:{data:str(JSON.stringify(data)),
  ...(locked===undefined?{}:{locked:{booleanValue:locked}})}});
async function fixture(role='student'){
  const calls=[],queue=[],window={};
  const enqueue=(value,status=200)=>queue.push({value,status});
  const fetch=async(url,opts)=>{
    const response=(data,status=200)=>({ok:status===200,status,json:async()=>data});
    if(url.includes('accounts:signInWithPassword?'))return response({localId:uid,idToken:'fixture'});
    const base='https://firestore.googleapis.com/v1/'+root;
    assert.ok(url.startsWith(base));
    assert.equal(opts.headers.Authorization,'Bearer fixture');
    assert.equal(opts.cache,'no-store');
    if(url.startsWith(base+'/members/'+uid))
      return response({fields:{code:str(code),role:str(role),course:str('g12')}});
    calls.push({url:url.slice(base.length),method:opts.method,body:opts.body&&JSON.parse(opts.body)});
    assert.ok(queue.length,'Unplanned fetch');
    const {value,status}=queue.shift();
    return response(await value,status);
  };
  vm.runInNewContext(source,{window,fetch,location:new URL('https://example.invalid/'),URL,
    AbortController,setTimeout,clearTimeout,TextEncoder,atob,btoa,Blob});
  const cloud=window.ClassCloud;
  assert.throws(()=>cloud.pastPapers());
  await cloud[role+'Login'](code,'fixture');
  return {cloud,api:cloud.pastPapers(),calls,enqueue};
}

function webp(width=1,height=1){
  const b=Buffer.alloc(26);
  b.write('RIFF');b.writeUInt32LE(18,4);b.write('WEBPVP8L',8);
  b.writeUInt32LE(6,16);b[20]=47;b.writeUInt32LE(width-1|((height-1)<<14),21);
  return 'data:image/webp;base64,'+b.toString('base64');
}
const images=[webp()],files=[{name:'Input 1.txt',base64:'Wg=='},{name:'Output.txt',base64:''}];
const catalogue=()=>Array.from({length:970},(_,n)=>({
  id:[assigned,main,duplicate][n]||'9618_s'+(10+Math.floor(n/80))+'_31_q'+(n%80+1),
  chapters:[1,20],topic:'Example',tags:[],marks:2,locked:n===2
}));

test('only listed IDs, locked duplicates and homework stay protected',async()=>{
  const {api,enqueue,calls}=await fixture();
  enqueue(doc(bank,catalogue()));
  const rows=await api.list();
  assert.equal(rows.length,970);
  assert.equal(rows[0].locked,true);
  rows[2].locked=false;
  for(const blocked of [assigned,duplicate]){
    await assert.rejects(api.attempt(blocked),/homework/);
    await assert.rejects(api.scheme(blocked),/homework/);
  }
  for(const other of [main+'/../x','9618_s11_54_q2','9618_w11_21_q1'])await assert.rejects(api.question(other));
  assert.deepEqual(calls.map(c=>c.url),[bank]);
  enqueue(doc(question(assigned),{images,files},true));
  assert.equal((await api.question(assigned)).files[1].base64,'');
  for(const change of [{marks:0},{id:main},{chapters:[21]},{uid},{topic:''}]){
    const data=catalogue();
    Object.assign(data[0],change);
    enqueue(doc(bank,data));
    await assert.rejects(api.list());
  }
  enqueue(doc(bank,catalogue().slice(1)));
  await assert.rejects(api.list());
});

test('only well formed local pages and plain text attachments are returned',async()=>{
  const {api,enqueue}=await fixture();
  const bad=[
    {images:['https://example.invalid/']},{images:[webp(4096,4096)]},{images:[webp(12001)]},
    {images:[]},{files:[{name:'../a.txt',base64:''}]},{files:[{name:'a.txt',base64:'?'}]},
    {files:[{name:'a.txt',base64:'A'.repeat(12004)}]},{files:[...files,files[1]]},
    {files:[{name:'a.html',base64:''}]},{answers:[]}
  ];
  for(const patch of bad){
    enqueue(doc(question(main),{images,files,...patch},false));
    await assert.rejects(api.question(main));
  }
  for(const invalid of [doc(question(main),{images,files}),doc(question(assigned),{images,files},true)]){
    enqueue(invalid);
    await assert.rejects(api.question(main));
  }
  enqueue(doc(question(main),{images,files},true));
  assert.equal((await api.question(main)).images[0],images[0]);
  await assert.rejects(api.attempt(main),/homework/);
});

test('attempt creates one server timestamp and verifies only the same receipt on conflict',async()=>{
  const {api,enqueue,calls}=await fixture();
  enqueue({writeResults:[{updateTime:stamp}]});
  await api.attempt(main,'not uploaded');
  assert.deepEqual(calls[0],{url:':commit',method:'POST',body:{writes:[
    {update:{name:root+receipt,fields:{}},currentDocument:{exists:false},
      updateTransforms:[{fieldPath:'received',setToServerValue:'REQUEST_TIME'}]}
  ]}});
  const fields={received:{timestampValue:stamp}};
  enqueue({},409);
  enqueue({name:root+receipt,fields});
  await api.attempt(main);
  assert.equal(calls[2].url,receipt);
  enqueue({},403);
  enqueue({name:root+receipt+'x',fields});
  await assert.rejects(api.attempt(main));
  enqueue({},403);
  await assert.rejects(api.scheme(main));
});

test('teacher reads protected schemes in order with strict chunk bounds and account binding',async()=>{
  const {cloud,api,enqueue,calls}=await fixture('teacher');
  await assert.rejects(api.attempt(main));
  const chunk=(index,extra={})=>doc(scheme(assigned,index),{images:[webp(index)],index,count:2,...extra});
  enqueue(chunk(1));enqueue(chunk(2));
  const guide=await api.scheme(assigned);
  assert.deepEqual([...guide.images],[webp(),webp(2)]);
  assert.deepEqual(calls.map(c=>c.url),[scheme(assigned,1),scheme(assigned,2)]);
  for(const invalid of [{count:13},{index:2},{count:0},{images:['界'.repeat(320000)]}]){
    enqueue(chunk(1,invalid));
    await assert.rejects(api.scheme(assigned));
  }
  enqueue(chunk(1));enqueue(chunk(2,{count:1}));
  await assert.rejects(api.scheme(assigned));
  let finish;
  enqueue(new Promise(resolve=>{finish=resolve;}));
  const pending=api.scheme(assigned);
  await new Promise(resolve=>setImmediate(resolve));
  await cloud.logout();
  finish(chunk(1,{count:1}));
  await assert.rejects(pending,/Signed out/);
  await assert.rejects(api.list(),/Signed out/);
});
