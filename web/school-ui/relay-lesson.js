'use strict';
// Only catalogue IDs cross the publication boundary. Classroom examples
// and private, individual checkmarks use the same immutable card IDs.
window.RelayLesson=(()=>{
  function add(p,tag,cls='',text){
    const e=document.createElement(tag);e.className=cls;
    if(text!=null)e.textContent=text;
    p.append(e);return e;
  }
  const box=(p,cls)=>add(p,'div',cls);
  function button(p,cls,label,fn,glyph){
    const b=add(p,'button',cls);b.type='button';b.onclick=fn;
    if(glyph)add(b,'i','ti ti-'+glyph).setAttribute('aria-hidden','true');
    b.append(label);return b;
  }
  function select(p,cls,title){
    const s=add(p,'select',cls);s.setAttribute('aria-label',title);return s;
  }
  const source=set=>set.source==='teacher'?'Teacher picks':'Examples';
  const label=t=>window.CardStudio.label(t);
  const cardsOf=set=>Array.isArray(set?.cards)?set.cards.filter(c=>c&&typeof c==='object'):[];
  const progress=set=>cardsOf(set).filter(c=>c.checked).length;

  async function home(hint){
    // Do not block the recommended practice or cache a child's activity.
    try{
      const set=await api('/v1/community/lesson');
      if(!hint.isConnected||leaving)return;
      const n=progress(set);
      hint.textContent=source(set)+' · '+(n>=3?'Your turn to write a question':n?'Practised '+n+'/3 · Continue':'Study three, write one');
    }catch{/* The board itself offers retry. */}
  }
  function show(lead,d,teacher,actions){
    const set=d.lesson;
    const next=lead.querySelector('.rl-next');
    if(!set){
      button(lead,'co-link ls-retry','Reload examples',actions.reload,'refresh');
      return;
    }
    const panel=box(lead,'ls-panel');
    panel.dataset.source=set.source;
    const n=progress(set);
    const track=box(panel,'ls-track');
    add(track,'strong','ls-source',source(set));
    for(const [i,card] of cardsOf(set).entries()){
      const unit=add(track,'span','ls-step');
      const checked=!!card.checked;
      unit.dataset.checked=String(checked);
      const num=add(unit,'b','',checked?'✓':i+1);
      if(checked){num.setAttribute('role','img');num.setAttribute('aria-label','Practised this week');}
      unit.append(label(card.topic));
    }
    const bar=box(panel,'ls-actions');
    const primary=teacher?set.source==='system':
      n<3&&(set.source==='teacher'||!(Array.isArray(d.topics)?d.topics:[]).some(t=>t&&t.peers&&!t.checked));
    const cls=primary?'co-main ':'ls-light ';
    let start;
    if(teacher){
      start=button(bar,cls+'ls-config',set.source==='teacher'?'Manage cards':'Select class cards',actions.select,'adjustments-horizontal');
    }else{
      start=button(bar,cls+'ls-play',n>=3?'Practise again':n?'Continue · '+n+'/3':'Start',()=>actions.play(start),'stack-2');
    }
    if(!next)return;
    if(primary){
      next.classList.remove('co-main');next.classList.add('ls-light');
      bar.append(next);
    }else bar.prepend(next);
  }

  function edit(dialog,set,message){
    const form=box(dialog,'ls-editor');
    const custom=set.source==='teacher';
    const info=box(form,'ls-info');
    add(info,'strong','',source(set)+' · Ch. '+set.chapter);
    add(info,'p','','Choose one card per topic. Published sets are visible to the class. The chapter changes on Monday.');
    const byTopic=new Map();
    for(const c of (Array.isArray(set.choices)?set.choices:[]).filter(c=>c&&typeof c==='object')){
      if(!byTopic.has(c.topic))byTopic.set(c.topic,[]);
      byTopic.get(c.topic).push(c);
    }
    const chosen=cardsOf(set), slots=[];
    const grid=box(form,'ls-grid');
    for(const [i,card] of chosen.entries()){
      const slot=add(grid,'section','ls-slot');
      const header=box(slot,'ls-header');
      add(header,'b','ls-index',i+1);
      const topic=select(header,'ls-topic','Card '+(i+1)+' topic');
      for(const key of byTopic.keys())topic.add(new Option(label(key),key));
      const picker=select(header,'ls-card','Card '+(i+1)+' question');
      const question=add(slot,'p','ls-question'),answer=add(slot,'p','ls-answer');
      function update(){
        const current=chosen[i];
        topic.value=current.topic;
        const options=byTopic.get(current.topic)||[current];
        picker.replaceChildren();
        options.forEach((c,j)=>picker.add(new Option('Example '+(j+1),c.id)));
        picker.value=current.id;
        question.textContent=current.title;
        answer.textContent=current.body;
      }
      slots.push(update);
      topic.onchange=()=>{
        const key=topic.value;
        const swap=chosen.findIndex(c=>c.topic===key);
        if(swap>=0)[chosen[swap],chosen[i]]=[chosen[i],chosen[swap]];
        else chosen[i]=(byTopic.get(key)||[chosen[i]])[0];
        slots.forEach(fn=>fn());reset();
        if(swap>=0)note.textContent='Swapped with card '+(swap+1)+'.';
      };
      picker.onchange=()=>{
        const found=(byTopic.get(topic.value)||[]).find(c=>c.id===picker.value);
        if(found)chosen[i]=found;
        update();reset();
      };
      update();
    }
    const footer=box(form,'ls-footer');
    const note=add(footer,'p','ls-error');note.setAttribute('role','status');
    const bar=box(footer,'ls-buttons');
    const back=button(bar,'co-plain ls-back','Cancel',()=>{reset();(withdraw.hidden?submit:withdraw).focus({preventScroll:true});});
    const confirm=button(bar,'ls-danger ls-confirm','Withdraw',()=>commit([]));
    const withdraw=button(bar,'co-plain ls-withdraw','Withdraw selection',()=>{
      back.hidden=confirm.hidden=false;submit.hidden=withdraw.hidden=true;
      note.textContent='New sessions will use the default examples. Students already practising can finish their set.';
      back.focus();
    });
    const submit=button(bar,'co-main ls-publish',custom?'Update selection':'Publish to class',()=>commit(chosen.map(c=>c.id)),'send');
    const reload=button(bar,'co-main ls-reload','View latest',async()=>{
      reload.disabled=true;
      try{
        const updated=await api('/v1/teacher/community/lesson');
        if(!form.isConnected||!dialog.open||leaving)return;
        if(!updated||typeof updated!=='object'||Array.isArray(updated)||!Array.isArray(updated.cards)
            ||!updated.cards.length||!updated.cards.every(c=>c&&typeof c==='object'))
          throw new Error('Could not load the latest selection. Your current editor is unchanged.');
        form.remove();edit(dialog,updated,message);
        dialog.scrollTop=0;dialog.querySelector('.ls-topic')?.focus({preventScroll:true});
      }catch(e){note.textContent=e.message;reload.disabled=false;
        if(document.activeElement===document.body&&reload.isConnected)reload.focus({preventScroll:true});}
    },'refresh');
    let pending,busy=false;
    function reset(){
      note.textContent='';
      submit.hidden=false;
      submit.disabled=custom&&chosen.every((c,i)=>cardsOf(set)[i]?.id===c.id);
      withdraw.hidden=!custom;
      back.hidden=confirm.hidden=reload.hidden=true;
    }
    reset();
    async function commit(ids){
      if(busy||!dialog.open||!form.isConnected)return;
      if(!pending||pending.card_ids.join()!==ids.join()){
        pending={start:set.start,revision:set.revision,card_ids:ids,request_id:crypto.randomUUID()};
      }
      busy=true;
      const wasFocused=form.contains(document.activeElement)?document.activeElement:null;
      const active=[...form.querySelectorAll('button:enabled,select:enabled')];
      active.forEach(n=>n.disabled=true);
      note.textContent='Saving…';
      try{
        const reply=await api('/v1/teacher/community/lesson','POST',pending);
        if(!form.isConnected||!dialog.open||leaving)return;
        dialog.close();
        message(reply.replayed?'Already saved. Loading your current selection.':ids.length?'Published. Students can start now.':'Withdrawn. Default examples restored.');
      }catch(e){
        if(!form.isConnected||!dialog.open||leaving)return;
        note.textContent=e.message||'Could not save. Try again later.';
        if(e.status===409){
          for(const b of bar.children)b.hidden=b!==reload;
          reload.disabled=false;reload.focus();return;
        }
        active.forEach(n=>n.disabled=false);busy=false;
        if(wasFocused&&document.activeElement===document.body&&wasFocused.isConnected&&
          !wasFocused.disabled&&!wasFocused.hidden)wasFocused.focus({preventScroll:true});
      }
    }
  }

  function finish(done,session,dialog,share,misses){
    const options=cardsOf(session.set).filter(c=>(Array.isArray(session.topics)?session.topics:[]).some(t=>t&&t.topic===c.topic&&!t.pending));
    if(options.length){
      const panel=box(done,'ls-reflect');
      const heading=add(panel,'label','','Try a new example for your class');
      const topic=select(heading,'ls-pick','Choose a topic for your card');
      for(const c of options)topic.add(new Option(label(c.topic),c.topic));
      const hint=add(panel,'p','ls-prompt');
      const missed=misses.find(c=>options.includes(c));
      if(missed)topic.value=missed.topic;
      topic.onchange=()=>{hint.textContent=window.CardStudio.get(topic.value)?.prompt||'';};
      topic.onchange();
      button(panel,'co-main ls-create','Write a question',()=>{dialog.close();share(topic.value);},'pencil');
    }else add(done,'small','co-sub','You have submissions in review for all three topics. Try another topic for now.');
    const back=button(done,'co-plain','Back to class relay',()=>dialog.close());
    back.focus({preventScroll:true});
  }
  return {home,source,show,edit,finish};
})();
