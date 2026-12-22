'use strict';
// Browser-local revision. Only homework stores responses, limited to validated fields.
(()=>{
  const app=document.querySelector('#app'),storage=document.querySelector('#storage');
  const reset=document.querySelector('#clear'),confirm=document.querySelector('#confirm');
  if('scrollRestoration' in history)history.scrollRestoration='manual';
  const key='cs-guest-ch1-v1';
  const fresh=()=>({days:[],passed:{},cards:{},cardReviews:{},tries:{},sessions:{},reviews:{},recent:{},logs:{}});
  let profiles=window.LocalProfiles;
  let homeworkOpen=false;
  let state=fresh(),topics,mode='skills',session,slot,persistent=true;
  const day=()=>Math.floor((Date.now()+8*3600000)/86400000);
  const add=(parent,tag,cls='',value)=>{
    const e=document.createElement(tag);
    if(cls)e.className=cls;
    if(value!=null)e.textContent=value;
    parent.append(e);return e;
  };
  function button(host,cls,caption,act){
    const b=add(host,'button',cls,caption);b.type='button';b.onclick=act;return b;
  }
  function art(host,file){
    const img=add(host,'img');img.alt='';img.src=window.GuestArt?.[file]||'/'+file+'.svg';return img;
  }
  function count(k,i){
    const cards=k==='cards';
    return topics[i][cards?'cards':'skills'].filter((_,j)=>state[k][(cards?10:4)*i+j]).length;
  }
  function save(){
    if(!persistent)return false;
    return profiles.save(state);
  }
  function clear(){
    app.replaceChildren();app.focus({preventScroll:true});window.scrollTo(0,0);
  }
  function read(){
    try{
      const data=JSON.parse(profiles.read());
      if(data&&Array.isArray(data.days)&&['passed','cards','tries','sessions'].every(k=>data[k]&&typeof data[k]==='object'&&!Array.isArray(data[k]))){
        state=data;
        if(!state.recent||typeof state.recent!=='object')state.recent={};
        if(!state.logs||typeof state.logs!=='object')state.logs={};
        trimRecaps();
      }
      else if(data!==null)throw Error();
    }catch{
      persistent=false;
      profiles.alert('Unable to read this profile. Changes will not overwrite saved work.');
    }
  }
  reset.onclick=()=>confirm.showModal();
  confirm.onclose=()=>{
    if(confirm.returnValue==='reset'){
      const original=state;
      state=fresh();
      if(original.homework)state.homework=original.homework;
      if(original.ratings)state.ratings=original.ratings;
      if(persistent&&!save())state=original;
      home();
    }
  };
  let renderedDay;
  // The week shows only checked-in days. Do not reconstruct questions from
  // aggregate scores saved by older releases or store any text a guest typed.
  function trimRecaps(){
    const today=day();
    for(const d of Object.keys(state.logs)){
      if(+d<today-6||+d>today)delete state.logs[d];
    }
  }
  function recapRows(d){
    const log=state.logs[d];
    if(!Array.isArray(log)||log.length!==3)return null;
    const rows=log.map(r=>{
      if(!Number.isInteger(r?.index)||typeof r.correct!=='boolean')return null;
      const skill=skillFor(r.id),item=skill?.items[r.index];
      return item?{...r,skill,item}:null;
    });
    return rows.every(Boolean)?rows:null;
  }
  function recap(rows,date){
    const dlg=add(document.body,'dialog','recap');
    const header=add(dlg,'div','book-line');
    const title=add(header,'h2','',date);
    title.id='recap-title';dlg.setAttribute('aria-labelledby',title.id);
    const close=button(header,'small-btn','Done',()=>dlg.close());
    close.autofocus=true;
    add(dlg,'p','',rows.filter(r=>r.correct).length+' of 3 correct · Daily three');
    const firstMiss=rows.findIndex(r=>!r.correct);
    rows.forEach(({skill,item,correct,scheduled},i)=>{
      const detail=add(dlg,'details');
      const summary=add(detail,'summary');
      add(summary,'span','',skill.name);
      add(summary,'small',correct?'was-right':'was-missed',correct?'Correct':'Missed');
      if(skill.number)add(detail,'small','scheduled-label','New practice question · Homework unchanged');
      else if(scheduled)add(detail,'small','scheduled-label','Scheduled review');
      terms(add(detail,'p'),item.prompt);
      terms(add(detail,'p','worked'),item.explanation);
      detail.open=i===Math.max(0,firstMiss);
    });
    dlg.onclose=()=>dlg.remove();
    dlg.showModal();
  }
  // These small illustrations are local and selectable by topic, never by user input.
  const sketches=[
    'M5 9h9v14H5zM18 9h9v14h-9zM8 14l2-2v8M21 13q2-2 3 0v6q-1 2-3 0z',
    'M4 11h10M9 6v10M18 21h10M24 6L8 26',
    'M4 25L11 7l7 18M7 19h8M21 15q7-3 7 3v7m0-6c-9-1-9 10 0 5',
    'M4 6h24v20H4zM4 22l8-9 6 7 4-5 6 7M22 10a1.4 1.4 0 1 0 .01 0',
    'M4 13v6M8 9v14M12 5v22M16 11v10M20 7v18M24 10v12M28 14v4',
    'M5 6v20M27 6v20M8 16h5m-4-4 4 4-4 4M24 16h-5m4-4-4 4 4 4',
  ];
  function sketch(host,i){
    const ns='http://www.w3.org/2000/svg',tile=add(host,'span','tile');
    tile.dataset.colour=i%3;tile.setAttribute('aria-hidden','true');
    const svg=document.createElementNS(ns,'svg'),path=document.createElementNS(ns,'path');
    svg.setAttribute('viewBox','0 0 32 32');
    path.setAttribute('d',sketches[i]);svg.append(path);tile.append(svg);
  }
  const cardTopic=id=>topics[Math.floor(id/10)];
  const concept=id=>cardTopic(id)?.cards[id%10];
  const reviewDates=ids=>ids.map(id=>window.GuestCards.entry(state,id)?.due).filter(Number.isInteger);
  const nextDate=due=>due===day()+1?'tomorrow':when(due);
  // Previous releases stored only ratings. Offer an unresolved "Again"
  // for revision without inventing a date for it or for old successes.
  function cardPlan(today){
    const rows=window.GuestCards.queue(state,today);
    const due=rows.filter(r=>r.status==='due').map(r=>r.id);
    const earlier=Object.keys(state.cards).map(Number).filter(id=>Number.isInteger(id)&&id>=0&&concept(id)&&
      state.cards[id]===false&&!window.GuestCards.entry(state,id));
    const ready=due.concat(earlier);
    return {ready,next:rows.find(r=>r.status==='waiting')?.due};
  }
  function openTab(id){
    mode=id;
    const dest=id==='cards'?'#flashcards':id==='mistakes'?'#mistakes':'#practice';
    // Do not add a history entry for each tab or change a file's pathname.
    try{history.replaceState(history.state,'',dest);}catch{}
  }
  function cardToolbar(plan){
    const paused=state.sessions.cardReview;
    const ids=plan.ready.slice(0,4);
    const remaining=paused?paused.ids.length-paused.pos:ids.length;
    const strip=add(app,'div','deck-bar');
    if(!remaining&&!state.sessions.apply){
      add(strip,'p','',plan.next?'Next review '+nextDate(plan.next)+'. You can revisit any deck now.':
        'Recall the idea, flip the card, then rate your memory.');
      return;
    }
    const hint=add(strip,'div');
    if(remaining){
      add(hint,'strong','',paused?'Continue your review':plan.ready.length+(plan.ready.length===1?' card ready':' cards ready'));
      add(hint,'small','',paused?remaining+(remaining===1?' card left':' cards left'):'One short round · '+ids.length+(ids.length===1?' card':' cards'));
      button(strip,'small-btn',paused?'Continue':'Review cards',()=>{
        if(paused)return start('cardReview');
        if(renderedDay!==day())return home();
        rebuildSession('cardReview',ids,'Card review',[],true);
      });
    }else{
      add(hint,'strong','','Finish your question');
      add(hint,'small','',skillFor(state.sessions.apply.ids[0]).name);
      button(strip,'small-btn','Resume',()=>start('apply'));
    }
  }
  function decks(plan){
    cardToolbar(plan);
    const grid=add(app,'section','decks');
    grid.setAttribute('aria-label','Flashcard decks');
    topics.forEach((topic,i)=>{
      const k='cards-'+i;
      const total=topic.cards.length,known=count('cards',i);
      const ready=plan.ready.filter(id=>Math.floor(id/10)===i).length;
      const b=button(grid,'deck','',()=>start(k,i));
      sketch(b,i);
      const detail=add(b,'span','detail');
      add(detail,'strong','',topic.name);
      add(detail,'span','deck-info',known+' of '+total+' recalled');
      const session=state.sessions[k];
      if(session||ready)add(b,'span','deck-state',session?'Resume':ready+' ready');
      else add(b,'span','arrow','›').setAttribute('aria-hidden','true');
    });
  }
  function flashcard(panel,id){
    const card=concept(id);
    const article=add(panel,'article','memory');
    article.dataset.colour=Math.floor(id/10)%3;
    const top=add(article,'div','memory-top');
    sketch(top,Math.floor(id/10));
    add(top,'span','',cardTopic(id).name);
    const prompt=add(article,'h2');
    terms(prompt,card.front);
    const turn=add(article,'div','memory-turn');
    const help=add(turn,'p','','Think of your answer first.');
    const flip=button(turn,'primary','Show answer',()=>{
      turn.replaceChildren();article.classList.add('turned');
      const back=add(turn,'div','memory-back');
      const answer=add(back,'p');
      terms(answer,card.back);
      answer.tabIndex=-1;
      add(turn,'p','rate-prompt','Did you remember it?');
      const row=add(turn,'div','pair');
      for(const [known,text] of [[false,'Again'],[true,'Got it']]){
        button(row,known?'primary':'secondary',text,()=>{
          if(!row.isConnected)return;
          const missedBefore=state.cards[id]===false;
          if(!window.GuestCards.record(state,id,day(),known)){
            row.replaceChildren();add(row,'p','error','Check the date on this device before rating.');
            return;
          }
          if(!known||missedBefore){
            state.cardMisses??={};
            if(!known||state.cardMisses[id]===undefined)state.cardMisses[id]=true;
          }
          session.results.push(known);
          advance();
        });
      }
      answer.focus({preventScroll:true});
      row.scrollIntoView({block:'nearest'});
    });
    prompt.id='recall-front';
    help.id='recall-first';
    flip.setAttribute('aria-describedby','recall-front recall-first');
    flip.focus({preventScroll:true});
  }
  // Explicit concept → application links. Some cards have no equivalent
  // numerical task. Never assume the card number is a skill index.
  const transfer=new Map([
    [0,0],[1,1],[2,2],[3,3],                   // Storage, binary, hex, BCD
    [10,4],[11,6],[12,5],[13,7],               // Sign and overflow
    [20,8],[22,10],                            // ASCII letters, UTF-8
    [30,12],[31,14],[33,13],                   // Depth, bitmap header, vectors
    [40,16],[41,17],[42,16],[43,18],           // Samples and channels
    [50,22],[51,21],[52,20],                   // Dictionary and RLE
  ]);
  function cardFinish(end,ids,missed){
    const recalled=ids.length-missed.length;
    add(end,'h2','',missed.length?'Round complete':'All recalled');
    const dates=reviewDates(ids);
    const whenNext=dates.length?' · Next review '+nextDate(Math.min(...dates)):'';
    add(end,'p','',recalled+' of '+ids.length+' recalled'+whenNext);
    const candidates=ids.filter(id=>transfer.has(id)).map(id=>transfer.get(id));
    const pending=state.sessions.apply?.ids[0];
    const target=candidates.find(id=>!state.passed[id])??candidates[0];
    let action=false;
    if(missed.length){
      button(end,'primary','Review '+missed.length+(missed.length===1?' card':' cards'),()=>{
        rebuildSession(slot,missed,'Review',[],true);
      });
      action=true;
    }else if(target!==undefined&&(pending===undefined||candidates.includes(pending))){
      const id=pending??target;
      add(end,'div','try-hint',skillFor(id).name+' · Instant feedback');
      button(end,'primary',pending===undefined?'Try one question':'Resume question',()=>{
        if(pending!==undefined)return start('apply');
        rebuildSession('apply',[id],'Apply it');
      });
      action=true;
    }
    const fromBook=slot==='cardMistake';
    button(end,action?'exit':'primary',fromBook?'Back to mistakes':'Back to flashcards',fromBook?backToMistakes:backToDeck);
  }
  function backToDeck(){
    openTab('cards');home();
    const target=app.querySelector('.deck-bar')||app.querySelector('.decks');
    target?.scrollIntoView({block:'nearest'});
  }
  const assignment=window.WeekOne;
  // Numeric IDs remain the original practice bank. String IDs refer to
  // separate follow-ups, so a recap never substitutes a similar skill.
  const followSkills=new Map(assignment.items.map((item,i)=>[item.id,{
    number:i+1,name:'Homework Q'+(i+1)+' · '+item.topic,items:window.GuestTransfer.items[item.id],
  }]));
  const followRows=()=>window.GuestFollowUp.rows(state,day());
  const deadline='2026-12-28T23:59:59.999+08:00';
  const assignmentState=()=>state.homework?.id===assignment.id?state.homework:null;
  const homeworkVersions=()=>assignmentState()?.versions||[];
  const latestVersion=()=>homeworkVersions().at(-1);
  function terms(owner,txt){
    window.TermHelp.render(owner,txt);
    if(owner.tagName!=='H2')return;
    // Keep grouped operands together on phones, preserving the original
    // spaces for a copied question and any glossary buttons around them.
    for(const node of [...owner.childNodes]){
      if(node.nodeType!==Node.TEXT_NODE)continue;
      const bits=node.data.match(/\b[01]{4}(?: [01]{4}){1,2}\b[.,?!]?/);
      if(!bits)continue;
      const part=node.splitText(bits.index);
      part.splitText(bits[0].length);
      const word=document.createElement('span');
      word.className='bit-word';part.replaceWith(word);word.append(part);
    }
  }
  const late=stamp=>Date.parse(stamp)>Date.parse(deadline);
  function exportHomework(){
    const profile=profiles.id;
    try{
      // Read the committed receipt. Never export a draft, free text, the
      // answer key, scores, local practice history or other profiles.
      const stored=JSON.parse(profiles.peek());
      const h=stored?.homework;
      if(!profile||h?.id!==assignment.id||!h.versions?.length||
         JSON.stringify(h.versions)!==JSON.stringify(homeworkVersions()))throw Error();
      const versions=h.versions.map((row,i)=>{
        const {submitted,version}=row;
        if(version!==i+1||new Date(submitted).toISOString()!==submitted)throw Error();
        const answers={};
        for(const q of assignment.items){
          const a=row.answers[q.id];
          if(typeof a!=='string'||assignment.validate(q.id,a))throw Error();
          answers[q.id]=a;
        }
        return {version,submitted,answers};
      });
      const record={format:'cs-learning-homework-v1',assignment:assignment.id,profile,versions};
      const url=URL.createObjectURL(new Blob([JSON.stringify(record,null,2)],{type:'application/json'}));
      const a=add(document.body,'a');
      a.href=url;a.download=profile+'-week-01-v'+versions.length+'.json';a.click();a.remove();
      setTimeout(()=>URL.revokeObjectURL(url),60000);
      return true;
    }catch{
      profiles.alert('Could not verify the stored submission. Reload this profile and try again.');
      return false;
    }
  }
  function openHomework(){
    clear();reset.hidden=true;homeworkOpen=true;session=null;
    if(location.hash!=='#homework'){
      try{history.pushState({source:mode},'','#homework');}catch{}
    }
    window.GuestHomework.mount(app,{state,save,day,terms,deadline,profile:profiles.id,download:exportHomework,
      account:profiles.cloud?profiles:null,
      home:()=>{openTab(mode);home();},
      openMistakes:()=>{openTab('mistakes');home();revealBook();}
    });
  }
  function homeworkEntry(){
    const row=add(app,'section','week-entry');
    const info=add(row,'div','week-info');
    const title=add(info,'div','week-label');
    add(title,'strong','','Homework · Week 1');
    const latest=latestVersion(),draft=assignmentState()?.draft;
    const expired=Date.now()>Date.parse(deadline);
    const saved=latest?'V'+latest.version+(profiles.cloud?
      (profiles.received()>=latest.version?' received':' pending'):(late(latest.submitted)?' · Late':' saved')):'';
    const status=draft?latest?'Editing V'+(latest.version+1):'In progress':latest?saved:expired?'Past due':'Due 28 Dec';
    const badge=add(title,'span',latest&&!draft?'week-ok':'week-due',status);
    if(profiles.cloud&&latest&&!draft&&profiles.received()<latest.version){
      profiles.flush().then(()=>{if(profiles.received()>=latest.version)badge.textContent='V'+latest.version+' received';}).catch(()=>{});
    }
    add(info,'h2','','Number systems & signed integers');
    add(info,'p','','8 past-paper tasks · 9618 Chapter 1');
    const label=draft?'Continue':latest?'View submission':'Start homework';
    button(row,'small-btn',label+' →',openHomework);
  }
  function homeworkIssues(){
    const versions=homeworkVersions(),last=latestVersion();
    if(!last)return [];
    return followRows().map(follow=>{
      const item=assignment.items[follow.number-1];
      const failed=versions.filter(v=>!assignment.check(item.id,v.answers[item.id]));
      const retried=state.hwRetry?.[item.id];
      const practised=!!(retried?.correct&&retried.version===last.version);
      return {item,last,failed:failed.at(-1),correct:follow.corrected,practised,follow};
    });
  }
  const needsWork=r=>!r.correct||r.follow.status!=='kept'||r.follow.misses.some(m=>!m.corrected);
  function retryHomework(item,version){
    clear();session=null;reset.hidden=true;
    const panel=add(app,'section','lesson');
    button(panel,'exit','‹ Mistakes',()=>returnToBook(item.id));
    const area=add(panel,'article','question');
    add(area,'div','eyebrow','Homework Q'+skillFor(item.id).number+' · Original question');
    terms(add(area,'h2'),item.prompt);
    add(area,'p','review-context',item.source);
    const form=add(area,'form');
    const field=add(form,'label','field');
    const a=add(field,'input');a.maxLength=32;a.autocomplete='off';
    a.setAttribute('aria-label','Your answer');a.spellcheck=false;
    add(field,'span','',item.format);
    const error=add(form,'p','error');error.setAttribute('role','status');
    add(form,'button','primary','Check answer').type='submit';
    form.onsubmit=e=>{
      e.preventDefault();
      const msg=assignment.validate(item.id,a.value);
      if(msg){error.textContent=msg;a.focus();return;}
      const correct=assignment.check(item.id,a.value);
      state.hwRetry??={};
      state.hwRetry[item.id]={version,correct,day:day()};save();
      form.remove();
      const result=add(area,'div','feedback '+(correct?'yes':'no'));
      add(result,'strong','',correct?'Correct':'Answer · '+item.answer);
      add(result,'p','',item.explanation);
      add(area,'p','unchanged','Your submitted answers are unchanged. Edit homework to submit a correction.');
      button(area,'primary','Back to mistakes',()=>returnToBook(item.id)).focus({preventScroll:true});
      button(area,'exit','Open homework',openHomework);
    };
  }
  function revealBook(){
    const tabs=app.querySelector('.head');
    if(tabs)tabs.scrollIntoView({block:'start'});
  }
  function backToMistakes(){
    openTab('mistakes');home();revealBook();
  }
  function missedCards(){
    const list=[];
    topics.forEach((t,i)=>t.cards.forEach((c,k)=>{
      const id=10*i+k;
      if(state.cards[id]===false||state.cardMisses?.[id]!=null)list.push(id);
    }));
    return list;
  }
  function personalIssues(wrap,work,cards){
    const cleared=work.filter(r=>r.correct).length;
    const learned=cards.filter(id=>state.cards[id]).length;
    if(work.length){
      const group=add(wrap,'details','book-group');
      group.open=work.some(r=>!r.correct||r.follow.status==='due'||r.follow.misses.some(m=>!m.corrected));
      add(group,'summary','','Homework · '+(work.length-cleared)+' to correct'+(cleared?' · '+cleared+' corrected':''));
      add(group,'p','book-tip','Daily three revisits one homework skill at a time. Reviews and retries leave submitted answers unchanged.');
      for(const {item,last,failed,correct,practised,follow} of work){
        const row=add(group,'article','mistake');
        row.dataset.skill=item.id;
        const line=add(row,'div','book-line'),copy=add(line,'div');
        add(copy,'strong','','Q'+follow.number+' · '+item.topic);
        add(copy,'span','book-date',correct?'Corrected in V'+last.version:
          practised?'Correct in practice · V'+last.version+' unchanged':'Missed in V'+last.version);
        const due=follow.status==='due';
        add(copy,'span',due?'book-date ready':'book-date',follow.due===null?'3 reviews passed':
          'Review · '+when(follow.due)+' · '+follow.stage+' / 3 passed');
        const retry=()=>retryHomework(item,last.version);
        if(due)button(line,'small-btn','Review',()=>rebuildSession('single',[item.id],'Homework review',[item.id]));
        else button(line,'small-btn','Retry',retry);
        const review=add(row,'details');
        add(review,'summary','','Original question · V'+failed.version);
        add(review,'p','',item.source);
        terms(add(review,'p'),item.prompt);
        add(review,'p','', 'Your answer · '+failed.answers[item.id]+'   /   Correct · '+item.answer);
        add(review,'p','solution',item.explanation);
        if(due)button(review,'small-btn','Retry original',retry);
        if(follow.misses.length){
          const fixed=follow.misses.filter(m=>m.corrected).length;
          const label='Practice · '+(fixed===follow.misses.length?fixed+' corrected':(follow.misses.length-fixed)+' to retry');
          missedExamples(row,item.id,follow.misses,label);
        }
      }
    }
    if(cards.length){
      const group=add(wrap,'details','book-group');
      group.open=learned<cards.length&&!work.some(r=>!r.correct);
      add(group,'summary','','Flashcards · '+(cards.length-learned)+' to recall'+(learned?' · '+learned+' recalled':''));
      add(group,'p','book-tip','Cards you rated Again. Your self-ratings stay separate from marks.');
      for(const id of cards.sort((a,b)=>Number(!!state.cards[a])-Number(!!state.cards[b]))){
        const row=add(group,'article','mistake memory-miss');
        const line=add(row,'div','book-line'),copy=add(line,'div');
        add(copy,'strong','',concept(id).front);
        const due=window.GuestCards.entry(state,id)?.due;
        add(copy,'span','book-date',cardTopic(id).name+' · '+(state.cards[id]?'Recalled · ':'')+(due?when(due):'Review'));
        button(line,'small-btn','Recall',()=>rebuildSession('cardMistake',[id],'Flashcard',[],true));
      }
    }
  }
  function lineIcon(owner,shape){
    const ns='http://www.w3.org/2000/svg';
    const svg=document.createElementNS(ns,'svg'),path=document.createElementNS(ns,'path');
    svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');
    svg.setAttribute('class','line-icon');
    path.setAttribute('d',shape==='check'?'M4 12L9.4 17.5 20 6.5':'M4 12H20M13 5L20 12 13 19');
    svg.append(path);owner.append(svg);
  }
  // A memory check counts for honest effort, including Again. Merely
  // flipping a card never satisfies a goal or changes an exercise mark.
  function todayCard(today){
    const queue=window.GuestCards.queue(state,today);
    const rated=queue.find(row=>row.day===today);
    if(rated)return {id:rated.id,done:true};
    const paused=state.sessions.cardGoal;
    if(paused?.day===today&&concept(paused.ids[0]))return {id:paused.ids[0],done:false};
    const ready=cardPlan(today).ready[0];
    if(ready!==undefined)return {id:ready,done:false};
    const unseen=topics.flatMap((t,i)=>t.cards.map((_,j)=>10*i+j)).find(id=>!(id in state.cards));
    return {id:unseen??queue[0]?.id??0,done:false};
  }
  function startGoalCard(){
    rebuildSession('cardGoal',[todayCard(day()).id],'One flashcard',[],true);
  }
  function goals(today,done,plan){
    const [,tip,label,action]=plan,card=todayCard(today);
    const count=Number(done)+Number(card.done);
    const banner=add(app,'section','banner day-goals');
    banner.setAttribute('aria-label','Today’s goals');
    art(banner,'meadow');
    const copy=add(banner,'div','goal-copy');
    const top=add(copy,'div','goal-head');
    add(top,'h2','',count===2?'Both goals complete!':'Today’s goals');
    const total=add(top,'strong','goal-count',count+' / 2');
    total.setAttribute('aria-label',count+' of 2 goals complete');
    const task=(key,name,detail,complete,next,go)=>{
      const row=button(copy,'goal-row'+(complete?' is-done':next?' is-next':''),'',()=>
        today===day()?go():home());
      row.dataset.goal=key;
      const mark=add(row,'span','goal-icon');
      mark.setAttribute('aria-hidden','true');
      if(complete)lineIcon(mark,'check');
      else art(mark,key==='daily'?'bit-stack':'cards');
      const words=add(row,'span','goal-words');
      add(words,'strong','',name);
      add(words,'small','',detail);
      lineIcon(add(row,'span','goal-arrow'),'next');
      row.setAttribute('aria-label',name+(complete?', complete. ':'. ')+detail);
    };
    const dailyText=done?(recapRows(today)?'Complete · View answers':'Complete · Extra practice'):state.sessions.daily?
      'Continue · '+state.sessions.daily.results.length+' of 3 answered':
      tip.startsWith('Revisit')?tip:'Answer 3 short questions';
    task('daily','Daily three',dailyText,done,!done,()=>{
      if(state.sessions.daily)return start('daily');
      if(done){
        const rows=recapRows(today);
        if(rows)return recap(rows,'Today');
        return start('extra');
      }
      start('daily');
    });
    task('card','One flashcard',card.done?'Complete · Revisit card':'Recall · '+cardTopic(card.id).name,
      card.done,done&&!card.done,startGoalCard);
    if(count===2)button(copy,'goal-extra',label+' →',()=>today===day()?start(action):home());
  }
  function home(){
    clear();session=null;homeworkOpen=false;
    const today=day(),done=state.days.includes(today);
    renderedDay=today;
    const rows=reviewRows(),due=dueNow();
    const planToday=bannerAction(today,done,due);
    reset.hidden=!!profiles.cloud||!state.days.length&&!Object.keys(state.tries).length&&!Object.keys(state.sessions).length&&
      !Object.keys(state.cards).length&&!rows.length&&!state.followUps&&!state.hwRetry;
    const heading=add(app,'div','intro');
    add(heading,'span','eyebrow','9618 Computer Science  /  Chapter 1');
    add(heading,'h1','','Information representation');
    goals(today,done,planToday);
    homeworkEntry();
    const week=add(app,'section','week');
    const text=add(week,'div');
    const first=today-6;
    const total=state.days.filter(d=>d>=first&&d<=today).length;
    add(text,'strong','','Last 7 days');
    add(text,'span','',total+' of 7 days');
    const days=add(week,'div','days');
    for(let d=first;d<=today;d++){
      const checked=state.days.includes(d);
      const rows=checked&&recapRows(d);
      const date=new Date(d*86400000);
      const label=date.toLocaleDateString('en-GB',{weekday:'short',timeZone:'UTC'});
      const full=date.toLocaleDateString('en-GB',{weekday:'short',day:'numeric',month:'short',timeZone:'UTC'});
      const cell=rows?button(days,'','',()=>recap(rows,full)):add(days,'div');
      if(rows){
        cell.setAttribute('aria-haspopup','dialog');
        cell.title='See questions and solutions';
      }
      if(checked)cell.classList.add('checked');
      if(d===today){cell.classList.add('today');cell.setAttribute('aria-current','date');}
      add(cell,'span','',label);
      const dateMark=add(cell,'strong','',checked?'':date.getUTCDate());
      if(checked)lineIcon(dateMark,'check');
      cell.setAttribute('aria-label',full+(d===today?', today':'')+(checked?', complete':'')+(rows?', see solutions':''));
    }
    const plan=cardPlan(today);
    const head=add(app,'div','head');
    const choices=add(head,'div','tabs');
    for(const [id,name] of [['skills','Practice'],['cards','Flashcards'],['mistakes','Mistakes']]){
      const b=button(choices,'',name,()=>{
        const y=window.scrollY;openTab(id);home();
        app.querySelector('.tabs [aria-pressed=true]').focus({preventScroll:true});
        window.scrollTo(0,y);
        // On short screens keep the selected tab and its first result together.
        const list=app.querySelector('.head');
        const room=window.innerHeight-list.getBoundingClientRect().bottom;
        if(room<180)list.scrollIntoView({block:'start',behavior:matchMedia('(prefers-reduced-motion:reduce)').matches?'instant':'smooth'});
      });
      b.setAttribute('aria-pressed',mode===id);
      if(id==='cards'&&(plan.ready.length||state.sessions.cardReview)){
        b.classList.add('has-cards');
        b.setAttribute('aria-label','Flashcards · Review available');
      }
    }
    if(mode==='mistakes'){
      const work=homeworkIssues(),cards=missedCards();
      const book=window.GuestRecall.book(state,today);
      const n=book.filter(r=>r.status!=='kept'&&!r.corrected).length+work.filter(needsWork).length+cards.filter(id=>!state.cards[id]).length;
      add(head,'span','total',n+' to revisit');
      showMistakes(book,work,cards);return;
    }
    const n=topics.reduce((a,_,i)=>a+count(mode==='skills'?'passed':'cards',i),0);
    add(head,'span','total',n+' / 24 '+(mode==='skills'?'passed':'recalled'));
    if(mode==='cards')return decks(plan);
    add(app,'p','exercise-intro','Type an answer for instant feedback. Missed skills go to Mistakes.');
    const grid=add(app,'section','grid');
    topics.forEach((topic,i)=>{
      const k='skills-'+i;
      const b=button(grid,'unit','',()=>start(k,i));
      const score=count('passed',i);
      const size=topic.skills.length;
      const num=add(b,'span','number',score===size?'':String(i+1).padStart(2,'0'));
      if(score===size){num.classList.add('done');lineIcon(num,'check');}
      const detail=add(b,'span','detail');
      add(detail,'strong','',topic.name);
      const row=add(detail,'span','sub');
      const line=add(row,'span','line');
      for(let j=0;j<size;j++)add(line,'i',state.passed[4*i+j]?'ok':'');
      add(row,'span','',state.sessions[k]?'Resume':score+' / '+size);
      add(b,'span','arrow','›').setAttribute('aria-hidden','true');
    });
  }
  const info=id=>topics[Math.floor(id/4)];
  const skillFor=id=>Number.isInteger(id)?info(id)?.skills[id%4]:followSkills.get(id);
  const reviewRows=()=>window.GuestRecall.queue(state,day());
  const reviewFor=id=>(followSkills.has(id)?followRows():reviewRows()).find(r=>r.id===id);
  const dueNow=()=>followRows().concat(reviewRows()).filter(r=>r.status==='due');
  // A transfer replaces one review slot. Its coarser practice skill must
  // not appear again in the same round, even with a full review queue.
  function dueSet(rows,limit){
    const work=rows.find(r=>followSkills.has(r.id));
    const regular=rows.filter(r=>Number.isInteger(r.id)&&r.id!==work?.skill).map(r=>r.id);
    return {work,regular,due:work?[work.id,...regular.slice(0,limit-1)]:regular.slice(0,limit)};
  }
  function when(d){
    if(d===null)return '3 reviews passed';
    if(d<=day())return 'Due today';
    if(d===day()+1)return 'Tomorrow';
    return new Date(d*86400000).toLocaleDateString('en-GB',{day:'numeric',month:'short',timeZone:'UTC'});
  }
  function skillPlan(today,extra,ready=dueNow()){
    // Retain one rotating slot for breadth, even with a backlog. Prefer the
    // oldest reviews and do not repeat a skill inside a three-question round.
    const rows=reviewRows();
    const {work,regular,due}=dueSet(extra?ready.filter(r=>Number.isInteger(r.id)):ready,extra?0:2);
    const offset=extra?1+(state.tries.bonus||0):0;
    const ids=due.slice();
    const cycle=Array.from({length:24},(_,n)=>((today+offset)*3+n)*7%24);
    const active=new Set(rows.filter(r=>r.status!=='kept').map(r=>r.id));
    // If every skill is already in the book, use waiting skills first.
    const pool=[...cycle.filter(id=>!active.has(id)),...cycle.filter(id=>!regular.includes(id)),...regular];
    for(const id of pool){
      if(ids.length===3)break;
      if(id!==work?.skill&&!ids.includes(id)){
        ids.push(id);
        if(!extra&&regular.includes(id))due.push(id);
      }
    }
    return {ids,due};
  }
  function rebuildSession(key,ids,title,scheduled=[],cards=false,optional=false,variants){
    slot=key;
    session=state.sessions[slot]={day:day(),ids,cards,pos:0,results:[],title,scheduled,optional};
    if(variants)session.variants=variants;
    save();show();
  }
  function start(key,i){
    const today=day();
    if(state.sessions[key]){
      session=state.sessions[key];slot=key;
      if(key!=='daily'||session.day===today){show();return;}
      delete state.sessions.daily;
    }
    if(key==='daily'||key==='extra'){
      const extra=key==='extra';
      const {ids,due}=skillPlan(today,extra);
      rebuildSession(key,ids,extra?'Extra practice':'Daily three',due,false,extra);return;
    }
    if(key==='scheduled'){
      const {due:ids}=dueSet(dueNow(),3);
      if(ids.length)rebuildSession(key,ids,'Mistake review',ids);
      else home();
      return;
    }
    const cards=key.startsWith('cards');
    const ids=topics[i][cards?'cards':'skills'].map((_,n)=>(cards?10:4)*i+n);
    rebuildSession(key,ids,topics[i].name,[],cards);
  }
  function showMistakes(rows,work,cards){
    const wrap=add(app,'section','mistakes');
    wrap.setAttribute('aria-label','Mistake reviews');
    personalIssues(wrap,work,cards);
    if(!rows.length){
      if(work.length||cards.length)return;
      const empty=add(wrap,'div','empty-book');
      art(empty,'sprout');
      add(empty,'strong','','No mistakes to review');
      add(empty,'p','','Missed homework, daily and practice questions appear here, along with cards you rate Again.');
      return;
    }
    const header=add(wrap,'div','book-intro');
    add(header,'h2','','Daily three & practice');
    add(header,'p','','Scheduled reviews use fresh questions after 1, 3 and 7 days. Retrying an original question keeps the schedule unchanged.');
    const groups={due:'Ready now',waiting:'Coming up',extra:'Extra practice',kept:'Reviewed three times'};
    for(const [status,title] of Object.entries(groups)){
      const items=rows.filter(r=>r.status===status);
      if(!items.length)continue;
      add(wrap,'h3','book-title',title);
      for(const r of items){
        const skill=skillFor(r.id);
        const misses=(state.skillMisses?.[r.id]||[]).filter(m=>skill.items[m?.index]);
        // Bring across a known original miss from a pre-profile session.
        const source=state.reviews?.[r.id]?.sourceItem;
        if(skill.items[source]&&!misses.some(m=>m.index===source))misses.push({index:source});
        const row=add(wrap,'article','mistake');
        row.dataset.skill=r.id;
        const line=add(row,'div','book-line');
        const copy=add(line,'div');
        add(copy,'strong','',skill.name);
        const origin=misses.reduce((bits,m)=>bits|m.via,0);
        const labels=['Daily three','Practice','Extra practice'].filter((_,i)=>origin&(1<<i));
        if(labels.length)add(copy,'span','book-origin',labels.join(' · '));
        const timing=status==='extra'?(r.corrected?'Corrected':'Unscheduled'):
          when(r.due)+(r.due===null?'':' · '+r.stage+' / 3 passed');
        const next=add(copy,'span','book-date',timing);
        if(status==='due')next.classList.add('ready');
        const b=button(line,'small-btn',status==='due'?'Review':'Practise',()=>{
          const scheduled=status==='due';
          if(scheduled&&!dueNow().some(x=>x.id===r.id)){home();return;}
          rebuildSession('single',[r.id],scheduled?'Mistake review':'Extra practice',scheduled?[r.id]:[],false,!scheduled);
        });
        b.setAttribute('aria-label',b.textContent+' · '+skill.name);
        if(misses.length)missedExamples(row,r.id,misses);
      }
    }
  }
  function missedExamples(row,id,misses,label){
    const reveal=add(row,'details');
    const count=misses.length;
    add(reveal,'summary','',label||(count===1?'Missed question':count+' missed questions'));
    for(const m of misses){
      const old=skillFor(id).items[m.index],example=add(reveal,'section','original-miss');
      terms(add(example,'p'),old.prompt);
      const actions=add(example,'div','book-line');
      button(actions,'small-btn',m.corrected?'Retry · Corrected':'Retry this question',()=>{
        rebuildSession('single',[id],'Retry',[],false,true,{[id]:m.index});
      });
      const solution=add(example,'details');
      add(solution,'summary','','Show solution');
      add(solution,'strong','',old.answer);
      terms(add(solution,'p','solution'),old.explanation);
    }
  }
  function returnToBook(id){
    openTab('mistakes');home();
    const b=app.querySelector('.mistake[data-skill="'+id+'"] button');
    const group=b?.closest('.book-group');
    if(group)group.open=true;
    if(b){b.focus({preventScroll:true});b.closest('article').scrollIntoView({block:'center'});}
  }
  function bannerAction(today,done,due){
    const s=state.sessions;
    for(const p of Object.values(s)){
      if(p?.title==='Review'&&!p.cards&&p.optional===undefined)p.optional=true;
    }
    if(s.daily&&s.daily.day!==today)delete s.daily;
    // Before this release a second round reused the daily slot.
    if(done&&s.daily&&s.daily.results.length<s.daily.ids.length&&!s.extra){
      s.extra=s.daily;s.extra.title='Extra practice';s.extra.optional=true;delete s.daily;
    }
    if(s.scheduled&&s.scheduled.day!==today)delete s.scheduled;
    if(s.review&&s.review.day!==today)delete s.review;
    if(s.extra&&s.extra.day!==today)delete s.extra;
    const paused=s.daily?'daily':!done?null:s.scheduled?'scheduled':s.review?'review':s.extra?'extra':null;
    if(paused){
      const p=s[paused];
      return ['Continue '+p.title.toLowerCase(),p.results.length+' of '+p.ids.length+' answered','Resume',paused];
    }
    if(!done){
      const plan=skillPlan(today,false,due),count=plan.due.length;
      if(followSkills.has(plan.ids[0]))return ['Daily three','Revisit homework Q'+skillFor(plan.ids[0]).number+' with new numbers.','Start daily three','daily'];
      const note=count?['','One review','Two reviews','Three reviews'][count]+' in this set. First up · '+skillFor(due[0].id).name:
        'Three short questions to refresh your memory.';
      return ['Daily three',note,'Start daily three','daily'];
    }
    if(due.length)return ['Daily three complete',due.length+(due.length===1?' review is':' reviews are')+' ready when you are.','Review mistakes','scheduled'];
    const upcoming=followRows().concat(reviewRows()).filter(r=>r.status==='waiting').sort((a,b)=>a.due-b.due)[0];
    return ['Daily three complete',upcoming?'Next review · '+when(upcoming.due)+' · '+skillFor(upcoming.id).name:'Try a topic or come back tomorrow.','Extra practice','extra'];
  }
  function show(){
    clear();reset.hidden=true;
    const panel=add(app,'section','lesson');
    const top=add(panel,'div','session');
    const fromBook=slot==='cardMistake'||slot==='single';
    const fromDeck=(session.cards&&slot!=='cardGoal')||slot==='apply';
    button(top,'exit',fromBook?'‹ Mistakes':fromDeck?'‹ Flashcards':'‹ Home',fromBook?backToMistakes:fromDeck?backToDeck:home);
    add(top,'strong','',session.cards?(slot==='cardReview'?'Card review':'Recall') :session.title);
    const {ids,pos,cards,results}=session;
    add(top,'span','',(pos+Number(pos<ids.length))+' / '+ids.length);
    const progress=add(panel,'progress');progress.max=ids.length;progress.value=results.length;
    progress.setAttribute('aria-label','Answered');
    if(pos===ids.length){finish(panel);return;}
    const id=ids[pos];
    if(cards)return flashcard(panel,id);
    const skill=skillFor(id),follow=followSkills.has(id);
    const current=reviewFor(id);
    const scheduled=session.scheduled?.includes(id)&&current?.status==='due'&&
      (!follow||session.item===undefined||session.item===current.index);
    if(results.length===pos&&(slot==='single'||slot==='scheduled')&&session.scheduled?.includes(id)&&!scheduled){
      delete state.sessions[slot];save();returnToBook(id);return;
    }
    const question=add(panel,'article','question');
    add(question,'div','eyebrow',skill.name);
    if(session.item===undefined&&session.variants?.[id]!==undefined)session.item=session.variants[id];
    if(follow&&session.item===undefined){
      session.item=current.index;
      session.variants??={};
      session.variants[id]=session.item;
      save();
    }
    if(!Number.isSafeInteger(session.item)||!skill.items[session.item]){
      const size=skill.items.length;
      session.item=window.GuestRecall.pick(state,id,day(),size);
      // Optional work never advances recall. Rotate past the most recently
      // answered example as well as the source and last scheduled examples.
      const r=state.reviews?.[id];
      const skip=[state.recent[id],r?.sourceItem,r?.lastItem];
      if(size>skip.length){
        while(skip.includes(session.item))session.item=(session.item+1)%size;
      }
      save();
    }
    const index=session.item;
    const item=skill.items[index];
    terms(add(question,'h2'),item.prompt);
    function feedback(){
      const right=results[pos],block=add(question,'div','feedback '+(right?'yes':'no'));
      add(block,'strong','',right?'Correct':'The answer is '+item.answer+(item.format==='denary'&&item.unit&&item.unit!=='denary'?' '+item.unit:''));
      terms(add(block,'p'),item.explanation);
      const existing=reviewFor(id);
      if(existing){
        const note=session.optional?'Extra practice · Schedule unchanged':existing.due===null?'3 reviews passed':
          existing.status==='due'?'Your scheduled review is still due.':'Next review · '+when(existing.due);
        add(block,'small','review-note',note+(follow?' · Homework unchanged':''));
      }
      const b=button(question,'primary',slot==='single'?'Back to mistakes':slot==='apply'?'Back to flashcards':pos===ids.length-1?'See results':'Continue',advance);
      b.focus();
    }
    if(results.length>pos){feedback();return;}
    if(follow)add(question,'span','review-context',scheduled?'New question · Your submission stays unchanged':'Practice only · Schedule unchanged');
    else if(scheduled)add(question,'span','review-context','Scheduled review · Try from memory');
    else if(session.optional)add(question,'span','review-context','Extra practice · Schedule unchanged');
    const form=add(question,'form');
    const field=add(form,'label','field');
    const a=add(field,'input');a.name='answer';a.maxLength=32;
    a.autocomplete='off';a.setAttribute('autocorrect','off');a.autocapitalize='off';a.spellcheck=false;
    a.setAttribute('aria-label','Your answer');
    a.placeholder='Your answer';
    if(item.format==='binary')a.inputMode='numeric';
    if(item.unit)add(field,'span','',item.unit);
    const msg=add(form,'p','error');msg.setAttribute('role','alert');
    const hint=add(form,'details');add(hint,'summary','','Hint');terms(add(hint,'p'),item.hint);
    add(form,'button','primary','Check answer').type='submit';
    form.onsubmit=e=>{
      e.preventDefault();
      if(!form.isConnected)return;
      let correct;
      try{correct=check(item,a.value);}
      catch(e){msg.textContent=e.message;a.focus();return;}
      const today=day();
      if(slot==='daily'&&session.day!==today){
        msg.textContent='A new day has started. Open today’s three to check in.';
        button(msg,'exit','Start today’s three',()=>{delete state.sessions.daily;save();start('daily');});
        return;
      }
      if(follow){
        if(!window.GuestFollowUp.record(state,id,index,today,correct,!!scheduled)){
          msg.textContent='This review has changed. Return home to see the current plan.';return;
        }
      }else{
        if(scheduled&&reviewFor(id)?.status!=='due'){home();return;}
        state.recent[id]=index;
        state.tries[id]=(state.tries[id]||0)+1;
        window.GuestRecall.remember(state,id,index,correct,slot==='daily'?1:session.optional?4:2);
        if(!session.optional){
          window.GuestRecall.record(state,id,index,today,correct,!!scheduled);
          if(correct)state.passed[id]=true;
        }
      }
      if(slot==='daily'){
        session.history??=[];
        session.history[pos]={id,index,correct,scheduled:!!scheduled};
      }
      results.push(correct);
      if(results.length===ids.length){
        if(slot==='daily'&&!state.days.includes(today)){
          state.days=[...state.days,today].slice(-90);
          trimRecaps();
          if(session.history.filter(Boolean).length===3)state.logs[today]=session.history;
        }
        if(slot==='extra')state.tries.bonus=(state.tries.bonus||0)+1;
      }
      save();form.remove();feedback();
    };
    if(matchMedia('(pointer:fine)').matches)a.focus({preventScroll:true});
  }
  function advance(){
    if(slot==='apply'){
      delete state.sessions.apply;save();backToDeck();return;
    }
    if(slot==='single'){
      const id=session.ids[0];delete state.sessions.single;save();returnToBook(id);return;
    }
    session.pos++;delete session.item;save();show();
  }
  function finish(panel){
    const {ids,results,cards}=session;
    const missed=ids.filter((_,i)=>!results[i]);
    delete state.sessions[slot];save();
    const end=add(panel,'article','end');art(end,missed.length?'sprout':'summit');
    if(slot==='cardGoal'){
      const done=state.days.includes(day());
      add(end,'h2','',done?'Both goals complete!':'Flashcard complete');
      add(end,'p','',(done?'2 / 2':'1 / 2')+' goals · '+(missed.length?'Try this card again tomorrow.':'You recalled the idea.'));
      if(!done)button(end,'primary',state.sessions.daily?'Resume daily three':'Start daily three',()=>start('daily'));
      button(end,done?'primary':'exit','Back to today',home);
      return;
    }
    if(cards)return cardFinish(end,ids,missed);
    add(end,'h2','',slot==='daily'&&todayCard(day()).done?'Both goals complete!':missed.length?'Round complete':'All correct');
    add(end,'p','',ids.length-missed.length+' of '+ids.length+' correct'+
      (slot==='daily'?' · Checked in today':session.optional?' · Schedule unchanged':''));
    const activity=slot==='daily'?'daily':'practice';
    const ratingId=Array.from(crypto.getRandomValues(new Uint8Array(16)),n=>n.toString(16).padStart(2,'0')).join('');
    window.RoundRating.mount(end,{activity,cloud:!!window.ClassCloud,submit:async(stars,comment)=>{
      if(window.ClassCloud)return window.ClassCloud.rate(ratingId,activity,stars,comment);
      const original=state.ratings||[];
      const date=new Date(day()*86400000).toISOString().slice(0,10);
      state.ratings=[...original,{id:ratingId,activity,day:date,stars,comment}].slice(-60);
      if(!save()){state.ratings=original;throw Error();}
    }});
    if(session.optional&&!cards){
      button(end,'primary','Back to practice',home);return;
    }
    if(!cards&&!session.optional&&missed.length){
      const follow=add(end,'div','end-reviews');
      for(const id of missed){
        const item=reviewFor(id);
        if(!item)continue;
        const row=add(follow,'div');
        add(row,'strong','',skillFor(id).name);
        add(row,'span','',when(item.due));
      }
    }
    if(slot==='daily'&&!todayCard(day()).done){
      button(end,'primary','Next · One flashcard',startGoalCard);
      button(end,'exit','Back to today',home);
      return;
    }
    if(missed.length)button(end,'primary','Practise '+missed.length+' now',()=>{
      const k=slot==='daily'||slot==='scheduled'||slot==='extra'?'review':slot;
      rebuildSession(k,missed,'Review',[],false,true,session.variants);
    });
    button(end,missed.length?'exit':'primary','Back to practice',home);
  }
  function check(q,raw){
    let v=raw.normalize('NFKC').replaceAll('−','-').trim();
    if(q.format==='letter'){
      if(!/^[a-zA-Z]$/.test(v))throw Error('Enter one letter using the correct case.');
      return v===q.answer;
    }
    if(['binary','hex'].includes(q.format)){
      const bin=q.format==='binary';
      const valid=bin?/^(?:0b)?[01](?: *[01])*$/i:/^(?:0x)?[0-9a-f]+$/i;
      const digits=v.replace(bin?/^0b/i:/^0x/i,'').replaceAll(' ','');
      if(!valid.test(v)||digits.length!==q.answer.length)throw Error('Enter '+q.answer.length+' '+(bin?'binary':'hexadecimal')+' digits, including any leading zeros.');
      return digits.toUpperCase()===q.answer;
    }
    if(q.unit==='%')v=v.replace(/ *%$/,'');
    if(!/^[+-]?(?:[0-9]+|[0-9]{1,3}(?:,[0-9]{3})+|[0-9]{1,3}(?: [0-9]{3})+)(?:\.0+)?$/.test(v))throw Error('Enter a whole number without units.');
    return Number(v.replace(/[ ,]/g,''))===Number(q.answer);
  }
  async function init(){
    try{
      const offline=document.getElementById('offline-bank');
      if(offline)topics=JSON.parse(offline.textContent).topics;
      else{
        const res=await fetch('/bank.json',{cache:'no-cache'});
        if(!res.ok)throw Error();
        topics=(await res.json()).topics;
      }
      const local=window.LocalProfiles;
      persistent=local.open(key);
      if(window.ClassCloud){
        profiles=await window.CloudProgress.open(local,fresh);
        if(profiles.cloud){
          persistent=true;
          storage.textContent='Student account · Sign out on shared devices';
        }
      }else{
        const exportButton=document.createElement('button');
        exportButton.type='button';exportButton.textContent='Download feedback';
        exportButton.onclick=()=>{
          if(!state.ratings?.length){profiles.alert('No session ratings saved for this profile.');return;}
          const url=URL.createObjectURL(new Blob([JSON.stringify({format:'cs-learning-feedback-v1',ratings:state.ratings})],{type:'application/json'}));
          const a=add(document.body,'a');a.href=url;a.download='CS-feedback.json';a.click();a.remove();
          setTimeout(()=>URL.revokeObjectURL(url),60000);
        };
        document.querySelector('#profiles').append(exportButton);
      }
      if(!persistent)storage.textContent='Practice only · No local storage';
      read();route();
    }catch{
      topics=null;clear();add(app,'p','loading','Could not open practice. Check your connection.');
      button(app,'primary','Retry',()=>location.reload());
      if(window.ClassCloud?.code)button(app,'exit','Sign out',()=>{window.ClassCloud.logout();location.reload();});
    }
  }
  function route(){
    if(!topics)return;
    if(location.hash==='#homework'){openHomework();return;}
    if(location.hash==='#notes'){
      if(!app.querySelector('.loading'))return;
      home();return;
    }
    mode=location.hash==='#flashcards'?'cards':location.hash==='#mistakes'?'mistakes':'skills';
    home();
    if(mode==='mistakes')revealBook();
    if(mode==='cards')app.querySelector('.head')?.scrollIntoView({block:'start'});
  }
  window.addEventListener('hashchange',e=>{
    // The single-file handout toggles Notes with a CSS fragment. Keep its
    // unfinished question when returning from that overlay.
    if(e.oldURL&&new URL(e.oldURL).hash==='#notes'&&!location.hash)return;
    route();
  });
  window.addEventListener('pageshow',e=>{
    if(e.persisted&&topics&&persistent)location.reload();
  });
  window.addEventListener('storage',e=>{
    if(!topics||!persistent||!profiles.stale(e))return;
    if(session||homeworkOpen){profiles.conflict();return;}
    document.querySelector('.recap[open]')?.close();
    state=fresh();read();home();
  });
  document.addEventListener('visibilitychange',()=>{
    if(topics&&!document.hidden&&!session&&!homeworkOpen&&renderedDay!==day())home();
  });
  init();
})();
