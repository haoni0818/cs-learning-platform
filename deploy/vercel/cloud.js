'use strict';
// Only the public Pages build substitutes these Firebase Web identifiers.
// Authentication and access control are enforced in the separate project.
window.ClassCloud=(()=>{
  const project='__PUBLIC_PROJECT__',key='__PUBLIC_BROWSER_KEY__';
  const documents='projects/'+project+'/databases/(default)/documents';
  const rest='https://firestore.googleapis.com/v1/'+documents;
  const auth='https://identitytoolkit.googleapis.com/v1/accounts:';
  const exchangeURL='https://securetoken.googleapis.com/v1/token?key='+key;
  const tab='cs-session:'+project+':'+new URL('./',location.href).pathname;
  const tabLife=12*3600000,deviceLife=30*86400000;
  const tabKey=role=>role==='teacher'?tab+':teacher':tab;
  const marker=role=>tab+':active:'+role;
  const site=new URL(location.href),projectOrigin='https://'+project+'.web.app';
  const dedicated=project==='cs9618-feedback-7i6ef1'?'https://learn9618.web.app':projectOrigin;
  const onClassSite=site.origin===dedicated||site.origin===projectOrigin;
  // Storage is origin-wide, even when the site lives in a subdirectory.
  // Never persist a refresh credential on a shared GitHub Pages origin.
  const canRemember=(()=>{
    if(!onClassSite)return false;
    try{return !!(globalThis.localStorage&&globalThis.indexedDB&&globalThis.crypto?.subtle&&crypto.randomUUID);}catch{return false;}
  })();
  // This is a display filter for an authenticated teacher. The URL never
  // grants a role or selects a different student's session.
  const includeTest=new URL(location.href).searchParams.get('includeTest')==='1';
  let account=null,anonymous=null,renewal=null,roundReports=null;
  // Never attach scans to the credentials saved by remember(). Each new
  // login (even to the same account) gets a distinct in-memory cache key.
  const paperImages=new WeakMap();
  // Ordinary practice never writes answer text to account progress. Keep
  // edits in this tab only, partitioned by the current sign-in. A shared
  // Pages origin and browsers without storage get an in-memory workspace.
  const loosePapers=new WeakMap(),paperPrefix=tab+':past:';
  function clearPaperTab(keep){
    if(!onClassSite)return;
    try{
      for(let i=sessionStorage.length-1;i>=0;i--){
        const key=sessionStorage.key(i);
        if(key?.startsWith(paperPrefix)&&(!keep||!key.startsWith(paperPrefix+keep+':')))
          sessionStorage.removeItem(key);
      }
    }catch{}
  }
  function paperWorkspace(a,allowed){
    if(a.role!=='student')return;
    if(!loosePapers.has(a))loosePapers.set(a,new Map());
    const edits=loosePapers.get(a);
    const prefix=onClassSite&&a===persisted&&a.sid?paperPrefix+a.sid+':':null;
    const live=()=>a===account&&Date.now()<a.until&&matches(a);
    const canUse=id=>live()&&allowed(id);
    function read(id){
      if(!canUse(id))return null;
      if(edits.has(id))return edits.get(id);
      try{return prefix?sessionStorage.getItem(prefix+id):null;}catch{return null;}
    }
    function write(id,text){
      if(!canUse(id))return false;
      if(text!==null&&(typeof text!=='string'||text.length>96000))return false;
      edits.set(id,text);
      if(!prefix)return false;
      try{
        if(text===null)sessionStorage.removeItem(prefix+id);
        else sessionStorage.setItem(prefix+id,text);
        return true;
      }catch{
        // Do not resurrect an older copy on refresh after a quota error.
        try{sessionStorage.removeItem(prefix+id);}catch{}
        return false;
      }
    }
    function ids(){
      const result=new Set();
      if(!live())return result;
      if(prefix)try{
        for(let i=0;i<sessionStorage.length;i++){
          const key=sessionStorage.key(i);
          if(key?.startsWith(prefix)&&allowed(key.slice(prefix.length)))result.add(key.slice(prefix.length));
        }
      }catch{}
      for(const [id,text] of edits)if(text&&allowed(id))result.add(id);else result.delete(id);
      return result;
    }
    return Object.freeze({ids,read,write});
  }
  globalThis.addEventListener?.('pagehide',()=>paperImages.delete(account));
  // These references are never serialised. Restoring a session cannot
  // recreate the one-time opportunity to change a first-login password.
  let freshLogin=null,persisted=null,changing=null;
  const str=stringValue=>({stringValue}),num=n=>({integerValue:String(n)});
  const transform=[{fieldPath:'received',setToServerValue:'REQUEST_TIME'}];
  const id=doc=>doc.name.split('/').at(-1);
  const time=t=>new Date(t).toISOString();
  async function request(url,method='GET',body,token,keepalive=false){
    const headers={};
    if(token)headers.Authorization='Bearer '+token;
    const form=url===exchangeURL&&typeof URLSearchParams==='function';
    if(body!==undefined)headers['Content-Type']=form?'application/x-www-form-urlencoded':'application/json';
    const controller=new AbortController();
    const timer=setTimeout(()=>controller.abort(),18000);
    try{
      const r=await fetch(url,{method,headers,keepalive,credentials:'omit',cache:'no-store',redirect:'error',
        referrerPolicy:'no-referrer',signal:controller.signal,
        body:form?new URLSearchParams(body).toString():JSON.stringify(body)});
      if(!r.ok){
        const e=new Error('Request failed');
        e.status=r.status;
        if(r.status===400||r.status===409){
          const failure=(await r.json()).error;
          e.reason=failure?.status;
          if((url.startsWith(auth)||url===exchangeURL)&&typeof failure?.message==='string')
            e.authReason=/^([A-Z_]+)(?:\s*:|$)/.exec(failure.message)?.[1];
        }
        throw e;
      }
      return await r.json();
    }finally{clearTimeout(timer);}
  }
  let epoch=0,restoring=null,expiry;
  const ended=()=>Object.assign(Error('Please sign in again.'),{expired:true});
  function credentials(reply,code,role){
    const issued=Date.now();
    return {uid:reply.localId,token:reply.idToken,refresh:reply.refreshToken,code,role,issued,
      renew:issued+3300000,until:issued+tabLife};
  }
  function selected(role){
    try{return localStorage.getItem(marker(role));}catch{return null;}
  }
  const matches=a=>!a.sid||selected(a.role)===a.sid;
  const active=a=>a===account||a===restoring;
  // A random, non-secret selector synchronises tabs. Only the dedicated
  // origin stores a device credential. The refresh token stays out of web
  // storage, and the per-record key cannot be exported. This is not an XSS
  // boundary: scripts on the dedicated origin must still be trusted.
  function vault(operation,sid,value){
    return new Promise((resolve,reject)=>{
      if(!canRemember)return reject(Error('Device storage unavailable.'));
      const open=indexedDB.open(tab+':credentials',1);
      open.onupgradeneeded=()=>open.result.createObjectStore('sessions');
      open.onerror=open.onblocked=()=>reject(Error('Device storage unavailable.'));
      open.onsuccess=()=>{
        const db=open.result;
        try{
          const tx=db.transaction('sessions',operation==='get'?'readonly':'readwrite');
          const store=tx.objectStore('sessions');
          const req=operation==='put'?store.put(value,sid):store[operation](sid);
          tx.oncomplete=()=>resolve(req.result);
          tx.onabort=tx.onerror=()=>reject(Error('Device storage unavailable.'));
        }catch(error){reject(error);}
        finally{db.close();}
      };
    });
  }
  const removeVault=sid=>sid?.startsWith('device:')&&canRemember?
    vault('delete',sid).catch(()=>{}):undefined;
  async function seal(a){
    const {role,uid,code,issued,until,refresh,sid}=a;
    const key=await crypto.subtle.generateKey({name:'AES-GCM',length:256},false,['encrypt','decrypt']);
    const iv=crypto.getRandomValues(new Uint8Array(12));
    const plain=new TextEncoder().encode(JSON.stringify({role,uid,code,issued,until,refresh,sid}));
    const data=await crypto.subtle.encrypt({name:'AES-GCM',iv},key,plain);
    await vault('put',sid,{data,iv,key});
  }
  async function unseal(sid){
    const item=await vault('get',sid);
    if(!item)throw ended();
    try{
      const plain=await crypto.subtle.decrypt({name:'AES-GCM',iv:item.iv},item.key,item.data);
      const saved=JSON.parse(new TextDecoder().decode(plain));
      if(saved.sid!==sid)throw ended();
      return saved;
    }catch{throw ended();}
  }
  function remember(a){
    if(a.device)return seal(a);
    try{sessionStorage.setItem(tabKey(a.role),JSON.stringify(a));}
    catch{throw Error('Browser storage is unavailable in this tab. Allow site storage, then sign in again.');}
  }
  function watchExpiry(){
    clearTimeout(expiry);
    if(!account||!window.setTimeout)return;
    const remaining=account.until-Date.now();
    if(remaining<=0||!matches(account)){expire(account);return;}
    expiry=window.setTimeout(watchExpiry,Math.min(remaining,2147483647));
  }
  function use(a){
    account=persisted=a;
    if(a.role==='student'&&a.course==='g12'&&window.P3Pairs)roundReports??=startRoundReports(a.uid);
    watchExpiry();
  }
  function activate(a){
    const previous=selected(a.role);
    if(a.sid)localStorage.setItem(marker(a.role),a.sid);
    if(previous!==a.sid)removeVault(previous);
    persisted=a;
    if(a.role==='student')clearPaperTab(a.sid);
    watchExpiry();
  }
  function saveTab(a){
    a.device=false;a.until=a.issued+tabLife;
    try{
      if(globalThis.localStorage&&globalThis.crypto?.randomUUID)a.sid='tab:'+crypto.randomUUID();
    }catch{}
    remember(a);
    try{activate(a);}catch{
      delete a.sid;
      remember(a);persisted=a;
    }
  }
  async function saveDevice(a){
    const sid='device:'+crypto.randomUUID();
    const saved={...a,device:true,sid,until:a.issued+deviceLife};
    try{
      await seal(saved);
      if(a!==account)throw ended();
      sessionStorage.removeItem(tabKey(a.role));
      Object.assign(a,saved);
      activate(a);
      return true;
    }catch(error){
      await removeVault(sid);
      if(a!==account)throw ended();
      delete a.sid;saveTab(a);return false;
    }
  }
  function persist(rememberDevice=false){
    const a=account;
    if(!a||Date.now()>=a.until)throw ended();
    freshLogin=null;
    if(persisted===a)return !!a.device===(rememberDevice===true);
    if(rememberDevice===true&&canRemember&&a.refresh)return saveDevice(a);
    saveTab(a);
    return rememberDevice!==true;
  }
  // Leaving a page clears its active UI and in-memory privileges. Only an
  // explicit sign-out or confirmed invalidation destroys the stored session.
  function suspend(){
    epoch++;
    clearTimeout(expiry);
    roundReports?.stop();roundReports=null;
    paperImages.delete(account);
    freshLogin=null;persisted=null;restoring=null;
    account=null;anonymous=null;
  }
  function discard(role,sid){
    if(!['teacher','student'].includes(role))return;
    if(role==='student')clearPaperTab();
    try{
      sessionStorage.removeItem(tabKey(role));
      if(role==='student'){
        sessionStorage.removeItem(tab+':review');
        sessionStorage.removeItem(tab+':check-drafts');
      }
    }catch{}
    if(sid&&selected(role)===sid)try{localStorage.removeItem(marker(role));}catch{}
    return removeVault(sid);
  }
  function logout(role){
    const a=account||restoring;
    role=role||a?.role;
    if(a&&a.role!==role)return;
    if(role==='student')window.StudioDrafts?.endSession?.();
    const saved=persisted||restoring;
    suspend();
    if(a&&!saved)return; // An aborted sign-in cannot erase another tab's session.
    return discard(role,saved?.sid??(!a&&role?selected(role):null));
  }
  function expire(a){
    if(!active(a))return;
    const notify=a===account;
    logout(a.role);
    if(notify&&window.dispatchEvent)
      window.dispatchEvent(new CustomEvent('cs-session-ended',{detail:{role:a.role}}));
  }
  window.addEventListener?.('storage',event=>{
    const a=account||restoring;
    if(a?.sid&&(event.key===null||event.key===marker(a.role))&&!matches(a))expire(a);
  });
  window.addEventListener?.('pageshow',watchExpiry);
  function validSaved(a,role,device){
    const limit=device?deviceLife:tabLife;
    return !!a&&a.role===role&&/^[a-zA-Z0-9_-]{1,128}$/.test(a.uid||'')&&
      /^CS-[A-F0-9]{8}$/.test(a.code||'')&&Number.isFinite(a.issued)&&a.issued<=Date.now()&&
      Number.isFinite(a.until)&&a.until<=a.issued+limit&&a.until>Date.now()&&
      (device?typeof a.refresh==='string'&&!!a.refresh:!a.device&&typeof a.token==='string'&&!!a.token)&&matches(a);
  }
  function readTab(role){
    try{
      const key=tabKey(role),a=JSON.parse(sessionStorage.getItem(key));
      if(!a)return null;
      a.issued??=a.until-tabLife; // Old student tab records.
      if(validSaved(a,role,false))return a;
      sessionStorage.removeItem(key);
      if(role==='student'){
        window.StudioDrafts?.endSession?.();
        sessionStorage.removeItem(tab+':review');
        clearPaperTab();
        sessionStorage.removeItem(tab+':check-drafts');
        if(a.uid)sessionStorage.removeItem(tab+':p3:'+a.uid);
      }
    }catch{}
    return null;
  }
  function resume(){
    // Synchronous legacy callers can only restore a current student tab.
    const a=readTab('student');
    if(!a)return '';
    suspend();use(a);return a.code;
  }
  async function verifyMember(a){
    const fields='?mask.fieldPaths=role&mask.fieldPaths=code&mask.fieldPaths=course&mask.fieldPaths=preview';
    const record=await request(rest+'/members/'+a.uid+fields,'GET',undefined,a.token);
    if(record.fields?.role?.stringValue!==a.role||record.fields?.code?.stringValue!==a.code)throw ended();
    a.course=record.fields.course?.stringValue==='g12'?'g12':'g11';
    delete a.preview;
    if(a.role==='student'&&record.fields.preview?.booleanValue===true)a.preview=true;
  }
  async function renew(a){
    if(!active(a)||!matches(a)||!a.refresh||Date.now()>=a.until)throw ended();
    const refresh=a.device?(await unseal(a.sid)).refresh:a.refresh;
    const r=await request(exchangeURL,'POST',{grant_type:'refresh_token',refresh_token:refresh});
    if(!active(a)||!matches(a)||r.user_id!==a.uid||!r.id_token||!r.refresh_token||
      Date.now()>=a.until)throw ended();
    a.token=r.id_token;a.refresh=r.refresh_token;
    a.renew=Date.now()+Math.max(1000,Math.min(3300000,(Number(r.expires_in)||3600)*1000-60000));
    // Save a rotated credential even if the following member read is offline.
    if(a===persisted||a===restoring)await remember(a);
    if(!active(a)||!matches(a))throw ended();
    return a.token;
  }
  const invalidSession=e=>e.expired||[401,403,404].includes(e.status)||
    ['INVALID_REFRESH_TOKEN','TOKEN_EXPIRED','USER_DISABLED','USER_NOT_FOUND','INVALID_GRANT',
      'INVALID_USER_TOKEN','INVALID_ID_TOKEN','MISSING_REFRESH_TOKEN'].includes(e.authReason);
  function exchange(a){
    // Two remembered tabs must not rotate the same refresh token at once.
    const locks=globalThis.navigator?.locks;
    return a.device&&locks?locks.request(tab+':refresh:'+a.role,()=>renew(a)):renew(a);
  }
  async function token(a,rejected){
    if(!a||Date.now()>=a.until||!matches(a)){
      if(a)expire(a);
      throw ended();
    }
    if(a.token!==rejected&&Date.now()<a.renew)return a.token;
    if(renewal?.user===a)return renewal.task;
    const task=exchange(a);
    renewal={user:a,task};
    try{return await task;}
    catch(error){
      paperImages.delete(a);
      if(invalidSession(error)){expire(a);throw ended();}
      throw error;
    }finally{if(renewal?.task===task)renewal=null;}
  }
  async function restore(role='student'){
    if(!['student','teacher'].includes(role))return '';
    suspend();
    const ticket=++epoch;
    let a=readTab(role);
    const sid=selected(role);
    try{
      if(!a&&canRemember&&sid?.startsWith('device:')){
        a=await unseal(sid);
        if(!validSaved(a,role,true))throw ended();
        a.device=true;
      }
      if(!a||ticket!==epoch)return '';
      restoring=a;
      // A fresh Firebase token detects revoked credentials even while a
      // previously issued ID token could still be accepted by Firestore.
      if(a.refresh)await exchange(a);
      else if(Date.now()>=a.renew)throw ended();
      if(ticket!==epoch||!matches(a))return '';
      await verifyMember(a);
      if(ticket!==epoch||!matches(a))return '';
      if(Date.now()>=a.until)throw ended();
      use(a);return a.code;
    }catch(error){
      if(ticket!==epoch)return '';
      if(invalidSession(error)){
        if(role==='student')window.StudioDrafts?.endSession?.();
        await discard(role,a?.sid||sid);
        return '';
      }
      throw Object.assign(Error('Could not restore this session. Check your connection and try again.'),
        {name:error.name,status:error.status,code:'restore-unavailable'});
    }finally{if(restoring===a)restoring=null;}
  }
  async function login(code,password,role){
    code=code.toUpperCase().trim();
    if(!/^CS-[A-F0-9]{8}$/.test(code)||!password)throw Error('Check your code and password.');
    const ticket=++epoch;
    restoring=null;
    try{
      const reply=await request(auth+'signInWithPassword?key='+key,'POST',
        {email:code.toLowerCase()+'@class.invalid',password,returnSecureToken:true});
      const a=credentials(reply,code,role);
      await verifyMember(a);
      if(ticket!==epoch)throw ended();
      suspend();
      account=a;
      freshLogin=role==='student'?{user:a,until:Date.now()+5*60000}:null;
    }catch(e){
      throw Error(e.status===400||e.status===403||e.status===404||e.message===''||e.expired
        ?'Check your code, password and sign-in page.':'Could not sign in. Check your connection and try again.');
    }
  }
  // A review code selects public topics. Its checksum catches a code handed
  // to the wrong student. It grants no access and never travels in a request.
  async function reviewCode(input){
    const a=classMember('student'),key=tab+':review';
    if(input===null){sessionStorage.removeItem(key);return null;}
    const previous=input===undefined;
    if(previous)input=sessionStorage.getItem(key);
    if(previous&&!input)return null;
    const code=String(input).trim().toUpperCase();
    const match=/^R1-([0-9A-F]{8})-((?:[A-H][1-5]?){1,3})-([0-9A-F]{12})$/.exec(code);
    const invalid=()=>Error('Check your review code and student account.');
    if(!match)throw invalid();
    const picks=Array.from(match[2].matchAll(/([A-H])([1-5]?)/g),m=>({
      topic:m[1].charCodeAt(0)-65,start:Number(m[2]||1)-1
    }));
    if(new Set(picks.map(p=>p.topic)).size!==picks.length||
      (a.course!=='g12'&&picks.some(p=>p.start>=4)))throw invalid();
    const course=a.course==='g12'?'g12':'g11';
    const bytes=new TextEncoder().encode(['review-v1',course,a.uid,match[1],match[2]].join('|'));
    const hash=await crypto.subtle.digest('SHA-256',bytes);
    const checksum=Array.from(new Uint8Array(hash,0,6),n=>n.toString(16).padStart(2,'0')).join('').toUpperCase();
    if(account!==a||checksum!==match[3])throw invalid();
    if(!previous)sessionStorage.setItem(key,code);
    return picks;
  }
  async function snapshot({revisionOnly=false}={}){
    const a=classMember('student');
    const path='/progress/'+a.uid+(revisionOnly?'?mask.fieldPaths=revision':'');
    let doc;
    try{doc=await classRequest(a,path,'GET');}
    catch(e){if(a===account&&e.status===404)return null;throw e;}
    const revision=Number(doc.fields.revision.integerValue);
    if(!Number.isSafeInteger(revision)||revision<1)throw Error('Invalid progress revision.');
    if(revisionOnly)return {revision};
    return {payload:doc.fields.payload.stringValue,revision,
      version:Number(doc.fields.version.integerValue),stamp:doc.updateTime};
  }
  // Compare-and-set the progress snapshot and create its receipt atomically.
  // A stale tab cannot replace another device's work or edit an existing hand-in.
  async function commit(previous,payload,receipt){
    const a=account,version=(previous?.version||0)+(receipt?1:0),revision=(previous?.revision||0)+1;
    if(receipt&&receipt.version!==version)throw Error('Unexpected version');
    const writes=[{
      update:{name:documents+'/progress/'+a.uid,fields:{payload:str(payload),revision:num(revision),version:num(version)}},
      currentDocument:previous?{updateTime:previous.stamp}:{exists:false}
    }];
    if(receipt){
      const answers=Object.fromEntries(Object.entries(receipt.answers).map(([k,v])=>[k,str(v)]));
      writes.push({update:{name:documents+'/handins/'+a.uid+'_'+version,
        fields:{uid:str(a.uid),version:num(version),submitted:str(receipt.submitted),answers:{mapValue:{fields:answers}}}},
        updateTransforms:transform,currentDocument:{exists:false}});
    }
    const reply=await classRequest(a,':commit','POST',{writes});
    return {payload,revision,version,stamp:reply.writeResults[0].updateTime};
  }
  const previewStudent=a=>a?.role==='student'&&a.preview===true;
  function requireContributor(a){
    if(previewStudent(a))throw Error('Test accounts cannot send questions or ratings to the class.');
  }
  function garden(course=account?.course){
    const a=classMember(),uid=a.uid,teacher=a.role==='teacher';
    if(previewStudent(a)||!['g11','g12'].includes(course)||a.role==='student'&&a.course!==course)
      throw Error('Use a student account in this class or a teacher account.');
    const root='classGardens/'+course+'/',prefix=documents+'/'+root;
    const blank={nickname:'',avatar:'fern',github:'',object:''};
    const avatars=['fern','daisy','acorn','berry','sun','moon','kite','boat'];
    const objects=['cherry','lights','boat','picnic','swing','tent','kite','books'];
    const personal=['nickname','avatar','github'];
    const accountCode=/cs-[a-z0-9]{8}/i;
    const validHandle=s=>typeof s==='string'&&s.length<=39&&!accountCode.test(s)&&
      (!s||/^[A-Za-z0-9]+(?:-[A-Za-z0-9]+)*$/.test(s));
    const validProfile=p=>typeof p.nickname==='string'&&/^[A-Za-z0-9\u4e00-\u9fff_ -]{0,24}$/.test(p.nickname)&&
      !accountCode.test(p.nickname)&&avatars.includes(p.avatar)&&validHandle(p.github)&&
      (p.object===''||objects.includes(p.object));
    const conflict=()=>Object.assign(Error('The park has changed. Refresh before trying again.'),{code:'conflict'});
    function live(){
      if(account!==a||!matches(a)||Date.now()>=a.until)throw ended();
    }
    // Keep the revision tied to the profile the editor actually saw. Neither
    // the version nor a caller-supplied owner can enter the editable fields.
    let cache;
    function result(){
      live();
      return {profiles:Array.from(cache.rows,([id,p])=>{
        // Keep a superseded binding visible to the teacher for revocation.
        const handle=cache.verified.get(id)?.github||'';
        const verified=teacher||handle===p.github?handle:'';
        return teacher?{id,...p,verified,code:cache.codes.get(id)}:{id,...p,verified};
      })};
    }
    async function read(){
      live();
      const previous=cache;
      const [profiles,checks,members]=await Promise.all([
        list(a,root+'profiles',Object.keys(blank)),list(a,root+'verified',['github']),
        teacher?list(a,'members',['role','course','code'],true):[]
      ]);
      // Do not rewind the local revision when a poll finishes after a commit.
      if(previous!==cache)return result();
      const rows=new Map(),verified=new Map(),codes=new Map(),versions=new Map();
      for(const doc of members){
        const f=doc.fields,code=f?.code?.stringValue;
        if(f?.role?.stringValue==='student'&&(f.course?.stringValue??'g11')===course&&code)
          codes.set(id(doc),code);
      }
      for(const doc of profiles){
        if(teacher&&!codes.has(id(doc)))continue;
        const p=Object.fromEntries(Object.keys(blank).map(k=>[k,doc.fields?.[k]?.stringValue]));
        if(!validProfile(p))continue;
        rows.set(id(doc),p);
        versions.set(id(doc),doc.updateTime);
      }
      for(const doc of checks){
        const github=doc.fields?.github?.stringValue;
        if(validHandle(github))verified.set(id(doc),{github,stamp:doc.updateTime});
      }
      cache={rows,verified,codes,versions};
      return result();
    }
    async function commitPark(writes){
      try{
        const reply=await classRequest(a,':commit','POST',{writes});
        const next=reply.writeResults?.[0]?.updateTime;
        if(!reply.writeResults?.length||!next&&!writes[0].delete)
          throw Error('Refresh the park to check whether this change was saved.');
        return next;
      }catch(e){
        if([404,409,412].includes(e.status)||['FAILED_PRECONDITION','ALREADY_EXISTS','ABORTED'].includes(e.reason))
          throw conflict();
        throw e;
      }
    }
    async function verify(student,github){
      live();
      if(!teacher)throw Error('Only teachers can verify GitHub usernames.');
      if(typeof student!=='string'||!/^[a-zA-Z0-9_-]{1,128}$/.test(student)||!validHandle(github))
        throw Error('Choose a class profile and its GitHub username.');
      if(!cache)await read();
      live();
      const profile=cache.rows.get(student),prior=cache.verified.get(student);
      const stamp=cache.versions.get(student);
      if(!profile||prior&&!prior.stamp||!github&&!prior||github&&(!stamp||profile.github!==github))
        throw conflict();
      const name=prefix+'verified/'+student;
      // Bind an approval to the exact profile reviewed and to the current
      // verification record. A withdrawal targets the old binding alone.
      const writes=github?[
        {update:{name,fields:{github:str(github)}},currentDocument:prior?{updateTime:prior.stamp}:{exists:false}},
        {verify:prefix+'profiles/'+student,currentDocument:{updateTime:stamp}}
      ]:[{delete:name,currentDocument:{updateTime:prior.stamp}}];
      const next=await commitPark(writes);
      const verified=new Map(cache.verified);
      if(github)verified.set(student,{github,stamp:next});
      else verified.delete(student);
      cache={...cache,verified};
      return result();
    }
    async function write(changes){
      live();
      if(teacher)throw Error('Only students can edit their profile or place a park object.');
      if(!cache)await read();
      live();
      const {rows}=cache,stamp=cache.versions.get(uid),prior=rows.get(uid),object=changes.object;
      if(prior&&!stamp)throw conflict();
      if(object&&(prior?.object||Array.from(rows.values()).some(p=>p.object===object)))throw conflict();
      const updated={...(prior||blank),...changes};
      const fields=Object.fromEntries(Object.entries(prior?changes:updated).map(([key,value])=>[key,str(value)]));
      const profile={update:{name:prefix+'profiles/'+uid,fields},
        currentDocument:prior?{updateTime:stamp}:{exists:false}};
      if(prior)profile.updateMask={fieldPaths:Object.keys(changes)};
      const writes=[profile];
      // A placement is one atomic claim. A stale profile or an occupied plot
      // fails the entire commit, including on simultaneous first placements.
      if(object)writes.push({update:{name:prefix+'plots/'+object,fields:{owner:str(uid)}},
        currentDocument:{exists:false}});
      const next=await commitPark(writes);
      cache={...cache,rows:new Map(cache.rows).set(uid,updated),versions:new Map(cache.versions).set(uid,next)};
      return result();
    }
    async function save(input){
      if(!input||typeof input!=='object'||Array.isArray(input)||Object.keys(input).some(k=>!personal.includes(k)))
        throw Error('Only a nickname, avatar and GitHub username can be saved.');
      const changes=Object.fromEntries(personal.filter(k=>Object.hasOwn(input,k)).map(k=>[k,input[k]]));
      if(!Object.keys(changes).length||!validProfile({...blank,...changes}))
        throw Error('Check your nickname, avatar and GitHub username.');
      if(Object.hasOwn(changes,'nickname'))changes.nickname=changes.nickname.trim();
      return write(changes);
    }
    async function place(object){
      if(!objects.includes(object))throw Error('Choose an available park object.');
      return write({object});
    }
    return Object.freeze({uid,course,read,save,place,verify});
  }
  async function rate(id,activity,stars,comment){
    requireContributor(account);
    // No profile identifier, raw answer, score, history or page URL in this document.
    if(!account&&(!anonymous||anonymous.renew<Date.now())){
      const r=await request(auth+'signUp?key='+key,'POST',{returnSecureToken:true});
      anonymous=credentials(r,'','guest');
    }
    const write={update:{name:documents+'/ratings/'+id,fields:{activity:str(activity),
      stars:num(stars),comment:str(comment)}},currentDocument:{exists:false},updateTransforms:transform};
    if(account)await classRequest(account,':commit','POST',{writes:[write]});
    else await request(rest+':commit','POST',{writes:[write]},await token(anonymous));
  }
  // A dashboard opens multiple reports together. Share only an in-flight
  // roster read for this session, with the same test-account visibility.
  const rosterReads=new WeakMap();
  async function list(a,collection,fields=[],classOnly=false){
    const classList=collection==='members'&&a.role==='teacher'&&(!includeTest||classOnly===true);
    if(collection!=='members'||a.role!=='teacher'||!fields.length)
      return listPages(a,collection,fields,classList);
    const current=rosterReads.get(a);
    if(current&&current.classList===classList&&fields.every(k=>current.fields.includes(k)))
      return current.task;
    const entry={classList,fields,task:listPages(a,collection,fields,classList)};
    rosterReads.set(a,entry);
    try{return await entry.task;}
    finally{if(rosterReads.get(a)===entry)rosterReads.delete(a);}
  }
  async function listPages(a,collection,fields,classList){
    const rows=[];let page;
    // Analytics always use the enrolled class, including on a page where
    // the teacher has opted into viewing test submissions for marking.
    if(classList&&fields.length&&!fields.includes('preview'))fields=[...fields,'preview'];
    const mask=fields.map(field=>'&mask.fieldPaths='+encodeURIComponent(field)).join('');
    do{
      if(account!==a)throw Error('Signed out');
      const query='?pageSize=250'+mask+(page?'&pageToken='+encodeURIComponent(page):'');
      const data=await classRequest(a,'/'+collection+query,'GET');
      rows.push(...data.documents||[]);
      page=data.nextPageToken;
    }while(page);
    return classList?rows.filter(row=>row.fields?.preview?.booleanValue!==true):rows;
  }
  // Each signed-in student can read their own latest goal days. A field
  // mask preserves the other device's goal. No practice answers travel here.
  const shanghaiDay=()=>Math.floor((Date.now()+28800000)/86400000);
  const reportedGoal=new WeakMap();
  async function writeSteps(day,answered,total){
    const a=classMember('student');
    if(day!==shanghaiDay()||!Number.isInteger(answered)||![2,3].includes(total)||answered<1||answered>=total)
      throw Error('Invalid daily progress.');
    const name=documents+'/dailySteps/'+a.uid;
    const fields={day:num(day),answered:num(answered),total:num(total)};
    await classRequest(a,':commit','POST',{writes:[{update:{name,fields}}]});
  }
  async function writeGoals(day,daily,card){
    const a=classMember('student');
    if(day!==shanghaiDay()||typeof daily!=='boolean'||typeof card!=='boolean'||(!daily&&!card))
      throw Error('Invalid goal update.');
    const fields={};
    if(daily)fields.daily=num(day);
    if(card)fields.card=num(day);
    const name=documents+'/dailyStatus/'+a.uid;
    const row={update:{name,fields},updateMask:{fieldPaths:Object.keys(fields)}};
    // Once this sign-in has confirmed the other goal, commit the final
    // field and the weekly day together. The Rules check getAfter() and
    // the week's revision. A lost response can be retried by date.
    const prior=reportedGoal.get(a);
    const pair=prior?.day===day&&(prior.daily&&card||prior.card&&daily);
    if(day>=attendanceStart&&(daily&&card||pair)){
      await attendanceEntry(a,day,day,undefined,row);
      reportedGoal.set(a,{day,daily:true,card:true});
      return;
    }
    const result=await classRequest(a,':commit','POST',{writes:[row]});
    if(!result.writeResults?.[0]?.updateTime)throw Error('Check-in unavailable.');
    // Different devices can finish concurrently. Read after the masked
    // write so the last device sees both, even when both started empty.
    if(day>=attendanceStart&&day===shanghaiDay()){
      reportedGoal.set(a,{day,daily,card});
      if(await goalsOn(a,day))await attendanceEntry(a,day,day);
    }
  }
  const goalRequests=new WeakMap();
  async function goalDocs(a,classOnly,{weekly=false}={}){
    // A dashboard refresh can request both summaries together. Share the
    // in-flight reads for this sign-in, never a later roster snapshot.
    const pending=(classOnly&&goalRequests.get(a))||Promise.allSettled([
      list(a,'members',['role','course','code'],classOnly),list(a,'dailyStatus',['daily','card'])]);
    if(classOnly)goalRequests.set(a,pending);
    try{
      const [members,status]=await pending;
      if(members.status==='rejected')throw members.reason;
      if(status.status==='fulfilled')return [members.value,status.value];
      // A missing secondary feed cannot invalidate confirmed weekly dates.
      // Keep the Daily view, roster and session checks strict.
      const error=status.reason;
      if(!weekly||error?.expired||[400,401,403].includes(error?.status)||a!==account)throw error;
      return [members.value,null];
    }finally{if(goalRequests.get(a)===pending)goalRequests.delete(a);}
  }
  async function readGoals({dates=false,classOnly=false,steps=false}={}){
    const a=classMember('teacher');
    const [[members,reports],partials]=await Promise.all([goalDocs(a,classOnly===true),
      steps?list(a,'dailySteps',['day','answered','total']).catch(()=>null):[]]);
    const counts=new Map((partials??[]).map(doc=>[id(doc),doc.fields]));
    if(a!==account)throw Error('Signed out');
    const day=shanghaiDay();
    // Each field stores a single latest check-in. Keep older dates only
    // for a caller showing the last report, never as an attendance history.
    const latest=value=>typeof value==='string'&&/^[1-9]\d{0,6}$/.test(value)&&Number(value)<=day?
      Number(value):null;
    const byUser=new Map(reports.map(doc=>[id(doc),doc.fields]));
    const roster=[],seen=new Set();
    for(const member of members){
      const f=member.fields;
      if(f?.role?.stringValue!=='student')continue;
      const code=f.code?.stringValue,course=f.course?.stringValue??'g11';
      if(typeof code!=='string'||!/^CS-[A-F0-9]{8}$/.test(code)||seen.has(code)||!['g11','g12'].includes(course))
        throw Error('Invalid class roster.');
      seen.add(code);
      const current=byUser.get(id(member));
      const dailyDay=latest(current?.daily?.integerValue),cardDay=latest(current?.card?.integerValue);
      const row={code,course,daily:dailyDay===day,card:cardDay===day};
      // A failed optional feed says nothing about the learner's activity.
      // The separately confirmed completion and flashcard reports still stand.
      if(!row.daily&&partials===null)row.progressUnavailable=true;
      const partial=counts.get(id(member));
      if(!row.daily&&Number(partial?.day?.integerValue)===day){
        const answered=Number(partial.answered?.integerValue),total=Number(partial.total?.integerValue);
        if(Number.isInteger(answered)&&answered>0&&[2,3].includes(total)&&answered<total)
          row.steps={day,answered,total};
      }
      if(dates===true)Object.assign(row,{dailyDay,cardDay});
      roster.push(row);
    }
    return roster.sort((a,b)=>a.course.localeCompare(b.course)||a.code.localeCompare(b.code));
  }
  // Weekly attendance starts on Monday 28 December 2026 in Shanghai. Server
  // rules validate the clock and require immutable, append-only day entries.
  const attendanceStart=20815;
  const mondayOf=day=>day-(day+3)%7;
  const attendancePath=week=>'attendanceWeeks/'+week+'/records';
  async function ownDoc(a,path){
    try{return await classRequest(a,'/'+path+'/'+a.uid,'GET');}
    catch(e){if(a===account&&e.status===404)return null;throw e;}
  }
  function bothGoals(fields,day){
    return fields?.daily?.integerValue===String(day)&&fields?.card?.integerValue===String(day);
  }
  async function goalsOn(a,day){
    return bothGoals((await ownDoc(a,'dailyStatus'))?.fields,day);
  }
  function attendanceDays(doc,week,today){
    if(!doc)return [];
    const fields=doc.fields?.days?.mapValue?.fields;
    if(!fields||typeof fields!=='object')throw Error('Check the weekly record.');
    const days=Object.entries(fields).map(([key,value])=>{
      const day=Number(key.slice(1)),completedDay=Number(value?.integerValue);
      if(!Number.isInteger(day)||key!=='d'+day||day<week||day>=week+7||
        !Number.isInteger(completedDay)||completedDay<day||completedDay>day+2||
        completedDay>=week+7||completedDay>today)throw Error('Check the credited dates.');
      return {day,kind:day===completedDay?'normal':'makeup',completedDay};
    }).sort((a,b)=>a.day-b.day);
    const makeup=days.filter(r=>r.kind==='makeup');
    if(!days.length||makeup.length>2||makeup.some(r=>!days.some(d=>d.day===r.completedDay&&d.kind==='normal')))
      throw Error('Check the make-up history.');
    return days;
  }
  const creditedDay=new WeakMap();
  // Expose only today's confirmed weekly count to the result screen.
  // Never derive a receipt from a profile or from the two goal flags.
  function confirmedDays(){
    const receipt=creditedDay.get(account);
    return receipt?.today===shanghaiDay()?receipt.count:undefined;
  }
  async function attendanceEntry(a,today,day,proof,goalWrite){
    const monday=mondayOf(today),path=attendancePath(monday);
    const reading=day===undefined,makeup=!reading&&day!==today;
    const response=days=>{
      if(days.some(row=>row.day===today)){
        const prior=creditedDay.get(a);
        if(prior?.today!==today||prior.count<days.length)creditedDay.set(a,{today,count:days.length});
      }
      return {today,monday,startsAt:attendanceStart,days};
    };
    if(today<attendanceStart){
      if(reading)return response([]);
      throw Error('The weekly goal has not started.');
    }
    if(makeup&&(!Number.isInteger(day)||day<monday||day>=today||day<today-2||
      proof?.daily!==3||proof.card!==1||typeof proof.round!=='string'||!/^[a-f0-9]{32}$/.test(proof.round)))
      throw Error('Finish a new round for an eligible missed day.');
    if(!makeup&&proof!=null)throw Error('A make-up must be for a missed day.');
    const target=reading?today:day;
    // Compare-and-set the weekly document. On conflict, verify the winning
    // receipt and recompute the remaining allowance before retrying.
    let conflict;
    for(let attempt=0;attempt<3;attempt++){
      // Always authorise the week's read. While today's credit is unknown,
      // check legacy goal completion in parallel, never on a make-up.
      const [doc,complete]=await Promise.all([ownDoc(a,path),
        reading&&creditedDay.get(a)?.today!==today?goalsOn(a,today):null]);
      if(conflict&&doc?.updateTime===conflict.stamp)throw conflict.error;
      const days=attendanceDays(doc,monday,today);
      if(a!==account||today!==shanghaiDay())throw Error('Refresh this week.');
      if(days.some(r=>r.day===target))return response(days);
      if(reading&&!(complete??await goalsOn(a,today)))return response(days);
      const rounds=[...(doc?.fields?.rounds?.arrayValue?.values||[])];
      if(makeup){
        if(!days.some(r=>r.day===today))throw Error('Complete both goals today first.');
        if(rounds.length>=2||rounds.some(row=>row.mapValue.fields.round.stringValue===proof.round))
          throw Error('Check the remaining make-ups for this week.');
        rounds.push({mapValue:{fields:{day:num(day),round:str(proof.round),daily:num(3),card:num(1)}}});
      }
      const entries={...doc?.fields?.days?.mapValue?.fields,['d'+target]:num(today)};
      const fields={week:num(monday),day:num(target),days:{mapValue:{fields:entries}},rounds:{arrayValue:{values:rounds}}};
      const write={update:{name:documents+'/'+path+'/'+a.uid,fields},
        currentDocument:doc?{updateTime:doc.updateTime}:{exists:false}};
      try{
        const writes=goalWrite?[goalWrite,write]:[write];
        const result=await classRequest(a,':commit','POST',{writes});
        if(!writes.every((_,i)=>result.writeResults?.[i]?.updateTime))throw Error('No weekly receipt.');
        return response(attendanceDays({fields},monday,today));
      }catch(e){
        // Rules can reject an already-credited date before checking the
        // precondition. Retry only if a concurrent commit changed the record.
        if(![403,409,412].includes(e.status)&&!['FAILED_PRECONDITION','ALREADY_EXISTS'].includes(e.reason))throw e;
        conflict={stamp:doc?.updateTime,error:e};
      }
    }
    throw Error('Weekly record changed. Check your progress again.');
  }
  const attendance=async()=>attendanceEntry(classMember('student'),shanghaiDay());
  const checkIn=async(day,proof)=>attendanceEntry(classMember('student'),shanghaiDay(),day,proof);
  async function readAttendance({course,week=mondayOf(shanghaiDay())}={}){
    const a=classMember('teacher'),today=shanghaiDay();
    if(!['g11','g12'].includes(course)||!Number.isInteger(week)||week!==mondayOf(week)||
        week<attendanceStart||week>today)throw Error('Choose a valid class and week.');
    const current=week===mondayOf(today);
    const [[members,reports],records]=await Promise.all([
      current?goalDocs(a,true,{weekly:true}):Promise.all([list(a,'members',['role','course','code'],true),[]]),
      list(a,attendancePath(week),['days'])
    ]);
    if(a!==account)throw Error('Signed out');
    const complete=new Set((reports||[]).filter(r=>bothGoals(r.fields,today)).map(id));
    const byUid=new Map(records.map(d=>[id(d),d])),seen=new Set(),rows=[];
    for(const m of members){
      const f=m.fields;
      if(f?.role?.stringValue!=='student'||(f.course?.stringValue??'g11')!==course)continue;
      const code=f.code?.stringValue,uid=id(m);
      if(!/^CS-[A-F0-9]{8}$/.test(code)||seen.has(code))throw Error('Invalid class roster.');
      seen.add(code);
      const days=attendanceDays(byUid.get(uid),week,today);
      // The two goals can arrive before the weekly write, especially across
      // devices. A transient status must never turn into a credited date.
      const row={code,course,days};
      if(current&&complete.has(uid)&&!days.some(r=>r.day===today))row.pendingDay=today;
      rows.push(row);
    }
    return {today,week,startsAt:attendanceStart,rows:rows.sort((x,y)=>x.code.localeCompare(y.code)),
      goalsUnavailable:reports===null};
  }
  // Only a manual share sends public topic IDs, latest outcomes and the
  // Shanghai day. Never read a student's progress to populate a class view.
  const topicResults=['first','corrected','retry'];
  async function shareTopics(day,rows){
    const a=classMember('student');
    const bank=window.TopicCatalog[a.course==='g12'?'g12':'g11'];
    if(day!==shanghaiDay()||!Array.isArray(rows)||rows.length<1||rows.length>3)throw Error('Invalid round.');
    const fields={};
    for(const row of rows){
      if(!row||!bank.some(t=>t.id===row.id)||Object.hasOwn(fields,row.id)||!topicResults.includes(row.result))
        throw Error('Invalid topic result.');
      fields[row.id]={mapValue:{fields:{day:num(day),result:str(row.result)}}};
    }
    const write={update:{name:documents+'/topicShares/'+a.uid,fields},
      updateMask:{fieldPaths:Object.keys(fields)}};
    const result=await classRequest(a,':commit','POST',{writes:[write]});
    if(!result.writeResults?.[0]?.updateTime)throw Error('Sharing was not confirmed.');
  }
  async function readTopicShares({classOnly=false}={}){
    const a=classMember('teacher'),catalog=window.TopicCatalog;
    const [members,reports]=await Promise.all([list(a,'members',['role','course'],classOnly),
      list(a,'topicShares',[...catalog.g11,...catalog.g12].map(t=>t.id))]);
    if(account!==a)throw Error('Signed out');
    const courses=new Map();
    for(const m of members){
      const course=m.fields?.course?.stringValue??'g11';
      if(m.fields?.role?.stringValue==='student'&&['g11','g12'].includes(course))courses.set(id(m),course);
    }
    const today=shanghaiDay(),rows=[];
    for(const doc of reports){
      const uid=id(doc),course=courses.get(uid);
      if(!course)continue;
      courses.delete(uid);
      const topics={};
      for(const t of catalog[course]){
        const f=doc.fields?.[t.id]?.mapValue?.fields;
        const day=Number(f?.day?.integerValue),result=f?.result?.stringValue;
        if(Number.isSafeInteger(day)&&day<=today&&day>=today-6&&topicResults.includes(result))
          topics[t.id]={day,result};
      }
      if(Object.keys(topics).length)rows.push({course,topics});
    }
    return rows;
  }
  async function readClass(){
    const a=account;
    if(a?.role!=='teacher')throw Error('Sign in as a teacher.');
    const [members,papers,reviews]=await Promise.all([
      list(a,'members',['role','course','code']),list(a,'handins'),list(a,'ratings')
    ]);
    if(a!==account)throw Error('Signed out');
    const byUid=new Map(members.filter(m=>m.fields.role.stringValue==='student'&&m.fields.course?.stringValue!=='g12').map(m=>[id(m),m.fields.code.stringValue]));
    const roster=[...byUid.values()].sort();
    const groups=new Map(),received={};
    for(const doc of papers){
      const f=doc.fields,profile=byUid.get(f.uid.stringValue);
      if(!profile)continue;
      const answers=Object.fromEntries(Object.entries(f.answers.mapValue.fields).map(([k,v])=>[k,v.stringValue]));
      if(!groups.has(profile))groups.set(profile,{format:'cs-learning-homework-v1',assignment:'ch1-week-01',profile,versions:[]});
      const version=Number(f.version.integerValue);
      const rows=groups.get(profile).versions;
      if(version>rows.length)received[profile]=time(f.received.timestampValue);
      rows[version-1]={version,submitted:f.submitted.stringValue,answers};
    }
    const feedback=reviews.map(doc=>{
      const f=doc.fields;
      const day=new Date(Date.parse(f.received.timestampValue)+28800000).toISOString().slice(0,10);
      return {id:id(doc),day,activity:f.activity.stringValue,stars:Number(f.stars.integerValue),comment:f.comment.stringValue};
    });
    return {roster,homework:[...groups.values()],feedback,received};
  }
  // Studio writes use the signed-in account. The guest rating identity is
  // never a fallback here. The same boundaries are enforced by Firestore.
  const studioId=value=>typeof value==='string'&&/^[0-9a-f]{32}$/.test(value);
  const starsOK=value=>Number.isInteger(value)&&value>=1&&value<=5;
  const statuses=['pending','approved','declined','withdrawn'];
  const studioReasons=Object.freeze({
    clarity:'Use shorter sentences and ask for one clear answer.',
    conditions:'Include every value and condition needed to solve the question.',
    unit:'State which unit or answer format to use.',
    answer:'Check that the original answer still works for your version.',
    privacy:'Remove names, links and contact details.'
  });
  const studioReason=value=>typeof value==='string'&&Object.hasOwn(studioReasons,value);
  function returnNote(f){
    const reason=f.reason?.stringValue;
    return f.state?.stringValue==='declined'&&studioReason(reason)?{reason}:{};
  }
  function validProposal(recipe,wording=''){
    if(typeof recipe!=='string'||recipe.length>20||typeof wording!=='string')return false;
    const remix=/^2\/([0-9]|1[0-9]|2[0-3])\/([0-9]|1[0-9]|2[0-3])\/[01]$/.exec(recipe);
    if(!remix)return wording===''&&
      /^1\/[0-5]\/([0-9]|[12][0-9]|3[01])\/([0-9]|[12][0-9]|3[01])\/(0|[1-9][0-9]{0,7})$/.test(recipe)&&
      Number(recipe.split('/')[4])<=67108863;
    const skill=Number(remix[1]);
    const limit=window.StudioRemix?.size?.(skill)??({0:13,1:20,2:20,3:24,5:20,6:24,14:24,16:9}[skill]??16);
    if(Number(remix[2])>=limit)return false;
    if(wording==='')return true;
    const length=Array.from(wording).length;
    return length>=12&&length<=360&&wording.trim()===wording&&/[A-Za-z]/.test(wording)&&
      !/[\x00-\x1f\x7f\u200b-\u200f\u2028-\u202e\u2060-\u206f@＠]/.test(wording)&&
      !/(:\/\/|www[.]|[a-z0-9][.][a-z]{2,}|cs[ _-]*[a-z0-9]{8}|wechat|whatsapp|telegram|discord|instagram|<[a-z!/][^>]*>)/i.test(wording)&&
      !/([2-9]|[01][ .()+-]*[2-9])([ .()+-]*[0-9]){8,}/.test(wording);
  }
  function classMember(role){
    if(!account||!['student','teacher'].includes(account.role)||role&&account.role!==role)
      throw Error('Sign in with the right class account.');
    return account;
  }
  function studioMember(role){
    const a=classMember(role);
    if(a.role==='student'&&a.course==='g12')throw Error('Use your G11 account for Question Studio.');
    return a;
  }
  async function classRequest(a,path,method,body,keepalive=false,rejected){
    const bearer=await token(a,rejected);
    if(account!==a)throw Error('Signed out');
    let result;
    try{result=await request(rest+path,method,body,bearer,keepalive);}
    catch(error){
      if(error.status===401||error.status===403)paperImages.delete(a);
      // A 401 is a definite rejection. Never replay uncertain writes or
      // treat a normal Rules denial (e.g. a stale draft) as a bad token.
      if(error.status===401&&!rejected&&a===account&&a.refresh)
        return classRequest(a,path,method,body,keepalive,bearer);
      if(persisted===a&&(error.status===401||error.status===403&&method==='GET'&&
        (path==='/progress/'+a.uid||path.startsWith('/members?'))))expire(a);
      throw error;
    }
    if(account!==a)throw Error('Signed out');
    return result;
  }

  async function passwordPromptNeeded(){
    const a=classMember('student');
    try{
      await classRequest(a,'/studentPreferences/'+a.uid,'GET');
      return false;
    }catch(e){
      if(a===account&&e.status===404)return true;
      throw Error('Could not check the password reminder.');
    }
  }
  async function dismissPasswordPrompt(){
    const a=classMember('student');
    const write={update:{name:documents+'/studentPreferences/'+a.uid,fields:{}},
      currentDocument:{exists:false},updateTransforms:[{fieldPath:'offered',setToServerValue:'REQUEST_TIME'}]};
    try{
      await classRequest(a,':commit','POST',{writes:[write]});
      return true;
    }catch(e){
      if(a===account&&e.reason==='ALREADY_EXISTS')return true;
      // A second device may have created it, or we may have lost the reply.
      if(a===account&&!(await passwordPromptNeeded()))return true;
      throw Error('Could not save the password reminder.');
    }
  }
  function passwordError(code,message){
    return Object.assign(Error(message),{code});
  }
  const again=()=>passwordError('reauth','Please sign in again before changing your password.');
  const changed=()=>passwordError('changed','Password changed. Please sign in again with your new password.');
  const uncertain=()=>passwordError('uncertain','Could not confirm the change. Sign in with your new password first. If that fails, try your previous password.');
  function authFailure(error,updating){
    const reason=error.authReason||error.reason;
    if(error.status===429||reason==='TOO_MANY_ATTEMPTS_TRY_LATER')
      return passwordError('busy','Too many attempts. Please wait and try again later.');
    if(['WEAK_PASSWORD','PASSWORD_DOES_NOT_MEET_REQUIREMENTS','PASSWORD_POLICY_VIOLATION'].includes(reason))
      return passwordError('policy','Choose a stronger password to meet the class password policy.');
    if(!updating&&['INVALID_PASSWORD','INVALID_LOGIN_CREDENTIALS','INVALID_CREDENTIAL'].includes(reason))
      return passwordError('current','Check your current password and try again.');
    if([400,401,403].includes(error.status))return again();
    return updating?uncertain():passwordError('network','Could not verify your current password. Check your connection and try again.');
  }
  async function changePassword(currentPassword,newPassword){
    const a=account;
    if(a?.role!=='student'||Date.now()>=a.until)throw again();
    if(changing===a)throw passwordError('busy','A password change is already in progress.');
    if(typeof newPassword!=='string'||!newPassword.trim()||newPassword.length>128||Array.from(newPassword).length<8)
      throw passwordError('policy','Use 8 to 128 characters for your new password.');
    if(currentPassword===newPassword)throw passwordError('policy','Choose a different password.');
    changing=a;
    try{
      let idToken;
      if(currentPassword===null){
        if(freshLogin?.user!==a||Date.now()>=freshLogin.until||persisted===a)throw again();
        idToken=a.token;
      }else{
        if(typeof currentPassword!=='string'||!currentPassword)
          throw passwordError('current','Enter your current password.');
        let reply;
        try{
          reply=await request(auth+'signInWithPassword?key='+key,'POST',{
            email:a.code.toLowerCase()+'@class.invalid',password:currentPassword,returnSecureToken:true});
        }catch(e){throw authFailure(e,false);}
        if(a!==account||reply?.localId!==a.uid||typeof reply.idToken!=='string'||!reply.idToken)throw again();
        idToken=reply.idToken;
      }
      let result;
      try{
        result=await request(auth+'update?key='+key,'POST',{idToken,password:newPassword,returnSecureToken:true});
      }catch(e){
        const problem=authFailure(e,true);
        if(a===account&&['uncertain','reauth'].includes(problem.code))freshLogin=null;
        throw problem;
      }
      // Never reinstate a signed-out account or copy a response into another
      // account. A new object also invalidates any in-flight token renewal.
      if(account!==a)throw changed();
      freshLogin=null;
      if(result?.localId!==a.uid)throw uncertain();
      if(typeof result.idToken!=='string'||!result.idToken||typeof result.refreshToken!=='string'||!result.refreshToken)
        throw changed();
      const next=credentials(result,a.code,'student');
      next.course=a.course;
      if(previewStudent(a))next.preview=true;
      next.until=a.until;next.issued=a.issued;
      next.device=a.device;next.sid=a.sid;
      if(persisted===a){
        try{
          if(!matches(a))throw changed();
          await remember(next);
          if(a!==account||!matches(a))throw changed();
        }
        catch{
          // The Auth change succeeded. Never leave an old token for reload.
          if(a===account)logout();
          throw changed();
        }
        persisted=next;
      }
      paperImages.delete(a);
      account=next;
      return true;
    }finally{
      if(changing===a)changing=null;
    }
  }
  async function propose(recipe,wording=''){
    const a=studioMember('student');
    requireContributor(a);
    if(!validProposal(recipe,wording))throw Error('Check the question and remove any contact details.');
    const key=Array.from(crypto.getRandomValues(new Uint8Array(16)),b=>b.toString(16).padStart(2,'0')).join('');
    const fields={owner:str(a.uid),recipe:str(recipe),wording:str(wording),state:str('pending')};
    const write={update:{name:documents+'/studioSubmissions/'+key,fields},
      currentDocument:{exists:false},updateTransforms:transform};
    await classRequest(a,':commit','POST',{writes:[write]});
    return key;
  }
  async function proposalStatus(key){
    const a=studioMember('student');
    if(!studioId(key))throw Error('Invalid submission');
    const doc=await classRequest(a,'/studioSubmissions/'+key+'?mask.fieldPaths=state','GET');
    const state=doc.fields?.state?.stringValue;
    if(!statuses.includes(state))throw Error('Unknown submission status');
    return state;
  }
  async function myProposals(options){
    const a=studioMember('student');
    const includeWording=options?.includeWording===true&&Object.hasOwn(options,'includeWording');
    // The status list needs only a custom flag. For editing, check ownership
    // again before returning any private text. Never expose the owner field.
    const fields=['recipe','wording','state','received'];
    if(includeWording)fields.push('owner','reason');
    const rows=await classRequest(a,':runQuery','POST',{structuredQuery:{
      select:{fields:fields.map(fieldPath=>({fieldPath}))},
      from:[{collectionId:'studioSubmissions'}],
      where:{fieldFilter:{field:{fieldPath:'owner'},op:'EQUAL',value:str(a.uid)}}
    }});
    return rows.filter(row=>row.document&&(!includeWording||row.document.fields?.owner?.stringValue===a.uid)).map(({document:doc})=>{
      const f=doc.fields,wording=f.wording?.stringValue;
      const item={id:id(doc),recipe:f.recipe.stringValue,state:f.state.stringValue,
        received:time(f.received.timestampValue),custom:Boolean(wording)};
      if(includeWording&&item.custom&&validProposal(item.recipe,wording))item.wording=wording;
      if(includeWording)Object.assign(item,returnNote(f));
      return item;
    }).sort((x,y)=>y.received.localeCompare(x.received));
  }
  async function reviewQueue(){
    const a=classMember('teacher');
    const [queue,votes]=await Promise.all([
      list(a,'studioSubmissions',['recipe','wording','state','received','reason']),
      list(a,'studioVotes',['question','stars']).catch(error=>{
        // Ratings are optional. Never hide membership or authentication errors.
        if(!error.expired&&(error.status===408||error.status===429||error.status>=500||
          (!error.status&&['TypeError','AbortError'].includes(error.name))))return null;
        throw error;
      })
    ]);
    if(account!==a)throw Error('Signed out');
    const scores=new Map();
    for(const doc of votes||[]){
      const key=doc.fields.question?.stringValue,stars=Number(doc.fields.stars?.integerValue);
      if(!studioId(key)||!starsOK(stars))continue;
      if(!scores.has(key))scores.set(key,[]);
      scores.get(key).push(stars);
    }
    return queue.map(doc=>{
      const f=doc.fields;
      return {id:id(doc),recipe:f.recipe.stringValue,wording:f.wording.stringValue,
        state:f.state.stringValue,received:time(f.received.timestampValue),stamp:doc.updateTime,
        ...returnNote(f),ratings:votes===null?null:(scores.get(id(doc))||[]).sort((x,y)=>x-y)};
    }).sort((x,y)=>y.received.localeCompare(x.received));
  }
  async function decide(row,action,reason=''){
    const a=classMember('teacher');
    const allowed=row?.state==='pending'?['approved','declined']:row?.state==='approved'?['withdrawn']:[];
    if(!studioId(row?.id)||!allowed.includes(action)||typeof row.stamp!=='string'||!Number.isFinite(Date.parse(row.stamp)))
      throw Error('Reload the review queue before making a decision.');
    const fields={state:str(action)};
    if(reason!==''){
      if(action!=='declined'||!studioReason(reason))throw Error('Choose a valid revision note.');
      fields.reason=str(reason);
    }
    // Preserve the original Firestore updateTime at full precision for CAS.
    const writes=[{update:{name:documents+'/studioSubmissions/'+row.id,fields},
      updateMask:{fieldPaths:Object.keys(fields)},currentDocument:{updateTime:row.stamp}}];
    const name=documents+'/studioPublished/'+row.id;
    if(action==='approved'){
      if(!validProposal(row.recipe,row.wording))throw Error('Check this question before approval.');
      writes.push({update:{name,fields:{recipe:str(row.recipe),wording:str(row.wording)}},
        currentDocument:{exists:false},updateTransforms:[{fieldPath:'published',setToServerValue:'REQUEST_TIME'}]});
    }else if(action==='withdrawn'){
      writes.push({delete:name,currentDocument:{exists:true}});
    }
    await classRequest(a,':commit','POST',{writes});
  }
  async function classQuestions(){
    const a=studioMember();
    const rows=await list(a,'studioPublished',['recipe','wording','published']);
    if(account!==a)throw Error('Signed out');
    return rows.map(doc=>{
      const f=doc.fields;
      return {id:id(doc),recipe:f.recipe.stringValue,wording:f.wording.stringValue,published:time(f.published.timestampValue)};
    }).sort((x,y)=>y.published.localeCompare(x.published));
  }
  async function vote(key,stars){
    const a=studioMember('student');
    requireContributor(a);
    if(!studioId(key)||!starsOK(stars))throw Error('Choose 1 to 5 stars for a published question.');
    const fields={question:str(key),stars:num(stars)};
    const write={update:{name:documents+'/studioVotes/'+a.uid+'_'+key,fields},updateTransforms:transform};
    await classRequest(a,':commit','POST',{writes:[write]});
  }
  // The original papers are a separate assignment. A legacy short answer
  // can never become a submission to a complete question.
  const paperPath='/paperPacks/ch1-week-01-original';
  const paperMaxima={
    '9618_s24_13_q1':9,'9618_w22_13_q9':4,'9618_w23_12_q3':6,'9618_s25_12_q2':7,
    '9618_s22_11_q1':5,'9618_s23_12_q4':6,'9618_s26_13_q6':8,'9618_w25_11_q1':7
  };
  const paperIds=Object.keys(paperMaxima);
  const paperOverview=new WeakMap(),paperRoster=new WeakMap();
  function checkMarkItems(items,draft){
    if(!items||Object.keys(items).length!==paperIds.length||!paperIds.every(k=>{
      const r=items[k];
      const tagged=r&&Object.hasOwn(r,'skill');
      return r&&Object.keys(r).length===(tagged?3:2)&&typeof r.comment==='string'&&r.comment.length<=400&&
        (!tagged||Number.isInteger(r.skill)&&r.skill>=0&&r.skill<24&&Number.isInteger(r.mark)&&r.mark<paperMaxima[k])&&
        !/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f-\x9f]/.test(r.comment)&&
        ((draft&&r.mark===null)||(Number.isInteger(r.mark)&&r.mark>=0&&r.mark<=paperMaxima[k]));
    }))throw Error('Check the marks and comments.');
  }
  function paperMarks(doc,uid,version,draft=false,summary=false){
    if(!doc)return null;
    const f=doc.fields;
    if(id(doc)!==uid+'_'+version||f.uid.stringValue!==uid||Number(f.version.integerValue)!==version||
       !Number.isFinite(Date.parse(doc.updateTime)))throw Error('Unable to verify returned marks.');
    const items=Object.fromEntries(Object.entries(f.items.mapValue.fields).map(([k,v])=>{
      const row=v.mapValue.fields;
      return [k,{mark:row.mark.nullValue===null?null:Number(row.mark.integerValue),
        comment:summary?'':row.comment.stringValue,...(row.skill?{skill:Number(row.skill.integerValue)}:{})}];
    }));
    checkMarkItems(items,draft);
    // Firestore update times can include microseconds. Keep them intact for preconditions.
    return {version,items,stamp:doc.updateTime};
  }
  function paperReceipt(doc,received=time(doc.fields.received.timestampValue)){
    const f=doc.fields;
    const answers=Object.fromEntries(Object.entries(f.answers.mapValue.fields).map(([k,v])=>[k,v.stringValue]));
    return {version:Number(f.version.integerValue),submitted:time(Number(f.submitted.integerValue)),received,answers};
  }
  // A legacy receipt can confirm a version without a server timestamp.
  // Do not substitute the student's clock or a later document update time.
  function paperTime(field){
    const value=field?.timestampValue;
    if(typeof value!=='string'||!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,9})?Z$/.test(value)||
       !Number.isFinite(Date.parse(value)))return null;
    const iso=time(value);
    return iso.slice(0,19)===value.slice(0,19)?iso:null;
  }
  const imagePath=k=>paperPath+'/items/'+k;
  // PaperParts uses the original pixel coordinates for each answer area.
  const paperSizes={
    '9618_s24_13_q1':[1429,1756],'9618_w22_13_q9':[1325,984],
    '9618_w23_12_q3':[1325,1593],'9618_s25_12_q2':[1429,1738],
    '9618_s22_11_q1':[1325,1306],'9618_s23_12_q4':[1325,1320],
    '9618_s26_13_q6':[1429,3138],'9618_w25_11_q1':[1429,3494]
  };
  const webpPrefix='data:image/webp;base64,';
  function losslessImage(url,limit=400000){
    const invalid=()=>Error('Invalid lossless question image.');
    if(typeof url!=='string'||url.length>limit||!url.startsWith(webpPrefix))throw invalid();
    const encoded=url.slice(webpPrefix.length);let binary;try{binary=atob(encoded);}catch{throw invalid();}
    // One VP8L chunk only. No animation, profile, metadata or trailing data.
    if(binary.length<26||btoa(binary)!==encoded||binary.slice(0,4)!=='RIFF'||
      binary.slice(8,16)!=='WEBPVP8L'||binary.charCodeAt(20)!==47)throw invalid();
    const bytes=new Uint8Array(binary.length);
    for(let i=0;i<bytes.length;i++)bytes[i]=binary.charCodeAt(i);
    const view=new DataView(bytes.buffer),size=view.getUint32(16,true),bits=view.getUint32(21,true);
    const width=1+(bits&16383),height=1+((bits>>>14)&16383);
    if(view.getUint32(4,true)!==bytes.length-8||size<6||size+20+size%2!==bytes.length||
      (size%2&&bytes[bytes.length-1]!==0)||(bits>>>29)!==0||
      width>12000||height>12000||width*height>16000000)throw invalid();
    return {width,height,blob:new Blob([bytes],{type:'image/webp'})};
  }
  // The bank is separate from the public drills and from assignment
  // submissions. Only the small catalogue's lock flags live in this view.
  function pastPapers(){
    const a=classMember(),root='/paperBanks/9618-v1';
    const invalid=()=>Error('Invalid past paper data.');
    const validId=id=>typeof id==='string'&&/^9618_[sw][0-9]{2}_[1-4][1-3]_q[1-9][0-9]?$/.test(id);
    const text=s=>typeof s==='string'&&s.trim().length>0&&!/[\x00-\x1f\x7f-\x9f]/.test(s);
    const fields=(obj,keys)=>obj&&typeof obj==='object'&&!Array.isArray(obj)&&
      Object.keys(obj).length===keys.length&&keys.every(k=>Object.hasOwn(obj,k));
    const lockedIds=new Set(paperIds);
    let catalogue=null;
    function live(){
      if(account!==a)throw Error('Signed out');
    }
    function check(id,solution=false){
      live();
      if(!validId(id)||catalogue&&!catalogue.has(id))throw invalid();
      if(solution&&a.role==='student'&&lockedIds.has(id))
        throw Error('See your returned homework for this marking scheme.');
    }
    async function read(path,question=false){
      live();
      const doc=await classRequest(a,path,'GET'),f=doc.fields;
      if(doc.name!==documents+path||!fields(f,question?['data','locked']:['data'])||
        !fields(f.data,['stringValue'])||question&&(!fields(f.locked,['booleanValue'])||
          typeof f.locked.booleanValue!=='boolean'))throw invalid();
      const raw=f.data.stringValue;
      if(typeof raw!=='string'||raw.length>950000||new TextEncoder().encode(raw).length>950000)throw invalid();
      try{return {data:JSON.parse(raw),locked:f.locked?.booleanValue};}
      catch{throw invalid();}
    }
    async function list(){
      const {data}=await read(root);
      if(!Array.isArray(data)||data.length!==970)throw invalid();
      const next=new Set();
      for(const row of data){
        if(!fields(row,['id','marks','topic','chapters','tags','locked'])||
          !validId(row.id)||next.has(row.id)||!Number.isInteger(row.marks)||row.marks<1||row.marks>100||
          !text(row.topic)||!Array.isArray(row.chapters)||!row.chapters.length||
          !row.chapters.every(n=>Number.isInteger(n)&&n>=1&&n<=20)||
          !Array.isArray(row.tags)||!row.tags.every(text)||typeof row.locked!=='boolean')throw invalid();
        next.add(row.id);
      }
      live();catalogue=next;
      for(const row of data){
        if(row.locked)lockedIds.add(row.id);
        else row.locked=lockedIds.has(row.id);
      }
      return data;
    }
    function pages(images){
      if(!Array.isArray(images)||!images.length)throw invalid();
      for(const url of images)losslessImage(url,760000);
      return images;
    }
    async function question(id){
      check(id);
      const {data,locked}=await read(root+'/questions/'+id,true);
      if(!fields(data,['images','files'])||!Array.isArray(data.files)||data.files.length>7)throw invalid();
      const seen=new Set();
      for(const file of data.files){
        if(!fields(file,['name','base64'])||typeof file.name!=='string'||file.name.length>80||
          !/^[A-Za-z0-9_ -]+\.txt$/i.test(file.name)||seen.has(file.name.toLowerCase())||
          typeof file.base64!=='string'||file.base64.length>12000||!/^[A-Za-z0-9+/]*={0,2}$/.test(file.base64)||file.base64.length%4!==0||btoa(atob(file.base64))!==file.base64)
          throw invalid();
        seen.add(file.name.toLowerCase());
      }
      pages(data.images);
      live();
      if(locked)lockedIds.add(id);
      return data;
    }
    // Load the question-only layer separately. A missing layer or an older
    // client must never prevent a student from opening or answering a paper.
    async function textLayer(id){
      check(id);
      const path=root+'/textLayers/'+id;
      const doc=await classRequest(a,path,'GET');
      live();
      const raw=doc?.fields?.textLayer?.stringValue;
      if(doc?.name!==documents+path||!fields(doc.fields,['textLayer'])||
         typeof raw!=='string'||raw.length>950000)throw invalid();
      const layers=JSON.parse(raw);
      if(!Array.isArray(layers)||!layers.length||layers.length>32)throw invalid();
      for(const p of layers){
        if(!fields(p,['w','h','words'])||![p.w,p.h].every(n=>Number.isInteger(n)&&n>0&&n<=12000)||
           p.w*p.h>16000000||!Array.isArray(p.words)||!p.words.length||p.words.length>12000)throw invalid();
        for(const word of p.words){
          if(!Array.isArray(word)||word.length!==5)throw invalid();
          const [l,t,r,b,s]=word;
          if(![l,t,r,b].every(Number.isInteger)||l<0||l>=r||r>p.w||t<0||t>=b||b>p.h||
             !text(s)||s.length>512)throw invalid();
        }
      }
      return layers;
    }
    async function attempt(id){
      check(id,true);
      if(a.role!=='student')throw Error('Use a student account.');
      const path=root+'/attempts/'+a.uid+'/questions/'+id;
      const write={update:{name:documents+path,fields:{}},currentDocument:{exists:false},updateTransforms:transform};
      try{
        const result=await classRequest(a,':commit','POST',{writes:[write]});
        if(!result.writeResults?.[0]?.updateTime)throw Error('Missing practice receipt.');
      }catch(error){
        // Already attempted on another device, or the acknowledgement was
        // lost. Verify the exact receipt online without changing its time.
        live();
        const doc=await classRequest(a,path,'GET');
        if(doc.name!==documents+path||!fields(doc.fields,['received'])||!paperTime(doc.fields.received))throw error;
      }
      live();
    }
    async function scheme(id){
      check(id,true);
      async function chunk(index,count){
        const {data}=await read(root+'/schemes/'+id+'/chunks/'+index);
        if(!fields(data,['images','index','count'])||data.index!==index||!Number.isInteger(data.count)||
          data.count<1||data.count>12||count!==undefined&&data.count!==count)throw invalid();
        pages(data.images);
        return data;
      }
      const first=await chunk(1);
      const rest=await Promise.all(Array.from({length:first.count-1},(_,i)=>chunk(i+2,first.count)));
      live();
      return {images:[...first.images,...rest.flatMap(c=>c.images)]};
    }
    const marking=/*SCHOOL_MARKING*/null;
    const ai=a.role==='student'&&marking?marking({a,token,check,live}):{};
    const workspace=paperWorkspace(a,id=>catalogue?.has(id)&&!lockedIds.has(id));
    return Object.freeze({list,question,textLayer,attempt,scheme,workspace,
      reserved:id=>a.role==='student'&&lockedIds.has(id),...ai});
  }
  async function compactImage(k,encoded){
    if(typeof encoded!=='string')return null;
    const url=webpPrefix+encoded;
    try{
      const {width,height,blob}=losslessImage(url),[w,h]=paperSizes[k];
      if(width!==w||height!==h)return null;
      const bitmap=await createImageBitmap(blob);
      try{return bitmap.width===w&&bitmap.height===h?url:null;}
      finally{bitmap.close();}
    }catch{return null;}
  }
  function checkPaperItem(k,fields){
    if(fields?.id?.stringValue!==k||Number(fields?.marks?.integerValue)!==paperMaxima[k])
      throw Error('Paper order has changed.');
  }
  async function paperBatch(a,paths,field){
    const names=new Set(paths.map(path=>documents+path));
    const fieldPaths=['format','title','ids','id','marks'];
    if(field)fieldPaths.push(field);
    const rows=await classRequest(a,':batchGet','POST',{documents:[...names],mask:{fieldPaths}});
    // Firestore can return these in any order. A missing, duplicated or
    // unrecognised row must never be filled from a previously opened pack.
    const found=new Map();
    if(!Array.isArray(rows))throw Error('Incomplete question set.');
    for(const row of rows){
      const doc=row?.found;
      if(!doc||!names.delete(doc.name)||!Number.isFinite(Date.parse(doc.updateTime)))
        throw Error('Incomplete question set.');
      const path=doc.name.slice(documents.length);
      if(path!==paperPath)checkPaperItem(id(doc),doc.fields);
      found.set(path,doc);
    }
    if(names.size)throw Error('Incomplete question set.');
    return found;
  }
  async function fetchQuestions(a,cache){
    const paths=[paperPath,...paperIds.map(imagePath)];
    const field=typeof createImageBitmap==='function'?'webp':'images';
    const images=new Map();
    let docs;
    try{
      // Always re-authorise all nine documents online. On a repeat open
      // only transfer the small fields and compare exact server versions.
      docs=await paperBatch(a,paths,cache.images?null:field);
      if(cache.images){
        const changed=paths.slice(1).filter(path=>cache.images.get(path)?.stamp!==docs.get(path).updateTime);
        if(changed.length){
          const updated=await paperBatch(a,changed,field);
          for(const [path,doc] of updated)docs.set(path,doc);
        }
      }
      if(field==='webp'){
        const missing=[];
        // Decode one scan at a time so a phone never holds eight full
        // bitmaps. A missing or unusable alternative needs only its own PNG.
        for(const k of paperIds){
          if(account!==a)throw Error('Signed out');
          const path=imagePath(k),doc=docs.get(path);
          if(cache.images?.get(path)?.stamp===doc.updateTime)continue;
          const image=await compactImage(k,doc.fields?.webp?.bytesValue);
          if(image)images.set(path,{stamp:doc.updateTime,image});
          else missing.push(path);
        }
        if(missing.length){
          const originals=await paperBatch(a,missing,'images');
          for(const [path,doc] of originals){
            if(docs.get(path).updateTime!==doc.updateTime)throw Error('The paper changed. Reopen it.');
            docs.set(path,doc);
          }
        }
      }
    }catch(error){
      if(![400,403,404,405,413,415,501].includes(error.status)||account!==a)throw error;
      // The batch can exceed a rules access-call limit. Fall back to
      // authorised individual reads only, first verifying the manifest.
      paperImages.delete(a);
      images.clear();
      const get=async path=>{
        const mask=path===paperPath?'':'?mask.fieldPaths=id&mask.fieldPaths=marks&mask.fieldPaths=images';
        const doc=await classRequest(a,path+mask,'GET');
        if(doc.name!==documents+path)throw Error('Unexpected paper reference.');
        if(path!==paperPath)checkPaperItem(id(doc),doc.fields);
        return [path,doc];
      };
      docs=new Map([await get(paperPath),...await Promise.all(paths.slice(1).map(get))]);
      cache.images=null;
    }
    const meta=docs.get(paperPath).fields;
    const ids=meta.ids.arrayValue.values.map(x=>x.stringValue);
    if(meta.format.stringValue!=='cs-paper-pack-v1'||ids.length!==paperIds.length||
       new Set(ids).size!==paperIds.length||ids.some(k=>!paperIds.includes(k)))
      throw Error('Unexpected paper reference.');
    const items=ids.map(k=>{
      const path=imagePath(k),{fields:f,updateTime:stamp}=docs.get(path);
      const prior=images.get(path)||cache.images?.get(path);
      if(prior&&prior.stamp===stamp)images.set(path,prior);
      else{
        const values=f.images?.arrayValue?.values,image=values?.length===1&&values[0].stringValue;
        if(typeof image!=='string'||!image.startsWith('data:image/png;base64,iVBORw0KGgo')||image.length>400000)
          throw Error('Invalid question image.');
        images.set(path,{stamp,image});
      }
      return {id:k,marks:paperMaxima[k],images:[images.get(path).image]};
    });
    if(account!==a)throw Error('Signed out');
    cache.images=images;
    return {format:meta.format.stringValue,title:meta.title.stringValue,items};
  }
  async function questions(a){
    const cache=paperImages.get(a)||{};
    paperImages.set(a,cache);
    try{return await fetchQuestions(a,cache);}
    catch(error){paperImages.delete(a);throw error;}
  }
  function schemeImage(url){
    const prefix='data:image/png;base64,',invalid=()=>Error('Invalid solution image.');
    if(typeof url!=='string'||url.length>800000)throw invalid();
    if(url.startsWith(webpPrefix)){losslessImage(url,800000);return true;}
    if(!url.startsWith(prefix+'iVBORw0KGgo'))throw invalid();
    const data=url.slice(prefix.length);let raw;try{raw=atob(data);}catch{throw invalid();}
    const uint=pos=>((raw.charCodeAt(pos)*256+raw.charCodeAt(pos+1))*256+
      raw.charCodeAt(pos+2))*256+raw.charCodeAt(pos+3);
    const w=uint(16),h=uint(20);
    if(raw.length<57||btoa(raw)!==data||uint(8)!==13||raw.slice(12,16)!=='IHDR'||
      !w||!h||w>12000||h>12000||w*h>16000000)throw invalid();
    let pixels=0;
    for(let pos=33;pos+12<=raw.length;){
      const length=uint(pos),chunk=raw.slice(pos+4,pos+8);
      pos+=length+12;
      if(chunk==='IDAT')pixels+=length;
      else if(chunk==='IEND'&&length===0&&pixels&&pos===raw.length)return true;
      else if(!['PLTE','tRNS','pHYs','sRGB','cHRM','gAMA'].includes(chunk)||pixels)throw invalid();
    }
    throw invalid();
  }
  // Always re-authorise the exact item online. A teacher's working copy
  // and a grade from another submission are never an unlock signal.
  async function paperScheme(questionId,version){
    const a=classMember(),invalid=()=>Error('Invalid marking scheme.');
    if((a.role==='student'&&a.course!=='g11')||!paperIds.includes(questionId)||
      (typeof version!=='string'&&!Number.isInteger(version))||!/^([1-9]|10)$/.test(version))throw invalid();
    const path=paperPath+'/schemes/'+version+'/items/'+questionId;
    const doc=await classRequest(a,path,'GET'),f=doc.fields;
    const raw=f?.parts?.stringValue,list=f?.images?.arrayValue;
    if(doc.name!==documents+path||f?.id?.stringValue!==questionId||Object.keys(f).length!==3||
      typeof raw!=='string'||raw.length>350000||!list||typeof list!=='object'||Array.isArray(list))throw invalid();
    let parts;
    try{parts=JSON.parse(raw);}catch{throw invalid();}
    const max=paperMaxima[questionId];
    const text=(v,n)=>typeof v==='string'&&v.length<=n&&!/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f-\x9f]/.test(v);
    if(!Array.isArray(parts)||!parts.length||parts.length>max||parts.some(p=>!p||Object.keys(p).length!==4||
      !text(p.part,64)||!p.part.trim()||!Number.isInteger(p.max)||p.max<1||
      !text(p.answer,16000)||!text(p.criteria,16000)||!(p.answer.trim()||p.criteria.trim()))||
      parts.reduce((sum,p)=>sum+p.max,0)!==max)throw invalid();
    const values=list.values===undefined?[]:list.values;
    if(!Array.isArray(values)||values.length>6)throw invalid();
    let total=0;
    const images=values.map(v=>{
      const url=v?.stringValue;
      if(typeof url!=='string'||url.length>800000||(total+=url.length)>940000)throw invalid();
      schemeImage(url);
      return url;
    });
    return {parts,images};
  }
  const paperCount=new WeakMap();
  const receiptFields=['uid','version','received'];
  // Only the signed-in student's exact paths are allowed. Firestore can
  // return found and missing entries in any order, including absent marks.
  async function paperVersions(a,collection,start,count,fields){
    const paths=Array.from({length:count},(_,i)=>paperPath+'/'+collection+'/'+a.uid+'_'+(start+i));
    const direct=async path=>{
      const mask=fields?'?'+fields.map(k=>'mask.fieldPaths='+k).join('&'):'';
      try{
        const doc=await classRequest(a,path+mask,'GET');
        if(doc.name!==documents+path)throw Error('Unexpected receipt reference.');
        return doc;
      }catch(error){if(error.status===404&&account===a)return null;throw error;}
    };
    if(count===1)return [await direct(paths[0])];
    const names=paths.map(path=>documents+path);
    const body={documents:names};
    if(fields)body.mask={fieldPaths:fields};
    let rows;
    try{rows=await classRequest(a,':batchGet','POST',body);}
    catch(error){
      if(![400,403,404,405,413,415,501].includes(error.status)||account!==a)throw error;
      // A denied batch can also mean the student's access was revoked.
      // Check the first document before fanning out to the remaining ones.
      if(error.status===403)return [await direct(paths[0]),...await Promise.all(paths.slice(1).map(direct))];
      return Promise.all(paths.map(direct));
    }
    const waiting=new Set(names),found=new Map();
    if(!Array.isArray(rows))throw Error('Incomplete receipt history.');
    for(const row of rows){
      const name=row?.found?.name??row?.missing;
      if(!waiting.delete(name)||!!row.found===!!row.missing)throw Error('Unexpected receipt reference.');
      found.set(name,row.found||null);
    }
    if(waiting.size)throw Error('Incomplete receipt history.');
    return names.map(name=>found.get(name));
  }
  function studentReceipt(a,doc,version,header){
    if(doc.fields.uid.stringValue!==a.uid||Number(doc.fields.version.integerValue)!==version)
      throw Error('Unable to verify receipt.');
    const received=paperTime(doc.fields.received);
    return header?{version,received}:paperReceipt(doc,received);
  }
  async function receipts(a,header=false){
    const rows=[],known=paperCount.get(a);
    // Receipts are immutable. Probe at most one extra slot past the first
    // gap. A known length sizes the next fresh read, never supplies a row.
    while(rows.length<10){
      const start=rows.length+1,count=Math.min(11-start,start===1?(known??1)+1:2);
      const batch=await paperVersions(a,'handins',start,count,header?receiptFields:null);
      for(let i=0;i<batch.length;i++){
        const doc=batch[i],version=start+i;
        if(!doc)continue;
        if(version!==rows.length+1)throw Error('Unable to verify receipt.');
        rows.push(studentReceipt(a,doc,version,header));
      }
      if(batch.includes(null))break;
    }
    if(rows.length<(known??0))throw Error('Incomplete receipt history.');
    paperCount.set(a,Math.max(rows.length,paperCount.get(a)||0));
    return rows;
  }
  const scoreMask='?'+['uid','version',...paperIds.flatMap(k=>['mark','skill'].map(f=>'items.`'+k+'`.'+f))]
    .map(field=>'mask.fieldPaths='+encodeURIComponent(field)).join('&');
  async function returnedMarks(a,version,summary=false){
    try{
      const doc=await classRequest(a,paperPath+'/feedback/'+a.uid+'_'+version+(summary?scoreMask:''),'GET');
      return paperMarks(doc,a.uid,version,false,summary);
    }catch(e){if(e.status===404&&a===account)return null;throw e;}
  }
  function overview(version,feedback,received){
    const receipt=received?{version,received}:{version};
    if(!feedback)return receipt;
    const gaps=paperIds.filter(k=>feedback.items[k].mark<paperMaxima[k])
      .map(id=>({id,mark:feedback.items[id].mark,max:paperMaxima[id],
        ...(feedback.items[id].skill!=null?{skill:feedback.items[id].skill}:{})}));
    const returnedDay=Math.floor((Date.parse(feedback.stamp)+8*3600000)/86400000);
    return {...receipt,gaps,returnedDay,total:paperIds.reduce((sum,k)=>sum+feedback.items[k].mark,0)};
  }
  const studentDraftPath=a=>paperPath+'/studentDrafts/'+a.uid;
  const draftChanged=()=>Object.assign(Error('Reopen homework to compare the latest drafts.'),{code:'conflict'});
  function checkPaperAnswers(answers){
    if(!answers||Object.keys(answers).length!==paperIds.length||!paperIds.every(k=>
      Object.hasOwn(answers,k)&&typeof answers[k]==='string'&&answers[k].length<=4000&&
      !/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(answers[k]))||!paperIds.some(k=>answers[k].trim()))
      throw Error('Check your answers and try again.');
  }
  const paperFields=answers=>({mapValue:{fields:Object.fromEntries(paperIds.map(k=>[k,str(answers[k])]))}});
  async function draftDocument(a,header){
    const path=studentDraftPath(a);
    try{return await classRequest(a,path+(header?'?mask.fieldPaths=version':''),'GET');}
    catch(e){if(e.status===404&&a===account)return null;throw e;}
  }
  function parseDraft(a,doc,base,header){
    if(!doc)return null;
    const path=studentDraftPath(a);
    const f=doc.fields,version=Number(f.version.integerValue);
    if(doc.name!==documents+path||version!==base+1||version>10)throw draftChanged();
    if(header)return version;
    const current=f.current.stringValue;
    if(Object.keys(f).length!==4||!paperIds.includes(current)||!paperTime(f.updated)||
       !paperTime({timestampValue:doc.updateTime}))throw draftChanged();
    const answers=Object.fromEntries(Object.entries(f.answers.mapValue.fields).map(([k,v])=>[k,v.stringValue]));
    checkPaperAnswers(answers);
    // Preserve Firestore's microseconds for the next compare-and-set.
    return {base,current,answers,stamp:doc.updateTime};
  }
  async function studentDraft(a,base){
    return parseDraft(a,await draftDocument(a,false),base,false);
  }
  async function paperHistory(a,header){
    const history=receipts(a,header);
    const draft=header&&paperCount.get(a)===10?null:Promise.all([history,draftDocument(a,header)]).then(([rows,doc])=>
      parseDraft(a,doc,rows.length,header));
    const feedback=history.then(async rows=>{
      if(header)return rows.length?returnedMarks(a,rows.length,true):null;
      if(!rows.length)return [];
      const docs=await paperVersions(a,'feedback',1,rows.length);
      return docs.map((doc,i)=>paperMarks(doc,a.uid,i+1));
    });
    const [rows,details]=await Promise.all([history,Promise.allSettled([feedback,draft])]);
    return {rows,details};
  }
  // Today and Mistakes need only the latest receipt, draft number and score summary.
  // Never fetch paper images, comments or the student's answers here.
  async function paperStatus(fresh=false){
    const a=classMember('student');
    if(a.course==='g12')throw Error('Use your G11 account.');
    let cached=paperOverview.get(a);
    if(fresh===true||!cached||Date.now()>=cached.until){
      const value=paperHistory(a,true).then(({rows,details:[marks,copy]})=>{
        const v=rows.length;
        if(marks.status==='rejected')throw marks.reason;
        const summary=overview(v,marks.value,rows.at(-1)?.received);
        if(copy.value)summary.draftVersion=copy.value;
        return summary;
      });
      cached={value,until:Date.now()+60000};
      paperOverview.set(a,cached);
    }
    let status;
    try{status=await cached.value;}
    catch(error){
      if(paperOverview.get(a)===cached)paperOverview.delete(a);
      throw error;
    }
    if(account!==a)throw Error('Signed out');
    return status;
  }
  function paperWork(){
    const a=classMember('student');
    if(a.course==='g12')throw Error('Use your G11 account.');
    const draftName=documents+studentDraftPath(a);
    // undefined means no verified read. Only a confirmed missing document
    // sets the stamp to null and permits creation.
    let stamp,latest=0;
    const load=async()=>{
      stamp=undefined;
      const [pack,{rows,details:[marks,copy]}]=await Promise.all([questions(a),paperHistory(a,false)]);
      // Preserve the strict version schema used by the local archive and exports.
      const received={};
      const versions=rows.map(({version,submitted,answers,received:stamp})=>{
        if(stamp)received[version]=stamp;
        return {version,submitted,answers};
      });
      const n=versions.length;
      if(account!==a)throw Error('Signed out');
      const feedbackUnavailable=marks.status==='rejected',draftUnavailable=copy.status==='rejected';
      const feedback=feedbackUnavailable?[]:marks.value.filter(Boolean);
      const accountDraft=draftUnavailable?null:copy.value;
      latest=n;
      stamp=draftUnavailable?undefined:accountDraft?.stamp??null;
      if(!feedbackUnavailable&&!draftUnavailable){
        const summary=overview(n,feedback.find(f=>f.version===n),received[n]);
        if(accountDraft)summary.draftVersion=n+1;
        paperOverview.set(a,{value:Promise.resolve(summary),until:Date.now()+60000});
      }else paperOverview.delete(a);
      return {pack,versions,feedback,feedbackUnavailable,received,accountDraft,draftUnavailable};
    };
    // Never forward server text, request URLs or account IDs to the UI.
    function paperFailure(error,stage){
      const status=error?.status;
      const code=account!==a||error?.expired||status===401?'session':
        status===403?'permission':status===429?'quota':
        status===400||status===413?'invalid':
        error?.name==='AbortError'||error?.name==='TimeoutError'?'timeout':
        error?.name==='TypeError'?'network':'unavailable';
      const failure=Object.assign(Error(code==='session'?'Please sign in again.':'Could not verify the submission.'),{code,stage});
      if(Number.isInteger(status)&&status>=400&&status<600)failure.status=status;
      if(stage==='submit'||stage==='receipt')
        failure[stage==='submit'?'sendCode':'receiptCode']=failure.status?String(failure.status):code;
      return failure;
    }
    function requireStamp(expected){
      if(account!==a)throw Error('Signed out');
      if(stamp===undefined||stamp!==expected||latest>=10)throw draftChanged();
    }
    const discard=expected=>({delete:draftName,currentDocument:{updateTime:expected}});
    async function saveDraft({base,current,answers},expectedStamp){
      requireStamp(expectedStamp);
      if(base!==latest||!paperIds.includes(current))throw draftChanged();
      checkPaperAnswers(answers);
      answers={...answers};
      const fields={version:num(base+1),current:str(current),answers:paperFields(answers)};
      const write={update:{name:draftName,fields},
        currentDocument:expectedStamp===null?{exists:false}:{updateTime:expectedStamp},
        updateTransforms:[{fieldPath:'updated',setToServerValue:'REQUEST_TIME'}]};
      try{
        const result=await classRequest(a,':commit','POST',{writes:[write]});
        const updated=result.writeResults?.[0]?.updateTime;
        if(!paperTime({timestampValue:updated}))throw Error('Missing save confirmation.');
        stamp=updated;
        return {base,current,answers,stamp};
      }catch(error){
        const actual=await studentDraft(a,base);
        if(actual?.current===current&&paperIds.every(k=>actual.answers[k]===answers[k])){
          stamp=actual.stamp;
          return actual;
        }
        if((actual?.stamp??null)!==expectedStamp)throw draftChanged();
        throw error;
      }finally{paperOverview.delete(a);}
    }
    async function removeDraft(expectedStamp){
      requireStamp(expectedStamp);
      if(!expectedStamp)throw draftChanged();
      try{
        const result=await classRequest(a,':commit','POST',{writes:[discard(expectedStamp)]});
        if(!result.writeResults?.length)throw Error('Missing removal confirmation.');
      }catch(error){
        const actual=await studentDraft(a,latest);
        if(actual&&actual.stamp!==expectedStamp)throw draftChanged();
        if(actual)throw error;
      }finally{paperOverview.delete(a);}
      stamp=null;
      return null;
    }
    function candidate(version,submitted,answers){
      if(!Number.isInteger(version)||version<1||version>10||typeof submitted!=='string'||
        !(Date.parse(submitted)>0&&Date.parse(submitted)<253402300800000)||time(submitted)!==submitted)
        throw paperFailure({status:400},'validation');
      const copy={...answers};
      try{checkPaperAnswers(copy);}catch{throw paperFailure({status:400},'validation');}
      return copy;
    }
    function confirmed(version,received){
      if(account!==a)throw paperFailure(null,'receipt');
      // Never rewind a later version or clear its separate draft. Checking
      // one receipt does not authorise edits without a verified initial load.
      if(stamp!==undefined&&version===latest+1){latest=version;stamp=null;}
      paperCount.set(a,Math.max(version,paperCount.get(a)||0));
      paperOverview.delete(a);
      return {received};
    }
    async function checkReceipt({version,submitted,answers}={}){
      if(account!==a)throw paperFailure(null,'receipt');
      answers=candidate(version,submitted,answers);
      const path=paperPath+'/handins/'+a.uid+'_'+version;
      let doc;
      try{doc=await classRequest(a,path,'GET');}
      catch(error){
        if(account===a&&error?.status===404)return null;
        throw paperFailure(error,'receipt');
      }
      if(account!==a)throw paperFailure(null,'receipt');
      const f=doc?.fields,stored=f?.answers?.mapValue?.fields;
      if(doc?.name!==documents+path||f?.uid?.stringValue!==a.uid||
          f?.version?.integerValue!==String(version)||f?.submitted?.integerValue!==String(Date.parse(submitted))||
          !stored||Object.keys(stored).length!==paperIds.length||
          !paperIds.every(k=>stored[k]?.stringValue===answers[k]))
        throw Object.assign(draftChanged(),{stage:'receipt',receiptCode:'conflict'});
      const received=paperTime(f.received);
      if(!received)throw paperFailure(null,'receipt');
      return confirmed(version,received);
    }
    async function submit({version,submitted,answers},expectedStamp=null){
      if(account!==a)throw paperFailure(null,'submit');
      requireStamp(expectedStamp);
      if(version!==latest+1)throw draftChanged();
      answers=candidate(version,submitted,answers);
      const fields={uid:str(a.uid),version:num(version),submitted:num(Date.parse(submitted)),answers:paperFields(answers)};
      const write={update:{name:documents+paperPath+'/handins/'+a.uid+'_'+version,fields},
        currentDocument:{exists:false},updateTransforms:transform};
      const writes=[write];
      if(expectedStamp)writes.push(discard(expectedStamp));
      try{
        const result=await classRequest(a,':commit','POST',{writes});
        const first=result?.writeResults?.[0],received=paperTime(first?.transformResults?.[0]);
        if(!received||!paperTime({timestampValue:first?.updateTime}))throw Error('Missing receipt.');
        return confirmed(version,received);
      }catch(error){
        // A connection can drop after commit. Accept only this exact receipt,
        // never overwrite or acknowledge a newer version from another tab.
        const problem=paperFailure(error,'submit');
        if(problem.code==='session')throw problem;
        let found;
        try{found=await checkReceipt({version,submitted,answers});}
        catch(check){
          const failure=check?.stage==='receipt'?check:paperFailure(check,'receipt');
          failure.sendCode=problem.sendCode;
          throw failure;
        }
        if(found)return found;
        if([409,412].includes(error?.status)||error?.reason==='FAILED_PRECONDITION'||
            error?.status===403&&expectedStamp)
          throw Object.assign(draftChanged(),{sendCode:problem.sendCode,receiptCode:'404'});
        problem.receiptCode='404';
        throw problem;
      }finally{paperOverview.delete(a);}
    }
    async function checkReturn(version){
      if(!version||version!==latest)return null;
      const result=await returnedMarks(a,version);
      if(result)paperOverview.delete(a);
      return result;
    }
    return {load,submit,checkReceipt,checkReturn,saveDraft,removeDraft};
  }
  async function readPapers(){
    const a=classMember('teacher');
    const path=paperPath.slice(1);
    const [members,docs,privateRows,returned]=await Promise.all([list(a,'members',['role','code','course']),
      list(a,path+'/handins'),list(a,path+'/markDrafts'),list(a,path+'/feedback')]);
    if(account!==a)throw Error('Signed out');
    const roster=new Map(members.filter(m=>m.fields.role.stringValue==='student'&&m.fields.course?.stringValue!=='g12').map(m=>[id(m),m.fields.code.stringValue]));
    if(new Set(roster.values()).size!==roster.size)throw Error('Duplicate student code.');
    const drafts=new Map(privateRows.map(d=>[id(d),d])),published=new Map(returned.map(d=>[id(d),d]));
    const byProfile=new Map();
    for(const doc of docs){
      const profile=roster.get(doc.fields.uid.stringValue);
      if(!profile)continue;
      if(!byProfile.has(profile))byProfile.set(profile,{profile,versions:[]});
      const row=paperReceipt(doc),uid=doc.fields.uid.stringValue;
      if(id(doc)!==uid+'_'+row.version)throw Error('Invalid submission reference.');
      if(drafts.has(id(doc)))row.draft=paperMarks(drafts.get(id(doc)),uid,row.version,true);
      if(published.has(id(doc)))row.feedback=paperMarks(published.get(id(doc)),uid,row.version);
      byProfile.get(profile).versions.push(row);
    }
    const homework=[...byProfile.values()];
    for(const row of homework)row.versions.sort((x,y)=>x.version-y.version);
    paperRoster.set(a,new Map([...roster].map(([uid,profile])=>[profile,uid])));
    return {roster:[...roster.values()].sort(),homework};
  }
  async function savePaperMarks(profile,version,items,{publish,draftStamp,feedbackStamp,previous=null}){
    const a=classMember('teacher'),uid=paperRoster.get(a)?.get(profile);
    if(!uid||!Number.isInteger(version)||version<1||version>10||typeof publish!=='boolean')
      throw Error('Select a submitted version.');
    if(previous!==null&&(!Number.isInteger(previous?.version)||previous.version<1||previous.version>=version||
       typeof previous.stamp!=='string'||!Number.isFinite(Date.parse(previous.stamp))))
      throw Error('Select an earlier marked version.');
    checkMarkItems(items,!publish);
    const fields={uid:str(uid),version:num(version),items:{mapValue:{fields:Object.fromEntries(paperIds.map(k=>{
      const {mark,comment,skill}=items[k];
      return [k,{mapValue:{fields:{mark:mark===null?{nullValue:null}:num(mark),comment:str(comment),
        ...(skill!=null?{skill:num(skill)}:{})}}}];
    }))}}};
    const name=(kind,v=version)=>documents+paperPath+'/'+kind+'/'+uid+'_'+v;
    const draft=name('markDrafts'),feedback=name('feedback');
    const source=previous&&name('feedback',previous.version);
    // Use the Web SDK's optimistic pattern. A teacher ID token can read
    // snapshots and commit preconditions, but cannot begin a server lock.
    const conflict=()=>Object.assign(Error('The marking has changed. Reload to compare.'),{code:'conflict'});
    try{
      const rows=await classRequest(a,':batchGet','POST',{
        documents:source?[draft,feedback,source]:[draft,feedback]
      });
      const records=new Map(rows.map(row=>[row.found?.name||row.missing,row.found]));
      if(!records.has(draft)||!records.has(feedback))throw Error('Cannot verify marks.');
      // Carrying a mark is a teacher choice. Check the version it came
      // from in the same transaction so a correction cannot race this save.
      if(source&&records.get(source)?.updateTime!==previous.stamp)throw conflict();
      const current=paperMarks(records.get(feedback),uid,version);
      if((records.get(draft)?.updateTime??null)!==draftStamp||(current?.stamp??null)!==feedbackStamp)
        throw conflict();
      const stamp=publish?feedbackStamp:draftStamp;
      const target=publish?feedback:draft;
      const writes=[{update:{name:target,fields},currentDocument:stamp?{updateTime:stamp}:{exists:false},
        updateTransforms:transform}];
      if(publish&&draftStamp)writes.push({delete:draft,currentDocument:{updateTime:draftStamp}});
      // Bind every read, including absence, to this single atomic commit.
      // The update and optional delete already guard their own documents.
      else if(publish)writes.push({verify:draft,currentDocument:{exists:false}});
      else writes.push({verify:feedback,currentDocument:feedbackStamp?{updateTime:feedbackStamp}:{exists:false}});
      if(source)writes.push({verify:source,currentDocument:{updateTime:previous.stamp}});
      const result=await classRequest(a,':commit','POST',{writes});
      const saved=paperMarks({name:target,fields,updateTime:result.writeResults[0].updateTime},uid,version,!publish);
      return publish?{draft:null,feedback:saved}:{draft:saved,feedback:current};
    }catch(e){
      if(e.status===409||['ABORTED','FAILED_PRECONDITION','ALREADY_EXISTS'].includes(e.reason))throw conflict();
      throw e;
    }
  }
  const library='g12Weeks/library/',gradeRoster=new WeakMap();
  const libraryOverview=new WeakMap(),receiptHint=new WeakMap();
  // Only new paired checks enter this queue. Never infer a report from
  // private review history, profile imports, paper drafts or submissions.
  function startRoundReports(uid){
    const key=tab+':p3:'+uid,pending=new Map(),delays=[3000,15000,60000];
    let stopped=false;
    const active=()=>!stopped&&account?.uid===uid&&account.role==='student'&&
      account.course==='g12'&&account.until>Date.now();
    function persistQueue(){
      try{
        if(pending.size)sessionStorage.setItem(key,JSON.stringify([...pending.values()].map(x=>x.row)));
        else sessionStorage.removeItem(key);
      }catch{} // Storage pressure must not block practice or the normal progress queue.
    }
    function add(row,notify){
      if(!active()||!window.P3Pairs.valid(row)||pending.has(row.task))return;
      const {task,rating,outcome}=row;
      const entry={row:{task,rating,outcome},notify,busy:false,retries:0};
      pending.set(task,entry);
      return entry;
    }
    async function send(entry){
      if(!active()||entry.busy||pending.get(entry.row.task)!==entry)return;
      clearTimeout(entry.timer);entry.busy=true;
      let state;
      try{state=await sendP3Check(entry.row)?'recorded':'existing';}
      catch(e){state=[400,403,404].includes(e.status)?'failed':'pending';}
      entry.busy=false;
      if(!active())return;
      if(state==='pending'){
        if(entry.retries<delays.length)entry.timer=setTimeout(()=>send(entry),delays[entry.retries++]);
      }else{
        pending.delete(entry.row.task);
        persistQueue();
      }
      entry.notify?.(state);
    }
    function flush(){
      if(!active())return;
      for(const entry of pending.values())send(entry);
    }
    function record(row,notify){
      const entry=add(row,notify);
      if(!entry)return false;
      persistQueue();send(entry);
      return true;
    }
    function stop(){
      stopped=true;
      window.removeEventListener?.('online',flush);
      for(const entry of pending.values())clearTimeout(entry.timer);
      pending.clear();persistQueue();
    }
    try{
      const raw=sessionStorage.getItem(key);
      if(raw){
        const rows=JSON.parse(raw);
        if(Array.isArray(rows))for(const row of rows)add(row);
        persistQueue();
      }
    }catch{}
    window.addEventListener?.('online',flush);
    flush();
    return {record,stop};
  }
  function recordP3Check(row,notify){
    return roundReports?.record(row,notify)??false;
  }
  // The immutable document ID makes a retry after a lost response safe.
  async function sendP3Check(row){
    const a=classMember('student'),pairs=window.P3Pairs;
    if(a.course!=='g12'||!pairs?.valid(row))throw Error('Unavailable class report.');
    const {task,rating,outcome}=row;
    const path='/p3RoundChecks/'+a.uid+'_'+task;
    const fields={task:str(task),rating:str(rating),outcome:str(outcome)};
    const write={update:{name:documents+path,fields},currentDocument:{exists:false},updateTransforms:transform};
    try{
      const res=await classRequest(a,':commit','POST',{writes:[write]},true);
      if(!res?.writeResults?.[0]?.updateTime)throw Error('Report not confirmed.');
      return true;
    }catch(e){
      if(e.reason==='ALREADY_EXISTS')return false;
      throw e;
    }
  }
  async function readP3Insights(){
    const a=classMember('teacher');
    // No private progress, authentication history, drafts, answers or names.
    const [members,papers,versions,checks]=await Promise.all([
      list(a,'members',['role','course'],true),list(a,paperPath.slice(1)+'/handins',['uid','version']),
      list(a,library+'versions',['uid','version']),list(a,'p3RoundChecks',['task','rating','outcome','received'])
    ]);
    if(account!==a)throw Error('Signed out');
    const groups={g11:new Set(),g12:new Set()};
    for(const doc of members){
      if(doc.fields?.role?.stringValue!=='student')continue;
      const key=doc.fields.course?.stringValue??'g11';
      if(key==='g11'||key==='g12')groups[key].add(id(doc));
    }
    const week=(group,docs)=>{
      const submitted=new Set();
      for(const doc of docs){
        const uid=doc.fields?.uid?.stringValue,n=doc.fields?.version?.integerValue;
        if(group.has(uid)&&/^[1-9][0-9]*$/.test(n)&&id(doc)===uid+'_'+n)submitted.add(uid);
      }
      return {size:group.size,submitted:submitted.size};
    };
    const participants=new Map(),rows=[];
    for(const doc of checks){
      const f=doc.fields,task=f?.task?.stringValue;
      const row={task,rating:f?.rating?.stringValue,outcome:f?.outcome?.stringValue};
      const timestamp=Date.parse(f?.received?.timestampValue);
      if(!window.P3Pairs.valid(row)||!Number.isFinite(timestamp)||!id(doc).endsWith('_'+task))
        throw Error('Unexpected report format.');
      const uid=id(doc).slice(0,-task.length-1);
      if(!groups.g12.has(uid))continue;
      if(!participants.has(uid))participants.set(uid,participants.size);
      rows.push({...row,person:participants.get(uid),day:Math.floor((timestamp+28800000)/86400000)});
    }
    return {week:[week(groups.g11,papers),week(groups.g12,versions)],rows,today:shanghaiDay()};
  }
  // A single immutable source revision and one atomically replaced selection.
  // Review notes, private drafts, and membership identifiers never go here.
  const cardPath='/'+library+'collections/pr1';
  const roundPath='/'+library+'collections/round1';
  async function paperRound(){
    const a=classMember();
    if(a.role!=='teacher'&&a.course!=='g12')throw Error('Use your G12 account.');
    let doc;
    try{doc=await classRequest(a,roundPath,'GET');}
    catch(e){
      if(account!==a)throw Error('Signed out');
      if(e.status===404)return {items:[],stamp:null};
      throw e;
    }
    const f=doc?.fields,json=f?.items?.stringValue;
    if(f?.revision?.stringValue!==window.P3Pack.revision||Object.keys(f).length!==3||
       !cardStamp(doc.updateTime)||!cardStamp(f.published?.timestampValue)||
       typeof json!=='string'||json.length>180000)throw invalidCards();
    const items=await window.P3Pack.verify(JSON.parse(json));
    if(account!==a)throw Error('Signed out');
    if(JSON.stringify(items)!==json)throw invalidCards();
    return {items,stamp:doc.updateTime};
  }
  async function publishRound(selection,stamp){
    const a=classMember('teacher');
    if(stamp!==null&&!cardStamp(stamp))throw invalidCards();
    const items=await window.P3Pack.verify(selection);
    if(account!==a)throw Error('Signed out');
    const fields={revision:str(window.P3Pack.revision),items:str(JSON.stringify(items))};
    const write={update:{name:documents+roundPath,fields},
      currentDocument:stamp===null?{exists:false}:{updateTime:stamp},
      updateTransforms:[{fieldPath:'published',setToServerValue:'REQUEST_TIME'}]};
    try{
      const result=await classRequest(a,':commit','POST',{writes:[write]});
      const updated=result?.writeResults?.[0]?.updateTime;
      if(account!==a||!cardStamp(updated))throw Error('Reload to check publication.');
      return {items,stamp:updated};
    }catch(e){
      if([404,409,412].includes(e.status)||['ABORTED','ALREADY_EXISTS','FAILED_PRECONDITION'].includes(e.reason))
        throw Error('Selection changed. Reload before publishing again.');
      throw e;
    }
  }
  const cardRevision='abf8e9ca58bef80c00f84fd4df0fce710627b566';
  const cardStamp=t=>typeof t==='string'&&/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,9})?Z$/.test(t)&&Number.isFinite(Date.parse(t));
  const invalidCards=()=>Object.assign(Error('Could not verify this flashcard selection.'),{code:'invalid'});
  async function verifiedCards(a,cards){
    if(!Array.isArray(cards)||cards.length>380)throw invalidCards();
    const seen=new Set();
    // Copy the four plain fields before awaiting the integrity check. A
    // selection changed in the editor during verification cannot leak in.
    const copy=Array.from(cards,item=>{
      const fields=['id','topic','front','back'];
      if(!item||Object.keys(item).length!==4||!fields.every(k=>Object.hasOwn(item,k)))throw invalidCards();
      const {id,topic,front,back}=item;
      if(![id,topic,front,back].every(v=>typeof v==='string'&&v.length<=3000&&v.trim())||
         !/^p3-1[3-7]-(0[1-9]|[1-9]\d)$/.test(id)||seen.has(id)||!topic.startsWith(id.slice(3,5)+'.'))throw invalidCards();
      seen.add(id);
      return {id,topic,front,back};
    });
    const json=JSON.stringify(copy);
    if(json.length>250000)throw invalidCards();
    try{
      const verified=await window.PaperCardPack.validate(copy);
      if(!Array.isArray(verified)||JSON.stringify(verified)!==json)throw invalidCards();
    }catch{throw invalidCards();}
    if(account!==a)throw Error('Signed out');
    return json;
  }
  async function paperCards(){
    const a=classMember();
    if(a.role!=='teacher'&&a.course!=='g12')throw Error('Use your G12 account.');
    let doc;
    try{doc=await classRequest(a,cardPath,'GET');}
    catch(e){
      if(account!==a)throw Error('Signed out');
      if(e.status===404)return {cards:[],stamp:null};
      throw e;
    }
    const f=doc?.fields,json=f?.cards?.stringValue;
    if(f?.revision?.stringValue!==cardRevision||Object.keys(f).length!==3||
       !cardStamp(doc.updateTime)||!cardStamp(f.published?.timestampValue)||
       typeof json!=='string'||json.length>250000)throw invalidCards();
    let cards;
    try{cards=JSON.parse(json);}catch{throw invalidCards();}
    if((await verifiedCards(a,cards))!==json)throw invalidCards();
    if(account!==a)throw Error('Signed out');
    return {cards,stamp:doc.updateTime};
  }
  async function publishPaperCards(cards,stamp){
    const a=classMember('teacher');
    if(stamp!==null&&!cardStamp(stamp))throw invalidCards();
    const json=await verifiedCards(a,cards);
    const fields={revision:str(cardRevision),cards:str(json)};
    const write={update:{name:documents+cardPath,fields},
      currentDocument:stamp===null?{exists:false}:{updateTime:stamp},
      updateTransforms:[{fieldPath:'published',setToServerValue:'REQUEST_TIME'}]};
    try{
      const result=await classRequest(a,':commit','POST',{writes:[write]});
      const updated=result?.writeResults?.[0]?.updateTime;
      if(!cardStamp(updated))throw Error('Reload the selection to confirm publication.');
      return {cards:JSON.parse(json),stamp:updated};
    }catch(e){
      if([404,409,412].includes(e.status)||['ABORTED','ALREADY_EXISTS','FAILED_PRECONDITION'].includes(e.reason)){
        throw Object.assign(Error('The published selection changed. Reload before publishing.'),{code:'conflict'});
      }
      throw e;
    }
  }
  const values=(row,mapper)=>Object.fromEntries(Object.entries(row).map(([k,v])=>[k,mapper(v)]));
  function readReturn(doc){
    if(!doc)return null;
    return {marks:values(doc.fields.marks.mapValue.fields||{},v=>Number(v.integerValue)),
      notes:values(doc.fields.notes?.mapValue?.fields||{},v=>v.stringValue),
      comment:doc.fields.comment.stringValue,stamp:doc.updateTime};
  }
  function readCopy(doc){
    if(!doc)return null;
    const f=doc.fields;
    return {version:Number(f.version.integerValue),answers:values(f.answers.mapValue.fields,v=>v.stringValue),
      stamp:doc.updateTime,received:time(f.received.timestampValue)};
  }
  function g12Work(){
    const a=classMember('student');
    if(a.course!=='g12')throw Error('Use your G12 account.');
    function send(...args){
      const active=classMember('student');
      if(active.uid!==a.uid||active.course!=='g12')throw Error('Signed out');
      return classRequest(active,...args);
    }
    const draft='drafts/'+a.uid,versionKey=n=>'versions/'+a.uid+'_'+n;
    const snapshot=async path=>{
      try{return await send('/'+library+path,'GET');}
      catch(e){if(e.status===404)return null;throw e;}
    };
    const past=async n=>readCopy(await snapshot(versionKey(n)));
    const current=async()=>readCopy(await snapshot(draft));
    // An explicit Paper 4 visit on another device needs only the two
    // matching answers from this learner. Never fetch feedback here.
    async function pythonDrafts(){
      const mask='?mask.fieldPaths=answers.book&mask.fieldPaths=answers.log';
      let doc=await snapshot(draft+mask);
      if(!doc){
        for(let n=receiptHint.get(a)||1;n<=10;n++){
          const next=await snapshot(versionKey(n)+mask);
          if(!next)break;
          doc=next;
        }
      }
      if(account!==a)throw Error('Signed out');
      const result={};
      for(const id of ['book','log']){
        const source=doc?.fields?.answers?.mapValue?.fields?.[id]?.stringValue;
        if(window.G12Week.safeDraft(id,source))result[id]=source;
      }
      return result;
    }
    const name=path=>documents+'/'+library+path;
    const same=(row,n,answers)=>row?.version===n&&window.G12Week.items.every(q=>answers[q.id]===row.answers[q.id]);
    const fields=(n,answers)=>({uid:str(a.uid),version:num(n),answers:{mapValue:{fields:values(answers,str)}}});
    // A signed-in dashboard needs scores, never a copy of code, comments or
    // private drafts. Previously seen receipt numbers are immutable.
    async function header(){
      const [copy,first]=await Promise.all([snapshot(draft+'?mask.fieldPaths=version'),
        snapshot(versionKey(receiptHint.get(a)||1)+'?mask.fieldPaths=version&mask.fieldPaths=received')]);
      let version=0,received;
      for(let row=first;row;){
        const n=Number(row.fields.version.integerValue);
        if(!Number.isInteger(n)||n<=version||n>10)throw Error('Invalid receipt');
        version=n;received=time(row.fields.received.timestampValue);
        if(n===10||Number(copy?.fields.version.integerValue)===n+1)break;
        row=await snapshot(versionKey(n+1)+'?mask.fieldPaths=version&mask.fieldPaths=received');
      }
      const editing=Number(copy?.fields.version.integerValue)===version+1;
      if(version)receiptHint.set(a,version);
      for(let n=version;n>0;n--){
        const doc=await snapshot('feedback/'+a.uid+'_'+n+'?mask.fieldPaths=version&mask.fieldPaths=marks');
        if(!doc)continue;
        if(Number(doc.fields.version.integerValue)!==n)throw Error('Invalid return');
        const returnedDay=Math.floor((Date.parse(doc.updateTime)+28800000)/86400000);
        return {version,received,editing,graded:n,returnedDay,marks:values(doc.fields.marks.mapValue.fields,v=>Number(v.integerValue))};
      }
      return {version,received,editing};
    }
    async function overview(){
      let cached=libraryOverview.get(a);
      if(!cached||cached.until<=Date.now()){
        cached={until:Date.now()+20000,value:header()};
        libraryOverview.set(a,cached);
      }
      try{
        const result=await cached.value;
        if(account!==a)throw Error('Signed out');
        return result;
      }catch(e){
        if(libraryOverview.get(a)===cached)libraryOverview.delete(a);
        throw e;
      }
    }
    const conflict=()=>Object.assign(Error('A different copy was saved. Reopen the assignment before making further changes.'),{code:'conflict'});
    async function load(){
      const seen=receiptHint.get(a)||0;
      const versions=await Promise.all(Array.from({length:seen},(_,i)=>past(i+1)));
      if(versions.some((v,i)=>v?.version!==i+1))throw conflict();
      for(let n=seen+1;n<=10;n++){
        const row=await past(n);
        if(!row)break;
        if(row.version!==n)throw conflict();
        versions.push(row);
      }
      const copy=await current();
      if(copy&&copy.version!==versions.length+1)throw conflict();
      await Promise.all(versions.map(async v=>{v.feedback=await feedback(v.version);}));
      libraryOverview.delete(a);
      if(versions.length)receiptHint.set(a,versions.length);
      return {versions,draft:copy};
    }
    async function feedback(n){
      const doc=await snapshot('feedback/'+a.uid+'_'+n);
      if(!doc)return null;
      if(Number(doc.fields.version.integerValue)!==n)throw Error('Invalid feedback version.');
      libraryOverview.delete(a);
      return readReturn(doc);
    }
    async function save(n,answers,stamp){
      const write={update:{name:name(draft),fields:fields(n,answers)},
        currentDocument:stamp?{updateTime:stamp}:{exists:false},updateTransforms:transform};
      try{
        const result=await send(':commit','POST',{writes:[write]});
        return result.writeResults[0].updateTime;
      }catch(e){
        const actual=await current();
        if(same(actual,n,answers))return actual.stamp;
        if((actual?.stamp||null)!==(stamp||null)||await past(n))throw conflict();
        throw e;
      }finally{libraryOverview.delete(a);}
    }
    async function submit(n,answers,stamp){
      const writes=[{update:{name:name(versionKey(n)),fields:fields(n,answers)},
        currentDocument:{exists:false},updateTransforms:transform},
        {delete:name(draft),currentDocument:{updateTime:stamp}}];
      try{
        const result=await send(':commit','POST',{writes});
        return {version:n,answers,received:time(result.writeResults[0].transformResults[0].timestampValue),feedback:null};
      }catch(e){
        // An acknowledged duplicate is a success only for this exact copy.
        const actual=await past(n);
        if(same(actual,n,answers))return actual;
        if(actual||(await current())?.stamp!==stamp)throw conflict();
        throw e;
      }finally{libraryOverview.delete(a);}
    }
    return {load,save,submit,overview,feedback,pythonDrafts};
  }
  async function g12Roster(){
    const a=classMember('teacher');
    const [members,docs,returns,saved]=await Promise.all([list(a,'members',['role','course','code']),
      list(a,library+'versions'),list(a,library+'feedback'),list(a,library+'markingDrafts')]);
    if(a!==account)throw Error('Signed out');
    const roster=new Map(members.filter(m=>m.fields.role.stringValue==='student'&&m.fields.course?.stringValue==='g12')
      .map(m=>[id(m),{code:m.fields.code.stringValue,versions:[]}]));
    const lookup=new Map([...roster].map(([uid,m])=>[m.code,uid]));
    if(lookup.size!==roster.size)throw Error('Duplicate student code.');
    const key=doc=>{
      const uid=doc.fields.uid.stringValue,version=Number(doc.fields.version.integerValue);
      if(!uid||!Number.isInteger(version)||version<1||version>10||id(doc)!==uid+'_'+version)
        throw Error('Invalid submission reference.');
      return id(doc);
    };
    const byId=new Map(returns.map(d=>[key(d),readReturn(d)]));
    const privateMarks=new Map(saved.map(d=>[key(d),readReturn(d)]));
    for(const doc of docs){
      const student=roster.get(doc.fields.uid.stringValue);
      const feedback=byId.get(key(doc))||null;
      // Separate list requests may straddle a return. The published copy
      // supersedes its draft, never the reverse.
      if(student)student.versions.push({...readCopy(doc),feedback,
        markingDraft:feedback?null:privateMarks.get(id(doc))||null});
    }
    for(const m of roster.values())m.versions.sort((x,y)=>x.version-y.version);
    gradeRoster.set(a,lookup);
    return [...roster.values()].sort((x,y)=>x.code.localeCompare(y.code));
  }
  function g12Mark(code,version,marks,comment,stamp,notes={},draftStamp=null){
    return writeG12Review(code,version,marks,comment,stamp,notes,true,draftStamp);
  }
  function g12SaveMarkingDraft(code,version,marks,comment,stamp,notes={}){
    return writeG12Review(code,version,marks,comment,stamp,notes,false,null);
  }
  async function writeG12Review(code,version,marks,comment,stamp,notes,publish,draftStamp){
    const a=classMember('teacher'),uid=gradeRoster.get(a)?.get(code);
    if(!uid||!Number.isInteger(version)||version<1||version>10)throw Error('Reload class.');
    const ids=window.G12Week.items.map(q=>q.id);
    const valid=(obj,check)=>obj&&typeof obj==='object'&&!Array.isArray(obj)&&
      Object.entries(obj).every(([id,value])=>ids.includes(id)&&check(value));
    if(!valid(marks,n=>Number.isInteger(n)&&n>=0&&n<=5)||
       (publish&&!ids.every(id=>Object.hasOwn(marks,id)))||
       !valid(notes,s=>typeof s==='string'&&s.length<=300)||
       typeof comment!=='string'||comment.length>1000)throw Error('Check marks and notes.');
    const key=uid+'_'+version;
    const path='/'+library+(publish?'feedback/':'markingDrafts/')+key;
    const name=documents+path;
    marks={...marks};notes={...notes};
    const fields={uid:str(uid),version:num(version),marks:{mapValue:{fields:values(marks,num)}},comment:str(comment)};
    if(Object.keys(notes).length)fields.notes={mapValue:{fields:values(notes,str)}};
    const write={update:{name,fields},currentDocument:stamp?{updateTime:stamp}:{exists:false},updateTransforms:transform};
    // A concurrent draft creation also blocks a return from a tab which
    // saw no draft. The rules require its removal in the same commit.
    const writes=[write];
    if(publish&&draftStamp)writes.push({delete:documents+'/'+library+'markingDrafts/'+key,
      currentDocument:{updateTime:draftStamp}});
    const conflict=()=>Object.assign(Error('Refresh to compare versions.'),{code:'conflict'});
    try{
      const r=await classRequest(a,':commit','POST',{writes});
      const saved=r.writeResults[0].updateTime;
      if(!saved)throw Error('Check the saved review.');
      return {marks,comment,notes,stamp:saved};
    }catch(e){
      if([400,403,404,409,412].includes(e.status))throw conflict();
      if(e.status===401||a!==account)throw e;
      // A lost acknowledgement must not prompt another write. Only an
      // exact read-back for this receipt confirms the intended operation.
      let doc;
      try{doc=await classRequest(a,path,'GET');}
      catch(readError){if(readError.status===404&&stamp)throw conflict();throw e;}
      const actual=readReturn(doc);
      if(doc.fields.uid.stringValue===uid&&Number(doc.fields.version.integerValue)===version&&
        actual.stamp&&actual.comment===comment&&ids.every(id=>actual.marks[id]===marks[id]&&
          actual.notes[id]===notes[id]))return actual;
      if(actual.stamp!==stamp)throw conflict();
      throw e;
    }
  }
  // Only the local teacher launcher supplies this per-run capability. Never
  // use a caller-supplied host or send session tokens from the public site.
  function localAssistant(){
    if(location.protocol!=='http:'||location.hostname!=='127.0.0.1'||location.pathname!=='/teacher.html'||
       !/^#assist=[\w-]{43}$/.test(location.hash))return;
    const capability=location.hash.slice(8);
    history.replaceState(null,'',location.pathname+(includeTest?'?includeTest=1':''));
    return async (action,body)=>{
      const a=classMember('teacher');
      if(action!=='preview'&&action!=='grade')throw Error('Unknown action.');
      const auth=await token(a);
      if(account!==a)throw Error('Signed out');
      const controller=new AbortController();
      const timer=setTimeout(()=>controller.abort(),action==='grade'?110000:50000);
      try{
        const r=await fetch('/assist/'+action,{method:'POST',cache:'no-store',credentials:'omit',
          redirect:'error',referrerPolicy:'no-referrer',signal:controller.signal,
          headers:{'Content-Type':'application/json','Authorization':'Bearer '+auth,
            'X-Teacher-Session':capability,'X-Teacher-User':a.uid},body:JSON.stringify(body)});
        const result=await r.json();
        if(account!==a)throw Error('Signed out');
        if(!r.ok)throw Object.assign(Error('Marking assistance unavailable.'),{code:result.code});
        return result;
      }finally{clearTimeout(timer);}
    };
  }
  const weeklyHeads=new WeakMap();
  // Tab memory for an unfinished independent check. The random session
  // selector changes at each login. Never persist a UID, prompt or disclosure.
  function checkDrafts(){
    const a=account,W=window.Weekly;
    if(!onClassSite||a?.role!=='student'||!a.sid||!W)return null;
    const course=a.course||'g11';
    const need=ok=>{if(!ok)throw Error('Invalid check draft');};
    const key=tab+':check-drafts',session=a.sid;
    const slot=t=>JSON.stringify([course,t.sheet,t.version,t.stage,t.question]);
    const valid=r=>typeof r?.answer==='string'&&r.answer.length<=600&&
      typeof r.working==='string'&&r.working.length<=1200&&typeof r.stuck==='boolean';
    function read(){
      if(account!==a||!matches(a)||a.sid!==session||Date.now()>=a.until)throw ended();
      const record=JSON.parse(sessionStorage.getItem(key)||'null');
      if(!record)return [];
      if(record.session!==session){sessionStorage.removeItem(key);return [];}
      need(Array.isArray(record.rows)&&record.rows.every(r=>valid(r)&&
        typeof r.slot==='string'&&typeof r.stamp==='string'&&typeof r.id==='string'&&r.id));
      return record.rows;
    }
    function write(rows){
      if(rows.length)sessionStorage.setItem(key,JSON.stringify({session,rows}));
      else sessionStorage.removeItem(key);
    }
    function get(t){
      if(t.state!=='sent'||!t.stamp||!W.validTask(t))return;
      return read().find(r=>r.slot===slot(t)&&r.stamp===t.stamp);
    }
    function save(t,value){
      need(t.state==='sent'&&t.stamp&&W.validTask(t)&&valid(value));
      const rows=read(),name=slot(t),current=rows.find(r=>r.slot===name);
      const rest=rows.filter(r=>r.slot!==name);
      if(!value.answer&&!value.working&&!value.stuck){write(rest);return null;}
      const {answer,working,stuck}=value,id=current?.id||crypto.randomUUID();
      try{write([...rest,{slot:name,stamp:t.stamp,id,answer,working,stuck}]);}
      catch(error){
        // Never present a previous edit as the latest one after a quota error.
        if(current)write(rest);
        throw error;
      }
      return id;
    }
    // A receipt can arrive while the tab is offline. The server changes the
    // stamp on submission. Only unchanged pending prompts may reopen for input.
    function reconcile(tasks){
      const live=new Map(tasks.map(t=>[slot(t),t])),rows=read(),result=new Map();
      const kept=rows.filter(r=>{
        const t=live.get(r.slot);
        if(t?.state==='answered'&&t.reply)result.set(t,r);
        if(t?.state!=='sent'||r.stamp!==t.stamp)return false;
        result.set(t,r);
        return true;
      });
      if(kept.length!==rows.length)write(kept);
      return result;
    }
    return {get,save,reconcile};
  }
  const weekly=/*CLASS_WEEKS*/null;
  return Object.freeze({weekly,teacherLogin:(c,p)=>login(c,p,'teacher'),studentLogin:(c,p)=>login(c,p,'student'),
    get includesTest(){return account?.role==='teacher'&&includeTest;},
    get previewStudent(){return previewStudent(account);},
    get g12(){return account?.role==='student'&&account.course==='g12';},
    g12Work,g12Roster,g12Mark,g12SaveMarkingDraft,paperCards,publishPaperCards,paperRound,publishRound,recordP3Check,readP3Insights,
    assist:localAssistant(),classSite:onClassSite||site.hostname==='haoni0818.github.io'&&
      /^cs9618-feedback-[a-z0-9]+$/.test(project)?dedicated+'/':'https://haoni0818.github.io/cs-learning-platform/',
    paperWork,paperStatus,readPapers,savePaperMarks,paperMaxima:Object.freeze(paperMaxima),
    paperQuestions:()=>questions(classMember('teacher')),paperScheme,schemeImage,losslessImage,pastPapers,
    validProposal,studioReasons,propose,proposalStatus,myProposals,reviewQueue,decide,classQuestions,vote,
    passwordPromptNeeded,dismissPasswordPrompt,changePassword,
    canRemember,get remembered(){return !!account?.device;},
    resume,restore,persist,suspend,logout,reviewCode,snapshot,commit,readClass,readGoals,writeGoals,shareTopics,readTopicShares,
    attendance,checkIn,confirmedDays,readAttendance,garden,writeSteps,checkDrafts,
    rate,get code(){return account?.code;}});
})();
