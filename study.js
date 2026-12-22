'use strict';
// Standalone, ungraded revision. Only item IDs, attempts and ratings stay here.
(()=>{
  const app=document.querySelector('#app'),storage=document.querySelector('#storage');
  const reset=document.querySelector('#clear'),confirm=document.querySelector('#confirm');
  if('scrollRestoration' in history)history.scrollRestoration='manual';
  const key='cs-guest-ch1-v1:'+new URL('./',location.href).pathname;
  const fresh=()=>({days:[],passed:{},cards:{},tries:{},sessions:{},reviews:{},recent:{},logs:{}});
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
    const img=add(host,'img');img.alt='';img.src=window.GuestArt?.[file]||'./'+file+'.svg';return img;
  }
  function count(k,i){
    const cards=k==='cards';
    return topics[i][cards?'cards':'skills'].filter((_,j)=>state[k][(cards?10:4)*i+j]).length;
  }
  function localOnly(){
    persistent=false;storage.textContent='Private practice · Progress lasts until you leave';
  }
  function save(){
    if(!persistent)return;
    try{localStorage.setItem(key,JSON.stringify(state));}
    catch{localOnly();}
  }
  function clear(){
    app.replaceChildren();app.focus({preventScroll:true});window.scrollTo(0,0);
  }
  function read(){
    try{
      const data=JSON.parse(localStorage.getItem(key));
      if(data&&Array.isArray(data.days)&&['passed','cards','tries','sessions'].every(k=>data[k]&&typeof data[k]==='object'&&!Array.isArray(data[k]))){
        state=data;
        if(!state.recent||typeof state.recent!=='object')state.recent={};
        if(!state.logs||typeof state.logs!=='object')state.logs={};
        trimRecaps();
      }
    }catch{localOnly();}
  }
  reset.onclick=()=>confirm.showModal();
  confirm.onclose=()=>{
    if(confirm.returnValue==='reset'){
      state=fresh();save();home();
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
      if(!Number.isInteger(r?.id)||r.id<0||r.id>23||!Number.isInteger(r.index)||typeof r.correct!=='boolean')return null;
      const skill=skillFor(r.id),item=skill.items[r.index];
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
      if(scheduled)add(detail,'small','scheduled-label','Scheduled review');
      add(detail,'p','',item.prompt);
      add(detail,'p','worked',item.explanation);
      detail.open=i===Math.max(0,firstMiss);
    });
    dlg.onclose=()=>dlg.remove();
    dlg.showModal();
  }
  function home(){
    clear();session=null;
    const today=day(),done=state.days.includes(today);
    renderedDay=today;
    const rows=reviewRows(),due=rows.filter(r=>r.status==='due');
    const [headline,tip,label,action]=bannerAction(today,done,due);
    reset.hidden=!state.days.length&&!Object.keys(state.tries).length&&!Object.keys(state.sessions).length&&!Object.keys(state.cards).length&&!rows.length;
    const heading=add(app,'div','intro');
    add(heading,'span','eyebrow','9618 Computer Science  /  Chapter 1');
    add(heading,'h1','','Information representation');
    const banner=add(app,'section','banner');
    art(banner,'meadow');
    const copy=add(banner,'div','copy');
    add(copy,'h2','',headline);
    add(copy,'p','',tip);
    button(copy,'primary',label,()=>today===day()?start(action):home());
    const week=add(app,'section','week');
    const text=add(week,'div');
    const monday=today-(today+3)%7;
    const total=state.days.filter(d=>d>=monday&&d<=today).length;
    add(text,'strong','','This week');
    add(text,'span','',total+' of 7 days');
    const days=add(week,'div','days');
    for(let d=monday;d<monday+7;d++){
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
      add(cell,'strong','',checked?'✓':date.getUTCDate());
      cell.setAttribute('aria-label',full+(d===today?', today':'')+(checked?', complete':'')+(rows?', see solutions':''));
    }
    const head=add(app,'div','head');
    const choices=add(head,'div','tabs');
    for(const [id,name] of [['skills','Practice'],['cards','Flashcards'],['mistakes','Mistakes']]){
      const b=button(choices,'',name,()=>{
        const y=window.scrollY;mode=id;home();
        app.querySelector('.tabs [aria-pressed=true]').focus({preventScroll:true});
        window.scrollTo(0,y);
      });
      b.setAttribute('aria-pressed',mode===id);
    }
    if(mode==='mistakes'){
      add(head,'span','total',due.length?due.length+' due':rows.length+(rows.length===1?' skill':' skills'));
      showMistakes(rows);return;
    }
    const n=topics.reduce((a,_,i)=>a+count(mode==='skills'?'passed':'cards',i),0);
    add(head,'span','total',n+' / 24 '+(mode==='skills'?'passed':'known'));
    const grid=add(app,'section','grid');
    topics.forEach((topic,i)=>{
      const k=mode+'-'+i;
      const b=button(grid,'unit','',()=>start(k,i));
      const score=count(mode==='skills'?'passed':'cards',i);
      const size=topic[mode].length;
      const num=add(b,'span','number',score===size?'✓':String(i+1).padStart(2,'0'));
      if(score===size)num.classList.add('done');
      const detail=add(b,'span','detail');
      add(detail,'strong','',topic.name);
      const row=add(detail,'span','sub');
      const line=add(row,'span','line');
      for(let j=0;j<size;j++)add(line,'i',state[mode==='skills'?'passed':'cards'][(mode==='skills'?4:10)*i+j]?'ok':'');
      add(row,'span','',state.sessions[k]?'Resume':score+' / '+size);
      add(b,'span','arrow','›').setAttribute('aria-hidden','true');
    });
  }
  const info=id=>topics[Math.floor(id/4)];
  const skillFor=id=>info(id).skills[id%4];
  const reviewRows=()=>window.GuestRecall.queue(state,day());
  const dueNow=()=>reviewRows().filter(r=>r.status==='due');
  function when(d){
    if(d===null)return '3 reviews passed';
    if(d<=day())return 'Due today';
    if(d===day()+1)return 'Tomorrow';
    return new Date(d*86400000).toLocaleDateString('en-GB',{day:'numeric',month:'short',timeZone:'UTC'});
  }
  function skillPlan(today,extra){
    // Retain one rotating slot for breadth, even with a backlog. Prefer the
    // oldest reviews and do not repeat a skill inside a three-question round.
    const rows=reviewRows();
    const ready=rows.filter(r=>r.status==='due').map(r=>r.id);
    const due=extra?[]:ready.slice(0,2);
    const offset=extra?1+(state.tries.bonus||0):0;
    const ids=due.slice();
    const cycle=Array.from({length:24},(_,n)=>((today+offset)*3+n)*7%24);
    const active=new Set(rows.filter(r=>r.status!=='kept').map(r=>r.id));
    // If every skill is already in the book, use waiting skills first.
    const pool=[...cycle.filter(id=>!active.has(id)),...cycle.filter(id=>!ready.includes(id)),...ready];
    for(const id of pool){
      if(ids.length===3)break;
      if(!ids.includes(id)){
        ids.push(id);
        if(!extra&&ready.includes(id))due.push(id);
      }
    }
    return {ids,due};
  }
  function rebuildSession(key,ids,title,scheduled=[],cards=false,optional=false){
    slot=key;
    session=state.sessions[slot]={day:day(),ids,cards,pos:0,results:[],title,scheduled,optional};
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
      const ids=dueNow().slice(0,3).map(r=>r.id);
      if(ids.length)rebuildSession(key,ids,'Mistake review',ids);
      else home();
      return;
    }
    const cards=key.startsWith('cards');
    const ids=topics[i][cards?'cards':'skills'].map((_,n)=>(cards?10:4)*i+n);
    rebuildSession(key,ids,topics[i].name,[],cards);
  }
  function showMistakes(rows){
    const wrap=add(app,'section','mistakes');
    wrap.setAttribute('aria-label','Mistake reviews');
    if(!rows.length){
      const empty=add(wrap,'div','empty-book');
      art(empty,'sprout');
      add(empty,'strong','','No mistakes to review');
      add(empty,'p','','If you miss a practice question, a new one on the same skill will appear here tomorrow.');
      return;
    }
    const header=add(wrap,'div','book-intro');
    add(header,'h2','','Your review plan');
    add(header,'p','','Miss a skill and it returns the next day. After a correct review, the next gap grows to 3 days, then 7.');
    const groups={due:'Ready now',waiting:'Coming up',kept:'Reviewed three times'};
    for(const [status,title] of Object.entries(groups)){
      const items=rows.filter(r=>r.status===status);
      if(!items.length)continue;
      add(wrap,'h3','book-title',title);
      for(const r of items){
        const skill=skillFor(r.id),old=skill.items[r.lastItem];
        const row=add(wrap,'article','mistake');
        row.dataset.skill=r.id;
        const line=add(row,'div','book-line');
        const copy=add(line,'div');
        add(copy,'strong','',skill.name);
        const next=add(copy,'span','book-date',when(r.due)+(r.due===null?'':' · '+r.stage+' / 3 passed'));
        if(status==='due')next.classList.add('ready');
        const b=button(line,'small-btn',status==='due'?'Review':'Practise',()=>{
          const scheduled=status==='due';
          if(scheduled&&!dueNow().some(x=>x.id===r.id)){home();return;}
          rebuildSession('single',[r.id],scheduled?'Mistake review':'Extra practice',scheduled?[r.id]:[],false,!scheduled);
        });
        b.setAttribute('aria-label',b.textContent+' · '+skill.name);
        if(old){
          const reveal=add(row,'details');
          add(reveal,'summary','','Last question and solution');
          add(reveal,'p','',old.prompt);
          add(reveal,'p','solution',old.explanation);
        }
      }
    }
  }
  function returnToBook(id){
    mode='mistakes';home();
    const b=app.querySelector('.mistake[data-skill="'+id+'"] button');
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
      const count=skillPlan(today,false).due.length;
      const note=count?['','One review','Two reviews','Three reviews'][count]+' in this set. First up · '+skillFor(due[0].id).name:
        'Three short questions to refresh your memory.';
      return ['Daily three',note,'Start practice','daily'];
    }
    if(due.length)return ['Daily three complete',due.length+(due.length===1?' review is':' reviews are')+' ready when you are.','Review mistakes','scheduled'];
    const upcoming=reviewRows().find(r=>r.status==='waiting');
    return ['Daily three complete',upcoming?'Next review · '+when(upcoming.due)+' · '+skillFor(upcoming.id).name:'Try a topic or come back tomorrow.','Extra practice','extra'];
  }
  function show(){
    clear();reset.hidden=true;
    const panel=add(app,'section','lesson');
    const top=add(panel,'div','session');
    button(top,'exit','‹  Home',home);
    add(top,'strong','',session.title);
    const {ids,pos,cards,results}=session;
    add(top,'span','',(pos+Number(pos<ids.length))+' / '+ids.length);
    const progress=add(panel,'progress');progress.max=ids.length;progress.value=results.length;
    progress.setAttribute('aria-label','Answered');
    if(pos===ids.length){finish(panel);return;}
    const id=ids[pos],topic=cards?topics[Math.floor(id/10)]:info(id),skill=topic.skills[id%4];
    const scheduled=session.scheduled?.includes(id)&&dueNow().some(r=>r.id===id);
    if(!cards&&results.length===pos&&(slot==='single'||slot==='scheduled')&&session.scheduled?.includes(id)&&!scheduled){
      delete state.sessions[slot];save();returnToBook(id);return;
    }
    const question=add(panel,'article','question');
    add(question,'div','eyebrow',cards?'Flashcard  /  '+topic.name:skill.name);
    if(cards){
      const card=topic.cards[id%10];
      add(question,'h2','',card.front);
      const flip=button(question,'primary','Show answer',()=>{
        flip.remove();
        add(question,'p','worked',card.back);
        const row=add(question,'div','pair');
        for(const [right,text] of [[false,'Again'],[true,'Got it']]){
          const b=button(row,right?'primary':'secondary',text,()=>{
            session.results.push(right);state.cards[id]=right;advance();
          });
          if(!right)b.focus();
        }
      });
      return;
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
    add(question,'h2','',item.prompt);
    function feedback(){
      const right=results[pos],block=add(question,'div','feedback '+(right?'yes':'no'));
      add(block,'strong','',right?'Correct':'The answer is '+item.answer+(item.format==='denary'&&item.unit&&item.unit!=='denary'?' '+item.unit:''));
      add(block,'p','',item.explanation);
      const existing=reviewRows().find(r=>r.id===id);
      if(existing){
        const note=session.optional?'Extra practice · Schedule unchanged':existing.due===null?'3 reviews passed':
          existing.status==='due'?'Your scheduled review is still due.':'Next review · '+when(existing.due);
        add(block,'small','review-note',note);
      }
      const b=button(question,'primary',slot==='single'?'Back to mistakes':pos===ids.length-1?'See results':'Continue',advance);
      b.focus();
    }
    if(results.length>pos){feedback();return;}
    if(scheduled)add(question,'span','review-context','Scheduled review · Try from memory');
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
    const hint=add(form,'details');add(hint,'summary','','Hint');add(hint,'p','',item.hint);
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
      if(scheduled&&!dueNow().some(r=>r.id===id)){home();return;}
      if(slot==='daily'){
        session.history??=[];
        session.history[pos]={id,index,correct,scheduled:!!scheduled};
      }
      state.recent[id]=index;
      results.push(correct);state.tries[id]=(state.tries[id]||0)+1;
      if(!session.optional){
        window.GuestRecall.record(state,id,index,today,correct,!!scheduled);
        if(correct)state.passed[id]=true;
      }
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
    add(end,'h2','',missed.length?'Round complete':(cards?'All remembered':'All correct'));
    add(end,'p','',ids.length-missed.length+' of '+ids.length+(cards?' remembered':' correct')+
      (slot==='daily'?' · Checked in today':session.optional?' · Schedule unchanged':''));
    if(session.optional&&!cards){
      button(end,'primary','Back to practice',home);return;
    }
    if(!cards&&!session.optional&&missed.length){
      const follow=add(end,'div','end-reviews');
      for(const id of missed){
        const item=reviewRows().find(r=>r.id===id);
        if(!item)continue;
        const row=add(follow,'div');
        add(row,'strong','',skillFor(id).name);
        add(row,'span','',when(item.due));
      }
    }
    if(missed.length)button(end,'primary',cards?'Review '+missed.length+' missed':'Practise '+missed.length+' now',()=>{
      const k=slot==='daily'||slot==='scheduled'||slot==='extra'?'review':slot;
      rebuildSession(k,missed,'Review',[],cards,!cards);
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
        const res=await fetch('./bank.json',{cache:'no-cache'});
        if(!res.ok)throw Error();
        topics=(await res.json()).topics;
      }
      read();home();
    }catch{
      clear();add(app,'p','loading','Could not open practice.');
      button(app,'primary','Retry',init);
    }
  }
  // Refresh an open Home after midnight and discard stale activity on a
  // storage change in another tab before accepting a second answer.
  window.addEventListener('pageshow',e=>{
    if(e.persisted&&topics&&persistent){read();home();}
  });
  window.addEventListener('storage',e=>{
    if(!topics||!persistent||(e.key&&e.key!==key))return;
    document.querySelector('.recap[open]')?.close();
    state=fresh();read();home();
  });
  document.addEventListener('visibilitychange',()=>{
    if(topics&&!document.hidden&&!session&&renderedDay!==day())home();
  });
  init();
})();
