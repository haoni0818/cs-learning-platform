'use strict';

// Each skill keeps its two question slots across releases. Only the last
// self-check per slot belongs to progress. Free text lives in the dialog.
window.NetworkExplain=(()=>{
  const bank={...window.NetworkExplainA,...window.NetworkExplainB,...window.NetworkExplainC};
  const ids=Object.keys(bank).map(Number);
  const topics=window.GuestNetworks.topics;
  const skill=id=>topics[Math.floor(id/4)-6].skills[id%4].name;
  const topic=id=>Math.floor(id/4);
  const key=({id,index})=>2*id+index;
  const slots=[0,1].flatMap(index=>ids.map(id=>({id,index})));
  const validDay=n=>Number.isInteger(n)&&n>=0&&n<3000000;
  const validScore=n=>Number.isInteger(n)&&n>=-1&&n<=2;
  let dismiss;
  function clean(raw){
    const out={};
    if(!raw||typeof raw!=='object'||Array.isArray(raw))return out;
    for(const item of slots){
      const k=key(item);
      if(!Object.hasOwn(raw,k))continue;
      const row=raw[k];
      if(validDay(row?.day)&&validScore(row.score))out[k]={day:row.day,score:row.score};
    }
    return out;
  }
  function record(state,item,day,score,save){
    if(!validDay(day)||!validScore(score)||!ids.includes(item?.id)||![0,1].includes(item.index))return false;
    const before=state.networkChecks;
    const rows=clean(before);
    if(rows[key(item)]?.day>day)return false;
    rows[key(item)]={day,score};
    state.networkChecks=rows;
    try{if(save())return true;}catch{}
    if(before===undefined)delete state.networkChecks;
    else state.networkChecks=before;
    return false;
  }
  function pending(state){
    const rows=clean(state.networkChecks);
    return slots.filter(item=>rows[key(item)]?.score<2)
      .sort((a,b)=>rows[key(a)].day-rows[key(b)].day);
  }
  // Mistakes offers immediate retries. The optional Today prompt gives the
  // learner a night away from the answer before asking for another attempt.
  function ready(state,today){
    if(!validDay(today))return null;
    const first=pending(state)[0];
    if(!first)return null;
    const day=state.networkChecks[key(first)].day;
    return day<today?{...first,day,name:skill(first.id)}:null;
  }
  function retry(launch,item,env){
    const current=ready(env.state,env.today());
    if(!current||current.id!==item?.id||current.index!==item.index||current.day!==item.day)return false;
    return open(launch,env,current,env.refresh,'today');
  }
  // Give yesterday's missed ideas priority. After a miss offer the other
  // scenario for that skill, without clearing the original retry.
  function choose(state,unit,day,previous,seen=new Set()){
    const rows=clean(state.networkChecks);
    const pool=slots.filter(item=>topic(item.id)===unit&&!seen.has(key(item))&&(!previous||key(item)!==key(previous)));
    const rank=item=>{
      const row=rows[key(item)];
      if(previous?.id===item.id&&rows[key(previous)]?.score<2&&row?.day!==day)return 0;
      if(!row)return 2;
      if(row.score<2)return row.day<day?1:3;
      return 4;
    };
    return pool.sort((a,b)=>rank(a)-rank(b)||(rows[key(a)]?.day??0)-(rows[key(b)]?.day??0))[0];
  }
  function picker(host,env){
    const {add,button,state,today,total,quick}=env;
    const toolbar=add(host,'div','explain-tools');
    const tabs=add(toolbar,'div','explain-switch');
    tabs.setAttribute('role','group');
    tabs.setAttribute('aria-label','Question type');
    const description=add(toolbar,'p');
    const grid=add(host,'section','grid explain-grid');
    const standard=button(tabs,'','Multiple choice',()=>select(false));
    const explain=button(tabs,'','Explain it',()=>select(true));
    const counters=[];
    const original=total.textContent;
    const summary=()=>{
      const rows=clean(state.networkChecks);
      for(const {unit,dots,score} of counters){
        let count=0;
        slots.filter(item=>topic(item.id)===unit).forEach((item,i)=>{
          const row=rows[key(item)];
          dots.children[i].className=row?.score===2?'ok':row?'retry':'';
          if(row?.score===2)count++;
        });
        score.textContent=count+' / 6';
      }
      total.textContent=Object.values(rows).filter(r=>r.score===2).length+' / '+slots.length+' complete';
    };
    function select(active,init=false){
      if(!init){
        if(active===!grid.hidden)return;
        try{history.replaceState(history.state,'',active?'#explain-it':'#chapter-2');}catch{}
      }
      standard.setAttribute('aria-pressed',!active);
      explain.setAttribute('aria-pressed',active);
      description.textContent=active?'Write a short answer. Check it against two key ideas.':'Three quick questions per topic.';
      grid.hidden=!active;
      quick.hidden=active;
      if(!active){total.textContent=original;return;}
      if(!counters.length)topics.slice(0,9).forEach((t,i)=>{
        const unit=i+6;
        const launch=button(grid,'unit','',()=>open(launch,env,choose(state,unit,today()),()=>{
          summary();env.changed?.();
        }));
        launch.setAttribute('aria-haspopup','dialog');
        add(launch,'span','number',String(i+1).padStart(2,'0'));
        const detail=add(launch,'span','detail');
        add(detail,'strong','',t.name);
        const row=add(detail,'span','sub'),dots=add(row,'span','line');
        for(let j=0;j<6;j++)add(dots,'i');
        counters.push({unit,dots,score:add(row,'span')});
        add(launch,'span','arrow','›').setAttribute('aria-hidden','true');
      });
      summary();
    }
    select(location.hash==='#explain-it',true);
    return ()=>{if(!grid.hidden)summary();};
  }
  function mistakes(host,env){
    const {add,button,state,report,returnFocus}=env;
    const group=add(host,'details','book-group explain-misses');
    const count=add(group,'summary');
    const list=add(group,'div');
    function refresh(focus){
      const entries=pending(state);
      const rows=clean(state.networkChecks);
      const active=list.contains(document.activeElement);
      const pos=Math.max(0,entries.findIndex(item=>focus&&key(item)===key(focus)));
      list.replaceChildren();
      group.hidden=!entries.length;
      count.textContent='Explain it · '+entries.length+' to revisit';
      report(entries.length>0,entries.length);
      for(const item of entries){
        const score=rows[key(item)].score;
        const row=add(list,'article','mistake');
        const line=add(row,'div','book-line');
        const label=add(line,'div');
        add(label,'strong','',skill(item.id));
        add(label,'small','book-date','Example '+(item.index+1)+' · '+(score===-1?'Answer viewed':score+' / 2 ideas'));
        const retry=button(line,'small-btn','Retry',()=>open(retry,env,item,()=>refresh(item),'book'));
        retry.setAttribute('aria-haspopup','dialog');
        retry.setAttribute('aria-label','Retry '+skill(item.id)+' example '+(item.index+1));
      }
      if(active){
        if(entries.length)list.querySelectorAll('button')[pos].focus({preventScroll:true});
        else returnFocus();
      }
    }
    refresh();
    return refresh;
  }
  function offer(host,env,unit){
    const launch=env.button(host,'primary','Explain it in your own words',()=>{
      open(launch,env,choose(env.state,unit,env.today()),()=>{});
    });
    launch.setAttribute('aria-haspopup','dialog');
  }
  function open(launch,env,first,refresh,source='topic'){
    const {add,button,state,save,today}=env;
    const cloud=window.ClassCloud,owner=cloud?.code;
    const live=()=>launch?.isConnected&&cloud===window.ClassCloud&&owner===cloud?.code&&
      !launch.closest('[inert],#app[hidden]');
    if(!first||!live()||dismiss||document.querySelector('dialog[open]'))return false;
    const panel=add(document.body,'dialog','explain-panel');
    panel.setAttribute('aria-labelledby','explain-title');
    const bar=add(panel,'div','explain-bar');
    const heading=add(bar,'strong');
    button(bar,'','Close',()=>finish(true));
    const sheet=add(panel,'div','explain-body');
    const seen=new Set();
    const watch=new MutationObserver(()=>{if(!live())finish(false);});
    let dirty=false;
    function finish(focus){
      if(dismiss!==finish)return;
      dismiss=null;
      watch.disconnect();
      if(panel.open)panel.close();
      panel.remove();
      if(focus&&live()){
        launch.focus({preventScroll:true});
        if(dirty||source==='today')refresh();
      }
    }
    dismiss=finish;
    watch.observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:['hidden','inert']});
    panel.onclose=()=>finish(true);
    function show(item){
      sheet.replaceChildren();
      seen.add(key(item));
      const {id,index}=item,q=bank[id][index];
      heading.textContent=skill(id);
      add(sheet,'div','explain-meta','EXPLAIN IT  ·  EXAMPLE '+(index+1)+'  /  2');
      const title=add(sheet,'h2','',q.prompt);
      window.ExamLayout?.preview(title);
      title.id='explain-title';
      title.tabIndex=-1;
      const field=add(sheet,'label','explain-field');
      add(field,'strong','','Your answer');
      const input=add(field,'textarea');
      input.autocomplete='off';
      input.spellcheck=false;
      input.rows=3;
      input.maxLength=600;
      input.placeholder='Write one or two sentences…';
      const note=add(sheet,'p','explain-note','Your words stay here. Only your self-check is saved.');
      const warning=add(sheet,'p','explain-error');
      warning.setAttribute('role','alert');
      const actions=add(sheet,'div','explain-actions');
      button(actions,'exit','I’m stuck',()=>reveal(true));
      const compare=button(actions,'primary','Compare answer',()=>reveal(false));
      compare.disabled=true;
      input.oninput=()=>{compare.disabled=!input.value.trim();};
      function mark(score){
        const ok=record(state,item,today(),score,save);
        dirty=dirty||ok;
        warning.textContent=ok?'':'Your self-check could not be saved.';
        return ok;
      }
      function reveal(stuck){
        if(!live()||!compare.isConnected||!stuck&&!input.value.trim())return;
        input.readOnly=true;
        if(!input.value.trim())field.remove();
        // Revealing a solution, even when interrupted, leaves a retry.
        const stored=mark(-1);
        actions.replaceChildren();
        note.remove();
        const review=document.createElement('div');
        review.className='explain-review';
        sheet.insertBefore(review,warning);
        const caption=add(review,'h3','',stuck?'Two key ideas':'Which ideas did you include?');
        caption.tabIndex=-1;
        if(!stuck)add(review,'p','explain-note','Tick each idea you covered, even in different words.');
        const boxes=q.points.map((point,i)=>{
          const line=add(review,stuck?'div':'label','explain-point');
          const box=add(line,stuck?'span':'input','',stuck?i+1:undefined);
          if(!stuck)box.type='checkbox';
          add(line,'span','',point);
          return box;
        });
        if(stuck)return complete(-1,stored);
        button(actions,'primary','Save self-check',()=>{
          if(!live()||!actions.querySelector('.primary')||review.dataset.complete)return;
          const score=boxes.filter(box=>box.checked).length;
          if(!mark(score))return;
          complete(score,true);
        });
        caption.focus({preventScroll:true});
        review.scrollIntoView({block:review.offsetHeight>sheet.clientHeight?'start':'nearest'});
      }
      function complete(score,stored){
        const review=sheet.querySelector('.explain-review');
        review.dataset.complete='true';
        review.querySelector('.explain-note')?.remove();
        review.querySelector('h3').remove();
        for(const box of review.querySelectorAll('input')){
          box.disabled=true;
          const line=box.closest('.explain-point');
          if(box.checked)review.append(line);
          else{
            const missing=add(line,'strong','','Missing · ');
            box.nextElementSibling.prepend(missing);
          }
        }
        const banner=add(review,'div','explain-result');
        review.prepend(banner);
        if(field.isConnected)review.after(field);
        banner.setAttribute('role','status');
        banner.tabIndex=-1;
        if(score===2)banner.classList.add('full');
        add(banner,'strong','',score===2?'Both ideas covered':score===-1?'Two key ideas':score+' / 2 ideas covered');
        if(score<2&&stored)add(banner,'span','','Saved to Mistakes');
        actions.replaceChildren();
        const next=source==='topic'?choose(state,topic(id),today(),item,seen):null;
        if(next){
          const other=score<2&&next.id===id;
          button(actions,'exit','Done',()=>finish(true));
          button(actions,'primary',other?'Try a similar one':'Next question',()=>{if(live())show(next);});
        }else{
          if(source==='topic'){
            const rows=clean(state.networkChecks);
            const count=slots.filter(entry=>topic(entry.id)===topic(id)&&rows[key(entry)]?.score===2).length;
            add(banner,'span','',count===6?'Topic complete · 6 / 6':count+' / 6 explanations complete');
          }
          button(actions,'primary',source==='book'?'Back to mistakes':'Done',()=>finish(true));
        }
        banner.focus({preventScroll:true});
        review.scrollIntoView({block:review.offsetHeight>sheet.clientHeight?'start':'nearest'});
      }
      sheet.scrollTop=0;
      title.focus({preventScroll:true});
    }
    panel.showModal();
    show(first);
    return true;
  }
  return Object.freeze({picker,clean,pending,ready,retry,record,choose,mistakes,offer,stop:()=>dismiss?.(false)});
})();
