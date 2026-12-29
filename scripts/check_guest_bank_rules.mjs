// firebase emulators:exec --project demo-attendance-9618 --only auth,firestore "node scripts/check_guest_bank_rules.mjs"
// Synthetic fixtures only. No production host, key, source image or account.
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
const project='demo-attendance-9618';
assert.equal(process.env.GCLOUD_PROJECT,project);
function local(name){
  const host=process.env[name];
  assert.match(host,/^127\.0\.0\.1:\d{2,5}$/);
  return 'http://'+host;
}
const auth=local('FIREBASE_AUTH_EMULATOR_HOST'),fire=local('FIRESTORE_EMULATOR_HOST');
const db=fire+'/v1/projects/'+project+'/databases/(default)/documents';
const source=(await readFile(new URL('../deploy/vercel/cloud.js',import.meta.url),'utf8'))
  .replace('__PUBLIC_PROJECT__',project).replace('__PUBLIC_BROWSER_KEY__','fixture');
async function request(path,token,method='GET',body,status=200){
  const url=path==='signup'?auth+'/identitytoolkit.googleapis.com/v1/accounts:signUp?key=fixture':db+path;
  const headers={'Content-Type':'application/json'};
  if(token)headers.Authorization='Bearer '+token;
  const r=await fetch(url,{method,headers,body:JSON.stringify(body),redirect:'error'});
  assert.equal(r.status,status,method+' should return '+status);
  if(r.ok)return r.json();
}
const str=stringValue=>({stringValue}),flag=booleanValue=>({booleanValue});
const seed=(path,fields)=>request(path,'owner','PATCH',{fields});
async function member(course,role='student',preview=false){
  const password=randomUUID(),code='CS-'+randomUUID().slice(0,8).toUpperCase();
  const result=await request('signup',null,'POST',{email:code.toLowerCase()+'@class.invalid',
    password,returnSecureToken:true});
  const uid=result.localId;
  await seed('/members/'+uid,{...(role?{role:str(role)}:{}),code:str(code),preview:flag(preview),
    ...(course?{course:str(course)}:{})});
  if(!role)return {uid,token:result.idToken};
  const window={};
  vm.runInNewContext(source,{window,location:new URL('https://example.invalid/'),URL,TextEncoder,atob,btoa,Blob,
    AbortController,setTimeout,clearTimeout,fetch(url,opts){
      const u=new URL(url);
      assert.ok(['firestore.googleapis.com','identitytoolkit.googleapis.com'].includes(u.host));
      const base=u.host==='firestore.googleapis.com'?fire:auth+'/'+u.host;
      return fetch(base+u.pathname+u.search,opts);
    }});
  const cloud=window.ClassCloud;
  await cloud[role+'Login'](code,password);
  return {uid,token:result.idToken,client:cloud.pastPapers()};
}
const root='/paperBanks/9618-v1';
const question=id=>root+'/questions/'+id;
const layer=id=>root+'/textLayers/'+id;
const solution=(id,n=1)=>root+'/schemes/'+id+'/chunks/'+n;
const receipt=(who,id)=>root+'/attempts/'+who.uid+'/questions/'+id;
const get=(who,path,status)=>request(path,who?.token,'GET',undefined,status);
const [junior,legacy,senior,trial1,trial2,teacher,outsider,noRole]=await Promise.all([
  member('g11'),member(),member('g12'),member('g11','student',true),member('g12','student',true),
  member('g11','teacher'),member('g10'),member('g11',null)
]);
const anonymous={token:(await request('signup',null,'POST',{returnSecureToken:true})).idToken};
assert.ok(anonymous.token);
const normal='9618_s23_43_q1',assigned='9618_s24_13_q1',duplicate='9618_w22_21_q3';
const unknown='9618_s21_11_q4',invalid='9618_s21_54_q4',unanswered='9618_w24_31_q2';
const data=value=>({data:str(JSON.stringify(value))});
const text=value=>({textLayer:str(JSON.stringify(value))});
const page={w:1,h:1,words:[[0,0,1,1,'Example']]};
const header=Buffer.alloc(26);
header.write('RIFF');header.writeUInt32LE(18,4);header.write('WEBPVP8L',8);header.writeUInt32LE(6,16);header[20]=47;
const images=['data:image/webp;base64,'+header.toString('base64')];
await seed(root,data([]));
for(const id of [normal,assigned,duplicate,invalid,unanswered]){
  await seed(question(id),{...data({images,files:[]}),locked:flag(id===duplicate)});
  await seed(solution(id),data({images,count:1,index:1}));
}
// The orphan and malformed ID are deliberate. Neither layer may be read
// merely because an administrator populated it.
for(const id of [normal,assigned,duplicate,invalid,unknown])await seed(layer(id),text([page]));
for(const user of [null,anonymous,noRole,outsider]){
  for(const path of [root,question(normal),solution(normal),layer(normal),root+'/textLayers'])
    await get(user,path,403);
  await request(layer(normal),user?.token,'PATCH',{fields:text([page])},403);
}
for(const user of [junior,legacy,senior,trial1,trial2,teacher]){
  await get(user,root,200);
  await get(user,question(assigned),200);
  assert.equal((await user.client.question(normal)).images.length,1);
  // A question layer has the same read access as its original image,
  // including locked homework. It grants neither a receipt nor a scheme.
  for(const id of [normal,assigned,duplicate]){
    assert.deepEqual((await get(user,layer(id),200)).fields,text([page]));
    assert.deepEqual(JSON.parse(JSON.stringify(await user.client.textLayer(id))),[page]);
  }
  for(const path of [layer(invalid),layer(unknown),root+'/textLayers',layer(normal).replace('v1','v2')])
    await get(user,path,403);
  for(const id of [invalid,unknown,unanswered])await assert.rejects(user.client.textLayer(id));
  await get(user,layer(unanswered),404);
  assert.equal((await user.client.question(unanswered)).images.length,1);
  await request(layer(unanswered),user.token,'PATCH',{fields:text([page])},403);
  await request(layer(normal),user.token,'PATCH',{fields:text([page])},403);
  await request(layer(normal),user.token,'DELETE',undefined,403);
  await get(user,question(invalid),403);
  await get(user,root+'/questions',403);
  await get(user,solution(normal).slice(0,-2),403);
  await get(user,root.replace('v1','v2'),403);
  for(const path of [root,question(normal),solution(normal)]){
    await request(path,user.token,'PATCH',{fields:data([])},403);
    await request(path,user.token,'DELETE',undefined,403);
  }
}
// The trusted publisher may reject a bad release before it reaches the
// server. Exercise the actual client gate independently with owner fixtures.
for(const bad of [
  data([page]),{...text([page]),other:flag(true)},{textLayer:flag(true)},{textLayer:str('[')},
  {textLayer:str(JSON.stringify([page])+' '.repeat(950000))},text({}),text([]),text(Array(33).fill(page)),
  text([{...page,extra:true}]),text([{...page,w:0}]),text([{...page,h:12001}]),
  text([{...page,w:5000,h:5000}]),text([{...page,words:[]}]),text([{...page,words:Array(12001).fill(page.words[0])}]),
  ...[[0,0,1,1],[-1,0,1,1,'x'],[0,0,2,1,'x'],[0,0,1,0,'x'],[0,0.5,1,1,'x'],
    [0,0,1,1,' '],[0,0,1,1,'x\ny'],[0,0,1,1,'x'.repeat(513)]].map(word=>text([{...page,words:[word]}]))
]){
  await seed(layer(unanswered),bad);
  await assert.rejects(junior.client.textLayer(unanswered));
}
assert.equal((await junior.client.question(unanswered)).images.length,1);
await get(junior,solution(unanswered),403);
for(const user of [junior,legacy,senior,trial1,trial2]){
  await get(user,solution(normal),403);
  await Promise.all([user.client.attempt(normal),user.client.attempt(normal)]);
  const record=await get(user,receipt(user,normal),200);
  assert.deepEqual(Object.keys(record.fields),['received']);
  assert.ok(record.fields.received.timestampValue);
  assert.equal((await user.client.scheme(normal)).images.length,1);
  await get(user,receipt(user,normal).split('/questions/')[0]+'/questions',403);
  await get(user,solution(normal,13),403);
  for(const id of [assigned,duplicate,invalid,unknown]){
    await assert.rejects(user.client.attempt(id));
    await get(user,solution(id),403);
  }
  await request(receipt(user,normal),user.token,'DELETE',undefined,403);
  await request(receipt(user,normal),user.token,'PATCH',{fields:record.fields},403);
}
await get(teacher,receipt(junior,normal),403);
await get(senior,receipt(junior,normal),403);
for(const id of [normal,assigned,duplicate])assert.equal((await teacher.client.scheme(id)).images.length,1);
const write=(who,id,fields={})=>({update:{name:db.split('/v1/')[1]+receipt(who,id),fields},
  updateTransforms:[{fieldPath:'received',setToServerValue:'REQUEST_TIME'}]});
