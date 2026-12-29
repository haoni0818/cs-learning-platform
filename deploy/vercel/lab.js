'use strict';

window.CSLab=(()=>{
  const {topics,settings,variant,number,measure,label,slug,parse}=window.LabLessons;
  const {read,update}=window.LabLog;
  const media=window.LabMedia;
  const all=state=>topics.map((topic,id)=>({id,...read(state,id)}));
  const done=state=>all(state).filter(row=>row.correct).length;
  const misses=state=>all(state).filter(row=>row.missed).sort((a,b)=>a.correct-b.correct);
  const describe=ref=>({ref,kind:'lab',type:'CS Lab',topic:topics[ref.id].title,prompt:topics[ref.id].prompt,action:'Open lab'});
  const art=(host)=>{
    const ns='http://www.w3.org/2000/svg';
    function svg(parent,tag,attrs){
      const node=document.createElementNS(ns,tag);
      for(const [k,v] of Object.entries(attrs))node.setAttribute(k,v);
      parent.append(node);return node;
    }
    const icon=svg(host,'svg',{class:'case-art',viewBox:'0 0 72 60','aria-hidden':'true'});
    const path=(d,fill)=>svg(icon,'path',{d,fill});
    const dot=(cx,cy,r,fill)=>svg(icon,'circle',{cx,cy,r,fill});
    svg(icon,'ellipse',{cx:36,cy:54,rx:26,ry:4,fill:'#d5ccec'});
    const ink='#343468';
    path('M25 7H45V23L60 44Q66 55 53 55H17Q4 55 10 44L25 23Z',ink);
    path('M29 11H41V24L56 46Q59 51 52 51H18Q11 51 14 46L29 24Z','#f4feff');
    path('M15 45L23 34Q29 30 36 34Q42 38 48 34L56 46Q59 51 52 51H18Q11 51 14 46Z','#7e64db');
    svg(icon,'rect',{x:21,y:5,width:28,height:8,rx:4,fill:ink});
    svg(icon,'rect',{x:24,y:7,width:22,height:3,rx:1.5,fill:'#b0aff7'});
    dot(29,42,4,'#faf3ff');dot(41,45,2,'#faf3ff');dot(37,29,3,'#aca0f3');
    dot(14,20,4,'#249785');dot(9,30,2,'#249785');
    path('M57 9L60 17 68 20 60 23 57 31 54 23 46 20 54 17Z','#ffad28');
  };
  function tile(host,state,open,{button,add}){
    host.classList.add('with-lab');
    const b=button(host,'case-tile lab-tile','',()=>open(null));
    b.dataset.lab='menu';art(b);
    const copy=add(b,'span','case-tile-text');
    add(copy,'strong','','CS Lab');
    const count=done(state);
    const resume=all(state).some(row=>row.prediction!==undefined);
    add(copy,'small','',resume?'Continue lab':count?count+' / 4 solved':'Images & sound');
  }
  function mistakes(host,rows,open,{button,add}){
    if(!rows.length)return;
    const group=add(host,'details','book-group case-misses lab-misses');
    const count=rows.filter(row=>!row.correct).length;
    group.open=count>0;
    add(group,'summary','',count?'CS Lab · '+count+' to retry':'CS Lab · All corrected');
    for(const row of rows){
      const article=add(group,'article','mistake'),line=add(article,'div','book-line');
      const copy=add(line,'div','');
      add(copy,'strong','',topics[row.id].title);
      add(copy,'span','book-date',row.correct?'Corrected':'Quick check');
      const text=row.prediction!==undefined?'Continue':row.correct?'Revisit':'Retry';
      button(line,'small-btn',text,()=>open(row.id,'mistakes')).dataset.retryLab=row.id;
    }
  }

  function menu(host,{state,open,button,add}){
    add(host,'h1','','CS Lab');
    add(host,'p','lab-sub','Make a prediction, try it out and check what you learnt.');
    const group=add(host,'div','lab-pair');
    for(const sound of [false,true]){
      const card=add(group,'section','lab-card');
      const cover=add(card,'div','lab-cover'+(sound?' lab-sound-cover':''));
      const canvas=add(cover,'canvas','');
      canvas.setAttribute('aria-hidden','true');
      if(sound){
        canvas.width=960;canvas.height=300;
        window.LabSound.draw(canvas,window.LabSound.make(16000,16),16000,'#6248b8');
      }else{
        try{window.LabImage.draw(canvas,320,24);}catch{cover.hidden=true;}
      }
      const line=add(card,'div','lab-card-title');
      add(line,'h2','',sound?'Sound':'Images');
      const name=sound?'sound':'images';
      const explore=button(line,'lab-explore','Free play',()=>open(name));
      explore.setAttribute('aria-label','Free play with '+name);
      explore.dataset.explore=name;
      for(const id of sound?[2,3]:[0,1]){
        const log=read(state,id);
        const b=button(card,'lab-topic','',()=>open(id));
        b.dataset.lesson=id;
        add(b,'span','',topics[id].title);
        const resume=log.prediction!==undefined;
        const status=resume?'Continue':log.correct?'Solved':log.correct===false?'Retry':'';
        if(status)add(b,'small',!resume&&log.correct?'solved':'',status);
        add(b,'span','lab-chevron').setAttribute('aria-hidden','true');
      }
    }
  }
  function segmented(host,title,options,selected,onchange,{add,button}){
    const line=add(host,'div','lab-options');
    line.setAttribute('role','group');line.setAttribute('aria-label',title);
    function apply(i){
      for(const [j,b] of buttons.entries())b.setAttribute('aria-pressed',i===j);
    }
    const buttons=options.map((option,i)=>button(line,'lab-switch',option,()=>{
      if(onchange(i)!==false)apply(i);
    }));
    apply(selected);
    return line;
  }
  function sandbox(host,bar,sound,api){
    const {add,button,id,initial}=api;
    const share=button(bar,'lab-copy','Copy link',copy);
    const message=add(host,'div','lab-copy-note');
    message.setAttribute('role','status');
    add(host,'h2','case-prompt',sound?'Sound studio':'Image studio');
    const show=media.mount(host,sound,api);
    const controls=add(host,'div','lab-controls');
    const report=media.meter(host,sound,add);
    const values=initial??(sound?[16000,16]:[320,24]);
    const target=()=>window.LabLessons.preset(id,values);
    async function copy(){
      // No query string, profile, score, saved answer or arbitrary text.
      const preset=target();
      const url=new URL(location.pathname,location.origin);
      url.hash=preset;
      message.replaceChildren();
      try{
        await navigator.clipboard.writeText(url.href);
        if(preset===target())share.textContent='Copied';
      }catch{
        if(preset!==target()||!message.isConnected)return;
        const box=add(message,'input','');
        box.setAttribute('aria-label','Copy this settings link');
        box.readOnly=true;box.value=url.href;box.select();
      }
    }
    function apply(){
      share.textContent='Copy link';message.replaceChildren();
      try{history.replaceState({labTarget:target()},'',target());}catch{}
      show(values);report(values);
    }
    for(const axis of [0,1]){
      const id=axis+(sound?2:0),title=topics[id].title;
      const unit=['',' · bits per pixel',' · Hz',' · bits per sample'][id];
      add(controls,'strong','',title+unit);
      const valuesForAxis=settings[id];
      const names=valuesForAxis.map(v=>id===0?label(id,v):number(v));
      segmented(controls,title+unit,names,valuesForAxis.indexOf(values[axis]),i=>{
        if(values[axis]===valuesForAxis[i])return;
        values[axis]=valuesForAxis[i];apply();
      },api);
    }
    apply();
  }
  function compare(host,id,api,advance){
    const {state,add,button,day,save}=api;
    const item=topics[id],sound=id>1,axis=id%2;
    const row=read(state,id);
    let current=row.compared?1:0;
    add(host,'h2','case-prompt',item.action);
    const preview=media.mount(host,sound,api);
    const values=[item.start,item.end];
    const text=values.map(s=>label(id,s[axis]));
    const switches=segmented(host,item.title,text,current,change,api);
    const note=add(host,'p','lab-tip');
    note.setAttribute('role','status');
    const meter=media.meter(host,sound,add,true);
    const finding=add(host,'section','lab-discovery');
    const caption=row.prediction===item.answer?'Your prediction matched':'You predicted “'+item.choices[row.prediction]+'”';
    add(finding,'small','',caption);
    add(finding,'strong','',item.discovery);
    add(finding,'p','',item.why);
    const next=button(host,'primary lab-next','Quick check',advance);
    const sizes=values.map(s=>number(measure(sound,s).bytes)+' bytes');
    add(switches.children[0],'small','',sizes[0]);
    const size=add(switches.children[1],'small','');
    function render(){
      preview(values[current]);meter(values[current]);
      note.textContent='';
      size.textContent=row.compared?sizes[1]:'Try this setting';
      if(row.compared)note.textContent=text[current]+' · '+sizes[current]+'. '+item.discovery+'.';
      note.classList.toggle('case-read',row.compared);
      finding.hidden=next.hidden=!row.compared;
    }
    function change(i){
      if(current===i)return;
      // The original has been rendered. Record a comparison only on selecting
      // the altered setting. A failed write keeps the original on screen.
      if(!row.compared&&!update(state,id,'compare',true,day(),save)){
        note.textContent='Could not save this change. Please try again.';return false;
      }
      current=i;row.compared=true;render();
    }
    switches.classList.add('lab-compare');
    render();
  }

  function render(host,api){
    const {id,source,state,add,button,open,exit,day,save,marks,view,remember,persistent}=api;
    const item=topics[id];
    const hub=id===null;
    const parent=source==='today'?'Today':source==='mistakes'?'Mistakes':source==='saved'?'Saved':hub?'Practice':'CS Lab';
    const back=source==='skills'&&!hub?()=>open(null):exit;
    const panel=add(host,'section','lesson case-panel lab-panel'+(hub?' lab-hub':''));
    const bar=add(panel,'div','case-bar');
    button(bar,'exit','‹ '+parent,back);
    add(bar,'strong','',hub?'':item?item.title:'Free play');
    if(item)marks.mount(bar,{kind:'lab',id},{compact:true,label:item.title});
    if(hub){
      add(bar,'span','lab-progress',done(state)+' / 4 solved');
      menu(panel,api);return;
    }
    if(!item){sandbox(panel,bar,id==='sound',api);return;}
    const progress=add(panel,'div','case-progress');
    for(let i=0;i<3;i++)add(progress,'i','');
    const stage=add(panel,'div','case-stage');
    const old=read(state,id);
    const restore=view?.step==='result'&&old.prediction===undefined&&old.correct!==undefined&&item.checks[view.index];
    const index=restore?view.index:variant(old);
    const [question,choices,key,reason]=item.checks[index];

    function draw(step,selected){
      media.stop();
      remember({step,index});
      const row=read(state,id);
      stage.replaceChildren();stage.dataset.step=step;
      const n=['predict','compare','check','result'].indexOf(step);
      [...progress.children].forEach((e,i)=>e.classList.toggle('lit',n>i));
      add(stage,'p','eyebrow',n<3?['1 of 3 · Predict','2 of 3 · Compare','3 of 3 · Quick check'][n]:'Lab result');
      if(step==='predict'){
        const prompt=add(stage,'h2','case-prompt',item.prompt);
        window.ExamLayout?.preview(prompt);
        media.mount(stage,id>1,api)(item.start);
        window.CasePractice.choose(stage,{question:'Your prediction',choices:item.choices,kind:'reasons',cta:'Test my prediction',submit:value=>{
          if(!update(state,id,'predict',value,day(),save))return false;
          draw('compare');return true;
        }});
        add(stage,'p','case-stats','Predictions are ungraded.');
      }else if(step==='compare'){
        compare(stage,id,api,()=>draw('check'));
      }else if(step==='check'){
        const prompt=add(stage,'h2','case-prompt',question);
        window.ExamLayout?.preview(prompt);
        window.CasePractice.choose(stage,{question:'Choose one answer',choices,kind:'reasons',cta:'Check answer',submit:value=>{
          if(!update(state,id,'finish',value===key,day(),save))return false;
          draw('result',value);return true;
        }});
        button(stage,'lab-link','Compare again',()=>draw('compare'));
      }else{
        const verdict=add(stage,'div','lab-result'+(row.correct?'':' review'));
        art(verdict);
        const summary=add(verdict,'div','');
        add(summary,'h2','',row.correct?(row.missed?'Corrected':done(state)===4?'All four labs solved!':'Lab solved'):'One more look');
        add(summary,'p','',persistent?row.correct?done(state)+' / 4 labs solved':'Saved in Mistakes':'Progress is temporary');
        const solution=add(stage,'div','case-solution');
        add(solution,'strong','',row.correct?'Your answer':'Correct answer');
        add(solution,'strong','case-best',choices[key]);
        add(solution,'p','',reason);
        if(!row.correct&&selected!==undefined)add(solution,'p','case-incorrect','You chose “'+choices[selected]+'”');
        const prompt=add(stage,'p','lab-question',question);
        window.ExamLayout?.preview(prompt);
        const next=all(state).filter(r=>r.id!==id&&!r.correct);
        const suggestion=next.find(r=>r.prediction!==undefined)??next[0];
        if(source!=='skills')button(stage,'primary','Back to '+parent,exit);
        else if(!row.correct)button(stage,'primary','Try this lab again',()=>open(id));
        else if(suggestion)button(stage,'primary','Next · '+topics[suggestion.id].title,()=>open(suggestion.id));
        else button(stage,'primary','Back to CS Lab',back);
        if(source==='skills')button(stage,'lab-link','Try your own settings',()=>open(id>1?'sound':'images'));
      }
      const title=stage.querySelector('h2');
      title.tabIndex=-1;title.focus({preventScroll:true});
      if(window.scrollY>panel.offsetTop)panel.scrollIntoView({block:'start',behavior:'instant'});
    }
    draw(restore?'result':old.prediction===undefined?'predict':
      old.compared&&view?.step==='check'?'check':'compare');
  }
  return Object.freeze({slug,parse,tile,describe,misses,mistakes,render});
})();
