'use strict';
// A focus block timer for the dashboard. The round logic and the generated
// background noise are adapted from lazy-guy/tomodoro (MIT, (c) 2022
// lazy-guy): its worker clock became a wall-clock deadline, and the palette
// follows this school's trail theme.
/* https://github.com/lazy-guy/tomodoro/blob/main/LICENSE.md
MIT License

Copyright (c) 2022 lazy-guy

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
*/
window.FocusBlock=(()=>{
  // The previous unscoped log cannot safely be attributed to a particular student.
  const LOG='cs-focus-tab-v2';
  const presets=[15,25,45], breakMinutes=5, radius=58, ringLength=2*Math.PI*radius;
  let owner='', cfg={minutes:25,sound:'off'}, sessions=[], profile=null;
  let mode='idle', pausedMode='focus', endAt=0, left=0, tick=0;
  let dock=null,toggle=null,panel=null,ringEl=null,timeEl=null,labelEl=null,primary=null,secondary=null,
    weekText=null,dotsEl=null,presetBtns=[],soundBtns=[];
  const el=id=>document.getElementById(id);
  const pad=n=>String(n).padStart(2,'0');
  const localDay=(d=new Date())=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
  // --- stored blocks -------------------------------------------------------
  function read(){
    sessions=[];
    cfg={minutes:25,sound:'off'};
    if(!profile||!owner||owner==='temporary')return; // No stable profile key.
    try{
      const saved=JSON.parse(sessionStorage.getItem(LOG)||'null');
      if(!saved)return;
      // An opener can copy sessionStorage into a new tab. Only a reload in
      // this tab may resume a clock, and only after login has resolved.
      const navigation=window.navigation?.activation?.navigationType||
        window.performance?.getEntriesByType?.('navigation')[0]?.type;
      if(saved.owner!==owner||navigation!=='reload'){
        sessionStorage.removeItem(LOG);return;
      }
      const log=saved.sessions;
      if(Array.isArray(log))sessions=log.filter(r=>r&&/^\d{4}-\d{2}-\d{2}$/.test(r.day)&&
        presets.includes(r.minutes)).slice(-400);
      if(presets.includes(saved.minutes))cfg.minutes=saved.minutes;
      if(['off','wind','rain'].includes(saved.sound))cfg.sound=saved.sound;
      return saved.timer;
    }catch{sessions=[];}
  }
  function save(){
    if(!profile||!owner||owner==='temporary'||owner!==activeOwner())return;
    try{
      const timer=mode==='idle'?null:{mode,pausedMode,endAt,left};
      sessionStorage.setItem(LOG,JSON.stringify({owner,...cfg,timer,sessions:sessions.slice(-400)}));
    }catch{
      // Never replay an older running timer if a replacement cannot be stored.
      try{sessionStorage.removeItem(LOG);}catch{}
    }
  }
  // --- sound ---------------------------------------------------------------
  // Noise is generated in the browser, so the page ships no audio files.
  let ac=null,noiseSrc=null,noiseGain=null,sweep=null;
  function audio(){
    if(!ac)ac=new (window.AudioContext||window.webkitAudioContext)();
    if(ac.state==='suspended')ac.resume().catch(()=>{});
    return ac;
  }
  function buildSource(kind){
    const c=audio(), size=Math.floor(c.sampleRate*3), buffer=c.createBuffer(1,size,c.sampleRate),
      data=buffer.getChannelData(0);
    for(let i=0;i<size;i++)data[i]=Math.random()*2-1;
    const src=c.createBufferSource(), gain=c.createGain();
    src.buffer=buffer;src.loop=true;gain.gain.value=0;
    if(kind==='wind'){
      const low=c.createBiquadFilter();
      low.type='lowpass';low.frequency.value=420;low.Q.value=.6;
      src.connect(low);low.connect(gain);
      sweep=c.createOscillator();
      const depth=c.createGain();
      sweep.frequency.value=.07;depth.gain.value=170;
      sweep.connect(depth);depth.connect(low.frequency);sweep.start();
    }else{
      const band=c.createBiquadFilter(), top=c.createBiquadFilter();
      band.type='bandpass';band.frequency.value=1400;band.Q.value=.55;
      top.type='lowpass';top.frequency.value=5200;
      src.connect(band);band.connect(top);top.connect(gain);
    }
    gain.connect(c.destination);
    return {src,gain};
  }
  function stopNoise(fade=1){
    if(!noiseSrc&&!noiseGain)return;
    const c=audio(), src=noiseSrc, gain=noiseGain, s=sweep;
    noiseSrc=null;noiseGain=null;sweep=null;
    try{
      gain.gain.cancelScheduledValues(c.currentTime);
      gain.gain.setValueAtTime(gain.gain.value,c.currentTime);
      gain.gain.linearRampToValueAtTime(0,c.currentTime+fade);
      src.stop(c.currentTime+fade);
      s?.stop(c.currentTime+fade);
    }catch{}
  }
  function startNoise(){
    if(cfg.sound==='off')return;
    stopNoise(.25);
    try{
      const c=audio(), built=buildSource(cfg.sound);
      noiseSrc=built.src;noiseGain=built.gain;
      built.src.start();
      built.gain.gain.setValueAtTime(0,c.currentTime);
      built.gain.gain.linearRampToValueAtTime(cfg.sound==='wind'?.16:.11,c.currentTime+1.2);
    }catch{stopNoise(0);} // An unavailable audio device must not break the clock.
  }
  function chime(){
    if(cfg.sound==='off')return;
    try{
      const c=audio();
      [[784,0],[1046,.16]].forEach(([hz,delay])=>{
        const osc=c.createOscillator(), gain=c.createGain(), at=c.currentTime+delay;
        osc.type='sine';osc.frequency.value=hz;
        gain.gain.setValueAtTime(.0001,at);
        gain.gain.exponentialRampToValueAtTime(.2,at+.02);
        gain.gain.exponentialRampToValueAtTime(.0001,at+.85);
        osc.connect(gain);gain.connect(c.destination);osc.start(at);osc.stop(at+.9);
      });
    }catch{}
  }
  // --- timer ---------------------------------------------------------------
  const onBreak=()=>mode==='break'||(mode==='paused'&&pausedMode==='break');
  const blockSeconds=()=>(onBreak()?breakMinutes:cfg.minutes)*60;
  function setPrimary(icon,text){
    primary.querySelector('span').textContent=text;
    primary.dataset.mode=icon;
  }
  function paint(){
    const total=blockSeconds(), ratio=mode==='idle'?0:Math.max(0,Math.min(1,1-left/total));
    ringEl.dataset.mode=mode;
    ringEl.querySelector('.fb-arc').style.strokeDashoffset=String(ringLength*(1-ratio));
    const secs=mode==='idle'?cfg.minutes*60:Math.max(0,Math.ceil(left));
    const text=pad(Math.floor(secs/60))+':'+pad(secs%60);
    timeEl.textContent=text;
    labelEl.textContent=mode==='paused'?'Paused':mode==='break'?'Break':mode==='done'?'Block done':'Focus block';
    const live=mode==='focus'||mode==='break';
    const noun=onBreak()?'break':'block';
    toggle.dataset.live=String(live||mode==='done');
    toggle.querySelector('.fb-clock').textContent=live?text:mode==='done'?'Done':mode==='paused'?'Paused':'Focus';
    toggle.setAttribute('aria-label',live?'Focus timer, '+noun+' running, '+text+' left':
      mode==='done'?'Focus block complete. Open the timer':mode==='paused'?'Focus timer paused. '+text+' left':'Open the focus block timer');
    if(mode==='paused')setPrimary('player-play','Resume '+noun);
    else if(live)setPrimary('player-pause','Pause '+noun);
    else if(mode==='done')setPrimary('player-play','Start a 5-min break');
    else setPrimary('player-play','Start block');
    const hideSecondary=mode!=='done'&&mode!=='paused'&&!onBreak();
    // Hiding the focused button drops keyboard focus to the body; hand
    // it to the primary action first (Reset/End break/Another block and
    // a break ending under a focused End break all land here).
    if(hideSecondary&&!secondary.hidden&&document.activeElement===secondary)
      primary.focus({preventScroll:true});
    secondary.hidden=hideSecondary;
    secondary.textContent=mode==='done'?'Another block':onBreak()?'End break':'Reset block';
    presetBtns.forEach(b=>{
      if((live||mode==='paused')&&!b.disabled&&document.activeElement===b)
        primary.focus({preventScroll:true});
      b.disabled=live||mode==='paused';
    });
    if(mode!=='done')dock.querySelector('.fb-status').textContent='';
  }
  function ticker(){
    if(mode!=='focus'&&mode!=='break')return;
    if(owner!==activeOwner()){sync();return;}
    const before=Math.ceil(left);
    left=Math.min(blockSeconds(),(endAt-Date.now())/1000);
    if(left<=0){finish();return;}
    if(before===Math.ceil(left))return;
    paint();
  }
  function run(){clearInterval(tick);tick=setInterval(ticker,250);}
  function restore(timer){
    mode='idle';pausedMode='focus';endAt=0;left=cfg.minutes*60;
    if(!timer)return;
    if(timer.mode==='done'){mode='done';left=0;return;}
    const phase=timer.mode==='paused'?timer.pausedMode:timer.mode;
    if(phase!=='focus'&&phase!=='break')return;
    const duration=(phase==='break'?breakMinutes:cfg.minutes)*60;
    if(timer.mode==='paused'){
      if(Number.isFinite(timer.left)&&timer.left>0&&timer.left<=duration){
        mode='paused';pausedMode=phase;left=timer.left;
      }
      return;
    }
    if(!Number.isSafeInteger(timer.endAt)||timer.endAt<=0||timer.endAt>Date.now()+duration*1000)return;
    // A reload is not a user gesture. No ambient sound, chime or modal.
    cfg.sound='off';
    mode=phase;endAt=timer.endAt;left=(endAt-Date.now())/1000;
    if(left<=0)finish();else run();
  }
  function start(){
    if(!owner||owner!==activeOwner()||!['idle','done'].includes(mode))return;
    mode='focus';endAt=Date.now()+cfg.minutes*60*1000;left=cfg.minutes*60;
    run();startNoise();paint();save();
  }
  function startBreak(){
    if(!owner||owner!==activeOwner()||mode!=='done')return;
    mode='break';endAt=Date.now()+breakMinutes*60*1000;left=breakMinutes*60;
    run();startNoise();paint();save();
  }
  function pause(){
    if(!owner||owner!==activeOwner())return;
    if(mode==='paused'){
      mode=pausedMode;endAt=Date.now()+Math.round(left*1000);run();startNoise();paint();save();return;
    }
    if(mode!=='focus'&&mode!=='break')return;
    left=Math.min(blockSeconds(),(endAt-Date.now())/1000);
    if(left<=0){finish();return;}
    clearInterval(tick);stopNoise();
    pausedMode=mode;mode='paused';endAt=0;
    paint();save();
  }
  function stop(){
    if(!dock)return;
    clearInterval(tick);stopNoise();
    mode='idle';endAt=0;left=cfg.minutes*60;
    paint();save();
  }
  function finish(){
    clearInterval(tick);stopNoise();
    if(mode==='break'){
      mode='idle';endAt=0;left=cfg.minutes*60;paint();save();return;
    }
    // A sleeping browser can wake up after midnight. Count the original
    // deadline and never open a modal over a student who is writing an answer.
    sessions.push({day:localDay(new Date(endAt)),minutes:cfg.minutes});
    const completedAt=endAt;
    if(sessions.length>400)sessions=sessions.slice(-400);
    chime();paintWeek();
    mode='done';endAt=0;left=0;
    save(); // Replace the deadline and append its single entry in the same write.
    window.LearningDashboard?.complete(owner,completedAt,cfg.minutes);
    dock.querySelector('.fb-status').textContent='Focus block complete. Take a five-minute break when ready.';
    paint();
  }
  // --- week strip ---------------------------------------------------------
  function paintWeek(){
    if(!weekText||!dotsEl)return;
    const days=[];
    for(let i=6;i>=0;i--){
      const date=new Date();
      date.setDate(date.getDate()-i);
      days.push(localDay(date));
    }
    const history=window.LearningDashboard?.focusWeek(owner);
    if(history)days.splice(0,days.length,...history.map(r=>r.date));
    const counts=history?history.map(r=>r.blocks):days.map(d=>sessions.filter(r=>r.day===d).length);
    const minutes=history?history.reduce((n,r)=>n+r.minutes,0):days.reduce((n,d)=>n+sessions.filter(r=>r.day===d)
      .reduce((m,r)=>m+r.minutes,0),0);
    dotsEl.replaceChildren();
    days.forEach((d,i)=>{
      const dot=document.createElement('span');
      dot.dataset.blocks=String(Math.min(4,counts[i]));
      dotsEl.append(dot);
    });
    const total=counts.reduce((a,b)=>a+b,0);
    weekText.textContent=total
      ?total+(total===1?' block · ':' blocks · ')+minutes+' min'
      :'No blocks yet';
    dotsEl.setAttribute('role','img');dotsEl.setAttribute('aria-label','Blocks in the last seven days: '+days
      .map((d,i)=>d.slice(5).replace('-','/')+' '+counts[i]).join(', '));
  }
  // --- shell --------------------------------------------------------------
  function openPanel(next){
    if(!panel||panel.open===next)return;
    if(next){
      sync();
      if(!owner||document.querySelector('dialog[open]'))return;
      ticker();paintWeek();
      panel.showModal();
    }else panel.close();
    toggle.setAttribute('aria-expanded',String(next));
  }
  function build(){
    dock=document.createElement('div');
    dock.id='fb-dock';
    dock.hidden=true;
    dock.innerHTML=`
      <dialog class="fb-panel" aria-labelledby="fb-heading">
        <div class="fb-head">
          <div>
            <h2 id="fb-heading">Focus block</h2>
            <p>Study, then take a five-minute break. Blocks stay in this tab.</p>
          </div>
          <button type="button" class="fb-close" aria-label="Close focus block"><svg width="18" height="18" viewBox="0 0 20 20" aria-hidden="true"><path d="M4 4L16 16M4 16L16 4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg></button>
        </div>
        <div class="fb-ring" data-mode="idle">
          <svg width="132" height="132" viewBox="0 0 132 132" aria-hidden="true">
            <circle class="fb-track" cx="66" cy="66" r="${radius}"></circle>
            <circle class="fb-arc" cx="66" cy="66" r="${radius}" stroke-dasharray="${ringLength}" stroke-dashoffset="${ringLength}"></circle>
          </svg>
          <div class="fb-time"><strong>25:00</strong><small>Focus block</small></div>
        </div>
        <div class="fb-presets" role="group" aria-label="Block length"></div>
        <div class="fb-actions">
          <button type="button" class="fb-primary"><span>Start block</span></button>
          <button type="button" class="fb-secondary" hidden>Another block</button>
        </div>
        <div class="fb-sound" role="group" aria-label="Background sound">
          <span class="fb-sound-label">Sound</span>
          <button type="button" data-sound="off" aria-label="No background sound">Off</button>
          <button type="button" data-sound="wind" aria-label="Wind noise">Wind</button>
          <button type="button" data-sound="rain" aria-label="Rain noise">Rain</button>
        </div>
        <div class="fb-week">
          <p><strong>Last 7 days</strong><span></span></p>
          <div class="fb-dots"></div>
        </div>
      </dialog>
      <span class="fb-status" role="status"></span>
      <button type="button" class="fb-toggle" aria-expanded="false" aria-haspopup="dialog" aria-label="Open the focus block timer">
        <span class="fb-disc"><svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg></span>
        <span class="fb-clock">Focus</span>
      </button>`;
    if(profile){
      dock.className='fb-inline';
      profile.before(dock);
    }else document.body.append(dock);
    panel=dock.querySelector('.fb-panel');
    toggle=dock.querySelector('.fb-toggle');
    ringEl=dock.querySelector('.fb-ring');
    timeEl=dock.querySelector('.fb-time strong');
    labelEl=dock.querySelector('.fb-time small');
    primary=dock.querySelector('.fb-primary');
    secondary=dock.querySelector('.fb-secondary');
    weekText=dock.querySelector('.fb-week p span');
    if(profile&&window.LearningDashboard){
      const link=document.createElement('button');
      link.type='button';link.textContent='View focus history';link.className='fb-history';
      link.onclick=()=>{openPanel(false);window.LearningDashboard.show(owner);};
      dock.querySelector('.fb-week').append(link);
      dock.historyLink=link;
    }
    dotsEl=dock.querySelector('.fb-dots');
    const presetHost=dock.querySelector('.fb-presets');
    presets.forEach(m=>{
      const b=document.createElement('button');
      b.type='button';b.textContent=m+' min';
      b.onclick=()=>{
        if(!owner||owner!==activeOwner()||!['idle','done'].includes(mode))return;
        cfg.minutes=m;left=m*60;
        mode='idle';save();
        selections();
        paint();
      };
      presetHost.append(b);presetBtns.push(b);
    });
    soundBtns=[...dock.querySelectorAll('[data-sound]')];
    soundBtns.forEach(b=>{
      b.onclick=()=>{
        if(!owner||owner!==activeOwner())return;
        cfg.sound=b.dataset.sound;save();
        selections();
        if(mode!=='focus'&&mode!=='break')return;
        if(cfg.sound==='off')stopNoise();
        else startNoise();
      };
    });
    dock.querySelector('.fb-close').onclick=()=>openPanel(false);
    panel.onclose=()=>toggle.setAttribute('aria-expanded',String(panel.open));
    panel.onclick=e=>{
      if(e.target!==panel)return;
      const r=panel.getBoundingClientRect();
      if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)openPanel(false);
    };
    toggle.onclick=()=>openPanel(!panel.open);
    primary.onclick=()=>{
      if(mode==='focus'||mode==='break'||mode==='paused')pause();
      else if(mode==='done')startBreak();
      else start();
    };
    secondary.onclick=()=>mode==='done'?start():stop();
    // Keep keyboard shortcuts for the paper underneath out of this dialog.
    panel.addEventListener('keydown',e=>e.stopPropagation());
    // A background tab keeps counting: only the wall clock decides when a
    // block ends, so returning to the tab never shows a stale timer.
    document.addEventListener('visibilitychange',()=>{if(!document.hidden){sync();ticker();paintWeek();}});
    window.addEventListener('pageshow',()=>{sync();ticker();});
    window.addEventListener('pagehide',()=>{
      openPanel(false);
      // Explicit sign-out clears ClassCloud.code before the forced reload.
      if(owner&&owner!==activeOwner())sync();
    });
  }
  function selections(){
    presetBtns.forEach((b,i)=>b.setAttribute('aria-pressed',String(cfg.minutes===presets[i])));
    soundBtns.forEach(b=>b.setAttribute('aria-pressed',String(cfg.sound===b.dataset.sound)));
  }
  function activeOwner(){
    if(profile){
      const mode=profile.dataset.studentLogin, code=window.ClassCloud?.code;
      if(mode==='account'&&code)return 'account:'+code;
      if(mode==='guest'&&!code)return window.LocalProfiles?.id?'local:'+window.LocalProfiles.id:'temporary';
      return ''; // Checking login, a projected class view or a sign-out in progress.
    }
    const bar=el('topbar'), nav=el('study-nav'), login=el('student-login');
    return bar&&!bar.hidden&&nav&&!nav.hidden&&(!login||login.hidden)?'school':'';
  }
  function sync(){
    const next=activeOwner();
    if(next===owner)return;
    openPanel(false);
    clearInterval(tick);stopNoise(0);
    if(profile&&owner){
      try{sessionStorage.removeItem(LOG);}catch{}
    }
    owner=next;
    if(dock.historyLink)dock.historyLink.hidden=!owner.startsWith('account:');
    const timer=read();
    window.LearningDashboard?.restore(owner,sessions);
    restore(timer);selections();paint();paintWeek();
    dock.hidden=!owner;
  }
  function mount(){
    if(dock||el('fb-dock'))return;
    profile=el('app')&&el('profile');
    if(!profile&&!el('study-nav'))return;
    build();sync();
    const watch=new MutationObserver(sync);
    if(profile){
      watch.observe(profile,{attributes:true,attributeFilter:['data-student-login','disabled'],childList:true});
      watch.observe(el('app'),{childList:true});
      return;
    }
    ['topbar','study-nav','student-login'].forEach(id=>{
      const node=el(id);
      if(node)watch.observe(node,{attributes:true,attributeFilter:['hidden']});
    });
    if(el('application'))watch.observe(el('application'),{childList:true});
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',mount,{once:true});
  else mount();
  return {open:()=>openPanel(true),start,stop,refreshHistory:paintWeek};
})();
