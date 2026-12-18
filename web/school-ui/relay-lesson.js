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
  const source=set=>set.source==='teacher'?'老师选卡':'平台示范';
  const label=t=>window.CardStudio.label(t);
  const progress=set=>set.cards.filter(c=>c.checked).length;

  async function home(hint){
    // Do not block the recommended practice or cache a child's activity.
    try{
      const set=await api('/v1/community/lesson');
      if(!hint.isConnected||leaving)return;
      const n=progress(set);
      hint.textContent=source(set)+' · '+(n===3?'练完啦，轮到你出题':n?'已练 '+n+'/3，继续练习':'练三张，出一题');
    }catch{/* The board itself offers retry. */}
  }
  function show(lead,d,teacher,actions){
    const set=d.lesson;
    const next=lead.querySelector('.rl-next');
    if(!set){
      button(lead,'co-link ls-retry','重新读取示范卡',actions.reload,'refresh');
      return;
    }
    const panel=box(lead,'ls-panel');
    panel.dataset.source=set.source;
    const n=progress(set);
    const track=box(panel,'ls-track');
    add(track,'strong','ls-source',source(set));
    for(const [i,card] of set.cards.entries()){
      const unit=add(track,'span','ls-step');
      const checked=!!card.checked;
      unit.dataset.checked=String(checked);
      const num=add(unit,'b','',checked?'✓':i+1);
      if(checked)num.setAttribute('aria-label','本周练过');
      unit.append(label(card.topic));
    }
    const bar=box(panel,'ls-actions');
    const primary=teacher?set.source==='system':
      n<3&&(set.source==='teacher'||!d.topics.some(t=>t.peers&&!t.checked));
    const cls=primary?'co-main ':'ls-light ';
    let start;
    if(teacher){
      start=button(bar,cls+'ls-config',set.source==='teacher'?'管理选卡':'为全班选卡',actions.select,'adjustments-horizontal');
    }else{
      start=button(bar,cls+'ls-play',n===3?'再练三张':n?'继续练 · '+n+'/3':'开始练习',()=>actions.play(start),'stack-2');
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
    add(info,'strong','',source(set)+' · 第 '+set.chapter+' 章');
    add(info,'p','','每个考点选一张。发布后全班可见，下周一自动换章。');
    const byTopic=new Map();
    for(const c of set.choices){
      if(!byTopic.has(c.topic))byTopic.set(c.topic,[]);
      byTopic.get(c.topic).push(c);
    }
    const chosen=[...set.cards], slots=[];
    const grid=box(form,'ls-grid');
    for(const [i,card] of chosen.entries()){
      const slot=add(grid,'section','ls-slot');
      const header=box(slot,'ls-header');
      add(header,'b','ls-index',i+1);
      const topic=select(header,'ls-topic','第 '+(i+1)+' 张的考点');
      for(const key of byTopic.keys())topic.add(new Option(label(key),key));
      const picker=select(header,'ls-card','第 '+(i+1)+' 张的示范题');
      const question=add(slot,'p','ls-question'),answer=add(slot,'p','ls-answer');
      function update(){
        const current=chosen[i];
        topic.value=current.topic;
        const options=byTopic.get(current.topic);
        picker.replaceChildren();
        options.forEach((c,j)=>picker.add(new Option('例题 '+(j+1),c.id)));
        picker.value=current.id;
        question.textContent=current.title;
        answer.textContent=current.body;
      }
      slots.push(update);
      topic.onchange=()=>{
        const key=topic.value;
        const swap=chosen.findIndex(c=>c.topic===key);
        if(swap>=0)[chosen[swap],chosen[i]]=[chosen[i],chosen[swap]];
        else chosen[i]=byTopic.get(key)[0];
        slots.forEach(fn=>fn());reset();
        if(swap>=0)note.textContent='已与第 '+(swap+1)+' 张交换位置。';
      };
      picker.onchange=()=>{
        chosen[i]=byTopic.get(topic.value).find(c=>c.id===picker.value);
        update();reset();
      };
      update();
    }
    const footer=box(form,'ls-footer');
    const note=add(footer,'p','ls-error');note.setAttribute('role','status');
    const bar=box(footer,'ls-buttons');
    const back=button(bar,'co-plain ls-back','取消',reset);
    const confirm=button(bar,'ls-danger ls-confirm','确认撤回',()=>commit([]));
    const withdraw=button(bar,'co-plain ls-withdraw','撤回选卡',()=>{
      back.hidden=confirm.hidden=false;submit.hidden=withdraw.hidden=true;
      note.textContent='撤回后，学生新开的练习将使用平台示范。已开始的自测可以继续。';
      back.focus();
    });
    const submit=button(bar,'co-main ls-publish',custom?'更新选卡':'发布给全班',()=>commit(chosen.map(c=>c.id)),'send');
    const reload=button(bar,'co-main ls-reload','查看最新版本',async()=>{
      reload.disabled=true;
      try{
        const updated=await api('/v1/teacher/community/lesson');
        if(!form.isConnected||!dialog.open||leaving)return;
        form.remove();edit(dialog,updated,message);
        dialog.scrollTop=0;dialog.querySelector('.ls-topic').focus({preventScroll:true});
      }catch(e){note.textContent=e.message;reload.disabled=false;}
    },'refresh');
    let pending,busy=false;
    function reset(){
      note.textContent='';
      submit.hidden=false;
      submit.disabled=custom&&chosen.every((c,i)=>set.cards[i].id===c.id);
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
      const active=[...form.querySelectorAll('button:enabled,select:enabled')];
      active.forEach(n=>n.disabled=true);
      note.textContent='正在保存…';
      try{
        const reply=await api('/v1/teacher/community/lesson','POST',pending);
        if(!form.isConnected||!dialog.open||leaving)return;
        dialog.close();
        message(reply.replayed?'这次操作已处理，正在读取当前选卡。':ids.length?'已发布，学生现在可以开始练习。':'已撤回，恢复平台示范。');
      }catch(e){
        if(!form.isConnected||!dialog.open||leaving)return;
        note.textContent=e.message||'未能保存，请稍后重试。';
        if(e.status===409){
          for(const b of bar.children)b.hidden=b!==reload;
          reload.disabled=false;reload.focus();return;
        }
        active.forEach(n=>n.disabled=false);busy=false;
      }
    }
  }

  function finish(done,session,dialog,share,misses){
    const options=session.set.cards.filter(c=>session.topics.some(t=>t.topic===c.topic&&!t.pending));
    if(options.length){
      const panel=box(done,'ls-reflect');
      const heading=add(panel,'label','','换个例子，考考同学');
      const topic=select(heading,'ls-pick','想为哪个考点出题？');
      for(const c of options)topic.add(new Option(label(c.topic),c.topic));
      const hint=add(panel,'p','ls-prompt');
      const missed=misses.find(c=>options.includes(c));
      if(missed)topic.value=missed.topic;
      topic.onchange=()=>{hint.textContent=window.CardStudio.get(topic.value).prompt;};
      topic.onchange();
      button(panel,'co-main ls-create','我来出一题',()=>{dialog.close();share(topic.value);},'pencil');
    }else add(done,'small','co-sub','三个考点都有投稿在审核，先看看其他考点吧。');
    const back=button(done,'co-plain','回到班级接力',()=>dialog.close());
    back.focus({preventScroll:true});
  }
  return {home,source,show,edit,finish};
})();
