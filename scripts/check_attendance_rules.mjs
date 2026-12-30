// Standalone rehearsal for the local Auth + Firestore emulators. No secrets.
// firebase emulators:exec --project demo-attendance-9618 --only auth,firestore "node scripts/check_attendance_rules.mjs"
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {randomUUID} from 'node:crypto';
import vm from 'node:vm';

const project='demo-attendance-9618';
assert.equal(process.env.GCLOUD_PROJECT,project);
function origin(name){
  const host=process.env[name];
  if(!/^127\.0\.0\.1:\d{2,5}$/.test(host))throw Error('Use local emulators only.');
  return 'http://'+host;
}
const auth=origin('FIREBASE_AUTH_EMULATOR_HOST'),fire=origin('FIRESTORE_EMULATOR_HOST');
const db=fire+'/v1/projects/'+project+'/databases/(default)/documents';
const names=['identitytoolkit.googleapis.com','securetoken.googleapis.com','firestore.googleapis.com'];
const source=(await readFile(new URL('../deploy/vercel/cloud.js',import.meta.url),'utf8'))
  .replace('__PUBLIC_PROJECT__',project).replace('__PUBLIC_BROWSER_KEY__','test-key');
const rules=await readFile(new URL('../deploy/firebase/firestore.rules',import.meta.url),'utf8');
const num=n=>({integerValue:String(n)}),str=stringValue=>({stringValue});
const plain=v=>JSON.parse(JSON.stringify(v));
const day=86400000,offset=28800000;
let now=Date.now();
async function api(url,method,token,body,expected=200){
  assert.ok([fire,auth].includes(new URL(url).origin));
  const headers={'Content-Type':'application/json'};
  if(token)headers.Authorization='Bearer '+token;
  const r=await fetch(url,{method,headers,body:JSON.stringify(body),redirect:'error'});
  assert.equal(r.status,expected,method+' '+new URL(url).pathname+' got '+r.status);
  return r.json();
}
async function clock(ms){
  // Change only the emulator's clock literal. The actual time validation
  // is also exercised below on the unmodified rules file.
  now=ms??Date.now();
  const content=ms==null?rules:rules.replaceAll('request.time.toMillis() + 28800000',String(ms+offset));
  await api(fire+'/emulator/v1/projects/'+project+':securityRules','PUT',null,{rules:{files:[{content}]}});
}
async function user(id,course,role='student',demo=false){
  const code='CS-'+id.repeat(8),password=randomUUID();
  const u=await api(auth+'/'+names[0]+'/v1/accounts:signUp?key=test-key','POST',null,
    {email:code.toLowerCase()+'@class.invalid',password,returnSecureToken:true});
  const fields={code:str(code),course:str(course),role:str(role)};
  if(demo)fields.preview={booleanValue:true};
  await api(db+'/members/'+u.localId,'PATCH','owner',{fields});
  return {code,password,role,uid:u.localId,bearer:u.idToken};
}
let requests=[],dropReceipt=false;
const commits=()=>requests.filter(row=>row.url.endsWith(':commit')).map(row=>JSON.parse(row.body).writes);
async function signIn(user){
  const window={};
  class Clock extends Date{static now(){return now;}}
  async function local(url,options){
    const u=new URL(url);
    assert.ok(names.includes(u.hostname));
    const base=u.hostname===names[2]?fire:auth+'/'+u.hostname;
    const to=base+u.pathname+u.search;
    requests.push({url:to,body:options.body});
    const res=await fetch(to,options);
    if(dropReceipt&&res.ok&&to.endsWith(':commit')){
      dropReceipt=false;
      await res.text();
      throw Error('Lost receipt');
    }
    return res;
  }
  vm.runInNewContext(source,{window,location:new URL('https://example.invalid/?includeTest=1'),
    Date:Clock,URL,fetch:local,AbortController,setTimeout,clearTimeout,sessionStorage:{removeItem(){}}});
  const cloud=window.ClassCloud;
  await cloud[user.role+'Login'](user.code,user.password);
  return cloud;
}
const proof=s=>({daily:3,card:1,round:s.repeat(32)});
const pack=(week,target,days,rounds=[])=>({fields:{
  week:num(week),day:num(target),days:{mapValue:{fields:Object.fromEntries(
    days.map(([k,d])=>['d'+k,num(d)]))}},rounds:{arrayValue:{values:rounds.map(([k,row])=>({mapValue:{fields:{
      day:num(k),round:str(row.round),daily:num(row.daily),card:num(row.card)
    }}}))}}
}});
const path=week=>db+'/attendanceWeeks/'+week+'/records';
const signed=async(a,day)=>{
  await a.writeGoals(day,true,false);
  assert.equal(a.confirmedDays(),undefined);
  assert.equal((await a.attendance()).days.length,0);
  requests=[];
  await a.writeGoals(day,false,true);
  assert.equal(a.confirmedDays(),1);
  assert.deepEqual(commits().map(batch=>batch.length),[2]);
  assert.deepEqual(commits()[0][0].updateMask.fieldPaths,['card']);
};
const student=await user('1','g11'),peer=await user('2','g11'),senior=await user('3','g12');
const teacher=await user('4','g11','teacher'),demo=await user('5','g11','student',true);
const outsider=await user('6','g10','student',true);
const current=Math.floor((now+offset)/day);
const monday=20815+7*15,wednesday=monday+2;
try{
  if(current>=20815){
    const session=await signIn(senior);
    await signed(session,current);
    assert.equal((await session.attendance()).days[0].kind,'normal');
    console.log('Production rules accepted a normal day on the real Shanghai clock.');
  }
  await clock(wednesday*day-offset+60000);
  const s=await signIn(student),t=await signIn(teacher),d=await signIn(demo);
  const doc=path(monday)+'/'+student.uid;
  const full=pack(monday,wednesday,[[wednesday,wednesday]]);
  const reject=(data,url=doc,who=student)=>api(url,'PATCH',who.bearer,data,403);
  await reject(full);
  await reject(full,path(monday)+'/'+outsider.uid,outsider);
  await reject(full,doc,peer);
  await reject(full,doc,teacher);
  await api(db+'/dailyStatus/'+student.uid,'GET',peer.bearer,undefined,403);
  await api(doc,'GET',peer.bearer,undefined,403);
  await api(doc,'GET',null,undefined,403);
  await api(path(monday),'GET',student.bearer,undefined,403);
  // Only one goal in the batch. Its weekly write must be rejected together
  // with the goal itself. No partial day can be left behind.
  const name=doc.slice((fire+'/v1/').length),goals='projects/'+project+'/databases/(default)/documents/dailyStatus/'+student.uid;
  await api(db+':commit','POST',student.bearer,{writes:[
    {update:{name:goals,fields:{card:num(wednesday)}}},{update:{name,...full}}
  ]},403);
  await api(db+'/dailyStatus/'+student.uid,'GET',student.bearer,undefined,404);
  await s.writeGoals(wednesday,false,true);
  assert.equal((await s.attendance()).days.length,0);
  await reject(full);
  await assert.rejects(s.checkIn(wednesday-1,proof('1')));
  const second=await signIn(student);
  await second.writeGoals(wednesday,true,false);
  assert.deepEqual(plain((await s.attendance()).days),[{day:wednesday,kind:'normal',completedDay:wednesday}]);
  await api(doc,'DELETE',student.bearer,undefined,403);
  await reject(full);
  await reject({...full,fields:{...full.fields,extra:str('Rejected')}});
  await reject(pack(monday,wednesday+1,[[wednesday,wednesday],[wednesday+1,wednesday+1]]));
  await reject(pack(monday-7,monday-1,[[monday-1,wednesday]]),path(monday-7)+'/'+student.uid);
  const two=[[wednesday,wednesday],[monday,wednesday]];
  const extra=row=>reject(pack(monday,monday,two,[[monday,row]]));
  await extra({...proof('a'),daily:2});
  await extra({...proof('a'),card:0});
  await extra({...proof('a'),round:'invalid'});
  await reject(pack(monday,monday,two));
  await reject(pack(monday,monday,[...two,[monday+1,wednesday]],[[monday,proof('a')]]));
  await s.checkIn(monday,proof('a'));
  await reject(pack(monday,monday+1,[...two,[monday+1,wednesday]],
    [[monday,proof('a')],[monday+1,proof('a')]]));
  const [copy1,copy2]=await Promise.all([s.checkIn(monday+1,proof('b')),second.checkIn(monday+1,proof('b'))]);
  assert.deepEqual(plain(copy1.days),plain(copy2.days));
  assert.deepEqual(plain(copy1.days.map(v=>v.kind)),['makeup','makeup','normal']);
  assert.equal(s.confirmedDays(),3);
  assert.equal((await s.checkIn(monday+1,proof('b'))).days.length,3);
  requests=[];
  dropReceipt=true;
  await assert.rejects(d.writeGoals(wednesday,true,true));
  assert.equal(d.confirmedDays(),undefined);
  assert.equal(dropReceipt,false);
  assert.deepEqual(commits().map(batch=>batch.length),[2]);
  const stored=await api(path(monday)+'/'+demo.uid,'GET',demo.bearer);
  assert.equal(stored.fields.days.mapValue.fields['d'+wednesday].integerValue,String(wednesday));
  await d.writeGoals(wednesday,true,true);
  assert.equal(d.confirmedDays(),1);
  assert.equal(commits().length,1);
  await api(db+'/dailyStatus/'+peer.uid,'PATCH',peer.bearer,{fields:{card:num(wednesday),daily:num(wednesday)}});
  requests=[];
  const [summary]=await Promise.all([t.readAttendance({course:'g11',week:monday}),t.readGoals({dates:true,classOnly:true})]);
  assert.equal(requests.length,3);
  assert.equal(summary.rows.length,2);
  assert.equal(summary.rows[1].days.length,0);
  assert.equal(summary.rows[1].pendingDay,wednesday);
  assert.equal(summary.rows[0].days.length,3);
  assert.equal(JSON.stringify(summary).includes(proof('a').round),false);
  assert.equal((await (await signIn(peer)).attendance()).days[0].day,wednesday);
  const recovered=await t.readAttendance({course:'g11',week:monday});
  assert.equal(recovered.rows[1].days[0].kind,'normal');
  assert.equal(recovered.rows[1].pendingDay,undefined);
  await assert.rejects(s.readAttendance({course:'g11'}));
  console.log('Student isolation, both goals, concurrent receipts, round reuse and roster filtering passed.');

  const saturday=monday+5;
  await clock(saturday*day-offset+60000);
  assert.equal(s.confirmedDays(),undefined);
  const other=await signIn(student);
  await other.writeGoals(saturday,true,true);
  await assert.rejects(other.checkIn(saturday-1,proof('c')));
  await reject(pack(monday,saturday-1,[...two,[monday+1,wednesday],[saturday,saturday],[saturday-1,saturday]],
    [[monday,proof('a')],[monday+1,proof('b')],[saturday-1,proof('c')]]));
  await clock((monday+7)*day-offset);
  const next=await signIn(student);
  assert.equal((await next.attendance()).days.length,0);
  await signed(next,monday+7);
  await assert.rejects(next.checkIn(monday+6,proof('e')));
  const earlier=await (await signIn(teacher)).readAttendance({course:'g11',week:monday});
  assert.equal(earlier.rows[0].days.length,4);
  console.log('Two per week, midnight rollover and previous reports passed.');
}finally{
  await clock(null);
}
