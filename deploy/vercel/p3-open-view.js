'use strict';

// No prompt or model answer is bundled with these reporting labels.
window.P3OpenView=(()=>{
  const {tasks,wrote,viewed}=window.P3Open;
  const {put,div,btn}=window.P3Practice;
  const labels={
    'd13-25_1':['13.1','记录类型定义','Record definition'],
    'd13-28_1':['13.1','集合运算','Set operations'],
    'd13-34_1':['13.1','Pet 构造方法','Pet constructor'],
    'd13-35_1':['13.1','取值方法','Getter'],
    'd13-37_1':['13.1','对象之间的关系','Object relationships'],
    'd13-76_1':['13.2','随机文件读取','Reading a random file'],
    'd13-77_1':['13.2','随机文件写入','Writing a random file'],
    'd14-06_1':['14.1','网络切换','Changing networks'],
    'd14-53_1':['14.2','共享连接','Sharing a connection'],
    'd15-06_1':['15.1','加载、相加与存储','Load, add, store'],
    'd15-34_1':['15.1','图像并行处理','Parallel image processing'],
    'd15-41_1':['15.1','宿主式虚拟机','Hosted virtual machine'],
    'd15-80_1':['15.2','布尔代数证明','Boolean proof'],
    'd16-04_1':['16.1','保存文档','Saving a document'],
    'd16-13_1':['16.1','进程抢占','Pre-emption'],
    'd16-26_1':['16.1','定时器中断','Timer interrupt'],
    'd16-45_1':['16.2','选择翻译程序','Choosing a translator'],
    'd16-57_1':['16.2','赋值语句的移动','Moving an assignment'],
    'd16-63_1':['16.2','BNF 推导','BNF derivation'],
    'd17-04_1':['17.1','银行消息保密','Bank message confidentiality'],
    'd17-08_1':['17.1','共享密钥','A shared key'],
    'd17-16_1':['17.1','公开通知','A public announcement'],
    'd17-21_1':['17.1','指令签名','Signing an instruction'],
    'd17-25_1':['17.1','验证签名','Verifying a signature'],
    'd17-29_1':['17.1','申请证书','Applying for a certificate'],
    'd17-35_1':['17.1','检查证书','Certificate checks'],
    'd17-40_1':['17.1','安全结账','Secure checkout']
  };
  const phases=['wrote','wroteFirst','viewedFirst','viewed','open'];
  const names=t=>[t('写过，未看','Wrote only'),t('先写后看','Wrote first'),t('先看后写','Viewed first'),
    t('只看答案','Answer only'),t('仅打开','Opened only')];
  const name=(key,en)=>labels[key][0]+'  '+labels[key][en?2:1];
  function duration(seconds){
    if(seconds==null)return '—';
    return Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0');
  }
  function median(xs){
    if(!xs.length)return null;
    xs.sort((a,b)=>a-b);
    return Math.round((xs[Math.floor((xs.length-1)/2)]+xs[Math.floor(xs.length/2)])/2);
  }
  function totals(rows){
    const written=rows.filter(r=>wrote(r.phase));
    return {opened:rows.length,written:written.length,viewed:rows.filter(r=>viewed(r.phase)).length,
      counts:phases.map(phase=>rows.filter(r=>r.phase===phase).length),
      time:median(written.map(r=>r.seconds)),before:median(written.map(r=>r.before)),
      learners:new Set(written.map(r=>r.code)).size};
  }
  function summary(data,days=0,filter=''){
    const start=days?data.today-days+1:0;
    const picked=tasks.filter(k=>!filter||k===filter);
    const pairs=new Map(),seen=new Set();
    // Reopening a problem adds time but cannot turn an earlier reveal
    // into an independent attempt. Receipt order breaks cross-tab ties.
    for(const r of [...data.rows].sort((a,b)=>a.created-b.created)){
      if(r.day<start||r.day>data.today||!picked.includes(r.task))continue;
      const key=r.code+'/'+r.task,visit=key+'/'+r.visit;
      if(seen.has(visit))continue;
      seen.add(visit);
      const x=pairs.get(key)||{task:r.task,code:r.code,seconds:0,before:0,phase:'open',visits:0};
      x.visits++;x.seconds+=r.seconds;
      if(!viewed(x.phase))x.before+=r.before;
      if(x.phase==='open')x.phase=r.phase;
      else if(x.phase==='wrote'&&viewed(r.phase))x.phase='wroteFirst';
      else if(x.phase==='viewed'&&wrote(r.phase))x.phase='viewedFirst';
      pairs.set(key,x);
    }
    const all=[...pairs.values()];
    return {today:data.today,start,unit:filter?labels[filter][0]:'',filter,picked,pairs,size:data.codes.length,
      ...totals(all),byTask:picked.map(task=>({task,...totals(all.filter(x=>x.task===task))}))};
  }
  function csv(s,en){
    const head=en?['From (Shanghai)','Through','Task','Opened','Wrote','Viewed answer','Wrote only','Wrote first','Viewed first','Answer only','Opened only','Median active seconds (writers)','Median seconds before first reveal or exit (writers)']:
      ['起始日期（上海）','截至日期','题目','打开人数','有输入人数','展开答案人数','写过未看','先写后看','先看后写','只看答案','仅打开','有输入者活跃秒数中位数','有输入者首次展开前或离开前秒数中位数'];
    const day=window.P3Insights.dayLabel;
    const rows=s.byTask.map(r=>[s.start?day(s.start):en?'All':'全部',day(s.today),name(r.task,en),
      r.opened,r.written,r.viewed,...r.counts,r.time??'',r.before??'']);
    return '\ufeff'+[head,...rows].map(row=>row.map(v=>'"'+String(v).replaceAll('"','""')+'"').join(',')).join('\r\n');
  }
  function chart(s,{en,t,rect,text,title,sub,note}){
    const palette=['#087863','#4168a0','#b86a18','#ad4634','#667988'];
    title(s.filter?name(s.filter,en):t('开放题练习时，学生什么时候看参考答案？','When do students open the model answer?'));
    sub(t(s.size+' 个学生账号中有 '+s.learners+' 个输入过答案。每人每题只计一次，重复打开会累加用时。',
      s.learners+' of '+s.size+' students entered a response. Each problem counts once per student across repeat visits.'));
    const metrics=[[s.opened,t('打开题目','Opened')],[s.written,t('有输入','Wrote')],[s.viewed,t('展开答案','Viewed answer')],
      [duration(s.time),t('有输入者活跃时长中位数','Median active time (writers)')]];
    metrics.forEach(([v,label],i)=>{
      const x=52+i*275;
      rect(x,212,267,112,'#f1f6f8',9);
      text(label,x+16,240,17,'#50687a',600,'left',235);
      text(String(v),x+16,287,35,'#102d43',750);
    });
    text(t('输入和展开答案的先后顺序 · 每人每题只归入一类','Order of writing and viewing · one group per student per problem'),52,370,20,'#102d43',650);
    rect(52,403,1096,36,'#ebf0f3');
    let x=52;
    names(t).forEach((label,i)=>{
      const n=s.counts[i],w=s.opened?1096*n/s.opened:0;
      if(w)rect(x,403,w,36,palette[i]);
      x+=w;
      const col=52+i*219;
      rect(col,471,12,12,palette[i],3);
      text(label,col+21,477,18,'#374f60',550,'left',190);
      text(String(n),col+21,521,26,'#102d43',700);
    });
    note(t('活跃时长按分∶秒显示。切走窗口或连续 60 秒无操作后暂停计时。输入和展开答案均不代表答对。',
      'Active time (min:sec) pauses off screen or after 60 seconds idle. Writing or viewing does not establish correctness.'));
  }
  function render(host,data,prefs,{en,t,draw,save}){
    const {dayLabel}=window.P3Insights;
    const area=div(host,'ev-open');
    if(!data.codes.includes(prefs.code))prefs.code='';
    function paint(){
      area.replaceChildren();
      const s=summary(data,prefs.days,prefs.task);
      const filters=div(area,'ev-line ev-filters'),group=div(filters,'ev-group');
      function select(el,label,options,field,act){
        const control=put(el,'select');
        control.setAttribute('aria-label',label);
        for(const [value,name] of options)put(control,'option','',name).value=value;
        control.value=prefs[field];
        control.onchange=()=>{prefs[field]=field==='days'?Number(control.value):control.value;act()};
      }
      select(group,t('接收日期','Received on'),[[0,t('全部日期','All dates')],[7,t('近 7 天','Last 7 days')],[30,t('近 30 天','Last 30 days')]],'days',paint);
      select(group,t('开放题题目','Open problem'),[['',t('全部 27 道开放题','All 27 open problems')],...tasks.map(k=>[k,name(k,en)])],'task',paint);
      div(filters,'ev-muted',t('有输入 '+s.learners+' / '+s.size+' 个 G12 账号','Writers · '+s.learners+' / '+s.size+' G12 accounts'));
      const canvas=put(area,'canvas','ev-chart');
      draw(canvas,s,{en,kind:'class',mode:'open'});
      canvas.setAttribute('role','img');
      canvas.setAttribute('aria-label',t('打开 '+s.opened+' 题次，有输入 '+s.written+' 题次，展开答案 '+s.viewed+' 题次。活跃时长中位数 '+duration(s.time),
        s.opened+' opened, '+s.written+' with input, '+s.viewed+' viewed an answer. Median active time '+duration(s.time)));
      const tools=div(area,'ev-line ev-tools');
      div(tools,'ev-muted',t('只导出班级汇总，图片和 CSV 均不含账号。','Class totals only. No account codes in exports.'));
      const downloads=div(tools,'ev-group');
      const file='9618-open-'+dayLabel(s.today)+'-'+(prefs.task||'all')+'-'+(prefs.days||'all')+'-'+(en?'EN':'ZH');
      btn(downloads,t('导出汇报图 PNG','Download PNG'),()=>canvas.toBlob(b=>{
        if(b&&area.isConnected)save(b,file+'.png');
      },'image/png'),'ev-primary');
      btn(downloads,t('导出汇总 CSV','Export CSV'),()=>save(new Blob([csv(s,en)],{type:'text/csv;charset=utf-8'}),file+'.csv'));
      if(!s.opened)div(area,'ev-call',t('当前筛选下还没有收到记录。旧练习不补录。','No activity received in this selection. Earlier work is not imported.'));
      put(area,'h3','ev-title',t('按题查看','By problem'));
      function table(el,headers,rows){
        const box=div(el,'ev-scroll'),grid=put(box,'table');
        const tr=put(put(grid,'thead'),'tr');
        headers.forEach(label=>put(tr,'th','',label).scope='col');
        const body=put(grid,'tbody');
        for(const [label,...values] of rows){
          const row=put(body,'tr');
          put(row,'th','',label).scope='row';
          for(const v of values)put(row,'td','',v);
        }
      }
      table(area,[t('题目','Problem'),t('打开人数','Opened'),t('有输入','Wrote'),t('展开答案','Viewed'),t('先看后写','Viewed first'),
        t('只看答案','Answer only'),t('活跃中位数','Median active'),t('看前中位数','Median before')],
        s.byTask.map(r=>[name(r.task,en),r.opened,r.written,r.viewed,r.counts[2],r.counts[3],duration(r.time),duration(r.before)]));
      const head=div(area,'ev-line ev-filters');
      put(head,'h3','ev-title',t('学生明细 · 仅教师可见','Student details · Teachers only'));
      const detail=div(area,'ev-open-detail');
      function show(){
        detail.replaceChildren();
        const codes=prefs.code?[prefs.code]:data.codes;
        const tasks=prefs.task?[prefs.task]:s.picked;
        if(!prefs.task&&!prefs.code){
          table(detail,[t('学生账号','Account'),t('打开题数','Opened'),t('有输入题数','Wrote'),t('看答案题数','Viewed'),
            t('有输入题总时长','Total active (written)'),t('查看前总时长','Total before (written)')],
            codes.map(code=>{
              const pairs=tasks.map(k=>s.pairs.get(code+'/'+k)).filter(Boolean);
              const written=pairs.filter(r=>wrote(r.phase)),x=totals(pairs);
              const sum=field=>written.length?duration(written.reduce((n,r)=>n+r[field],0)):'—';
              return [code,x.opened,x.written,x.viewed,sum('seconds'),sum('before')];
            }));
          return;
        }
        const rows=[];
        for(const code of codes)for(const task of tasks){
          const x=s.pairs.get(code+'/'+task);
          rows.push([prefs.code?name(task,en):code,x?names(t)[phases.indexOf(x.phase)]:t('暂无记录','No record'),
            x?.visits??'—',duration(x?.seconds),duration(x?.before)]);
        }
        table(detail,[prefs.code?t('题目','Problem'):t('学生账号','Account'),t('输入与答案','Activity'),t('打开次数','Visits'),
          t('活跃时长','Active'),t('查看前用时','Before reveal')],rows);
      }
      select(head,t('学生账号','Student account'),[['',t('全部学生','All students')],...data.codes.map(c=>[c,c])],'code',show);
      show();
      div(area,'ev-call',t('时长为分∶秒。重复打开累加活跃时间，每位学生每题只计一次。查看前用时截至首次展开答案，没展开时取全部活跃时间。计算中位数时只计有输入的记录。',
        'Times are min:sec. Repeat visits add time to the same pair. Before reveal ends at the first model answer or includes all active time if never opened. Medians use pairs with input.'));
      div(area,'ev-muted',t('输入指写过非空内容，包括粘贴和后来删去的内容。看过指展开过参考答案。系统按上海接收日期筛选，按首次收到各轮的顺序合并。暂无记录也可能是未同步或题目未发布。请勿据此判分或推断是否使用 AI。',
        'Input includes pasted or later deleted nonblank text. Viewed means the answer was opened. Dates use Shanghai receipt time. Visits merge in order of first receipt. Missing records can reflect unsynced or unpublished tasks. This does not establish grades or AI use.'));
    }
    paint();
  }
  return {labels,summary,csv,render,chart};
})();
