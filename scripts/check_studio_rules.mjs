// Run against a fresh local demo emulator only. No production credentials.
import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';

const host='127.0.0.1',port=19832,projectId='demo-studio-9618';
assert.equal(process.env.FIRESTORE_EMULATOR_HOST,host+':'+port);
const {assertFails,assertSucceeds,initializeTestEnvironment}=await import('@firebase/rules-unit-testing');
const {doc,getDoc,serverTimestamp,setDoc,setLogLevel,updateDoc,writeBatch}=await import('firebase/firestore');
setLogLevel('silent');
const rules=await readFile(new URL('../deploy/firebase/firestore.rules',import.meta.url),'utf8');
const env=await initializeTestEnvironment({projectId,firestore:{host,port,rules}});
try{
  await env.withSecurityRulesDisabled(async ctx=>{
    const db=ctx.firestore();
    for(const [uid,role,course] of [['teacher','teacher','g11'],['author','student','g11'],
      ['peer','student','g11'],['senior','student','g12']]){
      await setDoc(doc(db,'members',uid),{role,course});
    }
  });
  const as=uid=>env.authenticatedContext(uid).firestore();
  const teacher=as('teacher'),author=as('author'),peer=as('peer'),senior=as('senior');
  const key=()=>randomUUID().replaceAll('-','');
  const submission=(db,id)=>doc(db,'studioSubmissions',id);
  const published=(db,id)=>doc(db,'studioPublished',id);
  const original={recipe:'2/1/0/0',wording:'Write the denary number as an unsigned binary byte.'};
  const pending=()=>({...original,owner:'author',state:'pending',received:serverTimestamp()});
  const read=async ref=>(await assertSucceeds(getDoc(ref))).data();
  const decline={state:'declined',reason:'clarity'};
  await assertFails(setDoc(submission(author,key()),{...pending(),reason:'answer'}));
  for(const reason of ['clarity','conditions','unit','answer','privacy',undefined]){
    const id=key(),own=submission(author,id),review=submission(teacher,id);
    await assertSucceeds(setDoc(own,pending()));
    const before=await read(own);
    const decision=reason?{state:'declined',reason}:{state:'declined'};
    await assertSucceeds(updateDoc(review,decision));
    assert.deepEqual(await read(own),{...before,...decision});
    await assertFails(getDoc(submission(peer,id)));
    await assertFails(getDoc(submission(senior,id)));
    assert.equal(await read(published(peer,id)),undefined);
    await assertFails(updateDoc(review,{reason:reason==='unit'?'answer':'unit'}));
  }
  const id=key(),own=submission(author,id),review=submission(teacher,id);
  await assertSucceeds(setDoc(own,pending()));
  const before=await read(own);
  await assertFails(updateDoc(own,decline));
  await assertFails(updateDoc(submission(peer,id),decline));
  for(const reason of ['Free text feedback','',null,1,['unit']]){
    await assertFails(updateDoc(review,{...decline,reason}));
  }
  for(const changed of [{owner:'peer'},{recipe:'2/1/1/0'},{wording:'Changed wording'},{received:serverTimestamp()}]){
    await assertFails(updateDoc(review,{...decline,...changed}));
  }
  // Exercise the real atomic publish and withdraw transitions. An invalid
  // reason must reject the whole batch, not leave an orphaned class copy.
  function decide(state,extra={}){
    const batch=writeBatch(teacher),copy=published(teacher,id);
    batch.update(review,{state,...extra});
    if(state==='approved')batch.set(copy,{...original,published:serverTimestamp()});
    else batch.delete(copy);
    return batch.commit();
  }
  await assertFails(decide('approved',{reason:'unit'}));
  assert.deepEqual(await read(own),before);
  assert.equal(await read(published(peer,id)),undefined);
  await assertSucceeds(decide('approved'));
  const approved=await read(published(peer,id));
  assert.deepEqual(approved,{...original,published:approved.published});
  await assertFails(getDoc(submission(peer,id)));
  await assertFails(getDoc(published(senior,id)));
  await assertFails(decide('withdrawn',{reason:'privacy'}));
  assert.deepEqual(await read(published(peer,id)),approved);
  await assertSucceeds(decide('withdrawn'));
  assert.deepEqual(await read(own),{...before,state:'withdrawn'});
  assert.equal(await read(published(peer,id)),undefined);
  console.log('Studio rules passed. Five decline codes, no code, private originals and atomic class publication.');
}finally{await env.cleanup();}
