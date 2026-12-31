'use strict';
// Only a deliberate confirmation can POST. Opening, resuming and live updates only read.
window.TimedFeedback=(()=>{
  let current;
  const live=v=>current===v&&v.host.isConnected&&!leaving&&role==='student';
  function add(parent,tag,cls='',text){
    const n=document.createElement(tag);
    if(cls)n.className=cls;
    if(text!=null)n.textContent=text;
    parent.append(n);return n;
  }
  function button(parent,label,fn,primary=false){
    const b=add(parent,'button',primary?'tf-primary':'tf-link',label);
    b.type='button';b.onclick=fn;return b;
  }
  function mount(host,paper,item){
    current?.dispose();
    if(!host||!['submitted','expired'].includes(paper.status))return;
    const owner=host.closest('dialog');
    // Retain question references only. Answers are already sealed on the server.
    const questions=(Array.isArray(paper.items)?paper.items:[]).filter(q=>q&&typeof q==='object').map(q=>({id:q.question_id,max:q.max_marks,answered:typeof q.answer==='string'&&!!q.answer.trim()}));
    const v=current={
      host,questions,question:item.question_id,marks:paper.marks,
      url:'/v1/timed/'+encodeURIComponent(paper.id)+'/results',sequence:0,
      answered:questions.filter(q=>q.answered),loading:false,posting:false
    };
    const watch=new MutationObserver(()=>{if(!host.isConnected)v.dispose();});
    v.dispose=()=>{
      watch.disconnect();owner?.removeEventListener('close',v.dispose);
      if(current===v)current=null;
    };
    if(owner){
      watch.observe(owner,{childList:true});
      owner.addEventListener('close',v.dispose);
    }
    host.replaceChildren();
    v.body=add(host,'div','tf-body');
    v.status=add(host,'p','tf-status');v.status.setAttribute('role','status');
    if(!v.answered.length){
      score(v.body,'Blank answer',0,item.max_marks);
      add(v.body,'p','tf-small','There are no answers to mark. Blank questions score zero.');
      return;
    }
    v.status.textContent='Checking marks…';
    refresh();
  }
  function score(host,label,n,max,cls=''){
    const row=add(host,'div','tf-score '+cls);
    add(row,'span','',label);add(row,'strong','',n+' / '+max);
  }
  function choose(v,mode){
    if(!live(v)||v.posting)return;
    // Remember the local step so a background refresh that finds no
    // server mode yet restores it instead of resetting consent/focus.
    if(mode==='ai'&&!v.ai)mode='choose'; // never clear into a blank panel
    v.choosing=mode||null;
    if(!mode)v.consent=false;
    const body=v.body;
    const hadFocus=body.contains(document.activeElement);
    body.replaceChildren();
    const length=v.answered.length;
    const count=length+' answer'+(length===1?'':'s');
    const blank=v.questions.length-length;
    if(!mode){
      const row=add(body,'div','tf-actions');
      add(row,'strong','',count+(blank?' · '+blank+' blank':''));
      button(row,'Request marks',()=>choose(v,v.ai?'choose':'teacher'),true);
      if(blank)add(body,'p','tf-small','Blank questions score zero.');
      if(hadFocus)body.querySelector('button')?.focus({preventScroll:true});
      return;
    }
    if(mode==='choose'){
      add(body,'strong','','Who should mark this paper?');
      add(body,'p','tf-small','One choice applies to all '+count+'.');
      const row=add(body,'div','tf-actions');
      button(row,'Teacher',()=>choose(v,'teacher'),true);
      button(row,'AI practice marks',()=>choose(v,'ai'));
      button(row,'Cancel',()=>choose(v));
      if(hadFocus)body.querySelector('button')?.focus({preventScroll:true});
      return;
    }
    const ai=mode==='ai';
    if(ai&&!v.ai)return;
    let consent;
    add(body,'strong','',ai?'AI practice marking':'Send '+count+' to your teacher?');
    if(ai){
      add(body,'p','tf-small','OpenAI will receive all '+count+' in de-identified form, with the questions and marking criteria. This uses the school’s AI budget.');
      const label=add(body,'label','tf-consent');
      consent=add(label,'input');consent.type='checkbox';consent.checked=!!v.consent;
      add(label,'span','','I checked that my answers contain no personal details and agree to send them to OpenAI.');
    }else{
      add(body,'p','tf-small','Your teacher will see all answered questions. This request uses no external AI service.');
    }
    const row=add(body,'div','tf-actions');
    const send=button(row,ai?'Send to OpenAI':'Send to teacher',()=>{
      if(!ai||(v.ai&&consent.checked))request(v,mode);
    },true);
    if(ai){send.disabled=!consent.checked;consent.onchange=()=>{v.consent=consent.checked;send.disabled=!consent.checked;};}
    button(row,'Cancel',()=>choose(v));
    // In AI mode the first button is the disabled Send; focusing it is a
    // no-op and focus falls to body. Land on the first enabled control
    // (the consent checkbox in AI mode).
    if(hadFocus)body.querySelector('input,button:not(:disabled)')?.focus({preventScroll:true});
  }
  function results(v,data){
    const signature=JSON.stringify(data);
    if(signature===v.signature)return;
    v.signature=signature;
    const body=v.body;
    // A malformed success payload must not clear the consent/choice UI
    // the student is looking at; offer a retry instead.
    if(!data||typeof data!=='object'||Array.isArray(data)){
      v.signature=null;
      v.status.replaceChildren();
      v.status.append('Marks are unavailable. ');
      button(v.status,'Check status',refresh);
      return;
    }
    if(!data.mode){
      v.ai=data.ai_available===true;
      if(v.choosing==='ai'&&!v.ai){v.choosing='choose';v.consent=false;}
      choose(v,v.choosing||undefined);return;
    }
    const items=Array.isArray(data.items)?data.items.filter(r=>r&&typeof r==='object'):[];
    const rows=new Map(items.map(r=>[r.question_id,r]));
    const valid=(q,r)=>r&&r.max_marks===q.max&&Number.isInteger(r.score)&&r.score>=0&&r.score<=q.max;
    const graded=v.answered.filter(q=>valid(q,rows.get(q.id)));
    const total=graded.reduce((sum,q)=>sum+rows.get(q.id).score,0);
    const complete=graded.length===v.answered.length&&graded.length===items.length&&
      data.score===total&&data.marks===v.marks;
    const q=v.questions.find(q=>q.id===v.question);if(!q){body.replaceChildren();add(body,'p','tf-message','Waiting for this question’s mark.');return;}
    const r=rows.get(q.id);
    const expanded=body.querySelector('details')?.open;
    const summaryFocus=body.contains(document.activeElement)&&document.activeElement.tagName==='SUMMARY';
    body.replaceChildren();
    if(complete)score(body,'Practice total',data.score,data.marks,'tf-total');
    else add(body,'p','tf-small',graded.length+' of '+v.answered.length+' answers marked · '+(data.mode==='ai'?'AI practice':'Teacher review'));
    if(!q.answered){
      score(body,'Blank answer',0,q.max);return;
    }
    if(!valid(q,r)){
      add(body,'p','tf-message',typeof r?.status==='string'&&r.status?r.status:'Waiting for this question’s mark.');return;
    }
    score(body,r.source==='teacher'?'Teacher mark':'AI practice mark',r.score,q.max);
    if(typeof r.feedback==='string'&&r.feedback)add(body,'p','tf-message',r.feedback);
    const points=(Array.isArray(r.points)?r.points:[])
      .filter(p=>p&&typeof p==='object'&&typeof p.part==='string'&&Number.isFinite(p.awarded))
      .slice(0,20);
    if(!points.length)return;
    const details=add(body,'details','tf-points');details.open=expanded??false;
    const summary=add(details,'summary','','Mark breakdown');
    if(summaryFocus)summary.focus({preventScroll:true});
    for(const p of points){
      const line=add(details,'div','tf-point');
      const cap=Number.isInteger(p.max_marks)?' / '+p.max_marks:' mark'+(p.awarded===1?'':'s');
      add(line,'strong','',p.part+' · '+p.awarded+cap);
      if(typeof p.feedback==='string'&&p.feedback)add(line,'p','tf-message',p.feedback);
    }
  }
  async function request(v,mode){
    if(!live(v)||v.posting)return;
    const sequence=++v.sequence;
    v.loading=true;v.posting=!!mode;
    const hadFocus=!!mode&&v.body.contains(document.activeElement);
    if(mode){
      for(const n of v.body.querySelectorAll('button,input'))n.disabled=true;
      v.status.textContent='Requesting marks…';
    }
    try{
      const data=mode?await api(v.url,'POST',{mode}):await api(v.url);
      if(!live(v)||sequence!==v.sequence)return;
      v.posting=false;v.status.replaceChildren();
      results(v,data);
    }catch(e){
      if(!live(v)||sequence!==v.sequence)return;
      v.posting=false;
      v.signature=null;
      if(mode){
        if(mode==='ai'&&(e.status===403||e.status===422)){
          v.ai=false;choose(v);
          if(hadFocus&&document.activeElement===document.body)
            v.body.querySelector('button:not([disabled])')?.focus({preventScroll:true});
          v.status.textContent=e.status===422?'The privacy check stopped this request. You can ask your teacher instead.':
            'AI marking is unavailable. You can ask your teacher instead.';
          return;
        }
        v.body.replaceChildren();
      }
      v.status.textContent=mode?'Could not confirm the request. ':'Marks are unavailable. ';
      const check=button(v.status,'Check status',refresh);
      if(hadFocus&&document.activeElement===document.body)check.focus({preventScroll:true});
    }finally{
      if(sequence===v.sequence){
        v.loading=false;
        if(v.again){v.again=false;refresh();}
      }
    }
  }
  function refresh(){
    const v=current;
    if(!v||!live(v)||!v.answered.length)return;
    if(v.loading){v.again=true;return;}
    return request(v);
  }
  return {mount,refresh};
})();
