'use strict';
// The teacher picker, daily recap and study plan share one topic map.
window.Daily=(()=>{
  const display=value=>window.CSEnglish?.text?.(value)??value;
  const topics=['数制与单位','补码运算','字符编码','图像表示','声音采样','数据压缩'];
  const glyphs=['binary','math-function','typography','photo','headphones','box'];
  const title=topic=>display(window.StudyPlan.topicName(topic));
  const dailyUrl='/v1/daily-path?guided=true&quick=true';
  function glyph(topic){
    return glyphs[topics.indexOf(topic)]||({Arrays:'table',Records:'books',Files:'book-2',
      Stack:'stack-2','Linked list':'link','Circular queue':'refresh','跟踪表':'table','模块结构图':'sitemap'})[topic]||'bulb';
  }
  let home,modal,content,path,busy=false,cursor=0,loadId=0,dayTimer,shortcutRow;
  function node(p,tag,cls='',str){
    const n=document.createElement(tag);
    if(cls)n.className=cls;
    if(str!=null)n.textContent=display(str);
    p.append(n);return n;
  }
  const div=(p,cls)=>node(p,'div',cls);
  function icon(p,key){
    const i=node(p,'i','ti ti-'+key);i.setAttribute('aria-hidden','true');return i;
  }
  function btn(p,label,click,cls='dy-go',key){
    const b=node(p,'button',cls,label);b.type='button';b.onclick=click;
    if(key)b.prepend(icon(b,key));
    return b;
  }
  function artwork(p){
    const img=node(p,'img','dy-pic');img.src='/ui/trail.svg';img.alt='';
  }
  function mount(p){
    home=node(p,'section','dy dy-home');home.id='today';home.hidden=true;
    document.addEventListener('visibilitychange',()=>{
      if(!document.hidden&&!el('revision').hidden&&!modal?.open)refresh();
    });
    refresh();
  }
  function nextRoll(){
    clearTimeout(dayTimer);
    const next=Date.parse(path.day+'T00:00:00+08:00')+86400000;
    if(!Number.isFinite(next))return;
    dayTimer=setTimeout(()=>{
      if(!leaving&&!document.hidden&&!modal?.open)refresh();
    },Math.max(next-Date.now()+1000,60000));
  }
  async function refresh(){
    if(leaving||role!=='student'||busy||modal?.open)return;
    const id=++loadId;
    try{
      const updated=await api(dailyUrl);
      if(id!==loadId||leaving)return;
      path=updated;paint();nextRoll();
    }catch(e){
      if(id===loadId&&!leaving)window.StudyPlan?.daily(null);
      if(home&&id===loadId&&!leaving){
        home.hidden=false;home.replaceChildren();
        btn(home,'Reload challenge',refresh,'dy-ghost','refresh');
      }
    }
  }
  function shortcut(p){
    shortcutRow=div(p,'dy dy-shortcut');setShortcut();
    if(!home||el('revision').hidden)refresh();
  }
  function setShortcut(){
    if(!shortcutRow?.isConnected)return;
    shortcutRow.replaceChildren();
    const b=btn(shortcutRow,'',open,'dy-mini');
    icon(b,path?.finished?'circle-check':'bolt');
    node(b,'strong','',path?.finished?'Daily challenge complete':'Daily three');
    node(b,'span','',path?path.completed+' / 3':'Daily three');
    node(b,'b','',path?.finished?'Review  →':'Start  →');
  }
  function paint(){
    window.StudyPlan?.daily(path);
    setShortcut();
    if(!home)return;
    home.hidden=false;home.replaceChildren();
    const top=div(home,'dy-line');
    node(top,'span','dy-kicker','DAILY CHALLENGE  /  9618');
    const progress=node(top,'span','dy-xp',path.completed+' / 3');
    progress.prepend(icon(progress,'bolt'));
    const grid=div(home,'dy-walk');
    const msg=div(grid,'dy-intro');
    node(msg,'h2','',path.finished?'All three complete!':'Daily three');
    const now=path.steps[path.completed];
    node(msg,'p','',path.finished?'Review the solutions, then try a past-paper question.':'Start with '+title(now.topic)+' · '+display(now.reason));
    btn(msg,path.finished?'See results':path.completed||now.tries?'Resume':'Start challenge',open,'dy-go','arrow-right');
    const trail=div(grid,'dy-trail');
    for(const [i,s] of path.steps.entries()){
      const c=div(trail,'dy-point '+s.status);
      const circle=div(c,'dy-orb');
      icon(circle,s.status==='passed'?'check':s.status==='locked'?'lock':glyph(s.topic));
      node(c,'span','',title(s.topic));
      node(c,'small','',s.status==='passed'?'Passed':s.status==='locked'?'Step '+(i+1):'Up next');
    }
  }
  async function open(){
    if(leaving||role!=='student'||modal?.open)return;
    if(!modal){
      modal=node(document.body,'dialog','dy dy-modal');modal.setAttribute('aria-labelledby','dy-title');
      modal.oncancel=e=>{if(busy)e.preventDefault();};
      modal.onclose=()=>{
        if(modal.open)return;
        loadId++;cursor++;modal.replaceChildren();
        window.Community?.refresh();window.StudyPlan?.refresh(false);refresh();
      };
    }
    modal.replaceChildren();
    const top=div(modal,'dy-line');
    node(top,'h2','','Daily three · Mixed review').id='dy-title';
    btn(top,'',()=>{if(!busy)modal.close();},'dy-close','x').setAttribute('aria-label','Close challenge');
    content=div(modal,'dy-content');
    modal.showModal();
    await reload();
  }
  async function reload(message){
    const id=++loadId;
    content.replaceChildren();node(content,'p','dy-explain','Preparing your daily three…');
    try{
      const v=await api(dailyUrl);
      if(!modal.open||id!==loadId||leaving)return;
      path=v;paint();nextRoll();
      if(path.finished)await finish();
      else draw(message);
    }catch(e){
      if(!modal.open||id!==loadId)return;
      content.replaceChildren();node(content,'p','dy-error',e.message);
      btn(content,'Reconnect',()=>reload(),'dy-go','refresh');
    }
  }
  function stages(data){
    const p=div(content,'dy-progress');
    for(let i=0;i<3;i++)node(p,'span',i<data.completed?'dy-ok':i===data.completed?'dy-current':'');
    p.setAttribute('aria-label','Completed today · '+data.completed+' / 3');
  }
  function draw(message){
    const id=++cursor;
    const index=path.completed;
    const step=path.steps[index];
    content.replaceChildren();stages(path);
    const header=div(content,'dy-header');
    icon(header,glyph(step.topic));
    const copy=div(header,'');
    const guide=path.guide?.[index];
    node(copy,'b','','Step '+(index+1)+'  ·  '+title(step.topic));
    node(copy,'p','',(guide?.chapter?'Ch. '+guide.chapter+' · ':'')+display(step.reason));
    const tag=node(header,'span','dy-label','Up to 3 XP');
    tag.title='Daily limit of 100 XP, Shanghai time';
    const origin=guide?.paper;
    if(origin?.point){
      const point=origin.point;
      const why=div(content,'dy-origin');
      node(why,'span','',navigation.describe({id:origin.question_id}).label+' '+point.part+' · '+
        ({ai:'AI estimate',teacher:'Teacher mark',memory:'Teacher confirmed',history:'Past mark'})[point.source]+' '+point.score+'/'+point.max_marks);
      node(why,'small','','Finish all three questions to revisit the original paper.');
    }else if(guide?.previous?.first_correct===false){
      node(content,'p','dy-retry-note','You needed a second try last time. Try a new version today.');
    }
    const form=node(content,'form','dy-form');
    const choices=step.options?.length>0;
    const stem=step.stem||step.prompt;
    const prompt=node(form,choices?'p':'label','dy-question'+(stem.includes('\n')?' dy-code':''),stem);
    prompt.id='dy-stem';prompt.lang='en';
    const enter=div(form,choices?'dy-options':'dy-input');
    const input=node(enter,'input');input.id='dy-answer';input.autocomplete='off';
    if(choices){
      enter.setAttribute('role','radiogroup');enter.setAttribute('aria-labelledby','dy-stem');
      input.type='hidden';
      for(const [n,option] of step.options.entries()){
        const row=node(enter,'label','dy-option');
        const radio=node(row,'input');radio.type='radio';radio.name='answer';radio.value=String(n+1);
        radio.required=true;radio.onchange=()=>{input.value=radio.value;};
        node(row,'b','',n+1);node(row,'span','',option).lang='en';
      }
    }else{
      prompt.htmlFor=input.id;input.required=true;
      input.placeholder='Your answer';input.maxLength=32;input.spellcheck=false;input.autocapitalize='off';
      node(enter,'span','',step.unit).id='dy-unit';input.setAttribute('aria-describedby','dy-unit');
    }
    function focusAnswer(){
      if(choices)(enter.querySelector('input:checked')||enter.querySelector('input[type=radio]')).focus({preventScroll:true});
      else input.focus({preventScroll:true});
    }
    const note=div(form,'dy-feedback');note.setAttribute('role','status');
    if(message)node(note,'p','dy-hint',message);
    if(step.hint&&!window.MistakeGuide?.show(note,step.guide,step.hint)&&!message)node(note,'p','dy-hint',step.hint);
    const error=node(form,'p','dy-error');error.setAttribute('role','alert');
    const submit=btn(form,'Check answer',null,'dy-go');submit.type='submit';
    let pending;
    const close=modal.querySelector('.dy-close');
    function completed(reply){
      input.disabled=true;submit.remove();note.replaceChildren();
      const changed=!reply.correct&&reply.explanation;
      const recovered=reply.correct&&!step.tries&&guide?.previous?.first_correct===false;
      if(reply.correct||changed||!window.MistakeGuide?.show(note,reply.guide,reply.hint)){
        const box=div(note,reply.correct?'dy-success':'dy-hint');
        const heading=node(box,'strong','',reply.correct?(recovered?'First try this time!':'Correct'):changed?'Review the solution, then try a new question':'Try again');
        heading.prepend(icon(heading,reply.correct?'circle-check':'bulb'));
        node(box,'p','',reply.explanation||reply.hint);
      }
      const next=btn(form,reply.correct?(path.finished?'See results':'Next step'):changed?'Try a new question':'Try again',()=>{
        if(path.finished)finish();else draw();
      },'dy-go');
      if(reply.correct){
        const track=content.querySelector('.dy-progress');
        track.children[index].className='dy-ok';
      }
      next.focus({preventScroll:true});next.scrollIntoView({block:'nearest'});
    }
    form.onsubmit=async e=>{
      e.preventDefault();
      if(busy||input.disabled||!modal.open||id!==cursor)return;
      const answer=input.value.trim();if(!answer){error.textContent='Enter an answer first.';return;}
      if(!pending||pending.answer!==answer)pending={day:path.day,index,topic:step.topic,tries:step.tries,answer,...(path.quick?{quick:true}:{}),request_id:crypto.randomUUID()};
      error.textContent='';busy=true;input.readOnly=submit.disabled=close.disabled=true;
      if(choices)for(const radio of enter.querySelectorAll('[type=radio]'))radio.disabled=true;
      try{
        const reply=await api('/v1/daily-path/check','POST',pending);
        if(reply.correct)window.StudyPlan?.checkin();
        if(!modal.open||id!==cursor||leaving)return;
        const prior=path.guide;
        path=reply.path;
        // Keep only stable topic metadata across a receipt. Re-read paper links after marking.
        path.guide=path.steps.map((s,i)=>prior?.[i]?.topic===s.topic?
          {chapter:prior[i].chapter,topic:s.topic,previous:prior[i].previous}:null);
        paint();completed(reply);
        if(!path.finished){
          const snapshot=path;
          api(dailyUrl).then(v=>{
            if(snapshot===path&&v.day===path.day&&v.completed===path.completed&&id===cursor&&modal.open){
              path.guide=v.guide;paint();
            }
          }).catch(()=>{});
        }
      }catch(e){
        if(e.status===409){await reload('Your progress changed. Please answer the current question.');return;}
        error.textContent=e.status===422&&e.message.includes('object Object')?'Use the format given in the question.':display(e.message);
      }finally{
        busy=false;input.readOnly=submit.disabled=close.disabled=false;
        if(!input.disabled&&input.isConnected){
          if(choices)for(const radio of enter.querySelectorAll('[type=radio]'))radio.disabled=false;
          focusAnswer();if(!choices)input.select();
        }
      }
    };
    focusAnswer();modal.scrollTop=0;
  }
  async function finish(){
    const mark=++cursor;
    content.replaceChildren();stages(path);
    const banner=div(content,'dy-done');
    artwork(banner);
    const copy=div(banner,'');
    node(copy,'h3','','All three complete!');
    const tally=node(copy,'p','','Progress saved');
    const summary=div(content,'dy-review-stats');
    const first=path.steps.filter(s=>s.tries===1).length;
    node(summary,'strong','',first+' / 3 on the first try');
    const gains=node(summary,'span','',first===3?'All correct on the first try':'Passed on retry · '+(3-first));
    const rows=div(content,'dy-recap');
    const extras=new Map();
    for(const s of path.steps){
      const review=node(rows,'details');
      const summary=node(review,'summary');
      icon(summary,'circle-check');node(summary,'b','',title(s.topic));
      node(summary,'span','',s.tries===1?'First try':s.tries+' attempts');icon(summary,'chevron-down');
      node(review,'p','dy-original',s.prompt).lang='en';
      if(s.worked)node(review,'p','',s.worked);
      const extra=div(review,'dy-more');
      extras.set(s.topic,extra);
      // Leave the recap open underneath the editor. Only the topic travels.
      const practice=btn(extra,'Practise cards',()=>{modal.close();window.Community.practiceTopic(s.topic);},'dy-text dy-practice','stack-2');
      practice.setAttribute('aria-label','Practise cards · '+title(s.topic));
      const write=btn(extra,'Write a card',()=>window.Community.shareCard(s.topic),'dy-text dy-write','pencil');
      write.setAttribute('aria-label','Write a card · '+title(s.topic));
    }
    const follow=div(content,'dy-follow');
    const peers=div(content,'dy-peers');
    const footer=div(content,'dy-actions');
    const focus=[...path.steps].sort((a,b)=>b.tries-a.tries)[0];
    if(focus)btn(footer,'Write a '+title(focus.topic)+' card',()=>{modal.close();window.Community.shareCard(focus.topic);},'dy-ghost','pencil');
    btn(footer,'Done',()=>modal.close()).focus({preventScroll:true});
    modal.scrollTop=0;
    const active=()=>mark===cursor&&modal.open&&!leaving;
    const fresh=await api(dailyUrl).catch(()=>null);
    if(!active())return;
    if(fresh&&fresh.day!==path.day)return reload();
    const guide=fresh?.guide||[];
    const ordered=path.steps.map((step,i)=>({...step,...guide[i]})).sort((a,b)=>
      b.tries-a.tries||Number(b.paper?.kind==='part')-Number(a.paper?.kind==='part'));
    const progress=ordered.filter(s=>s.previous?.first_correct===false&&s.tries===1);
    if(progress.length)gains.textContent=progress.length+' previously missed, now correct on the first try';
    const openPaper=s=>{
      modal.close();
      const p=s.paper;
      window.StudyMap.guide(s.topic,{...p,focus:p.point?'Focus on '+p.point.part+' · '+p.focus:p.focus});
      navigation.openPractice(null,p.question_id);
    };
    for(const s of ordered){
      const p=s.paper;
      if(!p||StudyPlan.waiting(p.question_id))continue;
      const extra=extras.get(s.topic);
      extra.prepend(btn(extra,'Try a past paper',()=>openPaper(s),'dy-text','book-2'));
      if(follow.childElementCount)continue;
      const b=btn(follow,'',()=>openPaper(s),'dy-paper');
      icon(b,'book-2');
      const label=div(b,'');
      node(label,'strong','',({part:'Original paper',fresh:'New question',again:'Retry question'})[p.kind]+'  ·  '+title(s.topic));
      node(label,'span','',navigation.describe({id:p.question_id}).label+'  ·  Total '+p.max_marks+(p.max_marks===1?' mark':' marks'));
      if(p.point)node(label,'span','dy-point-score',p.point.part+' · Last time '+p.point.score+'/'+p.point.max_marks);
      if(p.focus)node(label,'span','',p.focus);
      icon(b,'arrow-right');
    }
    if(!fresh){
      btn(follow,'Reload past papers',finish,'dy-ghost','refresh');
    }
    api('/v1/study-growth?view=checkin').then(g=>{
      if(active()&&g.done)tally.textContent='Checked in · '+g.streak+'-day streak';
    }).catch(()=>{});
    const counts=await Promise.all(ordered.map(s=>window.Community.topicCount(s.topic)));
    if(!active())return;
    for(const [i,s] of ordered.entries()){
      if(!counts[i])continue;
      const open=()=>{modal.close();window.Community.openTopic(s.topic);};
      btn(extras.get(s.topic),'Class tips',open,'dy-text','messages');
      if(!peers.childElementCount)btn(peers,'Class tips for '+title(s.topic),open,'dy-community','messages');
    }
  }
  return {mount,shortcut,open,refresh};
})();
