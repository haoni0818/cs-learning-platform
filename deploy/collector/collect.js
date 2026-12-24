import {Timestamp} from 'firebase-admin/firestore';
import {isDeepStrictEqual} from 'node:util';

// Only class assignment documents are eligible. No profile data, notes,
// optional process summaries or pre-upgrade private drafts are collected.
const end=day=>{
  if(!/^20\d\d-\d\d-\d\d$/.test(day))return Infinity;
  const start=Date.parse(day+'T00:00:00Z');
  return Number.isFinite(start)&&new Date(start).toISOString().slice(0,10)===day?start+16*3600000:Infinity;
};
const first=[
  {path:'paperPacks/ch1-week-01-original',course:'g11',due:'2026-12-28',paper:true},
  {path:'g12Weeks/library',course:'g12',due:'2026-12-27'}
];

async function seal(db,job,ref,now){
  return db.runTransaction(async tx=>{
    const uid=ref.id;
    const draft=(await tx.get(ref)).data();
    if(!draft||draft.atDeadline!==true)return false;
    const member=(await tx.get(db.doc('members/'+uid))).data();
    if(member?.role!=='student'||(member.course||'g11')!==job.course)return false;
    const root=db.doc(job.path);
    const sheet=job.weekly?(await tx.get(root)).data():job;
    if(!sheet||job.weekly&&(!sheet.open||draft.uid!==uid))return false;
    const limit=end(sheet.due);
    if(now<limit||!(draft.updated??draft.received)?.toMillis||
       (draft.updated??draft.received).toMillis()>=limit)return false;
    if(job.paper){
      const roles=(await tx.get(root.collection('internal').doc('access'))).data()?.roles;
      if(roles?.[uid]!=='student')return false;
    }
    const {version,answers}=draft;
    if(!Number.isSafeInteger(version)||version<1||!answers||
       !Object.values(answers).some(x=>typeof x==='string'&&x.trim()))return false;
    if(job.weekly&&(!Array.isArray(answers)||answers.length!==sheet.questions.length))return false;
    const copies=root.collection(job.paper?'handins':'versions');
    const target=copies.doc(uid+'_'+version);
    if((await tx.get(target)).exists)return false;
    if(version>1){
      const prior=(await tx.get(copies.doc(uid+'_'+(version-1)))).data();
      if(!prior||isDeepStrictEqual(prior.answers,answers))return false;
    }
    // The official collection instant is the last millisecond of the due
    // day. Keep processing time separate, even after a delayed retry.
    const receipt={uid,version,answers,received:Timestamp.fromMillis(limit-1),automatic:true,
      collectedAt:Timestamp.fromMillis(now)};
    if(job.paper)receipt.submitted=limit-1;
    if(job.weekly)receipt.help=answers.map((_,i)=>{
      const use=draft.declarations?.[i];
      return ['none','hint','debug','generated','other'].includes(use)?use:'unreported';
    });
    tx.create(target,receipt);tx.delete(ref);return true;
  });
}

export async function collect(db,now=Date.now()){
  const jobs=first.slice();
  for(const course of ['g11','g12']){
    const sheets=await db.collection('classWeeks/'+course+'/sheets').where('open','==',true).select('due').get();
    for(const s of sheets.docs)jobs.push({path:s.ref.path,due:s.data().due,course,weekly:true});
  }
  let count=0,failed=0;
  for(const job of jobs){
    if(now<end(job.due))continue;
    const drafts=db.doc(job.path).collection(job.paper?'studentDrafts':'drafts');
    const candidates=await drafts.where('atDeadline','==',true).select().get();
    for(const row of candidates.docs){
      try{if(await seal(db,job,row.ref,now))count++;}
      catch{failed++;}
    }
  }
  if(failed)throw Error('Retry unresolved deadline collections: '+failed);
  return count;
}
