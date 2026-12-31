'use strict';

// Private receipts are kept apart from the adapted practice reader. The class
// dashboard owns authentication and polling. It pauses while a review is open.
(() => {
  const cloud=window.ClassCloud;
  if(!cloud?.readPapers || !cloud.paperQuestions)return;
  const el=id=>document.getElementById(id);
  const dashboard=el('dashboard'),panel=el('teacher-papers'),accounts=el('paper-accounts');
  const review=el('paper-review'),view=el('paper-view'),caption=el('paper-caption');
  const preview=el('paper-preview');
  const batch=el('paper-return-ready');
  const status=el('paper-status'),waiting=el('paper-waiting'),count=el('paper-count');
  const buttonProfiles=new WeakMap();
  let epoch=0,request=0,markRevision=0,pack=null,selected=null,rows=new Map();
  const insights=cloud.paperMaxima && typeof createPaperInsights==='function'?
    createPaperInsights({host:el('paper-insights'),cloud,add,preview:previewResult}):null;
  const marking=typeof cloud.savePaperMarks==='function' && typeof createPaperMarking==='function'
    ? createPaperMarking({cloud,add,expired,load:()=>load(),changed:markLabels,committed,versionsFor:code=>rows.get(code)}) : null;
  const modes=marking&&typeof createPaperGroup==='function'?el('paper-modes'):null;
  let group=null,rosterSize=0,trendRoster=null;
  let returning=false;
  const readyMarks=()=>marking?[...rows.keys()].map(marking.readyToReturn).filter(Boolean):[];
  if(batch&&marking)batch.onclick=async()=>{
    if(returning||dashboard.hidden)return;
    returning=true;
    markLabels();
    try{
      if(!await load())return;
      const candidates=readyMarks();
      if(!candidates.length||!window.confirm('Return marks for '+candidates.length+' saved submissions?\n\n'+
          candidates.map(r=>r.code+' · v'+r.version+' · '+r.total+'/52').join('\n')))return;
      let done=0;
      const failed=[];
      for(let i=0;i<candidates.length;i+=3){
        if(dashboard.hidden||panel.hidden)break;
        const group=candidates.slice(i,i+3);
        const results=await Promise.allSettled(group.map(marking.returnReady));
        results.forEach((result,j)=>{
          if(result.status==='fulfilled'&&result.value===true)done++;
          else failed.push(group[j].code);
        });
      }
      if(!dashboard.hidden&&!panel.hidden)status.textContent='Returned '+done+' of '+candidates.length+
        (failed.length?'. Check '+failed.join(', ')+' before retrying.':'.');
    }finally{returning=false;markLabels();}
  };

  function setMode(byQuestion){
    if(!modes)return;
    modes.hidden=!rows.size;
    accounts.hidden=byQuestion;
    panel.classList.toggle('by-question',byQuestion);
    el('paper-by-question').setAttribute('aria-pressed',String(byQuestion));
    el('paper-by-student').setAttribute('aria-pressed',String(!byQuestion));
  }
  if(modes){
    el('paper-by-student').onclick=()=>{
      if(selected?.group){close();el('paper-by-student').focus();}
    };
    el('paper-by-question').onclick=()=>{
      if(!rows.size||selected?.group)return;
      const order=[...rows].filter(([,history])=>!history.at(-1).feedback).map(([code])=>code);
      // Labels are temporary and do not follow the order of the account list.
      for(let i=order.length-1;i>0;i--){
        const j=Math.floor(Math.random()*(i+1));
        [order[i],order[j]]=[order[j],order[i]];
      }
      open(null,el('paper-by-question'),{group:true,order,question:selected?.question});
    };
  }

  function committed(code,saved){
    markRevision++;
    const v=rows.get(code)?.[saved.version-1];
    if(v){
      Object.assign(v,saved);
      totals();
      if(selected?.code===code && selected.index>=saved.version)marking.sync(rows);
      insights?.render(rows);
    }
  }

  function add(parent,tag,text){
    const n=document.createElement(tag);
    if(text!==undefined)n.textContent=text;
    parent.append(n);
    return n;
  }
  function close(){
    group=null;
    setMode(false);
    marking?.detach();
    request++;pack=selected=null;
    view.replaceChildren();caption.textContent='';
    review.hidden=true;review.open=false;
    preview.setAttribute('aria-pressed','false');
    for(const b of accounts.children)b.setAttribute('aria-pressed','false');
  }
  function reset(){
    marking?.reset();
    insights?.reset();
    window.WeekOneReceipts?.render(el('paper-deadlines'),'g11',null);
    epoch++;rows.clear();rosterSize=0;trendRoster=null;close();accounts.replaceChildren();
    status.textContent=waiting.textContent=count.textContent='';status.className='';
    panel.hidden=true;
    if(batch)batch.hidden=true;
  }
  function expired(err){
    if(err?.status===403){
      reset();panel.hidden=false;status.textContent='Access to original papers is unavailable.';return true;
    }
    if(err?.status===401||['Signed out','Please sign in again.','Sign in as a teacher.'].includes(err?.message)){
      el('sign-out').click();return true;
    }
    return false;
  }
  const validDate=value=>typeof value==='string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,9})?Z$/.test(value)
    && Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0,19)===value.slice(0,19);
  const questionId=id=>/^9618_[msw]\d\d_1[123]_q[1-9]\d?$/.test(id);
  function validHistory(versions){
    if(!Array.isArray(versions)||!versions.length||versions.length>10)return false;
    return versions.every((v,i)=>{
      if(v?.version!==i+1 || !validDate(v.received) || !validDate(v.submitted)
          || !v.answers || typeof v.answers!=='object' || Array.isArray(v.answers))return false;
      const ids=Object.keys(v.answers);
      return ids.length>0 && ids.length<=12 && ids.every(id=>questionId(id) &&
        Object.hasOwn(versions[0].answers,id) && typeof v.answers[id]==='string' && v.answers[id].length<=4000)
        && ids.length===Object.keys(versions[0].answers).length;
    });
  }
  function snapshot({roster,homework}){
    if(!Array.isArray(roster)||!roster.every(code=>typeof code==='string' && /^CS-[A-Z0-9]{8}$/.test(code))
        || new Set(roster).size!==roster.length || !Array.isArray(homework))throw Error();
    const groups=new Map();
    for(const row of homework){
      const code=row?.profile;
      if(roster.includes(code))groups.set(code,!groups.has(code)&&validHistory(row.versions)?row.versions:null);
    }
    const ready=new Map([...groups].filter(([,v])=>v));
    const missing=roster.filter(code=>!groups.has(code));
    const invalid=roster.filter(code=>groups.get(code)===null);
    return {ready,missing,invalid,total:roster.length};
  }
  function totals(){
    const pending=[...rows.values()].filter(history=>!history.at(-1).feedback).length;
    count.className=pending?'badge needs':'badge';
    count.textContent=rows.size+' of '+rosterSize+' submitted'+(rows.size?' · '+pending+' to mark':'');
  }
  function present({ready,missing,invalid,total}){
    rows=ready;
    trendRoster=invalid.length?null:[...ready.keys(),...missing];
    rosterSize=total;
    window.WeekOneReceipts?.render(el('paper-deadlines'),'g11',[
      ...Array.from(ready,([code,versions])=>({code,versions})),
      ...missing.map(code=>({code,versions:[]})),...invalid.map(code=>({code,versions:null}))
    ]);
    marking?.sync(rows);
    insights?.render(rows);
    totals();
    waiting.textContent=missing.length?'Waiting · '+missing.join(' · '):'';
    waiting.hidden=!missing.length;
    status.className=invalid.length?'wrong':'';
    status.textContent=invalid.length?'Check submission history · '+invalid.join(' · '):
      ready.size?'Latest submissions · Shanghai time':'No submissions yet.';
    accounts.replaceChildren();
    for(const [code,versions] of [...rows].sort((a,b)=>Date.parse(b[1].at(-1).received)-Date.parse(a[1].at(-1).received))){
      const latest=versions.at(-1);
      const b=add(accounts,'button');
      b.type='button';b.setAttribute('aria-controls',review.id);
      b.setAttribute('aria-pressed',String(selected?.code===code));
      buttonProfiles.set(b,code);
      const label=add(b,'strong',code);
      window.TeacherAliases?.mark(label,code);
      add(b,'span','v'+latest.version);
      add(b,'small','Received '+Reader.time(latest.received));
      if(marking)add(b,'small').className='paper-ready';
      b.onclick=()=>open(code,b);
    }
    if(selected?.code){
      if(!rows.get(selected.code)?.[selected.index])close();
      else versionsMenu();
    }
    if(selected?.group){
      if(!rows.size)close();
      else{
        // Do not renumber existing labels on a manual class refresh.
        for(const [code,history] of rows)if(!history.at(-1).feedback&&!selected.order.includes(code))selected.order.push(code);
        if(pack?.length)show();
      }
    }
    setMode(!!selected?.group);
    markLabels();
  }
  async function load(applicable=()=>true){
    const ticket=++epoch,started=markRevision;
    panel.hidden=false;
    if(!count.textContent)status.textContent='Checking submissions…';
    try{
      const data=await cloud.readPapers();
      if(ticket!==epoch||dashboard.hidden||!applicable())return false;
      // A read started before a successful write can still return old marks.
      if(started!==markRevision)return load(applicable);
      present(snapshot(data));
      return true;
    }catch(err){
      if(ticket!==epoch||dashboard.hidden||expired(err)||!applicable())return false;
      trendRoster=null;
      status.className='wrong';
      window.WeekOneReceipts?.render(el('paper-deadlines'),'g11',null);
      status.textContent=(count.textContent?'Showing the previous receipts. ':'')+'Could not check original papers. Use Refresh class to retry.';
      return false;
    }
  }

  function versionsMenu(){
    const versions=rows.get(selected.code),menu=el('paper-version');
    menu.replaceChildren();
    for(const v of [...versions].reverse()){
      add(menu,'option','Version '+v.version+(v===versions.at(-1)?' · Latest':'')).value=String(v.version-1);
    }
    menu.value=String(selected.index);
    el('paper-newer').textContent=selected.index<versions.length-1?'Viewing an earlier version.':'';
    markLabels();
  }
  function markLabels(){
    if(!marking)return;
    if(batch){
      const ready=readyMarks().length;
      batch.hidden=!ready&&!returning;
      batch.disabled=returning;
      batch.textContent=returning?'Returning marks…':'Return ready marks ('+ready+')';
    }
    group?.refresh();
    for(const b of accounts.children){
      const code=buttonProfiles.get(b),versions=rows.get(code),latest=versions.at(-1);
      b.children[1].textContent='v'+latest.version+(marking.label(code,latest)||' · To mark');
      const work=marking.completion(code,latest);
      b.children[3].textContent=!work?'':work.count===8?'Ready for review · '+work.total+'/52':work.count+' of 8 marked';
      b.children[3].hidden=!work;
      const pending=versions.slice(0,-1).filter(v=>marking.pending(code,v)).map(v=>'v'+v.version);
      b.children[2].textContent=pending.length?'Unsaved · '+pending.join(', '):'Received '+Reader.time(latest.received);
    }
    if(!selected?.code)return;
    const versions=rows.get(selected.code);
    for(const option of el('paper-version').children){
      const v=versions[Number(option.value)];
      option.textContent='Version '+v.version+(v===versions.at(-1)?' · Latest':'')+marking.label(selected.code,v);
    }
  }
  preview.onclick=()=>{if(selected && !selected.code)review.open=false;else open(null,preview);};
  function previewResult(question,trigger){
    const receipt=selected?.code?selected:selected?.receipt;
    open(null,preview,{code:null,receipt,question,trigger});
  }
  function open(code,button,prior){
    const receipt=selected?.code?selected:null;
    close();
    selected=prior || (code?{code,index:rows.get(code).length-1}:{code:null,receipt,question:receipt?.question});
    setMode(!!selected.group);
    button.setAttribute('aria-pressed','true');
    review.hidden=false;review.open=true;
    caption.textContent=selected.group?'Latest answers · Close review':code?code+' · Close review':'Original questions · Close preview';
    view.className=selected.group?'paper-group':code?'':'preview';
    const tools=add(view,'div');tools.className='paper-tools';
    if(code){
      const version=add(add(tools,'label','Submission'),'select');version.id='paper-version';
      add(view,'strong').id='paper-newer';
      add(view,'p').id='paper-times';
      versionsMenu();
      version.onchange=()=>{selected.index=Number(version.value);versionsMenu();show();};
    }
    const question=add(add(tools,'label','Question'),'select');question.id='paper-question';
    if(selected.group)add(tools,'div').id='paper-group-progress';
    if(selected.group)add(view,'div').id='paper-group-actions';
    const compare=add(view,'div');compare.className='paper-compare';
    if(selected.group){
      const original=add(compare,'details');original.id='paper-group-original';
      original.open=window.matchMedia('(min-width: 801px)').matches;
      add(original,'summary','Original question');
      add(original,'div').id='paper-image';
      add(compare,'div').id='paper-group-list';
    }else if(code&&marking){
      compare.className+=' paper-mark-workspace';
      const reference=add(compare,'section');reference.className='paper-reference-column';
      add(reference,'div').id='paper-scheme-reference';
      const original=add(reference,'details');original.className='paper-original-reference';
      add(original,'summary','Original question');
      add(original,'div').id='paper-image';
    }else add(compare,'div').id='paper-image';
    if(code){
      const response=add(compare,'div');response.className='paper-response';
      add(response,'h3','Student answer');
      add(response,'p').id='paper-answer';
      if(marking)add(response,'div').id='paper-marking';
    }
    question.onchange=()=>{selected.question=question.value;show();};
    questions();
    caption.focus({preventScroll:true});
    if(!selected.group)review.scrollIntoView({block:'start'});
  }
  function show(imagesOnly=false){
    const id=el('paper-question').value;
    group=null;
    if(selected.group){
      for(const key of ['paper-group-progress','paper-group-actions','paper-group-list'])el(key).replaceChildren();
    }
    if(!imagesOnly)marking?.detach();
    if(!imagesOnly)el('paper-scheme-reference')?.replaceChildren();
    if(selected.code&&!imagesOnly){
      const v=rows.get(selected.code)[selected.index];
      el('paper-times').textContent='Received '+Reader.time(v.received)+' · Device '+Reader.time(v.submitted)+' · Shanghai';
      const answer=v.answers[id];
      el('paper-answer').textContent=answer?.trim()?answer:'No answer submitted.';
      el('paper-answer').scrollTop=0;
      const questions=pack?.length?pack:Object.entries(cloud.paperMaxima||{}).map(([id,marks])=>({id,marks}));
      if(questions.length===8&&marking){
        marking.open(el('paper-marking'),selected.code,v,questions,id,next=>{
          const menu=el('paper-question');
          menu.value=next;menu.onchange();
          review.scrollIntoView({block:'start'});
          el('paper-mark')?.focus({preventScroll:true});
        },el('paper-scheme-reference'));
      }
    }
    const host=el('paper-image');
    host.replaceChildren();
    const question=pack?.find(q=>q.id===id);
    if(!question){
      host.textContent=pack?'Original question unavailable.':'Loading original question…';
      if(selected.group)el('paper-group-original').open=true;
      if(pack){
        const again=add(host,'button','Retry images');again.type='button';again.onclick=questions;
      }
      return;
    }
    if(id==='9618_s26_13_q6'){
      add(host,'p','In (a), count L1–L4 and R1–R6 from the top of each column. In (d), box 1 is the top option.');
    }
    const zoom=add(host,'button','Enlarge question');
    zoom.type='button';zoom.setAttribute('aria-pressed','false');
    const pages=add(host,'div');pages.className='paper-pages';pages.tabIndex=0;
    pages.setAttribute('role','region');pages.setAttribute('aria-label','Original question');
    zoom.onclick=()=>{
      const large=pages.classList.toggle('large');
      zoom.textContent=large?'Fit question':'Enlarge question';
      zoom.setAttribute('aria-pressed',String(large));
    };
    question.images.forEach((src,i)=>{
      const image=add(pages,'img');
      image.alt='Original '+id+' · Page '+(i+1);
      image.onerror=()=>{image.replaceWith(document.createTextNode('This page could not be displayed.'));};
      image.src=src;
    });
    if(selected.group){
      const session=selected;
      const current=rows;
      const token=++request;
      group=createPaperGroup({add,marking,pack,id,rows,order:session.order,maxima:cloud.paperMaxima,
        active:()=>selected===session&&current===rows&&token===request&&!dashboard.hidden&&review.open,
        goToPaper:code=>{
          const button=[...accounts.children].find(b=>buttonProfiles.get(b)===code);
          if(button)open(code,button,{code,index:rows.get(code).length-1,question:id});
        }});
    }
  }
  function validImage(url){
    if(typeof url!=='string')return false;
    if(url.startsWith('data:image/webp;base64,')){
      try{return cloud.losslessImage?.(url)?.blob?.type==='image/webp';}catch{return false;}
    }
    return url.length<2800000&&/^data:image\/png;base64,iVBORw0KGgo[A-Za-z0-9+/]+=*$/.test(url);
  }
  async function questions(){
    const ticket=++request;
    const menu=el('paper-question'),ids=selected.code?Object.keys(rows.get(selected.code)[0].answers):[];
    function options(items){
      menu.replaceChildren();
      menu.disabled=!items.length;
      for(const {id,marks} of items){
        const [,series,paper,no]=id.split('_');
        const label='9618/'+paper+' · '+series.toUpperCase()+' · '+no.toUpperCase();
        const title=selected.group?(menu.children.length+1)+' / '+items.length+' · '+series.toUpperCase()+
          '/'+paper+' '+no.toUpperCase():'Item '+(menu.children.length+1)+' · '+label;
        add(menu,'option',title+(marks?' · '+marks+(marks===1?' mark':' marks'):'')).value=id;
      }
      // Only choose a starting question when opening a revision from the
      // class list. A manual selection or return from preview takes priority.
      if(selected.code && !selected.question && marking){
        const v=rows.get(selected.code)[selected.index];
        const maxima=pack?.length?pack:Object.entries(cloud.paperMaxima||{}).map(([id,marks])=>({id,marks}));
        if(maxima.length===8)selected.question=marking.firstChange(selected.code,v,maxima);
      }
      if(items.some(q=>q.id===selected.question))menu.value=selected.question;
      if(selected.group&&pack?.length)selected.question=menu.value;
      show();
    }
    pack=null;
    if(selected.group){
      menu.disabled=true;
      el('paper-group-list').textContent='Loading original questions…';
    }else {
      // Firestore map keys need not follow the assignment order.
      const order=Object.keys(cloud.paperMaxima||{});
      if(ids.every(id=>order.includes(id)))ids.sort((a,b)=>order.indexOf(a)-order.indexOf(b));
      options(ids.map(id=>({id})));
    }
    try{
      const data=await cloud.paperQuestions();
      if(ticket!==request||dashboard.hidden)return;
      const items=data?.items;
      if(data?.format!=='cs-paper-pack-v1'||!Array.isArray(items)||items.length!==(ids.length||8) ||
          new Set(items.map(q=>q.id)).size!==items.length ||
          !items.every(q=>(ids.length?ids.includes(q.id):questionId(q.id)) && Number.isInteger(q.marks) && q.marks>0 && q.marks<=100 &&
            Array.isArray(q.images) && q.images.length && q.images.length<=12 &&
            q.images.every(validImage)))throw Error();
      pack=items;
    }catch(err){
      if(ticket!==request||dashboard.hidden||expired(err))return;
      pack=[];
    }
    if(selected.code&&Object.keys(cloud.paperMaxima||{}).length===8){
      for(const option of menu.children){
        const q=pack.find(item=>item.id===option.value);
        if(q)option.textContent=option.textContent.replace(/ · \d+ marks?$/,'')+' · '+q.marks+(q.marks===1?' mark':' marks');
      }
      return show(true);
    }
    options(pack.length?pack:ids.map(id=>({id})));
  }
  review.ontoggle=()=>{
    if(!review.open && selected){
      const prior=selected.receipt;
      if(prior && rows.get(prior.code)?.[prior.index]){
        const button=[...accounts.children].find(b=>buttonProfiles.get(b)===prior.code);
        if(button)return open(prior.code,button,prior);
      }
      const active=selected.group?el('paper-by-question'):selected.code?accounts.querySelector('[aria-pressed=true]'):
        selected.trigger?.isConnected?selected.trigger:preview;
      close();active?.focus();
    }
  };

  // Status text also changes on focus and selection. Fetch only from an
  // explicit class read so a pause message cannot itself trigger a read.
  function trend(){
    return trendRoster&&trendRoster.map(code=>{
      const v=rows.get(code)?.at(-1);
      const marks=v?.feedback?Object.fromEntries(Object.entries(v.feedback.items).map(([k,item])=>[k,item.mark])):null;
      return {code,version:v?.version||0,marks};
    });
  }
  window.PaperTeacher=Object.freeze({refresh:load,reset,trend,editing:()=>!!marking?.unsaved()});
  el('sign-out').addEventListener('click',e=>{
    if(e?.isTrusted && marking?.unsaved() && !window.confirm('Sign out and discard unsaved marks?')){
      e.preventDefault();e.stopImmediatePropagation();return;
    }
  },true);
  window.addEventListener('pagehide',reset);
})();
