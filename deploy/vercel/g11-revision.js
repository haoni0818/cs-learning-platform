'use strict';

window.G11Revision=(()=>{
  const P=window.G11Plan;
  const today=()=>Math.floor((Date.now()+28800000)/86400000);
  const add=(host,tag,cls='',value)=>{
    const n=document.createElement(tag);
    if(cls)n.className=cls;
    if(value!=null)n.textContent=value;
    host.append(n);return n;
  };
  const action=(host,text,fn)=>{
    const b=add(host,'button','rev-action',text);
    b.type='button';b.onclick=fn;return b;
  };
  // Practice suggestions are separate from the original hand-in and from
  // weekly drafts. Never count a low self-mark as evidence of a wrong part.
  const probes=[
    ['Number systems','9618_w22_12_q2',5,[0,1,2,3,4,5,6,7]],
    ['Character sets','9618_s21_12_q6',6,[8,9,10,11]],
    ['Image size','9618_w24_12_q7',7,[12,13,14,15]],
    ['Sampling and file size','9618_w22_13_q1',7,[16,17,18,19]],
    ['Compression','9618_s24_13_q2',9,[20,21,22,23]]
  ];
  function recommendation(state,day){
    const recent=new Map();
    for(let d=day-6;d<=day;d++){
      for(const r of state.logs?.[d]||[]){
        if(Number.isInteger(r.id)&&r.id>=0&&r.id<24)
          recent.set(r.id,!r.correct?2:r.hintUsed?1:0);
      }
    }
    const weight=([,,max,ids])=>Math.max(0,...ids.map(id=>recent.get(id)||0));
    return probes.filter(([,id])=>{
      const score=state.pastScores?.[id];
      return !score||score[0]<score[1];
    }).sort((a,b)=>weight(b)-weight(a)).find(p=>weight(p)>0);
  }
  function student(host,state,day,open){
    const w=P.current(day);
    if(!w)return;
    const area=add(host,'details','rev-week');
    add(area,'summary','','This week · '+w.title);
    const body=add(area,'div','rev-inside');
    add(body,'p','',w.aim);
    if(w.week===1){
      const checkpoints=add(body,'ol','rev-spread');
      for(const t of ['Units, bases and BCD','Signed values and overflow','Image size and colour depth',
        'Sampling and sound','Compression and character sets'])add(checkpoints,'li','',t);
      const p=recommendation(state,day);
      if(p){
        add(body,'p','rev-note','Optional practice from your recent checks. This does not change your submission.');
        action(body,p[0]+' · '+p[2]+' marks →',()=>open(p[1]));
      }else add(body,'p','rev-note','One assignment this week. You can revise your submission.');
    }else if(w.chapter){
      add(body,'p','rev-note','Notes '+w.notes+' · Use the assignment shown in Homework. Only published work is due.');
    }
  }
  function original(host,s,i){
    if(s.course!=='g11')return;
    const q=P.source(s.questions[i]);
    if(!q||!window.ClassCloud?.pastPapers)return;
    const box=add(host,'details','rev-source');
    add(box,'summary','','View original question · '+q.marks+' marks');
    const body=add(box,'div');
    let loaded=false;
    async function show(){
      if(!box.open||loaded)return;
      loaded=true;
      body.textContent='Opening question…';
      try{
        const data=await window.ClassCloud.pastPapers().question(q.id);
        if(!box.isConnected)return;
        body.replaceChildren();
        data.images.forEach((url,index)=>{
          const image=add(body,'img');
          image.alt=P.label(q.id)+' · Page '+(index+1);
          image.src=url;
        });
      }catch{
        if(!box.isConnected)return;
        body.textContent='The original could not be opened. ';
        action(body,'Retry',()=>{loaded=false;show();});
      }
    }
    box.ontoggle=show;
  }
  let view=0;
  function teacher(host,{compose,open,existing=[],alone=false}={}){
    const top=add(host,'section','rev-plan');
    const now=P.current(today())||P.weeks[0];
    const index=add(top,'div','rev-index');
    const heading=add(index,'div','rev-top');
    add(heading,'h2','','G11 revision');
    add(heading,'span','','26 Apr – 9 May · Mock and repair');
    const selector=add(index,'select');
    selector.setAttribute('aria-label','Revision week');
    let last='';
    let group;
    for(const w of P.weeks){
      if(last!==w.phase){
        group=add(selector,'optgroup');last=group.label=w.phase;
      }
      add(group,'option','','W'+w.week+' · '+P.range(w)+' · '+w.title).value=w.week;
    }
    const nav=add(index,'div','rev-nav');
    const prev=action(nav,'‹ Previous',()=>select(view-1));
    const reset=action(nav,'This week',()=>select(now.week));
    const next=action(nav,'Next ›',()=>select(view+1));
    const detail=add(top,'div','rev-detail');
    function select(n){
      const w=P.weeks[n-1];
      if(!w)return;
      view=n;selector.value=n;
      prev.disabled=n===1;next.disabled=n===P.weeks.length;reset.disabled=n===now.week;
      detail.replaceChildren();
      const draft=P.draft(n);
      const key='2026-w'+n;
      const issued=existing.find(r=>r.key===key||r.year===2026&&r.week===n);
      add(detail,'div','rev-cap','W'+n+' · '+P.range(w)+' · '+(w.chapter?'Notes '+w.notes:w.notes));
      add(detail,'h3','',w.title);
      add(detail,'p','',w.aim);
      if(w.chapter){
        const retrieval=add(detail,'p');
        add(retrieval,'strong','','In class · ');
        add(retrieval,'span','',w.retrieval);
        add(detail,'p','rev-note','Five check-ins · One flashcard and three short questions per day. Due reviews take priority.');
        const row=add(detail,'div','rev-ref');
        add(row,'strong','',w.marks+' marks · '+(n===1?'Week 1 due ':issued?'Week already in use · planned date ':'Suggested due date ')+w.due);
        for(const q of w.questions){
          const text=P.label(q.id)+' · '+q.marks+' marks';
          if(open)action(row,text,()=>open(q.id));else add(row,'span','',text);
        }
      }
      const check=add(detail,'div','rev-checks');
      add(check,'strong','','Check for transfer');
      w.checks.forEach((q,i)=>{
        const line=add(check,'p');
        add(line,'b','',['In class','Day 2','Day 7'][i]);add(line,'span','',q);
      });
      if(draft&&compose){
        const b=action(detail,issued?'Open existing week':'Prepare Week '+n+' homework',()=>compose(n));
        b.classList.add('rev-primary');
        add(detail,'p','rev-note',issued?'Opening the current assignment preserves submitted work.':
          'Opens an editable draft. Publishing requires a separate action. Use these bank questions for formative work.');
      }else if(n===1)add(detail,'p','rev-note','Existing assignment. Keep every version and use the first attempt to choose corrections.');
      if(alone) add(detail,'p','rev-note','Teacher planning copy. Later dates are proposals, not published deadlines.');
    }
    selector.onchange=()=>select(Number(selector.value));
    select(view||now.week);
  }
  return Object.freeze({teacher,student,original,recommendation});
})();
