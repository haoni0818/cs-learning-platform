// Inlined inside ClassCloud. Keep account, token and raw user IDs private.
// An adapter belongs to the session that created it, never to a later login.
function weekly(course){
  const a=classMember(),W=window.Weekly;
  if(!['g11','g12'].includes(course)||(a.role==='student'&&(a.course||'g11')!==course))
    throw Error('Wrong class.');
  const root='classWeeks/'+course+'/sheets';
  const fail=code=>{throw Object.assign(Error(code),{code});};
  function need(ok){if(!ok)fail('invalid');}
  function guard(role){
    if(account!==a||role&&a.role!==role)throw Error('Signed out');
  }
  const teacher=()=>guard('teacher'),student=()=>guard('student');
  const strings=rows=>({arrayValue:{values:rows.map(str)}});
  const read=(field,prop='stringValue')=>field.arrayValue.values.map(x=>x[prop]);
  const received=doc=>{
    const stamp=doc.fields.received.timestampValue;
    need(Number.isFinite(Date.parse(stamp)));
    return stamp;
  };
  const condition=stamp=>stamp?{updateTime:stamp}:{exists:false};
  const path=s=>{need(W.valid(s)&&s.course===course);return root+'/'+W.key(s);};
  function write(target,fields,stamp=null){
    return {update:{name:documents+'/'+target,fields},currentDocument:condition(stamp),updateTransforms:transform};
  }
  const remove=(target,stamp)=>({delete:documents+'/'+target,currentDocument:{updateTime:stamp}});
  async function one(target){
    guard();
    try{return await classRequest(a,'/'+target,'GET');}
    catch(e){guard();if(e.status===404)return null;throw e;}
  }
  async function many(target,mask,classOnly=false){
    guard();
    const rows=await list(a,target,mask,classOnly);
    guard();return rows;
  }
  async function commitRows(writes,pair=false){
    guard();
    weeklyHeads.delete(a);
    try{
      const response=await classRequest(a,':commit','POST',{writes});
      const first=response.writeResults?.[0];
      const stamp=first?.updateTime,received=first?.transformResults?.[0]?.timestampValue;
      if(!stamp||!Number.isFinite(Date.parse(received)))throw Error('Unconfirmed write.');
      if(pair){
        const secondStamp=response.writeResults[1]?.updateTime;
        if(!secondStamp)throw Error('Assignment unconfirmed.');
        return {stamp,received,secondStamp};
      }
      return {stamp,received};
    }catch(e){
      guard();
      if([409,412].includes(e.status)||['FAILED_PRECONDITION','ALREADY_EXISTS'].includes(e.reason))fail('conflict');
      throw e;
    }finally{weeklyHeads.delete(a);}
  }
  function parseSheet(doc){
    const f=doc.fields;
    const s={course,year:Number(f.year.integerValue),week:Number(f.week.integerValue),title:f.title.stringValue,
      due:f.due.stringValue,open:f.open.booleanValue,questions:read(f.questions),maxima:read(f.maxima,'integerValue').map(Number),
      policy:f.policy.stringValue,stamp:doc.updateTime};
    need(W.valid(s)&&W.key(s)===id(doc)&&s.stamp);
    return s;
  }
  const fields=s=>({year:num(s.year),week:num(s.week),title:str(s.title),due:str(s.due),
    policy:str(s.policy),open:{booleanValue:s.open},questions:strings(s.questions),maxima:{arrayValue:{values:s.maxima.map(num)}}});
  async function sheets(){
    return (await many(root)).map(parseSheet).sort(W.byWeek);
  }
  function sheetHeader(d){
    const f=d.fields;
    const s={course,title:f.title.stringValue,week:Number(f.week.integerValue),year:Number(f.year.integerValue),
      open:f.open.booleanValue,due:f.due.stringValue};
    need(W.header(s)&&id(d)===W.key(s));return s;
  }
  // A link only carries a school year and week number. Resolve it inside
  // the signed-in grade, without loading every task or any teacher prompts.
  async function sheet(key){
    student();
    need(typeof key==='string'&&/^20\d\d-w(?:[2-9]|[1-4]\d|5[0-3])$/.test(key));
    const d=await one(root+'/'+key);
    return d?parseSheet(d):null;
  }
  async function publish(s,cards){
    teacher();need(W.valid(s)&&s.open&&W.validPrompts(s,cards));
    const base=path(s);
    return commitRows([write(base,fields(s)),write(base+'/private/prompts',{cards:strings(cards)})]);
  }
  async function collect(s,open){
    teacher();need(s.stamp&&typeof open==='boolean'&&open!==s.open);
    return commitRows([write(path(s),fields({...s,open}),s.stamp)]);
  }
  const versionOK=n=>Number.isInteger(n)&&n>=1&&n<=10;
  const docKey=(uid,n)=>uid+'_'+n;
  const equal=(x,y)=>x.length===y.length&&x.every((z,i)=>y[i]===z);
  function parseCopy(s,d,uid,n,draft=false,summaryOnly=false){
    const f=d.fields,answers=summaryOnly?undefined:read(f.answers);
    need(f.uid.stringValue===uid&&Number(f.version.integerValue)===n&&versionOK(n)&&
      id(d)===(draft?uid:docKey(uid,n))&&(summaryOnly||W.answers(s,answers,draft))&&d.updateTime);
    const copy={version:n,answers,received:received(d),stamp:d.updateTime};
    if(!draft){
      copy.help=read(f.help);need(W.help(s,copy.help));
      if(f.process?.arrayValue?.values?.length===s.questions.length){
        const codes=f.process.arrayValue.values.map(x=>x?.stringValue);
        if(window.WeeklyProcess?.valid(s,codes))copy.process=codes;
      }
    }
    return copy;
  }
  function parseReturn(s,d,uid,n,summaryOnly=false){
    if(!d)return null;
    const f=d.fields,marks=read(f.marks,'integerValue').map(Number);
    const result={marks,comment:summaryOnly?'':f.comment.stringValue,stamp:d.updateTime};
    need(f.uid.stringValue===uid&&Number(f.version.integerValue)===n&&id(d)===docKey(uid,n)&&W.feedback(s,result));
    return result;
  }
  async function work(s){
    student();
    const base=path(s),versions=[];
    for(let n=1;n<=10;n++){
      const doc=await one(base+'/versions/'+docKey(a.uid,n));
      if(!doc)break;
      versions.push(parseCopy(s,doc,a.uid,n));
    }
    const doc=await one(base+'/drafts/'+a.uid);
    const draft=doc?parseCopy(s,doc,a.uid,versions.length+1,true):null;
    await Promise.all(versions.map(async v=>{
      const d=await one(base+'/returns/'+docKey(a.uid,v.version));
      v.feedback=parseReturn(s,d,a.uid,v.version);
      // Match the date used by dailyItems. Older receipts without a
      // reliable release timestamp are still readable, without a Daily label.
      const stamp=Date.parse(d?.fields?.received?.timestampValue);
      if(v.feedback&&stamp>=Date.parse(v.received))v.feedback.returnedDay=Math.floor((stamp+28800000)/86400000);
    }));
    guard();return {versions,draft};
  }
  async function put(s,n,answers,stamp,help,process){
    student();const draft=help===undefined;
    need(s.open&&versionOK(n)&&W.answers(s,answers,draft)&&answers.some(v=>v.trim())&&
      (draft||stamp&&W.help(s,help)));
    const base=path(s),copy=[...answers],declared=draft?null:[...help];
    if(process!==undefined)need(!draft&&window.WeeklyProcess?.valid(s,process));
    const snapshot=process&&[...process];
    const target=base+(draft?'/drafts/'+a.uid:'/versions/'+docKey(a.uid,n));
    const f={uid:str(a.uid),version:num(n),answers:strings(copy)};
    if(!draft)f.help=strings(declared);
    if(snapshot)f.process=strings(snapshot);
    const writes=[write(target,f,draft?stamp:null)];
    if(!draft)writes.push(remove(base+'/drafts/'+a.uid,stamp));
    try{
      const confirmed=await commitRows(writes);
      return {version:n,answers:copy,...confirmed,...(draft?{}:{help:declared}),...(snapshot?{process:snapshot}:{})};
    }catch(e){
      guard();
      if([401,403].includes(e.status))throw e;
      // Never replay a write on a lost acknowledgement. Only this exact
      // answer, disclosure and opt-in summary can confirm this version.
      const doc=await one(target);
      if(doc){
        const actual=parseCopy(s,doc,a.uid,n,draft);
        if(equal(actual.answers,copy)&&(draft||equal(actual.help,declared)&&
          equal(actual.process||[],snapshot||[])&&!!doc.fields.process===!!snapshot))return actual;
        if(!draft||actual.stamp!==stamp)fail('conflict');
      }
      throw e;
    }
  }
  const members=new Map();
  // A learner can load their checks across weeks in a single owner-filtered
  // query. The teacher queries only the sheet being reviewed. Never return
  // a raw account ID or a document path to the view.
  const group='classWeeks/'+course;
  const taskKey=(uid,t)=>t.sheet+'_'+docKey(uid,t.version)+'_'+t.stage;
  const taskPath=(uid,t)=>group+'/retests/'+taskKey(uid,t);
  async function tasks(field,value,projection){
    const structuredQuery={from:[{collectionId:'retests'}],
      where:{fieldFilter:{field:{fieldPath:field},op:'EQUAL',value:str(value)}}};
    if(projection)structuredQuery.select={fields:projection.map(fieldPath=>({fieldPath}))};
    const response=await classRequest(a,'/'+group+':runQuery','POST',{structuredQuery});
    guard();need(Array.isArray(response));
    return response.flatMap(row=>row.document?[row.document]:[]);
  }
  function readTask(d,uid){
    const f=d.fields;
    const t={sheet:f.sheet.stringValue,version:Number(f.version.integerValue),stage:f.stage.stringValue,
      question:Number(f.question.integerValue),prompt:f.prompt.stringValue,state:f.state.stringValue,
      stamp:d.updateTime,received:received(d)};
    need(uid===f.uid.stringValue&&id(d)===taskKey(uid,t)&&W.validTask(t)&&t.stamp&&
      ['sent','answered','closed'].includes(t.state));
    if(t.state==='answered'){
      t.reply={answer:f.answer.stringValue,working:f.working.stringValue,help:f.help.stringValue,stuck:f.stuck.booleanValue};
      need(W.validReply(t.reply));
      if(f.solution){
        t.solution=f.solution.stringValue;need(W.validSolution(t.solution));
        if(W.focusOK(course,f.practice?.stringValue))t.practice=f.practice.stringValue;
      }
    }
    return t;
  }
  async function inbox(){
    student();
    const rows=await tasks('uid',a.uid);
    return rows.map(d=>readTask(d,a.uid)).sort((x,y)=>Date.parse(y.received)-Date.parse(x.received));
  }
  async function assigned(t){
    student();
    need(typeof t.sheet==='string'&&/^20\d\d-w(?:[2-9]|[1-4]\d|5[0-3])$/.test(t.sheet)&&
      versionOK(t.version)&&W.delayed(t.stage));
    const d=await one(taskPath(a.uid,t));
    return d?readTask(d,a.uid):null;
  }
  // The home screen only needs the assignment title and a few receipt
  // fields. Keep prompts, code, replies, comments and scores in the editor.
  async function summary(s,heads){
    student();need(s.course===course&&W.header(s));
    const base=root+'/'+W.key(s)+'/';
    async function header(collection,n){
      const key=collection==='drafts'?a.uid:docKey(a.uid,n);
      const target=base+collection+'/'+key;
      const doc=heads?.has(target)?heads.get(target):await one(target+'?mask.fieldPaths=version&mask.fieldPaths=received');
      if(!doc)return null;
      const version=Number(doc.fields.version.integerValue);
      need(id(doc)===key&&versionOK(version)&&(!n||version===n));
      return {version,received:received(doc)};
    }
    const draft=await header('drafts');
    let last=null;
    if(draft){
      if(draft.version>1){
        last=await header('versions',draft.version-1);
        need(last);
      }
    }else{
      for(let n=1;n<=10;n++){
        const row=await header('versions',n);
        if(!row)break;
        last=row;
      }
    }
    // Today shows an active revision instead of feedback on an older
    // version. The week view still reads the full receipt independently.
    let feedback=false;
    if(last)feedback=draft&&heads?.size?null:!!(await header('returns',last.version));
    student();
    return {version:last?.version||0,received:last?.received,draft:draft?.version||0,feedback};
  }
  // An existing first submission and no draft means a learner can skip this
  // week. Version chains are contiguous. Check up to three weeks per request
  // and check later versions only for the summaries shown on Today.
  async function agendaSheets(headers,today,heads){
    const open=headers.filter(s=>s.open);
    async function describe(s){
      try{return {...s,status:await summary(s,heads)};}
      catch{student();return {...s,status:null};}
    }
    if(open.length<=3)return Promise.all((open.length?open:headers.slice(0,1)).map(describe));
    const ordered=[...open].sort((x,y)=>W.byDeadline(x,y,today));
    const paths=s=>{
      const base=root+'/'+W.key(s)+'/';
      return [base+'drafts/'+a.uid,base+'versions/'+docKey(a.uid,1)];
    };
    for(let i=0;i<ordered.length;i+=3){
      const batch=ordered.slice(i,i+3);
      const expected=new Set(batch.flatMap(paths).map(path=>documents+'/'+path));
      try{
        const rows=await classRequest(a,':batchGet','POST',{
          documents:[...expected],mask:{fieldPaths:['version','received']}});
        student();need(Array.isArray(rows));
        // Only an explicit missing row means no receipt. A partial, repeated
        // or foreign response must never be presented as an unsubmitted task.
        for(const r of rows){
          const doc=r?.found,name=doc?.name??r?.missing;
          need(!!doc!==!!r?.missing&&expected.delete(name));
          if(doc){
            const v=Number(doc.fields.version.integerValue);
            need(versionOK(v)&&(!name.includes('/versions/')||v===1));
            received(doc);
          }
          heads.set(name.slice(documents.length+1),doc||null);
        }
        need(!expected.size);
      }catch{
        student();
        return batch.map(s=>({...s,status:null}));
      }
      // Reuse the same receipt batch for one more Up next action. Do not
      // scan another batch just to fill a queue. A revision still needs its
      // own previous receipt verified by summary().
      const unfinished=batch.filter(s=>{
        const [draft,submitted]=paths(s);
        return heads.get(draft)||!heads.get(submitted);
      });
      if(unfinished.length)return Promise.all(unfinished.slice(0,2).map(describe));
    }
    // Every open week has a receipt. Retain the recent feedback shortcuts.
    return Promise.all(open.slice(0,3).map(describe));
  }
  async function agenda(fresh=false){
    student();
    const today=W.day(new Date().toISOString());
    const cached=weeklyHeads.get(a);
    if(!fresh&&cached?.day===today&&Date.now()<cached.until){
      const value=await cached.value;
      student();return value;
    }
    async function latest(){
      const docs=await many(root,['title','week','year','open','due']);
      const headers=docs.map(sheetHeader).sort(W.byWeek);
      if(!headers.length)return {sheets:[],count:0,pending:[]};
      const heads=new Map();
      const pending=async()=>{
        const rows=await tasks('uid',a.uid,['uid','sheet','state','stage','question','version','received']);
        return rows.flatMap(d=>{
          const f=d.fields;
          if(f.state?.stringValue!=='sent')return [];
          const t={sheet:f.sheet.stringValue,version:Number(f.version.integerValue),stage:f.stage.stringValue,
            question:Number(f.question.integerValue),received:received(d)};
          const sheet=headers.find(s=>W.key(s)===t.sheet);
          need(sheet&&f.uid.stringValue===a.uid&&id(d)===taskKey(a.uid,t)&&versionOK(t.version)&&
            W.delayed(t.stage)&&Number.isInteger(t.question)&&t.question>=0&&t.question<8);
          return [{...t,title:W.titleOf(sheet)}];
        }).sort((x,y)=>Date.parse(x.received)-Date.parse(y.received));
      };
      const [sheets,checks]=await Promise.all([
        agendaSheets(headers,today,heads),
        pending().catch(()=>{student();return null;})
      ]);
      // Today favours unfinished work. Keep recent headers (including
      // closed weeks) private so Daily can reuse any receipts already read.
      entry.recent=headers.slice(0,3).map(s=>{
        const shown=sheets.find(row=>W.key(row)===W.key(s));
        const prefix=root+'/'+W.key(s)+'/';
        return {s,status:shown?(shown.status&&{...shown.status}):undefined,
          heads:new Map([...heads].filter(([key])=>key.startsWith(prefix)))};
      });
      return {sheets,count:headers.length,pending:checks};
    }
    const entry={day:today,until:Date.now()+60000,recent:[]};
    entry.value=latest();
    weeklyHeads.set(a,entry);
    try{
      const result=await entry.value;
      student();
      if(!result.pending||result.sheets.some(s=>!s.status))entry.until=0;
      return result;
    }catch(e){
      if(weeklyHeads.get(a)===entry)weeklyHeads.delete(a);
      throw e;
    }
  }
  // A return belongs to one immutable submission. Verify the next receipt
  // is still absent even if Today was loaded before another tab submitted.
  // A single mask covers all four document types; never request an answer,
  // a comment, a disclosure, or private teacher material.
  async function dailyItems(entry,today){
    const candidates=await Promise.all(entry.recent.map(async row=>{
      const {s,heads}=row;
      if(row.status===undefined)row.status=await summary(s,heads);
      const status=row.status;
      if(!status?.feedback||status.draft||!versionOK(status.version))return;
      const version=status.version,base=documents+'/'+root+'/'+W.key(s);
      return {s,version,base,submitted:Date.parse(status.received),
        result:base+'/returns/'+docKey(a.uid,version),draft:base+'/drafts/'+a.uid,
        next:version<10?base+'/versions/'+docKey(a.uid,version+1):null};
    }));
    student();
    const selected=candidates.filter(Boolean);
    if(!selected.length||weeklyHeads.get(a)!==entry)return [];
    const expected=new Set(selected.flatMap(r=>[r.base,r.result,r.draft,r.next].filter(Boolean)));
    const rows=await classRequest(a,':batchGet','POST',{
      documents:[...expected],mask:{fieldPaths:['questions','maxima','uid','version','marks','received']}
    });
    student();need(Array.isArray(rows));
    const found=new Map();
    for(const r of rows){
      const name=r.found?.name??r.missing;
      need(!!r.found!==!!r.missing&&expected.delete(name));
      if(r.found)found.set(name,r.found);
    }
    need(!expected.size);
    const gaps=[];
    for(const {s,version,base,submitted,result,draft,next} of selected){
      if(found.has(draft)||found.has(next)||!found.has(base)||!found.has(result))continue;
      const doc=found.get(result),stamp=Date.parse(received(doc));
      const returnedDay=Math.floor((stamp+28800000)/86400000);
      const submittedDay=Math.floor((submitted+28800000)/86400000);
      if(stamp<submitted||today<=returnedDay||today-returnedDay>7)continue;
      const f=found.get(base).fields,questions=read(f.questions);
      const integers=field=>read(field,'integerValue').map(value=>{
        need(typeof value==='string'&&/^(0|[1-9]\d?|100)$/.test(value));
        return Number(value);
      });
      const maxima=integers(f.maxima),marks=integers(doc.fields.marks);
      need(doc.fields.uid.stringValue===a.uid&&doc.fields.version.integerValue===String(version)&&
        questions.length>0&&questions.length<=8&&questions.every(q=>typeof q==='string'&&q.trim()&&q.length<=1800)&&
        maxima.length===questions.length&&maxima.every(n=>n>0)&&W.feedback({questions,maxima},{marks,comment:''}));
      questions.forEach((text,i)=>{
        if(marks[i]<maxima[i])gaps.push({text,max:maxima[i],week:s.week,number:i+1,submittedDay,returnedDay,stamp});
      });
    }
    const engine=window.WeeklyDaily;
    const links=await Promise.all(gaps.sort((x,y)=>y.stamp-x.stamp).map(async({text,max,week,number,submittedDay,returnedDay})=>{
      const key=await engine.identify(course,text);
      if(typeof key==='string'&&engine.supports(course,key)&&engine.expectedMarks(course,key)===max)
        return {key,week,number,submittedDay,returnedDay};
    }));
    return links.filter(Boolean);
  }
  async function dailyReview(today){
    student();
    if(!Number.isSafeInteger(today)||today<0||today>=3000000||!window.WeeklyDaily)return [];
    try{
      const agendaRequest=agenda(),entry=weeklyHeads.get(a);
      await agendaRequest;student();
      if(!entry||weeklyHeads.get(a)!==entry)return [];
      if(entry.daily?.today!==today)entry.daily={today,value:dailyItems(entry,today)};
      const items=await entry.daily.value;
      student();
      return weeklyHeads.get(a)===entry?items.map(row=>({...row})):[];
    }catch{
      student(); // A failed projection may not revive a signed-out session.
      return [];
    }
  }
  function changeTask(uid,t,fields,clock='received'){
    need(W.validTask(t)&&t.stamp);
    const w=write(taskPath(uid,t),fields,t.stamp);
    w.updateMask={fieldPaths:Object.keys(fields)};
    w.updateTransforms=[{fieldPath:clock,setToServerValue:'REQUEST_TIME'}];
    return w;
  }
  async function answerTask(t,r){
    student();need(W.validTask(t)&&t.state==='sent'&&W.validReply(r));
    const reply={answer:r.answer,working:r.working,help:r.help,stuck:r.stuck};
    const fields={state:str('answered'),answer:str(reply.answer),working:str(reply.working),
      help:str(reply.help),stuck:{booleanValue:reply.stuck}};
    try{
      const saved=await commitRows([changeTask(a.uid,t,fields)]);
      return {...t,state:'answered',reply,...saved};
    }catch(e){
      student();
      if([401,403].includes(e.status)||e.code==='invalid')throw e;
      // A lost receipt never justifies a second attempt. Compare all four
      // submitted fields against the owner's copy before claiming success.
      const doc=await one(taskPath(a.uid,t));
      if(doc){
        const current=readTask(doc,a.uid);
        if(current.prompt===t.prompt&&current.reply&&Object.keys(reply).every(k=>reply[k]===current.reply[k]))return current;
        if(current.stamp!==t.stamp)fail('conflict');
      }
      throw e;
    }
  }
  function owner(s,code){
    teacher();
    const uid=members.get(path(s))?.get(code);
    need(uid);return uid;
  }
  async function issue(s,code,v,stage,item){
    const uid=owner(s,code),baseline=v.checks.now;
    need(baseline&&baseline.outcome!=='unchecked'&&!v.checks[stage]&&W.delayed(stage)&&
      Date.now()>=W.dueAt(v,stage)&&Date.now()>=W.dueAt(baseline,stage));
    const question=baseline.question,version=v.version;
    const t={sheet:W.key(s),question,version,stage,prompt:item.prompt,state:'sent'};
    const c={stage,question,outcome:'unchecked'};
    if(item.variant)c.variant=item.variant;
    need(W.validTask(t)&&W.check(s,c));
    const common={uid:str(uid),version:num(version),stage:str(stage),question:num(question)};
    const observation={...common,outcome:str(c.outcome)};
    if(c.variant)observation.variant=str(c.variant);
    // The teacher-only record pins the recipe. No notes, variant, grade,
    // disclosure or solution are included in the student-facing document.
    const first=write(path(s)+'/checks/'+docKey(uid,version)+'_'+stage,observation);
    const second=write(taskPath(uid,t),{...common,sheet:str(t.sheet),prompt:str(t.prompt),state:str(t.state)});
    const {stamp,received,secondStamp}=await commitRows([first,second],true);
    return {check:{...c,stamp,received,first:received},task:{...t,received,stamp:secondStamp}};
  }
  async function closeTask(s,code,t){
    const uid=owner(s,code);need(t.sheet===W.key(s)&&t.state==='sent');
    const saved=await commitRows([changeTask(uid,t,{state:str('closed')})]);
    return {...t,...saved,state:'closed'};
  }
  async function shareSolution(s,code,t,solution,practice=''){
    const uid=owner(s,code);
    need(t.sheet===W.key(s)&&t.state==='answered'&&!t.solution&&W.validSolution(solution));
    need(practice===''||W.focusOK(course,practice));
    const fields={solution:str(solution)};
    if(practice)fields.practice=str(practice);
    const saved=await commitRows([changeTask(uid,t,fields,'shared')]);
    return {...t,stamp:saved.stamp,solution,...(practice?{practice}:{})};
  }

  // Read only the in-class observation on each latest receipt. A delayed
  // retest is a different measure, even if it was completed more recently.
  async function initialChecks(base,latest,count){
    try{
      const requested=new Map(Array.from(latest,([uid,n])=>
        [documents+'/'+base+'/checks/'+docKey(uid,n)+'_now',uid]));
      const rows=await classRequest(a,':batchGet','POST',{
        documents:[...requested.keys()],mask:{fieldPaths:['uid','version','stage','outcome','question']}
      });
      teacher();
      const observations=new Map();
      for(const row of rows){
        const name=row.found?.name||row.missing,uid=requested.get(name);
        need(requested.delete(name));
        if(!row.found)continue;
        const f=row.found.fields,outcome=f.outcome.stringValue,index=f.question.integerValue;
        need(f.uid.stringValue===uid&&Number(f.version.integerValue)===latest.get(uid)&&
          f.stage.stringValue==='now'&&/^[0-7]$/.test(index)&&Number(index)<count&&
          ['shown','support','unchecked'].includes(outcome));
        if(outcome!=='unchecked')observations.set(uid,outcome==='shown');
      }
      need(requested.size===0);
      return observations;
    }catch{
      // A failed read leaves the observation chart blank. Independent marks
      // and submission rates remain available. Never swallow a sign-out.
      teacher();return null;
    }
  }

  // A trend needs only the most recent receipt per learner and any marks
  // returned for that exact version. Leave the work and marking drafts out.
  async function scoreSeries(){
    teacher();
    const users=await many('members',['role','course','code','preview']);
    const roster=new Map();
    for(const m of users){
      const f=m.fields;
      if(f.preview?.booleanValue===true||f.role.stringValue!=='student'||(f.course?.stringValue??'g11')!==course)continue;
      const code=f.code.stringValue;
      need(/^CS-[A-Z0-9]{8}$/.test(code));roster.set(id(m),code);
    }
    const codes=[...roster.values()].sort();
    need(new Set(codes).size===codes.length);
    let sheets;
    try{
      const docs=await many(root,['title','week','year','open','due','maxima']);
      sheets=docs.map(d=>({...sheetHeader(d),field:d.fields.maxima})).sort(W.byWeek).slice(0,8).reverse();
    }catch{teacher();return {codes,weeks:null};}
    const weeks=await Promise.all(sheets.map(async({field,...s})=>{
      try{
        const maxima=read(field,'integerValue').map(Number);
        need(maxima.length>0&&maxima.length<=8&&maxima.every(n=>Number.isInteger(n)&&n>0&&n<=100));
        const base=root+'/'+W.key(s);
        const docs=await many(base+'/versions',['uid','version']);
        const latest=new Map();
        for(const d of docs){
          const uid=d.fields.uid.stringValue,n=Number(d.fields.version.integerValue);
          if(!roster.has(uid))continue;
          need(versionOK(n)&&id(d)===docKey(uid,n));
          latest.set(uid,Math.max(n,latest.get(uid)||0));
        }
        // No responses means no marks to read. A newer ungraded submission
        // must never inherit a published mark on an earlier version.
        const [rows,checks]=latest.size?await Promise.all([
          many(base+'/returns',['uid','version','marks']),initialChecks(base,latest,maxima.length)
        ]):[[],new Map()];
        const published=new Map(rows.map(d=>[id(d),d]));
        // Count a question at most once per roster member. Keep individual
        // item marks inside this read, including when a newer return is due.
        const below=maxima.map(()=>0);
        const received=Array.from(latest,([uid,version])=>{
          const f=published.get(docKey(uid,version))?.fields;
          let mark=null;
          if(f){
            need(f.uid.stringValue===uid&&Number(f.version.integerValue)===version);
            const marks=read(f.marks,'integerValue').map(value=>{
              need(typeof value==='string'&&/^\d+$/.test(value));
              return Number(value);
            });
            need(marks.length===maxima.length&&marks.every((m,i)=>Number.isInteger(m)&&m>=0&&m<=maxima[i]));
            marks.forEach((m,i)=>{if(m<maxima[i])below[i]++;});
            mark=marks.reduce((a,b)=>a+b,0);
          }
          return {code:roster.get(uid),version,mark,demonstrated:checks?.get(uid)??null};
        });
        return {...s,total:W.total({maxima}),maxima,received,checksUnavailable:checks===null,
          sharedBelow:below.map(n=>n>=2?n:null)};
      }catch{
        // A single unavailable week is a gap in the chart, never a zero.
        teacher();return {...s,unavailable:true};
      }
    }));
    teacher();return {codes,weeks};
  }

  async function roster(s,summaryOnly=false){
    teacher();
    const base=path(s);
    // A period report does not need source code, comments, prompts, pupil
    // codes or retest replies. Mask those fields at the Firestore request.
    const [users,prompts,docs,returns,checks,assigned]=await Promise.all([
      // Test submissions can be opened for marking, never in period reports.
      many('members',summaryOnly?['role','course']:['role','course','code','preview'],summaryOnly),
      summaryOnly?null:one(base+'/private/prompts'),
      many(base+'/versions',summaryOnly?['uid','version','received','help','process']:[]),
      many(base+'/returns',summaryOnly?['uid','version','marks']:[]),many(base+'/checks'),
      summaryOnly?[]:tasks('sheet',W.key(s))]);
    teacher();
    const cards=summaryOnly?null:read(prompts.fields.cards);
    if(!summaryOnly)need(W.validPrompts(s,cards));
    const students=new Map(),lookup=new Map();
    for(const m of users){
      const f=m.fields;
      if(f.role.stringValue!=='student'||(f.course?.stringValue??'g11')!==course)continue;
      if(summaryOnly){students.set(id(m),{versions:[]});continue;}
      const code=f.code.stringValue;
      need(/^CS-[A-F0-9]{8}$/.test(code)&&!lookup.has(code));
      students.set(id(m),{code,preview:f.preview?.booleanValue===true,versions:[]});lookup.set(code,id(m));
    }
    const deliveries=new Map(assigned.map(d=>[id(d),d]));
    const results=new Map(returns.map(d=>[id(d),d])),notes=new Map(checks.map(d=>[id(d),d]));
    for(const d of docs){
      const uid=d.fields.uid.stringValue,row=students.get(uid),n=Number(d.fields.version.integerValue);
      if(!row)continue;
      const v=parseCopy(s,d,uid,n,false,summaryOnly);
      v.feedback=parseReturn(s,results.get(id(d)),uid,n,summaryOnly);
      v.checks={};v.tasks={};
      for(const stage of Object.keys(W.stages)){
        const check=notes.get(id(d)+'_'+stage);
        if(!check)continue;
        const f=check.fields;
        const item={stage,question:Number(f.question.integerValue),outcome:f.outcome.stringValue,
          received:received(check),stamp:check.updateTime};
        // A correction changes the update timestamp but cannot extend the
        // elapsed interval for a delayed check that was recorded early.
        item.first=check.createTime||item.received;
        if(f.focus)item.focus=f.focus.stringValue;
        if(f.variant)item.variant=f.variant.stringValue;
        need(f.uid.stringValue===uid&&Number(f.version.integerValue)===n&&f.stage.stringValue===stage&&W.check(s,item)&&(summaryOnly||cards[item.question]));
        v.checks[stage]=item;
        const sent=deliveries.get(W.key(s)+'_'+id(check));
        if(sent){
          const t=readTask(sent,uid);
          need(t.question===item.question&&t.sheet===W.key(s)&&t.stage===stage&&t.version===n);
          v.tasks[stage]=t;
        }
      }
      row.versions.push(v);
    }
    for(const row of students.values())row.versions.sort((x,y)=>x.version-y.version);
    if(summaryOnly)return window.WeeklyReport.summarise(s,[...students.values()]);
    members.set(base,lookup);
    return {cards,students:[...students.values()].sort((x,y)=>x.code.localeCompare(y.code))};
  }
  async function review(s,code,n,data,stamp,check){
    teacher();const base=path(s),uid=members.get(base)?.get(code);
    need(uid&&versionOK(n)&&(check?W.check(s,data):W.feedback(s,data)));
    const target=base+(check?'/checks/':'/returns/')+docKey(uid,n)+(check?'_'+data.stage:'');
    const fields=check?{stage:str(data.stage),question:num(data.question),outcome:str(data.outcome)}:
      {marks:{arrayValue:{values:data.marks.map(num)}},comment:str(data.comment)};
    if(check&&data.focus)fields.focus=str(data.focus);
    if(check&&data.variant)fields.variant=str(data.variant);
    return commitRows([write(target,{uid:str(uid),version:num(n),...fields},stamp)]);
  }
  return Object.freeze({sheets,sheet,publish,collect,work,roster,scoreSeries,inbox,assigned,agenda,summary,dailyReview,issue,answerTask,closeTask,shareSolution,
    report:s=>roster(s,true),
    save:(s,n,answers,stamp)=>put(s,n,answers,stamp),
    submit:(s,n,answers,stamp,help,process)=>put(s,n,answers,stamp,help??null,process),
    returnWork:(s,code,n,data,stamp)=>review(s,code,n,data,stamp,false),
    assess:(s,code,n,data,stamp)=>review(s,code,n,data,stamp,true)});
}
