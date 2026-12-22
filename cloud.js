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
        if(r.status===400||r.status===409)e.reason=(await r.json()).error?.status;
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
  async function token(a){
    if(!a||Date.now()>a.until)throw Error('Please sign in again.');
    if(Date.now()<a.renew)return a.token;
    if(renewal?.user===a)return renewal.task;
    const task=(async()=>{
      const r=await request('https://securetoken.googleapis.com/v1/token?key='+key,'POST',
        {grant_type:'refresh_token',refresh_token:a.refresh});
      if(a!==account||r.user_id!==a.uid)throw Error('Please sign in again.');
      a.token=r.id_token;a.refresh=r.refresh_token;a.renew=Date.now()+3300000;remember(a);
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
    }catch(e){
      throw Error(e.status===400||e.status===403||e.status===404||e.message===''
        ?'Check your code, password and sign-in page.':'Could not sign in. Check your connection and try again.');
    }
  }
  function logout(){
    if(account?.role==='student')sessionStorage.removeItem(tab);
    account=null;anonymous=null;
  }
  function resume(){
    try{
      const a=JSON.parse(sessionStorage.getItem(tab));
      if(a?.role==='student'&&a.uid&&a.until>Date.now()&&a.token){account=a;return a.code;}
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
  async function list(a,collection){
    const rows=[];let page;
    do{
      if(account!==a)throw Error('Signed out');
      const query='?pageSize=250'+(page?'&pageToken='+encodeURIComponent(page):'');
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
  return Object.freeze({teacherLogin:(c,p)=>login(c,p,'teacher'),studentLogin:(c,p)=>login(c,p,'student'),
    resume,persist:()=>remember(account),logout,snapshot,commit,readClass,rate,get code(){return account?.code;}});
})();
