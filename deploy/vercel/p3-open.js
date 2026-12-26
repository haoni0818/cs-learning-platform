'use strict';

// Only the pinned free-response tasks take part. No answer content, character
// counts, key events or client timestamps are retained in an observation.
window.P3Open=(()=>{
  const tasks=Object.freeze([
    'd13-25_1','d13-28_1','d13-34_1','d13-35_1','d13-37_1','d13-76_1','d13-77_1',
    'd14-06_1','d14-53_1','d15-06_1','d15-34_1','d15-41_1','d15-80_1',
    'd16-04_1','d16-13_1','d16-26_1','d16-45_1','d16-57_1','d16-63_1',
    'd17-04_1','d17-08_1','d17-16_1','d17-21_1','d17-25_1','d17-29_1','d17-35_1','d17-40_1'
  ]);
  const limit=14400;
  const wrote=s=>['wrote','wroteFirst','viewedFirst'].includes(s);
  const viewed=s=>['viewed','wroteFirst','viewedFirst'].includes(s);
  function clean(r){
    if(!r||!tasks.includes(r.task)||typeof r.visit!=='string'||!/^[a-f0-9]{24}$/.test(r.visit))return null;
    const {task,visit,phase,seconds,before}=r;
    if(!(phase==='open'||wrote(phase)||viewed(phase))||
       !Number.isInteger(seconds)||seconds<0||seconds>limit||
       !Number.isInteger(before)||before<0||before>seconds||(!viewed(phase)&&before!==seconds))return null;
    return {task,visit,phase,seconds,before};
  }
  // Count up to 60 seconds of quiet reading after each interaction. A
  // background tab never earns the gap between blur and focus.
  function clock(task,visit,now,focused){
    let last=now(),until=last+60000,total=0,firstView=null,phase='open',running=focused;
    function tick(){
      const t=now();
      if(running)total=Math.min(limit*1000,total+Math.max(0,Math.min(t,until)-last));
      last=t;
    }
    function act(event){
      tick();
      if(event==='pause'){running=false;return}
      if(event==='resume')running=true;
      if(running)until=last+60000;
      if(event==='write'&&!wrote(phase))phase=viewed(phase)?'viewedFirst':'wrote';
      if(event==='view'&&!viewed(phase)){
        firstView=total;
        phase=wrote(phase)?'wroteFirst':'viewed';
      }
    }
    function snapshot(){
      tick();
      return {task,visit,phase,seconds:Math.floor(total/1000),before:Math.floor((firstView??total)/1000)};
    }
    return {act,snapshot};
  }
  function watch(page,task,send){
    const visit=Array.from(crypto.getRandomValues(new Uint8Array(12)),v=>v.toString(16).padStart(2,'0')).join('');
    const foreground=()=>!document.hidden&&document.hasFocus();
    const timer=clock(task,visit,()=>performance.now(),foreground());
    let sent,stopped=false;
    function save(force=false){
      const row=timer.snapshot();
      if(sent&&sent.phase===row.phase&&row.seconds-sent.seconds<(force?1:60))return;
      sent=row;
      send(row);
    }
    function activity(){if(!stopped&&foreground()){timer.act('active');save()}}
    function pause(){timer.act('pause');save(true)}
    function resume(){if(foreground())timer.act('resume');else pause()}
    function mark(event){
      if(stopped)return;
      // A focused textarea or a reveal action is also a foreground event.
      if(foreground())timer.act('resume');
      timer.act(event);save();
    }
    const events=['pointerdown','keydown','scroll','input'];
    events.forEach(name=>page.addEventListener(name,activity,true));
    document.addEventListener('visibilitychange',resume);
    window.addEventListener('blur',pause);
    window.addEventListener('focus',resume);
    window.addEventListener('pagehide',pause);
    window.addEventListener('pageshow',resume);
    function stop(){
      if(stopped)return;
      stopped=true;
      events.forEach(name=>page.removeEventListener(name,activity,true));
      document.removeEventListener('visibilitychange',resume);
      window.removeEventListener('blur',pause);
      window.removeEventListener('focus',resume);
      window.removeEventListener('pagehide',pause);
      window.removeEventListener('pageshow',resume);
      pause();
    }
    save();
    return {mark,stop};
  }
  return Object.freeze({tasks,wrote,viewed,clean,clock,watch});
})();
