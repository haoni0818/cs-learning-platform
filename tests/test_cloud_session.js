'use strict';

// A fresh VM is a fresh page. Only the simulated browser stores survive.
// All Auth and Firestore responses are synthetic and no request leaves Node.
const test=require('node:test'),assert=require('node:assert/strict');
const {readFileSync}=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {webcrypto}=require('node:crypto');
const project='demo-session-9618',origin='https://'+project+'.web.app/';
const script=readFileSync(path.join(__dirname,'../deploy/vercel/cloud.js'),'utf8')
  .replace('__PUBLIC_PROJECT__',project);
const day=86400000,student='CS-AAAAAAAA',teacher='CS-BBBBBBBB',peer='CS-CCCCCCCC';

function browser(){
  const shared=new Map(),db=new Map(),listeners=new Set(),tokens=new Map();
  const service={now:1700000000000,serial:0,renewals:0};
  function page({href=origin,tab=new Map()}={}){
    const events={},ended=[];
    const window={
      addEventListener(type,cb){events[type]=cb;},
      dispatchEvent(e){if(e.type==='cs-session-ended')ended.push(e.detail.role);}
    };
    listeners.add(events);
    const storage=map=>({
      get length(){return map.size;},
      key(i){return [...map.keys()][i]??null;},
      getItem:key=>map.get(key)??null,
      setItem(key,value){map.set(key,value);notify(key);},
      removeItem(key){if(map.delete(key))notify(key);}
    });
    function notify(key){
      if(!shared.has(key)&&!key.includes(':active:'))return;
      for(const other of listeners)if(other!==events)other.storage?.({key});
    }
    const indexedDB={open(){
      const open={result:{close(){},transaction(){
        const tx={objectStore(){
          const handle=fn=>{
            const req={};
            queueMicrotask(()=>{req.result=fn();tx.oncomplete();});
            return req;
          };
          return {put:(value,key)=>handle(()=>db.set(key,structuredClone(value))),
            get:key=>handle(()=>structuredClone(db.get(key))),delete:key=>handle(()=>db.delete(key))};
        }};
        return tx;
      }}};
      queueMicrotask(()=>open.onsuccess());
      return open;
    }};
    function issue(uid){
      const n=++service.serial,access='access-'+n,refresh='rotation-'+n;
      tokens.set(refresh,uid);tokens.set(access,uid);
      return {access,refresh};
    }
    const fetch=async(url,options)=>{
      const response=(data,status=200)=>({ok:status===200,status,json:async()=>data});
      const fail=(status,message='')=>response({error:{message}},status);
      assert.equal(options.cache,'no-store');
      if(url.includes('signInWithPassword')){
        const uid=JSON.parse(options.body).email.split('@')[0].toUpperCase();
        const {access,refresh}=issue(uid);
        return response({localId:uid,idToken:access,refreshToken:refresh});
      }
      if(url.includes('securetoken.googleapis.com')){
        service.renewals++;
        if(service.offline)throw new TypeError('Network down');
        assert.equal(options.headers['Content-Type'],'application/x-www-form-urlencoded');
        const body=new URLSearchParams(options.body),old=body.get('refresh_token'),uid=tokens.get(old);
        assert.equal(body.get('grant_type'),'refresh_token');
        if(!uid||service.revoked)return fail(400,'INVALID_REFRESH_TOKEN');
        tokens.delete(old);
        const {access,refresh}=issue(uid);
        if(service.delay)await service.delay;
        return response({user_id:service.otherUid||uid,id_token:access,refresh_token:refresh,expires_in:'3600'});
      }
      const uid=tokens.get(options.headers.Authorization?.slice(7));
      if(!uid)return fail(401);
      if(url.endsWith('/paperBanks/9618-v1')){
        assert.equal(options.method,'GET');
        const rows=Array.from({length:970},(_,i)=>({id:'9618_s'+(10+Math.floor(i/80))+'_31_q'+(i%80+1),
          marks:3,topic:'Example',chapters:[13],tags:[],locked:i===1}));
        const name='projects/'+project+'/databases/(default)/documents/paperBanks/9618-v1';
        return response({name,fields:{data:{stringValue:JSON.stringify(rows)}}});
      }
      if(url.includes('/members/'+uid+'?')){
        if(service.down)return fail(503);
        if(service.removed)return fail(403);
        return response({fields:{role:{stringValue:uid===teacher?'teacher':'student'},code:{stringValue:uid}}});
      }
      if(url.endsWith('/progress/'+uid)){
        if(service.expired){service.expired=false;return fail(401);}
        return fail(404);
      }
      throw Error('Unexpected endpoint');
    };
    vm.runInNewContext(script,{window,location:{href},fetch,URL,URLSearchParams,TextEncoder,TextDecoder,
      customElements:{},crypto:webcrypto,indexedDB,localStorage:storage(shared),sessionStorage:storage(tab),
      Date:{now:()=>service.now},AbortController,setTimeout,clearTimeout,
      CustomEvent:class {constructor(type,{detail}){this.type=type;this.detail=detail;}}});
    return {api:window.ClassCloud,ended,tab};
  }
  return {page,service,shared,db};
}

