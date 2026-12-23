'use strict';

// Teacher-only, derived from already submitted versions. Aggregates contain
// counts and public task IDs only, never a roster, prompt or student text.
window.WeeklyReport=(()=>{
  const W=window.Weekly,P=window.WeeklyProcess,V=window.WeeklyVariants,{add,action}=W;
  const difficulty=['','读懂题意','选择方法','跟踪步骤','检查结果','没有困难'];
  const help=['未使用 AI','解释或提示','协助调试','生成部分或全部答案','其他 AI 帮助'];
  const ratio=(n,d)=>d?n+'/'+d:'—';
  const rate=(n,d)=>d?Math.round(100*n/d)+'%':'—';
  const counters=('places submitted shared revised paired improved lower answers observed shown aidedObserved aidedShown marked full fullObserved fullGap '+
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
        ['Still missing checks',r=>r.retry&&r.last!=='-'&&r.last!==P.full],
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
    if(r.first===P.full){out.firstPass++;return;}
    out.failed++;
    const paired=r.retry&&r.last!=='-';
    if(paired){out.retry++;if(r.last===P.full)out.fixed++;}
    for(let j=0;j<5;j++)if(r.first[j]==='0'){
      const k=task.id+'/'+j;
      const test=out.tests[k]??={miss:0,paired:0,fixed:0};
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
        out.help[Object.keys(W.uses).indexOf(v.help[i])]++;
        if(observed&&v.help[i]!=='none'){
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
        const t=out.tests[key]??={miss:0,paired:0,fixed:0};
        t.miss+=d.miss;t.paired+=d.paired;t.fixed+=d.fixed;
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
  function hotspots(o){
    return Object.entries(o.tests).map(([k,t])=>{
      const [id,i]=k.split('/'),task=window.WeeklyPython.tasks.find(t=>t.id===id);
      return {...t,name:task.title+' · '+task.tests[+i].name};
    }).sort((a,b)=>b.miss-a.miss||a.name.localeCompare(b.name));
  }
  // Only fixed labels, registry test names, validated year/week keys and
  // numbers reach CSV. Empty denominators must not turn into zero percent.
  function metrics(o){
    const m=median(o);
    return [
      ['提交人次',o.submitted,o.places,'当前名册人次'],
      ['分享过程摘要',o.shared,o.submitted,'已提交人次'],
      ['修订后再次提交',o.revised,o.submitted,'已提交人次'],
      ['首版和最新版都有教师评分',o.paired,o.revised,'修订人次'],
      ['修订后总分提高',o.improved,o.paired,'两版已评人次'],
      ['修订后总分降低',o.lower,o.paired,'两版已评人次'],
      ['教师当堂复核',o.observed,o.submitted,'已提交人次'],
      ['当堂独立讲清',o.shown,o.observed,'已复核人次'],
      ['自报使用 AI 的答案已复核',o.aidedObserved,o.answers-o.help[0],'自报使用 AI 的答案'],
      ['自报使用 AI 后当堂讲清',o.aidedShown,o.aidedObserved,'自报使用 AI 且同题已复核的答案'],
      ['已复核的满分答案',o.fullObserved,o.full,'满分答案'],
      ['满分但当堂仍需练习',o.fullGap,o.fullObserved,'同题已复核的满分答案'],
      ['第 2 天可配对',o.match2,o.base2,'当堂需练习人次'],
      ['第 2 天转为能讲清',o.gain2,o.match2,'第 2 天同技能配对人次'],
      ['第 7 天可配对',o.match7,o.base7,'当堂需练习人次'],
      ['第 7 天转为能讲清',o.gain7,o.match7,'第 7 天同技能配对人次'],
      ['当堂已讲清且第 7 天可配对',o.keptMatch,o.keepBase,'当堂已讲清人次'],
      ['第 7 天仍能讲清',o.kept,o.keptMatch,'当堂已讲清且第 7 天同技能配对人次'],
      ['申请帮助',o.asked,o.times.reduce((a,b)=>a+b,0),'有摘要的答案'],
      ['打开复查后编辑',o.changed,o.review,'打开过复查的答案'],
      ['自评能解释但当堂仍需练习',o.readyGap,o.readyObserved,'自评能解释且同题已复核的答案'],
      ['估计活动时间中位数',m.n?m.value/4:'',null,'分钟，样本 '+m.n+' 题'],
      ...o.hard.slice(1).map((n,i)=>[difficulty[i+1],n,o.reflected,'填写难点的答案']),
      ...o.help.map((n,i)=>['自报 · '+help[i],n,o.answers,'全部答案']),
      ['分享摘要的预设编程题',o.sharedCode,o.code,'已交预设编程题'],
      ['有有效检查',o.checked,o.sharedCode,'分享摘要的预设编程题'],
      ['首次全部通过',o.firstPass,o.checked,'有有效检查的编程题'],
      ['编辑后未重查',o.stale,o.checked,'有有效检查的编程题'],
      ['初次未全过且修改后复查',o.retry,o.failed,'初次未全过的编程题'],
      ['修改复查后全部通过',o.fixed,o.retry,'初次未全过且有有效复查的编程题'],
      ['已当堂复核的全通过代码',o.passObserved,o.pass,'提交代码全通过的编程题'],
      ['全通过但当堂仍需练习',o.passGap,o.passObserved,'同题已复核的全通过代码'],
      ['打开中文提示',o.hints,o.sharedCode,'分享摘要的预设编程题'],
      ['尝试预测',o.trace,o.sharedCode,'分享摘要的预设编程题'],
      ['预测首次正确',o.traceFirst,o.trace,'有预测的编程题'],
      ['预测重试后正确',o.traceRetry,o.trace,'有预测的编程题'],
      ['预测后查看讲解',o.reveal,o.trace,'有预测的编程题'],
      ['运行返回错误',o.errorRuns,o.runs,'已返回结果的运行次数'],
      ...hotspots(o).flatMap(t=>[['首次未过 · '+t.name,t.miss,null,'题次'],
        ['复查已修好 · '+t.name,t.fixed,t.paired,'该项首次未过且有修改复查的题次']])
    ];
  }
  function csv(reports,demo){
    const rows=[['数据来源','年级','周次','指标','数值','分母','比例','口径']];
    const groups=reports.length>1?[...reports,{week:'全部所选周',out:combine(reports)}]:reports;
    for(const {week,out} of groups)for(const [name,n,d,unit] of metrics(out))
      rows.push([demo?'模拟 DEMO':'班级记录',reports[0].course.toUpperCase(),week,name,n,d??'',d?rate(n,d):'',unit]);
    return '\ufeff'+rows.map(row=>row.map(v=>'"'+String(v).replaceAll('"','""')+'"').join(',')).join('\r\n')+'\r\n';
  }
  function narrative(o,en,demo){
    const lines=[];
    if(demo)lines.push(en?'SIMULATED DATA ONLY.':'【模拟数据，仅作演示】');
    lines.push(en?o.submitted+' of '+o.places+' expected submissions were received. '+o.shared+' included an optional process summary.':
      '按当前名册应交 '+o.places+' 人次，实交 '+o.submitted+' 人次，其中 '+o.shared+' 人次自愿分享过程摘要。');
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
        '在 '+o.reflected+' 份难点反馈中，有 '+top.n+' 份选择了“'+difficulty[top.k]+'”。');
    }
    if(o.aidedObserved)lines.push(en?
      'Students reported AI help on '+(o.answers-o.help[0])+' answers. Teachers checked '+o.aidedObserved+' of these in class and saw '+o.aidedShown+' successful explanations.':
      '自报使用 AI 的 '+(o.answers-o.help[0])+' 份答案中，教师复核了同题的 '+o.aidedObserved+' 份，其中 '+o.aidedShown+' 份能独立讲清。');
    if(o.base7){
      lines.push(en?
        'Of '+o.base7+' initial checks indicating a need for practice, '+o.match7+' had a matched follow-up after at least seven days.'+
          (o.match7?' '+o.gain7+' of these demonstrated the skill.':''):
        '当堂需要练习的 '+o.base7+' 人次中，'+o.match7+' 人次在至少七天后完成了同技能配对复测'+(o.match7?'，其中 '+o.gain7+' 人次能独立讲清。':'。'));
    }
    if(o.keptMatch)lines.push(en?
      'Among '+o.keptMatch+' matched follow-ups for initially successful learners, '+o.kept+' still demonstrated the skill after seven days.':
      '当堂已讲清且一周后有可比复测的 '+o.keptMatch+' 人次中，'+o.kept+' 人次仍能讲清。');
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
    add(row,'strong','',d?ratio(n,d)+' · '+rate(n,d):'暂无');
  }
  function render(host,reports){
    const demo=!!window.ClassCloud.demo,o=combine(reports);
    const weeks=reports.map(x=>x.week.replace('-w',' W')).join(' · ');
    const scope=reports[0].course.toUpperCase()+'  /  '+weeks;
    host.replaceChildren();
    const page=add(host,'div','wk-learning');page.lang='zh-CN';
    const head=add(page,'div','wk-bar');
    add(head,'span','wk-kicker',(demo?'模拟数据  /  DEMO    ·    ':'')+scope);
    const exportBar=add(head,'div','wk-buttons');
    action(exportBar,'导出英文单页 PDF',()=>download(page,reports,demo,true),true);
    action(exportBar,'导出汇总 CSV',()=>download(page,reports,demo));
    const lead=add(page,'section','wk-brief');
    add(lead,'strong','wk-kicker',demo?'模拟班级 · 以下均为虚构记录':'9618  /  课堂观察');
    add(lead,'h2','','学习过程与独立复核');
    const cards=add(lead,'div','wk-milestones');
    function tile(label,n,d,note){
      const card=add(cards,'div');
      add(card,'span','',label);add(card,'strong','',ratio(n,d));
      add(card,'small','',note);
    }
    tile('自愿分享过程',o.shared,o.submitted,'实交 '+o.submitted+' / 应交 '+o.places+' 人次');
    if(o.retry)tile('修改复查后全过',o.fixed,o.retry,'初次未全过且修改复查的题次');
    else tile('当堂能讲清',o.shown,o.observed,'教师已复核的人次');
    tile('一周后能讲清',o.gain7,o.match7,'当堂需练习且有配对复测的人次');
    add(lead,'p','','每周每人只取最新版。跨周累计人次，空白项没有可比样本。');
    const summary=add(page,'section','wk-box');
    const top=add(summary,'div','wk-bar');
    add(top,'h3','','汇报摘要');
    const bar=add(top,'div','wk-buttons');
    let english=false;
    const lang=action(bar,'English',()=>{english=!english;show();});
    const copy=action(bar,'复制摘要',async()=>{
      try{
        await navigator.clipboard.writeText(text.textContent);
        if(text.isConnected)note('已复制当前摘要');
      }catch{
        const range=document.createRange();range.selectNodeContents(text);
        const sel=window.getSelection();sel.removeAllRanges();sel.addRange(range);
        note('已选中摘要，请按 Ctrl+C 或 ⌘C 复制。');
      }
    },true);
    const text=add(summary,'p','wk-narrative'),note=W.status(summary);
    function show(){
      lang.textContent=english?'中文':'English';copy.textContent=english?'Copy briefing':'复制摘要';
      text.lang=english?'en':'zh-CN';text.textContent=scope+' · '+narrative(o,english,demo);note('');
    }
    show();
    if(!o.submitted){
      add(page,'p','wk-notice','目前没有已交作业。私人草稿和未提交的操作不会进入统计。');return;
    }
    if(reports.length>1){
      const trend=add(page,'section','wk-box');
      add(trend,'h3','','各周对照');
      table(trend,['周次','实交 / 应交','分享 / 实交','当堂讲清 / 复核','一周后讲清 / 配对'],
        reports.map(({week,out:r})=>[week,ratio(r.submitted,r.places),ratio(r.shared,r.submitted),
          ratio(r.shown,r.observed),ratio(r.gain7,r.match7)]));
      add(trend,'p','wk-sub','周次之间题目难度和参与者可能不同。最后一列只看当堂需练习者。');
    }
    if(o.code&&o.sharedCode){
      const section=add(page,'section','wk-box');
      add(section,'span','wk-kicker','01    /    PYTHON');
      add(section,'h3','','第一次没通过，后来改好了吗？');
      add(section,'p','wk-sub','共交 '+o.code+' 份预设编程答案，'+o.sharedCode+' 份带摘要，'+o.checked+' 份有有效检查。只看本次打开作业后完成的检查，跳过原样起始代码。');
      meter(section,'第一次全部通过',o.firstPass,o.checked);
      meter(section,'首次未全过，修改后复查',o.retry,o.failed);
      meter(section,'上述复查中全部通过',o.fixed,o.retry);
      add(section,'p','wk-sub','首次未全过中有 '+(o.failed-o.retry)+' 份没有修改后复查提交代码。所有已检查答案中有 '+o.stale+' 份改动后未重查，旧结果不代表提交代码。');
      const list=hotspots(o);
      if(list.length){
        const item=list[0],box=add(section,'div','wk-teach');
        add(box,'strong','','下一课可演示 · '+item.name);
        add(box,'p','','首次有 '+item.miss+' 份未通过这一项，'+item.paired+' 份修改后重查，其中 '+item.fixed+' 份通过了这一项。请学生换一组输入，手写关键变量的变化。');
        const more=add(section,'details');
        add(more,'summary','','查看首次未过的测试项');
        table(more,['测试项','首次未过','修改复查','该项已通过'],list.map(x=>[x.name,x.miss,x.paired,x.fixed]));
      }
      add(section,'h3','','换一组输入，能预测结果吗？');
      meter(section,'尝试预测',o.trace,o.sharedCode);
      meter(section,'第一次预测正确',o.traceFirst,o.trace);
      add(section,'p','wk-sub',o.traceRetry+' 份重试后答对，'+o.reveal+' 份查看讲解，'+(o.trace-o.traceFirst-o.traceRetry-o.reveal)+' 份尚未解决。预测属练习，不计为独立复核。');
    }
    const oral=add(page,'section','wk-box');
    add(oral,'span','wk-kicker','CLASSROOM    /    教师当堂记录');
    add(oral,'h3','','交上来的答案，学生能讲清吗？');
    meter(oral,'教师已复核',o.observed,o.submitted);
    meter(oral,'当堂能独立讲清',o.shown,o.observed);
    if(o.code&&o.sharedCode){
      meter(oral,'全通过，仍需练习',o.passGap,o.passObserved);
      add(oral,'p','wk-sub','提交代码全过 '+o.pass+' 份，其中 '+o.passObserved+' 份复核了同一题。');
    }
    if(o.full)meter(oral,'作业满分，仍需练习',o.fullGap,o.fullObserved);
    if(o.ready)meter(oral,'自评能解释，仍需练习',o.readyGap,o.readyObserved);
    add(oral,'p','wk-sub','“仍需练习”只在同题有当堂记录的答案中统计。建议让学生不用设备，现场解释一步或画出过程。');
    if(o.answers>o.help[0]){
      add(oral,'h3','','自报用过 AI，能独立解释吗？');
      meter(oral,'自报使用 AI 且已同题复核',o.aidedObserved,o.answers-o.help[0]);
      meter(oral,'上述复核中能讲清',o.aidedShown,o.aidedObserved);
      add(oral,'p','wk-sub','仅按被复核的那道题匹配。自报包括提示、调试等帮助。不能据此判定代写，或推断使用 AI 的效果。');
    }
    add(oral,'h3','','隔几天再问，能讲清吗？');
    table(oral,['当堂表现','起始','有效配对','能讲清 / 配对','未配对'],[
      ['需练习 → 2 天',o.base2,o.match2,ratio(o.gain2,o.match2),o.base2-o.match2],
      ['需练习 → 7 天',o.base7,o.match7,ratio(o.gain7,o.match7),o.base7-o.match7],
      ['已讲清 → 7 天',o.keepBase,o.keptMatch,ratio(o.kept,o.keptMatch),o.keepBase-o.keptMatch]
    ]);
    add(oral,'p','wk-sub','从当堂记录起满 48 或 168 小时，同人、同版本、同题、同技能配对。教师自拟题需保持技能一致。未到期、缺测、提前或换题均列作未配对。');
    const extra=add(page,'section','wk-box');
    add(extra,'span','wk-kicker','REFLECTION    /    自愿反馈');
    add(extra,'h3','','学生觉得哪一步最难？');
    if(o.reflected)for(let i=1;i<=5;i++)meter(extra,difficulty[i],o.hard[i],o.reflected);
    else add(extra,'p','wk-sub','尚无学生分享难点。');
    const m=median(o);
    if(o.shared)add(extra,'p','wk-sub',(o.review?'打开复查后有 '+o.changed+' / '+o.review+' 份继续编辑。':'')+o.asked+' 份自评需要帮助。'+
      (m.n?'有时间估计的 '+m.n+' 份答案中，每题活动时间中位数为 '+P.duration(m.value)+'。':''));
    const detail=add(extra,'details');
    add(detail,'summary','','查看 AI 使用自报、版本变化和统计口径');
    for(const [i,n] of o.help.entries())meter(detail,help[i],n,o.answers);
    add(detail,'p','wk-sub','AI 选项由学生逐题填写。自报和过程信号都不能判断作者身份。');
    add(detail,'p','wk-sub',o.revised+' 人次重新提交，'+o.paired+' 人次首版和最新版都有教师评分。总分提高 '+o.improved+'，持平 '+(o.paired-o.improved-o.lower)+'，下降 '+o.lower+'。');
    if(o.sharedCode||o.runs)add(detail,'p','wk-sub','预设编程题中 '+o.hints+' 份打开中文提示。所有 Python 运行返回结果 '+o.runs+' 次，其中 '+o.errorRuns+' 次返回程序错误。测试未全过另计。');
    add(detail,'p','wk-sub','活动时间仅估计本次访问内同题操作间不超过 60 秒的间隔，以 15 秒为一档，每题上限 60 分钟。不足一档或无数据不计入中位数。次数每题最高计 99 次。');
    add(detail,'p','wk-sub','应交按当前名册计算。导出仅含班级汇总。小班或小样本可能被间接识别，请按校内范围使用。');
  }
  return Object.freeze({summarise,combine,median,hotspots,metrics,csv,narrative,render,followUps});
})();
