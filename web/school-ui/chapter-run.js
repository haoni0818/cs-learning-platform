'use strict';
window.ChapterRun=(()=>{
  const path='/v1/chapter-run';
  const symbols=['binary','math-function','typography','photo','headphones','box','sparkles'];
  const guide=['对齐单位，再切换进制','从位权读出正负','从字符走到字节','像素、色深与文件头','采样率、时长与声道','算出实际节省的空间','用六道新题再试一次'];
  let root,launch,toFocus,seq=0,summary,refreshing,last=0;
  function node(p,tag,cls='',value){
    const n=document.createElement(tag);n.className=cls;
    if(value!=null)n.textContent=value;
    p.append(n);return n;
  }
  const box=(p,cls)=>node(p,'div',cls);
  function icon(p,k){const i=node(p,'i','ti ti-'+k);i.setAttribute('aria-hidden','true');return i;}
  function button(p,cls,text,handler,key){
    const b=node(p,'button',cls);b.type='button';
    if(key)icon(b,key);if(text)b.append(text);b.onclick=handler;return b;
  }
  function art(p){
    const img=node(p,'img','cr-art');img.src='/ui/chapter-flag.svg';img.alt='';
    img.width=240;img.height=176;
  }
  function active(id){return root&&!root.hidden&&!el('revision').hidden&&!leaving&&id===seq;}
  function top(){el('revision').scrollTop=0;}
  function mount(go,focus){
    launch=go;toFocus=focus;
    document.addEventListener('visibilitychange',()=>{
      if(!document.hidden&&!leaving&&role==='student'&&!el('revision').hidden){
        if(active(seq)&&root.querySelector('.cr-world'))load(null,'map',false);
        else if(document.querySelector('#sp-today:not([hidden]) .cr-launch'))refresh(true);
      }
    });
  }
  function updateEntry(){
    const b=document.querySelector('.cr-launch');
    if(!b||leaving)return;
    const done=summary?.completed||0,full=done===30;
    b.querySelector('b').textContent=full?'回看解法':summary?.started?'继续练习':'开始练习';
    b.querySelector('.cr-entry-count').textContent=summary?.started?done+' / 30 题':'6 个考点 · 1 次综合挑战';
    b.querySelectorAll('.cr-mini i').forEach((n,i)=>n.style.setProperty('--part',
      ((summary?.units?.[i]||0)/(i===6?6:4))*100+'%'));
  }
  async function refresh(force=false){
    if(refreshing||(!force&&summary&&Date.now()-last<6000))return;
    refreshing=true;const before=seq;
    try{
      const result=await api(path+'/summary');
      if(!leaving&&before===seq){summary=result;last=Date.now();updateEntry();}
    }catch{/* The standalone route still retries when opened. */}
    finally{refreshing=false;}
  }
  function entry(parent){
    const b=button(parent,'cr-launch','',launch);
    art(b);
    const name=box(b,'cr-entry-copy');
    node(name,'strong','','第一章 · 数据表示');
    node(name,'span','cr-entry-count','6 个考点 · 1 次综合挑战');
    const strip=box(name,'cr-mini');strip.setAttribute('aria-hidden','true');
    for(let i=0;i<7;i++)node(strip,'i');
    node(b,'b','','开始练习');icon(b,'chevron-right');
    updateEntry();refresh();
  }
  let direct=false;
  function open(p,unit){
    root=p;direct=Number.isInteger(unit)&&unit>=1&&unit<=7;
    load(direct?unit:null,direct?'play':'map');
  }
  function back(page){
    if(direct)heading(page,'回到今天',()=>window.StudyPlan.go('today'));
    else heading(page,'返回路线',()=>load(null,'map'));
  }
  function leave(){
    seq++;root?.replaceChildren();root=null;
  }
  function heading(p,label,action){
    const bar=box(p,'cr-top');
    button(bar,'cr-back',label,action,'arrow-left');
    node(bar,'span','','9618  /  CHAPTER 01');
  }
  function meter(p,num,total){
    const m=box(p,'cr-meter');m.setAttribute('role','progressbar');
    m.setAttribute('aria-label','通过题数');m.setAttribute('aria-valuemin','0');
    m.setAttribute('aria-valuemax',total);m.setAttribute('aria-valuenow',num);
    const fill=node(m,'i');fill.style.width=(num/total*100)+'%';
  }
  function flag(p,symbol,caption){
    const l=box(p,'cr-kicker');icon(l,symbol);l.append(caption);return l;
  }
  function info(e){
    return e.status&&e.status!==422||e.status===422&&!e.message.includes('object Object')?
      e.message:'暂时无法确认进度，请检查网络后重试。';
  }
  async function load(unit,view,scroll=true){
    const id=++seq;
    if(!root||leaving)return;
    if(!root.children.length)node(root,'p','cr-wait','正在读取第一章进度…');
    root.setAttribute('aria-busy','true');
    root.querySelectorAll('button').forEach(b=>b.disabled=true);
    try{
      const data=await api(path+(unit?'?unit='+unit:''));
      if(!active(id))return;
      summary={completed:data.completed,started:data.completed>0||data.units.some(x=>x.mistakes),
        units:data.units.map(x=>x.completed)};
      last=Date.now();updateEntry();
      root.replaceChildren();
      if(scroll)top();
      if(view==='map')world(data);
      else if(data.current)exercise(data,id);
      else if(data.units[data.selected-1].status==='complete')finish(data);
      else world(data);
    }catch(e){
      if(!active(id))return;
      root.replaceChildren();
      heading(root,'回到今天',()=>window.StudyPlan.go('today'));
      const fail=box(root,'cr-paper cr-oops');node(fail,'p','',info(e));
      button(fail,'cr-btn','重新读取',()=>load(unit,view),'refresh');
    }finally{if(root&&id===seq)root.removeAttribute('aria-busy');}
  }
  function world(data){
    const u=data.units[data.selected-1],mixed=u.unit===7,done=u.status==='complete';
    const container=box(root,'cr-world');
    heading(container,'回到今天',()=>window.StudyPlan.go('today'));
    const banner=box(container,'cr-banner');
    const hero=box(banner,'cr-hero-copy');
    flag(hero,'book-2','第一章复习');
    node(hero,'h2','','数据表示');
    const total=box(hero,'cr-total');
    meter(total,data.completed,30);node(total,'strong','',data.completed+' / 30');
    art(banner);
    const area=box(container,'cr-area');
    const road=node(area,'section','cr-road');
    const label=box(road,'cr-road-title');
    node(label,'h3','','练习路线');
    const groups=data.units.filter(item=>item.unit!==7&&item.status==='complete').length;
    node(label,'small','',data.finished?'全章已完成':groups===6?'综合挑战已解锁':'已完成 '+groups+' / 6 组');
    const trail=box(road,'cr-trail');
    for(const item of data.units){
      const pick=item.unit===u.unit,locked=item.status==='locked',passed=item.status==='complete';
      const b=button(trail,'cr-node cr-tone-'+item.unit,'',()=>{
        if(pick){root.querySelector('.cr-start')?.focus();return;}
        load(item.unit,'map',false);
      });
      b.dataset.unit=item.unit;b.dataset.status=item.status;
      b.setAttribute('aria-pressed',String(pick));b.disabled=locked;
      const next=item.unit===data.recommended&&!passed&&!locked;
      if(next)b.setAttribute('aria-current','step');
      const bubble=box(b,'cr-bubble');icon(bubble,locked?'lock':passed?'check':symbols[item.unit-1]);
      const meta=box(b,'cr-stop');
      node(meta,'strong','',item.topic);
      node(meta,'small','',locked?'完成 6 组后解锁':guide[item.unit-1]);
      if(!locked){
        const count=item.completed+' / '+item.count;
        node(b,'span','cr-number',passed?'已通过':next?'下一步':item.completed?count:'');
        if(next||passed)b.setAttribute('aria-label',item.topic+'，'+guide[item.unit-1]+'，'+(next?'下一步，':'')+'已通过 '+count+' 题');
      }
    }
    const side=node(area,'aside','cr-preview cr-tone-'+u.unit);
    const intro=box(side,'cr-intro');
    const group=box(intro,'cr-school');
    icon(group,symbols[u.unit-1]);
    const section=box(intro,'');
    node(section,'small','',(mixed?'最后一关':'第 '+u.unit+' 组')+' · '+(done?'已通过':u.completed?'已通过 '+u.completed+' / '+u.count+' 题':'共 '+u.count+' 题'));
    node(section,'h3','',u.topic);
    node(side,'p','cr-why',data.recommended===u.unit?data.reason:
      done?'这一组已通过，随时可以回看解法。':guide[u.unit-1]+'。');
    const entries=box(side,'cr-list');
    for(const step of data.steps){
      const state=step.completed?'passed':step.step===u.completed?'now':'later';
      const row=box(entries,'cr-part cr-'+state);
      if(step.completed)icon(row,'circle-check');else node(row,'span','',step.step+1);
      node(row,'strong','',mixed?step.topic:step.label);
      if(state==='now')node(row,'small','',data.current?.tries?'继续':'下一题');
    }
    const go=button(side,'cr-btn cr-start',done?'回看这组':u.completed||data.current?.tries?'继续练习':mixed?'开始综合挑战':'开始练习',()=>load(u.unit,'play'));
    icon(go,'arrow-right');
    window.PaperDrill.entry(side);
    node(side,'p','cr-private','每次检查后自动保存进度。短练不计考试分或 XP。');
    if(el('revision').scrollTop>0&&window.innerWidth<=810)side.scrollIntoView({block:'nearest'});
  }
  function exercise(data,id){
    const q=data.current,g=data.units[q.unit-1],mixed=q.unit===7;
    const page=box(root,'cr-exercise cr-tone-'+q.unit);
    back(page);
    const bar=box(page,'cr-strip');
    node(bar,'strong','',g.topic);meter(bar,q.step,g.count);
    node(bar,'span','',q.step+1+' / '+g.count);
    const sheet=node(page,'article','cr-paper');
    const tag=flag(sheet,symbols[mixed?q.step:q.unit-1],q.label);
    if(q.revisit)node(tag,'span','cr-revisit','易错再练');
    node(sheet,'h2','cr-question',q.prompt).lang='en';
    if(q.worked){
      const details=node(sheet,'details','cr-prior');
      node(details,'summary','','上一道的解法');
      node(details,'div','cr-previous',q.previous_prompt);
      node(details,'p','',q.worked);
    }
    window.SkillLab?.mount(sheet,q);
    const form=node(sheet,'form','cr-form');
    const hint={binary:'按位输入，保留开头的 0',hex:'输入两个十六进制位',letter:'注意字母大小写',denary:'输入整数，无需写单位'};
    const line=box(form,'cr-answer-label');
    const label=node(line,'label','','你的答案');label.htmlFor='cr-input';
    node(line,'small','',hint[q.format]);
    const field=box(form,'cr-input');
    const answer=node(field,'input','cr-answer');
    answer.id='cr-input';answer.required=true;answer.maxLength=32;answer.spellcheck=false;answer.autocomplete='off';answer.autocapitalize='off';
    answer.placeholder=q.format==='binary'?'0 / 1':q.format==='hex'?'00 – FF':q.format==='letter'?'a – z':'在此填写';
    if(q.format==='binary'||q.format==='denary'&&q.topic!=='补码运算')answer.inputMode='numeric';
    node(field,'span','',q.unit_label);
    const keys=box(form,'cr-keys');
    if(q.format==='binary'||q.format==='hex'){
      for(const n of q.format==='binary'?['0','1']:['A','B','C','D','E','F']){
        button(keys,'cr-key',n,()=>{
          if(answer.disabled||answer.value.length>=32)return;
          answer.setRangeText(n,answer.selectionStart,answer.selectionEnd,'end');
          answer.dispatchEvent(new Event('input'));answer.focus();
        });
      }
      const del=button(keys,'cr-key cr-del',q.format==='hex'?'删':'删除',()=>{
        const {selectionStart:a,selectionEnd:b}=answer;
        answer.setRangeText('',a===b?Math.max(0,a-1):a,b,'end');
        answer.dispatchEvent(new Event('input'));answer.focus();
      });
      del.setAttribute('aria-label','删除一位');
    }else keys.hidden=true;
    const error=node(form,'p','cr-error');error.setAttribute('role','alert');
    let attempt=q.tries,pending,busy=false;
    const feed=box(sheet,'cr-feedback');feed.setAttribute('role','status');feed.hidden=true;
    const foot=box(sheet,'cr-foot');
    const submit=button(foot,'cr-btn cr-submit','检查答案',()=>form.requestSubmit(),'check');
    submit.disabled=true;
    function feedback(ok,changed,text,guide){
      feed.replaceChildren();feed.hidden=false;feed.dataset.kind=ok?'right':changed?'show':'hint';
      if(!ok&&!changed&&window.MistakeGuide?.show(feed,guide,text))return;
      flag(feed,ok?'circle-check':changed?'book-2':'bulb',ok?'答对了':changed?'看懂这一步，再换一道':'再试一次');
      node(feed,'p','',text);
    }
    if(q.hint)feedback(false,false,q.hint,q.guide);
    answer.addEventListener('input',()=>{
      error.textContent='';submit.disabled=busy||!answer.value.trim();
    });
    form.onsubmit=async e=>{
      e.preventDefault();
      if(busy||!active(id)||submit.disabled)return;
      const value=answer.value.trim();
      if(!value)return;
      if(!pending||pending.answer!==value||pending.tries!==attempt)
        pending={unit:q.unit,step:q.step,tries:attempt,answer:value,request_id:crypto.randomUUID()};
      busy=true;error.textContent='';submit.disabled=true;answer.disabled=true;
      for(const n of keys.children)n.disabled=true;
      try{
        const r=await api(path+'/check','POST',pending);
        if(!active(id))return;
        attempt=r.tries;pending=null;summary=null;last=0;
        feedback(r.correct,r.changed,r.worked||r.hint,r.guide);
        if(r.correct||r.changed){
          foot.replaceChildren();keys.hidden=true;
          const go=button(foot,'cr-btn cr-next',r.changed?'换题再试':q.step+1===g.count?'查看本组结果':'下一题',()=>load(q.unit,'play'));
          icon(go,'arrow-right');go.focus({preventScroll:true});
          if(r.correct){
            window.StudyPlan.checkin();
            bar.querySelector('.cr-meter i').style.width=((q.step+1)/g.count*100)+'%';
            bar.querySelector('.cr-meter').setAttribute('aria-valuenow',q.step+1);
          }
        }else{
          busy=false;answer.disabled=false;answer.select();
          for(const n of keys.children)n.disabled=false;
          submit.disabled=false;submit.textContent='再检查一次';
        }
        foot.scrollIntoView({block:'nearest'});
      }catch(e){
        if(!active(id))return;
        error.textContent=info(e);
        if(e.status===409){
          foot.replaceChildren();
          button(foot,'cr-btn cr-sync','查看最新进度',()=>load(q.unit,'play'),'refresh');
        }else{
          busy=false;submit.disabled=false;answer.disabled=false;
          for(const n of keys.children)n.disabled=false;
          if(e.status===422){pending=null;answer.focus();}
        }
      }
    };
  }
  function finish(data){
    const g=data.units[data.selected-1],mixed=g.unit===7;
    const page=box(root,'cr-complete cr-tone-'+g.unit);
    back(page);
    const sheet=box(page,'cr-paper');
    const hero=box(sheet,'cr-victory');
    const copy=box(hero,'cr-win-copy');
    flag(copy,'sparkles',mixed?'第一章练习之星':'第 '+g.unit+' 组完成');
    node(copy,'h2','',mixed?'30 题全部通过':g.topic+' · '+g.count+'/'+g.count);
    const first=data.steps.filter(s=>!s.mistakes).length;
    const result=first===g.count?'全部一次答对！':first?first+' 题一次答对，'+(g.count-first)+' 题订正后通过':'订正后全部答对了！';
    node(copy,'p','cr-recap',(mixed?'综合挑战 · ':'')+result);
    const stamp=node(copy,'p','cr-stamp');
    art(hero);
    if(mixed){
      const clean=data.units.reduce((n,u)=>n+u.first_try,0);
      const totals=box(sheet,'cr-overall');
      for(const [v,k] of [[clean,'全章一次答对'],[30-clean,'订正后通过']]){
        const cell=box(totals,'');node(cell,'b','',v+' 题');node(cell,'span','',k);
      }
    }
    stamp.hidden=true;
    api('/v1/study-growth?view=checkin').then(d=>{
      if(!d.done||!stamp.isConnected||leaving)return;
      stamp.hidden=false;icon(stamp,'circle-check');
      stamp.append('今天已打卡 · 连续 '+d.streak+' 天');
    }).catch(()=>{ /* The solved exercises remain accessible offline. */ });
    const review=node(sheet,'details','cr-solutions');
    const label=node(review,'summary','');
    const title=node(label,'span','cr-gains-title',mixed?'综合挑战考点':'本组练习考点');
    const reveal=node(title,'span','cr-reveal','回看解法');
    icon(reveal,'chevron-down');
    const gains=node(label,'span','cr-gains');
    for(const step of data.steps){
      const skill=node(gains,'span','');
      icon(skill,'circle-check');skill.append(mixed?step.topic:step.label);
    }
    const details=box(review,'cr-worked');
    for(const step of data.steps){
      const d=node(details,'details','');
      const summary=node(d,'summary','');
      icon(summary,step.mistakes?'refresh':'circle-check');
      node(summary,'strong','',step.label);node(summary,'small','',step.mistakes?'已订正':'一次答对');
      icon(summary,'chevron-down');
      node(d,'p','cr-previous',step.prompt);node(d,'p','',step.worked);
      window.MistakeGuide?.recap(d,step.reminder);
    }
    const links=box(sheet,'cr-links');
    if(!mixed){
      if(!data.finished){
        const next=data.units[data.recommended-1];
        const action=next.unit===7?(next.completed||next.mistakes?'继续综合挑战':'开始综合挑战'):'继续下一组 · '+next.topic;
        icon(button(links,'cr-btn cr-advance',action,()=>load(null,'play')),'arrow-right');
      }
      if(data.finished)button(links,'cr-btn cr-practice','同考点真题和闪卡',()=>toFocus(g.topic),'book-2');
      window.PaperDrill.entry(links,g.unit);
      const more=node(links,'details','cr-more');
      node(more,'summary','','更多练习');
      if(!data.finished)button(more,'cr-share-look cr-practice','同考点真题和闪卡',()=>toFocus(g.topic),'book-2');
      button(more,'cr-share','写张卡给同学',()=>window.Community.shareCard(g.topic),'pencil');
    }else{
      const most=[...data.steps].sort((a,b)=>b.mistakes-a.mistakes||
        data.units[b.step].mistakes-data.units[a.step].mistakes)[0];
      button(links,'cr-btn cr-practice','去练真题 · '+most.topic,()=>toFocus(most.topic),'book-2');
      window.PaperDrill.entry(links,most.step+1);
    }
    button(links,'cr-exit','结束练习',()=>window.StudyPlan.go('today'));
    node(sheet,'p','cr-private','练习进度已保存，不计入考试成绩。');
  }
  return {mount,entry,open,leave};
})();
