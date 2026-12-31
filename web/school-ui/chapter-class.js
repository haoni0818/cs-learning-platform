'use strict';
window.ChapterClass=(()=>{
  const display=value=>window.CSEnglish?.text?.(value)??value;
  const states={first:'First try',retry:'Corrected',pending:'Pending',unseen:'Unseen'};
  const stateName=state=>Object.hasOwn(states,state)?states[state]:states.unseen;
  const stateClass=state=>'cc-'+(Object.hasOwn(states,state)?state:'unseen');
  const tabs={plan:'Teaching plan',skills:'Ch. 1 skills',students:'Students'};
  const add=(parent,tag,style,value)=>{
    const el=document.createElement(tag);
    if(style)el.className=style;
    if(value!=null)el.textContent=display(value);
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

  let refreshOpen;
  function mount(panel){
    if(role!=='teacher'||panel.querySelector('.cc-entry'))return;
    const entry=button(panel,'cc-entry','',()=>open(panel));
    entry.setAttribute('aria-haspopup','dialog');
    icon(entry,'report-analytics');
    const words=add(entry,'span');
    add(words,'strong','','Chapter practice');
    add(words,'small','','Chapters 1 and 2 · Check-ins and progress');
    icon(entry,'chevron-right');
  }

  function open(panel){
    if(leaving||role!=='teacher'||panel.hidden||panel.querySelector('.cc-dialog'))return;
    const dlg=add(panel,'dialog','cc-dialog');
    dlg.setAttribute('aria-label','Class practice for Chapters 1 and 2');
    const bar=line(dlg,'cc-bar');
    const heading=line(bar);
    add(heading,'small','cc-kicker','Chapters 1 and 2');
    add(heading,'h2','','Class practice');
    const stamp=add(bar,'span','cc-stamp');
    const close=button(bar,'cc-close','',()=>dlg.close());
    icon(close,'x');
    close.setAttribute('aria-label','Close class practice');
    const nav=add(dlg,'nav','cc-tabs');
    nav.setAttribute('aria-label','Practice results');
    const buttons={};
    for(const [key,label] of Object.entries(tabs)){
      buttons[key]=button(nav,'cc-tab',label,()=>show(key));
    }
    const status=add(dlg,'div','cc-status','Loading progress…');
    status.setAttribute('role','status');
    const body=line(dlg,'cc-body');
    body.tabIndex=0;
    body.setAttribute('aria-label','Practice details');
    let page='plan',filter=null,selected=null,data=null,busy=false,last='',paperUnit=0;
    let networkOpen=false;
    let editing=false,submitting=false,epoch=0,notice='',wake,lastRead=0;
    const expanded=new Set();
    const active=()=>dlg.open&&dlg.isConnected&&!panel.hidden&&role==='teacher'&&!leaving;
    function show(key,i=null,unit=0){
      if(submitting)return;
      editing=false;notice='';
      paperUnit=unit;
      page=key;
      filter=key==='students'?i:null;
      selected=key==='plan'?i:null;
      const hadFocus=body.contains(document.activeElement);
      paint();
      body.scrollTop=0;
      if(hadFocus||i!==null||key==='networks')body.focus({preventScroll:true});
    }
    function measure(host,skill){
      const row=line(host,'cc-measure');
      for(const [key,name] of Object.entries(states)){
        const cell=line(row,'cc-count cc-'+key);
        add(cell,'strong','',skill[key]);
        add(cell,'small','',name);
      }
    }
    function drillCounts(p){
      return p.first+' first try · '+p.retry+' corrected · '+p.pending+' open';
    }
    function networkTable(parent,students){
      const table=add(parent,'table','cc-net-table');
      table.setAttribute('aria-label',students?'Chapter 2 results by student':'Chapter 2 results by set');
      const head=add(add(table,'thead'),'tr');
      add(head,'th','',students?'Student':'Set').scope='col';
      for(const [key,short] of Object.entries({first:'First',retry:'Fixed',pending:'Open',unseen:'New'})){
        const cell=add(head,'th','cc-'+key,short);
        cell.scope='col';cell.title=states[key];
        cell.setAttribute('aria-label',states[key]);
      }
      const rows=add(table,'tbody');
      for(const item of students?data.members:data.networks.units){
        const counts=students?item.networks:item;
        const row=add(rows,'tr');
        const title=add(row,'th');
        title.scope='row';
        if(students){
          add(title,'strong').textContent=item.name;
          const done=counts.first+counts.retry;
          add(title,'small','',done+' / '+data.networks.total+' passed');
        }else title.textContent=item.title;
        for(const key of Object.keys(states)){
          add(row,'td',counts[key]?'cc-'+key:'cc-zero',counts[key]);
        }
        if(students&&counts.needs.length){
          const issue=add(rows,'tr','cc-net-needs');
          add(issue,'td','','Needs another try · '+counts.needs.join(', ')).colSpan=5;
        }
        if(students&&counts.papers){
          const p=counts.papers;
          const cell=add(add(rows,'tr','cc-net-drill'),'td');
          cell.colSpan=5;
          add(cell,'span','','Paper drills · '+drillCounts(p));
          if(p.needs.length)add(cell,'strong','cc-pending','Retry · '+p.needs.join(', '));
        }
      }
    }
    function networkSummary(){
      const n=data.networks;
      const box=add(body,'details','cc-net');
      box.open=networkOpen;
      box.ontoggle=()=>{if(box.isConnected)networkOpen=box.open;};
      const head=add(box,'summary');
      add(head,'strong','','Chapter 2 · Communication');
      const open=n.papers?.pending;
      const status=n.waiting?n.waiting+' to retry':open?open+(open===1?' drill open':' drills open'):
        !n.started&&n.papers?'Paper drills':n.started+' started';
      add(head,'span',n.waiting||open?'cc-pending':'',status);
      icon(head,'chevron-down');
      const contents=line(box,'cc-net-body');
      if(!n.started&&!n.papers){
        add(contents,'p','cc-help','No attempts yet. Students can start with LANs and WANs on the Chapter 2 path.');
        return;
      }
      const lead=line(contents,'cc-student-head');
      add(lead,'strong','',(n.papers?'Lessons · ':'')+n.started+' started · '+n.finished+' finished');
      button(lead,'cc-link','View students',()=>show('networks'));
      if(n.papers){
        const drills=line(contents,'cc-net-drills');
        add(drills,'strong','','Past paper drills');
        add(drills,'span','',drillCounts(n.papers));
        add(drills,'small','','One result per student per drill. Excluded from lesson totals and exam marks.');
      }
      if(!n.started)return;
      if(n.focus.length){
        const area=line(contents,'cc-net-focus');
        add(area,'strong','','Skills to revisit');
        for(const skill of n.focus){
          const r=line(area,'cc-result');
          const text=line(r);
          add(text,'small','',(skill.mixed?'Challenge · ':'')+skill.title);
          add(text,'strong','',skill.label);
          add(r,'span','cc-pending',skill.pending+' to retry');
        }
      }
      add(contents,'p','cc-help','Counts are questions across the class. Each set has three questions per student. The challenge has nine.');
      networkTable(contents,false);
      add(contents,'p','cc-foot','First try · Fixed after a retry · Open for retry · New or locked');
    }
    function networkStudents(){
      const head=line(body,'cc-student-head');
      add(head,'h3','cc-sub','Chapter 2 · Communication');
      button(head,'cc-link','Back to sets',()=>{
        networkOpen=true;show('plan');
        body.querySelector('.cc-net summary')?.focus({preventScroll:true});
      });
      add(body,'p','cc-help','Each student has 27 topic questions and a nine-question challenge. Open questions need another try.'+
        (data.networks.papers?' Paper drills are listed separately and do not affect exam marks.':''));
      networkTable(line(body,'cc-net-list'),true);
      add(body,'p','cc-foot','First try · Fixed after a retry · Open for retry · New or locked');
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
      add(heading,'strong','','Past papers');
      add(heading,'span','',counts.length+' attempted');
      icon(heading,'chevron-down');
      add(info,'p','cc-help','Each learner counts once per topic. A pending part needs a follow-up. These checks do not affect exam marks.');
      for(let u=1;u<=6;u++){
        const learners=counts.filter(m=>m.papers.some(p=>p.unit===u));
        if(!learners.length)continue;
        const pending=learners.filter(m=>m.papers.some(p=>p.unit===u&&p.state==='pending'));
        const after=pending.filter(m=>m.papers.some(p=>p.unit===u&&p.state==='pending'&&p.after_group));
        const b=button(info,'cc-row','',()=>show('students',null,u));
        const text=line(b,'cc-row-text');
        add(text,'strong','',data.skills[4*(u-1)]?.topic||'');
        add(text,'small','',learners.length+' attempted'+(after.length?' · '+after.length+' still stuck after completing the lesson':''));
        add(b,'span','cc-brief '+(pending.length?'cc-pending':'cc-first'),
          pending.length?pending.length+' pending':'All attempts passed');
        icon(b,'chevron-right');
      }
    }
    const checkNames={pending:'Waiting for answer',passed:'Correct',missed:'Missed'};
    const checkClass={pending:'cc-retry',passed:'cc-first',missed:'cc-pending'};
    const checkName=status=>Object.hasOwn(checkNames,status)?checkNames[status]:checkNames.pending;
    const checkStyle=status=>Object.hasOwn(checkClass,status)?checkClass[status]:checkClass.pending;
    const latest=(m,i)=>m.checks?.find(c=>c.index===i);
    const eligible=(m,i)=>m.basics[i]==='retry'&&m.recipient&&
      !(Array.isArray(m.checks)?m.checks:[]).some(c=>c.status==='pending')&&latest(m,i)?.status!=='passed';
    function checkSummary(c){
      return [c.passed&&c.passed+' correct',c.missed&&c.missed+' missed',
        c.pending&&c.pending+' waiting'].filter(Boolean).join(' · ');
    }
    function followUp(host,i){
      const skill=data.skills[i],c=skill.checks;
      if(!skill.retry||!c)return;
      const box=line(host,'cc-follow'),head=line(box,'cc-follow-head');
      const copy=line(head);
      add(copy,'strong','','Follow-up check');
      const summary=checkSummary(c);
      add(copy,'small','',summary||'One fresh question after a correction.');
      if(c.blocked)add(copy,'small','',c.blocked+' already working on a different check');
      if(c.ready)button(head,'cc-teach cc-select','Choose students',()=>pick(i));
      if(!summary)return;
      const details=add(box,'details','cc-outcomes');
      add(details,'summary','','See individual results');
      for(const member of data.members){
        const task=latest(member,i);
        if(!task)continue;
        const row=line(details,'cc-result');
        add(row,'strong').textContent=member.name;
        add(row,'span',checkStyle(task.status),checkName(task.status));
        if(task.can_cancel)button(row,'cc-link cc-withdraw','Withdraw',()=>withdraw(member,task,i));
      }
    }
    function edit(i,title){
      selected=i;editing=true;epoch++;
      body.replaceChildren();body.scrollTop=0;
      const card=add(body,'section','cc-card');
      add(card,'small','cc-kicker',title);
      const h=add(card,'h3','',data.skills[i].label);
      h.tabIndex=-1;h.focus({preventScroll:true});
      return card;
    }
    function pick(i){
      const card=edit(i,'Teacher follow-up');
      const recipients=data.members.filter(m=>eligible(m,i));
      add(card,'p','cc-copy','Each student gets one new question on Today. Only students who corrected this skill are listed. No effect on marks, XP or check-ins.');
      const list=line(card,'cc-pick');
      let intent;
      function sync(){
        const views=boxes.filter(b=>b.checked).map(b=>b.value);
        intent=views.length?{unit:data.skills[i].unit,step:data.skills[i].step,views,request_id:crypto.randomUUID()}:null;
        send.textContent=views.length>1?'Send to '+views.length+' students':'Send check';
        send.disabled=!intent;
        if(all){
          all.checked=views.length===boxes.length;
          all.indeterminate=!!views.length&&!all.checked;
        }
      }
      function choice(caption,extra){
        const row=add(list,'label');
        const box=add(row,'input');
        box.type='checkbox';
        add(row,'strong').textContent=caption;
        if(extra)add(row,'small','',extra);
        return box;
      }
      const all=recipients.length>1?choice('Select all'):null;
      const boxes=recipients.map(m=>{
        const b=choice(m.name,latest(m,i)?'Missed last check':'Corrected');
        b.value=m.recipient;b.checked=!all;
        b.onchange=sync;
        return b;
      });
      if(all)all.onchange=()=>{for(const b of boxes)b.checked=all.checked;sync();};
      const send=submitRow(card,i,'Send check',()=>api('/v1/teacher/quick-checks','POST',intent),
        r=>'Check sent to '+r.count+(r.count===1?' student.':' students.'));
      sync();
    }
    function withdraw(m,task,i){
      const card=edit(i,'Withdraw this check?');
      add(card,'strong').textContent=m.name;
      add(card,'p','cc-copy','This unanswered question will disappear from Today. Earlier practice stays in their record.');
      submitRow(card,i,'Withdraw check',()=>api('/v1/teacher/quick-checks/'+encodeURIComponent(task.id)+'/cancel','PUT'),()=>'Check withdrawn.');
    }
    function submitRow(card,i,label,action,success){
      const msg=add(card,'p','cc-copy cc-pending');
      msg.setAttribute('role','alert');
      const actions=line(card,'cc-actions');
      const submit=button(actions,'cc-teach cc-submit',label,async()=>{
        if(submitting||!active())return;
        submitting=true;
        for(const b of dlg.querySelectorAll('.cc-tab,.cc-actions button,.cc-pick input'))b.disabled=true;
        msg.textContent='';submit.textContent='Saving…';
        let result,conflict;
        try{result=await action();}
        catch(e){
          if(!active())return;
          if([401,403].includes(e.status)){dlg.close();return;}
          if([404,409,422].includes(e.status))conflict=e.status===409?e.message:'The selection changed. Check the class list and try again.';
          else {
            msg.textContent=e.status===429?'Please wait before trying again.':'Delivery unconfirmed. Retry to check the same request.';
            submit.textContent='Retry';
          }
        }finally{
          submitting=false;
          for(const b of dlg.querySelectorAll('.cc-tab,.cc-actions button,.cc-pick input'))b.disabled=false;
        }
        if(!active()||(!result&&!conflict))return;
        editing=false;last='';epoch++;
        body.replaceChildren();
        notice=conflict||success(result);
        status.hidden=false;status.textContent=notice;
        update(true);
      });
      button(actions,'cc-link','Cancel',()=>{show('plan',i);schedule();});
      return submit;
    }
    function plan(){
      if(data.networks&&selected===null)networkSummary();
      add(body,'h3','cc-chapter-one','Chapter 1 · Information representation');
      const {skills,priorities,strengths,members}=data;
      const followed=skills.map((s,i)=>i).filter(i=>skills[i].checks&&checkSummary(skills[i].checks))
        .sort((a,b)=>skills[b].checks.pending-skills[a].checks.pending);
      const i=selected??priorities[0]??followed[0];
      if(i!=null){
        const skill=skills[i],n=members.length-skill.unseen;
        const card=add(body,'section','cc-card');
        card.dataset.checkSkill=i;
        add(card,'small','cc-kicker',(selected!=null?'View skill':priorities.length?'Teach first':'Follow-up')+'   /   '+skill.topic);
        add(card,'h3','',skill.label);
        const message=skill.pending?skill.pending+' still stuck. Walk through a new example step by step.':
          skill.checks?.missed?'Review the method before sending another question.':
          skill.checks?.ready?'See whether students can apply the same skill to a new question.':
          skill.checks?.pending?'The follow-up is still open. Results update here as answers arrive.':
          skill.checks?.blocked?'Check this skill once the other follow-up is complete.':
          skill.checks?.passed?'The follow-up was correct. No further check is needed.':
          skill.retry?skill.retry+' corrected. Revisit this skill after their current check.':
          n?n+' attempted. All correct on the first try.':'No attempts yet. Start with an example.';
        add(card,'p','cc-copy',message);
        measure(card,skill);
        followUp(card,i);
        if(skill.example){
          const ex=skill.example;
          const note=line(card,'cc-example');
          add(note,'strong','',ex.count+' with the same first-try hint · '+ex.title);
          add(note,'p','',ex.prompt);
          const more=add(note,'details');
          add(more,'summary','','Show explanation');
          add(more,'p','',ex.why);
        }
        const actions=line(card,'cc-actions');
        button(actions,'cc-link','View students',()=>show('students',i));
        if(selected!==null)button(actions,'cc-link','Back to plan',()=>show('plan'));
      }else{
        const card=line(body,'cc-card');
        const started=members.filter(m=>touched(m.basics)).length;
        const topic=Array.from({length:6},(_,i)=>({
          unit:i+1,
          count:members.filter(m=>m.papers?.some(p=>p.unit===i+1&&p.state==='pending')).length,
        })).sort((a,b)=>b.count-a.count)[0];
        if(topic.count){
          const title=skills[(topic.unit-1)*4].topic;
          add(card,'small','cc-kicker','Teach first   /   Past papers');
          add(card,'h3','',title);
          add(card,'p','cc-copy',topic.count+' still stuck on a past-paper question. Ask students to circle the given values, then try again independently.');
          const actions=line(card,'cc-actions');
          button(actions,'cc-link','View students',()=>show('students',null,topic.unit));
        }else{
          add(card,'h3','',started?'No mistakes so far':'Start with set 1');
          add(card,'p','cc-copy',started?'All attempts were correct on the first try. Check which skills remain untouched.':
            'Teaching suggestions appear after the first Chapter 1 answers. Start by demonstrating unit conversion.');
          const actions=line(card,'cc-actions');
          button(actions,'cc-link','See all 24 skills',()=>show('skills'));
        }
      }
      const rest=priorities.filter(index=>index!==i).slice(0,2);
      if(rest.length){
        add(body,'h3','cc-sub','What to teach next');
        for(const index of rest){
          const s=skills[index];
          choose(body,index,s.pending?s.pending+' pending':s.checks?.missed?s.checks.missed+' missed check':s.retry+' corrected');
        }
      }
      const others=followed.filter(k=>k!==i&&!rest.includes(k));
      if(others.length){
        const group=add(body,'details','cc-papers cc-other-checks');
        add(group,'summary','','Other follow-ups · '+others.length);
        for(const k of others)choose(group,k,checkSummary(skills[k].checks));
      }
      if(strengths.length){
        add(body,'h3','cc-sub','All correct on the first try');
        for(const index of strengths.slice(0,2)){
          choose(body,index,skills[index].first+' attempted');
        }
      }
      const attempted=members.filter(m=>touched(m.mixed)).length;
      const completed=members.filter(m=>passed(m.mixed)===6).length;
      const eligible=members.filter(m=>passed(m.basics)===24).length;
      paperSummary();
      const box=line(body,'cc-mixed');
      icon(box,'flag');
      const copy=line(box);
      add(copy,'strong','','Challenge · 6 separate questions');
      add(copy,'p','',eligible+' unlocked, '+attempted+' started, '+completed+' finished.');
      add(body,'p','cc-foot','Each student counts once per skill. Unresolved mistakes and missed checks come first. Skipped questions are ungraded. Exam marks are unchanged.');
    }
    function skills(){
      add(body,'p','cc-help','Counts show learners per skill. Choose a skill to see examples and individual progress.');
      let unit,group;
      data.skills.forEach((s,i)=>{
        if(unit!==s.unit){
          unit=s.unit;
          add(body,'h3','cc-sub',unit+' · '+s.topic);
          group=line(body,'cc-group');
          const labels=line(group,'cc-grid cc-labels');
          add(labels,'span','','Skill');
          for(const [key,name] of Object.entries(states)){
            const label=add(labels,'span','cc-'+key);
            label.append({first:'First',retry:'Fixed',pending:'Open',unseen:'New'}[key]);
            label.title=name;label.setAttribute('aria-label',name);
          }
        }
        const row=button(group,'cc-grid cc-skill','',()=>show('plan',i));
        row.dataset.skill=i;
        add(row,'span','',s.label);
        const a11y=[display(s.label)];
        for(const [key,name] of Object.entries(states)){
          add(row,'span',s[key]?'cc-'+key:'cc-zero',s[key]);
          a11y.push(name+' '+s[key]);
        }
        row.setAttribute('aria-label',a11y.join(', '));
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
      add(who,'strong').textContent=member.name;
      add(who,'small',member.checked_in?'cc-first':'cc-unseen',member.checked_in?'Checked in today':'No check-in yet');
      const counts=add(row,'span','cc-row-text');
      if(paperUnit){
        const items=(Array.isArray(member.papers)?member.papers:[]).filter(p=>p.unit===paperUnit);
        const blocked=items.some(p=>p.state==='pending');
        add(counts,'strong',blocked?'cc-pending':'cc-first',blocked?'Follow up':'All attempts passed');
        add(counts,'small','','Passed '+items.filter(p=>p.state!=='pending').length+' / '+items.length);
      }else if(filter!==null){
        const state=member.basics[filter];
        add(counts,'strong',stateClass(state),stateName(state));
        const check=latest(member,filter);
        if(check)add(counts,'small',checkStyle(check.status),'Check · '+checkName(check.status));
      }else{
        add(counts,'strong','','Core '+passed(member.basics)+' / 24');
        add(counts,'small','','Challenge '+passed(member.mixed)+' / 6');
      }
      icon(row,'chevron-down');
      const more=line(item,'cc-person-more');
      const drills=(member.papers||[]).filter(p=>!paperUnit||p.unit===paperUnit);
      if(drills.length){
        add(more,'strong','','Past papers · Passed '+drills.filter(p=>p.state!=='pending').length+' / '+drills.length);
        for(const p of drills){
          const r=line(more,'cc-paper-item');
          const ref=navigation.describe({id:p.question_id}).label;
          add(r,'strong','',ref+' '+p.part);
          add(r,'span',stateClass(p.state),stateName(p.state));
          add(r,'small','',(data.skills[(p.unit-1)*4]?.topic||'')+
            (p.after_group?' · After the lesson':' · Before finishing the lesson'));
        }
      }
      if(paperUnit)return;
      if(member.checks?.length){
        add(more,'strong','','Follow-up checks');
        for(const c of member.checks){
          const row=line(more,'cc-result');
          add(row,'span','',data.skills[c.index]?.label||'');
          add(row,'span',checkStyle(c.status),checkName(c.status));
        }
      }
      const details={};
      for(const key of Object.keys(states))details[key]=member.basics.filter(s=>s===key).length;
      add(more,'strong','','Core skills · Passed '+passed(member.basics));
      measure(more,details);
      for(const key of ['pending','retry']){
        const labels=data.skills.filter((s,i)=>member.basics[i]===key).map(s=>display(s.label));
        if(labels.length)add(more,'p','',states[key]+' · '+labels.join(', '));
      }
      const done=passed(member.mixed);
      add(more,'strong','','Challenge · Passed '+done+' / 6');
      if(touched(member.mixed)){
        const mixed=line(more,'cc-round');
        member.mixed.forEach((state,i)=>{
          const part=line(mixed);
          add(part,'span','',data.skills[i*4]?.topic||'');
          add(part,'span',stateClass(state),stateName(state));
        });
      }else add(more,'p','',details.unseen||details.pending?'Complete all 24 core skills to unlock.':'Unlocked, not started.');
    }
    function students(){
      const lead=line(body,'cc-student-head');
      if(paperUnit){
        add(lead,'h3','cc-sub',(data.skills[(paperUnit-1)*4]?.topic||'')+' · Past papers');
        button(lead,'cc-link','Back to plan',()=>show('plan'));
        add(body,'p','cc-help','Only students who tried this topic appear here. Expand a name for question numbers, results and timing.');
        const group=line(body,'cc-group');
        data.members.forEach((m,n)=>{if(m.papers?.some(p=>p.unit===paperUnit))person(group,m,n);});
        return;
      }
      add(lead,'h3','cc-sub',filter===null?'Chapter 1 progress':data.skills[filter]?.label||'');
      if(filter===null&&(data.networks?.started||data.networks?.papers))button(lead,'cc-link','Chapter 2',()=>show('networks'));
      if(filter!==null){
        button(lead,'cc-link','Back to skill',()=>show('plan',filter));
      }
      add(body,'p','cc-help','Check-ins include all practice, using Shanghai time. Expand a name to see Chapter 1 progress.');
      const group=line(body,'cc-group');
      data.members.forEach((m,n)=>person(group,m,n));
    }

    function paint(){
      status.hidden=!notice&&!!data;
      status.textContent=notice||'Loading progress…';
      const activePage=page==='networks'?'students':page;
      for(const key of Object.keys(tabs))buttons[key].setAttribute('aria-pressed',String(key===activePage));
      body.replaceChildren();
      if(!data)return;
      stamp.textContent='Today '+data.members.filter(m=>m.checked_in).length+' / '+data.members.length;
      stamp.title=data.day+' · Shanghai time, all chapters';
      if(!data.members.length){
        add(body,'p','cc-help','No students to show yet.');
        return;
      }
      if(page==='plan')plan();
      else if(page==='skills')skills();
      else if(page==='networks'&&data.networks)networkStudents();
      else students();
    }
    function schedule(){
      if(!active()||editing||wake||document.hidden)return;
      wake=setTimeout(()=>{wake=null;update();},Math.max(300,2400-(Date.now()-lastRead)));
    }
    async function update(force=false){
      if(!active()||editing||(!force&&document.hidden))return;
      if(busy){schedule();return;}
      const token=epoch;
      busy=true;lastRead=Date.now();
      try{
        const report=await api('/v1/teacher/chapter-class?checks=true&networks=true');
        if(!active()||token!==epoch||editing)return;
        // Malformed roster: take the poll-failure path (keep the roster
        // on screen) instead of half-rendering over it.
        if(!report||typeof report!=='object'||!Array.isArray(report.members)||
           !report.members.every(m=>m&&typeof m==='object'&&Array.isArray(m.basics)&&Array.isArray(m.mixed)&&
             (m.papers==null||(Array.isArray(m.papers)&&m.papers.every(x=>x&&typeof x==='object')))&&
             (m.checks==null||(Array.isArray(m.checks)&&m.checks.every(x=>x&&typeof x==='object')))&&
             (m.networks==null||(typeof m.networks==='object'&&Array.isArray(m.networks.needs)&&
               (m.networks.papers==null||Array.isArray(m.networks.papers.needs)))))||
           !Array.isArray(report.skills)||
           !Array.isArray(report.priorities)||!Array.isArray(report.strengths)||
           !report.skills.every(s=>s&&typeof s==='object')||
           ![...report.priorities,...report.strengths].every(i=>
             Number.isInteger(i)&&i>=0&&i<report.skills.length)||
           (report.networks!=null&&(typeof report.networks!=='object'||
             (report.networks.focus!=null&&(!Array.isArray(report.networks.focus)||
               !report.networks.focus.every(x=>x&&typeof x==='object')))||
             (report.networks.units!=null&&(!Array.isArray(report.networks.units)||
               !report.networks.units.every(x=>x&&typeof x==='object'))))))
          throw Error('Malformed class report');
        const signature=JSON.stringify(report);
        if(signature===last){status.hidden=!notice;status.textContent=notice||'';return;}
        if(last)notice='';
        if(data&&data.members.map(m=>m.name).join('\n')!==report.members.map(m=>m.name).join('\n'))expanded.clear();
        const pos=body.scrollTop;
        networkOpen=body.querySelector('.cc-net')?.open??networkOpen;
        const open=body.querySelector('.cc-example details')?.open;
        const paperExpanded=body.querySelector('.cc-papers:not(.cc-other-checks)')?.open;
        const otherExpanded=body.querySelector('.cc-other-checks')?.open;
        const outcomes=body.querySelector('.cc-outcomes')?.open;
        const was=body.querySelector('.cc-card')?.dataset.checkSkill;
        // A poll redraw rebuilds the body; keep keyboard focus on the same
        // control instead of dropping it out of the dialog.
        const held=body.contains(document.activeElement)?document.activeElement:null;
        const heldKey=held?[held.tagName,held.className,held.getAttribute?.('aria-label')||'',
          held.textContent.trim().slice(0,120)]:null;
        const heldIndex=held?[...body.querySelectorAll('button,summary,input,select,a[href]')]
          .filter(n=>n.tagName===held.tagName&&n.className===held.className).indexOf(held):-1;
        const previousData=data,previousLast=last;
        last=signature;data=report;
        status.hidden=true;
        try{paint();}
        catch(error){
          // A paint failure must not leave a half-emptied body with the
          // new signature committed (same-signature polls would early
          // return forever); restore and take the poll-failure path.
          data=previousData;last=previousLast;
          if(data)paint();
          throw error;
        }
        if(held&&(document.activeElement===document.body||document.activeElement===dlg)){
          const options=[...body.querySelectorAll('button,summary,input,select,a[href]')].filter(n=>!n.disabled);
          const exact=options.find(n=>JSON.stringify([n.tagName,n.className,
            n.getAttribute?.('aria-label')||'',n.textContent.trim().slice(0,120)])===JSON.stringify(heldKey));
          const sameKind=options.filter(n=>n.tagName===held.tagName&&n.className===held.className);
          (exact||sameKind[Math.min(heldIndex,sameKind.length-1)])?.focus({preventScroll:true});
        }
        const details=body.querySelector('.cc-example details');
        const sameSkill=was!==undefined&&was===body.querySelector('.cc-card')?.dataset.checkSkill;
        if(open&&details&&sameSkill)details.open=true;
        if(paperExpanded)body.querySelector('.cc-papers:not(.cc-other-checks)')?.setAttribute('open','');
        if(otherExpanded)body.querySelector('.cc-other-checks')?.setAttribute('open','');
        if(outcomes&&sameSkill)body.querySelector('.cc-outcomes')?.setAttribute('open','');
        body.scrollTop=pos;
      }catch(e){
        if(!active()||token!==epoch||editing)return;
        if(e.status===401||e.status===403){dlg.close();return;}
        // A transient poll failure must not blank a roster already on
        // screen (or its expanded rows and focus); only a first load
        // with nothing to show falls back to the empty retry state.
        if(!data){last='';stamp.textContent='';body.replaceChildren();expanded.clear();}
        status.hidden=false;
        status.textContent='Unable to load progress. Retrying shortly…';
      }finally{busy=false;}
    }
    refreshOpen=schedule;
    function visibility(){if(!document.hidden)schedule();}
    const timer=setInterval(()=>{
      if(active())update();
      else if(dlg.open)dlg.close();
      else clearInterval(timer);
    },15000);
    document.addEventListener('visibilitychange',visibility);
    dlg.onclose=()=>{
      clearTimeout(wake);
      if(refreshOpen===schedule)refreshOpen=null;
      if(location.hash==='#chapter-class')history.replaceState(history.state,'','#class');
      clearInterval(timer);
      document.removeEventListener('visibilitychange',visibility);
      dlg.remove();
    };
    paint();
    dlg.showModal();
    update();
  }
  return {mount,changed:()=>refreshOpen?.()};
})();
