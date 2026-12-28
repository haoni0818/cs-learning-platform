// Run with Auth and Firestore emulators only. Every identity, question
// and answer in this rehearsal is synthetic.
import {strict as assert} from 'node:assert';
import {randomUUID} from 'node:crypto';
const project='demo-attendance-9618';
assert.equal(process.env.GCLOUD_PROJECT,project);
function host(variable){
  const endpoint=process.env[variable];
  assert.match(endpoint,/^127\.0\.0\.1:\d{2,5}$/);
  return 'http://'+endpoint;
}
const auth=host('FIREBASE_AUTH_EMULATOR_HOST');
const db=host('FIRESTORE_EMULATOR_HOST')+'/v1/projects/'+project+'/databases/(default)/documents';
const str=stringValue=>({stringValue}),num=n=>({integerValue:String(n)});
async function request(url,token,method='GET',body,status=200){
  const headers={'Content-Type':'application/json'};
  if(token)headers.Authorization='Bearer '+token;
  const r=await fetch(url,{method,headers,body:JSON.stringify(body),redirect:'error'});
  assert.equal(r.status,status,method+' should return '+status);
  if(r.ok)return r.json();
}
const seed=(path,fields)=>request(db+path,'owner','PATCH',{fields});
async function member(course,role='student'){
  const result=await request(auth+'/identitytoolkit.googleapis.com/v1/accounts:signUp?key=fixture',
    null,'POST',{email:randomUUID()+'@class.invalid',password:randomUUID(),returnSecureToken:true});
  const uid=result.localId;
  await seed('/members/'+uid,{role:str(role),course:str(course)});
  return {uid,token:result.idToken,role};
}
const learner=await member('g11'),peer=await member('g11'),senior=await member('g12');
const teacher=await member('g11','teacher'),other=await member('g11','teacher');
const pack='/paperPacks/ch1-week-01-original',id='9618_s24_13_q1';
const item=v=>pack+'/schemes/'+v+'/items/'+id;
const roles=people=>seed(pack+'/internal/access',{roles:{mapValue:{fields:Object.fromEntries(
  people.map(u=>[u.uid,str(u.role)]))}}});
await roles([learner,peer,senior,teacher]);
const example={id:str(id),parts:str(JSON.stringify([{part:'(a)',max:9,answer:'Example',criteria:'Example'}])),
  images:{arrayValue:{values:[]}}};
for(const v of ['1','2','10','01','0','11'])await seed(item(v),example);
const get=(who,path,status)=>request(db+path,who?.token,'GET',undefined,status);
const result=(who,n)=>({uid:str(who.uid),version:num(n)});
await seed(pack+'/markDrafts/'+learner.uid+'_1',result(learner,1));
await seed(pack+'/feedback/'+peer.uid+'_1',result(peer,1));
await seed(pack+'/feedback/'+senior.uid+'_1',result(senior,1));
await get(teacher,item(2),200);
for(const user of [null,learner,senior,other])await get(user,item(1),403);
await get(peer,item(1),200);
await get(peer,item(2),403);
await seed(pack+'/feedback/'+learner.uid+'_1',result(peer,1));
await get(learner,item(1),403);
await seed(pack+'/feedback/'+learner.uid+'_1',result(learner,2));
await get(learner,item(1),403);
for(const n of [1,10]){
  await seed(pack+'/feedback/'+learner.uid+'_'+n,result(learner,n));
  await get(learner,item(n),200);
}
await get(learner,item(2),403);
for(const v of ['01','0','11'])await get(teacher,item(v),403);
await get(teacher,item(1).replace(id,'unknown'),403);
for(const who of [teacher,learner]){
  await get(who,pack+'/schemes/1/items',403);
  await request(db+item(1),who.token,'PATCH',{fields:example},403);
  await request(db+item(3),who.token,'PATCH',{fields:example},403);
  await request(db+item(1),who.token,'DELETE',undefined,403);
}
await roles([peer]);
for(const user of [teacher,learner])await get(user,item(1),403);
console.log('Scheme access checked: teacher, returned versions 1 and 10, drafts, peers, roles, revocation, lists and writes.');
