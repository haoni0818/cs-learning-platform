'use strict';
// All questions use the existing original-paper viewer and submission flow.
// Short checks are separate, ungraded, and never leave this tab.
window.PracticeSets=(()=>{
  let home, set, available, shown, combined=false;
  const checks=new Map();
  const node=(parent,tag,value='',style='')=>{
    const part=text(parent,tag,value);
    if(style)part.className=style;
    return part;
  };
  const clickable=(parent,label,cls,run)=>{
    const b=node(parent,'button',label,cls);
    b.type='button';b.onclick=run;
    return b;
  };
  const itemsOf=model=>(Array.isArray(model?.items)?model.items:[])
    .filter(q=>q&&typeof q==='object'&&typeof q.question_id==='string');
  const sum=items=>items.reduce((n,q)=>n+(Number.isFinite(q.max_marks)?q.max_marks:0),0);
  const answered=items=>items.filter(q=>q.attempted).length;
  const marks=q=>Number.isFinite(q.max_marks)&&q.max_marks>0?q.max_marks:null;
  const status=q=>Number.isInteger(q.score)&&marks(q)?q.score+' / '+marks(q)+' marks':
    !q.attempted?(marks(q)?marks(q)+' marks':'Not started'):q.optional&&!q.followup?'Saved':'Awaiting marks';
  const summary=items=>{
    const required=items.filter(q=>!q.optional||q.followup);
    const graded=required.filter(q=>Number.isInteger(q.score));
    const scores=graded.length&&sum(graded)>0?' · Marked '+graded.reduce((n,q)=>n+q.score,0)+' / '+sum(graded)+' marks':'';
    return 'Submitted '+answered(required)+' / '+required.length+' required'+scores;
  };
  // When the whole set disappears under the keyboard, land on the next
  // usable control after it instead of dropping focus to the page body.
  function landFocus(){
    if(document.activeElement!==document.body)return;
    // Widen from the set's container outwards: the next card may live
    // outside the immediate parent. Prefer a control after the set.
    let fallback=null;
    for(let scope=home.parentElement;scope&&scope!==document.body;scope=scope.parentElement){
      const candidates=[...scope.querySelectorAll(
        'button:not([disabled]),a[href],input:not([disabled]),select:not([disabled]),textarea:not([disabled]),summary')]
        .filter(n=>!home.contains(n)&&n.getClientRects().length);
      const after=candidates.find(n=>home.compareDocumentPosition(n)&Node.DOCUMENT_POSITION_FOLLOWING);
      if(after){after.focus({preventScroll:true});return;}
      fallback??=candidates[0]||null;
    }
    fallback?.focus({preventScroll:true});
  }
  function render(){
    if(!home)return;
    const focus=document.activeElement;
    const stranded=!!focus&&home.contains(focus);
    const restore=stranded ? focus.dataset.task : null;
    home.replaceChildren();
    home.hidden=!set||!combined;
    if(home.hidden){if(stranded)landFocus();return;}
    const list=itemsOf(set);
    if(!list.length){home.hidden=true;if(stranded)landFocus();return;}
    const required=list.filter(q=>!q.optional||q.followup), bonus=list.filter(q=>q.optional&&!q.followup);
    const unanswered=required.find(q=>!q.attempted);
    const fresh=required.filter(q=>q.newFeedback).sort((a,b)=>a.newFeedback-b.newFeedback)[0];
    const next=unanswered||fresh||bonus.find(q=>!q.attempted)||required.find(q=>q.score==null)||required[0]||bonus[0];
    const start=unanswered?(answered(required)?'Continue set':'Start set'):!next.attempted?'Optional challenge':
      next.newFeedback?'Read feedback':next.score==null?'View submission':'Review set';
    const canOpen=available?.has(next.question_id);
    const banner=node(home,'div','','set-banner');
    const top=node(banner,'div','','set-line');
    const tag=node(top,'span','Personal set','set-tag');
    const tagIcon=node(tag,'i','','ti ti-pencil-check');tagIcon.setAttribute('aria-hidden','true');tag.prepend(tagIcon);
    node(top,'small',required.length+' required · '+sum(required)+' marks'+(bonus.length?' · '+bonus.length+' optional':''));
    node(banner,'h2',typeof set.title==='string'&&set.title?set.title:'Personal set');
    if(typeof set.intro==='string'&&set.intro)node(banner,'p',set.intro);
    const actions=node(banner,'div','','set-buttons');
    const begin=clickable(actions,available&&!canOpen?'Unavailable':start+' →','btn',()=>window.StudyPlan.homework(next,'tasks'));
    begin.dataset.task='start';begin.disabled=!canOpen;
    if(unanswered&&canOpen)window.Insights?.draftAction(begin,next.question_id,'Continue →');
    const meter=node(actions,'div','','set-meter');
    node(meter,'span',summary(list)).setAttribute('aria-live','polite');
    const bar=node(meter,'progress','','level-bar');
    bar.max=Math.max(1,required.length);bar.value=answered(required);bar.setAttribute('aria-label','Required questions answered');
    const area=node(home,'div','','set-list');
    for(const [i,item] of list.entries()){
      const id=item.question_id, meta=navigation.describe({id});
      const row=clickable(area,'','set-row',()=>window.StudyPlan.homework(item,'tasks'));
      row.disabled=!available?.has(id);
      row.dataset.task=id;
      row.classList.toggle('set-done',item.attempted);
      row.classList.toggle('hw-fresh',!!item.newFeedback);
      const optional=item.optional&&!item.followup;
      row.classList.toggle('set-optional',optional);
      const num=node(row,'span',item.attempted?'✓':optional?'＋':String(i+1).padStart(2,'0'),'set-number');
      num.setAttribute('aria-hidden','true');
      const label=node(row,'div');
      node(label,'strong',typeof item.title==='string'&&item.title?item.title:meta.label);
      node(label,'small',(optional?'Optional · ':item.followup?'Teacher follow-up · ':'')+meta.label);
      if(typeof item.focus==='string'&&item.focus)node(label,'small',window.CSEnglish.text(item.focus));
      const result=node(row,'span',available&&row.disabled?'Unavailable':
        item.newFeedback?'New feedback · '+status(item):status(item),'set-result');
      if(!optional&&!item.attempted&&!row.disabled)window.Insights?.draftAction(result,id);
      node(row,'i','','ti ti-chevron-right').setAttribute('aria-hidden','true');
    }
    if(restore){
      const buttons=Array.from(home.querySelectorAll('button'));
      // The restored row may now be unavailable (disabled): fall back to the
      // first usable control instead of dropping focus to the page body.
      const target=buttons.find(b=>b.dataset.task===restore&&!b.disabled)||
        buttons.find(b=>!b.disabled);
      target?.focus({preventScroll:true});
    }
  }
  function mount(parent,model){
    home=node(parent,'section','','card personal-set');
    home.id='personal-set';home.setAttribute('aria-label','Personal practice');
    set=model;combined=false;render();
  }
  function sync(model,fromHomework=false){
    // Revision progress can arrive late and has no follow-up context.
    if(combined&&!fromHomework)return;
    if(fromHomework&&!combined){combined=true;set=model;render();return;}
    if(JSON.stringify(model)===JSON.stringify(set)){
      if(home){
        const stranded=home.contains(document.activeElement);
        home.hidden=!combined||!model;
        if(stranded&&home.hidden)landFocus();
      }
      return;
    }
    set=model;render();
  }
  function quickCheck(item){
    const data=item.check&&typeof item.check==='object'?item.check:{};
    // Key by check content too: a new set can reuse the question with a
    // different self-check, and the old prompt/answers must not linger.
    // Same question + same check keeps the student's typed input.
    const key=item.question_id+'\n'+JSON.stringify(data);
    if(checks.has(key)){const hit=checks.get(key);checks.delete(key);checks.set(key,hit);return hit;}
    const wrap=document.createElement('details');
    wrap.className='set-check';
    node(wrap,'summary','Try new values · Not marked');
    if(typeof data.prompt==='string'&&data.prompt)node(wrap,'p',data.prompt);
    const form=node(wrap,'form');
    const answers=Array.isArray(data.answers)?data.answers:[];
    const fields=answers.map((_,index)=>{
      const input=node(form,'input','','form-control');
      input.type='text';input.inputMode='numeric';input.autocomplete='off';
      input.maxLength=12;input.required=true;input.placeholder=String(index+1);
      input.setAttribute('aria-label','Check value '+(index+1)+'');
      return input;
    });
    node(form,'button','Check','btn btn-sm btn-outline-primary').type='submit';
    // IME composition Enter confirms the candidate; it must not submit.
    form.addEventListener('keydown',e=>{if(e.key==='Enter'&&(e.isComposing||e.keyCode===229))e.preventDefault();});
    const msg=node(wrap,'p','','check-msg');
    msg.setAttribute('role','status');
    form.oninput=()=>{msg.textContent='';};
    form.onsubmit=event=>{
      event.preventDefault();
      const fold=v=>{const t=String(v??'').trim().normalize('NFKC').replace(/−/g,'-');
        const m=/^([+-]?)(\d+)(?:\.0+)?$/.exec(t);if(!m)return t;
        const digits=m[2].replace(/^0+(?=\d)/,'');return digits==='0'?'0':(m[1]==='-'?'-':'')+digits;};
      const wrong=fields.findIndex((f,i)=>fold(f.value)!==fold(answers[i]));
      msg.classList.toggle('incorrect',wrong!==-1);
      if(wrong===-1)msg.textContent='Correct.'+(typeof data.feedback==='string'?data.feedback:'');
      else{
        msg.textContent='Check value '+(wrong+1)+'. Trace each step.';
        fields[wrong].select();
      }
    };
    const why=node(wrap,'details','','set-why');
    node(why,'summary','See working');
    node(why,'p',typeof data.feedback==='string'?data.feedback:'');
    checks.set(key,wrap);
    while(checks.size>40)checks.delete(checks.keys().next().value);
    return wrap;
  }
  function guide(active,id){
    shown?.remove();shown=null;
    const item=itemsOf(active).find(q=>q.question_id===id);
    if(!item)return;
    const pos=itemsOf(active).indexOf(item);
    shown=document.createElement('div');
    shown.className='set-guide';
    const top=node(shown,'div','','set-line');
    node(top,'strong',(item.optional&&!item.followup?'Optional':String(pos+1).padStart(2,'0'))+' · '+(typeof item.title==='string'&&item.title?item.title:'Question'));
    if(!history.state?.csHomework)clickable(top,'Back to set','set-back',()=>window.StudyPlan.go('tasks'));
    if(typeof item.guide==='string'&&item.guide)node(shown,'p',item.guide);
    if(item.check)shown.append(quickCheck(item));
    el('editor').prepend(shown);
  }
  function staff(parent,model,previous){
    model=model&&typeof model==='object'?model:{};
    const details=node(parent,'details','','roster-set');
    details.open=!!previous?.querySelector('.roster-set[open]');
    node(details,'summary',(typeof model.title==='string'&&model.title?model.title:'Personal set')+' · '+summary(itemsOf(model)));
    for(const q of itemsOf(model)){
      const row=node(details,'div');
      node(row,'span',(q.optional?'Optional · ':'')+(typeof q.title==='string'&&q.title?q.title:'Question'));
      node(row,'span',navigation.describe({id:q.question_id}).label);
      node(row,'strong',q.attempted?status(q):'Unanswered');
    }
  }
  return {mount,sync,guide,staff,assigned:()=>!!set,
    launch(id){
      if(itemsOf(set).some(q=>q.question_id===id)&&itemsOf(set).every(q=>available?.has(q.question_id)))
        return navigation.openSet({...set,items:itemsOf(set)},id);
      return navigation.openPractice(null,id);
    },
    ready(items){available=new Set((Array.isArray(items)?items:[]).filter(q=>q&&typeof q==='object').map(q=>q.id));render();}};
})();
