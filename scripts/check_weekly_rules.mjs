// Run only against an isolated demo project on the local Firestore emulator.
// See docs/WEEKLY.md. No credentials, real records or production writes.
import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';

const address='127.0.0.1:8188';
if(process.env.FIRESTORE_EMULATOR_HOST!==address)throw Error('Start the local weekly emulator on '+address);
const {assertFails,assertSucceeds,initializeTestEnvironment}=await import('@firebase/rules-unit-testing');
const {collection,doc,getDoc,getDocs,query,where,serverTimestamp,setDoc,updateDoc,writeBatch,Timestamp}=await import('firebase/firestore');
const projectId='demo-weekly-9618';
const rules=await readFile(new URL('../deploy/firebase/firestore.rules',import.meta.url),'utf8');
const env=await initializeTestEnvironment({projectId,firestore:{rules,host:'127.0.0.1',port:8188}});
const sheet='classWeeks/g11/sheets/2026-w2',key='learner_1';
const data={title:'Example',year:2026,week:2,due:'',policy:'hints',open:true,
  questions:['Storage','Images'],maxima:[2,3],received:serverTimestamp()};
const cards={cards:['A\nB\nC',''],received:serverTimestamp()};
const base={uid:'learner',version:1,received:serverTimestamp()};
const draft={...base,answers:['7 KiB','1600 bytes']};
const receipt={...draft,help:['none','hint']};
const record={...base,question:0,stage:'now',outcome:'support'};
const publish=(db,where,paper,review)=>{
  const b=writeBatch(db);
  b.set(doc(db,where),paper);
  b.set(doc(db,where+'/private/prompts'),review);
  return b.commit();
};
const submit=(db,copy,path=sheet)=>{
  const b=writeBatch(db);
  b.set(doc(db,path+'/versions/'+key),copy);
  b.delete(doc(db,path+'/drafts/learner'));
  return b.commit();
};
try{
  await env.withSecurityRulesDisabled(async ctx=>{
    const db=ctx.firestore();
    await setDoc(doc(db,'paperPacks/ch1-week-01-original/internal/access'),{roles:{learner:'student'}});
    for(const [uid,role,course] of [['teacher','teacher','g11'],['learner','student','g11'],
      ['peer','student','g11'],['older','student','g12']]){
      await setDoc(doc(db,'members/'+uid),{role,course});
    }
  });
  const auth=id=>env.authenticatedContext(id).firestore();
  const teacher=auth('teacher'),learner=auth('learner'),peer=auth('peer'),older=auth('older');
  const ids=['9618_s24_13_q1','9618_w22_13_q9','9618_w23_12_q3','9618_s25_12_q2',
    '9618_s22_11_q1','9618_s23_12_q4','9618_s26_13_q6','9618_w25_11_q1'];
  const paper=doc(learner,'paperPacks/ch1-week-01-original/studentDrafts/learner');
  const paperDraft={answers:Object.fromEntries(ids.map((k,i)=>[k,i?'':'Part A'])),
    current:ids[0],version:1,updated:serverTimestamp(),atDeadline:true};
  const verifyPaper=Date.now()<Date.parse('2026-12-28T16:00:00Z')?assertSucceeds:assertFails;
  await verifyPaper(setDoc(paper,paperDraft));
  await assertFails(setDoc(paper,{...paperDraft,atDeadline:'false'}));
  const library=doc(older,'g12Weeks/library/drafts/older');
  const verifyLibrary=Date.now()<Date.parse('2026-12-27T16:00:00Z')?assertSucceeds:assertFails;
  await verifyLibrary(setDoc(library,{version:1,uid:'older',received:serverTimestamp(),atDeadline:true,
    answers:{book:'start',log:'',clauses:'',rules:'',trace:'',program:''}}));
  const get=(db,path)=>getDoc(doc(db,sheet+path));
  const set=(db,path,d)=>setDoc(doc(db,sheet+path),d);
  // A submitted client timestamp must not reopen an expired sheet.
  for(const [week,due,ok] of [[51,'2025-01-03',false],[52,'2098-09-03',true]]){
    const path='classWeeks/g11/sheets/2026-w'+week;
    await assertSucceeds(publish(teacher,path,{...data,week,due},cards));
    const check=ok?assertSucceeds:assertFails;
    await check(setDoc(doc(learner,path+'/drafts/learner'),{...draft,atDeadline:true,declarations:['none','']}));
    await assertFails(setDoc(doc(learner,path+'/drafts/learner'),{...draft,atDeadline:true,declarations:['invalid','']}));
    if(ok){
      await assertSucceeds(submit(learner,receipt,path));
      for(let version=2;version<=11;version++){
        const answer={...draft,version,answers:['Updated '+version,'1600 bytes']};
        await assertSucceeds(setDoc(doc(learner,path+'/drafts/learner'),answer));
        const b=writeBatch(learner);
        b.set(doc(learner,path+'/versions/learner_'+version),{...answer,help:receipt.help});
        b.delete(doc(learner,path+'/drafts/learner'));
        await assertSucceeds(b.commit());
      }
      await assertSucceeds(getDoc(doc(learner,path+'/versions/learner_11')));
      await assertFails(getDoc(doc(peer,path+'/versions/learner_11')));
      await assertFails(getDoc(doc(learner,path+'/versions/learner_other_11')));
    }
  }
  await assertFails(set(teacher,'',data));
  await assertFails(publish(learner,sheet,data,cards));
  await assertSucceeds(publish(teacher,sheet,data,cards));
  await assertSucceeds(getDocs(collection(learner,'classWeeks/g11/sheets')));
  await assertFails(get(env.unauthenticatedContext().firestore(),''));
  await assertFails(get(older,''));
  await assertFails(get(learner,'/private/prompts'));
  await assertSucceeds(get(teacher,'/private/prompts'));
  await assertFails(set(teacher,'',{...data,title:'Changed'}));
  await assertFails(set(learner,'/drafts/learner',{...draft,version:2}));
  await assertSucceeds(set(learner,'/drafts/learner',draft));
  await assertFails(get(teacher,'/drafts/learner'));
  await assertFails(get(peer,'/drafts/learner'));
  await assertFails(set(learner,'/versions/'+key,receipt));
  await assertFails(submit(learner,{...receipt,answers:['Changed','1600 bytes']}));
  await assertFails(submit(learner,{...receipt,help:['none']}));
  await assertFails(submit(learner,{...receipt,help:['none','unrecognised']}));
  const signal='1:5:2:1:0:0:0:-:-:0:0:0:2';
  const processRows=[signal,'1:0:0:0:0:0:0:-:-:0:0:0:0'];
  await assertFails(set(learner,'/drafts/learner',{...draft,process:processRows}));
  for(const items of [[],[signal],[signal,signal,signal],[signal,'private text'],
    [signal,signal+'!'],[signal,signal.replace('1:5:','1:241:')],[signal,{time:1}]]){
    await assertFails(submit(learner,{...receipt,process:items}));
  }
  await assertSucceeds(submit(learner,{...receipt,process:processRows}));
  assert.deepEqual((await get(teacher,'/versions/'+key)).data().process,processRows);
  await assertFails(updateDoc(doc(learner,sheet+'/versions/'+key),{process:[signal,signal]}));
  assert.equal((await get(learner,'/drafts/learner')).exists(),false);
  await assertSucceeds(get(learner,'/versions/'+key));
  await assertFails(get(peer,'/versions/'+key));
  await assertFails(getDocs(collection(learner,sheet+'/versions')));
  await assertSucceeds(getDocs(collection(teacher,sheet+'/versions')));
  await assertFails(set(learner,'/versions/'+key,receipt));
  const feedback={...base,marks:[2,3],comment:'Good.'};
  await assertFails(set(learner,'/returns/'+key,feedback));
  await assertFails(set(teacher,'/returns/'+key,{...feedback,marks:[3,1]}));
  await assertSucceeds(set(teacher,'/returns/'+key,feedback));
  await assertSucceeds(get(learner,'/returns/'+key));
  await assertFails(get(peer,'/returns/'+key));
  await assertFails(set(learner,'/checks/'+key+'_now',record));
  await assertFails(set(teacher,'/checks/'+key+'_now',{...record,question:1}));
  await assertSucceeds(set(teacher,'/checks/'+key+'_now',record));
  await assertFails(set(teacher,'/checks/'+key+'_now',{...record,variant:'kib1'}));
  await assertFails(set(teacher,'/checks/'+key+'_now',{...record,focus:'limits1'}));
  await assertFails(set(teacher,'/checks/'+key+'_now',{...record,focus:'kib1',outcome:'shown'}));
  await assertFails(set(teacher,'/checks/'+key+'_now',{...record,focus:'override1'}));
  await assertSucceeds(set(teacher,'/checks/'+key+'_now',{...record,focus:'loop1'}));
  await assertSucceeds(set(teacher,'/checks/'+key+'_now',{...record,focus:'kib1'}));
  await assertFails(get(learner,'/checks/'+key+'_now'));
  await assertFails(set(teacher,'/checks/'+key+'_day2',{...record,stage:'day2'}));
  await env.withSecurityRulesDisabled(ctx=>updateDoc(doc(ctx.firestore(),sheet+'/versions/'+key),
    {received:Timestamp.fromMillis(Date.now()-8*86400000)}));
  const second={...record,stage:'day2',variant:'kib1',focus:'bits1'};
  const final={...record,stage:'day7',variant:'bits1',outcome:'shown'};
  await assertFails(set(teacher,'/checks/'+key+'_day2',{...second,variant:'add1'}));
  const queue='classWeeks/g11/retests',task=(db,stage)=>doc(db,queue+'/2026-w2_'+key+'_'+stage);
  function send(db,stage,overrides={}){
    const b=writeBatch(db);
    const assessment={...record,stage,outcome:'unchecked',variant:stage==='day2'?'kib1':'bits1'};
    b.set(doc(db,sheet+'/checks/'+key+'_'+stage),assessment);
    b.set(task(db,stage),{...base,stage,sheet:'2026-w2',question:0,state:'sent',
      prompt:'How many KiB are in 8192 bytes?',...overrides});
    return b.commit();
  }
  await assertFails(send(teacher,'day2')); // Baseline is still recent.
  await env.withSecurityRulesDisabled(ctx=>updateDoc(doc(ctx.firestore(),sheet+'/checks/'+key+'_now'),
    {received:Timestamp.fromMillis(Date.now()-8*86400000)}));
  await assertFails(send(learner,'day2'));
  await assertFails(send(teacher,'day2',{prompt:'Question | private note'}));
  await assertFails(send(teacher,'day2',{question:1}));
  await assertFails(send(teacher,'day2',{solution:'8 KiB'}));
  await assertFails(send(teacher,'day2',{practice:'kib1'}));
  await assertFails(setDoc(task(teacher,'day2'),{...base,stage:'day2',sheet:'2026-w2',question:0,state:'sent',prompt:'Test'}));
  await assertSucceeds(send(teacher,'day2'));
  const t=task(teacher,'day2'),u=task(learner,'day2');
  await assertSucceeds(getDoc(u));
  await assertFails(getDoc(task(peer,'day2')));
  await assertFails(getDoc(task(older,'day2')));
  await assertFails(getDocs(collection(learner,queue)));
  await assertFails(getDocs(query(collection(peer,queue),where('uid','==','learner'))));
  await assertSucceeds(getDocs(query(collection(learner,queue),where('uid','==','learner'))));
  await assertSucceeds(getDocs(query(collection(teacher,queue),where('sheet','==','2026-w2'))));
  await assertFails(set(teacher,'/checks/'+key+'_day2',second));
  const reply={state:'answered',answer:'8 KiB',working:'8192 / 1024',stuck:false,help:'none',received:serverTimestamp()};
  const solution={solution:'8 KiB. Divide by 1024.',shared:serverTimestamp()};
  const close={state:'closed',received:serverTimestamp()};
  await assertFails(updateDoc(task(peer,'day2'),reply));
  await assertFails(updateDoc(t,reply));
  await assertFails(updateDoc(t,solution));
  for(const bad of [{uid:'peer'},{help:'yes'},{working:''},{answer:''},{stuck:'yes'},
    {prompt:'Changed'},{solution:'8 KiB'},{practice:'kib1'},{stage:'day7'},{version:2},{state:'closed'}]){
    await assertFails(updateDoc(u,{...reply,...bad}));
  }
  await assertSucceeds(updateDoc(u,reply));
  await assertFails(updateDoc(u,{...reply,answer:'7 KiB'}));
  await assertFails(updateDoc(t,close));
  await assertFails(updateDoc(t,solution));
  await assertSucceeds(set(teacher,'/checks/'+key+'_day2',second));
  await assertFails(updateDoc(u,solution));
  await assertFails(updateDoc(t,{...solution,practice:'keep1'}));
  await assertFails(updateDoc(t,{...solution,practice:'unknown'}));
  await assertFails(updateDoc(t,{practice:'kib1'}));
  await assertFails(updateDoc(t,{...solution,practice:'links1'}));
  await assertSucceeds(updateDoc(t,{...solution,practice:'transfer1'}));
  assert.equal((await getDoc(u)).data().practice,'transfer1');
  await assertFails(updateDoc(t,{practice:'bits1'}));
  await assertFails(updateDoc(t,{...solution,solution:'Changed'}));
  assert.equal((await getDoc(u)).data().solution,solution.solution);
  await assertSucceeds(send(teacher,'day7'));
  await assertFails(updateDoc(task(learner,'day7'),close));
  await assertSucceeds(updateDoc(task(teacher,'day7'),close));
  await assertFails(updateDoc(task(learner,'day7'),reply));
  await assertFails(set(teacher,'/checks/'+key+'_day2',{...second,variant:'bits1'}));
  await assertFails(set(teacher,'/checks/'+key+'_day2',{...record,stage:'day2'}));
  await assertSucceeds(set(teacher,'/checks/'+key+'_day2',{...second,focus:'kib1'}));
  await assertFails(set(teacher,'/checks/'+key+'_day7',{...final,outcome:'support',focus:'bits1'}));
  await assertSucceeds(set(teacher,'/checks/'+key+'_day7',final));
  await assertFails(get(learner,'/checks/'+key+'_day7'));
  await assertSucceeds(set(teacher,'',{...data,open:false}));
  await assertFails(set(learner,'/drafts/learner',{...draft,version:2}));
  await assertSucceeds(get(learner,'/versions/'+key));
  await assertSucceeds(set(teacher,'',data));
  await assertSucceeds(set(learner,'/drafts/learner',{...draft,version:2}));
  // Also exercise the full question limit in one write under the rules budget.
  const full='classWeeks/g11/sheets/2026-w3',eight=value=>Array(8).fill(value);
  await assertSucceeds(publish(teacher,full,{...data,week:3,questions:eight('Storage'),maxima:eight(2)},
    {...cards,cards:eight(cards.cards[0])}));
  const fullDraft={...base,answers:eight('7 KiB')};
  await assertSucceeds(setDoc(doc(learner,full+'/drafts/learner'),fullDraft));
  await assertSucceeds(submit(learner,{...fullDraft,help:eight('none'),process:eight(signal)},full));
  await assertSucceeds(setDoc(doc(teacher,full+'/returns/'+key),{...feedback,marks:eight(2)}));
  console.log('Weekly Firestore checks passed in the demo project.');
}finally{
  await env.cleanup();
}
