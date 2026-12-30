'use strict';
// A focus block timer for the dashboard. The round logic and the generated
// background noise are adapted from lazy-guy/tomodoro (MIT, (c) 2022
// lazy-guy): its worker clock became a wall-clock deadline, and the palette
// follows this school's trail theme.
window.FocusBlock=(()=>{
  const LOG='cs-focus-log-v1', CFG='cs-focus-cfg-v1';
  const presets=[15,25,45], breakMinutes=5, radius=58, ringLength=2*Math.PI*radius;
  let cfg={minutes:25,sound:'off'}, sessions=[];
  let mode='idle', pausedMode='focus', endAt=0, left=0, tick=0, open=false;
  let dock=null,toggle=null,panel=null,ringEl=null,timeEl=null,labelEl=null,primary=null,secondary=null,
    weekText=null,dotsEl=null,presetBtns=[],soundBtns=[];
  const el=id=>document.getElementById(id);
  const pad=n=>String(n).padStart(2,'0');
  const localDay=(d=new Date())=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
  // --- stored blocks -------------------------------------------------------
  function read(){
    try{
      const log=JSON.parse(sessionStorage.getItem(LOG)||'[]');
      if(Array.isArray(log))sessions=log.filter(r=>r&&/^\d{4}-\d{2}-\d{2}$/.test(r.day)&&
        Number.isFinite(r.minutes)&&r.minutes>0&&r.minutes<=180);
    }catch{sessions=[];}
    try{
      const saved=JSON.parse(localStorage.getItem(CFG)||'null');
      if(saved&&Number.isFinite(saved.minutes)&&saved.minutes>=1&&saved.minutes<=180)cfg.minutes=saved.minutes;
      if(saved&&['off','wind','rain'].includes(saved.sound))cfg.sound=saved.sound;
    }catch{}
    const oldest=localDay(new Date(Date.now()-70*864e5));
    sessions=sessions.filter(r=>r.day>=oldest).slice(-400);
  }
  function save(){
    try{
      sessionStorage.setItem(LOG,JSON.stringify(sessions));
      localStorage.setItem(CFG,JSON.stringify(cfg));
    }catch{}
  }
  // --- sound ---------------------------------------------------------------
  // Noise is generated in the browser, so the page ships no audio files.
  let ac=null,noiseSrc=null,noiseGain=null,sweep=null,stopTimer=null;
  function audio(){
    if(!ac)ac=new (window.AudioContext||window.webkitAudioContext)();
    if(ac.state==='suspended')ac.resume();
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
    clearTimeout(stopTimer);
    try{
      gain.gain.cancelScheduledValues(c.currentTime);
      gain.gain.setValueAtTime(gain.gain.value,c.currentTime);
      gain.gain.linearRampToValueAtTime(0,c.currentTime+fade);
      stopTimer=setTimeout(()=>{
        try{src.stop();}catch{}
        try{s&&s.stop();}catch{}
      },fade*1000+80);
    }catch{}
  }
  function startNoise(){
    if(cfg.sound==='off')return;
    stopNoise(.25);
    const c=audio(), built=buildSource(cfg.sound);
    noiseSrc=built.src;noiseGain=built.gain;
    built.src.start();
    built.gain.gain.setValueAtTime(0,c.currentTime);
    built.gain.gain.linearRampToValueAtTime(cfg.sound==='wind'?.16:.11,c.currentTime+1.2);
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
  const blockSeconds()=>(mode==='break'||(mode==='paused'&&pausedMode==='break'))?breakMinutes*60:cfg.minutes*60;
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
    toggle.dataset.live=String(live);
    toggle.querySelector('.fb-clock').textContent=live?text:'Focus';
    toggle.setAttribute('aria-label',live
      ?'Focus block running, '+text+' left. Open the timer.'
      :'Open the focus block timer');
    if(mode==='paused')setPrimary('player-play','Resume block');
    else if(mode==='focus')setPrimary('player-pause','Pause block');
    else if(mode==='break')setPrimary('player-stop','End break');
    else if(mode==='done')setPrimary('player-play','Start a 5-min break');
    else setPrimary('player-play','Start block');
    secondary.hidden=mode!=='done';
    secondary.textContent='Another block';
    presetBtns.forEach(b=>{b.disabled=live;});
    paintWeek();
  }
  function ticker(){
    if(mode!=='focus'&&mode!=='break')return;
    left=(endAt-Date.now())/1000;
    if(left<=0){finish();return;}
    paint();
  }
  function run(){clearInterval(tick);tick=setInterval(ticker,250);}
  function start(){
    mode='focus';endAt=Date.now()+cfg.minutes*60*1000;left=cfg.minutes*60;
    run();startNoise();paint();save();
  }
  function startBreak(){
    mode='break';endAt=Date.now()+breakMinutes*60*1000;left=breakMinutes*60;
    run();startNoise();paint();
  }
  function pause(){
    if(mode==='paused'){
      mode=pausedMode;endAt=Date.now()+left*1000;run();startNoise();paint();return;
    }
    if(mode!=='focus'&&mode!=='break')return;
    left=Math.max(0,(endAt-Date.now())/1000);
    clearInterval(tick);stopNoise();
    pausedMode=mode;mode='paused';endAt=0;
    paint();
  }
  function stop(){
    clearInterval(tick);stopNoise();
    mode='idle';endAt=0;left=cfg.minutes*60;
    paint();
  }
  function finish(){
    clearInterval(tick);stopNoise();
    if(mode==='break'){
      mode='idle';left=cfg.minutes*60;paint();return;
    }
    sessions.push({day:localDay(),minutes:cfg.minutes});
    save();chime();
    mode='done';endAt=0;left=0;
    if(!open)openPanel(true);
    panel.dataset.celebrate='true';
    setTimeout(()=>{if(panel)panel.dataset.celebrate='false';},2400);
    paint();
  }
  // --- week strip ---------------------------------------------------------
  function paintWeek(){
    if(!weekText||!dotsEl)return;
    const days=[];
    for(let i=6;i>=0;i--)days.push(localDay(new Date(Date.now()-i*864e5)));
    const counts=days.map(d=>sessions.filter(r=>r.day===d).length);
    const minutes=days.reduce((n,d)=>n+sessions.filter(r=>r.day===d)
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
      :'No blocks yet this week';
    dotsEl.setAttribute('aria-label','Blocks in the last seven days: '+days
      .map((d,i)=>d.slice(5).replace('-','/')+' '+counts[i]).join(', '));
  }
  // --- shell --------------------------------------------------------------
  function openPanel(next){
    if(next===open)return;
    open=next;
    panel.hidden=!open;
    toggle.setAttribute('aria-expanded',String(open));
    if(!open&&dock.contains(document.activeElement))toggle.focus({preventScroll:true});
  }
  function build(){
    dock=document.createElement('div');
    dock.id='fb-dock';
    dock.hidden=true;
    dock.innerHTML=`
      <div class="fb-panel" hidden data-celebrate="false">
        <div class="fb-head">
          <div>
            <h2>Focus block</h2>
            <p>One ridge at a time. Sound and blocks stay on this device.</p>
          </div>
          <button type="button" class="fb-close" aria-label="Close focus block"><i class="ti ti-x" aria-hidden="true"></i></button>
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
          <p><strong>This week</strong><span></span></p>
          <div class="fb-dots"></div>
        </div>
      </div>
      <button type="button" class="fb-toggle" aria-expanded="false" aria-haspopup="dialog" aria-label="Open the focus block timer">
        <span class="fb-disc"><i class="ti ti-clock" aria-hidden="true"></i></span>
        <span class="fb-clock">Focus</span>
      </button>`;
    document.body.append(dock);
    panel=dock.querySelector('.fb-panel');
    toggle=dock.querySelector('.fb-toggle');
    ringEl=dock.querySelector('.fb-ring');
    timeEl=dock.querySelector('.fb-time strong');
    labelEl=dock.querySelector('.fb-time small');
    primary=dock.querySelector('.fb-primary');
    secondary=dock.querySelector('.fb-secondary');
    weekText=dock.querySelector('.fb-week p span');
    dotsEl=dock.querySelector('.fb-dots');
    const presetHost=dock.querySelector('.fb-presets');
    presets.forEach(m=>{
      const b=document.createElement('button');
      b.type='button';b.textContent=m+' min';
      b.setAttribute('aria-pressed',String(cfg.minutes===m));
      b.onclick=()=>{
        cfg.minutes=m;save();left=m*60;
        presetBtns.forEach(x=>x.setAttribute('aria-pressed',String(x===b)));
        paint();
      };
      presetHost.append(b);presetBtns.push(b);
    });
    soundBtns=[...dock.querySelectorAll('[data-sound]')];
    soundBtns.forEach(b=>{
      b.setAttribute('aria-pressed',String(cfg.sound===b.dataset.sound));
      b.onclick=()=>{
        cfg.sound=b.dataset.sound;save();
        soundBtns.forEach(x=>x.setAttribute('aria-pressed',String(x===b)));
        if(mode!=='focus'&&mode!=='break')return;
        if(cfg.sound==='off')stopNoise();
        else startNoise();
      };
    });
    dock.querySelector('.fb-close').onclick=()=>openPanel(false);
    toggle.onclick=()=>openPanel(!open);
    primary.onclick=()=>{
      if(mode==='focus'||mode==='break'||mode==='paused')pause();
      else if(mode==='done')startBreak();
      else start();
    };
    secondary.onclick=()=>start();
    dock.addEventListener('keydown',e=>{
      if(e.key==='Escape'&&open){e.stopPropagation();openPanel(false);}
    });
    // A background tab keeps counting: only the wall clock decides when a
    // block ends, so returning to the tab never shows a stale timer.
    document.addEventListener('visibilitychange',()=>{if(!document.hidden)ticker();});
  }
  function visible(){
    const bar=el('topbar'), nav=el('study-nav'), login=el('student-login');
    return !!bar&&!bar.hidden&&!!nav&&!nav.hidden&&(!login||login.hidden);
  }
  function sync(){
    if(!dock)return;
    const show=visible();
    dock.hidden=!show;
    if(!show&&open)openPanel(false);
  }
  function mount(){
    if(dock)return;
    read();build();paint();sync();
    const watch=new MutationObserver(sync);
    ['topbar','study-nav','student-login'].forEach(id=>{
      const node=el(id);
      if(node)watch.observe(node,{attributes:true,attributeFilter:['hidden']});
    });
    if(el('application'))watch.observe(el('application'),{childList:true});
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',mount,{once:true});
  else mount();
  return {open:()=>openPanel(true),start,stop};
})();
