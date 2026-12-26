'use strict';

window.P3InsightsView=(()=>{
  const {topics,dayLabel,summarise,csv}=window.P3Insights;
  const {put,div,btn}=window.P3Practice;
  const ink='#102d43',grey='#4b6375',line='#dae4e9',mist='#eef3f6';
  const teal='#087863',rust='#b7472a',blue='#3565ab',gold='#a26012';
  const sum=(w,t)=>w.reduce((s,x)=>s+x[t],0);
  const pct=(n,d)=>d<5?'':Math.round(n*100/d)+'%';
  const topic=(r,en)=>topics[r.task][en?2:1];
  const fileDay=d=>dayLabel(d).replaceAll('-','');
  function save(blob,name){
    const a=document.createElement('a'),url=URL.createObjectURL(blob);
    a.download=name;a.href=url;document.body.append(a);a.click();a.remove();
    setTimeout(()=>URL.revokeObjectURL(url),30000);
  }
  const words=en=>(zh,eng)=>en?eng:zh;
  function sourceLabel(kind,en){
    const t=words(en);
    return kind==='demo'?t('模拟数据 · 非真实班级','SIMULATED DATA · NOT CLASS RESULTS'):
      kind==='snapshot'?t('正式班级 · 查询快照','CLASS DATA · SNAPSHOT'):t('教师端 · 班级汇总','TEACHER · CLASS REPORT');
  }

  // The display and the PNG share one drawing and the same filtered totals.
  // Labels are measured on the rendering device to allow for CJK fallbacks.
  const bankLabel=en=>en?'QUESTION BANK · DESIGN':'题库设计 · 非作答数据';
  const visibleRows=(s,mode)=>s.list.filter(r=>mode==='retry'?r.wrong:r.known);
  function draw(canvas,s,{kind,en,mode,page,bank}){
    const t=words(en),g=canvas.getContext('2d'),W=1200,H=675;
    canvas.width=2*W;canvas.height=2*H;g.scale(2,2);
    function rect(x,y,w,h,color,r=0){
      if(w<=0||h<=0)return;
      g.fillStyle=color;g.beginPath();g.roundRect(x,y,w,h,Math.min(w/2,h/2,r));g.fill();
    }
    function text(str,x,y,size=20,color=ink,weight=500,align='left',max=1100){
      const font=n=>weight+' '+n+'px "Inter","Segoe UI","PingFang SC","Microsoft YaHei","Noto Sans CJK SC",Arial,sans-serif';
      g.font=font(size);
      while(g.measureText(str).width>max&&size>13)g.font=font(--size);
      g.textAlign=align;g.textBaseline='middle';g.fillStyle=color;
      g.fillText(str,x,y,max);
    }
    const rule=y=>rect(52,y,1096,1,line);
    function key(x,y,c,label){rect(x,y-6,13,13,c,3);text(label,x+21,y,16,grey,550)}
    const date=dayLabel(s.today),prefix=mode==='week'?'G11 + G12':'G12  /  PAPER 3';
    const period=mode==='week'||mode==='bank'?date:(s.start?dayLabel(s.start)+' – ':t('截至 ','Through '))+date;
    const foot=mode==='bank'?t('统计范围为 G12 Paper 3 整套快练。原始闪卡由 Zhao Jiachen 贡献。','Full G12 Paper 3 practice pack. Original flashcards contributed by Zhao Jiachen.'):
      kind==='demo'?t('模拟数据仅供演示，不能作为学生表现。','Synthetic records for demonstrations only.'):
      kind==='snapshot'?t('数据来源为 Firebase Authentication 和 Firestore 的班级汇总。','Based on aggregate Firebase Authentication and Firestore records.'):
      t('来源为 Firestore 教师端汇总，日期按上海时间计算。','Based on Firestore class totals. Dates use Shanghai time.');
    rect(0,0,W,H,'#ffffff');rect(0,0,W,8,kind==='demo'?gold:teal);
    text('CS 9618     /     '+prefix+(mode!=='week'&&s.unit?'     /     '+s.unit:''),52,45,17,teal,750);
    text(period,1148,45,17,grey,550,'right');
    text(mode==='bank'?bankLabel(en):sourceLabel(kind,en),600,45,16,kind==='demo'?gold:blue,700,'center',370);
    rule(75);
    const title=v=>text(v,52,120,36,ink,750,'left',1096);
    const sub=v=>text(v,52,170,20,grey,500,'left',1096);
    const note=(a,b)=>{
      rule(572);
      text(a,52,599,17,ink,600,'left',1096);
      text(b||foot,52,634,16,grey,450,'left',1096);
      if(b)text(foot,52,657,13,grey,450,'left',1096);
    };
    if(mode==='open'){
      window.P3OpenView.chart(s,{en,t,rect,text,title,sub,note});return;
    }
    const eligible=visibleRows(s,mode),rows=eligible.slice(page*6,page*6+6);
    const c=s.total,total=c.known+c.again;
    if(mode==='bank'){
      const names={'13':t('数据表示','Data representation'),'14':t('通信','Communication'),
        '15':t('硬件与虚拟机','Hardware and virtual machines'),'16':t('系统软件','System software'),'17':t('安全','Security')};
      const cards=sum(bank,'cards'),checks=sum(bank,'checks'),open=sum(bank,'open');
      title(t(cards+' 张概念卡配套 '+(checks+open)+' 道应用题，覆盖 '+bank.length+' 章',
        cards+' concept cards and '+(checks+open)+' problems across '+bank.length+' chapters'));
      sub(t(checks+' 道可自动核对，能对照自评与首答。另有 '+open+' 道开放题，由学生对照示例自查。',
        checks+' problems support paired checks. Students compare their own work with models on '+open+' open tasks.'));
      text(t('章节','Chapter'),54,225,17,grey,650);
      const cols=[['cards',t('概念卡','Concept cards'),blue],['checks',t('自动核对','Auto-checked'),teal],['open',t('开放题','Self-checked'),gold]];
      cols.forEach(([field,label,color],i)=>{
        const x=361+i*271,max=Math.max(1,...bank.map(r=>r[field]));
        key(x,225,color,label);
        bank.forEach((r,j)=>{
          const y=274+j*51;
          if(!i){
            text(r.chapter,54,y,18,grey,500);
            text(names[r.chapter],95,y,19,ink,650,'left',240);
          }
          rect(x,y-9,170,18,mist,5);
          rect(x,y-9,170*r[field]/max,18,color,5);
          text(r[field],x+220,y,21,color,700,'right');
        });
      });
      text(t('各列按本列最大值缩放，可纵向比较同类题目的数量。','Each column has its own scale. Compare counts vertically within a column.'),54,538,16,grey);
      note(t('这里展示整套题库的设计。学生能看到哪些题，由教师选题发布决定。','The teacher selects which items to publish. These counts describe the full bank, independent of student use.'));
    }else if(mode==='week'){
      const w=s.week,N=sum(w,'size'),done=sum(w,'submitted'),logged=kind==='snapshot';
      title(logged?t(sum(w,'later')+' 个学生账号有后续登录，'+(done?'第一周已有 '+done+' 个账号交卷':'第一周作业暂未收到提交'),
        sum(w,'later')+' accounts signed in again. '+(done?done+' submitted Week 1 work.':'No Week 1 submissions yet.')):
        t('第一周作业已有 '+done+' / '+N+' 个学生账号交卷',
        done+' of '+N+' student accounts submitted Week 1 work'));
      sub(logged?t('两个年级共 '+N+' 个学生账号。后续登录只统计建号日期之后有登录记录的账号。','Across '+N+' student accounts. A return sign-in occurred on a later date than account creation.'):
        t('每个学生账号只计一次。重复提交不增加交卷人数。','Each account counts once, even when it submits several versions.'));
      const metrics=logged?[['later',t('后续登录','Return sign-in'),blue],['drafts',t('有云端草稿','Saved draft'),gold],['submitted',t('已正式交卷','Submitted'),teal]]:
        [['submitted',t('已正式交卷','Submitted'),teal],['waiting',t('尚未交卷','Not submitted'),blue]];
      const ww=1096/metrics.length;
      metrics.forEach(([field,label,color],i)=>{
        const x=52+ww*i;
        if(i)rect(x-15,216,1,268,line);
        text(label,x+6,229,20,grey,600);
        text((field==='waiting'?N-done:sum(w,field))+' / '+N,x+6,279,40,ink,750);
        for(const [j,row] of w.entries()){
          const value=field==='waiting'?row.size-row.submitted:row[field];
          const y=361+j*77,span=ww-178,n=row.size;
          text('G'+(11+j),x+6,y,18,ink,650);
          rect(x+65,y-10,span,20,mist,5);
          if(n)rect(x+65,y-10,span*value/n,20,color,5);
          text(value+' / '+n,x+ww-40,y,20,color,700,'right',82);
        }
      });
      rect(52,495,1096,54,'#eff7f5',9);
      const deadlines=logged?t('G11 和 G12 作业均已延期至 12 月 30 日（周三）23:59（上海时间）',
        'G11 and G12 deadlines extended to Wednesday 30 December, 23:59 Shanghai time'):
        t('只统计正式交卷记录，无法据此判断学生何时开始作答。','Only formal receipts count. These figures do not show when a student started.');
      text(deadlines,73,522,18,teal,650,'left',1050);
      note(logged?t('草稿只统计当前云端副本。未同步的本地作答不可见，登录记录也不能证明已开始作答。','Draft counts exclude unsynced work. A sign-in does not confirm that a student began the assignment.'):
        t('统计范围为在册 G11、G12 学生账号。未交卷的账号可能有未提交的作答。','Includes current G11 and G12 student accounts. Unsubmitted work may still be in progress.'));
    }else if(!total||(mode!=='compare'&&!c.known)){
      title(!s.list.length?t('暂无可分析的配对记录','No paired checks to analyse'):
        !total?t('暂时没有独立首答记录','No unaided checks yet'):t('暂时没有自评“记住”后的独立首答','No unaided checks after “Got it” yet'));
      sub(c.again?t('有 '+c.again+' 次首答对应“再练”，可在“自评与首答”中查看。',
        c.again+' checks followed an Again rating. See Self-ratings for details.'):
        t('还没有足够的记录来判断学生能否运用记住的概念。','There is not enough evidence to assess how well students can apply these concepts.'));
      const steps=[t('评价相关短卡','Rate linked cards'),t('首次作答并核对','Check a new problem'),t('系统自动记录结果','Automatic report')];
      steps.forEach((str,i)=>{
        const x=52+i*372;
        rect(x,260,350,162,'#f3f7f9',12);text('0'+(i+1),x+25,310,27,teal,700);
        text(str,x+25,366,22,ink,650,'left',300);
      });
      note(t('先看帮助 '+c.help+' 次，均未计入首答。开放题、单独练习和未同步的作答不参与比较。',c.help+' help-first checks excluded. Open responses, practice-only and unsynced work are outside this comparison.'));
    }else if(mode==='compare'){
      title(t('自评和首答结果是否一致？','Do card ratings match first attempts?'));
      sub(t(s.paired+' 个账号共完成 '+total+' 次可比较的首答。每个账号每题只计一次。',total+' comparable first checks from '+s.paired+' accounts. Each account counts once per problem.'));
      key(55,225,teal,t('首答正确','Correct first try'));key(261,225,rust,t('首答错误','Incorrect first try'));
      [[c.known,c.wrong,t('相关卡全选记住','All linked cards marked Got it')],[c.again,c.againWrong,t('至少一张需再练','At least one card marked Again')]].forEach(([n,bad,name],i)=>{
        const y=286+i*128;
        text(name,54,y,22,ink,650,'left',542);
        text(n?t((n-bad)+' 次正确  /  '+bad+' 次错误',(n-bad)+' correct  /  '+bad+' incorrect'):t('无记录','No checks'),1147,y,20,ink,550,'right');
        rect(54,y+29,1092,36,mist,6);
        if(n){
          const span=1092*(n-bad)/n;
          rect(54,y+29,span,36,teal,5);rect(54+span,y+29,1092-span,36,rust,5);
          if(s.paired>=5&&n>=5&&span>90)text(pct(n-bad,n),54+span/2,y+47,18,'white',700,'center');
          if(s.paired>=5&&n>=5&&1092-span>90)text(pct(bad,n),1146-(1092-span)/2,y+47,18,'white',700,'center');
        }
      });
      text(t('先看提示或解法的 '+c.help+' 次记录单独统计。','Help was viewed before checking on '+c.help+' other occasions.'),54,535,18,grey);
      note(t('按各组首答数分别计算。两组题目难度和参与学生可能不同，不能据此评价个人能力。','Bars use each group’s own total. Different tasks and participants limit comparisons.'));
    }else if(mode==='retry'&&!c.wrong){
      title(t('本次筛选中没有需要订正的首答','No first-attempt errors to revisit in this selection'));
      sub(t('自评记住后有 '+c.known+' 次独立首答。','There were '+c.known+' unaided first checks after Got it.'));
      rect(52,242,1096,213,'#eff7f5',12);
      text('0 / '+c.known,600,320,52,teal,750,'center');
      text(t('首答错 / 自评记住','Missed / Got it'),600,395,21,grey,550,'center');
      note(t('仅含已收到的配对记录，不能据此判断全班均已掌握。','Only received pairs count. Class-wide mastery remains unknown.'));
    }else{
      const showFixed=mode==='retry';
      title(showFixed?t('自评记住后做错的题，有多少当场改对？','How many missed checks were corrected in the round?'):
        t('哪些知识点自评记住了，首答仍出错？','Where did a “Got it” rating precede a mistake?'));
      sub(showFixed?t('自评记住后首答错 '+c.wrong+' 次，其中 '+c.fixed+' 次在看解法前改对。其余记录不能证明学生仍然不会。',c.fixed+' of '+c.wrong+' misses were corrected before seeing the solution. Later learning is unknown.'):
        t('相关卡全选“记住”后有 '+c.known+' 次独立首答，其中 '+c.wrong+' 次出错。按首答错的次数排序。',
        c.wrong+' of '+c.known+' first checks after “Got it” were incorrect. Rows are ordered by missed checks.'));
      const base=showFixed?'wrong':'known',part=showFixed?'fixed':'wrong';
      const max=Math.max(1,...s.list.map(r=>r[base]));
      key(54,219,showFixed?teal:rust,showFixed?t('看解法前改对','Fixed before solution'):t('首答错','First miss'));
      key(320,219,'#cbdbe5',showFixed?t('未观察到提前改对','No such correction observed'):t('首答对','First success'));
      text(showFixed?t('改对 / 首错','Fixed / missed'):t('首错 / 自评记住','Missed / Got it'),1147,219,16,grey,650,'right');
      rows.forEach((r,i)=>{
        const y=269+46*i,n=r[base],v=r[part],span=606/max;
        text(topics[r.task][0],53,y,16,grey,500);
        text(topic(r,en),108,y,18,ink,600,'left',262);
        if(n){
          rect(390,y-10,n*span,20,'#cbdbe5',4);
          rect(390,y-10,v*span,20,showFixed?teal:rust,4);
        }
        text(n?v+' / '+n:'—',1147,y,20,n&&v?(showFixed?teal:rust):grey,700,'right');
      });
      text(t('每条代表一道应用题，条长按次数计算。','Each row is one application problem. Bar lengths show counts.'),54,538,16,grey);
      text((page+1)+' / '+Math.ceil(eligible.length/6),1147,538,16,grey,600,'right');
      note(t('每个账号每题只计一次。只统计已收到的记录，先看帮助的 '+c.help+' 次不计入独立首答。',
        'One recorded check per account and task. '+c.help+' help-first records excluded.'));
    }
  }
  function render(host,data,options={}){
    const {kind='class',onRefresh,onSwitch}=options;
    const bank=options.bank||window.P3Insights.coverage(window.P3Pack?.ids||[]);
    let {en=false,mode='week',unit='',days=0,selected=''}=options,page=0;
    const root=div(host,'evidence');
    const openFilters=options.openFilters||{days:0,task:'',code:''};
    let openRequest;
    function paint(){
      root.replaceChildren();
      root.lang=en?'en':'zh-CN';
      const t=words(en),s=summarise(data,{days,unit}),c=s.total;
      const prefs={en,mode,unit,days,selected,openFilters};
      options.remember?.(prefs);
      const line=div(root,'ev-line'),top=div(line,'ev-group');
      const source=mode==='bank'?bankLabel(en):sourceLabel(kind,en);
      div(top,'ev-source'+(kind==='demo'?' ev-demo':''),source);
      div(top,'ev-date',dayLabel(data.today)+t('  上海','  Shanghai'));
      const actions=div(line,'ev-group');
      const change=(el,label,fn,cls='')=>btn(el,label,()=>{fn();paint()},cls);
      if(onSwitch)btn(actions,kind==='demo'?t('返回真实快照','Class snapshot'):t('体验模拟数据','Try simulated data'),()=>onSwitch(en));
      if(onRefresh)btn(actions,t('刷新班级数据','Refresh'),()=>onRefresh(prefs));
      change(actions,en?'中文':'English',()=>{en=!en});
      const tabs=div(root,'ev-tabs');
      const choices=[['week',t('第一周交卷','Week 1')],['gaps',t('记住后做错','Recall gaps')],['retry',t('同轮订正','Corrections')],['compare',t('自评与首答','Self-ratings')]];
      if(kind==='class'&&window.P3OpenView&&window.ClassCloud?.readOpenWork)
        choices.push(['open',t('开放题','Open responses')]);
      if(bank.length&&kind!=='demo')choices.push(['bank',t('题库覆盖','Question bank')]);
      for(const [target,name] of choices){
        const b=change(tabs,name,()=>{mode=target;page=0;selected=''});
        b.dataset.mode=target;b.setAttribute('aria-pressed',String(mode===target));
      }
      if(mode==='open'){
        const target=div(root,'ev-open-host');
        div(target,'ev-message',t('正在读取开放题记录…','Loading open responses…'));
        openRequest??=window.ClassCloud.readOpenWork();
        openRequest.then(records=>{
          if(!target.isConnected)return;
          target.replaceChildren();
          window.P3OpenView.render(target,records,openFilters,{en,t,draw,save});
        }).catch(()=>{
          openRequest=null;
          if(!target.isConnected)return;
          target.replaceChildren();
          div(target,'ev-message',t('开放题记录读取失败，未显示统计。','Could not load open responses. No totals are shown.'));
          btn(target,t('重试','Try again'),paint);
        });
        return;
      }
      if(mode!=='week'&&mode!=='bank'){
        const filters=div(root,'ev-line ev-filters'),left=div(filters,'ev-group');
        function select(title,entries,value,act){
          const input=put(left,'select');
          input.setAttribute('aria-label',title);
          for(const [key,label] of entries)put(input,'option','',label).value=key;
          input.value=value;
          input.onchange=()=>{act(input.value);page=0;selected='';paint()};
        }
        select(t('接收日期','Received on'),[[0,t('全部日期','All dates')],[7,t('近 7 天','Last 7 days')],[30,t('近 30 天','Last 30 days')]],days,v=>{days=Number(v)});
        select(t('考纲单元','Unit'),[['',t('全部单元','All units')],...[...new Set(Object.values(topics).map(t=>t[0]))].map(u=>[u,u])],unit,v=>{unit=v});
        div(filters,'ev-muted',t('已记录 '+s.shared+' / '+s.week[1].size+' 个 G12 账号 · '+c.help+' 次先看帮助',
          s.shared+' of '+s.week[1].size+' G12 accounts recorded · '+c.help+' help first'));
      }
      const canvas=put(root,'canvas','ev-chart');
      const eligible=visibleRows(s,mode);
      draw(canvas,s,{kind,en,mode,page,bank});
      canvas.setAttribute('role','img');
      canvas.setAttribute('aria-label',source+' · '+(mode==='bank'?
        t(sum(bank,'cards')+' 张概念卡，'+sum(bank,'checks')+' 道自动核对题，'+sum(bank,'open')+' 道开放题',
          sum(bank,'cards')+' cards, '+sum(bank,'checks')+' auto-checked problems, '+sum(bank,'open')+' open tasks'):mode==='week'?
        s.week.map((g,i)=>'G'+(11+i)+' '+g.submitted+'/'+g.size+t(' 已交卷',' submitted')).join(' · '):
        t('自评记住后首答 '+c.known+' 次，错 '+c.wrong+' 次，自行改对 '+c.fixed+' 次。',
          c.wrong+' misses out of '+c.known+' after Got it, '+c.fixed+' corrected.')));
      const tools=div(root,'ev-line ev-tools');
      const nav=div(tools,'ev-group');
      if((mode==='gaps'||mode==='retry')&&eligible.length>6){
        change(nav,'←',()=>{page--}).disabled=page===0;
        div(nav,'ev-date',(page+1)+' / '+Math.ceil(eligible.length/6));
        change(nav,'→',()=>{page++}).disabled=page+1>=Math.ceil(eligible.length/6);
      }else div(nav,'ev-muted',t('汇报图 · 16∶9 · 2400 × 1350','Report image · 16:9 · 2400 × 1350'));
      const downloads=div(tools,'ev-group');
      const file='9618-'+(mode==='bank'?'design':kind)+'-'+fileDay(s.today)+'-'+(en?'EN':'ZH')+'-'+mode+
        (mode==='week'||mode==='bank'?'':'-'+(unit||'all')+'-'+(days||'all'))+'-'+(page+1);
      btn(downloads,t('导出汇报图 PNG','Download PNG'),()=>canvas.toBlob(blob=>{
        if(blob&&root.isConnected)save(blob,file+'.png');
      },'image/png'),'ev-primary');
      if(mode==='bank'){
        div(root,'ev-call',t('本页展示整套题库。28 道自动核对题支持配对统计。学生在同一轮先评价相关概念卡，再首次核对对应题目，系统会自动记录结果。','The full bank has 28 auto-checked problems. First checks after linked card ratings in the same round are recorded automatically.'));
        return;
      }
      if(mode!=='week'&&s.list.length)btn(downloads,t('导出汇总 CSV','Export CSV'),()=>{
        save(new Blob([csv(s,en,source)],{type:'text/csv;charset=utf-8'}),file.replace(/-\d+$/,'')+'.csv');
      });
      if(mode==='week'){
        const grid=div(root,'ev-summary');
        for(const [i,g] of s.week.entries()){
          const block=div(grid,'ev-grade');
          put(block,'strong','','G'+(11+i)+'   ·   '+g.submitted+' / '+g.size+t(' 已交',' submitted'));
          div(block,'ev-muted',kind==='snapshot'?t('后续登录 '+g.later+' 个，云端草稿 '+g.drafts+' 份。',
            g.later+' later sign-ins by distinct accounts, '+g.drafts+' cloud drafts.'):
            t('尚未交卷 '+(g.size-g.submitted)+' 个账号。',(g.size-g.submitted)+' accounts without a submission.'));
        }
        if(kind==='snapshot')div(root,'ev-call',t('这份快照记录了正式站的登录和交卷情况。正式站尚未启用配对练习，不能用旧记录推算“记住后做错”。可切换到模拟数据试用分析。','This snapshot records sign-ins and submissions. Paired checks were not live yet. Try simulated data to explore the analysis.'));
        return;
      }
      if(s.list.length){
        put(root,'h3','ev-title',t('按题查看与课堂复测建议','Task details and suggested checks'));
        div(root,'ev-muted',t('选择一行查看复测方法。分母只含自评“记住”且未先看帮助的首答。','Select a row for a teaching suggestion. The denominator includes unaided checks after Got it only.'));
        const box=div(root,'ev-scroll'),table=put(box,'table');
        const row=put(put(table,'thead'),'tr');
        for(const v of [t('单元与应用题','Unit and task'),t('自评记住','Got it'),t('首答错','Missed'),t('其中改对','Corrected'),t('先看帮助','Help first')])put(row,'th','',v).scope='col';
        const body=put(table,'tbody');
        const note=div(root,'ev-call');note.setAttribute('aria-live','polite');
        const buttons=[];
        function show(r){
          prefs.selected=selected=r.task;
          buttons.forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.task===selected)));
          note.replaceChildren();
          put(note,'strong','',topic(r,en)+'   ·   '+(r.known<5?t('样本不足 5 次，仅作课堂观察','Fewer than 5 checks. Use as a prompt only.'):
            t('自评记住后首答错误率 '+pct(r.wrong,r.known),pct(r.wrong,r.known)+' missed after Got it')));
          div(note,'',topics[r.task][en?4:3]);
          div(note,'ev-muted',t('另有 '+r.again+' 次至少一张选了“再练”，其中 '+(r.again-r.againWrong)+' 次首答正确。',
            'At least one Again rating on '+r.again+' checks. '+(r.again-r.againWrong)+' were correct first try.'));
        }
        for(const r of s.list){
          const tr=put(body,'tr');
          const cell=put(tr,'th');cell.scope='row';
          const b=btn(cell,topics[r.task][0]+'   '+topic(r,en),()=>show(r),'ev-topic');
          buttons.push(b);b.dataset.task=r.task;
          for(const n of [r.known,r.wrong,r.fixed,r.help])put(tr,'td','',n);
        }
        show(s.list.find(x=>x.task===selected)||s.list[0]);
      }
      const detail=put(root,'details','ev-method');
      put(detail,'summary','',t('如何解读这些数？','How to read these counts'));
      for(const line of [
        t('只比较同一轮先评价相关短卡、再首次核对应用题的记录。一道题有多张相关卡时，全部选 Got it 才归为“记住”。',
          'Only linked cards rated before a new problem in the same round count. All linked cards shown must be rated Got it for that group.'),
        t('一人一题一次。重做不增加首答次数。同一轮中首答错后、查看解法前改对才计作订正。学生可能看过系统的纠错提示。未观察到订正不代表学生仍然不会。',
          'One observation per account and task. A correction requires a successful retry before the solution in that round. Students may have received error feedback. Later learning may be unobserved.'),
        t('先看帮助、开放题和单独练习不进入首答比较。新版自动同步配对结果，保留以前已收到的记录。旧练习不补录。日期按上海时间的接收日计算。',
          'Help-first, open and practice-only tasks are excluded from comparisons. New pairs sync automatically. Earlier reports remain. Past practice is never imported. Dates use Shanghai receipt time.'),
        t('同一学生可以参与多题。不同题目难度不同，数据用于安排复测，不能用来给个人打分或判断是否使用了 AI。',
          'Participants may contribute several tasks. Difficulty varies. Use this to plan another check, not for grading or inferring AI use.')
      ])put(detail,'p','',line);
    }
    paint();return root;
  }
  let dispose;
  function stop(){dispose?.();dispose=null}
  function start(){
    stop();
    const host=document.getElementById('p3-insights');
    if(!host)return;
    const panel=div(host,'ev-panel'),cloud=window.ClassCloud;
    let active=true,loading=false,preferences={};
    const live=()=>active&&panel.isConnected&&window.ClassCloud===cloud;
    async function read(prefs=preferences){
      if(!live()||loading)return;
      loading=true;panel.replaceChildren();
      const msg=div(panel,'ev-message','Loading class totals…');
      msg.setAttribute('role','status');
      try{
        const data=await cloud.readP3Insights();
        if(!live())return;
        panel.replaceChildren();
        render(panel,data,{...prefs,onRefresh:read,remember:p=>{preferences=p}});
      }catch{
        if(!live())return;
        panel.replaceChildren();
        div(panel,'ev-message','Could not load the class report. No totals are shown.');
        btn(panel,'Try again',()=>read(prefs));
      }finally{loading=false}
    }
    host.ontoggle=()=>{if(host.open)read()};
    dispose=()=>{active=false;host.ontoggle=null;host.open=false;panel.remove()};
    if(location.hash==='#p3-insights'){host.open=true;host.scrollIntoView({block:'start'})}
    if(host.open)read();
  }
  return {start,stop,render};
})();
