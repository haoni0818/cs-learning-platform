'use strict';

// Teacher-only view of the current sheet. Use the same saved observations as
// the individual view. No grades, written replies or AI choices enter totals.
window.WeeklyReview=(()=>{
  const W=window.Weekly,V=window.WeeklyVariants,{action,add,status}=W;
  const stages=['day7','day2','now'];
  const labels={now:'In class',day2:'Day 2',day7:'Day 7'};
  const reasons={
    help:'Asked for help',review:'Review reply',first:'First check',due:'Ready to check',
    waiting:'Waiting for reply'
  };
  const observed=c=>c&&(c.outcome==='support'||c.outcome==='shown');
  const due=(v,stage)=>Math.max(W.dueAt(v,stage),W.dueAt(v.checks.now,stage));
  function nextAction(v,clock){
    const outstanding=stages.filter(k=>v.tasks[k]&&!observed(v.checks[k]));
    const help=outstanding.find(k=>v.tasks[k].reply?.stuck);
    if(help)return {type:'help',stage:help};
    const reply=outstanding.find(k=>v.tasks[k].reply);
    if(reply)return {type:'review',stage:reply};
    const waiting=outstanding.find(k=>v.tasks[k].state==='sent');
    if(waiting)return {type:'waiting',stage:waiting};
    if(!observed(v.checks.now))return {type:'first',stage:'now'};
    // A late first visit can go straight to day 7. Do not backfill a
    // missed day 2 after the later observation was already recorded.
    if(observed(v.checks.day7))return null;
    for(const stage of ['day7','day2']){
      if(!observed(v.checks[stage])&&clock>=due(v,stage))return {type:'due',stage};
    }
    return null;
  }
  function interval(versions,stage,clock){
    const out={base:0,shown:0,support:0,pending:0,later:0,excluded:0};
    for(const v of versions){
      if(v.checks.now?.outcome!=='support')continue;
      out.base++;
      const check=v.checks[stage];
      if(V.comparable(v,stage))out[check.outcome]++;
      else if(observed(check))out.excluded++;
      else if(clock>=due(v,stage))out.pending++;
      else out.later++;
    }
    return out;
  }
  // A new teaching focus can be demonstrated while the original one has
  // no matching success. Keep that distinction out of scores and the queue.
  function unmatchedFocus(course,v,stage,source){
    const {now,day2}=v.checks,target=v.checks[source],last=v.checks[stage];
    if(stage===source||target?.outcome!=='support'||window.VerificationPriority.matchedTarget(v,stage,source))return;
    if(source==='now'&&day2?.outcome==='shown'&&V.comparable(v,'day2'))return;
    const title=W.focusOK(course,target.focus)?W.focuses[course][target.focus]:'Written prompt';
    const reason=last.question!==target.question?'covered Q'+(last.question+1):
      (last.variant||'')!==(target.focus||'')?'checked a different skill':
      observed(now)&&Date.parse(last.first||last.received)<W.dueAt(now,stage)?'was too early':'timing is unconfirmed';
    return {question:target.question,title,reason:labels[stage]+' '+reason};
  }
  function analyse(course,students,clock=Date.now(),sheet){
    const groups=new Map(),versions=[],queue=[],missing=[],unconfirmed=[];
    let checked=0,practice=0;
    students.forEach((row,index)=>{
      const v=row.versions.at(-1);
      if(!v){missing.push(index);return;}
      versions.push(v);
      const next=nextAction(v,clock);
      if(next){
        // Refine existing actions only. No extra prompts, changes to due
        // dates or propagation to class totals and projection materials.
        const signal=sheet&&next.type!=='waiting'?window.VerificationPriority?.assess(course,sheet,v,next):null;
        queue.push({index,...next,...signal});
      }
      const stage=stages.find(k=>observed(v.checks[k]));
      if(!stage)return;
      checked++;
      const original=unmatchedFocus(course,v,stage,'now');
      if(original)unconfirmed.push({index,...original});
      // A Day 7 prompt can already be pinned when the Day 2 reply is
      // reviewed. Keep distinct targets, never count the same one twice.
      if(stage==='day7'){
        const {now,day2}=v.checks;
        const repeat=original&&day2?.question===now.question&&day2.focus===now.focus;
        const follow=!repeat&&unmatchedFocus(course,v,stage,'day2');
        if(follow)unconfirmed.push({index,stage:'day2',...follow});
      }
      const last=v.checks[stage];
      if(last.outcome!=='support')return;
      practice++;
      // Day 2 can change what to teach next. The final check has no next
      // focus, so its recorded recipe is the topic that still needs work.
      const selected=stage==='day7'?last.variant:last.focus;
      const skill=W.focusOK(course,selected)?selected:'';
      const key=skill||'written-'+last.question;
      if(!groups.has(key))groups.set(key,{key,skill,title:skill?W.focuses[course][skill]:
        'Written prompts · Q'+(last.question+1),members:[]});
      groups.get(key).members.push({index,stage,question:last.question});
    });
    const order=Object.keys(reasons);
    queue.sort((a,b)=>order.indexOf(a.type)-order.indexOf(b.type)||
      (a.priority??Infinity)-(b.priority??Infinity)||a.index-b.index);
    const ranked=[...groups.values()].sort((a,b)=>b.members.length-a.members.length||a.key.localeCompare(b.key));
    return {submitted:versions.length,checked,practice,missing,queue,groups:ranked,unconfirmed,
      day2:interval(versions,'day2',clock),day7:interval(versions,'day7',clock)};
  }

  // A modal stays inside the teacher session so that signing out removes
  // the projected content. Escape never exposes the private dashboard.
  function project(host,note,title,draw){
    const dialog=add(host,'dialog','wk-project');
    if(typeof dialog.showModal!=='function'){
      dialog.remove();note('This browser cannot isolate the question. Keep screen sharing off.',true);return;
    }
    dialog.setAttribute('aria-label',title);
    const body=add(dialog,'section');
    const content=add(body,'div');
    const back=action(body,'Back to teacher',()=>dialog.close());
    add(body,'small','wk-sub','Stop sharing your screen before returning.');
    dialog.oncancel=e=>{e.preventDefault();back.focus();};
    dialog.onclose=()=>dialog.remove();
    dialog.showModal();draw(content);
  }

  // Only an allow-listed skill and a fresh example number reach the board.
  // In particular the board never needs a sheet, roster or teacher note.
  function board(host,course,skill,note,n){
    if(!W.focusOK(course,skill))return;
    project(host,note,'Class practice',content=>{
      content.className='wk-lesson';
      function show(solo,i,revealed){
        content.replaceChildren();
        const {prompt,steps}=window.WeeklyExamples.lesson(skill,n,solo,true);
        const step=steps[solo?steps.length-1:i];
        const title=add(content,'div','wk-bar');
        add(title,'strong','wk-kicker',solo?'TRY IT ON YOUR OWN':'WORK TOGETHER · '+(i+1)+' / '+steps.length);
        add(title,'span','wk-sub','9618   /   '+course.toUpperCase());
        const question=add(content,'div','wk-project-prompt');
        add(question,'p','wk-text',prompt);
        add(question,'strong','',step.question);
        if(i||revealed){
          const working=add(content,'div','wk-board-work');
          for(const part of steps.slice(0,solo?steps.length:i+Number(revealed)))add(working,'p','',part.method);
          if(solo)add(working,'strong','','Answer · '+step.value+(step.unit?' '+step.unit:''));
        }
        const buttons=add(content,'div','wk-buttons');
        if(!revealed){
          action(buttons,solo?'Show working':'Show step',()=>show(solo,i,true),true).focus();
          if(!solo){
            const tip=action(buttons,'Give a hint',()=>{
              const hint=add(content,'p','wk-board-hint',step.hint);
              hint.setAttribute('role','status');tip.remove();
            });
          }
        }else if(solo){
          action(buttons,'New question',()=>{n++;show(true,0,false);},true).focus();
          action(buttons,'Work together again',()=>{n++;show(false,0,false);});
        }else if(i+1<steps.length){
          action(buttons,'Next step',()=>show(false,i+1,false),true).focus();
        }else{
          action(buttons,'Try it on your own',()=>{n++;show(true,0,false);},true).focus();
        }
        if(!solo&&(!revealed||i+1<steps.length))
          action(buttons,'Skip to a fresh question',()=>{n++;show(true,0,false);});
      }
      show(false,0,false);
    });
  }

  const questions={
    kib1:'How many bytes make one KiB? Show how the number of files changes the calculation.',
    bits1:'What unit do you have after multiplying by the colour depth? How do you convert it to bytes?',
    pixels1:'How many pixels are there? How many bits does each pixel use?',
    fifo1:'Which item entered first? Show the front of the queue after each removal.',
    keep1:'What was the last valid bookmark? Which call can change it?',
    limits1:'Test the two endpoints. Which values lie just outside the range?',
    objects1:'Point to the object before the dot. Which value must stay the same?',
    add1:'What value was stored before this call? Add the new value to it.',
    signed1:'What is the weight of each bit? Start with the leftmost one.',
    transfer1:'What unit does the rate use? How many bits are sent altogether?',
    loop1:'Which indices are visited? What is in Total before the first iteration?',
    stack1:'Which item is on top just before each POP?',
    override1:'Which method runs first? What value comes back from the parent method?',
    recur1:'Where does the recursion stop? Which call returns next?',
    search1:'Which two indices bound the search now? How will they change after a miss?',
    links1:'Which field tells you where to go next? When do you stop?'
  };

  function comparisons(section,summary){
    if(!summary.day7.base){
      add(section,'p','wk-sub','No initial Needs practice observations to compare on the latest submissions.');
      return;
    }
    add(section,'p','wk-sub','Start with the '+summary.day7.base+' who needed practice in class. Compare the same question and skill after the full interval.');
    const grid=add(section,'div','wk-grid');
    for(const stage of ['day2','day7']){
      const r=summary[stage],matched=r.shown+r.support,cell=add(grid,'div','wk-window');
      add(cell,'span','wk-kicker',labels[stage].toUpperCase());
      add(cell,'strong','',matched?r.shown+' of '+matched+' demonstrated':'No matched checks yet');
      if(matched){
        const meter=add(cell,'progress');
        meter.max=matched;meter.value=r.shown;
        meter.setAttribute('aria-label',labels[stage]+' demonstrated among matched checks');
      }
      add(cell,'p','wk-sub',r.support+' still need'+(r.support===1?'s':'')+' practice · '+r.pending+' not checked · '+
        r.later+' not due · '+r.excluded+' different or early');
    }
  }

  function retention(host,summary,students,inspect){
    const section=add(host,'section','wk-box');
    add(section,'h3','','Can they do it again?');
    comparisons(section,summary);
    for(const [stage,label] of [['now','Original skill unconfirmed'],['day2','Day 2 focus unconfirmed']]){
      const entries=summary.unconfirmed.filter(row=>(row.stage||'now')===stage);
      if(!entries.length)continue;
      const more=add(section,'details');
      add(more,'summary','',label+' · '+entries.length);
      const list=add(more,'div','wk-buttons');
      for(const {index,question,title,reason} of entries){
        const button=action(list,'Open Q'+(question+1)+' · '+title+' · '+students[index].code,
          ()=>inspect(index,stage,question));
        add(button,'br');
        add(button,'small','wk-sub',reason);
      }
    }
  }

  function render(host,course,students,state,inspect,sheet){
    host.replaceChildren();
    const summary=analyse(course,students,Date.now(),sheet),groups=summary.groups;
    const meta=add(host,'div','wk-totals');
    for(const [name,value] of [['Submitted',summary.submitted+' / '+students.length],
      ['Checked',summary.checked+' / '+summary.submitted],['Need practice',summary.practice]]){
      const block=add(meta,'div');add(block,'strong','',value);add(block,'span','',name);
    }
    const lesson=add(host,'section','wk-box wk-review-plan');
    add(lesson,'h3','','What to teach next');
    if(groups.length){
      add(lesson,'p','wk-sub','One group per learner. These are the latest teacher choices for practice, ordered by group size.');
      const options=add(lesson,'div','wk-buttons'),content=add(lesson,'div');
      const buttons=new Map();
      function pick(group){
        state.key=group.key;content.replaceChildren();
        for(const [item,b] of buttons)b.setAttribute('aria-pressed',String(item===group));
        const card=add(content,'div','wk-plan');
        add(card,'span','wk-kicker',group.members.length+(group.members.length===1?' LEARNER':' LEARNERS')+' · '+group.title);
        if(group.skill){
          add(card,'p','wk-ask',questions[group.skill]);
          const note=status(card);
          action(card,'Project lesson',()=>{
            if(!card.isConnected)return;
            state.seed=(state.seed??Math.floor(Math.random()*120))+1;
            board(card,course,group.skill,note,state.seed);
          },true);
          add(card,'p','wk-sub','One example together, then a fresh question. Open the board before sharing your screen.');
        }else add(card,'p','','Open an individual check to use your own prompts. Written teacher notes stay private.');
        const pupils=add(content,'details');
        add(pupils,'summary','','View group · '+group.members.length);
        const list=add(pupils,'div','wk-buttons');
        for(const item of group.members){
          const row=students[item.index];
          action(list,row.code+' · Q'+(item.question+1)+' · '+labels[item.stage],()=>inspect(item.index,item.stage,item.question));
        }
      }
      for(const group of groups){
        const button=action(options,group.title+' · '+group.members.length,()=>pick(group));
        buttons.set(group,button);
      }
      pick(groups.find(g=>g.key===state.key)||groups[0]);
    }else add(lesson,'p','wk-sub',summary.submitted?
      'No current Needs practice observations. Check any pending work before drawing a conclusion.':
      'Waiting for submissions. A group appears after you record Needs practice.');
    const todo=add(host,'section','wk-box');
    add(todo,'h3','','Who needs a check?');
    const ready=summary.queue.filter(item=>item.type!=='waiting');
    const waiting=summary.queue.filter(item=>item.type==='waiting');
    add(todo,'p','wk-sub',ready.length+' ready · '+waiting.length+' waiting for a reply · '+summary.missing.length+' not submitted');
    function link(container,item){
      const title=reasons[item.type]+' · '+students[item.index].code+' · '+labels[item.stage]+
        (Number.isInteger(item.question)?' · Q'+(item.question+1):'');
      const button=action(container,title,()=>inspect(item.index,item.stage,item.question));
      if(item.reason&&item.type!=='help'){
        add(button,'br');
        add(button,'small','wk-sub',item.reason);
      }
    }
    const live=add(todo,'div','wk-buttons');
    for(const item of ready)link(live,item);
    if(waiting.length||summary.missing.length){
      const more=add(todo,'details');
      add(more,'summary','','Waiting for students · '+(waiting.length+summary.missing.length));
      const buttons=add(more,'div','wk-buttons');
      for(const item of waiting)link(buttons,item);
      for(const index of summary.missing)add(more,'p','wk-sub',students[index].code+' · No submission');
    }
    add(todo,'small','wk-sub','Latest submissions only. For earlier versions, use Submissions & checks.');
    retention(host,summary,students,inspect);
  }
  return Object.freeze({analyse,render,project,board,questions:Object.freeze(questions)});
})();