test('paper edits follow only this signed-in tab, never the account, credentials or a new student',async()=>{
  for(const remember of [false,true]){
    const {page,shared,service}=browser(),{api,tab}=page();
    await api.studentLogin(student,'synthetic');await api.persist(remember);
    const bank=api.pastPapers(),w=bank.workspace;
    const id='9618_s10_31_q1',text='synthetic draft';
    assert.equal(w.write(id,text),false);
    await bank.list();
    for(const key of ['9618_s10_31_q2','9618_s99_31_q1','not-a-question']){
      assert.equal(w.write(key,text),false);
      assert.equal(w.read(key),null);
    }
    assert.equal(w.write(id,text),true);
    assert.deepEqual([...w.ids()],[id]);
    assert.equal([...shared.values()].some(value=>value.includes(text)),false);
    api.suspend();
    assert.equal(w.read(id),null);
    assert.equal(w.write(id,'late edit'),false);
    const reopened=page({tab}).api;
    assert.equal(await reopened.restore('student'),student);
    const next=reopened.pastPapers();
    await next.list();
    assert.equal(next.workspace.read(id),text);
    if(remember){
      const sibling=page().api;
      assert.equal(await sibling.restore('student'),student);
      const other=sibling.pastPapers();
      await other.list();
      assert.equal(other.workspace.read(id),null);
    }
    await reopened.logout('student');
    assert.equal(next.workspace.read(id),null);
    assert.ok(![...tab.values()].includes(text));
    const other=page({tab}).api;
    await other.studentLogin(peer,'synthetic');await other.persist();
    const clean=other.pastPapers();
    await clean.list();
    assert.equal(clean.workspace.ids().size,0);
    assert.ok(clean.workspace.write(id,text));
    service.now+=day;
    assert.equal(clean.workspace.read(id),null);
    assert.equal(clean.workspace.write(id,'expired'),false);
  }
});

test('shared Pages origins use memory only and the teacher never receives an answer store',async()=>{
  const {page}=browser(),{api,tab}=page({href:'https://example.github.io/course/'});
  await api.studentLogin(student,'synthetic');await api.persist();
  const b=api.pastPapers(),id='9618_s10_31_q1';
  await b.list();
  assert.equal(b.workspace.write(id,'synthetic draft'),false);
  const next=api.pastPapers();
  await next.list();
  assert.equal(next.workspace.read(id),'synthetic draft');
  assert.ok(![...tab.values()].some(v=>v.includes('synthetic draft')));
  await api.logout('student');
  await api.teacherLogin(teacher,'synthetic');
  assert.equal(api.pastPapers().workspace,undefined);
});

test('shared origins and loopback cannot opt into a persistent session',async()=>{
  for(const href of ['https://example.github.io/class/','http://127.0.0.1:8000/',origin.replace('.app/','.app.invalid/')]){
    const {page,service,db}=browser(),{api,tab}=page({href});
    assert.equal(api.canRemember,false);
    await api.studentLogin(student,'synthetic');
    assert.equal(await api.persist(true),false);
    assert.equal(db.size,0);
    assert.equal(await page({href}).api.restore('student'),'');
    assert.equal(await page({href,tab}).api.restore('student'),student);
    service.now+=day/2;
    assert.equal(await page({href,tab}).api.restore('student'),'');
  }
});

