'use strict';

// Teacher-only, derived from already submitted versions. Aggregates contain
// counts and public task IDs only, never a roster, prompt or student text.
window.WeeklyReport=(()=>{
  const W=window.Weekly,P=window.WeeklyProcess,V=window.WeeklyVariants,{add,action}=W;
  const difficulty=P.difficulty;
  const zhDifficulty=['','读懂题意','选择方法','跟踪步骤','检查结果','没有困难'];
  const help=Object.values(W.uses);
  const ratio=(n,d)=>d?n+'/'+d:'—';
  const rate=(n,d)=>d?Math.round(100*n/d)+'%':'—';
  const counters=('places submitted shared revised paired improved lower answers observed shown aidedObserved aidedShown undeclared marked full fullObserved fullGap '+
    'reflected ready readyObserved readyGap asked review changed code sharedCode checked firstPass failed stale '+
    'retry fixed pass passObserved passGap trace traceFirst traceRetry reveal hints errorRuns runs '+
    'base2 match2 gain2 base7 match7 gain7 keepBase keptMatch kept').split(' ');
  function empty(){
    return {...Object.fromEntries(counters.map(k=>[k,0])),help:[0,0,0,0,0],hard:[0,0,0,0,0,0],
      times:Array(241).fill(0),tests:{}};
  }
  // Private review actions are deliberately separate from export totals.
  // Prompt on one eligible question per learner before the first check.
  function followUps(rows,cards){
    const found=[];
    rows.forEach(({versions},index)=>{
      const v=versions.at(-1);
      if(!v?.process||Object.keys(v.checks).length)return;
      const items=v.process.map(P.decode);
      for(const [why,match] of [
        ['Asked for help',r=>r.ready===3],
        ['Passed · revisit trace',r=>r.last===P.full&&[3,4].includes(r.trace)],
        ['Submitted code missed checks',r=>r.last!=='-'&&r.last!==P.full],
        ['Edited after checking',r=>r.first!=='-'&&r.last==='-'],
        ['Unsure of method',r=>r.ready===2]
      ]){
        const q=items.findIndex((r,q)=>cards[q]&&r&&match(r));
        if(q>=0){found.push({index,q,why});return;}
      }
    });
    return found;
  }
  function checks(out,v){
    const c=v.checks.now;
    if(!c||c.outcome==='unchecked')return;
    out.observed++;
    if(c.outcome==='shown'){
      out.shown++;out.keepBase++;
      if(V.matched(v,'day7')){
        out.keptMatch++;
        if(v.checks.day7.outcome==='shown')out.kept++;
      }
    }else for(const d of [2,7]){
      out['base'+d]++;
      if(!V.comparable(v,'day'+d))continue;
      out['match'+d]++;
      if(v.checks['day'+d].outcome==='shown')out['gain'+d]++;
    }
  }
  function programming(out,r,task,observed,needs){
    out.sharedCode++;
    if(r.hint)out.hints++;
    if(r.trace){
      out.trace++;
      if(r.trace===1)out.traceFirst++;
      if(r.trace===2)out.traceRetry++;
      if(r.trace===3)out.reveal++;
    }
    if(!r.checks)return;
    out.checked++;
    if(r.last==='-')out.stale++;
    if(r.last===P.full){
      out.pass++;
      if(observed){out.passObserved++;if(needs)out.passGap++;}
    }
    if(r.first===P.full)out.firstPass++;
    else out.failed++;
    const paired=r.first!==P.full&&r.retry&&r.last!=='-';
    if(paired){out.retry++;if(r.last===P.full)out.fixed++;}
    // The submitted version can fail a new check even after an initial
    // clean run. An edit without a recheck leaves last as '-' (unknown).
    for(let j=0;j<5;j++)if(r.first[j]==='0'||r.last[j]==='0'){
      const k=task.id+'/'+j;
      const test=out.tests[k]??={miss:0,paired:0,fixed:0,current:0};
      if(r.last[j]==='0')test.current++;
      if(r.first[j]!=='0')continue;
      test.miss++;
      if(paired){test.paired++;if(r.last[j]==='1')test.fixed++;}
    }
  }
  function summarise(s,students){
    const out=empty(),tasks=s.questions.map(q=>window.WeeklyPython.match(s.course,q));
    out.places=students.length;
    for(const {versions} of students){
      const v=versions.at(-1);
      if(!v)continue;
      out.submitted++;
      checks(out,v);
      if(versions.length>1){
        out.revised++;
        const initial=versions[0];
        if(initial.version===1&&initial.feedback&&v.feedback){
          const total=f=>f.marks.reduce((a,b)=>a+b,0);
          const diff=total(v.feedback)-total(initial.feedback);
          out.paired++;if(diff>0)out.improved++;if(diff<0)out.lower++;
        }
      }
      const shared=P.valid(s,v.process);
      if(shared)out.shared++;
      const c=v.checks.now;
      for(const [i,task] of tasks.entries()){
        const observed=c?.question===i&&c.outcome!=='unchecked',needs=c?.outcome==='support';
        out.answers++;
        if(v.help[i]==='unreported')out.undeclared++;
        else out.help[Object.keys(W.uses).indexOf(v.help[i])]++;
        if(observed&&v.help[i]!=='none'&&v.help[i]!=='unreported'){
          out.aidedObserved++;if(c.outcome==='shown')out.aidedShown++;
        }
        if(task)out.code++;
        if(v.feedback){
          out.marked++;
          if(v.feedback.marks[i]===s.maxima[i]){
            out.full++;
            if(observed){out.fullObserved++;if(needs)out.fullGap++;}
          }
        }
        if(!shared)continue;
        const r=P.decode(v.process[i]);
        out.times[r.time]++;
        if(r.hard){out.hard[r.hard]++;out.reflected++;}
        if(r.ready===3)out.asked++;
        if(r.ready===1){
          out.ready++;
          if(observed){out.readyObserved++;if(needs)out.readyGap++;}
        }
        if(r.review)out.review++;
        if(r.review===2)out.changed++;
        out.runs+=r.runs;out.errorRuns+=r.errors;
        if(task)programming(out,r,task,observed,needs);
      }
    }
    return {course:s.course,week:W.key(s),out};
  }
  function combine(reports){
    const out=empty(),seen=new Set();
    for(const r of reports){
      if(r.course!==reports[0].course||seen.has(r.week))throw Error('Choose distinct weeks of one grade.');
      seen.add(r.week);
      for(const k of counters)out[k]+=r.out[k];
      for(const k of ['times','help','hard'])r.out[k].forEach((n,i)=>{out[k][i]+=n;});
      for(const [key,d] of Object.entries(r.out.tests)){
        const t=out.tests[key]??={miss:0,paired:0,fixed:0,current:0};
        t.miss+=d.miss;t.paired+=d.paired;t.fixed+=d.fixed;t.current+=d.current;
      }
    }
    return out;
  }
  function median(out){
    const n=out.times.slice(1).reduce((a,b)=>a+b,0);
    let total=0,mid=0;
    for(let i=1;i<=240;i++){
      total+=out.times[i];
      if(n&&total*2>=n&&!mid)mid=i;
      if(n&&total*2>n)return {n,value:(mid+i)/2};
    }
    return {n:0,value:0};
  }
  function hotspots(o,submitted=false){
    const key=submitted?'current':'miss';
    return Object.entries(o.tests).filter(([,t])=>t[key]>0).map(([k,t])=>{
      const [id,i]=k.split('/'),task=window.WeeklyPython.tasks.find(t=>t.id===id);
      const name=task.title+' · '+task.tests[+i].name;
      return submitted?{name,current:t.current}:{name,miss:t.miss,paired:t.paired,fixed:t.fixed};
    }).sort((a,b)=>b[key]-a[key]||a.name.localeCompare(b.name));
  }
  // Only fixed labels, registry test names, validated year/week keys and
  // numbers reach CSV. Empty denominators must not turn into zero percent.
  function metrics(o){
    const m=median(o);
    return [
      ['Submissions',o.submitted,o.places,'Expected submissions'],
      ['Shared learning summaries',o.shared,o.submitted,'Submissions'],
      ['Resubmissions',o.revised,o.submitted,'Submissions'],
      ['Both versions marked',o.paired,o.revised,'Resubmissions'],
      ['Higher mark after revision',o.improved,o.paired,'Both versions marked'],
      ['Lower mark after revision',o.lower,o.paired,'Both versions marked'],
      ['Checked in class',o.observed,o.submitted,'Submissions'],
      ['Explained independently',o.shown,o.observed,'Checked in class'],
      ['Checked after reported AI help',o.aidedObserved,o.answers-o.help[0]-o.undeclared,'Answers with reported AI help'],
      ['Explained after reported AI help',o.aidedShown,o.aidedObserved,'Checked answers with reported AI help'],
      ['Full marks checked',o.fullObserved,o.full,'Full marks'],
      ['Full marks but needs practice',o.fullGap,o.fullObserved,'Full marks checked on the same question'],
      ['Day 2 matches',o.match2,o.base2,'Initially needed practice'],
      ['Explained after 2+ days',o.gain2,o.match2,'Day 2 skill matches since the in-class check'],
      ['Day 7 matches',o.match7,o.base7,'Initially needed practice'],
      ['Explained after 7+ days',o.gain7,o.match7,'Day 7 skill matches since the in-class check'],
      ['Initially successful with a day 7 match',o.keptMatch,o.keepBase,'Initially successful'],
      ['Still explained after 7+ days',o.kept,o.keptMatch,'Initially successful with a day 7 skill match'],
      ['Requested help',o.asked,o.times.reduce((a,b)=>a+b,0),'Answers with summaries'],
      ['Edited after review',o.changed,o.review,'Reviewed answers'],
      ['Felt ready but needed practice',o.readyGap,o.readyObserved,'Felt ready and checked on the same question'],
      ['Median estimated active time',m.n?m.value/4:'',null,'Minutes across '+m.n+' answers'],
      ...o.hard.slice(1).map((n,i)=>[difficulty[i+1],n,o.reflected,'Answers with reflections']),
      ...o.help.map((n,i)=>['Reported · '+help[i],n,o.answers,'All answers']),
      ['Preset tasks with summaries',o.sharedCode,o.code,'Submitted preset tasks'],
      ['Valid checks',o.checked,o.sharedCode,'Preset tasks with summaries'],
      ['Passed all checks on submitted code',o.pass,o.checked-o.stale,'Answers checked in their submitted form'],
      ['Passed on first check',o.firstPass,o.checked,'Tasks with valid checks'],
      ['Edited without rechecking',o.stale,o.checked,'Tasks with valid checks'],
      ['Edited and rechecked after a failed check',o.retry,o.failed,'Failed initial checks'],
      ['Passed all checks after revision',o.fixed,o.retry,'Rechecked after a failed check'],
      ['Passing code checked in class',o.passObserved,o.pass,'Submitted code passing all checks'],
      ['Passed but needs practice',o.passGap,o.passObserved,'Passing code checked on the same question'],
      ['Viewed a hint in Chinese',o.hints,o.sharedCode,'Preset tasks with summaries'],
      ['Attempted a prediction',o.trace,o.sharedCode,'Preset tasks with summaries'],
      ['Correct first prediction',o.traceFirst,o.trace,'Tasks with predictions'],
      ['Correct after retry',o.traceRetry,o.trace,'Tasks with predictions'],
      ['Viewed explanation after prediction',o.reveal,o.trace,'Tasks with predictions'],
      ['Runs returning errors',o.errorRuns,o.runs,'Runs returning results'],
      ...hotspots(o,true).map(t=>['Missed on submitted code · '+t.name,t.current,null,'Answers']),
      ...hotspots(o).flatMap(t=>[['Failed first check · '+t.name,t.miss,null,'Attempts'],
        ['Fixed on recheck · '+t.name,t.fixed,t.paired,'Edited and rechecked after failing this test']])
    ];
  }
  function csv(reports,demo){
    const rows=[['Source','Grade','Week','Measure','Value','Denominator','Rate','Basis']];
    const groups=reports.length>1?[...reports,{week:'All selected weeks',out:combine(reports)}]:reports;
    for(const {week,out} of groups)for(const [name,n,d,unit] of metrics(out))
      rows.push([demo?'DEMO':'Class records',reports[0].course.toUpperCase(),week,name,n,d??'',d?rate(n,d):'',unit]);
    return '\ufeff'+rows.map(row=>row.map(v=>'"'+String(v).replaceAll('"','""')+'"').join(',')).join('\r\n')+'\r\n';
  }
  function narrative(o,en,demo){
    const lines=[];
    if(demo)lines.push(en?'SIMULATED DATA ONLY.':'【模拟数据，仅作演示】');
    lines.push(en?o.submitted+' of '+o.places+' expected submissions were received. '+o.shared+' included an optional process summary.':
      '按当前名册应交 '+o.places+' 人次，实交 '+o.submitted+' 人次，其中 '+o.shared+' 人次自愿分享过程摘要。');
    if(o.checked>o.stale)lines.push(en?
      'Of '+(o.checked-o.stale)+' programming answers checked in their submitted form, '+o.pass+' passed all five tests.':
      '提交版本有检查结果的 '+(o.checked-o.stale)+' 份编程答案中，'+o.pass+' 份通过全部五项测试。');
    if(o.failed)lines.push(en?
      'Of '+o.failed+' programming answers that missed at least one initial check, '+o.retry+' were edited and rechecked. '+o.fixed+' of these passed all five checks on submission.':
      '首轮检查未全过的 '+o.failed+' 份编程答案中，'+o.retry+' 份修改后复查了提交代码，其中 '+o.fixed+' 份通过全部五项测试。');
    if(o.passObserved)lines.push(en?
      'Of '+o.pass+' answers passing all checks, '+o.passObserved+' had a same-question classroom check. '+o.passGap+' still needed practice.':
      '提交代码全通过的 '+o.pass+' 份答案中，教师当堂复核了同题的 '+o.passObserved+' 份，其中 '+o.passGap+' 份仍需练习。');
    else if(o.fullObserved)lines.push(en?
      'Of '+o.fullObserved+' full-mark answers checked in class on the same question, '+o.fullGap+' still needed practice.':
      '满分且当堂复核过同题的 '+o.fullObserved+' 份答案中，'+o.fullGap+' 份仍需练习。');
    if(o.reflected){
      const top=o.hard.slice(1,5).map((n,i)=>({n,k:i+1})).sort((a,b)=>b.n-a.n)[0];
      if(top.n)lines.push(en?top.n+' of '+o.reflected+' reflections identified “'+P.difficulty[top.k]+'” as the hardest part.':
        '在 '+o.reflected+' 份难点反馈中，有 '+top.n+' 份选择了“'+zhDifficulty[top.k]+'”。');
    }
    if(o.aidedObserved)lines.push(en?
      'Students reported AI help on '+(o.answers-o.help[0]-o.undeclared)+' answers. Teachers checked '+o.aidedObserved+' of these in class and saw '+o.aidedShown+' successful explanations.':
      '自报使用 AI 的 '+(o.answers-o.help[0]-o.undeclared)+' 份答案中，教师复核了同题的 '+o.aidedObserved+' 份，其中 '+o.aidedShown+' 份能独立讲清。');
    if(o.base7){
      lines.push(en?
        'Of '+o.base7+' initial checks indicating a need for practice, '+o.match7+' had a matched follow-up after at least seven days.'+
          (o.match7?' '+o.gain7+' of these demonstrated the skill.':''):
        '当堂需要练习的 '+o.base7+' 人次中，'+o.match7+' 人次在至少七天后完成了同技能配对复测'+(o.match7?'，其中 '+o.gain7+' 人次能独立讲清。':'。'));
    }
    if(o.keptMatch)lines.push(en?
      'Among '+o.keptMatch+' matched follow-ups for initially successful learners, '+o.kept+' still demonstrated the skill after at least seven days.':
      '当堂已讲清且至少七天后有可比复测的 '+o.keptMatch+' 人次中，'+o.kept+' 人次仍能讲清。');
    lines.push(en?'Counts refer to submissions or answers, not unique students. Optional records and missing follow-ups limit interpretation. These observations cannot establish causality.':
      '跨周按人次或题次统计，同一学生可重复计入。自愿分享和复测缺失会影响代表性，数据不能证明教学效果的因果关系。');
    return lines.join(' ');
  }

  function download(host,reports,demo,pdf=false){
    const blob=pdf?new Blob([window.WeeklyBrief.pdf(reports,demo)],{type:'application/pdf'}):
      new Blob([csv(reports,demo)],{type:'text/csv;charset=utf-8'});
    const link=add(host,'a'),url=URL.createObjectURL(blob);
    link.href=url;
    link.download=(demo?'DEMO-':'')+'9618-'+reports[0].course+'-'+reports[0].week+
      (reports.length>1?'-to-'+reports.at(-1).week:'')+(pdf?'.pdf':'.csv');
    link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),2000);
  }
  function table(host,head,rows){
    const wrap=add(host,'div','wk-ledger');
    const t=add(wrap,'table'),tr=add(add(t,'thead'),'tr');
    head.forEach(text=>{add(tr,'th','',text).scope='col';});
    const body=add(t,'tbody');
    for(const row of rows){
      const line=add(body,'tr');
      row.forEach((value,i)=>add(line,i?'td':'th','',value));
    }
  }
  function meter(host,label,n,d){
    const row=add(host,'div','wk-measure');
    add(row,'span','',label);
    if(d){
      const p=add(row,'progress');p.max=d;p.value=n;p.setAttribute('aria-label',label);
    }else add(row,'span');
    add(row,'strong','',d?ratio(n,d)+' · '+rate(n,d):'No data');
  }
  function render(host,reports){
    const demo=!!window.ClassCloud.demo,o=combine(reports);
    const weeks=reports.map(x=>x.week.replace('-w',' W')).join(' · ');
    const scope=reports[0].course.toUpperCase()+'  /  '+weeks;
    host.replaceChildren();
    const page=add(host,'div','wk-learning');page.lang='en';
    const head=add(page,'div','wk-bar');
    add(head,'span','wk-kicker',(demo?'SIMULATED DATA    ·    ':'')+scope);
    const exportBar=add(head,'div','wk-buttons');
    action(exportBar,'Export one-page PDF',()=>download(page,reports,demo,true),true);
    action(exportBar,'Export summary CSV',()=>download(page,reports,demo));
    const lead=add(page,'section','wk-brief');
    add(lead,'strong','wk-kicker',demo?'Preview class · Fictional records':'9618  /  Classroom observations');
    add(lead,'h2','','Learning and independent checks');
    window.AnswerEditors?.credit(lead,'English report interface');
    const cards=add(lead,'div','wk-milestones');
    function tile(label,n,d,note){
      const card=add(cards,'div');
      add(card,'span','',label);add(card,'strong','',ratio(n,d));
      add(card,'small','',note);
    }
    tile('Shared a summary',o.shared,o.submitted,'Received '+o.submitted+' / Expected '+o.places+'');
    if(o.retry)tile('Passed after revision',o.fixed,o.retry,'Rechecked after initial failure');
    else tile('Explained in class',o.shown,o.observed,'Checked by the teacher');
    tile('Explained after 7+ days',o.gain7,o.match7,'Matched follow-ups after initial difficulty in class');
    add(lead,'p','','Only the latest submission per student per week counts. A student can count in multiple weeks. Blanks mean no comparable records.');
    const summary=add(page,'section','wk-box');
    const top=add(summary,'div','wk-bar');
    add(top,'h3','','Briefing');
    const bar=add(top,'div','wk-buttons');
    let english=true;
    const lang=action(bar,'English',()=>{english=!english;show();});
    const copy=action(bar,'Copy briefing',async()=>{
      try{
        await navigator.clipboard.writeText(text.textContent);
        if(text.isConnected)note('Briefing copied');
      }catch{
        const range=document.createRange();range.selectNodeContents(text);
        const sel=window.getSelection();sel.removeAllRanges();sel.addRange(range);
        note('Briefing selected. Press Ctrl+C or ⌘C to copy.');
      }
    },true);
    const text=add(summary,'p','wk-narrative'),note=W.status(summary);
    function show(){
      lang.textContent=english?'Chinese':'English';
      text.lang=english?'en':'zh-CN';text.textContent=scope+' · '+narrative(o,english,demo);note('');
    }
    show();
    if(!o.submitted){
      add(page,'p','wk-notice','No submissions yet. Private drafts and unsubmitted activity are excluded.');return;
    }
    if(reports.length>1){
      const trend=add(page,'section','wk-box');
      add(trend,'h3','','Compare weeks');
      table(trend,['Week','Received / expected','Shared / received','Explained / checked','Explained after a week / matched'],
        reports.map(({week,out:r})=>[week,ratio(r.submitted,r.places),ratio(r.shared,r.submitted),
          ratio(r.shown,r.observed),ratio(r.gain7,r.match7)]));
      add(trend,'p','wk-sub','Difficulty and participation can vary by week. The last column includes only students who initially needed practice.');
    }
    if(o.code&&o.sharedCode){
      const section=add(page,'section','wk-box');
      add(section,'span','wk-kicker','01    /    PYTHON');
      add(section,'h3','','How did the submitted code perform?');
      meter(section,'Passed all five tests',o.pass,o.checked-o.stale);
      add(section,'p','wk-sub','Preset answers · '+o.code+' total · '+o.sharedCode+' with summaries · '+o.checked+' checked · '+o.stale+' edited since checking.');
      add(section,'p','wk-sub','Only shared results for the submitted code count above. Checks on starter code and earlier visits are excluded.');
      const list=hotspots(o,true);
      if(list.length){
        const item=list[0],box=add(section,'div','wk-teach');
        add(box,'strong','','Demonstrate next lesson · '+item.name);
        add(box,'p','','Answers failing this test · '+item.current+'. Ask students to trace a fresh input.');
        if(list.length>1){
          const more=add(section,'details');
          add(more,'summary','','View all missed checks on submitted code');
          table(more,['Check','Answers'],list.map(x=>[x.name,x.current]));
        }
      }
      if(o.checked){
        const history=add(section,'details'),initial=hotspots(o);
        add(history,'summary','','First checks and revisions');
        meter(history,'Passed on the first check',o.firstPass,o.checked);
        meter(history,'Rechecked after initial failure',o.retry,o.failed);
        meter(history,'Passed after revision',o.fixed,o.retry);
        if(initial.length)table(history,['Check','Initially failed','Rechecked','Passed'],initial.map(x=>[x.name,x.miss,x.paired,x.fixed]));
      }
      add(section,'h3','','Can students predict a new result?');
      meter(section,'Attempted a prediction',o.trace,o.sharedCode);
      meter(section,'Correct on first attempt',o.traceFirst,o.trace);
      add(section,'p','wk-sub',o.traceRetry+' correct after a retry, '+o.reveal+' viewed an explanation and '+(o.trace-o.traceFirst-o.traceRetry-o.reveal)+' remain unresolved. Predictions count as practice only.');
    }
    const oral=add(page,'section','wk-box');
    add(oral,'span','wk-kicker','CLASSROOM    /    Teacher observations');
    add(oral,'h3','','Can students explain their submitted work?');
    meter(oral,'Checked by the teacher',o.observed,o.submitted);
    meter(oral,'Explained independently',o.shown,o.observed);
    if(o.code&&o.sharedCode){
      meter(oral,'Passed all checks but needs practice',o.passGap,o.passObserved);
      add(oral,'p','wk-sub','Passing answers · '+o.pass+' · Checked in class on the same question · '+o.passObserved);
    }
    if(o.full)meter(oral,'Full marks but needs practice',o.fullGap,o.fullObserved);
    if(o.ready)meter(oral,'Felt ready but needs practice',o.readyGap,o.readyObserved);
    add(oral,'p','wk-sub','The practice count only includes classroom checks on the same question. Ask the student to explain or sketch a step without a device.');
    if(o.answers>o.help[0]+o.undeclared){
      add(oral,'h3','','Can students explain answers after reporting AI help?');
      meter(oral,'Checked on the same question',o.aidedObserved,o.answers-o.help[0]-o.undeclared);
      meter(oral,'Explained during the check',o.aidedShown,o.aidedObserved);
      add(oral,'p','wk-sub','Each check matches one question. Reported help includes hints and debugging. These counts cannot establish authorship or the effect of AI.');
    }
    add(oral,'h3','','Can students explain it later?');
    table(oral,['Classroom result','Initial','Matched','Explained / matched','Unmatched'],[
      ['Needs practice → 2+ days',o.base2,o.match2,ratio(o.gain2,o.match2),o.base2-o.match2],
      ['Needs practice → 7+ days',o.base7,o.match7,ratio(o.gain7,o.match7),o.base7-o.match7],
      ['Explained → 7+ days',o.keepBase,o.keptMatch,ratio(o.kept,o.keptMatch),o.keepBase-o.keptMatch]
    ]);
    add(oral,'p','wk-sub','Follow-ups match the student, version, question and skill at least 48 or 168 hours after the in-class check. Keep custom questions on the same skill. Missing, early or different questions count as unmatched.');
    const extra=add(page,'section','wk-box');
    add(extra,'span','wk-kicker','REFLECTION    /    Optional feedback');
    add(extra,'h3','','Which step was hardest?');
    if(o.reflected)for(let i=1;i<=5;i++)meter(extra,difficulty[i],o.hard[i],o.reflected);
    else add(extra,'p','wk-sub','No reflections yet.');
    const m=median(o);
    if(o.shared)add(extra,'p','wk-sub',(o.review?'After reviewing, '+o.changed+' / '+o.review+' answers were edited. ':'')+o.asked+' requested help. '+
      (m.n?'Across '+m.n+' answers with estimates, median active time per answer was '+P.duration(m.value)+'。':''));
    const detail=add(extra,'details');
    add(detail,'summary','','AI use, revisions and counting rules');
    for(const [i,n] of o.help.entries())meter(detail,help[i],n,o.answers);
    add(detail,'p','wk-sub','Students report AI use per question. Activity and self-reports cannot establish authorship.');
    add(detail,'p','wk-sub',o.revised+' resubmitted. Both versions were marked for '+o.paired+' submissions. Scores rose for '+o.improved+', stayed the same for '+(o.paired-o.improved-o.lower)+' and fell for '+o.lower+'。');
    if(o.sharedCode||o.runs)add(detail,'p','wk-sub','Hints in Chinese were opened on '+o.hints+' preset tasks. Of '+o.runs+' Python runs returning results, '+o.errorRuns+' returned errors. Failed checks are counted separately.');
    add(detail,'p','wk-sub','Estimated activity counts gaps of up to 60 seconds on one question during this visit, in 15-second steps. Each question is capped at 60 minutes and 99 events. Missing or shorter samples are excluded from the median.');
    add(detail,'p','wk-sub','Expected counts use the current roster. Exports contain class totals only. Keep them within school because small groups may be identifiable.');
  }
  return Object.freeze({summarise,combine,median,hotspots,metrics,csv,narrative,render,followUps});
})();