for(const [actor,row] of [[junior,write(junior,unknown)],[junior,write(junior,invalid)],
  [junior,write(junior,assigned)],[junior,write(junior,duplicate)],[senior,write(junior,unanswered)],
  [teacher,write(teacher,normal)],[outsider,write(outsider,normal)],[junior,write(junior,unanswered,{answer:str('X')})]]){
  await request(':commit',actor.token,'POST',{writes:[row]},403);
}
await request(receipt(junior,unanswered),junior.token,'PATCH',
  {fields:{received:{timestampValue:'2021-01-01T00:00:00Z'}}},403);
await get(junior,solution(unanswered),403);
await seed(receipt(junior,assigned),{received:{timestampValue:'2021-01-01T00:00:00Z'}});
await get(junior,solution(assigned),403);
await seed(question(normal),{...data({images,files:[]}),locked:flag(true)});
await get(junior,solution(normal),403);
await seed(question(normal),data({images,files:[]}));
await get(junior,solution(normal),403);
await request('/members/'+junior.uid,'owner','DELETE');
await get(junior,root,403);
await get(junior,layer(normal),403);
await assert.rejects(junior.client.textLayer(normal));
console.log('Bank emulator passed for both grades, legacy, preview, teacher and excluded accounts, attempt privacy, locks and read-only text layers.');
