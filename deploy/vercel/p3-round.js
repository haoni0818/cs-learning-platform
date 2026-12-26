'use strict';

// The original PR deck and these derived questions have independent schedules.
window.P3Round = (() => {
  const {put,div,btn,flashArt,exercise}=window.P3Practice;
  const intervals=[1,1,3,7,14];
  const labels={known:'Recalled · self-rated',again:'Review again',first:'Correct first try',
    corrected:'Correct after help or retry',shown:'Solution viewed',self:'Self-checked',miss:'Needs another try'};
  const flash=c=>c.key.startsWith('f');
  const category={13:'Data representation',14:'Communication',15:'Hardware & logic',16:'System software',17:'Security'};
  const sets=[
    ['K-map','d15-78_1',['15-79','15-68','15-65','15-66']],
    ['RPN','d16-76_1',['16-73','16-74','16-75','16-69']],
    ['Scheduling','d16-17_1',['16-14','16-15','16-16','16-10']],
    ['Pseudocode','d13-34_1',['13-34','13-33','13-32','13-31']]
  ];
  function clean(raw) {
    const rows={};
    if(!raw||typeof raw!=='object'||Array.isArray(raw))return rows;
    for(const key of window.P3Pack.ids){
      if(!Object.hasOwn(raw,key))continue;
      const r=raw[key],valid=key[0]==='f'?['known','again']:['miss','first','shown','corrected','self','again'];
      if(!r||!Number.isInteger(r.day)||r.day<0||r.day>=2999986||
        !Number.isInteger(r.stage)||r.stage<0||r.stage>=intervals.length||
        !valid.includes(r.initial)||!valid.includes(r.last)||
        r.due!==r.day+intervals[r.stage]||
        (r.stage===0)!==['again','miss','shown'].includes(r.last))continue;
      rows[key]={day:r.day,due:r.due,stage:r.stage,initial:r.initial,last:r.last};
      if(key[0]==='d'&&r.assisted===true)rows[key].assisted=true;
    }
    return rows;
  }
  function record(state,save,key,day,last){
    const before=state.paperRound,rows=clean(before),prev=rows[key];
    if(prev&&day<prev.day)return false;
    if(last==='first'&&prev&&prev.initial!=='first')last='corrected';
    const failed=['again','miss','shown'].includes(last);
    const stage=failed?0:Math.min(4,Math.max(1,(prev?.stage||0)+(prev?.due<=day?1:0)));
    const early=!failed&&prev?.stage>0&&day<prev.due;
    const at=early?prev.day:day;
    rows[key]={day:at,due:at+intervals[stage],stage,initial:prev?.initial||last,last};
    if(prev?.assisted||last==='shown')rows[key].assisted=true;
    if(!Object.hasOwn(clean(rows),key))return false;
    state.paperRound=rows;
    try{
      // Refuse a new rating before it can block the existing profile queue.
      const copy=window.ClassCloud?.g12&&window.CleanProfile?.copy(state);
      if((!copy||new TextEncoder().encode(JSON.stringify(copy)).length<=300000)&&save())return true;
    }catch{}
    if(before===undefined)delete state.paperRound;
    else state.paperRound=before;
    return false;
  }

  function plan(items,rows,today,target='',chapter='',retry=false){
    const rank=c=>{
      const r=rows[c.key];
      return !r?1:r.due<=today?0:2;
    };
    const queue=items.filter(c=>(!chapter||c.src.startsWith(chapter))&&(!retry||rows[c.key]?.stage===0));
    const due=(a,b)=>rank(a)-rank(b)||(rows[a.key]?.due||0)-(rows[b.key]?.due||0);
    queue.sort(due);
    let cards=queue.filter(flash);
    const tasks=queue.filter(c=>!flash(c));
    const chosen=tasks.find(c=>c.key===target);
    if(target&&!chosen)return [];
    if(!chosen&&!retry){
      // Pick a unit from the next card, so units without an exercise still surface.
      const unit=cards[0]?.unit;
      const same=tasks.find(c=>c.unit===unit&&rank(c)<=1);
      const task=tasks.length&&rank(tasks[0])===0?tasks[0]:same||tasks.find(c=>rank(c)<=1);
      if(task&&(!unit||task.unit===unit||rank(task)<rank(cards[0]))){
        const pool=cards.filter(c=>c.unit===task.unit);
        const related=c=>window.P3Pairs?.matches(task.key,c.key);
        pool.sort((a,b)=>Number(!!related(b))-Number(!!related(a))||rank(a)-rank(b)||due(a,b));
        // Reserve a slot for new/due material even with four reviewed matches.
        const next=cards.find(c=>c.unit===task.unit);
        if(next&&pool.indexOf(next)>=4&&rank(next)<rank(pool[3]))pool.splice(3,0,next);
        return [...pool.slice(0,4),task];
      }
      if(unit){
        const review=tasks.find(c=>c.unit===unit);
        return [...cards.filter(c=>c.unit===unit).slice(0,4),...(review?[review]:[])];
      }
    }
    const task=chosen||tasks[0];
    if(chosen){
      const focus=sets.find(s=>s[1]===target)?.[2]||[];
      const priority=c=>{
        const n=focus.indexOf(c.src);
        return n>=0?n:window.P3Pairs?.matches(task.key,c.key)?4:
          c.link===task.src||c.src===task.src?5:c.unit===task.unit?6:7;
      };
      cards=cards.filter(c=>c.unit===task.unit).sort((a,b)=>priority(a)-priority(b)||due(a,b));
    }
    return [...cards.slice(0,4),...(task?[task]:[])];
  }
  let dispose;
  function stop(){dispose?.();dispose=null}
  function mount(host,{state,save,today,report,preview}){
    stop();
    const cloud=window.ClassCloud,owner=cloud?.code;
    if(!preview&&(!cloud?.g12||!owner||!cloud.paperRound||
       (report&&!Object.values(clean(state.paperRound)).some(r=>r.stage===0)))){
      report?.(false,0);return;
    }
    const tile=div(host,'p3-round p3-tile');
    tile.hidden=true;
    let active=true,dialog=null,items=[],loadId=0;
    const live=()=>active&&tile.isConnected&&(preview||
      (cloud===window.ClassCloud&&owner===cloud.code&&cloud.g12&&!tile.closest('[inert],#app[hidden]')));
    let settle=null;
    function leavePage(e){if(!e.persisted)settle?.()}
    function close(){
      settle?.();settle=null;
      dialog?.close();dialog?.remove();dialog=null;
    }
    dispose=()=>{
      close();active=false;tile.remove();
      window.removeEventListener('pagehide',leavePage);
      document.removeEventListener('visibilitychange',resume);
    };
    const rows=()=>clean(state.paperRound);
    const pending=()=>{
      const r=rows();
      return items.filter(c=>r[c.key]?.stage===0);
    };
    const caption=list=>{
      const count=list.filter(flash).length,n=list.length-count;
      return [count?count+' short card'+(count===1?'':'s'):'',n?n+' problem'+(n===1?'':'s'):''].filter(Boolean).join(' + ');
    };
    function render(){
      tile.replaceChildren();
      const retry=pending().length;
      tile.hidden=!items.length||!!(report&&!retry);
      report?.(!tile.hidden,retry);
      if(tile.hidden)return;
      const line=div(tile,'flex apart wrap');
      const left=div(line,'');
      div(left,'eyebrow',report?'PAPER 3  /  REVIEW':'PAPER 3  /  QUICK ROUND');
      const next=plan(items,rows(),today(),'', '',!!report);
      put(left,'h2','',report?retry+' to revisit':caption(next));
      div(left,'hint','Based on flashcards by Zhao Jiachen');
      btn(line,report?'Review now':'Choose round',()=>load(true),'primary');
      if(preview)dashboard(tile);
    }
    function sheet(){
      close();
      dialog=put(document.body,'dialog','p3-round p3-sheet');
      dialog.setAttribute('aria-label','Paper 3 quick round');
      dialog.oncancel=e=>{e.preventDefault();close();render()};
      dialog.showModal();
      return dialog;
    }
    function dashboard(parent){
      const pane=div(parent,'p3-menu');
      if(!preview){
        const hdr=div(pane,'flex apart');
        div(hdr,'eyebrow','PAPER 3  /  CHOOSE A ROUND');
        btn(hdr,'Close',()=>{close();render()},'link');
      }
      const stats=div(pane,'p3-stats'),r=rows();
      const tried=items.filter(c=>r[c.key]),ex=tried.filter(c=>!flash(c));
      const stat=(value,title)=>{const box=div(stats,'');put(box,'strong','',value);div(box,'hint',title)};
      stat(tried.filter(flash).length+' / '+items.filter(flash).length,'Cards rated');
      stat(ex.length+' / '+items.filter(c=>!flash(c)).length,'Problems tried');
      const marked=ex.filter(c=>c.inputs.length||['truth','rpn'].includes(c.visual));
      stat(marked.length?marked.filter(c=>r[c.key].initial==='first').length+' / '+marked.length:'—','First try correct');
      stat(pending().length,'To revisit');
      if(!preview)div(pane,'hint subhead','After linked cards, your first check goes to your teacher automatically. Your account, problem ID, card rating, result and time are recorded. Typed answers stay private. Grades are unaffected.');
      if(!preview)div(pane,'hint','For open responses, your teacher sees which problems you open, active time, whether you write and when you open the model answer. This includes Practice only.');
      const choices=div(pane,'flex wrap');
      const choose=(id='',chapter='',retry=false,onlyTask=false)=>{
        let list=plan(items,rows(),today(),id,chapter,retry);
        if(onlyTask)list=list.filter(c=>!flash(c));
        if(list.length)run(list);
      };
      btn(choices,'Next round  →',()=>choose(),'primary');
      if(pending().length)btn(choices,'Review mistakes',()=>choose('','',true));
      div(pane,'eyebrow subhead','FOCUSED ROUNDS');
      const tools=div(pane,'p3-focus');
      for(const [name,key] of sets){
        const pick=plan(items,r,today(),key);
        if(!pick.length)continue;
        const b=btn(tools,name,()=>choose(key));
        const icon=div(b,'p3-symbol');
        const type=items.find(c=>c.key===key).visual;
        icon.dataset.art=type;icon.setAttribute('aria-hidden','true');
        if(type==='writecode')icon.textContent='</>';
        else for(let i=0;i<(type==='kmap'?8:3);i++)put(icon,'i');
        put(b,'small','',caption(pick));
      }
      if(!tools.children.length)tools.previousElementSibling.remove();
      const picker=div(pane,'flex wrap selectrow');
      const select=put(picker,'select');
      select.setAttribute('aria-label','Chapter');
      for(const [num,name] of Object.entries(category)){
        if(items.some(c=>c.src.startsWith(num)))put(select,'option','',num+' · '+name).value=num;
      }
      btn(picker,'Study chapter',()=>choose('',select.value));
      const tasks=items.filter(c=>!flash(c));
      if(tasks.length){
        const row=div(pane,'flex wrap selectrow');
        const sel=put(row,'select');
        sel.setAttribute('aria-label','Practice problem');
        for(const c of tasks)put(sel,'option','',c.unit+' · '+c.title).value=c.key;
        btn(row,'With cards',()=>choose(sel.value));
        btn(row,'Practice only',()=>choose(sel.value,'',false,true));
      }
      div(pane,'hint subhead','First try includes auto-checked problems only. Cards and open responses use your own rating.');
    }
    function run(list){
      const page=sheet(),done=[];
      let tracker=null,reportRow=null,status=null,openWork=null;
      const messages={
        recorded:'Recorded in the class report.',
        existing:'Your original check is already in the class report.',
        pending:'Sync pending. This tab will retry automatically.',
        failed:'Class report unavailable. Your practice is still saved.'
      };
      function updateStatus(state){
        if(status)status.textContent=messages[state];
      }
      // A miss can still become a correction. Settle it on exit, when
      // the solution is shown, or as soon as the student gets it right.
      function recordCheck(){
        if(reportRow||!tracker||preview||!live()||page!==dialog)return;
        reportRow=tracker.result();
        if(!reportRow)return;
        status.textContent='Syncing class report…';
        if(!cloud.recordP3Check?.(reportRow,updateStatus))updateStatus('failed');
      }
      function finishWork(){
        openWork?.stop();openWork=null;
        recordCheck();
      }
      settle=finishWork;
      function showReport(body){
        if(!reportRow)return;
        const section=div(body,'p3-report');
        const rating=reportRow.rating==='known'?'Got it on all linked cards':'Again on at least one linked card';
        const result={first:'correct first try',miss:'missed first try',fixed:'missed, then corrected',help:'help before checking'}[reportRow.outcome];
        div(section,'eyebrow','CLASS REPORT');
        div(section,'',rating+' · '+result);
        section.append(status);
      }
      function paint(){
        if(!live()||dialog!==page)return;
        page.replaceChildren();
        const bar=div(page,'flex apart p3-top');
        const c=list[done.length];
        div(bar,'eyebrow',c?'PAPER 3   /   '+c.unit+'   ·   '+(done.length+1)+' OF '+list.length:'PAPER 3  /  RESULTS');
        btn(bar,'Close',()=>{close();render()},'link');
        const steps=div(page,'p3-steps');
        list.forEach((x,i)=>div(steps,i<done.length?'passed':i===done.length?'current':''));
        page.scrollTop=0;
        const body=div(page,'p3-body');
        body.tabIndex=-1;body.focus({preventScroll:true});
        if(!c){
          put(body,'h2','','Round complete');
          const misses=done.filter(x=>x.stage===0);
          for(const x of done){
            const row=div(body,'p3-result');
            div(row,'',x.item.title||x.item.q);
            div(row,(x.stage?'tea':'coral'),labels[x.last]);
          }
          const days=Math.min(...done.map(x=>x.due-today()));
          div(body,'hint subhead',misses.length?'Items marked for review are ready to practise again.':
            days===1?'Your next scheduled review is tomorrow.':'Your next scheduled review is in '+days+' days.');
          showReport(body);
          const controls=div(body,'flex wrap subhead');
          if(misses.length)btn(controls,'Retry '+misses.length,()=>load(true,'retry'),'primary');
          btn(controls,'Finish',()=>{close();render()},misses.length?'':'primary');
          return;
        }
        const warn=div(body,'coral');warn.setAttribute('role','status');
        function store(result){
          if(!live()||page!==dialog||!body.isConnected)return false;
          const saved=record(state,save,c.key,today(),result);
          if(!flash(c)&&tracker){
            tracker.see(result,saved);
            if(saved&&result==='miss'&&!reportRow)status.textContent='Try again before viewing the solution to record a correction. Closing now records the miss.';
            if(saved&&['first','corrected','shown'].includes(result))recordCheck();
          }
          if(saved){warn.textContent='';return true}
          warn.textContent='Progress was not saved. Check your connection and retry.';
          return false;
        }
        function complete(result){
          if(!store(result))return;
          if(!flash(c))finishWork();
          done.push({item:c,...state.paperRound[c.key]});paint();
        }
        if(flash(c)){
          const study=div(body,'study');
          div(study,'eyebrow','QUICK RECALL');
          put(study,'h1','',c.q);
          const art=div(study,'art');
          flashArt(art,c);
          if(!art.childElementCount)art.hidden=true;
          const act=div(body,'answerbar flex wrap');
          btn(act,'Show answer',()=>{
            act.replaceChildren();
            const reveal=div(study,'reveal');
            div(reveal,'eyebrow','ANSWER');
            div(reveal,'en'+(c.visual==='code'?' code':''),c.a);
            btn(act,'Again',()=>complete('again'));
            btn(act,'Got it',()=>complete('known'),'primary').focus({preventScroll:true});
            act.scrollIntoView({block:'nearest'});
          },'primary');
        }else{
          div(body,'eyebrow','APPLY IT');
          const previous=!!rows()[c.key];
          if(!preview)tracker=window.P3Pairs?.track(c.key,done,previous);
          if(tracker){
            status=div(body,'hint p3-check-status','Your teacher receives this check automatically, without your typed answer.');
            status.setAttribute('role','status');
          }
          if(!preview&&window.P3Open?.tasks.includes(c.key)&&cloud.recordOpenWork){
            div(body,'hint p3-open-notice','Your teacher sees activity time, whether you write and whether you open the model answer. Your text stays private.');
            const sync=div(body,'hint p3-open-sync');
            sync.setAttribute('role','status');
            const notify=state=>{
              sync.textContent=state==='pending'?messages.pending:state==='failed'?'Activity report unavailable. You can keep practising.':'';
            };
            openWork=window.P3Open.watch(page,c.key,row=>{
              if(cloud===window.ClassCloud&&owner===cloud.code&&cloud.g12&&!cloud.recordOpenWork(row,notify))notify('failed');
            });
          }
          exercise(body,c,complete,store,previous,openWork?.mark);
        }
      }
      paint();
    }
    async function load(open=false,mode=''){
      const id=++loadId;
      try{
        const result=preview?{items:preview}:await cloud.paperRound();
        if(!live()||id!==loadId)return;
        const changed=dialog&&JSON.stringify(result.items)!==JSON.stringify(items);
        items=result.items;
        if(changed)close();
        render();
        if(open&&!tile.hidden){
          if(report||mode==='retry'){
            const list=plan(items,rows(),today(),'','',true);
            if(list.length)run(list);
          }else dashboard(sheet());
        }
      }catch{
        if(!live()||id!==loadId)return;
        close();tile.replaceChildren();report?.(false,0);
        if(items.length){
          div(tile,'hint','Could not refresh this round.');
          btn(tile,'Try again',()=>load(open,mode));
        }
      }
    }
    function resume(){
      if(!document.hidden&&live())load();
    }
    if(!preview){
      document.addEventListener('visibilitychange',resume);
      window.addEventListener('pagehide',leavePage);
    }
    load();
  }
  return {clean,record,plan,mount,stop};
})();
