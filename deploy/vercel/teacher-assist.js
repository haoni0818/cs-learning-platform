'use strict';

// Only the teacher computer's adapter exposes assistance. The hosted dashboard
// never receives a key, a model endpoint or a request to enable it.
window.PaperAssist=(()=>{
  const add=(parent,tag,text,cls)=>{
    const node=document.createElement(tag);
    if(cls)node.className=cls;
    if(text!==undefined)node.textContent=text;
    parent.append(node);
    return node;
  };
  function button(host,id,text,action,cls){
    const node=add(host,'button',text,cls);
    if(id)node.id=id;
    node.type='button';node.onclick=action;
    return node;
  }
  const count=(n,noun)=>n+' '+noun+(n===1?'':'s');
  const safe=(value,limit)=>typeof value==='string'&&value.length<=limit&&
    !/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f-\x9f]/.test(value);
  const errors={
    invalid:'Check the selected answers and try the local preview again.',
    blocked:'A privacy check stopped this answer. Remove personal details before trying again.',
    materials:'The matching paper or mark scheme could not be verified on this computer.',
    unconfigured:'OpenAI is not configured on this teacher computer.',
    unavailable:'The marking service is unavailable. You can continue marking by hand.',
    rate_limited:'Too many requests. Wait before requesting another suggestion.',
    quota:'Check the available OpenAI credit before trying again.',
    unverified:'The score or evidence could not be verified. Review this answer by hand.',
    expired:'This preview has expired. Close it and check the answer again.',
    forbidden:'Access has expired. Sign in again on the teacher computer.'
  };
  const errorMessage=e=>Object.hasOwn(errors,e?.code)?errors[e.code]:errors.unavailable;
  const invalid=()=>{throw Object.assign(Error(),{code:'unverified'});};
  function verifyPreview(q,row){
    if(row?.id!==q.id)invalid();
    if(row.blocked===true)return {blocked:true,answer:''};
    const parts=row.parts;
    if(row.blocked!==false||typeof row.redacted!=='boolean'||!safe(row.answer,4000)||!row.answer.trim()||
       !safe(row.ticket,512)||!row.ticket||!safe(row.model,100)||!row.model||
       row.max!==q.marks||!Number.isInteger(row.images)||row.images<0||
       !parts||typeof parts!=='object'||Array.isArray(parts)||
       !Object.entries(parts).every(([k,max])=>safe(k,100)&&k&&Number.isInteger(max)&&max>0)||
       Object.values(parts).reduce((s,x)=>s+x,0)!==q.marks)invalid();
    return row;
  }
  function verifyGrade(q,preview,value){
    const {points,mark,comment}=value||{},seen=new Set();
    if(!Array.isArray(points)||points.length!==Object.keys(preview.parts).length||
       !Number.isInteger(mark)||mark<0||mark>q.marks||!safe(comment,400))invalid();
    let score=0;
    for(const p of points){
      if(typeof p?.part!=='string'||seen.has(p.part)||!Object.hasOwn(preview.parts,p.part)||
         p.max!==preview.parts[p.part]||!Number.isInteger(p.awarded)||p.awarded<0||
         p.awarded>p.max||!safe(p.feedback,4000))invalid();
      seen.add(p.part);score+=p.awarded;
    }
    if(score!==mark)invalid();
    return value;
  }

  // A marking sheet belongs to exactly one sign-in, learner and version.
  // Never persist previews, tickets or examiner evidence to a class record.
  const sessions=new WeakMap();
  function mount(host,{version,id,questions,answers,items,active,apply,changedIds,comparedVersion,ownsSheet=active}){
    const entry=add(host,'details',undefined,'ai-entry');
    add(entry,'summary','AI marking');
    const cloud=window.ClassCloud;
    if(typeof cloud?.assist!=='function'){
      add(entry,'p','On the teacher computer, open CS Teacher AI.cmd and sign in there. AI marking is available only in that window.');
      return;
    }
    const dashboard=document.getElementById('dashboard');
    const available=()=>host.isConnected&&!dashboard?.hidden&&window.ClassCloud===cloud&&active();
    const empty=q=>{
      const row=items[q.id];
      return row?.mark===null&&row.comment===''&&row.skill===undefined&&
        typeof answers[q.id]==='string'&&answers[q.id].trim().length>0;
    };
    const current=questions.find(q=>q.id===id);
    const comparison=Array.isArray(changedIds)&&Number.isInteger(comparedVersion)&&comparedVersion>0&&comparedVersion<version;
    const changed=question=>!comparison||changedIds.includes(question.id);
    if(sessions.get(items)?.version!==version)sessions.set(items,{version,seen:new Map()});
    const session=sessions.get(items),{seen}=session;
    // The panel can be replaced while a paid request is still in flight.
    // Only the original signed-in marking sheet may keep its result.
    const ownsRequest=()=>sessions.get(items)===session&&!dashboard?.hidden&&window.ClassCloud===cloud&&ownsSheet();
    const unseen=()=>questions.filter(q=>empty(q)&&changed(q)&&!seen.has(q.id));
    const how=add(entry,'p');
    const actions=add(entry,'div',undefined,'mark-row');
    const recall=button(actions,'paper-ai-recall','Review suggestions',()=>{
      const prior=questions.filter(q=>seen.has(q.id));
      if(prior.length)open(prior,true);
    });
    const one=button(actions,'paper-ai-one','This question',()=>open([current]));
    const all=button(actions,'paper-ai-all','All unmarked',()=>open(unseen()));
    let showing=false;
    if(session.requesting)session.onFinish=refresh;
    function refresh(){
      const pending=unseen(),n=pending.length;
      const ready=available()&&!showing&&!session.requesting;
      recall.hidden=!seen.size;
      recall.disabled=!ready;
      recall.textContent='Review suggestions ('+seen.size+')';
      one.disabled=!ready||!empty(current);
      one.hidden=!empty(current);
      one.textContent=seen.has(id)?'Recheck this question':!changed(current)?'Recheck unchanged answer':'This question';
      all.hidden=!n||n===1&&pending[0]===current&&!comparison;
      if(comparison&&n===1&&pending[0]===current)one.hidden=true;
      all.disabled=!ready||!n;
      all.textContent=(comparison?'Changed only':'All unmarked')+' ('+n+')';
      how.textContent=!available()?'Finish saving or resolve changes before opening AI marking.':
        session.requesting?'Finishing a previous request.':
        seen.size?'Review saved suggestions without a new request. They last for this sign-in only.':
        comparison?'Compared with version '+comparedVersion+'. The batch skips unchanged answers, blanks and work you have marked.':
        n?'Preview on this computer first. Blank answers and existing marks or notes are skipped.':
        'No answers with empty marking fields.';
    }
    entry.ontoggle=refresh;
    // The marking panel is rebuilt when the reviewer changes question.
    const parent=host.parentElement;
    parent.oninput=parent.onchange=refresh;
    function open(batch,restoring=false){
      const chosen=restoring?batch:batch.filter(empty);
      if(showing||session.requesting||!available()||!chosen.length)return;
      const opener=document.activeElement;
      showing=true;refresh();
      const modal=add(document.body,'dialog',undefined,'ai-review');
      modal.id='paper-ai-dialog';
      modal.translate=false;
      modal.setAttribute('aria-labelledby','paper-ai-heading');
      const top=add(modal,'div',undefined,'ai-top');
      const title=add(top,'div');
      add(title,'small','Version '+version+' · '+count(chosen.length,'answer'));
      const heading=add(title,'h2','Check answers');
      heading.id='paper-ai-heading';heading.tabIndex=-1;
      const close=button(top,'','Close',dismiss);
      const body=add(modal,'div',undefined,'ai-body');
      const foot=add(modal,'div',undefined,'ai-foot');
      const status=add(foot,'p',undefined,'ai-status');
      status.setAttribute('role','status');
      const controls=add(foot,'div',undefined,'ai-controls');
      const rows=chosen.map(q=>({q,label:'Q'+(questions.indexOf(q)+1),selected:true,...(restoring?seen.get(q.id):{})}));
      let closed=false,busy=false,stop=false,consent,submit,review;
      function dismiss(){
        if(closed)return;
        closed=stop=true;
        watch.disconnect();
        window.removeEventListener('pagehide',dismiss);
        if(modal.open)modal.close();
        modal.replaceChildren();modal.remove();
        rows.length=0;showing=false;
        if(host.isConnected){
          refresh();
          if(opener?.isConnected&&!opener.disabled)opener.focus({preventScroll:true});
        }
      }
      function live(){
        if(!closed&&modal.open&&available())return true;
        dismiss();return false;
      }
      const watch=new MutationObserver(live);
      watch.observe(dashboard||document.body,{childList:true,subtree:true,attributes:true,attributeFilter:['hidden']});
      window.addEventListener('pagehide',dismiss);
      modal.oncancel=e=>{e.preventDefault();dismiss();};
      modal.onclose=dismiss;
      modal.showModal();heading.focus();
      function sync(){
        consent.checked=false;
        const selected=rows.filter(r=>r.selected);
        const pending=selected.some(r=>!r.preview?.ticket);
        review.hidden=!pending;
        submit.hidden=pending;
        const blank=selected.some(r=>!r.text.value.trim());
        review.disabled=busy||blank;
        consent.disabled=busy||pending||!selected.length;
        submit.disabled=true;
        submit.textContent='Send '+count(selected.length,'answer')+' to OpenAI';
        status.textContent=!selected.length?'Select at least one answer.':blank?'Enter an answer or deselect it.':
          pending?'Edited text needs a local check.':'Confirm below the answers.';
      }
      function previews(){
        body.replaceChildren();controls.replaceChildren();body.scrollTop=0;
        const intro=add(body,'div',undefined,'ai-info');
        add(intro,'strong','Local preview');
        add(intro,'p','Check each answer for names, student codes and other personal details. Edits here leave the original submission unchanged.');
        for(const r of rows){
          const v=r.preview;
          const card=add(body,'section',undefined,'ai-card');
          const label=add(card,'label',undefined,'ai-line');
          const pick=add(label,'input');pick.type='checkbox';pick.checked=r.selected;
          add(label,'strong',r.label+' · '+count(r.q.marks,'mark'));
          const tag=add(label,'small',v.edited?'Edited':v.blocked?'Blocked':!v.ticket?'Check again':
            v.redacted?'Details removed':'Checked locally');
          const text=r.text=add(card,'textarea',undefined,'ai-preview');
          text.rows=3;text.maxLength=4000;text.value=v.answer;text.spellcheck=false;text.autocomplete='off';
          text.setAttribute('aria-label',r.label+' answer for OpenAI');
          if(v.blocked){
            text.placeholder='Type a version without personal details to check again.';
            pick.disabled=true;
          }
          const meta=add(card,'small',v.edited?'Local check required':v.blocked?'Privacy check blocked the original text.':
            v.model+' · '+count(Object.keys(v.parts).length,'part')+' · '+count(v.images,'figure'));
          pick.onchange=()=>{r.selected=pick.checked;sync();};
          text.oninput=()=>{
            r.preview={answer:text.value,edited:true};
            tag.textContent='Edited';meta.textContent='Local check required';
            pick.disabled=false;r.selected=pick.checked=true;
            sync();
          };
        }
        add(body,'p','OpenAI receives the selected text, verified questions, mark schemes and required figures. No account codes or history are included. Each answer uses one paid request.','ai-info');
        const label=add(body,'label',undefined,'ai-line ai-consent');
        consent=add(label,'input');consent.id='paper-ai-consent';consent.type='checkbox';
        add(label,'span','I have permission to send these materials to OpenAI and have removed all personal details.');
        consent.onchange=()=>{
          submit.disabled=busy||consent.disabled||!consent.checked;
          status.textContent=consent.checked?'':'Confirm below the answers.';
        };
        review=button(controls,'paper-ai-check','Check edits locally',()=>preview(false));
        submit=button(controls,'paper-ai-submit','Send to OpenAI',grade,'ai-primary');
        sync();
      }
      async function preview(first){
        if(busy||!live())return;
        // The local service issues a fresh set of tickets on every check.
        const targets=rows.filter(r=>first||r.selected);
        if(!targets.length||targets.some(r=>!empty(r.q)))return dismiss();
        busy=true;status.textContent='Checking answers on this computer…';
        for(const node of modal.querySelectorAll('textarea,input,.ai-controls button'))node.disabled=true;
        try{
          const payload=targets.map(r=>({id:r.q.id,answer:first?answers[r.q.id]:r.text.value}));
          const result=await cloud.assist('preview',{rows:payload});
          if(!live())return;
          if(!Array.isArray(result?.rows)||result.rows.length!==targets.length)invalid();
          const checked=targets.map(r=>verifyPreview(r.q,result.rows.find(v=>v?.id===r.q.id)));
          for(const r of rows)if(!r.selected)r.preview={...r.preview,ticket:null};
          targets.forEach((r,i)=>{r.preview=checked[i];r.selected=!r.preview.blocked;});
          busy=false;previews();
        }catch(err){
          if(!live())return;
          status.textContent=errorMessage(err);
          controls.replaceChildren();
          busy=false;
          button(controls,'paper-ai-retry','Retry local check',()=>preview(first));
        }
      }
      function resultCard(r,draw){
        const card=add(body,'section',undefined,'ai-card');
        const title=add(card,'div',undefined,'ai-line');
        add(title,'strong',r.label+' · '+r.result.mark+' / '+r.q.marks);
        const use=button(title,'','Use suggestion',()=>{adopt(r);draw();},'ai-use');
        r.use=use;
        add(card,'small','Comment for student');
        add(card,'p',r.result.comment||'No comment.','ai-comment');
        const evidence=add(card,'details',undefined,'ai-evidence');
        add(evidence,'summary','Answer and marks by part');
        add(evidence,'small','Reviewed answer');
        add(evidence,'p',r.preview.answer,'ai-comment');
        for(const p of r.result.points){
          add(evidence,'strong',p.part+' · '+p.awarded+' / '+p.max);
          add(evidence,'p',p.feedback,'ai-comment');
        }
        const usage=r.result.usage;
        if(Number.isInteger(usage?.input)&&Number.isInteger(usage?.output))
          add(evidence,'small',r.preview.model+' · '+usage.input+' input and '+usage.output+' output tokens');
      }
      function adopt(r){
        if(!live()||r.applied||!r.result||!empty(r.q))return;
        r.applied=apply(r.q.id,r.result.mark,r.result.comment)===true;
      }
      async function grade(){
        if(busy||!live()||!consent?.checked||consent.disabled||submit.disabled)return;
        const batch=rows.filter(r=>r.selected);
        if(!batch.length||batch.some(r=>!empty(r.q)||!r.preview?.ticket||r.text.value!==r.preview.answer)||
            new Set(batch.map(r=>r.preview.ticket)).size!==batch.length){
          status.textContent='The preview has changed. Close this window and check the answers again.';
          submit.disabled=consent.disabled=true;
          return;
        }
        consent.checked=false;
        await suggestions(batch);
      }
      async function suggestions(batch){
        busy=session.requesting=!restoring;
        heading.textContent='Review suggestions';
        body.replaceChildren();controls.replaceChildren();
        const message=restoring?'From this sign-in · No new request. Existing marks stay unchanged.':
          'Check the mark and explanation against the original. Applying a suggestion fills your draft only. Save or return it separately.';
        add(body,'p',message,'ai-info');
        body.scrollTop=0;
        close.textContent=restoring?'Done':'Close and stop';
        const cancel=button(controls,'paper-ai-stop','Stop after this answer',()=>{
          stop=true;cancel.disabled=true;status.textContent='Finishing the current answer…';
        });
        const bulk=button(controls,'paper-ai-apply','Apply to empty fields',()=>{
          if(busy||!live())return;
          for(const r of batch)adopt(r);
          draw();
        },'ai-primary');
        bulk.hidden=true;
        const draw=()=>{
          if(!live())return;
          const results=batch.filter(r=>r.result);
          for(const r of results){
            r.use.disabled=r.applied||!empty(r.q);
            r.use.textContent=r.applied?'Applied':r.use.disabled?'Already marked':'Use suggestion';
          }
          if(busy)return;
          const used=results.filter(r=>r.applied).length;
          status.textContent=(stop?'Stopped · ':'')+results.length+' of '+batch.length+' suggested · '+used+' applied';
          bulk.hidden=results.length<2||!results.some(r=>!r.use.disabled);
        };
        if(restoring){
          cancel.hidden=true;
          for(const r of batch){
            const marked=items[r.q.id];
            r.applied=marked.mark===r.result.mark&&marked.comment===r.result.comment;
            resultCard(r,draw);
          }
          draw();return;
        }
        try{
          for(const [i,r] of batch.entries()){
            if(stop||!live()||!empty(r.q))break;
            cancel.hidden=i===batch.length-1;
            status.textContent='Marking '+r.label+' · '+(i+1)+' of '+batch.length;
            try{
              const value=await cloud.assist('grade',{ticket:r.preview.ticket,confirmed:true});
              if(!ownsRequest())return;
              r.result=verifyGrade(r.q,r.preview,value);
              const {answer,model}=r.preview;
              seen.set(r.q.id,{result:r.result,preview:{answer,model}});
              if(!live())return;
              resultCard(r,draw);draw();
            }catch(err){
              if(!live())return;
              add(body,'p',r.label+' · '+errorMessage(err),'ai-problem');
              // A single uncertain judgement does not invalidate the other
              // approved answers. Stop for access, privacy or provider errors.
              if(err?.code!=='unverified')stop=true;
            }
          }
        }finally{
          session.requesting=busy=false;
          const notify=session.onFinish;
          session.onFinish=null;
          if(notify&&ownsRequest())notify();
          if(live()){
            close.textContent='Done';cancel.hidden=true;draw();
          }else if(host.isConnected)refresh();
        }
      }
      if(restoring)suggestions(rows);
      else preview(true);
    }
    refresh();
    return refresh;
  }
  return Object.freeze({mount});
})();
