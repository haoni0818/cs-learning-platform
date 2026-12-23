'use strict';
// Only the public Pages build substitutes these Firebase Web identifiers.
// Authentication and access control are enforced in the separate project.
window.ClassCloud=(()=>{
  const project='cs9618-feedback-7i6ef1',key='AIzaSyAvk5gqcAj0zoMd6gytVkQZD7Z9HaLuNP4';
  const documents='projects/'+project+'/databases/(default)/documents';
  const rest='https://firestore.googleapis.com/v1/'+documents;
  const auth='https://identitytoolkit.googleapis.com/v1/accounts:';
  const tab='cs-session:'+project+':'+new URL('./',location.href).pathname;
  let account=null,anonymous=null,renewal=null;
  // These references are never serialised. Restoring a session cannot
  // recreate the one-time opportunity to change a first-login password.
  let freshLogin=null,persisted=null,changing=null;
  const str=stringValue=>({stringValue}),num=n=>({integerValue:String(n)});
  const transform=[{fieldPath:'received',setToServerValue:'REQUEST_TIME'}];
  const id=doc=>doc.name.split('/').at(-1);
  const time=t=>new Date(t).toISOString();
  async function request(url,method='GET',body,token){
    const headers={};
    if(token)headers.Authorization='Bearer '+token;
    if(body!==undefined)headers['Content-Type']='application/json';
    const controller=new AbortController();
    const timer=setTimeout(()=>controller.abort(),18000);
    try{
      const r=await fetch(url,{method,headers,credentials:'omit',cache:'no-store',redirect:'error',
        referrerPolicy:'no-referrer',signal:controller.signal,body:body===undefined?undefined:JSON.stringify(body)});
      if(!r.ok){
        const e=new Error('Request failed');
        e.status=r.status;
        if(r.status===400||r.status===409){
          const failure=(await r.json()).error;
          e.reason=failure?.status;
          if(url.startsWith(auth)&&typeof failure?.message==='string')
            e.authReason=/^([A-Z_]+)(?:\s*:|$)/.exec(failure.message)?.[1];
        }
        throw e;
      }
      return await r.json();
    }finally{clearTimeout(timer);}
  }
  function credentials(reply,code,role){
    return {uid:reply.localId,token:reply.idToken,refresh:reply.refreshToken,code,role,
      renew:Date.now()+3300000,until:Date.now()+12*3600000};
  }
  function remember(a){
    if(a.role==='student')sessionStorage.setItem(tab,JSON.stringify(a));
  }
  function persist(){
    if(account?.role!=='student')return;
    freshLogin=null;
    remember(account);
    persisted=account;
  }
  async function token(a){
    if(!a||Date.now()>a.until)throw Error('Please sign in again.');
    if(Date.now()<a.renew)return a.token;
    if(renewal?.user===a)return renewal.task;
    const task=(async()=>{
      const r=await request('https://securetoken.googleapis.com/v1/token?key='+key,'POST',
        {grant_type:'refresh_token',refresh_token:a.refresh});
      if(a!==account||r.user_id!==a.uid)throw Error('Please sign in again.');
      a.token=r.id_token;a.refresh=r.refresh_token;a.renew=Date.now()+3300000;
      if(persisted===a)remember(a);
      return a.token;
    })();
    renewal={user:a,task};
    try{return await task;}finally{if(renewal?.task===task)renewal=null;}
  }
  async function login(code,password,role){
    code=code.toUpperCase().trim();
    if(!/^CS-[A-F0-9]{8}$/.test(code)||!password)throw Error('Check your code and password.');
    try{
      const reply=await request(auth+'signInWithPassword?key='+key,'POST',
        {email:code.toLowerCase()+'@class.invalid',password,returnSecureToken:true});
      const a=credentials(reply,code,role);
      const record=await request(rest+'/members/'+a.uid,'GET',undefined,a.token);
      if(record.fields.role.stringValue!==role||record.fields.code.stringValue!==code)throw Error();
      account=a;
      persisted=null;
      freshLogin=role==='student'?{user:a,until:Date.now()+5*60000}:null;
    }catch(e){
      throw Error(e.status===400||e.status===403||e.status===404||e.message===''
        ?'Check your code, password and sign-in page.':'Could not sign in. Check your connection and try again.');
    }
  }
  function logout(){
    if(account?.role==='student')try{sessionStorage.removeItem(tab);}catch{}
    freshLogin=null;persisted=null;
    account=null;anonymous=null;
  }
  function resume(){
    freshLogin=null;
    try{
      const a=JSON.parse(sessionStorage.getItem(tab));
      if(a?.role==='student'&&a.uid&&a.until>Date.now()&&a.token){account=persisted=a;return a.code;}
      if(a)sessionStorage.removeItem(tab);
    }catch{}
    return '';
  }
  async function snapshot(){
    const a=account;
    const t=await token(a);
    let doc;
    try{doc=await request(rest+'/progress/'+a.uid,'GET',undefined,t);}
    catch(e){if(e.status===404)return null;throw e;}
    return {payload:doc.fields.payload.stringValue,revision:Number(doc.fields.revision.integerValue),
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
    const reply=await request(rest+':commit','POST',{writes},await token(a));
    return {payload,revision,version,stamp:reply.writeResults[0].updateTime};
  }
  async function rate(id,activity,stars,comment){
    // No profile identifier, raw answer, score, history or page URL in this document.
    if(!account&&(!anonymous||anonymous.renew<Date.now())){
      const r=await request(auth+'signUp?key='+key,'POST',{returnSecureToken:true});
      anonymous=credentials(r,'','guest');
    }
    const write={update:{name:documents+'/ratings/'+id,fields:{activity:str(activity),
      stars:num(stars),comment:str(comment)}},currentDocument:{exists:false},updateTransforms:transform};
    await request(rest+':commit','POST',{writes:[write]},await token(account||anonymous));
  }
  async function list(a,collection,fields=[]){
    const rows=[];let page;
    const mask=fields.map(field=>'&mask.fieldPaths='+encodeURIComponent(field)).join('');
    do{
      if(account!==a)throw Error('Signed out');
      const query='?pageSize=250'+mask+(page?'&pageToken='+encodeURIComponent(page):'');
      const data=await request(rest+'/'+collection+query,'GET',undefined,await token(a));
      rows.push(...data.documents||[]);
      page=data.nextPageToken;
    }while(page);
    return rows;
  }
  async function readClass(){
    const a=account;
    if(a?.role!=='teacher')throw Error('Sign in as a teacher.');
    const [members,papers,reviews]=await Promise.all(['members','handins','ratings'].map(c=>list(a,c)));
    if(a!==account)throw Error('Signed out');
    const byUid=new Map(members.filter(m=>m.fields.role.stringValue==='student').map(m=>[id(m),m.fields.code.stringValue]));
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
  function validProposal(recipe,wording=''){
    if(typeof recipe!=='string'||recipe.length>20||typeof wording!=='string')return false;
    const remix=/^2\/([0-9]|1[0-9]|2[0-3])\/([0-9]|1[0-5])\/[01]$/.test(recipe);
    if(!remix)return wording===''&&
      /^1\/[0-5]\/([0-9]|[12][0-9]|3[01])\/([0-9]|[12][0-9]|3[01])\/(0|[1-9][0-9]{0,7})$/.test(recipe)&&
      Number(recipe.split('/')[4])<=67108863;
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
  async function classRequest(a,path,method,body){
    const bearer=await token(a);
    if(account!==a)throw Error('Signed out');
    const result=await request(rest+path,method,body,bearer);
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
      next.until=a.until;
      if(persisted===a){
        try{remember(next);}
        catch{
          // The Auth change succeeded. Never leave an old token for reload.
          logout();throw changed();
        }
        persisted=next;
      }
      account=next;
      return true;
    }finally{
      if(changing===a)changing=null;
    }
  }
  async function propose(recipe,wording=''){
    const a=classMember('student');
    if(!validProposal(recipe,wording))throw Error('Check the question and remove any contact details.');
    const key=Array.from(crypto.getRandomValues(new Uint8Array(16)),b=>b.toString(16).padStart(2,'0')).join('');
    const fields={owner:str(a.uid),recipe:str(recipe),wording:str(wording),state:str('pending')};
    const write={update:{name:documents+'/studioSubmissions/'+key,fields},
      currentDocument:{exists:false},updateTransforms:transform};
    await classRequest(a,':commit','POST',{writes:[write]});
    return key;
  }
  async function proposalStatus(key){
    const a=classMember('student');
    if(!studioId(key))throw Error('Invalid submission');
    const doc=await classRequest(a,'/studioSubmissions/'+key+'?mask.fieldPaths=state','GET');
    const state=doc.fields?.state?.stringValue;
    if(!statuses.includes(state))throw Error('Unknown submission status');
    return state;
  }
  async function myProposals(){
    const a=classMember('student');
    const rows=await classRequest(a,':runQuery','POST',{structuredQuery:{
      select:{fields:['recipe','wording','state','received'].map(fieldPath=>({fieldPath}))},
      from:[{collectionId:'studioSubmissions'}],
      where:{fieldFilter:{field:{fieldPath:'owner'},op:'EQUAL',value:str(a.uid)}}
    }});
    return rows.filter(row=>row.document).map(({document:doc})=>{
      const f=doc.fields;
      return {id:id(doc),recipe:f.recipe.stringValue,state:f.state.stringValue,
        received:time(f.received.timestampValue),custom:Boolean(f.wording?.stringValue)};
    }).sort((x,y)=>y.received.localeCompare(x.received));
  }
  async function reviewQueue(){
    const a=classMember('teacher');
    const [queue,votes]=await Promise.all([
      list(a,'studioSubmissions',['recipe','wording','state','received']),
      list(a,'studioVotes',['question','stars'])
    ]);
    if(account!==a)throw Error('Signed out');
    const scores=new Map();
    for(const doc of votes){
      const key=doc.fields.question?.stringValue,stars=Number(doc.fields.stars?.integerValue);
      if(!studioId(key)||!starsOK(stars))continue;
      if(!scores.has(key))scores.set(key,[]);
      scores.get(key).push(stars);
    }
    return queue.map(doc=>{
      const f=doc.fields;
      return {id:id(doc),recipe:f.recipe.stringValue,wording:f.wording.stringValue,
        state:f.state.stringValue,received:time(f.received.timestampValue),stamp:doc.updateTime,
        ratings:(scores.get(id(doc))||[]).sort((x,y)=>x-y)};
    }).sort((x,y)=>y.received.localeCompare(x.received));
  }
  async function decide(row,action){
    const a=classMember('teacher');
    const allowed=row?.state==='pending'?['approved','declined']:row?.state==='approved'?['withdrawn']:[];
    if(!studioId(row?.id)||!allowed.includes(action)||typeof row.stamp!=='string'||!Number.isFinite(Date.parse(row.stamp)))
      throw Error('Reload the review queue before making a decision.');
    // Preserve the original Firestore updateTime at full precision for CAS.
    const writes=[{update:{name:documents+'/studioSubmissions/'+row.id,fields:{state:str(action)}},
      updateMask:{fieldPaths:['state']},currentDocument:{updateTime:row.stamp}}];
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
    const a=classMember();
    const rows=await list(a,'studioPublished',['recipe','wording','published']);
    if(account!==a)throw Error('Signed out');
    return rows.map(doc=>{
      const f=doc.fields;
      return {id:id(doc),recipe:f.recipe.stringValue,wording:f.wording.stringValue,published:time(f.published.timestampValue)};
    }).sort((x,y)=>y.published.localeCompare(x.published));
  }
  async function vote(key,stars){
    const a=classMember('student');
    if(!studioId(key)||!starsOK(stars))throw Error('Choose 1 to 5 stars for a published question.');
    const fields={question:str(key),stars:num(stars)};
    const write={update:{name:documents+'/studioVotes/'+a.uid+'_'+key,fields},updateTransforms:transform};
    await classRequest(a,':commit','POST',{writes:[write]});
  }
  // The original papers are a separate assignment. A legacy short answer
  // can never become a submission to a complete question.
  const paperPath='/paperPacks/ch1-week-01-original';
  function paperReceipt(doc){
    const f=doc.fields;
    const answers=Object.fromEntries(Object.entries(f.answers.mapValue.fields).map(([k,v])=>[k,v.stringValue]));
    return {version:Number(f.version.integerValue),submitted:time(Number(f.submitted.integerValue)),received:time(f.received.timestampValue),answers};
  }
  async function questions(a){
    const meta=(await classRequest(a,paperPath,'GET')).fields;
    const ids=meta.ids.arrayValue.values.map(x=>x.stringValue);
    if(ids.length!==8||new Set(ids).size!==8||ids.some(k=>!/^9618_[msw]\d\d_1[123]_q\d{1,2}$/.test(k)))
      throw Error('Unexpected paper reference.');
    const items=await Promise.all(ids.map(async k=>{
      const f=(await classRequest(a,paperPath+'/items/'+k,'GET')).fields;
      if(f.id.stringValue!==k)throw Error('Paper order has changed.');
      return {id:k,marks:Number(f.marks.integerValue),images:f.images.arrayValue.values.map(x=>x.stringValue)};
    }));
    return {format:meta.format.stringValue,title:meta.title.stringValue,items};
  }
  async function studentPaper(a,version){
    try{
      const doc=await classRequest(a,paperPath+'/handins/'+a.uid+'_'+version,'GET');
      if(doc.fields.uid.stringValue!==a.uid||Number(doc.fields.version.integerValue)!==version)
        throw Error('Unable to verify receipt.');
      return paperReceipt(doc);
    }catch(e){if(e.status===404&&a===account)return null;throw e;}
  }
  async function receipts(a){
    const rows=[];
    for(let v=1;v<=10;v++){
      const row=await studentPaper(a,v);
      if(!row)break;
      rows.push({version:row.version,submitted:row.submitted,answers:row.answers});
    }
    return rows;
  }
  function paperWork(){
    const a=classMember('student');
    let ids=null;
    const load=async()=>{
      const [pack,versions]=await Promise.all([questions(a),receipts(a)]);
      ids=pack.items.map(x=>x.id);
      return {pack,versions};
    };
    async function submit({version,submitted,answers}){
      if(!ids||!Number.isInteger(version)||version<1||version>10||
          ids.some(k=>typeof answers[k]!=='string'||answers[k].length>4000)||!ids.some(k=>answers[k].trim()))
        throw Error('Check your answers and try again.');
      const fields={uid:str(a.uid),version:num(version),submitted:num(Date.parse(submitted)),
        answers:{mapValue:{fields:Object.fromEntries(ids.map(k=>[k,str(answers[k])]))}}};
      const write={update:{name:documents+paperPath+'/handins/'+a.uid+'_'+version,fields},
        currentDocument:{exists:false},updateTransforms:transform};
      try{
        const result=await classRequest(a,':commit','POST',{writes:[write]});
        if(!result.writeResults?.[0]?.updateTime)throw Error('Missing receipt.');
      }catch(error){
        // A connection can drop after commit. Accept only this exact receipt,
        // never overwrite or acknowledge a newer version from another tab.
        const found=await studentPaper(a,version);
        if(!found||found.submitted!==submitted||!ids.every(k=>found.answers[k]===answers[k]))throw error;
      }
    }
    return {load,submit};
  }
  async function readPapers(){
    const a=classMember('teacher');
    const [members,docs]=await Promise.all([list(a,'members'),list(a,paperPath.slice(1)+'/handins')]);
    if(account!==a)throw Error('Signed out');
    const roster=new Map(members.filter(m=>m.fields.role.stringValue==='student').map(m=>[id(m),m.fields.code.stringValue]));
    const byProfile=new Map();
    for(const doc of docs){
      const profile=roster.get(doc.fields.uid.stringValue);
      if(!profile)continue;
      if(!byProfile.has(profile))byProfile.set(profile,{profile,versions:[]});
      byProfile.get(profile).versions.push(paperReceipt(doc));
    }
    const homework=[...byProfile.values()];
    for(const row of homework)row.versions.sort((x,y)=>x.version-y.version);
    return {roster:[...roster.values()].sort(),homework};
  }
  return Object.freeze({teacherLogin:(c,p)=>login(c,p,'teacher'),studentLogin:(c,p)=>login(c,p,'student'),
    paperWork,readPapers,paperQuestions:()=>questions(classMember('teacher')),
    validProposal,propose,proposalStatus,myProposals,reviewQueue,decide,classQuestions,vote,
    passwordPromptNeeded,dismissPasswordPrompt,changePassword,
    resume,persist,logout,snapshot,commit,readClass,rate,get code(){return account?.code;}});
})();
