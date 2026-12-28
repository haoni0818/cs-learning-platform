// Private release tool. The input, credentials and generated documents stay
// outside the web bundle. Running with just a path is an offline check.
import {createReadStream} from 'node:fs';
import {realpath,stat} from 'node:fs/promises';
import {createInterface} from 'node:readline';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import {resolve,relative,isAbsolute,sep} from 'node:path';
import {setTimeout as wait} from 'node:timers/promises';

const project='cs9618-feedback-7i6ef1';
const db='projects/'+project+'/databases/(default)/documents';
const root=db+'/paperBanks/9618-v1';
// A new release needs a fresh review of the source editions and the homework locks.
const approved='dce9f740e083495677a19a3bd1b3270560ed3f10cc1ee04ef53a7e5602fe2eb3';
const protectedIds=new Set(['9618_s24_13_q1','9618_w22_13_q9','9618_w23_12_q3','9618_s25_12_q2',
  '9618_s22_11_q1','9618_s23_12_q4','9618_s26_13_q6','9618_w25_11_q1']);
function check(ok,reason){if(!ok)throw Error(reason);}
function keys(value,names){
  return value&&typeof value==='object'&&!Array.isArray(value)&&
    Object.keys(value).length===names.length&&names.every(k=>Object.hasOwn(value,k));
}
const label=s=>typeof s==='string'&&s.trim().length&&s.length<=180&&!/[\x00-\x1f\x7f@<>]|https?:|CS-[0-9A-F]{8}/i.test(s);
const digest=items=>createHash('sha256').update(items.join(' ')).digest('hex');
function images(list){
  check(Array.isArray(list)&&list.length>0,'Empty image set');
  for(const url of list){
    const pre='data:image/webp;base64,';
    check(typeof url==='string'&&url.startsWith(pre)&&url.length<=760000,'Invalid image field');
    const b=Buffer.from(url.slice(pre.length),'base64');
    check(b.length>=26&&b.toString('base64')===url.slice(pre.length)&&b.toString('ascii',0,4)==='RIFF'&&
      b.readUInt32LE(4)===b.length-8&&b.toString('ascii',8,16)==='WEBPVP8L'&&b[20]===47,'Invalid lossless image');
    const n=b.readUInt32LE(16),bits=b.readUInt32LE(21),w=1+(bits&16383),h=1+((bits>>>14)&16383);
    check(n>=6&&20+n+n%2===b.length&&(!(n%2)||b.at(-1)===0)&&!(bits>>>29)&&
      w<=12000&&h<=12000&&w*h<=16000000,'Invalid image size');
  }
}
export function chunks(list){
  const groups=[];
  let size=0;
  for(const value of list){
    const bytes=Buffer.byteLength(value)+3;
    if(!groups.length||size+bytes>949900){groups.push([]);size=0;}
    groups.at(-1).push(value);size+=bytes;
  }
  check(groups.length>0&&groups.length<=12,'Too many mark scheme chunks');
  return groups.map((images,i)=>({images,index:i+1,count:groups.length}));
}
function document(name,payload,extra={}){
  const data=JSON.stringify(payload);
  check(Buffer.byteLength(data)<=950000,'Oversize document');
  return {name,fields:{data:{stringValue:data},...extra}};
}
export async function prepare(source){
  const file=await realpath(source);
  const folder=await realpath(fileURLToPath(new URL('../',import.meta.url)));
  const rel=relative(folder,file);
  check((isAbsolute(rel)||rel.startsWith('..'+sep))&&(await stat(file)).isFile(),'Use a private input file outside the repository');
  const catalogue=[],docs=[],seen=new Set(),totals=new Map(),copies=[],blocked=new Set();
  let files=0;
  const hash=createHash('sha256'),sourceStream=createReadStream(file);
  sourceStream.on('data',block=>hash.update(block));
  const input=createInterface({input:sourceStream,crlfDelay:Infinity});
  for await(const line of input){
    const row=JSON.parse(line);
    check(keys(row,['meta','question','scheme']),'Unexpected release fields');
    const {meta:m,question:q,scheme:s}=row;
    check(keys(m,['id','marks','topic','chapters','tags','locked'])&&
      /^9618_(?:[sw]2[1-5]|s26)_[1-4][1-3]_q[1-9]\d?$/.test(m.id)&&!seen.has(m.id)&&
      Number.isInteger(m.marks)&&m.marks>0&&m.marks<=75&&label(m.topic)&&
      Array.isArray(m.chapters)&&m.chapters.length>0&&m.chapters.every(n=>Number.isInteger(n)&&n>=1&&n<=20)&&
      Array.isArray(m.tags)&&m.tags.length<=8&&m.tags.every(label)&&typeof m.locked==='boolean','Invalid metadata');
    check(keys(q,['images','files'])&&keys(s,['images'])&&Array.isArray(q.files)&&q.files.length<=7,'Invalid material fields');
    const names=new Set();
    for(const f of q.files){
      check(keys(f,['name','base64'])&&typeof f.name==='string'&&f.name.length<=80&&
        /^[A-Za-z0-9_ -]+\.txt$/i.test(f.name)&&!names.has(f.name.toLowerCase())&&
        typeof f.base64==='string'&&f.base64.length<=12000,'Invalid support file');
      const b=Buffer.from(f.base64,'base64');
      check(b.toString('base64')===f.base64&&!b.includes(0),'Invalid support data');
      names.add(f.name.toLowerCase());files++;
    }
    images(q.images);images(s.images);
    const signatures=[digest(q.images),digest(s.images)];
    if(protectedIds.has(m.id))for(const sig of signatures)blocked.add(sig);
    copies.push({signatures,locked:m.locked});
    const [paper,number]=m.id.split('_q');
    if(!totals.has(paper))totals.set(paper,{max:0,numbers:[]});
    totals.get(paper).numbers.push(Number(number));totals.get(paper).max+=m.marks;
    seen.add(m.id);catalogue.push(m);
    docs.push(document(root+'/questions/'+m.id,q,{locked:{booleanValue:m.locked}}));
    for(const chunk of chunks(s.images))docs.push(document(root+'/schemes/'+m.id+'/chunks/'+chunk.index,chunk));
  }
  check(catalogue.length===970&&totals.size===130&&[...protectedIds].every(id=>seen.has(id))&&files===47,'Incomplete release');
  check(copies.every(c=>c.locked||!c.signatures.some(s=>blocked.has(s))),'Unprotected assignment duplicate');
  for(const {max,numbers} of totals.values()){
    check(max===75&&Math.max(...numbers)===numbers.length,'Score or numbering mismatch');
  }
  const summary={papers:totals.size,questions:catalogue.length,locked:catalogue.filter(m=>m.locked).length,
    files,documents:docs.length+1,bytes:docs.reduce((n,d)=>n+Buffer.byteLength(d.fields.data.stringValue),0)};
  return {index:document(root,catalogue),docs,summary,fingerprint:hash.digest('hex')};
}
async function credential(cli){
  const pkg=resolve(cli,'lib'),require=createRequire(import.meta.url);
  const auth=require(resolve(pkg,'auth')),opts={project},user=auth.getGlobalDefaultAccount();
  check(user,'Local Firebase CLI login required');
  auth.setActiveAccount(opts,user);
  await require(resolve(pkg,'requireAuth')).requireAuth(opts,true);
  const {access_token}=await auth.getAccessToken(user.tokens.refresh_token,require(resolve(pkg,'api')).getScopes());
  check(access_token,'Credential unavailable');
  return access_token;
}
// A failed or interrupted run may resume identical documents. No overwrite,
// patch or delete is permitted. Publish the catalogue only after read-back.
export async function release(pack,cli,apply){
  check(pack.fingerprint===approved,'Unexpected bank fingerprint');
  const token=await credential(cli);
  async function call(action,payload){
    for(let n=0;n<5;n++){
      let res;
      try{
        res=await fetch('https://firestore.googleapis.com/v1/'+db+':'+action,{
          method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},
          body:JSON.stringify(payload),redirect:'error',signal:AbortSignal.timeout(70000)
        });
        if(res.ok)return await res.json();
        if(res.status===409&&action==='commit')return null;
        await res.body.cancel();
      }catch{res=null;}
      if(res&&res.status!==429&&res.status<500)throw Error('Firestore HTTP '+res.status);
      await wait(900*2**n);
    }
    throw Error('Cannot verify Firestore response');
  }
  async function compare(list){
    const needed=new Map(list.map(d=>[d.name,d]));
    const rows=await call('batchGet',{documents:[...needed.keys()]});
    const missing=[];
    for(const row of rows){
      const d=needed.get(row.found?.name||row.missing);
      check(d,'Unexpected response');
      needed.delete(d.name);
      if(row.missing){missing.push(d);continue;}
      const f=row.found.fields;
      check(keys(f,Object.keys(d.fields))&&f.data?.stringValue===d.fields.data.stringValue&&
        f.locked?.booleanValue===d.fields.locked?.booleanValue,'Published material differs. Choose a new release.');
    }
    check(!needed.size,'Missing response');
    return missing;
  }
  const fresh=(await compare([pack.index])).length>0;
  check(!fresh||apply,'Release not published');
  async function ensure(list){
    if(fresh){
      const writes=items=>items.map(update=>({update,currentDocument:{exists:false}}));
      const result=await call('commit',{writes:writes(list)});
      if(!result){
        const missing=await compare(list);
        if(missing.length)await call('commit',{writes:writes(missing)});
      }
    }
    check(!(await compare(list)).length,'Read-back incomplete');
  }
  const batches=[];
  let bytes=0;
  for(const d of pack.docs){
    const size=Buffer.byteLength(JSON.stringify(d))+100;
    if(!batches.length||bytes+size>3600000||batches.at(-1).length>=100){batches.push([]);bytes=0;}
    batches.at(-1).push(d);bytes+=size;
  }
  let completed=0;
  async function worker(){
    while(batches.length){
      const list=batches.shift();
      await ensure(list);
      const previous=completed;
      completed+=list.length;
      if(Math.floor(completed/200)>Math.floor(previous/200))console.log('Verified',completed,'of',pack.docs.length);
    }
  }
  await Promise.all([worker(),worker(),worker()]);
  await ensure([pack.index]);
  console.log('Read back every question, scheme and catalogue entry.');
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  (async()=>{
    const [file,mode,id,cli]=process.argv.slice(2);
    const pack=await prepare(file);
    console.log(pack.summary,pack.fingerprint);
    if(!mode)return;
    check(['--apply','--verify'].includes(mode)&&id===project&&cli,'Confirm the exact class project and CLI path');
    await release(pack,cli,mode==='--apply');
  })().catch(e=>{
    console.error(/^[a-zA-Z0-9 .-]{1,95}$/.test(e.message)?e.message:'Release input or verification failed.');
    process.exitCode=1;
  });
}