test('the teacher default survives reload only in its own tab and role',async()=>{
  const {page,service,db}=browser(),{api,tab}=page();
  await api.teacherLogin(teacher,'synthetic');
  assert.equal(await api.persist(),true);
  api.suspend();
  assert.equal(db.size,0);
  assert.equal(await page().api.restore('teacher'),'');
  assert.equal(await page({tab}).api.restore('student'),'');
  const next=page({tab}).api;
  assert.equal(await next.restore('teacher'),teacher);
  assert.equal(next.remembered,false);
  service.now+=day/2;
  assert.equal(await page({tab}).api.restore('teacher'),'');
});

test('encrypted device credentials rotate independently, survive browser restarts and have fixed deadlines',async()=>{
  const {page,service,db,shared}=browser();
  for(const [role,code] of [['student',student],['teacher',teacher]]){
    const {api,tab}=page();
    assert.equal(api.canRemember,true);
    await api[role+'Login'](code,'synthetic');
    assert.equal(await api.persist(true),true);
    assert.equal(api.remembered,true);
    assert.equal(tab.size,0);
    api.suspend();
  }
  assert.equal(db.size,2);
  for(const entry of db.values())assert.equal(entry.key.extractable,false);
  assert.doesNotMatch(JSON.stringify([...db,...shared]),/synthetic|rotation-|access-|CS-/);
  service.now+=29*day;
  const a=page(),b=page();
  assert.equal(await a.api.restore('student'),student);
  assert.equal(await b.api.restore('teacher'),teacher);
  assert.equal(service.renewals,2);
  service.now+=3600000;
  assert.equal(await a.api.snapshot(),null);
  assert.equal(await page().api.restore('teacher'),teacher);
  assert.equal(service.renewals,4);
  service.now+=day;
  for(const role of ['teacher','student'])assert.equal(await page().api.restore(role),'');
  assert.equal(db.size,0);
});

test('signing out or replacing a remembered identity ends only same-role tabs on this device',async()=>{
  const {page}=browser(),a=page(),b=page(),staff=page();
  await a.api.studentLogin(student,'synthetic');await a.api.persist(true);
  await staff.api.teacherLogin(teacher,'synthetic');await staff.api.persist(true);
  assert.equal(await b.api.restore('student'),student);
  const replacement=page();
  await replacement.api.studentLogin(peer,'synthetic');await replacement.api.persist(true);
  assert.deepEqual(a.ended,['student']);assert.deepEqual(b.ended,['student']);
  assert.equal(a.api.code,undefined);assert.equal(staff.api.code,teacher);
  const another=page();
  assert.equal(await another.api.restore('teacher'),teacher);
  await staff.api.logout('teacher');
  assert.deepEqual(another.ended,['teacher']);assert.deepEqual(staff.ended,[]);
  assert.equal(await page().api.restore('teacher'),'');
  assert.equal(await page().api.restore('student'),peer);
});

test('restore keeps rotated credentials on a network failure but rejects a revoked token or missing member',async()=>{
  for(const failure of ['revoked','removed','otherUid']){
    const {page,service}=browser(),a=page();
    await a.api.teacherLogin(teacher,'synthetic');await a.api.persist(true);
    a.api.suspend();
    const next=page().api;
    service.down=true;
    await assert.rejects(next.restore('teacher'),{status:503,code:'restore-unavailable'});
    assert.equal(next.code,undefined);
    service.down=false;
    assert.equal(await next.restore('teacher'),teacher);
    next.suspend();
    service[failure]=failure==='otherUid'?peer:true;
    assert.equal(await next.restore('teacher'),'');
    service[failure]=false;
    assert.equal(await page().api.restore('teacher'),'');
  }
});

test('one forced renewal handles a rejected ID, and sign-out during rotation cannot resurrect a teacher',async()=>{
  const {page,service}=browser(),learner=page().api;
  await learner.studentLogin(student,'synthetic');await learner.persist(true);
  service.expired=true;
  assert.equal(await learner.snapshot(),null);
  assert.equal(service.renewals,1);
  const staff=page().api;
  await staff.teacherLogin(teacher,'synthetic');await staff.persist(true);
  let release;
  service.delay=new Promise(resolve=>{release=resolve;});
  const other=page().api,restore=other.restore('teacher');
  while(service.renewals<2)await new Promise(resolve=>setImmediate(resolve));
  await staff.logout('teacher');
  release();
  assert.equal(await restore,'');
  assert.equal(await page().api.restore('teacher'),'');
});
