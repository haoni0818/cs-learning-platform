'use strict';

// The weekly text assignments share one schema. The two Week 1 assessments
// retain their original clients, grading rules, access lists and receipts.
window.Weekly=(()=>{
  const policies=Object.freeze({
    independent:'Work independently. Do not use AI.',
    hints:'AI may explain a concept or help debug. Write the answer yourself.',
    disclose:'AI help is allowed. Report how you used it for each answer.'
  });
  const uses=Object.freeze({none:'No AI used',hint:'Explanation or hints',debug:'Debugging',
    generated:'AI wrote part or all of the answer',other:'Other AI help'});
  const outcomes=Object.freeze({unchecked:'Not checked',shown:'Demonstrated',support:'Needs practice'});
  const focuses=Object.freeze({
    g11:Object.freeze({kib1:'Bytes to KiB',bits1:'Bits to bytes',pixels1:'Pixels and colour depth',fifo1:'FIFO operations',
      signed1:'Two’s complement',transfer1:'Transmission time',loop1:'FOR loop trace',stack1:'Stack operations'}),
    g12:Object.freeze({keep1:'Keep state on rejection',limits1:'Inclusive limits',objects1:'Separate object state',add1:'Accumulate updates',
      override1:'Method overriding',recur1:'Recursive calls',search1:'Binary search',links1:'Linked list traversal'})
  });
  const focusOK=(course,key)=>typeof key==='string'&&Object.hasOwn(focuses,course)&&Object.hasOwn(focuses[course],key);
  const stages=Object.freeze({now:0,day2:2,day7:7});
  const titleOf=s=>'Week '+s.week+' · '+s.title;
  const clock=new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Shanghai',day:'numeric',month:'short',
    year:'numeric',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
  const date=t=>clock.format(new Date(t));
  const day=t=>new Date(Date.parse(t)+28800000).toISOString().slice(0,10);
  const receipt=(s,v)=>(v.automatic?'Auto-submitted · ':'')+'V'+v.version+' received · '+date(v.received)+' Shanghai'+
    (s.due&&day(v.received)>s.due?' · Late':'');
  const key=s=>s.year+'-w'+s.week;
  const validDate=s=>s===''||typeof s==='string'&&/^20\d\d-\d\d-\d\d$/.test(s)&&
    Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s;
  const text=(s,n,blank=false)=>typeof s==='string'&&s.length<=n&&(blank||!!s.trim())&&
    !/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(s);
  const each=(s,rows,test)=>Array.isArray(rows)&&rows.length===s.questions.length&&Array.from(rows).every(test);
  const header=s=>s&&Number.isInteger(s.year)&&s.year>=2025&&s.year<2100&&Number.isInteger(s.week)&&s.week>=2&&
    s.week<=53&&text(s.title,90)&&validDate(s.due)&&typeof s.open==='boolean';
  const valid=s=>header(s)&&
    typeof s.policy==='string'&&Object.hasOwn(policies,s.policy)&&Array.isArray(s.questions)&&
    s.questions.length>=1&&s.questions.length<=8&&Array.from(s.questions).every(q=>text(q,1800))&&
    each(s,s.maxima,m=>Number.isInteger(m)&&m>=1&&m<=100);
  const validPrompts=(s,p)=>each(s,p,card=>card===''||text(card,1800)&&
    card.split('\n').length===3&&card.split('\n').every(t=>t.split('|')[0].trim()))&&p.some(Boolean);
  const answers=(s,a,blank=false)=>each(s,a,x=>text(x,4000,blank));
  const help=(s,h)=>each(s,h,x=>typeof x==='string'&&Object.hasOwn(uses,x));
  const feedback=(s,f)=>f&&each(s,f.marks,(n,i)=>Number.isInteger(n)&&n>=0&&n<=s.maxima[i])&&text(f.comment,900,true);
  const check=(s,c)=>c&&typeof c.stage==='string'&&Object.hasOwn(stages,c.stage)&&
    typeof c.outcome==='string'&&Object.hasOwn(outcomes,c.outcome)&&
    Number.isInteger(c.question)&&c.question>=0&&c.question<s.questions.length&&
    (!Object.hasOwn(c,'variant')||c.stage!=='now'&&focusOK(s.course,c.variant))&&
    (!Object.hasOwn(c,'focus')||c.outcome==='support'&&c.stage!=='day7'&&focusOK(s.course,c.focus));
  const delayed=stage=>stage==='day2'||stage==='day7';
  const validTask=t=>t&&typeof t.sheet==='string'&&/^20\d\d-w(?:[2-9]|[1-4]\d|5[0-3])$/.test(t.sheet)&&
    Number.isInteger(t.version)&&t.version>=1&&t.version<=10&&delayed(t.stage)&&
    Number.isInteger(t.question)&&t.question>=0&&t.question<8&&text(t.prompt,1800)&&!t.prompt.includes('|');
  const validReply=r=>r&&typeof r.stuck==='boolean'&&text(r.answer,600,r.stuck)&&text(r.working,1200)&&
    typeof r.help==='string'&&Object.hasOwn(uses,r.help);
  const validSolution=x=>text(x,1800);
  const taskTitle=t=>'Day '+stages[t.stage]+' · V'+t.version+' · Q'+(t.question+1);
  const dueAt=(v,stage)=>Date.parse(v.received)+stages[stage]*86400000;
  const total=s=>s.maxima.reduce((a,b)=>a+b,0);
  const score=(s,f)=>f.marks.reduce((a,b)=>a+b,0)+' / '+total(s);
  const byWeek=(a,b)=>b.year-a.year||b.week-a.week;
  // Keep the receipt search and the student card in the same Shanghai day.
  // Late work can still be handed in while its teacher keeps collection open.
  function byDeadline(a,b,today){
    const rank=s=>!s.due?1:s.due<today?2:0;
    return rank(a)-rank(b)||(!rank(a)&&a.due.localeCompare(b.due))||byWeek(a,b);
  }

  function add(host,tag,cls='',label=''){
    const node=document.createElement(tag);
    if(cls)node.className=cls;
    if(label!=='')node.textContent=String(label);
    if(tag==='p' && /^wk-(text|project-prompt)\b/.test(cls))
      window.ExamLayout?.written(node);
    host.append(node);return node;
  }
  function action(host,label,run,primary=false){
    const b=add(host,'button',primary?'wk-primary':'',label);
    b.type='button';b.onclick=run;return b;
  }
  function field(host,label,tag,value='',max=0){
    const wrap=add(host,'label','wk-field');
    add(wrap,'span','',label);
    const node=add(wrap,tag);
    node.value=value;
    if(max)node.maxLength=max;
    return node;
  }
  function select(host,label,options,value){
    const box=field(host,label,'select');
    for(const [k,v] of Object.entries(options))add(box,'option','',v).value=k;
    box.value=value;return box;
  }
  function status(host){
    const p=add(host,'p','wk-status');
    p.setAttribute('role','status');
    return (message,error=false)=>{p.className=error?'wk-status wk-error':'wk-status';p.textContent=message;};
  }
  function report(e){
    if(e?.code==='conflict')return 'Another copy was saved or collection closed. Keep your text and reopen to compare.';
    if(e?.status===403)return 'Access unavailable. Check the class and whether submissions are open.';
    if(e?.code==='invalid')return 'Check all fields and try again.';
    return 'Update unconfirmed. Check your connection and reopen to verify.';
  }
  // Classify only the public prompt, never the teacher's private notes.
  function answerKind(prompt){
    const q=prompt.trim();
    if(/^\[(文字|text)\]/i.test(q))return {kind:'text'};
    if(/^\[(伪代码|pseudocode)\]/i.test(q))return {kind:'code'};
    const pairs=q.split('\n').filter(s=>s.includes('|')).map(s=>s.trim().split(/\s*\|\s*/));
    if(/\b(match|connect|link)\b|连线|配对/i.test(q)&&pairs.length>1&&pairs.length<=12&&
      pairs.every(row=>row.length===2&&row.every(Boolean)))return {kind:'match',pairs};
    const pieces=q.split(/_{3,}/);
    if(pieces.length>1&&pieces.length<=33)return {kind:'fill',pieces};
    if(/\b(?:write|give|state|show|predict)\s+(?:down\s+)?(?:the\s+)?(?:output|result|trace table)\b|写出.{0,16}输出结果/i.test(q))return {kind:'text'};
    if(/pseudo[\s-]?code|伪代码/i.test(q)&&
      (!/\b(trace|explain|predict|describe|state|identify|read|output of)\b|解释|跟踪|追踪|输出结果/i.test(q)||
        /\b(write|design|develop|complete|create|rewrite|produce)\b[^.?!\n]{0,100}pseudo[\s-]?code|(?:写|设计|编制|补全).{0,20}伪代码/i.test(q)))
      return {kind:'code'};
    return {kind:'text'};
  }
  return Object.freeze({answerKind,policies,uses,outcomes,focuses,focusOK,stages,titleOf,date,day,receipt,key,header,valid,validPrompts,
    answers,help,feedback,check,delayed,validTask,validReply,validSolution,taskTitle,dueAt,total,score,byWeek,byDeadline,add,action,field,select,status,report});
})();
