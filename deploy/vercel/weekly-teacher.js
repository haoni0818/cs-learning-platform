'use strict';

window.WeeklyTeacher=(()=>{
  const B=window.WeeklyBank,C=window.WeeklyCodeBank,R=window.WeeklyReview,V=window.WeeklyVariants,W=window.Weekly,{add,action,field,select,status}=W;
  const report=window.WeeklyReport;
  const panel=document.getElementById('weekly-teacher'),host=document.getElementById('weekly-tools');
  let api,course,live=false,page=0,busy=false,dirty=false;
  const active=token=>live&&token===page&&host.isConnected;
  const editing=()=>busy||dirty;
  const leave=()=>!busy&&(!dirty||window.confirm('Discard your unsaved changes?'));
  const label={now:'In class',day2:'After 2 days',day7:'After 7 days'};
  const policy={independent:'Independent work',hints:'Hints and debugging only',disclose:'AI allowed with disclosure'};
  function start(grade='g11',entry){
    if(!window.ClassCloud?.weekly||!host||live)return;
    live=true;
    panel.ontoggle=()=>{if(panel.open&&!course)list(grade);};
    if(panel.open)list(grade,entry);
  }
  function reset(){
    live=dirty=busy=false;page++;api=course=null;
    if(panel){panel.ontoggle=null;panel.open=false;}
    host?.replaceChildren();
  }
  window.addEventListener('beforeunload',e=>{if(editing()){e.preventDefault();e.returnValue='';}});
  document.getElementById('sign-out')?.addEventListener?.('click',e=>{
    if(e.isTrusted&&!leave()){e.preventDefault();e.stopImmediatePropagation();}
  },true);
  function screen(browsing=false){
    page++;host.replaceChildren();dirty=busy=false;
    const bar=add(host,'div','wk-bar'),tabs=add(bar,'div','wk-buttons');
    if(!window.TeacherDashboard)for(const grade of ['g11','g12']){
      const btn=action(tabs,grade.toUpperCase(),()=>{if(leave())list(grade,browsing?{bank:true}:null);});
      btn.setAttribute('aria-pressed',String(grade===course));
    }
    if(!browsing)action(tabs,'Question bank',()=>{if(leave())list(course,{bank:true});});
    action(bar,'All weeks',()=>{if(leave())list(course);});
    return page;
  }
  function lock(value){
    busy=value;
    for(const el of host.querySelectorAll('button,textarea,input,select')){
      if(value&&!el.disabled){el.dataset.wkBusy='yes';el.disabled=true;}
      else if(!value&&el.dataset.wkBusy){delete el.dataset.wkBusy;el.disabled=false;}
    }
  }
  async function run(token,note,task,done){
    if(!active(token)||busy)return;
    lock(true);note('Saving…');
    try{
      const result=await task();
      if(active(token)){lock(false);done(result);}
    }catch(e){
      if(!active(token))return;
      lock(false);note(W.report(e),true);
    }
  }
  async function list(grade,entry){
    course=grade;api=window.ClassCloud.weekly(grade);
    const token=screen(entry?.bank);
    const bar=add(host,'div','wk-bar');
    add(bar,'h2','',course.toUpperCase()+' · Weekly assignments');
    const note=status(host);note('Loading weeks…');
    try{
      const all=await api.sheets();
      if(!active(token))return;
      if(entry?.python&&course==='g12')return pythonTasks(all);
      if(entry?.bank)return browse(all);
      const selected=entry&&all.find(s=>W.key(s)===entry.key);
      if(selected)return open(selected,entry.code,entry.review,{},entry.reviewItem);
      if(course==='g11'&&entry?.revision){
        const plan=window.G11Plan?.draft(entry.revision);
        if(plan&&W.key(plan)===entry.key)return compose(all,'',plan);
      }
      note(all.length?'Choose a week to view submissions or change collection.':'No weekly sheets yet. Start with an editable Week 2 example.');
      action(bar,'New assignment',()=>compose(all),true);
      if(course==='g12')action(bar,'Python tasks',()=>pythonTasks(all));
      if(all.length)action(bar,'Period report',()=>period(all));
      for(const s of all){
        const card=add(host,'section','wk-box');
        add(card,'span','wk-kicker',s.year+' · '+(s.open?'OPEN':'CLOSED'));
        add(card,'h3','',W.titleOf(s));
        add(card,'p','wk-sub',s.questions.length+' Q · '+W.total(s)+' marks · '+policy[s.policy]+
          (s.due?' · Due '+s.due+' at 23:59 Shanghai':''));
        const bar=add(card,'div','wk-buttons');
        action(bar,'Submissions & checks',()=>open(s),true);
        action(bar,'Class review',()=>open(s,null,true));
        action(bar,'Learning report',()=>open(s,null,'report'));
        const local=typeof window.ClassCloud.assist==='function';
        const classOrigin=typeof location!=='undefined'&&(location.origin+'/'===window.ClassCloud.classSite||window.ClassCloud.canRemember);
        if(!window.ClassCloud.demo&&typeof location!=='undefined'&&(location.hostname==='haoni0818.github.io'||classOrigin||local)){
          const link=local||classOrigin?new URL(window.ClassCloud.classSite):new URL('./',location.href);
          link.hash='weekly/'+s.course+'/'+W.key(s);
          const copy=action(bar,'Copy student link',async()=>{
            try{
              await navigator.clipboard.writeText(link.href);
              if(active(token))report('Link copied. Students sign in with their own '+s.course.toUpperCase()+' account.');
            }catch{
              if(!active(token))return;
              const address=field(card,'Student link','input',link.href);
              address.readOnly=true;address.select();copy.hidden=true;
            }
          });
        }
        action(bar,s.open?'Close collection':'Reopen collection',()=>{
          if(!window.confirm((s.open?'Stop new drafts and submissions for ':'Accept drafts and submissions again for ')+
            W.titleOf(s)+'? Existing work stays available.'))return;
          run(token,report,()=>api.collect(s,!s.open),()=>list(course));
        });
        const report=status(card);
      }
    }catch{
      if(active(token)){
        note('Weekly assignments are unavailable. Check access or reload. Week 1 is separate.',true);
        action(host,'Retry',()=>list(course));
      }
    }
  }

  // Load only the weeks the teacher requests. Reduce each roster before
  // reading the next. On failure never present a partial period as complete.
  function period(all){
    const token=screen(),client=api;
    add(host,'h2','',course.toUpperCase()+' · Period report');
    add(host,'p','wk-sub','Select weeks to include. Each student counts once per week, using their latest submission.');
    const list=add(host,'div','wk-buttons');
    const chosen=new Set();
    let generation=0;
    for(const s of all){
      const b=action(list,s.year+' · W'+s.week,()=>{
        if(!active(token))return;
        if(chosen.has(s))chosen.delete(s);else chosen.add(s);
        b.setAttribute('aria-pressed',String(chosen.has(s)));
        generation++;slot.replaceChildren();note('');runReport.disabled=!chosen.size;
      });
      b.setAttribute('aria-pressed','false');
    }
    const runReport=action(host,'Generate report',async()=>{
      const id=++generation,alive=()=>active(token)&&id===generation;
      const weeks=all.filter(s=>chosen.has(s)).reverse(),results=[];
      if(!weeks.length||!alive())return;
      slot.replaceChildren();runReport.disabled=true;
      try{
        for(const s of weeks){
          note('Checking week '+(results.length+1)+' / '+weeks.length+'…');
          const totals=await client.report(s);
          if(!alive())return;
          results.push(totals);
        }
        note('');report.render(slot,results);
      }catch{
        if(alive()){slot.replaceChildren();note('Some weeks could not be verified. Generate the report again.',true);}
      }finally{if(alive())runReport.disabled=false;}
    },true);
    runReport.disabled=true;
    const note=status(host),slot=add(host,'div');
  }

  // Each example is editable. Generate fresh numbers for the private
  // follow-ups before publishing, so another class can use the same skill.
  function sample(grade){
    const roll=(min,count)=>min+Math.floor(Math.random()*count);
    const cards=fn=>[0,1,2].map(i=>fn(i)).join('\n');
    if(grade==='g11')return {title:'Storage units and bitmap images',questions:[
      V.examples.units,V.examples.image
    ],cards:[
      cards(i=>{const size=roll(10+i*5,5);return 'Convert '+size*1024+' bytes to KiB. Explain the divisor. | '+size+' KiB, divide by 1024.';}),
      cards(i=>{const w=roll(3+i*4,4)*8,h=16,depth=[4,2,8][i];return 'A '+w+' by '+h+' bitmap uses '+depth+
        ' bits per pixel. How many bytes of pixel data? | '+w*h*depth/8+' bytes. Divide total bits by 8.';})
    ]};
    return {title:'Python methods and object state',questions:[
      V.examples.log,V.examples.counters
    ],cards:[
      cards(i=>{const n=roll(40+20*i,19),old=roll(6,14),target=[n+1,0,n][i];
        return 'A '+n+'-page log is at page '+old+'. Call set_page('+target+'). Give the return value and new bookmark. Explain why. | '+
          (i?'True, '+target:'False, '+old)+'. Explain when the assignment runs.';}),
      cards(i=>{const x=roll(2,6),y=roll(3,6);return 'A and B start at 0. A.add('+x+'), B.add('+y+'), A.add('+(i+1)+'). Trace both objects. | A = '+(x+i+1)+', B = '+y+'. Each instance has its own value.';})
    ]};
  }
  function guide(container,item){
    const help=add(container,'details','wk-guide');
    add(help,'summary','','Teacher guide');
    if(item.answer)add(help,'strong','wk-text',item.answer);
    add(help,'p','wk-text',item.why);
  }
  // Mirror WeeklyEditor.practice. A similar title or a local checker alone
  // does not mean the student's Paper 4 draft can resume here.
  function paper4(task){
    return course==='g12'&&task&&window.WeeklyPython.match(course,task.prompt)===task&&
      window.OOPTasks?.some(t=>t.id===task.id&&t.starter===task.starter&&t.tests===task.tests);
  }
  function repeatedPython(questions){
    if(course!=='g12')return '';
    const positions=new Map();
    questions.forEach((text,i)=>{
      const task=window.WeeklyPython.match(course,text);
      if(!task)return;
      if(!positions.has(task))positions.set(task,[]);
      positions.get(task).push('Q'+(i+1));
    });
    const repeats=[...positions.values()].filter(ids=>ids.length>1).map(ids=>ids.join(' + '));
    return repeats.length?'Repeated Python tasks ('+repeats.join(', ')+'). Each question counts towards the total.':'';
  }
  function pythonTasks(all){
    const token=screen(),tasks=C.list(course);
    add(host,'h2','','G12 · Python tasks');
    add(host,'p','wk-sub','Students run code locally. You receive the submitted answer, AI use disclosure and any summary they choose to share. Output and prediction text stay private.');
    const choice=select(host,'Task',Object.fromEntries(tasks.map(x=>[x.key,x.title])),'py-queue');
    const preview=add(host,'section','wk-box');
    function draw(){
      const item=C.get(course,choice.value),task=item.task;
      preview.replaceChildren();
      add(preview,'span','wk-kicker',item.marks+' MARKS · '+task.tests.length+' LOCAL CHECKS');
      if(paper4(task))add(preview,'p','wk-sub','Matches Paper 4 practice. Students can resume their draft and still need to submit.');
      add(preview,'p','wk-text wk-prompt',item.prompt);
      if(task.note)add(preview,'p','wk-sub',task.note);
      const code=add(preview,'details','wk-check');
      add(code,'summary','','Starter and example');
      add(code,'pre','wk-answer',task.starter);
      add(code,'pre','wk-answer',task.example);
      guide(preview,item);
      const oral=add(preview,'details','wk-check');
      add(oral,'summary','','Three private follow-ups');
      item.cards.split('\n').forEach((line,i)=>{
        const [question,note]=line.split('|');
        add(oral,'strong','wk-kicker',Object.values(label)[i]);
        add(oral,'p','',question.trim());add(oral,'p','wk-sub',note.trim());
      });
      const bar=add(preview,'div','wk-buttons');
      action(bar,'Start assignment',()=>{if(active(token))compose(all,item.key);},true);
      action(bar,'Show question only',()=>showQuestion(preview,item.prompt,note));
      const note=status(preview);
    }
    choice.onchange=draw;draw();
  }
  function browse(all,selected){
    const token=screen(true),topics=W.focuses[course],buttons=new Map();
    let n=Math.floor(Math.random()*120);
    add(host,'h2','',course.toUpperCase()+' · Question bank');
    if(course==='g12')action(host,'Python tasks',()=>pythonTasks(all));
    add(host,'p','wk-sub','Choose a topic to prepare a lesson or start an editable assignment.');
    const panel=add(host,'div','wk-bank'),choices=add(panel,'div','wk-choices'),preview=add(panel,'section','wk-bank-preview');
    const keys=B.topics(course);
    function pick(key){
      preview.replaceChildren();
      for(const [k,btn] of buttons)btn.setAttribute('aria-pressed',String(key===k));
      const item=B.get(course,key);
      add(preview,'span','wk-kicker','ASSIGNMENT PREVIEW · '+item.marks+' MARKS');
      add(preview,'h3','',topics[key]);
      add(preview,'p','wk-text wk-prompt',item.prompt);
      guide(preview,item);
      const checks=add(preview,'details','wk-check');
      add(checks,'summary','','Three private follow-ups');
      item.cards.split('\n').forEach((line,i)=>{
        const [prompt,guide]=line.split('|');
        add(checks,'strong','wk-kicker',Object.values(label)[i]);
        add(checks,'p','wk-text',prompt.trim());
        add(checks,'p','wk-sub',guide.trim());
      });
      const plan=add(preview,'div','wk-plan');
      add(plan,'span','wk-kicker','ASK IN CLASS');
      add(plan,'p','wk-ask',R.questions[key]);
      const note=status(preview),bar=add(preview,'div','wk-buttons');
      action(bar,'Project lesson',()=>{
        if(active(token))R.board(preview,course,key,note,++n);
      },true);
      action(bar,'Start assignment',()=>{if(active(token))compose(all,key);});
      // Only the offline adapter can preview the student interaction.
      const tryLesson=window.ClassCloud.previewPractice;
      if(tryLesson)action(bar,'Try student practice',()=>{
        if(!active(token))return;
        const lessonPage=screen(true);
        tryLesson(host,course,key,()=>{if(active(lessonPage))browse(all,key);});
      });
      add(preview,'p','wk-sub','Projection opens a separate example. Start sharing only after it opens.');
    }
    for(const key of keys){
      const btn=action(choices,topics[key],()=>pick(key));
      buttons.set(key,btn);
    }
    pick(selected||keys[0]);
  }
  function compose(all,first='',plan=null){
    const token=screen(),example=first?null:plan||sample(course);
    add(host,'h2','','New '+course.toUpperCase()+' assignment');
    window.AnswerEditors?.credit(host,'Student answer preview');
    add(host,'p','wk-sub','Edit each question and set its marks. If you change a question, check its private follow-ups too.');
    if(course==='g12')add(host,'p','wk-sub','For a custom coding question, start the text with “Python · ” to enable Run code.');
    const grid=add(host,'div','wk-grid');
    const now=new Date(Date.now()+28800000);
    const year=field(grid,'School year starts in','input',String(now.getUTCFullYear()-(now.getUTCMonth()<7?1:0)));
    const week=field(grid,'Week number','input');
    year.type=week.type='number';year.min=2025;year.max=2099;week.min=2;week.max=53;
    const weekNote=status(host);
    const title=field(host,'Title','input',first?W.focuses[course][first]||C.get(course,first).title:example.title,90);
    const options=add(host,'div','wk-grid');
    const due=field(options,'Due date · 23:59 Shanghai (optional)','input');due.type='date';
    if(plan){
      year.value=String(plan.year);week.value=String(plan.week);due.value=plan.due;
      add(host,'p','wk-notice','Formative practice. Keep each paper reference on its own first line to display the original. These items remain available in Past papers.');
    }
    const rules=select(options,'AI use',policy,'hints');
    const explanation=add(host,'p','wk-sub',W.policies[rules.value]);
    rules.onchange=()=>{explanation.textContent=W.policies[rules.value];dirty=true;};
    add(host,'p','wk-notice','Choose at least one question to check. Leave other follow-ups blank. For each chosen question enter three lines, in order for class, day 2 and day 7. Use | before a private note. A learner sees a question only when you send it.');
    add(host,'p','wk-sub','Answer format follows the question. Use ___ for blanks or Match with one left | right pair per line in shuffled order. Start with [pseudocode] or [text] to override. Preview answers are discarded.');
    const area=add(host,'div'),rows=[];
    function item(question='',card='',maximum=2){
      const box=add(area,'section','wk-box');
      const q=field(box,'Q'+(rows.length+1)+' · Student question','textarea',question,1800);
      const format=add(box,'div','wk-format');
      const marks=field(box,'Maximum mark','input',String(maximum));
      marks.type='number';marks.min=1;marks.max=100;
      const prompts=field(box,'Private follow-ups · Three lines','textarea',card,1800);
      q.rows=Math.max(3,Math.min(12,question.split('\n').length));prompts.rows=5;
      const tag=add(format,'p','wk-sub');
      const demo=window.AnswerEditors&&add(format,'details','sd-teacher-preview');
      const summary=demo&&add(demo,'summary');
      const sample=demo&&add(demo,'div');
      if(demo){
        demo.ontoggle=()=>{if(demo.open)window.AnswerEditors.preview(sample,q.value.trim());};
        sample.oninput=e=>e.stopPropagation();
      }
      function label(){
        const text=q.value.trim(),task=course==='g12'&&window.WeeklyPython.match(course,text);
        const python=course==='g12'&&(task||text.startsWith('Python · '));
        const type={code:'CIE pseudocode',match:'Matching',fill:'Fill in the blanks',text:'Written answer'}[W.answerKind(text).kind];
        tag.textContent=paper4(task)?'Paper 4 · '+task.tests.length+' local checks. Students can resume their draft. Submission required.':
          task?'Python · '+task.tests.length+' local checks. Keep the wording to retain the checks.':
          python?'Custom Python · Run code only. No preset checks.':
          type+' · No preset checks. Review the follow-ups if you edited this question.';
        if(demo){
          demo.hidden=!!python||!text;
          summary.textContent='Preview student answer · '+type;
          if(demo.open&&!demo.hidden)window.AnswerEditors.preview(sample,text);
        }
      }
      rows.push({box,q,marks,prompts});
      label();q.oninput=()=>{dirty=true;label();update();};
    }
    function fromBank(key){
      if(rows.length>=8)return;
      const preset=C.get(course,key);
      item(preset.prompt,preset.cards,preset.marks);
    }
    if(first)fromBank(first);
    else example.questions.forEach((q,i)=>{
      item(q,example.cards[i],plan?plan.maxima[i]:course==='g12'?[5,4][i]:[2,3][i]);
      if(plan)window.G11Revision?.original(rows[i].box,plan,i);
    });
    const warning=course==='g12'&&add(host,'p','wk-status wk-error');
    if(warning)warning.setAttribute('role','status');
    const picker=add(host,'div','wk-bar wk-picker');
    const labels=Object.fromEntries(B.topics(course).map(k=>[k,W.focuses[course][k]]));
    for(const item of C.list(course)){
      const value=item.legacy?item.focus:item.key;
      labels[value]='Python · '+item.title;
    }
    const keys=Object.keys(labels);
    const choice=select(picker,'More questions from this bank',labels,keys[0]);
    const insert=action(picker,'Add from bank',()=>{
      if(rows.length>=8)return;
      fromBank(choice.value);dirty=true;update();
      rows.at(-1).q.focus();
    });
    const buttons=add(host,'div','wk-buttons');
    const plus=action(buttons,'Add question',()=>{if(rows.length<8){item();dirty=true;update();}});
    const fifo=course==='g11'&&action(buttons,'Add FIFO example',()=>{
      if(rows.length===8)return;
      fromBank('fifo1');dirty=true;update();
    });
    const minus=action(buttons,'Remove last',()=>{
      if(rows.length>1&&window.confirm('Remove the last question and its follow-ups?')){
        const removed=rows.pop();
        removed.box.remove();dirty=true;
        const key=keys.find(k=>C.get(course,k).prompt===removed.q.value.trim());
        if(key)choice.value=key;
        update();
      }
    });
    function update(){
      if(warning){
        const message=repeatedPython(rows.map(r=>r.q.value.trim()));
        if(warning.textContent!==message)warning.textContent=message;
      }
      const present=key=>!!key&&rows.some(r=>r.q.value.trim()===C.get(course,key).prompt);
      const next=keys.find(key=>!present(key));
      for(const option of choice.querySelectorAll('option'))option.disabled=present(option.value);
      if(next&&(!choice.value||present(choice.value)))choice.value=next;
      plus.disabled=rows.length===8;
      choice.disabled=insert.disabled=plus.disabled||!next;
      if(fifo)fifo.disabled=plus.disabled||present('fifo1');
      minus.disabled=rows.length===1;
    }
    update();
    add(host,'p','wk-sub',window.ClassCloud.previewDeadlines?
      'This demo collects synced drafts after 23:59 Shanghai time.':
      'The date labels late work. Use Close collection to stop submissions. Published questions cannot be edited.');
    const note=status(host);
    for(const el of [grid,title,options,area])el.oninput=()=>{dirty=true;};
    const publish=action(host,'Publish to '+course.toUpperCase(),()=>{
      const s={course,year:Number(year.value),week:Number(week.value),title:title.value.trim(),due:due.value,
        open:true,policy:rules.value,maxima:rows.map(r=>Number(r.marks.value)),questions:rows.map(r=>r.q.value.trim())};
      const cards=rows.map(r=>r.prompts.value.trim());
      if(!W.valid(s))return note('Enter a school year, week 2–53, title, valid date, questions and whole marks from 1 to 100.',true);
      if(course==='g11'&&s.questions.some((text,i)=>{
        const ref=window.G11Plan?.source(text);
        return ref&&ref.marks!==s.maxima[i];
      }))return note('Check each original question against its printed mark total.',true);
      if(!W.validPrompts(s,cards))return note('Choose at least one question. Give three follow-up lines for each chosen question.',true);
      if(all.some(a=>W.key(a)===W.key(s)))return note('This week already exists. Choose another week.',true);
      // Recheck the exact text being published, even after a paste or autofill.
      const repeat=repeatedPython(s.questions);
      if(!window.confirm((repeat?repeat+'\n\n':'')+'Publish '+W.titleOf(s)+' to '+course.toUpperCase()+' for '+s.year+'?'))return;
      run(token,note,()=>api.publish(s,cards),()=>list(course));
    },true);
    // A plan or teacher selection is explicit. Only move an automatic default.
    let chosenWeek=!!plan;
    function updateWeek(){
      const used=new Set(all.filter(s=>s.year===Number(year.value)).map(s=>s.week));
      let next=1+Math.max(1,...used);
      if(next>53){
        next=2;
        while(used.has(next))next++;
      }
      const full=next>53;
      if(!chosenWeek)week.value=full?'':String(next);
      const taken=used.has(Number(week.value));
      publish.disabled=full||taken;
      weekNote(full?'All weeks from 2 to 53 are taken. Choose another school year.':
        taken?'This week already exists. Choose another week.':'',full||taken);
    }
    week.oninput=()=>{chosenWeek=true;updateWeek();};
    year.onchange=updateWeek;
    updateWeek();
  }

  async function open(s,initialCode,review=false,state={},reviewItem){
    const token=screen();
    const bar=add(host,'div','wk-bar');
    add(bar,'h2','',W.titleOf(s));
    action(bar,'Refresh submissions',()=>{if(leave())open(s,null,review,state);});
    add(host,'p','wk-sub',s.year+' · '+(s.open?'Open':'Closed')+' · '+W.policies[s.policy]);
    const note=status(host);note('Checking submitted versions…');
    try{
      const data=await api.roster(s);
      if(!active(token))return;
      // Keep the marking roster intact. Class review links use the same
      // filtered indices as the groups, report and exports.
      const {students:roster,cards}=data;
      const students=roster.filter(row=>!row.preview);
      const submissions=students.filter(row=>row.versions.length);
      const tabs=add(host,'div','wk-buttons');
      const showRecords=action(tabs,'Submissions & checks',()=>switchView(false));
      const showReview=action(tabs,'Class review',()=>switchView(true));
      const showReport=action(tabs,'Learning report',()=>switchView('report'));
      const room=add(host,'div','wk-room'),records=add(host,'div');
      const overview=add(records,'div','wk-notice');
      const list=add(records,'div','wk-buttons'),viewer=add(records,'section','wk-viewer');
      function switchView(next){
        if(!active(token)||busy)return;
        review=next;
        room.hidden=!review;records.hidden=!!review;
        showReview.setAttribute('aria-pressed',String(review===true));
        showReport.setAttribute('aria-pressed',String(review==='report'));
        showRecords.setAttribute('aria-pressed',String(!review));
        if(review==='report')report.render(room,[report.summarise(s,students)]);
        else if(review)R.render(room,course,students,state,(index,stage,question)=>{
          const row=students[index];
          choose(row,row.versions.at(-1),stage,true,question);
        },{...s,checkable:cards.map(Boolean)});
        else room.replaceChildren();
      }
      const names=new Map();
      function summary(){
        note(submissions.length+' of '+students.length+' submitted · '+
          submissions.filter(r=>!r.versions.at(-1).feedback).length+' to mark'+
          (students.length<roster.length?' · Test accounts excluded from totals':''));
        for(const row of roster){
          const v=row.versions.at(-1);
          names.get(row).textContent=row.code+(v?' · V'+v.version+(v.feedback?' · Returned':' · To mark'):' · Waiting')+
            (row.preview?' · Test account':'');
        }
        const latest=submissions.map(r=>r.versions.at(-1));
        overview.replaceChildren();
        add(overview,'strong','','Independent checks · Latest versions');
        for(const stage of Object.keys(W.stages)){
          const eligible=latest.filter(v=>stage==='now'||Date.now()>=W.dueAt(v,stage));
          const seen=eligible.filter(v=>v.checks[stage]&&v.checks[stage].outcome!=='unchecked');
          const shown=seen.filter(v=>v.checks[stage].outcome==='shown').length;
          const line=seen.length?shown+' of '+seen.length+' demonstrated':'No checks yet';
          add(overview,'p','',label[stage]+' · '+line+' · '+(eligible.length-seen.length)+' not checked'+
            (latest.length>eligible.length?' · '+(latest.length-eligible.length)+' not due':''));

          if(stage==='now')continue;
          const prior=seen.filter(v=>V.comparable(v,stage));
          const initial=latest.filter(v=>v.checks.now?.outcome==='support');
          if(initial.length){
            const missing=initial.filter(v=>!seen.includes(v)).length;
            const skipped=initial.length-prior.length-missing;
            const matched=prior.length?prior.filter(v=>v.checks[stage].outcome==='shown').length+
              ' of '+prior.length+' now demonstrated the same skill.':'No matched results yet.';
            add(overview,'p','wk-sub',initial.length+' initially needed practice · '+matched+
              (missing?' Awaiting check · '+missing+'.':'')+(skipped?' Different focus or too early · '+skipped+'.':''));
          }
        }
        add(overview,'small','wk-sub','Progress counts only matching checks at least 2 or 7 days after the in-class observation.');
        const suggestions=report.followUps(submissions,cards);
        if(suggestions.length){
          const box=add(overview,'section','wk-teach');
          add(box,'strong','','Ask next · Shared summaries');
          add(box,'p','','Ask for a short explanation. These suggestions do not affect marks.');
          const buttons=add(box,'div','wk-buttons');
          for(const {index,q,why} of suggestions){
            const row=submissions[index];
            action(buttons,why+' · '+row.code+' · Q'+(q+1),()=>choose(row,row.versions.at(-1),'now',false,q));
          }
        }
        const pending=[],waiting=[];
        for(const row of submissions)for(const v of row.versions){
          for(const task of Object.values(v.tasks)){
            if(v.checks[task.stage].outcome!=='unchecked')continue;
            if(task.reply)pending.push({row,v,task});
            else if(task.state==='sent')waiting.push({row,v,task});
          }
        }
        if(pending.length||waiting.length){
          add(overview,'h3','','Sent checks · All versions');
          add(overview,'p','wk-sub',pending.length+' to review · '+waiting.length+' waiting for reply');
          for(const {row,v,task} of [...pending,...waiting]){
            const state=task.reply?(task.reply.stuck?'Help requested':'Review reply'):'Waiting';
            action(overview,state+' · '+row.code+' · '+W.taskTitle(task),()=>choose(row,v,task.stage));
          }
        }
        const inProgress=new Set([...pending,...waiting].map(item=>item.v));
        for(const row of submissions){
          const v=row.versions.at(-1);
          if(inProgress.has(v))continue;
          const last=['day7','day2','now'].map(stage=>v.checks[stage]).find(c=>c&&c.outcome!=='unchecked');
          if(last?.outcome!=='support')continue;
          const q=last.question;
          const mark=v.feedback?' · Q'+(q+1)+' mark '+v.feedback.marks[q]+' / '+s.maxima[q]:'';
          const focus=last.stage==='day7'?last.variant:last.focus;
          const skill=focus?' · '+W.focuses[s.course][focus]:'';
          action(overview,'Revisit Q'+(q+1)+' · '+row.code+mark+skill,()=>choose(row,v));
        }
      }
      function choose(row,v,stage,fromReview=false,question){
        if(!active(token)||!v||!leave())return;
        if(review)switchView(false);
        dirty=false;
        viewer.replaceChildren();
        for(const [member,btn] of names)btn.setAttribute('aria-pressed',String(member===row));
        const nav=add(viewer,'div','wk-bar');
        add(nav,'h3','',row.code+' · '+W.receipt(s,v));
        if(fromReview)action(nav,'Back to class review',()=>{
          switchView(true);room.scrollIntoView({block:'start'});
        });
        if(row.versions.length>1){
          const choices=add(nav,'div','wk-buttons');
          for(const other of row.versions){
            const button=action(choices,'V'+other.version,()=>choose(row,other));
            button.setAttribute('aria-pressed',String(other===v));
          }
        }
        const refreshQuestion=followUp(viewer,s,row.code,v,cards,token,summary,stage,question);
        marking(viewer,s,row.code,v,token,()=>{summary();refreshQuestion();});
        if(stage)viewer.scrollIntoView({block:'start'});
      }
      for(const row of roster){
        const b=action(list,row.code,()=>choose(row,row.versions.at(-1)));
        b.disabled=!row.versions.length;names.set(row,b);
      }
      summary();
      const selected=initialCode&&roster.find(r=>r.code===initialCode&&r.versions.length);
      if(selected){
        choose(selected,selected.versions.at(-1));
        viewer.scrollIntoView({block:'start'});
      }
      switchView(review);
      const preview=add(records,'details','wk-box');
      add(preview,'summary','','Review assigned questions');
      s.questions.forEach((q,i)=>{
        const line=add(preview,'p','wk-text','Q'+(i+1)+' · '+q);
        window.G11Revision?.original(preview,s,i);
        // An overview link targets the printed prompt, never a submission
        // or the private original image (which loads only on demand).
        if(!initialCode&&!review&&reviewItem===i+1&&panel.open){
          preview.open=true;
          line.tabIndex=-1;
          line.focus({preventScroll:true});
          line.scrollIntoView({block:'center'});
        }
      });
    }catch{
      if(active(token))note('Could not load this class. Refresh to verify the submissions.',true);
    }
  }
  function showQuestion(host,prompt,note){
    R.project(host,note,'Independent question',body=>{
      add(body,'strong','wk-kicker','9618    /    INDEPENDENT CHECK');
      add(body,'p','wk-project-prompt',prompt);
      add(body,'p','wk-sub','You can use words, a trace or a diagram.');
    });
  }
  function followUp(viewer,s,code,v,cards,token,summary,preferred,question){
    const box=add(viewer,'section','wk-box');
    add(box,'h3','','Independent check · Teacher only');
    add(box,'p','wk-sub','Ask for one step without help. Allow about 90 seconds. Accept a diagram or a short explanation in English or Chinese.');
    const area=add(box,'div');
    let automatic=question==null,index=question??V.choose(s,v,cards);
    const pool=cards.flatMap((card,i)=>card?[i]:[]);
    function delivery(current,stage,item,old,note){
      if(stage==='now')return false;
      const task=v.tasks[stage],base=v.checks.now;
      const box=add(current,'div','wk-delivery');
      const done=message=>{summary();draw(message,stage);};
      if(!task){
        if(old){box.remove();return false;}
        if(!base||base.outcome==='unchecked'){
          add(box,'p','wk-sub','Record the in-class check before sending this question to the learner.');
        }else if(Date.now()>=W.dueAt(base,stage)){
          action(box,'Send to student',()=>{
            if(!current.isConnected||!window.confirm('Send only this question to '+code+' for V'+v.version+
              '? The learner can submit once.\n\n'+item.prompt))return;
            run(token,note,()=>api.issue(s,code,v,stage,item),saved=>{
              v.tasks[stage]=saved.task;v.checks[stage]=saved.check;
              done('Question sent. Refresh submissions to check for a reply.');
            });
          },true);
          add(box,'p','wk-sub','Optional. The learner gets the question in Weekly assignments. No answer or teacher notes are sent.');
        }else add(box,'p','wk-sub','Sending opens '+W.date(Math.ceil(W.dueAt(base,stage)/60000)*60000)+' Shanghai.');
        return false;
      }
      if(task.state==='closed'){
        add(box,'p','wk-sub','The unanswered check is closed. You can check the learner in person.');
        return false;
      }
      if(task.state==='sent'){
        add(box,'strong','','Waiting for a reply');
        add(box,'p','wk-sub','Refresh submissions when the learner has answered. To switch to an oral check, close this request first.');
        action(box,'Close unanswered check',()=>{
          if(!current.isConnected||!window.confirm('Stop accepting a reply for this question? You can still record an oral check.'))return;
          run(token,note,()=>api.closeTask(s,code,task),saved=>{
            v.tasks[stage]=saved;done('Request closed. Check the learner in person.');
          });
        });
        return true;
      }
      const {reply,question:q}=task;
      add(box,'strong','',reply.stuck?'Learner asked for help':'Reply received · '+W.date(task.received));
      const compare=add(box,'div','wk-compare');
      const original=add(compare,'section'),fresh=add(compare,'section');
      add(original,'span','wk-kicker','HOMEWORK · Q'+(q+1));
      add(original,'pre','wk-answer',v.answers[q]);
      add(original,'p','wk-sub','Student reported · '+(W.uses[v.help[q]]||'Not declared'));
      add(fresh,'span','wk-kicker','DAY '+W.stages[stage]+' · REPLY');
      if(reply.answer)add(fresh,'pre','wk-answer',reply.answer);
      add(fresh,'strong','',reply.stuck?'Where I got stuck':'Working');
      add(fresh,'pre','wk-answer',reply.working);
      add(fresh,'p','wk-sub','Student reported · '+W.uses[reply.help]);
      const clue=V.clue(item,reply.answer);
      if(clue){
        const coaching=add(box,'section','wk-coaching');
        add(coaching,'strong','wk-kicker','POSSIBLE PATTERN · TEACHER ONLY');
        add(coaching,'p','',clue.observation);
        add(coaching,'strong','','Ask the learner');
        add(coaching,'p','',clue.ask);
      }
      if(task.solution)add(box,'p','wk-sub','Worked answer shared with this learner.'+
        (task.practice?' Practice · '+W.focuses[s.course][task.practice]:''));
      else if(item.variant&&item.answer&&old.outcome!=='unchecked'){
        const solution=item.answer+'\n'+item.why;
        const titles=W.focuses[s.course];
        const initial=old.outcome==='support'?clue?.skill||old.focus||item.variant:'';
        const practice=select(box,'Practice to include',{'':'Worked answer only',...titles},initial);
        add(box,'p','wk-sub','Practice is optional. The learner can try a new example privately. The teacher note stays here.');
        action(box,'Share worked answer',()=>{
          const key=practice.value;
          const extra=key?'\n\nPractice · '+titles[key]:'';
          if(!current.isConnected||!window.confirm('Share this worked answer with '+code+'? You cannot take it back.\n\n'+solution+extra))return;
          run(token,note,()=>api.shareSolution(s,code,task,solution,key),saved=>{
            v.tasks[stage]=saved;done('Worked answer shared. Homework marks unchanged.');
          });
        });
      }
      add(box,'p','wk-sub','Ask the learner to explain one step without help. Record what they can explain. The reply alone does not count as a demonstration.');
      return false;
    }
    function draw(message='',selected=preferred){
      area.replaceChildren();
      if(pool.length>1&&!Object.keys(v.checks).length){
        const choose=add(area,'div','wk-buttons');
        add(choose,'strong','','Check');
        for(const i of pool){
          const b=action(choose,'Q'+(i+1),()=>{automatic=false;index=i;draw();});
          b.setAttribute('aria-pressed',String(index===i));
        }
      }
      const note=status(area);
      if(message)note(message);
      const due=Object.keys(W.stages).filter(k=>k==='now'||Date.now()>=W.dueAt(v,k));
      const outstanding=due.find(k=>v.tasks[k]?.reply&&v.checks[k].outcome==='unchecked');
      const expand=selected||outstanding||(!v.checks.now||v.checks.now.outcome==='unchecked'?'now':due.at(-1));
      for(const stage of Object.keys(W.stages)){
        const current=add(area,'details','wk-check');
        const old=v.checks[stage];
        const q=old?.question??index;
        add(current,'summary','',label[stage]+' · '+W.outcomes[old?.outcome||'unchecked']+
          (old?' · '+W.date(old.received):''));
        const when=W.dueAt(v,stage);
        if(stage!=='now'&&Date.now()<when){
          const planned=V.planned(v,q,stage);
          if(planned)add(current,'p','wk-kicker','Next focus · '+W.focuses[s.course][planned]);
          add(current,'p','wk-sub','Available '+W.date(when)+' Shanghai. Refresh submissions when due.');continue;
        }
        current.open=stage===expand;
        const baseline=v.checks.now;
        if(stage!=='now'&&!old&&baseline?.outcome==='support'&&Date.now()<W.dueAt(baseline,stage)){
          const nextMinute=Math.ceil(W.dueAt(baseline,stage)/60000)*60000;
          add(current,'p','wk-sub','For a matching interval, wait until '+W.date(nextMinute)+
            ' Shanghai. An earlier check counts only as a separate observation.');
        }
        const item=V.prompt(s,v,q,stage,cards),sent=v.tasks[stage];
        if(sent&&sent.prompt!==item.prompt){
          item.prompt=sent.prompt;item.why=item.answer='';
          add(current,'p','wk-sub','Showing the exact question sent. The generated guide no longer matches.');
        }
        if(item.variant)add(current,'p','wk-kicker','Individual check · '+W.focuses[s.course][item.variant]);
        add(current,'p','wk-text wk-prompt','Q'+(q+1)+' · '+item.prompt);
        action(current,'Show question only',()=>showQuestion(current,item.prompt,note));
        if(item.answer||item.why){
          const detail=add(current,'details','wk-guide');
          add(detail,'summary','','Teacher note');
          if(item.answer)add(detail,'strong','wk-text',item.answer);
          add(detail,'p','wk-text',item.why);
        }

        if(delivery(current,stage,item,old,note))continue;
        const suggestion=V.suggest(s,v,q);
        let focus=old?.outcome==='support'?old.focus||'':item.variant||suggestion.focus;
        if(stage!=='day7'){
          const target=add(current,'div','wk-target');
          add(target,'strong','','If the learner needs practice');
          if(suggestion.reason&&stage==='now')add(target,'p','wk-sub','Possible pattern · '+suggestion.reason);
          add(target,'p','wk-sub','Choose what to ask next. Save with Needs practice. Previously recorded questions stay the same.');
          const options=add(target,'div','wk-buttons');
          const labels={'':'Written prompts',...V.options(s,q)};
          const buttons=[];
          function selectFocus(value){
            focus=value;
            for(const [button,key] of buttons)button.setAttribute('aria-pressed',String(focus===key));
          }
          for(const [value,name] of Object.entries(labels)){
            buttons.push([action(options,name,()=>{automatic=false;selectFocus(value);}),value]);
          }
          selectFocus(focus);
          if(old?.outcome==='support')add(target,'small','wk-sub','Saved focus · '+labels[old.focus||'']);
        }
        const options=add(current,'div','wk-buttons');
        for(const [outcome,name] of Object.entries(W.outcomes)){
          const b=action(options,name,()=>{
            if(!current.isConnected)return;
            const next={question:q,stage,outcome};
            if(item.variant)next.variant=item.variant;
            if(outcome==='support'&&stage!=='day7'&&focus)next.focus=focus;
            if((old?.outcome??'unchecked')===outcome&&old?.focus===next.focus)return;
            if(sent?.reply&&outcome==='shown'&&
              !window.confirm('Did the learner explain the method independently in class?'))return;
            run(token,note,()=>api.assess(s,code,v.version,next,old?.stamp),saved=>{
              v.checks[stage]={...next,...saved,first:old?.first||saved.received};summary();
              draw('Check saved. Marks unchanged.'+(next.focus?' Next focus · '+W.focuses[s.course][focus]:''),sent?stage:undefined);
            });
          });
          b.setAttribute('aria-pressed',String((old?.outcome||'unchecked')===outcome));
        }
      }
    }
    draw();
    // Only a confirmed return can change the suggested question. Keep
    // explicit requests, teacher choices and recorded observations pinned.
    return ()=>{
      if(!automatic||Object.keys(v.checks).length)return;
      const next=V.choose(s,v,cards);
      if(next!==index){index=next;draw();}
    };
  }

  function marking(viewer,s,code,v,token,summary){
    add(viewer,'h3','','Teacher feedback');
    add(viewer,'p','wk-sub','AI use is self-reported for each answer. Score the work separately.');
    const aiHost=!v.feedback&&window.PaperAssist&&add(viewer,'div');
    const questions=[];
    let refreshAI;
    const inputs=s.questions.map((question,i)=>{
      const box=add(viewer,'section','wk-box');
      add(box,'strong','','Q'+(i+1)+' · '+s.maxima[i]+(s.maxima[i]===1?' mark':' marks'));
      add(box,'p','wk-text',question);
      const key=B.match(s,i);
      const rubric=C.match(s,i)||(key&&B.get(s.course,key));
      if(rubric)guide(box,rubric);
      if(aiHost)questions.push({id:'q'+(i+1),number:i+1,marks:s.maxima[i],answer:v.answers[i],
        material:rubric&&rubric.marks===s.maxima[i]?{course:s.course,question,marks:s.maxima[i],
          guide:[rubric.answer,rubric.why].filter(Boolean).join('\n')}:null});
      add(box,'pre','wk-answer',v.answers[i]);
      add(box,'p','wk-sub','Student reported · '+(W.uses[v.help[i]]||'Not declared'));
      if(v.process){
        const r=window.WeeklyProcess.decode(v.process[i]);
        const task=window.WeeklyPython.match(s.course,question);
        const detail=add(box,'details','wk-guide');
        add(detail,'summary','','Shared process · This visit only'+(r.ready===3?' · Help requested':''));
        add(detail,'p','wk-sub',window.WeeklyProcess.describe(r,task));
        add(detail,'p','wk-sub','Client-reported practice only. Ask for an explanation before judging the method.');
      }
      const options={'':'Choose a mark'};
      for(let n=0;n<=s.maxima[i];n++)options[n]=n+' / '+s.maxima[i];
      const mark=select(box,'Q'+(i+1)+' mark',options,String(v.feedback?.marks[i]??''));
      mark.onchange=()=>{dirty=true;refreshAI?.();};
      return mark;
    });
    const feedback=field(viewer,'Comment for the student','textarea',v.feedback?.comment||'',900);
    feedback.rows=3;feedback.oninput=()=>{dirty=true;};
    const note=status(viewer);
    const canSuggest=()=>active(token)&&!busy&&!v.feedback&&aiHost.isConnected;
    if(aiHost)refreshAI=window.PaperAssist.mountClass?.(aiHost,{
      sheet:v,version:v.version,questions,active:canSuggest,
      read(q){
        const value=inputs[q.number-1].value;
        return {mark:value===''?null:Number(value),comment:''};
      },
      apply(q,mark,text){
        const input=inputs[q.number-1];
        if(!canSuggest()||input.value!=='')return false;
        input.value=String(mark);dirty=true;
        if(text){
          const line='Q'+q.number+' · '+text;
          const next=feedback.value+(feedback.value?'\n':'')+line;
          if(!feedback.value.split('\n').includes(line)){
            if(next.length<=900)feedback.value=next;
            else note('Mark added. The comment box is full. Review the remaining suggestions before returning.',true);
          }
        }
        refreshAI?.();
        return true;
      }
    });
    const send=action(viewer,v.feedback?'Update feedback':'Return feedback',()=>{
      const marks=inputs.map(box=>box.value===''?null:Number(box.value));
      const data={marks,comment:feedback.value.trim()};
      if(!W.feedback(s,data))return note('Choose a mark for every answer.',true);
      if(!window.confirm('Return '+W.score(s,data)+' and your comment to '+code+' for V'+v.version+'?'))return;
      run(token,note,()=>api.returnWork(s,code,v.version,data,v.feedback?.stamp),result=>{
        v.feedback={...data,...result};dirty=false;summary();
        if(aiHost)aiHost.hidden=true;
        note('Feedback returned · '+W.score(s,data));send.textContent='Update feedback';
      });
    },true);
  }
  return Object.freeze({start,reset,editing,sample,get grade(){return course;}});
})();
