'use strict';
// Standalone, ungraded revision. Only item IDs, attempts and ratings stay here.
(()=>{
  const app=document.querySelector('#app'),storage=document.querySelector('#storage');
  const reset=document.querySelector('#clear'),confirm=document.querySelector('#confirm');
  const key='cs-guest-ch1-v1';
  const fresh=()=>({days:[],passed:{},cards:{},tries:{},sessions:{}});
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
    const img=add(host,'img');img.alt='';img.src='/'+file+'.svg';return img;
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
      if(data&&Array.isArray(data.days)&&['passed','cards','tries','sessions'].every(k=>data[k]&&typeof data[k]==='object'))state=data;
    }catch{localOnly();}
  }
  reset.onclick=()=>confirm.showModal();
  confirm.onclose=()=>{
    if(confirm.returnValue==='reset'){
      state=fresh();save();home();
    }
  };
  function home(){
    clear();session=null;
    const today=day(),done=state.days.includes(today);
    const last=state.sessions.daily;
    if(last&&last.day!==today)delete state.sessions.daily;
    const paused=state.sessions.review||state.sessions.daily;
    reset.hidden=!state.days.length&&!Object.keys(state.tries).length&&!Object.keys(state.sessions).length;
    const heading=add(app,'div','intro');
    add(heading,'span','eyebrow','9618 Computer Science  /  Chapter 1');
    add(heading,'h1','','Information representation');
    const banner=add(app,'section','banner');
    art(banner,'meadow');
    const copy=add(banner,'div','copy');
    add(copy,'h2','',paused?'Pick up where you left off':done?'Daily three complete':'Daily three');
    add(copy,'p','',paused?paused.pos+' of '+paused.ids.length+' finished':done?'Try a topic or come back tomorrow.':'Three short questions to refresh your memory.');
    button(copy,'primary',paused?'Continue practice':done?'Extra practice':'Start practice',()=>start(state.sessions.review?'review':'daily'));
    const week=add(app,'section','week');
    const text=add(week,'div');
    const monday=today-(today+3)%7;
    const total=state.days.filter(d=>d>=monday&&d<=today).length;
    add(text,'strong','','This week');
    add(text,'span','',total+' of 7 days');
    const days=add(week,'div','days');
    for(let d=monday;d<monday+7;d++){
      const checked=state.days.includes(d);
      const cell=add(days,'div',(checked?'checked ':'')+(d===today?'today':''));
      const date=new Date(d*86400000);
      const label=date.toLocaleDateString('en-GB',{weekday:'short',timeZone:'UTC'});
      add(cell,'span','',label);
      add(cell,'strong','',checked?'✓':date.getUTCDate());
      cell.setAttribute('aria-label',label+(d===today?', today':'')+(checked?', complete':''));
    }
    const head=add(app,'div','head');
    const n=topics.reduce((a,_,i)=>a+count(mode==='skills'?'passed':'cards',i),0);
    const choices=add(head,'div','tabs');
    for(const [id,name] of [['skills','Practice'],['cards','Flashcards']]){
      const b=button(choices,'',name,()=>{
        const y=window.scrollY;mode=id;home();
        app.querySelector('.tabs [aria-pressed=true]').focus({preventScroll:true});
        window.scrollTo(0,y);
      });
      b.setAttribute('aria-pressed',mode===id);
    }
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
  function start(key,i){
    slot=key;
    const today=day(),cards=key.startsWith('cards');
    if(key==='daily'&&state.sessions[key]?.day!==today)delete state.sessions[key];
    let ids;
    if(i==null){
      // Cycle through the 24 skills over eight days, mixing three topics each day.
      const offset=state.days.includes(today)?1+(state.tries.bonus||0):0;
      ids=[0,1,2].map(n=>((today+offset)*3+n)*7%24);
    }else ids=topics[i][cards?'cards':'skills'].map((_,n)=>(cards?10:4)*i+n);
    session=state.sessions[key]??={day:today,ids,cards,pos:0,results:[],title:i==null?'Daily three':topics[i].name};
    save();show();
  }
  const info=id=>topics[Math.floor(id/4)];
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
    const index=session.item??=((state.tries[id]||0)+id+session.day)%skill.items.length;
    const item=skill.items[index];
    add(question,'h2','',item.prompt);
    function feedback(){
      const right=results[pos],block=add(question,'div','feedback '+(right?'yes':'no'));
      add(block,'strong','',right?'Correct':'The answer is '+item.answer+(item.format==='denary'&&item.unit&&item.unit!=='denary'?' '+item.unit:''));
      add(block,'p','',item.explanation);
      const b=button(question,'primary',pos===ids.length-1?'See results':'Continue',advance);
      b.focus();
    }
    if(results.length>pos){feedback();return;}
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
      results.push(correct);state.tries[id]=(state.tries[id]||0)+1;
      if(correct)state.passed[id]=true;
      if(slot==='daily'&&results.length===ids.length){
        if(!state.days.includes(day()))state.days=[...state.days,day()].slice(-90);
        else state.tries.bonus=(state.tries.bonus||0)+1;
      }
      save();form.remove();feedback();
    };
    if(matchMedia('(pointer:fine)').matches)a.focus({preventScroll:true});
  }
  function advance(){
    session.pos++;delete session.item;save();show();
  }
  function finish(panel){
    const {ids,results,cards}=session;
    const missed=ids.filter((_,i)=>!results[i]);
    delete state.sessions[slot];save();
    const end=add(panel,'article','end');art(end,missed.length?'sprout':'summit');
    add(end,'h2','',missed.length?'Round complete':(cards?'All remembered':'All correct'));
    add(end,'p','',ids.length-missed.length+' of '+ids.length+(cards?' remembered':' correct')+(slot==='daily'?' · Checked in today':''));
    if(missed.length)button(end,'primary','Review '+missed.length+' missed',()=>{
      if(slot==='daily')slot='review';
      session=state.sessions[slot]={day:day(),ids:missed,cards,pos:0,results:[],title:'Review'};
      save();show();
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
      const res=await fetch('/bank.json',{cache:'no-cache'});
      if(!res.ok)throw Error();
      topics=(await res.json()).topics;
      read();home();
    }catch{
      clear();add(app,'p','loading','Could not open practice.');
      button(app,'primary','Retry',init);
    }
  }
  init();
})();
