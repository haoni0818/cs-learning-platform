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
  const answerLimit=q=>q.material?.course==='g12'&&!q.material.guide?6000:4000;
  function verifyPreview(q,row){
    if(row?.id!==q.id)invalid();
    if(row.blocked===true)return {blocked:true,answer:''};
    const parts=row.parts;
    if(row.blocked!==false||typeof row.redacted!=='boolean'||!safe(row.answer,answerLimit(q))||!row.answer.trim()||
       !safe(row.ticket,512)||!row.ticket||!safe(row.model,100)||!row.model||
       row.max!==q.marks||!Number.isInteger(row.images)||row.images<0||
       !parts||typeof parts!=='object'||Array.isArray(parts)||
       !Object.entries(parts).every(([k,max])=>safe(k,100)&&k&&Number.isInteger(max)&&max>0)||
       Object.values(parts).reduce((s,x)=>s+x,0)!==q.marks)invalid();
    return row;
  }
  function verifyGrade(q,preview,value){
    const {points,mark,comment,review}=value||{},seen=new Set();
    if(!Array.isArray(points)||points.length!==Object.keys(preview.parts).length||
       (mark!==null&&(!Number.isInteger(mark)||mark<0||mark>q.marks))||!safe(comment,q.material?300:400))invalid();
    let score=0;
    let verified=0;
    for(const p of points){
      const rule=review&&Object.hasOwn(review,p?.part)?review[p.part]:null;
      const fixed=rule?.status==='verified'&&Array.isArray(rule.choices)&&rule.choices.length===1&&rule.choices[0]===p.awarded;
      if(typeof p?.part!=='string'||seen.has(p.part)||!Object.hasOwn(preview.parts,p.part)||
         p.max!==preview.parts[p.part]||!safe(p.feedback,4000)||
         (p.awarded===null?mark!==null||rule?.status!=='needs_review':
           !Number.isInteger(p.awarded)||p.awarded<0||p.awarded>p.max))invalid();
      if(fixed&&Number.isInteger(p.awarded))verified++;
      seen.add(p.part);score+=p.awarded;
    }
    if(mark!==null&&score!==mark)invalid();
    if(mark===null&&verified===points.length)invalid();
    return {...value,verified:mark!==null&&verified===points.length};
  }

  // A marking sheet belongs to exactly one sign-in, learner and version.
  // Never persist previews, tickets or examiner evidence to a class record.
  const sessions=new WeakMap();
  function sessionFor(items,version){
    if(sessions.get(items)?.version!==version)sessions.set(items,{version,seen:new Map()});
    return sessions.get(items);
  }
  const owned=r=>sessions.get(r.items)===r.session&&r.ownsSheet();
  const editable=r=>owned(r)&&(!r.editable||r.editable());
  const saved=r=>r.session.seen.get(r.q.id);
  const currentItem=r=>r.read?r.read():r.items[r.q.id];
  function empty(r){
    const item=currentItem(r);
    return item?.mark===null&&item.comment===''&&item.skill===undefined&&
      typeof r.answer==='string'&&r.answer.trim().length>0;
  }
  const eligible=r=>r.changed&&!r.session.requesting&&!saved(r)&&empty(r)&&editable(r);

  // One paper, several questions. Deliberate individual rechecks are allowed
  // here even if the original answer or a previous suggestion is unchanged.
  function mount(host,{version,id,questions,answers,items,active,apply,changedIds,comparedVersion,ownsSheet=active}){
    const entry=add(host,'details',undefined,'ai-entry');
    add(entry,'summary','AI marking');
    const cloud=window.ClassCloud;
    if(typeof cloud?.assist!=='function'){
      add(entry,'p','On the teacher computer, open CS Teacher AI.cmd and sign in. Select this submission there to preview answers before sending them to OpenAI.');
      return;
    }
    const comparison=Array.isArray(changedIds)&&Number.isInteger(comparedVersion)&&comparedVersion>0&&comparedVersion<version;
    const session=sessionFor(items,version),{seen}=session;
    const choices=questions.map((q,i)=>({
      q,items,session,ownsSheet,label:'Q'+(i+1),answer:answers[q.id],
      changed:!comparison||changedIds.includes(q.id),apply:(mark,comment)=>apply(q.id,mark,comment)
    }));
    const current=choices.find(r=>r.q.id===id);
    const dialog=reviewDialog(host,{cloud,active,refresh,title:'Version '+version});
    const how=add(entry,'p');
    const actions=add(entry,'div',undefined,'mark-row');
    const recall=button(actions,'paper-ai-recall','Review suggestions',()=>dialog.open(choices.filter(saved),true));
    const one=button(actions,'paper-ai-one','This question',()=>dialog.open([current]));
    const all=button(actions,'paper-ai-all','All unmarked',()=>dialog.open(choices.filter(eligible)));
    if(session.requesting)session.onFinish=refresh;
    function refresh(){
      const pending=choices.filter(eligible),n=pending.length;
      const ready=dialog.ready()&&!session.requesting;
      recall.hidden=!seen.size;
      recall.disabled=!ready;
      recall.textContent='Review suggestions ('+seen.size+')';
      one.disabled=!ready||!empty(current);
      one.hidden=!empty(current);
      one.textContent=seen.has(id)?'Recheck this question':!current.changed?'Recheck unchanged answer':'This question';
      all.hidden=!n||n===1&&pending[0]===current&&!comparison;
      if(comparison&&n===1&&pending[0]===current)one.hidden=true;
      all.disabled=!ready||!n;
      all.textContent=(comparison?'Changed only':'All unmarked')+' ('+n+')';
      how.textContent=!dialog.available()?'Finish saving or resolve changes before opening AI marking.':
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
    refresh();
    return refresh;
  }

  // Class work has different marking controls but uses the same local-only
  // preview, confirmation and evidence dialog as the original papers.
  function mountClass(host,{sheet,version,questions,read,apply,active}){
    const cloud=window.ClassCloud;
    if(cloud?.demo||!host||!Array.isArray(questions)||!questions.length)return;
    const entry=add(host,'details',undefined,'ai-entry');
    add(entry,'summary','AI marking');
    if(typeof cloud?.assist!=='function'){
      add(entry,'p','On the teacher computer, open CS Teacher AI.cmd and sign in. Select this submission there to preview answers before sending them to OpenAI.');
      return;
    }
    const available=()=>entry.isConnected&&active();
    const supported=questions.filter(q=>q.material);
    if(!supported.length){
      add(entry,'p','These questions have no matching marking guide. Mark them manually.');
      return;
    }
    const session=sessionFor(sheet,version);
    const choices=supported.map(q=>({
      q,items:sheet,session,ownsSheet:available,label:'Q'+q.number,answer:q.answer,
      changed:q.changed!==false,read:()=>read(q),apply:(mark,comment)=>apply(q,mark,comment)
    }));
    const how=add(entry,'p');
    const bar=add(entry,'div',undefined,'mark-row');
    const dialog=reviewDialog(entry,{cloud,active:available,refresh,title:'Version '+version});
    const check=button(bar,'class-ai-check','',()=>dialog.open(choices.filter(eligible)));
    const recall=button(bar,'class-ai-recall','Review suggestions',()=>dialog.open(choices.filter(saved),true));
    if(session.requesting)session.onFinish=refresh;
    function refresh(){
      const n=choices.filter(eligible).length,k=choices.filter(saved).length;
      check.hidden=!n;check.disabled=!n||session.requesting||!dialog.ready();
      check.textContent='Preview '+count(n,'answer');
      recall.hidden=!k;recall.disabled=!k||session.requesting||!dialog.ready();
      recall.textContent='Review suggestions ('+k+')';
      how.textContent=(n?'Check for personal details before sending. Suggestions fill your draft only.':
        k?'Review these suggestions again without a new request.':'No new answers to preview.')+
        ' Skips blanks, existing marks and unchanged answers with prior feedback.'+
        (supported.length<questions.length?' Mark questions without matching guides manually.':'');
    }
    entry.ontoggle=refresh;refresh();
    return refresh;
  }

  // One question, several independent sheets. Slots have meaning only for
  // this local preview. All cached results and edits stay keyed by sheet.
  function mountGroup(host,{question,number,entries,active,refresh:onApplied}){
    const cloud=window.ClassCloud;
    if(typeof cloud?.assist!=='function'||!Number.isInteger(number)||number<1||number>8||
       !Array.isArray(entries)||!entries.length||entries.length>7||
       entries.some(e=>!Number.isInteger(e.slot)||e.slot<1||e.slot>7)||
       new Set(entries.map(e=>e.slot)).size!==entries.length||
       new Set(entries.map(e=>e.items)).size!==entries.length)return ()=>{};
    const choices=entries.map(({slot,label,version,items,answer,changed,ownsSheet,editable,apply})=>({
      q:question,slot,label:label+' · v'+version,items,answer,changed:changed!==false,
      ownsSheet,editable,apply,session:sessionFor(items,version)
    }));
    const dialog=reviewDialog(host,{cloud,active,refresh,title:'Question '+number,group:true,onApplied});
    const check=button(host,'paper-ai-group-check','',()=>dialog.open(choices.filter(eligible)));
    const recall=button(host,'paper-ai-group-recall','',()=>dialog.open(prior(),true));
    const prior=()=>choices.filter(r=>editable(r)&&saved(r)&&!r.session.requesting);
    for(const {session} of choices)if(session.requesting)session.onFinish=refresh;
    function refresh(){
      const n=choices.filter(eligible).length,k=prior().length;
      const ready=dialog.ready();
      check.hidden=!n;
      check.disabled=!n||!ready;
      check.textContent='Check '+count(n,'answer')+' with AI';
      recall.hidden=!k;
      recall.disabled=!k||!ready;
      recall.textContent='Review suggestions ('+k+')';
    }
    refresh();
    return refresh;
  }

  function reviewDialog(host,{cloud,active,refresh,title:caption,group=false,onApplied}){
    const dashboard=document.getElementById('dashboard');
    const signedIn=()=>!dashboard?.hidden&&window.ClassCloud===cloud;
    const available=()=>host.isConnected&&signedIn()&&active();
    let showing=false;
    const ready=()=>!showing&&available();
    function open(batch,restoring=false){
      if(!ready())return;
      const chosen=batch.filter(r=>editable(r)&&!r.session.requesting&&(restoring?saved(r):empty(r)));
      if(!chosen.length)return;
      const opener=document.activeElement;
      showing=true;refresh();
      const modal=add(document.body,'dialog',undefined,'ai-review');
      modal.id='paper-ai-dialog';
      modal.translate=false;
      modal.setAttribute('aria-labelledby','paper-ai-heading');
      const top=add(modal,'div',undefined,'ai-top');
      const title=add(top,'div');
      add(title,'small',caption+' · '+count(chosen.length,'answer'));
      const heading=add(title,'h2','Check answers');
      heading.id='paper-ai-heading';heading.tabIndex=-1;
      const close=button(top,'','Close',dismiss);
      const body=add(modal,'div',undefined,'ai-body');
      const foot=add(modal,'div',undefined,'ai-foot');
      const status=add(foot,'p',undefined,'ai-status');
      status.setAttribute('role','status');
      const controls=add(foot,'div',undefined,'ai-controls');
      const rows=chosen.map(r=>({...r,selected:true,...(restoring?saved(r):{})}));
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
        if(!closed&&modal.open&&available()&&rows.every(editable))return true;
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
        const paid=selected.filter(r=>r.preview?.fixed!==true).length;
        consent.parentElement.hidden=paid===0;
        review.hidden=!pending;
        submit.hidden=pending;
        const blank=selected.some(r=>!r.text.value.trim());
        review.disabled=busy||blank;
        consent.disabled=busy||pending||!paid;
        submit.disabled=busy||pending||blank||!selected.length||paid>0;
        submit.textContent=paid?'Send '+count(paid,'answer')+' to OpenAI':'Apply verified marks to draft';
        status.textContent=!selected.length?'Select at least one answer.':blank?'Enter an answer or deselect it.':
          pending?'Edited text needs a local check.':paid?'Confirm below the answers.':'Fixed answers can be checked locally.';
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
            v.fixed===true?'Fixed answer':v.redacted?'Details removed':'Checked locally');
          const text=r.text=add(card,'textarea',undefined,'ai-preview');
          text.rows=3;text.maxLength=answerLimit(r.q);text.value=v.answer;text.spellcheck=false;text.autocomplete='off';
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
        add(body,'p','Fixed answers are checked locally. For each other answer, OpenAI receives the approved text and the question and marking evidence in one request.','ai-info');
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
        if(!targets.length||targets.some(r=>!empty(r)||r.session.requesting))return dismiss();
        busy=true;status.textContent='Checking answers on this computer…';
        for(const node of modal.querySelectorAll('textarea,input,.ai-controls button'))node.disabled=true;
        try{
          const payload=targets.map(r=>({id:r.q.id,answer:first?r.answer:r.text.value,
            ...(group?{slot:r.slot}:{}),...(r.read?{material:r.q.material}:{})}));
          const result=await cloud.assist('preview',{rows:payload});
          if(!live())return;
          if(!Array.isArray(result?.rows)||result.rows.length!==targets.length)invalid();
          // Match a checked answer by both question and local slot. Never
          // attribute by array position, even when the text is identical.
          const checked=targets.map(r=>verifyPreview(r.q,result.rows.find(v=>
            v?.id===r.q.id&&v.slot===r.slot)));
          const tickets=checked.filter(v=>v.ticket).map(v=>v.ticket);
          if(new Set(tickets).size!==tickets.length)invalid();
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
        r.card=card;
        const title=add(card,'div',undefined,'ai-line');
        add(title,'strong',r.label+(r.result.mark===null?' · Needs a mark':' · '+r.result.mark+' / '+r.q.marks));
        const use=button(title,'','Use suggestion',()=>{adopt(r);draw();},'ai-use');
        if(group)use.setAttribute('aria-label','Use suggestion for '+r.label);
        r.use=use;
        const split=add(card,'div',undefined,'ai-result-grid');
        const answer=add(split,'div');
        add(answer,'strong','Student answer');
        add(answer,'p',r.preview.answer,'ai-comment ai-result-answer');
        const reference=add(split,'div');
        const scheme=()=>window.PaperScheme?.mount(reference,{id:r.q.id,version:r.session.version,
          max:r.q.marks,teacher:true,active:()=>live()&&reference.isConnected});
        if(/^9618_/.test(r.q.id)&&!r.q.material&&!r.result.verified)scheme();
        const guide=add(card,'details',undefined,'ai-evidence');
        add(guide,'summary','Marks by part');
        for(const p of r.result.points){
          add(guide,'strong',p.part+' · '+(p.awarded??'–')+' / '+p.max);
          if(p.feedback)add(guide,'p',p.feedback,'ai-comment');
        }
        if(r.result.comment)add(card,'p',r.result.comment,'ai-comment');
        if(!r.result.verified){
          const form=add(card,'details',undefined,'ai-evidence');
          add(form,'summary','Choose a mark or write feedback');
          const select=add(add(form,'label','Mark out of '+r.q.marks),'select',undefined,'ai-preview');
          add(select,'option','Choose a mark').value='';
          for(let i=0;i<=r.q.marks;i++)add(select,'option',String(i)).value=String(i);
          if(r.result.mark!==null)select.value=String(r.result.mark);
          const parts=add(form,'div',undefined,'ai-part-choices');
          const decisions=[];
          let pendingParts=0;
          const verified=r.result.points.reduce((sum,p)=>{
            const rule=r.result.review&&Object.hasOwn(r.result.review,p.part)?r.result.review[p.part]:null;
            if(rule?.status==='verified'&&Number.isInteger(p.awarded)&&
                Array.isArray(rule.choices)&&rule.choices.length===1&&rule.choices[0]===p.awarded)return sum+p.awarded;
            pendingParts++;
            if(rule?.status!=='needs_review'||!Array.isArray(rule.choices))return sum;
            const marks=[...new Set(rule.choices.filter(m=>Number.isInteger(m)&&m>=0&&m<=p.max))];
            if(!marks.length)return sum;
            const pick=add(add(parts,'label',p.part+' out of '+p.max),'select',undefined,'ai-preview');
            add(pick,'option','Choose').value='';
            for(const m of marks)add(pick,'option',String(m)+(m===p.awarded?' · Suggested':'')).value=String(m);
            if(marks.includes(p.awarded))pick.value=String(p.awarded);
            decisions.push(pick);
            return sum;
          },0);
          if(decisions.length&&decisions.length===pendingParts)for(const pick of decisions)pick.onchange=()=>{
            select.value=decisions.every(input=>input.value!=='')?
              String(decisions.reduce((sum,input)=>sum+Number(input.value),verified)):'';
          };
          const note=add(add(form,'label','Feedback for student'),'textarea',undefined,'ai-preview');
          note.maxLength=r.q.material?300:400;
          note.rows=3;
          note.value=r.result.comment;
          note.placeholder='Explain which marking point was met or missed.';
          const save=button(form,'','Use my mark and feedback',()=>{
            if(!live()||r.applied||!empty(r)||select.value===''||!safe(note.value,note.maxLength))return;
            const mark=Number(select.value);
            if(!Number.isInteger(mark)||mark<0||mark>r.q.marks)return;
            r.applied=r.apply(mark,note.value.trim())===true;
            if(r.applied)onApplied?.();
            draw();
          },'ai-manual-save');
          r.manual=save;
        }
      }
      function adopt(r){
        if(!live()||r.applied||!Number.isInteger(r.result?.mark)||!empty(r))return;
        r.applied=r.apply(r.result.mark,r.result.comment)===true;
        if(r.applied)onApplied?.();
      }
      async function grade(){
        if(busy||!live()||submit.disabled)return;
        const batch=rows.filter(r=>r.selected);
        if(batch.some(r=>r.preview?.fixed!==true)&&(!consent?.checked||consent.disabled))return;
        if(!batch.length||batch.some(r=>!empty(r)||r.session.requesting||group&&saved(r)||
            !r.preview?.ticket||r.text.value!==r.preview.answer)||
            new Set(batch.map(r=>r.preview.ticket)).size!==batch.length){
          status.textContent='The preview has changed. Close this window and check the answers again.';
          submit.disabled=consent.disabled=true;
          return;
        }
        consent.checked=false;
        await suggestions(batch);
      }
      async function suggestions(batch){
        busy=!restoring;
        const pending=new Set(batch.map(r=>r.session));
        if(busy)for(const session of pending)session.requesting=true;
        heading.textContent='Marking review';
        body.replaceChildren();controls.replaceChildren();
        const message='Verified fixed answers can fill the draft. Review the remaining answers before returning marks.';
        add(body,'p',message,'ai-info');
        body.scrollTop=0;
        close.textContent=restoring?'Done':'Close and stop';
        const cancel=button(controls,'paper-ai-stop','Stop after this answer',()=>{
          stop=true;cancel.disabled=true;status.textContent='Finishing the current answer…';
        });
        let all=false;
        const filter=button(controls,'','Show all checked answers',()=>{all=!all;draw();});
        filter.setAttribute('aria-pressed','false');
        const draw=()=>{
          if(!live())return;
          const results=batch.filter(r=>r.result);
          for(const r of results){
            r.card.hidden=!all&&r.applied;
            r.use.hidden=r.result.mark===null;
            r.use.disabled=r.applied||!empty(r);
            r.use.textContent=r.applied?'Applied':r.use.disabled?'Already marked':'Use suggestion';
            if(r.manual)r.manual.disabled=r.applied||!empty(r);
          }
          filter.textContent=all?'Show only answers to review':'Show all checked answers';
          filter.setAttribute('aria-pressed',String(all));
          filter.hidden=!results.some(r=>r.applied||r.result.verified);
          if(busy)return;
          const used=results.filter(r=>r.applied).length;
          status.textContent=(stop?'Stopped · ':'')+used+' of '+batch.length+' applied · '+(results.length-used)+' to review';
        };
        if(restoring){
          cancel.hidden=true;
          for(const r of batch){
            const marked=currentItem(r);
            r.applied=marked.mark===r.result.mark&&marked.comment===r.result.comment;
            resultCard(r,draw);
          }
          draw();return;
        }
        try{
          for(const [i,r] of batch.entries()){
            if(stop||!live()||!empty(r))break;
            cancel.hidden=i===batch.length-1;
            status.textContent='Marking '+r.label+' · '+(i+1)+' of '+batch.length;
            try{
              const value=await cloud.assist('grade',{ticket:r.preview.ticket,confirmed:true,triage:true});
              // Closing a panel can stop the batch while one paid response
              // is in flight. Only its original sheet may keep that result.
              if(!signedIn()||!owned(r))return;
              r.result=verifyGrade(r.q,r.preview,value);
              const {answer,model}=r.preview;
              r.session.seen.set(r.q.id,{result:r.result,preview:{answer,model}});
              if(!live())return;
              if(r.result.verified&&r.preview.fixed===true)adopt(r);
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
          busy=false;
          const updates=new Set();
          for(const session of pending){
            session.requesting=false;
            if(session.onFinish)updates.add(session.onFinish);
            session.onFinish=null;
          }
          if(signedIn())for(const notify of updates)notify();
          if(live()){
            close.textContent='Done';cancel.hidden=true;draw();
          }else if(host.isConnected)refresh();
        }
      }
      if(restoring)suggestions(rows);
      else preview(true);
    }
    return {open,ready,available};
  }
  return Object.freeze({mount,mountGroup,mountClass});
})();
