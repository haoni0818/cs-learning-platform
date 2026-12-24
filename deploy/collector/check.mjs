import assert from 'node:assert/strict';
import {initializeApp,deleteApp} from 'firebase-admin/app';
import {getFirestore,Timestamp} from 'firebase-admin/firestore';
import {collect} from './collect.js';
if(process.env.FIRESTORE_EMULATOR_HOST!=='127.0.0.1:8188')throw Error('Local Firestore emulator required.');
const app=initializeApp({projectId:'demo-desk-tests'});
const db=getFirestore(app);
try{
  const week='classWeeks/g11/sheets/2026-w3',paper='paperPacks/ch1-week-01-original',lib='g12Weeks/library';
  const deadline=Date.parse('2026-12-28T16:00:00Z');
  const stamp=Timestamp.fromMillis(deadline-86400001);
  const batch=db.batch();
  for(const uid of ['a','b','c','d','e','f','g','h','i']){
    batch.set(db.doc('members/'+uid),{role:'student',course:uid==='g'?'g12':'g11'});
  }
  batch.set(db.doc(week),{open:true,due:'2026-12-28',questions:['a','b']});
  const base={version:1,answers:['first',''],atDeadline:true,received:stamp};
  const draft=(uid,data)=>batch.set(db.doc(week+'/drafts/'+uid),{uid,...base,...data});
  draft('a',{declarations:['hint','']});
  draft('b',{answers:['',' ']});
  draft('c',{atDeadline:false});
  draft('d',{version:2});
  draft('e',{received:Timestamp.fromMillis(deadline)});
  draft('f',{version:2,answers:['changed','']});
  for(const uid of ['d','f'])batch.set(db.doc(week+'/versions/'+uid+'_1'),{...base,uid});
  batch.set(db.doc(paper+'/internal/access'),{roles:{h:'student'}});
  for(const id of ['h','i'])batch.set(db.doc(paper+'/studentDrafts/'+id),{updated:stamp,version:1,answers:{q:'half'},atDeadline:true});
  batch.set(db.doc(lib+'/drafts/g'),{uid:'g',version:1,answers:{book:'code',log:''},received:stamp,atDeadline:true});
  await batch.commit();
  assert.equal(await collect(db,deadline-86400001),0);
  assert.equal(await collect(db,deadline-86400000),1);
  assert.equal(await collect(db,deadline-1),0);
  assert.equal(await collect(db,deadline),3);
  assert.equal(await collect(db,deadline+10000),0);
  const read=async path=>(await db.doc(path).get()).data();
  const a=await read(week+'/versions/a_1');
  assert.equal(a.received.toMillis(),deadline-1);
  assert.equal(a.automatic,true);
  assert.deepEqual(a.help,['hint','unreported']);
  assert.deepEqual(a.answers,['first','']);
  assert.equal(await read(week+'/drafts/a'),undefined);
  for(const key of ['b_1','c_1','d_2','e_1'])assert.equal(await read(week+'/versions/'+key),undefined);
  assert.equal((await read(week+'/versions/f_1')).answers[0],'first');
  assert.equal((await read(week+'/versions/f_2')).answers[0],'changed');
  assert.equal((await read(paper+'/handins/h_1')).submitted,deadline-1);
  assert.equal(await read(paper+'/handins/i_1'),undefined);
  assert.equal((await read(lib+'/versions/g_1')).answers.book,'code');
  console.log('Deadline collection tests passed.');
}finally{await deleteApp(app);}
