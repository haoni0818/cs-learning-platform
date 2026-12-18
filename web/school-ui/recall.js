'use strict';
window.Recall=(()=>{
  const path='/v1/recall', tabs={due:'今天练',waiting:'待复习',kept:'已巩固'};
  let root,go,seq=0,last,ref=0;
  const node=(p,t,c='',s)=>{
    const n=document.createElement(t);n.className=c;
    if(s!=null)n.textContent=s;
    p.append(n);return n;
  };
  const box=(p,c)=>node(p,'div',c);
  function button(p,c,s,fn){
    const b=node(p,'button',c,s);b.type='button';b.onclick=fn;return b;
  }
  function icon(p,key){const n=node(p,'i','ti ti-'+key);n.setAttribute('aria-hidden','true');}
  function art(p){const n=node(p,'img','rc-art');n.src='/ui/recall-book.svg';n.alt='';n.width=210;n.height=156;}
  function current(id){return id===seq&&root&&!root.hidden&&!el('revision').hidden&&!leaving;}
  function dateLabel(d,day){
    const diff=(Date.parse(d)-Date.parse(day))/86400000;
    return diff===1?'明天':diff===0?'今天':diff===-1?'昨天':Number(d.slice(5,7))+'月'+Number(d.slice(8,10))+'日';
  }
  function origin(host,i,day){
    const paper=i.source==='paper';
    const line=node(host,'small','rc-origin');
    const label=paper?'原卷小练':i.source==='daily'?'每日三题':'第一章短练';
    node(line,'span','rc-source',label);
    if(paper&&i.question_id){
      line.dataset.paper='';
      const ref=navigation.describe({id:i.question_id}).label+(i.part||'');
      node(line,'span','rc-ref',ref);
    }
    node(line,'span','rc-age',dateLabel(i.source_day,day)+(paper?'订正':'记录'));
  }
  function topicText(i){
    // Paper topics are opaque lookup keys. Only the public name belongs on screen.
    const topic=i.source==='paper'?i.display_topic:i.topic;
    return topic&&i.label!==topic?topic:'';
  }
  function focusTitle(n){
    n.tabIndex=-1;n.focus({preventScroll:true});
  }
  function drawEntry(){
    for(const b of document.querySelectorAll('.rc-entry')){
      const d=last;
      b.querySelector('small').textContent=!d?'换一道题，看看自己还记不记得':
        d.due?'今天有 '+d.due+' 项可以复习':d.waiting?dateLabel(d.next_on,d.day)+'再来复习 · '+d.waiting+' 项待练':
        d.kept?'已巩固 '+d.kept+' 项':'自动收集练习错题';
      b.querySelector('b').textContent=d?.due?'去复习':'查看';
    }
  }
  async function refresh(){
    if(role!=='student'||leaving)return;
    const id=++ref;
    try{const data=await api(path+'/summary');if(id===ref&&!leaving){last=data;drawEntry();}}
    catch{if(id===ref){last=null;drawEntry();}}
  }
  function entry(p){
    const b=button(p,'rc-entry '+(p.id==='sp-records'?'rc-record-link':'rc-launch'),'',()=>go('recall'));
    art(b);const label=box(b,'rc-copy');
    node(label,'strong','','我的错题本');node(label,'small');node(b,'b');icon(b,'chevron-right');drawEntry();
  }
  function mount(fn){
    go=fn;
    document.addEventListener('visibilitychange',()=>{
      if(!document.hidden&&!leaving&&!el('revision').hidden){
        if(current(seq)&&root.querySelector('.rc-hero'))load();
        else if(!current(seq))refresh();
      }
    });
  }
  function header(text,fn){
    root.replaceChildren();el('revision').scrollTop=0;
    const bar=box(root,'rc-bar');
    const back=button(bar,'rc-back','',fn);icon(back,'arrow-left');back.append(text);
    node(bar,'span','','个人复习 · 9618');
  }
  function fail(owner,err,fn){
    const m=node(owner,'p','rc-error',err.status===409?'进度已经更新，请查看最新安排。':'暂时没有连上，请重试。');
    m.setAttribute('role','alert');
    button(owner,'rc-btn',err.status===409?'查看安排':'重试',fn);
  }
  async function load(next=false){
    const id=++seq;
    header('返回今天',()=>go('today'));
    node(root,'p','rc-loading','正在整理复习安排…');
    try{
      const d=await api(path);
      if(!current(id))return;
      last=d;ref++;drawEntry();
      const due=next&&d.items.find(i=>i.status==='due'&&
        (next===true||(i.topic===next.topic&&i.skill===next.skill)));
      if(due)return play(due);
      board(d);
    }catch(e){if(current(id)){root.querySelector('.rc-loading')?.remove();fail(root,e,()=>load(next));}}
  }
  function meter(p,stage,m=box(p,'rc-meter')){
    m.replaceChildren();m.setAttribute('role','img');m.setAttribute('aria-label','已连续答对 '+stage+' 次，目标 3 次');
    for(let i=0;i<3;i++)node(m,'span',i<stage?'rc-fill':'');
    node(m,'small','','连续答对 '+stage+' / 3');return m;
  }
  function board(d){
    header('返回今天',()=>go('today'));
    const hero=box(root,'rc-hero'),copy=box(hero,'rc-copy');
    node(copy,'small','rc-kicker','我的错题本');
    const first=d.items.find(i=>i.status==='due');
    const next=d.waiting?dateLabel(d.next_on,d.day):'';
    const complete=d.kept&&!first&&!next;
    const done=!first&&d.reviewed_today>0;
    hero.dataset.state=complete||done?'done':first?'due':next?'waiting':'empty';
    const title=first?'今天练 '+d.due+' 项':complete?'全部巩固了':done?'今天的复习完成了':
      next?next+'再练':'从第一道练习开始';
    const heading=node(copy,'h2','',title);
    const summary=first?'先练「'+first.label+'」，换一道题试试。':
      complete?d.kept+' 项都已连续答对三次。可在下方回看解法。':
      done?'今天已练 '+d.reviewed_today+' 项。'+(next?'下次复习在'+next+'。':''):
      next?'到时会有同考点的新题，试试能不能独立做对。':
      '章节短练和每日三题做错的考点会自动记下。原卷小练答错后，先订正，明天再练一道新题。';
    node(copy,'p','',summary);
    if(first)button(copy,'rc-btn rc-start',d.reviewed_today?'继续复习':'开始复习',()=>play(first));
    else if(done||complete)button(copy,'rc-btn','回到今天',()=>go('today'));
    else button(copy,'rc-btn','去练第一章',()=>go('chapter1'));
    art(hero);
    if(!d.items.length){
      const empty=box(root,'rc-empty');
      node(empty,'h3','','怎样算巩固了？');
      const route=box(empty,'rc-route');
      for(const [delay,step] of [['隔 1 天','第一次回练'],['再隔 3 天','第二次回练'],['再隔 7 天','第三次回练']]){
        const stop=box(route,'rc-stop');node(stop,'strong','',delay);node(stop,'small','',step);
      }
      node(empty,'p','','同一考点连续答对三次，就会放进「已巩固」。答错了，明天重新开始。');
    }else{
      const nav=box(root,'rc-nav'),list=box(root,'rc-list'),controls={};
      function select(status){
        list.replaceChildren();
        for(const [key,b] of Object.entries(controls))b.setAttribute('aria-pressed',String(key===status));
        for(const i of d.items.filter(i=>i.status===status)){
          const row=box(list,'rc-item');row.dataset.source=i.source;row.dataset.skill=i.skill;
          if(i.source!=='paper')row.dataset.topic=i.topic;
          origin(row,i,d.day);
          const line=box(row,'rc-line');
          const c=box(line,'rc-copy');
          const name=node(c,'h3','',i.label);
          const topic=topicText(i);
          if(topic)node(name,'small','',topic);
          meter(c,i.stage);
          if(status==='due'){
            const b=button(line,'rc-play','练一题',()=>play(i));
            b.setAttribute('aria-label','练一题 · '+i.label);icon(b,'chevron-right');
          }else{
            const date=node(line,'span','rc-date');
            if(status==='kept'){icon(date,'circle-check');date.append('已巩固');}
            else date.append(dateLabel(i.due_on,d.day)+'练');
          }
          if(status!=='due'&&i.review){
            const detail=node(row,'details','rc-detail');
            node(detail,'summary','',(i.last_on?dateLabel(i.last_on,d.day):'上次')+(i.last_correct?'答对了':'答错了')+' · 回看解法');
            node(detail,'p','rc-english',i.review.prompt);
            node(detail,'p','',i.review.worked);
            window.MistakeGuide.recap(detail,i.review.reminder);
          }
        }
        if(!list.children.length)node(list,'p','rc-empty',({due:'今天没有到期的复习。',waiting:'暂无待复习的题。',kept:'连续三次独立答对同一项，就会出现在这里。'})[status]);
      }
      for(const [key,name] of Object.entries(tabs)){
        const b=button(nav,'rc-tab',name,()=>select(key));controls[key]=b;b.dataset.status=key;
        node(b,'span','',d[key]);
      }
      select(d.due?'due':d.waiting?'waiting':'kept');
    }
    node(root,'p','rc-private',d.items.length?'仅自己可见 · 隔天开始，答对后再隔 3 天、7 天复习。答错明天重试。':'错题本仅自己可见。');
    focusTitle(heading);
  }
  async function play(i){
    const id=++seq;
    header('返回错题本',()=>load());
    const panel=box(root,'rc-panel');
    const loading=node(panel,'p','rc-loading','正在准备同考点的新题…');
    loading.setAttribute('role','status');
    try{
      const q=await api(path+'/item?'+new URLSearchParams({topic:i.topic,skill:i.skill}));
      if(!current(id))return;
      loading.remove();
      origin(panel,i,q.day);
      const skill=box(panel,'rc-skill');
      const topic=topicText(i);
      node(skill,'strong','',i.label+(topic?' · '+topic:''));
      const progress=meter(skill,q.stage);
      const heading=node(panel,'h2','rc-english',q.stem||q.prompt);
      const form=node(panel,'form','rc-form');
      let input,selected='',busy=false,pending;
      const choices=[];
      if(q.options.length){
        for(const [n,label] of q.options.entries()){
          const b=button(form,'rc-option','',()=>{
            if(busy)return;selected=String(n+1);
            choices.forEach(k=>k.setAttribute('aria-pressed',String(k===b)));
            send.disabled=false;note.textContent='';
          });
          b.dataset.index=n+1;b.setAttribute('aria-pressed','false');
          node(b,'b','',n+1);node(b,'span','',label);choices.push(b);
        }
      }else{
        const label=node(form,'label','rc-input');
        node(label,'span','','你的答案'+(q.unit?' · '+q.unit:''));
        input=node(label,'input','rc-answer');input.autocomplete='off';input.spellcheck=false;
        input.maxLength=32;input.autocapitalize='off';input.setAttribute('autocorrect','off');
        input.inputMode=q.format==='binary'?'numeric':'text';input.enterKeyHint='done';
        input.placeholder=({binary:'保留前导零',hex:'输入十六进制数',letter:'注意字母大小写',
          words:'用空格分隔英文单词',rle:'每组先写次数，再写颜色字母'})[q.format]||'输入整数，无需填写单位';
        input.oninput=()=>{send.disabled=!input.value.trim();note.textContent='';};
      }
      const note=node(form,'p','rc-error');note.setAttribute('role','alert');
      const send=node(form,'button','rc-btn rc-submit','检查答案');send.type='submit';send.disabled=true;
      if(input){
        note.id='rc-format';input.setAttribute('aria-describedby',note.id);
        input.onfocus=()=>send.scrollIntoView({block:'nearest'});
      }
      focusTitle(heading);
      const fields=[send,...(input?[input]:choices)];
      form.onsubmit=async e=>{
        e.preventDefault();
        const answer=input?input.value.trim():selected;
        if(!answer||busy||!current(id))return;
        if(pending?.answer!==answer)pending={topic:i.topic,skill:i.skill,token:q.token,request_id:crypto.randomUUID(),answer};
        busy=true;note.textContent='';fields.forEach(n=>n.disabled=true);
        try{
          const r=await api(path+'/check','POST',pending);
          if(!current(id))return;
          const more=last?.due>1;
          pending=null;ref++;last=null;send.remove();meter(skill,r.stage,progress);
          const result=box(panel,'rc-result');result.setAttribute('role','status');
          result.dataset.ok=String(r.correct);
          const verdict=node(result,'h3','');
          icon(verdict,r.correct?'circle-check':'bulb');
          verdict.append(r.stage===3?'连续答对三次，已巩固！':r.correct?'答对了！':'再看看这一步');
          if(r.due_on)node(result,'b','rc-schedule',dateLabel(r.due_on,r.day)+'换题再练'+
            (r.correct?'，再答对 '+(3-r.stage)+' 次就巩固了。':'，从第一轮开始。'));
          node(result,'p','',r.worked);window.MistakeGuide.recap(result,r.reminder);
          button(panel,'rc-btn rc-next',more?'练下一题':'查看复习安排',()=>load(more)).focus({preventScroll:true});
          panel.querySelector('.rc-next').scrollIntoView({block:'nearest'});
        }catch(e){
          if(!current(id))return;
          if(e.status===409){
            send.remove();note.textContent='这道题的进度已更新。';
            button(panel,'rc-btn','查看最新进度',()=>load());return;
          }
          busy=false;fields.forEach(n=>n.disabled=false);
          if(e.status===422){
            pending=null;note.textContent=e.message&&!e.message.includes('[object')?e.message:'请检查格式和位数，没有消耗复习机会。';
            input?.focus();send.scrollIntoView({block:'nearest'});
          }
          else{note.textContent='未能确认结果。请保留答案重试。';send.textContent='重试';}
          return;
        }
        window.StudyPlan?.changed?.();
      };
    }catch(e){
      if(!current(id))return;
      if(e.status===409)return load();
      loading.remove();fail(panel,e,()=>play(i));
    }
  }
  return {mount,entry,refresh,open(p,autoPlay=false){root=p;load(autoPlay);},leave(){seq++;root?.replaceChildren();root=null;}};
})();
