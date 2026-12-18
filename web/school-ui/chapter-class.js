'use strict';
window.ChapterClass=(()=>{
  const states={first:'首次答对',retry:'订正通过',pending:'尚未通过',unseen:'未做'};
  const tabs={plan:'讲评建议',skills:'24 项技能',students:'学生明细'};
  const add=(parent,tag,style,value)=>{
    const el=document.createElement(tag);
    if(style)el.className=style;
    if(value!=null)el.textContent=value;
    parent.append(el);
    return el;
  };
  function icon(parent,name){
    add(parent,'i','ti ti-'+name).setAttribute('aria-hidden','true');
  }
  function button(parent,style,caption,action){
    const b=add(parent,'button',style,caption);
    b.type='button';
    b.onclick=action;
    return b;
  }
  const line=(p,cls='')=>add(p,'div',cls);
  const passed=entries=>entries.filter(s=>s==='first'||s==='retry').length;
  const touched=entries=>entries.some(s=>s!=='unseen');

  function mount(panel){
    if(role!=='teacher'||panel.querySelector('.cc-entry'))return;
    const entry=button(panel,'cc-entry','',()=>open(panel));
    entry.setAttribute('aria-haspopup','dialog');
    icon(entry,'report-analytics');
    const words=add(entry,'span');
    add(words,'strong','','第一章 · 数据表示');
    add(words,'small','','查看易错点、打卡和每位学生的进度');
    icon(entry,'chevron-right');
  }

  function open(panel){
    if(leaving||role!=='teacher'||panel.hidden||panel.querySelector('.cc-dialog'))return;
    const dlg=add(panel,'dialog','cc-dialog');
    dlg.setAttribute('aria-label','第一章班级练习');
    const bar=line(dlg,'cc-bar');
    const heading=line(bar);
    add(heading,'small','cc-kicker','第一章  /  数据表示');
    add(heading,'h2','','班级练习');
    const stamp=add(bar,'span','cc-stamp');
    const close=button(bar,'cc-close','',()=>dlg.close());
    icon(close,'x');
    close.setAttribute('aria-label','关闭班级练习');
    const nav=add(dlg,'nav','cc-tabs');
    nav.setAttribute('aria-label','练习统计');
    const buttons={};
    for(const [key,label] of Object.entries(tabs)){
      buttons[key]=button(nav,'cc-tab',label,()=>show(key));
    }
    const status=add(dlg,'div','cc-status','正在读取练习进度…');
    status.setAttribute('role','status');
    const body=line(dlg,'cc-body');
    body.tabIndex=0;
    body.setAttribute('aria-label','练习详情');
    let page='plan',filter=null,selected=null,data=null,busy=false,last='',paperUnit=0;
    const expanded=new Set();
    const active=()=>dlg.open&&dlg.isConnected&&!panel.hidden&&role==='teacher'&&!leaving;
    const example=(host,i)=>{
      const skill=data.skills[i];
      if(window.SkillLab?.open){
        const b=button(host,'cc-teach','课堂演示',()=>{
          window.SkillLab.open(panel,{topic:skill.topic,skill:skill.step,label:skill.label,teacher:true});
        });
        b.setAttribute('aria-label',skill.label+' · 课堂演示');
        icon(b,'presentation-analytics');
      }
    };
    function show(key,i=null,unit=0){
      paperUnit=unit;
      page=key;
      filter=key==='students'?i:null;
      selected=key==='plan'?i:null;
      paint();
      body.scrollTop=0;
      if(i!==null)body.focus({preventScroll:true});
    }
    function measure(host,skill){
      const row=line(host,'cc-measure');
      for(const [key,name] of Object.entries(states)){
        const cell=line(row,'cc-count cc-'+key);
        add(cell,'strong','',skill[key]);
        add(cell,'small','',name);
      }
    }
    function choose(host,i,caption){
      const skill=data.skills[i];
      const row=button(host,'cc-row','',()=>show('plan',i));
      row.dataset.skill=i;
      const text=add(row,'span','cc-row-text');
      add(text,'small','',skill.topic);
      add(text,'strong','',skill.label);
      add(row,'span','cc-brief',caption);
      icon(row,'chevron-right');
    }
    function paperSummary(){
      const counts=data.members.filter(m=>m.papers?.length);
      if(!counts.length)return;
      const info=add(body,'details','cc-papers');
      const heading=add(info,'summary');
      add(heading,'strong','','原卷小练');
      add(heading,'span','',counts.length+' 人练过');
      icon(heading,'chevron-down');
      add(info,'p','cc-help','同一人同一考点只算一次。待跟进表示仍有小问没通过。仅核对指定答案，不计入整题分。');
      for(let u=1;u<=6;u++){
        const learners=counts.filter(m=>m.papers.some(p=>p.unit===u));
        if(!learners.length)continue;
        const pending=learners.filter(m=>m.papers.some(p=>p.unit===u&&p.state==='pending'));
        const after=pending.filter(m=>m.papers.some(p=>p.unit===u&&p.state==='pending'&&p.after_group));
        const b=button(info,'cc-row','',()=>show('students',null,u));
        const text=line(b,'cc-row-text');
        add(text,'strong','',data.skills[4*(u-1)].topic);
        add(text,'small','',learners.length+' 人尝试'+(after.length?' · 其中 '+after.length+' 人在短练通过后仍卡住':''));
        add(b,'span','cc-brief '+(pending.length?'cc-pending':'cc-first'),
          pending.length?pending.length+' 人待跟进':'所练均通过');
        icon(b,'chevron-right');
      }
    }
    function plan(){
      const {skills,priorities,strengths,members}=data;
      const i=selected??priorities[0];
      if(i!=null){
        const skill=skills[i],n=members.length-skill.unseen;
        const card=add(body,'section','cc-card');
        add(card,'small','cc-kicker',(selected==null?'建议先讲':'查看技能')+'   /   '+skill.topic);
        add(card,'h3','',skill.label);
        const message=skill.pending?skill.pending+' 人尝试后还没通过，建议用新例子分步讲解。':
          skill.retry?skill.retry+' 人订正后通过，可以换个例子再检验一次。':
          n?n+' 人练过，首次都答对了。':'还没有人练过，可以先演示一遍。';
        add(card,'p','cc-copy',message);
        measure(card,skill);
        if(skill.example){
          const ex=skill.example;
          const note=line(card,'cc-example');
          add(note,'strong','',ex.count+' 人的首次作答触发同一提示 · '+ex.title);
          add(note,'p','',ex.prompt);
          const more=add(note,'details');
          add(more,'summary','','展开讲解');
          add(more,'p','',ex.why);
        }
        const actions=line(card,'cc-actions');
        example(actions,i);
        button(actions,'cc-link','查看学生明细',()=>show('students',i));
        if(selected!==null)button(actions,'cc-link','返回建议',()=>show('plan'));
      }else{
        const card=line(body,'cc-card');
        const started=members.filter(m=>touched(m.basics)).length;
        const topic=Array.from({length:6},(_,i)=>({
          unit:i+1,
          count:members.filter(m=>m.papers?.some(p=>p.unit===i+1&&p.state==='pending')).length,
        })).sort((a,b)=>b.count-a.count)[0];
        if(topic.count){
          const title=skills[(topic.unit-1)*4].topic;
          add(card,'small','cc-kicker','建议先讲   /   原卷小练');
          add(card,'h3','',title);
          add(card,'p','cc-copy',topic.count+' 人还没通过这个考点的原卷小问。可以先让学生圈出题干中的条件，再独立试一次。');
          const actions=line(card,'cc-actions');
          button(actions,'cc-link','查看学生明细',()=>show('students',null,topic.unit));
        }else{
          add(card,'h3','',started?'基础练习暂时没有错题':'从第一组开始');
          add(card,'p','cc-copy',started?'目前已做的基础题均为首次答对。可以查看还没练到的技能。':
            '学生在第一章路线中提交基础练习后，这里会列出需要讲评的技能。现在可以先演示存储单位换算。');
          const actions=line(card,'cc-actions');
          if(!started)example(actions,0);
          button(actions,'cc-link','查看 24 项技能',()=>show('skills'));
        }
      }
      const rest=priorities.filter(index=>index!==i).slice(0,2);
      if(rest.length){
        add(body,'h3','cc-sub','接下来可以讲');
        for(const index of rest){
          const s=skills[index];
          choose(body,index,s.pending?s.pending+' 人待通过':s.retry+' 人已订正');
        }
      }
      if(strengths.length){
        add(body,'h3','cc-sub','已练的学生均首次答对');
        for(const index of strengths.slice(0,2)){
          choose(body,index,skills[index].first+' 人练过');
        }
      }
      const attempted=members.filter(m=>touched(m.mixed)).length;
      const completed=members.filter(m=>passed(m.mixed)===6).length;
      const eligible=members.filter(m=>passed(m.basics)===24).length;
      paperSummary();
      const box=line(body,'cc-mixed');
      icon(box,'flag');
      const copy=line(box);
      add(copy,'strong','','综合挑战 · 另计 6 题');
      add(copy,'p','',eligible+' 人解锁，'+attempted+' 人开始，'+completed+' 人完成。');
      add(body,'p','cc-foot','每人每项只计一次。优先讲尚未通过人数多的技能，人数相同时参考订正人数。未做不算答错，短练不计考试成绩。');
    }
    function skills(){
      add(body,'p','cc-help','按人数统计基础练习。选一项查看讲解与学生明细。');
      let unit,group;
      data.skills.forEach((s,i)=>{
        if(unit!==s.unit){
          unit=s.unit;
          add(body,'h3','cc-sub',unit+' · '+s.topic);
          group=line(body,'cc-group');
          const labels=line(group,'cc-grid cc-labels');
          add(labels,'span','','技能');
          for(const [key,name] of Object.entries(states)){
            const label=add(labels,'span','cc-'+key);
            label.append(name.slice(0,2));
            if(name.length>2)add(label,'span','cc-tail',name.slice(2));
          }
        }
        const row=button(group,'cc-grid cc-skill','',()=>show('plan',i));
        row.dataset.skill=i;
        add(row,'span','',s.label);
        const a11y=[s.label];
        for(const [key,name] of Object.entries(states)){
          add(row,'span',s[key]?'cc-'+key:'cc-zero',s[key]);
          a11y.push(name+s[key]+'人');
        }
        row.setAttribute('aria-label',a11y.join('，'));
        icon(row,'chevron-right');
      });
    }
    function person(group,member,n){
      const item=add(group,'details','cc-person');
      item.open=expanded.has(n);
      item.ontoggle=()=>{
        if(!item.isConnected)return;
        if(item.open)expanded.add(n);else expanded.delete(n);
      };
      const row=add(item,'summary');
      const who=add(row,'span','cc-row-text');
      add(who,'strong','',member.name);
      add(who,'small',member.checked_in?'cc-first':'cc-unseen',member.checked_in?'今天已打卡':'今天未打卡');
      const counts=add(row,'span','cc-row-text');
      if(paperUnit){
        const items=member.papers.filter(p=>p.unit===paperUnit);
        const blocked=items.some(p=>p.state==='pending');
        add(counts,'strong',blocked?'cc-pending':'cc-first',blocked?'待跟进':'所练均通过');
        add(counts,'small','','已通过 '+items.filter(p=>p.state!=='pending').length+' / '+items.length);
      }else if(filter!==null){
        const state=member.basics[filter];
        add(counts,'strong','cc-'+state,states[state]);
      }else{
        add(counts,'strong','','基础 '+passed(member.basics)+' / 24');
        add(counts,'small','','综合 '+passed(member.mixed)+' / 6');
      }
      icon(row,'chevron-down');
      const more=line(item,'cc-person-more');
      const drills=(member.papers||[]).filter(p=>!paperUnit||p.unit===paperUnit);
      if(drills.length){
        add(more,'strong','','原卷小练 · 已通过 '+drills.filter(p=>p.state!=='pending').length+' / '+drills.length);
        for(const p of drills){
          const r=line(more,'cc-paper-item');
          const ref=navigation.describe({id:p.question_id}).label;
          add(r,'strong','',ref+' '+p.part);
          add(r,'span','cc-'+p.state,states[p.state]);
          add(r,'small','',data.skills[(p.unit-1)*4].topic+
            (p.after_group?' · 先完成短练':' · 作答时未完成本组短练'));
        }
      }
      if(paperUnit)return;
      const details={};
      for(const key of Object.keys(states))details[key]=member.basics.filter(s=>s===key).length;
      add(more,'strong','','基础练习 · 已通过 '+passed(member.basics)+' 项');
      measure(more,details);
      for(const key of ['pending','retry']){
        const labels=data.skills.filter((s,i)=>member.basics[i]===key).map(s=>s.label);
        if(labels.length)add(more,'p','',states[key]+'　'+labels.join('、'));
      }
      const done=passed(member.mixed);
      add(more,'strong','','综合挑战 · 已通过 '+done+' / 6');
      if(touched(member.mixed)){
        const mixed=line(more,'cc-round');
        member.mixed.forEach((state,i)=>{
          const part=line(mixed);
          add(part,'span','',data.skills[i*4].topic);
          add(part,'span','cc-'+state,states[state]);
        });
      }else add(more,'p','',details.unseen||details.pending?'完成 24 项基础练习后解锁。':'已解锁，还没有开始。');
    }
    function students(){
      const lead=line(body,'cc-student-head');
      if(paperUnit){
        add(lead,'h3','cc-sub',data.skills[(paperUnit-1)*4].topic+' · 原卷小练');
        button(lead,'cc-link','返回讲评',()=>show('plan'));
        add(body,'p','cc-help','只列出已尝试这组小问的学生。展开可查看题号、通过情况与答题先后。');
        const group=line(body,'cc-group');
        data.members.forEach((m,n)=>{if(m.papers.some(p=>p.unit===paperUnit))person(group,m,n);});
        return;
      }
      add(lead,'h3','cc-sub',filter===null?'全班进度':data.skills[filter].label);
      if(filter!==null){
        button(lead,'cc-link','返回讲解',()=>show('plan',filter));
      }
      add(body,'p','cc-help','打卡涵盖全部练习，按上海时间统计。展开学生可查看第一章基础题和综合挑战。');
      const group=line(body,'cc-group');
      data.members.forEach((m,n)=>person(group,m,n));
    }

    function paint(){
      for(const key of Object.keys(tabs))buttons[key].setAttribute('aria-pressed',String(key===page));
      body.replaceChildren();
      if(!data)return;
      stamp.textContent='今日打卡 '+data.members.filter(m=>m.checked_in).length+' / '+data.members.length;
      stamp.title=data.day+' · 上海时间，含其他章节';
      if(!data.members.length){
        add(body,'p','cc-help','目前没有可查看的学生。');
        return;
      }
      if(page==='plan')plan();
      else if(page==='skills')skills();
      else students();
    }
    async function update(){
      if(!active()||busy||document.hidden||panel.querySelector('.sl-demo[open]'))return;
      busy=true;
      try{
        const report=await api('/v1/teacher/chapter-class');
        if(!active())return;
        const signature=JSON.stringify(report);
        if(signature===last)return;
        if(panel.querySelector('.sl-demo[open]'))return;
        if(data&&data.members.map(m=>m.name).join('\n')!==report.members.map(m=>m.name).join('\n'))expanded.clear();
        const pos=body.scrollTop;
        const open=body.querySelector('.cc-example details')?.open;
        const paperExpanded=body.querySelector('.cc-papers')?.open;
        const was=selected??data?.priorities[0];
        last=signature;data=report;
        status.hidden=true;
        paint();
        const details=body.querySelector('.cc-example details');
        if(open&&details&&was===(selected??data.priorities[0]))details.open=true;
        if(paperExpanded&&body.querySelector('.cc-papers'))body.querySelector('.cc-papers').open=true;
        body.scrollTop=pos;
      }catch(e){
        if(!active())return;
        if(e.status===401||e.status===403){dlg.close();return;}
        last='';data=null;stamp.textContent='';
        body.replaceChildren();expanded.clear();
        status.hidden=false;
        status.textContent='暂时无法读取进度，稍后会自动重试。';
      }finally{busy=false;}
    }
    function visibility(){if(!document.hidden)update();}
    const timer=setInterval(()=>{
      if(active())update();
      else if(dlg.open)dlg.close();
      else clearInterval(timer);
    },15000);
    document.addEventListener('visibilitychange',visibility);
    dlg.onclose=()=>{
      clearInterval(timer);
      document.removeEventListener('visibilitychange',visibility);
      dlg.remove();
    };
    paint();
    dlg.showModal();
    update();
  }
  return {mount};
})();
