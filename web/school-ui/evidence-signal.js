'use strict';
// P0-6: one state language everywhere — Completed != Corrected !=
// Independent != Delayed. Shared by school + public (public bundle
// includes this file, like term-help.js). Presentation only; grading
// and scheduling logic are untouched.
//
// Field audit (2026-12-29): historical attempts record correctness,
// attempt count/tries and day, but NOT whether a hint was used, and
// not always whether the question was a fresh variant. So classify()
// is conservative: unknown hint/variant evidence can never produce
// Independent/Delayed — old data reads as Completed until new data
// carries the fields.
window.EvidenceSignal=(()=>{
  const STATES={
    completed:{label:'Completed',icon:'○',explain:'Done — this does not yet show independent mastery.'},
    corrected:{label:'Corrected',icon:'◐',explain:'Right after correction or a hint — a new question will check it later.'},
    independent:{label:'Correct first try',icon:'●',explain:'Right first try, no hints, on a new question.'},
    delayed:{label:'Still correct later',icon:'◆',explain:'Right again on a new question on a later day.'},
  };
  // attempt: {correct, firstAttempt, hintUsed(true/false/null=unknown),
  //           newQuestion(true/false/null), gapDays(number|null)}
  function classify(a={}){
    if(!a||typeof a!=='object')a={};
    if(!a.correct)return 'completed';
    const independent=a.firstAttempt===true&&a.hintUsed===false&&a.newQuestion===true;
    if(independent&&Number.isFinite(a.gapDays)&&a.gapDays>=1)return 'delayed';
    if(independent)return 'independent';
    if(a.hintUsed===true||a.firstAttempt===false)return 'corrected';
    return 'completed';
  }
  // Map existing surface vocabularies onto the four signals.
  const FROM={
    first:'independent',retry:'corrected',pending:'completed',unseen:'completed',
    verified:'independent',retained:'delayed',building:'corrected',
    kept:'delayed',due:'corrected',waiting:'corrected',
  };
  const fromState=s=>FROM[s]||'completed';
  function badge(host,state,options={}){
    if(!host||!host.ownerDocument)return null;
    if(!options||typeof options!=='object')options={};
    if(!Object.hasOwn(STATES,state))state='completed';
    const doc=host.ownerDocument,meta=STATES[state];
    const el=doc.createElement('span');
    el.className='es-badge es-'+state;
    el.dataset.signal=state;
    const icon=doc.createElement('span');
    icon.className='es-icon';icon.setAttribute('aria-hidden','true');
    icon.textContent=meta.icon;
    const text=doc.createElement('span');
    text.textContent=options.label||meta.label;
    el.append(icon,text);
    el.setAttribute('role','img');
    el.setAttribute('aria-label',(options.label||meta.label)+'. '+meta.explain);
    el.title=meta.explain;
    host.append(el);return el;
  }
  // Daily end-of-round summary, one wording for both surfaces (the
  // guest end page previously showed no badges at all). Counts are the
  // caller's: firstTry = correct on the first attempt, corrected =
  // missed then put right. Zero counts omit their badge; finishing
  // itself is always only Completed.
  function dailyBadges(counts={}){
    if(!counts||typeof counts!=='object')counts={};
    const rows=[];
    const whole=v=>Number.isFinite(v)&&v>0?Math.trunc(v):0;
    // A Daily log contains the first result, but does not certify that
    // the question was new. Show the actual score, including assisted
    // answers, without awarding an independent badge from this log.
    if(Object.hasOwn(counts,'attempts')){
      const log=counts.attempts;
      if(!Array.isArray(log)||log.length<1||log.length>3||
          !Array.from(log).every(r=>typeof r?.correct==='boolean')){
        return [{state:'completed',label:'Daily practice done'}];
      }
      const correct=log.filter(r=>r.correct);
      const hinted=correct.filter(r=>r.hintUsed===true).length;
      const title=log.length===3?'Daily three':'Daily practice';
      rows.push({state:'completed',label:title+' · '+correct.length+'/'+log.length+' correct'});
      if(hinted)rows.push({state:'corrected',label:hinted+' correct with a hint'});
    }else{
      rows.push({state:'completed',label:'Daily three done'});
      if(whole(counts.firstTry))rows.push({state:'independent',
        label:whole(counts.firstTry)+' correct first try'});
    }
    if(whole(counts.corrected))rows.push({state:'corrected',
      label:whole(counts.corrected)+' corrected — new question later'});
    return rows;
  }
  function dailySummary(host,counts){
    if(!host||!host.ownerDocument)return null;
    const wrap=host.ownerDocument.createElement('div');wrap.className='es-row';
    for(const row of dailyBadges(counts))badge(wrap,row.state,{label:row.label});
    host.append(wrap);return wrap;
  }
  function legend(host){
    if(!host||!host.ownerDocument)return null;
    const doc=host.ownerDocument;
    const wrap=doc.createElement('div');wrap.className='es-legend';
    wrap.setAttribute('role','group');
    wrap.setAttribute('aria-label','What the progress labels mean');
    for(const state of Object.keys(STATES))badge(wrap,state);
    const note=doc.createElement('small');
    note.textContent='Completed is attendance, not mastery. Only a later new question proves it stuck.';
    wrap.append(note);host.append(wrap);return wrap;
  }
  return {STATES,classify,fromState,badge,legend,dailyBadges,dailySummary};
})();
