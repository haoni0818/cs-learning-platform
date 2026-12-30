'use strict';
// Topic notes page (pilot Ch15): four parts — must-know card first
// with a direct practice button, folded explanation with revision
// "watch out" cards, worked example + self-check (answer revealed
// only after attempting), then practice. Data comes from the
// authenticated school API only; nothing here ships to guests.
window.TopicNotes=(()=>{
  function render(host,data,{add,button,api,onPractice,onBack,stateLabel,state,syllabus}={}){
    const wrap=add(host,'div','topic-notes');
    const back=button(wrap,'‹ Mastery map','tn-back',()=>onBack&&onBack());
    back.setAttribute('aria-label','Back to mastery map');
    add(wrap,'h2','','Chapter '+data.chapter+' notes');
    add(wrap,'p','tn-status','Review in progress — teacher-confirmed revisions');
    const chips=add(wrap,'div','tn-chips');
    const page=add(wrap,'div','tn-page');
    const chipButtons=data.sections.map(section=>{
      const chip=button(chips,section.number+'. '+section.title,'tn-chip',
        ()=>show(section));
      chip.dataset.section=section.number;
      return chip;
    });
    function show(section){
      chipButtons.forEach(c=>c.classList.toggle('tn-chip-on',
        Number(c.dataset.section)===section.number));
      page.replaceChildren();
      // 1. Must-know card + direct practice.
      const head=add(page,'div','tn-head');
      add(head,'h3','',section.number+'. '+section.title);
      add(head,'p','tn-focus',section.syllabus+(section.focus?' · '+section.focus:'')+
        (stateLabel?' · '+stateLabel:''));
      const practice=button(head,'Practise this topic ›','tn-practice',
        ()=>onPractice&&onPractice(section));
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
        if(block.type==='heading'){current=newFold(block.text);continue;}
        if(block.type==='table'){
          const answers=block.rows[0]?.[1]==='Model answer';
          const host=answers?newFold('Model answers — try the questions first'):current;
          const table=add(host,'table','tn-table');
          block.rows.forEach((row,i)=>{
            const tr=add(table,'tr','');
            row.forEach(cell=>add(tr,i?'td':'th','',cell));
          });
        }else add(current,'p','',block.text);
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
      // Evidence is known only for the section the learner opened;
      // switching chips falls back to the full example rather than
      // under-scaffolding a section that may be unseen.
      const level=layers?layers.levelFor(
        section.syllabus===syllabus?state:undefined):'worked';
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
        input.placeholder='Write your answer first…';
        input.setAttribute('aria-label','Your answer to: '+question);
        const reveal=button(item,'Show answer','tn-reveal',async()=>{
          if(input.value.trim().length<2){input.focus();
            input.placeholder='Write something first — even a guess.';return;}
          reveal.disabled=true;
          try{
            const result=await api('/v1/notes/'+data.chapter+'/reveal','POST',
              {card_id:id,attempt:input.value.trim()});
            add(item,'p','tn-answer',result.answer||
              'No model answer for this check yet — compare your attempt '+
              'with the must-know card and explanation above.');
            reveal.remove();
          }catch{reveal.disabled=false;reveal.textContent='Try again';}
        });
      };
      for(const card of section.cards)selfCheck(card.question,card.id,card.example);
      section.checks.forEach((row,i)=>
        selfCheck(row.question,'check-'+section.number+'-'+(i+1)));
      // 4. Practice entry at the foot, same as the head button.
      button(page,'Practise this topic ›','tn-practice',
        ()=>onPractice&&onPractice(section));
      page.scrollIntoView({block:'start'});
    }
    const start=data.sections.find(s=>s.syllabus===syllabus)||data.sections[0];
    if(start)show(start);
    return {show};
  }
  return {render};
})();
