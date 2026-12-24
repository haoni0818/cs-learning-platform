'use strict';
// Local preview only. No passwords, fetch requests or class credentials.
(()=>{
  const params=new URLSearchParams(location.search);
  const view=params.get('view');
  const ids=['9618_s26_11_q1','9618_s26_11_q2','9618_s26_11_q3'];
  const learner=sessionStorage.getItem('preview-student')==='B'?'B':'A';
  const profile=()=>'CS-0000000'+learner;
  const day=offset=>new Date(Date.now()+28800000+offset*86400000).toISOString().slice(0,10);
  const stamp=()=>new Date().toISOString();
  const get=(k,fallback=null)=>JSON.parse(localStorage.getItem(k)||'null')??fallback;
  const put=(k,v)=>localStorage.setItem(k,JSON.stringify(v));
  const need=ok=>{if(!ok)throw Object.assign(Error('Refresh to compare'),{code:'conflict'});};
  const dataKey=(type,code=profile())=>'desk-demo-v1:'+type+':'+code;
  const getWork=(type,code)=>get(dataKey(type,code),{versions:[],draft:null});
  const timerKey=type=>'desk-clock:'+learner+':'+type;
  const deadline=type=>Number(localStorage.getItem(timerKey(type))||0);
  const past=type=>deadline(type)>0&&Date.now()>=deadline(type);
  const kind=s=>s.course==='g11'&&s.year===2026&&s.week===2?'weekly':s.course+':'+s.year+'-w'+s.week;
  const stock={year:2026,week:2,course:'g11',open:true,due:day(5),policy:'disclose',
    title:'Algorithms',maxima:[3,4],questions:['Match each term to a description.\nSequence | Repeating steps\nSelection | Steps in order\nIteration | Choosing a path',
    'Write pseudocode to input five numbers and output their sum.']};
  const shelf=course=>'local-sheets-v2:'+course;
  const all=course=>get(shelf(course),course==='g11'?[stock]:[]);
  function weekly(course){
    function update(s,code,n,fn){
      const t=kind(s),d=getWork(t,code),v=d.versions[n-1];need(v);
      const result=fn(v);put(dataKey(t,code),d);return result;
    }
    const roster=s=>({cards:get('preview-prompts:'+kind(s),s.questions.map(()=>'')),
      students:['CS-0000000A','CS-0000000B'].map(code=>({code,versions:getWork(kind(s),code).versions.map(v=>({tasks:{},checks:{},...v}))}))});
    return {
      async sheets(){return all(course).map(s=>kind(s)==='weekly'&&past('weekly')?{...s,due:day(-1)}:s);},async inbox(){return [];},
      async publish(s,cards){
        const list=all(course);need(!list.some(o=>kind(o)===kind(s)));
        put(shelf(course),[s,...list]);put('preview-prompts:'+kind(s),cards);
      },
      async collect(s,open){put(shelf(course),all(course).map(o=>kind(o)===kind(s)?{...o,open}:o));},
      async roster(s){return roster(s);},async report(s){return window.WeeklyReport.summarise(s,roster(s).students);},
      async returnWork(s,code,n,row){return update(s,code,n,v=>v.feedback={...row,stamp:stamp(),received:stamp()});},
      async assess(s,code,n,row){return update(s,code,n,v=>{
        v.checks??={};return v.checks[row.stage]={...row,stamp:stamp(),received:stamp(),first:stamp()};
      });},
      async work(s){activeType=kind(s);return getWork(kind(s));},
      async save(s,n,answers,t,declarations){
        const type=kind(s),d=getWork(type);
        need(!past(type)&&n===d.versions.length+1&&(d.draft?.stamp??null)===t);
        d.draft={answers,version:n,stamp:stamp(),declarations};put(dataKey(type),d);return d.draft;
      },
      async submit(s,n,answers,t,help,process){
        const type=kind(s),d=getWork(type);need(!past(type)&&n===d.versions.length+1&&d.draft?.stamp===t);
        const v={answers,help,process,version:n,received:stamp()};d.versions.push(v);d.draft=null;put(dataKey(type),d);return v;
      }
    };
  }
  if(view==='teacher'){
    window.ClassCloud={demo:true,weekly};return;
  }
  function scan(i){
    const c=document.createElement('canvas');c.width=2000;c.height=[848,918,388][i];
    const g=c.getContext('2d');g.scale(2,2);g.fillStyle='#fff';g.fillRect(0,0,1000,c.height/2);
    function write(x,y,text,size=24,bold=false){
      g.fillStyle='#192a2a';g.font=(bold?'600 ':'')+size+'px Arial';g.fillText(text,x,y);
    }
    function line(x,y,end){
      g.lineWidth=2;g.strokeStyle='#445151';g.beginPath();g.moveTo(x,y);g.lineTo(end,y);g.stroke();
    }
    if(i===0){
      write(43,60,'1',27,true);write(96,60,'A computer stores a bitmap image.',27,true);
      write(96,110,'The image is 320 pixels wide and 200 pixels high. Its colour depth is 8 bits.');
      write(96,155,'Complete the statements. Ignore any file headers.');
      write(96,233,'(a)',24,true);write(155,233,'The image contains');line(392,237,650);write(667,233,'pixels.');write(908,233,'[1]');
      write(96,303,'(b)',24,true);write(155,303,'Each pixel can represent');line(444,307,650);write(667,303,'colours.');write(908,303,'[1]');
      write(96,373,'(c)',24,true);write(155,373,'The file size is');line(342,377,650);write(667,373,'KiB.');write(908,373,'[1]');
    }else if(i===1){
      write(43,58,'2',27,true);write(96,58,'Match each data structure to its description.',27,true);
      write(96,102,'Draw one line from each box on the left to the correct box on the right.');write(908,102,'[3]');
      for(let j=0;j<3;j++){
        const y=148+j*99;
        for(const [x,w] of [[92,245],[572,340]]){
          g.strokeStyle='#52615e';g.lineWidth=2;g.strokeRect(x,y,w,68);
        }
        write(115,y+43,['A    Stack','B    Queue','C    Array'][j],24);
        write(596,y+43,['1    Indexed elements','2    Last in, first out','3    First in, first out'][j],24);
      }
    }else{
      write(43,51,'3',27,true);write(96,51,'Write pseudocode to process ten integers.',27,true);
      write(96,97,'Input ten integers, one at a time. Count how many are greater than zero.');
      write(96,141,'Output the final count. Use a loop and meaningful variable names.');write(908,141,'[4]');
    }
    // Keep only the same basic PNG chunks accepted by the class parser.
    const raw=atob(c.toDataURL().split(',')[1]);let png=raw.slice(0,8);
    for(let p=8;p<raw.length;){
      let n=0;for(let k=0;k<4;k++)n=n*256+raw.charCodeAt(p+k);
      if(['IHDR','IDAT','IEND'].includes(raw.slice(p+4,p+8)))png+=raw.slice(p,p+12+n);
      p+=12+n;
    }
    return 'data:image/png;base64,'+btoa(png);
  }
  const pack={format:'cs-paper-pack-v1',title:'Week 1',items:ids.map((id,i)=>({id,marks:[3,3,4][i],images:[scan(i)]}))};
  let activeType='weekly';
  const page=()=>location.hash==='#weekly'?activeType:location.hash==='#homework'?'paper':null;
  const localKey=()=> 'desk-demo:paper-v1:'+JSON.stringify([profile(),true,pack.title,ids]);
  function collectLocal(type){
    if(!past(type))return;
    const d=getWork(type),n=d.versions.length+1,weekly=type==='weekly';
    const cache=weekly?'cs-resume:'+profile()+':g11:2026-w2:'+n:localKey();
    const local=get(cache);
    const draft=weekly?local||d.draft:local?.draft||d.draft;
    if(!draft||!weekly&&draft.base!==n-1)return;
    const answers=draft.answers;
    if(!Object.values(answers).some(x=>x.trim())||JSON.stringify(answers)===JSON.stringify(d.versions.at(-1)?.answers))return;
    const moment=new Date(deadline(type)).toISOString();
    const row=weekly?{version:n,answers,automatic:true,received:moment,help:answers.map((_,i)=>draft.declarations?.[i]||'unreported')}:
      {version:n,answers,submitted:moment};
    d.versions.push(row);d.automatic=[...(d.automatic||[]),n];d.draft=null;
    put(dataKey(type),d);localStorage.removeItem(cache);
  }
  function paperWork(){
    const key=dataKey('paper');
    return {
      async load(){const d=getWork('paper');return {pack,automatic:d.automatic,accountDraft:d.draft,versions:d.versions,
        feedback:[],received:Object.fromEntries(d.versions.map(v=>[v.version,v.submitted]))};},
      async saveDraft(row,t){
        const d=getWork('paper');need(!past('paper')&&row.base===d.versions.length&&(d.draft?.stamp??null)===t);
        d.draft={...row,stamp:stamp()};put(key,d);return d.draft;
      },
      async removeDraft(t){const d=getWork('paper');need(!past('paper')&&d.draft?.stamp===t);d.draft=null;put(key,d);},
      async submit(row,t){
        const d=getWork('paper');need(!past('paper')&&row.version===d.versions.length+1&&(d.draft?.stamp??null)===t);
        d.versions.push(row);d.draft=null;put(key,d);return {received:row.submitted};
      }
    };
  }
  const account='preview-state-v2:'+profile();
  window.ClassCloud={code:profile(),g12:false,resume:profile,weekly,paperWork,previewDeadlines:true,
    get previewDue(){return past('paper')?day(-1):day(4);},
    paperMaxima:Object.fromEntries(pack.items.map(q=>[q.id,q.marks])),
    async paperStatus(){const d=getWork('paper');return {version:d.versions.length,draftVersion:d.draft?d.versions.length+1:0,received:d.versions.at(-1)?.submitted};},
    async snapshot(){return get(account);},
    async commit(prior,payload){const row={payload,revision:(prior?.revision||0)+1,version:JSON.parse(payload).homework?.versions?.length||0,stamp:stamp()};put(account,row);return row;},
    async writeGoals(row){put(account+':goals',row);},
    async rate(id,activity,stars,comment){put(account+':rating:'+id,{activity,stars,comment});},
    async classQuestions(){return [];},async myProposals(){return [];},
    logout(){sessionStorage.setItem('preview-student',learner==='A'?'B':'A');}
  };
  if(!location.hash)history.replaceState(null,'',view==='home'?'#today':view==='weekly'?'#weekly':'#homework');
  for(const type of ['weekly','paper'])collectLocal(type);
  const $=id=>document.getElementById(id);
  const accountSelect=$('demo-student');
  accountSelect.value=learner;
  accountSelect.onchange=()=>{
    if(!window.PaperPack.prepareLeave()||window.WeeklyStudent?.prepareLeave()===false){accountSelect.value=learner;return;}
    sessionStorage.setItem('preview-student',accountSelect.value);location.reload();
  };
  const timer=$('demo-timer');
  let live={weekly:!past('weekly'),paper:!past('paper')};
  function tick(){
    for(const type of ['weekly','paper']){
      if(live[type]&&past(type)){
        live[type]=false;
        collectLocal(type);
        if(page()===type)location.reload();
      }
    }
    const type=page();
    timer.hidden=type!=='paper'&&!(type==='weekly'&&document.querySelector('.wk-student .wk-field,.wk-student .wk-notice'));
    if(timer.hidden)return;
    const left=Math.ceil((deadline(type)-Date.now())/1000);
    const text=past(type)?'Reopen demo':left>0?'Cancel deadline ('+left+'s)':'Test deadline (10s)';
    if(timer.textContent!==text)timer.textContent=text;
  }
  timer.onclick=()=>{
    const type=page(),done=past(type);
    if(deadline(type))localStorage.removeItem(timerKey(type));
    else localStorage.setItem(timerKey(type),String(Date.now()+10000));
    if(done)location.reload();else tick();
  };
  tick();setInterval(tick,250);
})();
