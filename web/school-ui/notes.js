'use strict';
// Topic notes page (pilot Ch15): four parts — must-know card first
// with a direct practice button, folded explanation with revision
// "watch out" cards, worked example + self-check (answer revealed
// only after attempting), then practice. Data comes from the
// authenticated school API only; nothing here ships to guests.
window.TopicNotes=(()=>{
  function render(host,data,{add,button,api,onPractice,onBack,stateLabel,state,syllabus,topics,initialTopic}={}){
    const normalized=s=>String(s||'').trim().toLowerCase().replace(/\s+/g,' ');
    const str=v=>typeof v==='string'?v:'';
    const arr=v=>Array.isArray(v)?v:[];
    const strings=v=>arr(v).filter(x=>typeof x==='string');
    topics=Array.isArray(topics)?topics.filter(t=>t&&typeof t==='object'&&
      typeof t.id==='string'&&typeof t.label==='string'):topics;
    const normalizeSection=s=>({
      ...s,number:Number.isInteger(s.number)?s.number:0,title:str(s.title),
      syllabus:str(s.syllabus),focus:str(s.focus),exam_lock:str(s.exam_lock),
      must_know:strings(s.must_know),examples:strings(s.examples),
      body:arr(s.body).filter(b=>b&&typeof b==='object'),
      cards:arr(s.cards).filter(c=>c&&typeof c==='object'&&typeof c.id==='string'&&typeof c.question==='string')
        .map(c=>({...c,title:str(c.title),teach:str(c.teach),refs:str(c.refs),example:str(c.example)})),
      // Keep the original position: the reveal endpoint addresses a
      // check by its one-based index in the unfiltered list.
      checks:arr(s.checks).map((c,i)=>c&&typeof c==='object'&&typeof c.question==='string'
        ?{...c,_index:Number.isInteger(c._index)?c._index:i+1}:null).filter(Boolean),
    });
    const sections=arr(data?.sections).filter(s=>s&&typeof s==='object').map(normalizeSection);
    const chapter=Number.isInteger(data?.chapter)?data.chapter:'';
    const exact=section=>topics?.filter(t=>t.label&&normalized(t.label)===normalized(section.title))||[];
    const wrap=add(host,'div','topic-notes');
    const back=button(wrap,'‹ Mastery map','tn-back',()=>onBack&&onBack());
    back.setAttribute('aria-label','Back to mastery map');
    add(wrap,'h2','','Chapter '+chapter+' notes');
    add(wrap,'p','tn-status','Review in progress — teacher-confirmed revisions');
    const chips=add(wrap,'div','tn-chips');
    // Keep self-check attempts (and revealed answers) when the learner
    // switches section and comes back; show() rebuilds the page DOM.
    const attempts=new Map();
    const pending=new Set(), visible=new Map();
    let closed=false;
    function active(){
      if(closed)return false;
      if(wrap.isConnected!==false&&!wrap.ownerDocument?.body?.hidden)return true;
      // The notes page was replaced or the account was closed.
      closed=true;
      attempts.clear();pending.clear();visible.clear();
      return false;
    }
    const page=add(wrap,'div','tn-page');
    const chipButtons=sections.map(section=>{
      const chip=button(chips,section.number+'. '+section.title,'tn-chip',
        ()=>show(section));
      chip.dataset.section=section.number;
      chip.setAttribute('aria-pressed','false');
      return chip;
    });
    function show(section){
      if(closed||!section||typeof section!=='object')return;
      section=normalizeSection(section);
      chipButtons.forEach(c=>{const on=Number(c.dataset.section)===section.number;
        c.classList.toggle('tn-chip-on',on);c.setAttribute('aria-pressed',String(on));});
      visible.clear();
      page.replaceChildren();
      // 1. Must-know card + direct practice.
      const head=add(page,'div','tn-head');
      add(head,'h3','',section.number+'. '+section.title);
      const matches=exact(section);
      const target=matches.length===1?matches[0]:undefined;
      const status=topics?target?.state:(section.syllabus===syllabus?stateLabel:'');
      add(head,'p','tn-focus',section.syllabus+(section.focus?' · '+section.focus:'')+
        (status?' · '+status:''));
      function practise(parent){
        if(!topics||target){
          button(parent,'Practise this topic ›','tn-practice',()=>onPractice?.(section,target?.id));
          return;
        }
        // One notes section can cover several revision topics. Never
        // silently send a learner back to the chip they originally opened.
        const select=add(parent,'select','form-select');
        select.setAttribute('aria-label','Practice topic for '+section.title);
        add(select,'option','','Choose a practice topic').value='';
        for(const topic of topics)add(select,'option','',topic.label).value=topic.id;
        const go=button(parent,'Start practice ›','tn-practice',()=>{
          if(topics.some(t=>t.id===select.value))onPractice?.(section,select.value);
        });
        go.disabled=true;
        select.onchange=()=>{go.disabled=!select.value;};
      }
      practise(head);
      const must=add(page,'section','tn-must');
      add(must,'h4','','⭐ Must know');
      const list=add(must,'ol','tn-must-list');
      section.must_know.forEach(line=>add(list,'li','',
        line.replace(/^\d+\.\s*/,'')));
      if(section.exam_lock)add(must,'p','tn-lock','Exam lock: '+section.exam_lock);
      // 2. Folded explanation; revision cards as watch-out inserts.
      const explain=add(page,'section','tn-explain');
      add(explain,'h4','','Explanation');
      let fold=null;
      const newFold=title=>{
        fold=add(explain,'details','tn-fold');
        add(fold,'summary','',title);
        return fold;
      };
      let current=newFold('Read the notes');
      current.open=true;
      for(const block of section.body){
        if(block.type==='heading'){current=newFold(str(block.text));continue;}
        if(block.type==='table'){
          const rows=arr(block.rows).filter(r=>Array.isArray(r));
          const answers=rows[0]?.[1]==='Model answer';
          const host=answers?newFold('Model answers — try the questions first'):current;
          const table=add(host,'table','tn-table');
          const head=add(table,'thead'),body=add(table,'tbody');
          rows.forEach((row,i)=>{
            const tr=add(i?body:head,'tr','');
            row.forEach(cell=>{const c=add(tr,i?'td':'th','',str(cell));if(!i)c.scope='col';});
          });
        }else add(current,'p','',str(block.text));
      }
      for(const card of section.cards){
        const box=add(explain,'aside','tn-card');
        add(box,'h5','','⚠ Watch out · '+card.title);
        add(box,'p','',card.teach);
        if(card.refs)add(box,'p','tn-refs',card.refs);
      }
      // 3. Worked example, then self-check: attempt first, reveal after.
      // Scaffold fades with the topic's evidence state (WorkedExample):
      // unseen reads the full example, learning completes its final
      // step, mastered finds it folded behind the self-check.
      const check=add(page,'section','tn-check');
      add(check,'h4','','Example & self-check');
      const layers=window.WorkedExample;
      // Use the selected AS topic's own evidence. Only the initially
      // requested A2 section has a known state here.
      const level=layers?layers.levelFor(
        topics?target?.evidence:section.syllabus===syllabus?state:undefined):'worked';
      if(layers&&section.examples.length)
        add(check,'p','tn-layer-note',layers.LEVELS[level].note);
      if(level==='independent'&&section.examples.length){
        const fold=add(check,'details','tn-fold tn-examples-folded');
        add(fold,'summary','','Worked examples (optional)');
        section.examples.forEach(text=>add(fold,'p','tn-example',text));
      }else if(level==='completion'){
        section.examples.forEach((text,i)=>{
          const masked=i===0&&layers?layers.maskLastStep(text):null;
          if(!masked){
            const fold=add(check,'details','tn-fold');
            add(fold,'summary','','Worked example');
            add(fold,'p','tn-example',text);
            return;
          }
          const box=add(check,'div','tn-example tn-completion');
          add(box,'p','',masked.shown);
          add(box,'p','tn-blank','Final step: ____________________');
          const input=add(box,'textarea','tn-attempt');
          input.placeholder='Write the final step…';
          input.setAttribute('aria-label','Your final step for the example');
          const reveal=button(box,'Reveal final step','tn-reveal',()=>{
            if(!input.value.trim()){input.focus();
              input.placeholder='Write something first — even a guess.';return;}
            const shown=add(box,'p','tn-answer',masked.hidden);
            shown.setAttribute('tabindex','-1');
            input.disabled=true;reveal.remove();
            shown.focus({preventScroll:true});
          });
        });
      }else section.examples.forEach(text=>add(check,'p','tn-example',text));
      // Attempt first, then reveal: the answer is never in the page
      // payload; the server releases it only with a written attempt
      // (same rule for watch-out cards and retrieval checks).
      const selfCheck=(question,id,example)=>{
        const item=add(check,'div','tn-question');
        add(item,'p','',question);
        if(example)add(item,'p','tn-example',example);
        const input=add(item,'textarea','tn-attempt');
        input.maxLength=4000;input.autocomplete='off';
        input.value=attempts.get(id)?.attempt||'';
        function remember(){
          if(!active()||visible.get(id)!==refresh)return;
          const answer=attempts.get(id)?.answer;
          attempts.set(id,{attempt:input.value,answer});
        }
        input.oninput=remember;
        input.placeholder='Write your answer first…';
        input.setAttribute('aria-label','Your answer to: '+question);
        const reveal=button(item,'Show answer','tn-reveal',async()=>{
          if(!active()||visible.get(id)!==refresh||pending.has(id)||attempts.get(id)?.answer)return;
          if(!input.value.trim()){input.focus();
            input.placeholder='Write something first — even a guess.';return;}
          remember();
          pending.add(id);
          refresh();
          try{
            const result=await api('/v1/notes/'+chapter+'/reveal','POST',
              {card_id:id,attempt:input.value.trim()});
            if(!active())return;
            // A reveal supplies the model answer only. Another section visit
            // may already have changed or cleared the learner's attempt.
            attempts.get(id).answer=result.answer||
              'No model answer for this check yet — compare your attempt '+
              'with the must-know card and explanation above.';
          }catch{
            if(!active())return;
            attempts.get(id).failed=true;
          }finally{
            pending.delete(id);
            visible.get(id)?.();
          }
        });
        function refresh(){
          const answer=attempts.get(id)?.answer;
          const focused=reveal.ownerDocument?.activeElement===reveal;
          if(answer){
            const shown=add(item,'p','tn-answer',answer);
            reveal.remove();
            if(focused){
              shown.tabIndex=-1;shown.focus({preventScroll:true});
            }
          }else{
            // Disabling a focused button can move keyboard focus to the body.
            // The pending guard already prevents a second request.
            const waiting=pending.has(id);
            reveal.disabled=waiting&&!focused;
            reveal.setAttribute('aria-disabled',String(waiting));
            reveal.textContent=waiting?'Loading answer…':attempts.get(id)?.failed?'Try again':'Show answer';
          }
        }
        visible.set(id,refresh);
        refresh();
      };
      for(const card of section.cards)selfCheck(card.question,card.id,card.example);
      section.checks.forEach(row=>
        selfCheck(row.question,'check-'+section.number+'-'+row._index));
      // 4. Practice entry at the foot, same as the head button.
      if(!topics||target)practise(page);
      page.scrollIntoView({block:'start'});
    }
    const start=sections.find(s=>initialTopic&&exact(s).some(t=>t.id===initialTopic))||
      sections.find(s=>syllabus&&s.syllabus===syllabus)||sections[0];
    if(start)show(start);
    return {show};
  }
  return {render};
})();
