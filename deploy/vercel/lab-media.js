'use strict';

// Nothing is recorded or fetched. Playback only starts on an explicit tap.
window.LabMedia=(()=>{
  const {number,dimensions,measure}=window.LabLessons;
  let release;
  function stop(){
    release?.();release=undefined;
    window.LabSound.stop();
  }
  window.addEventListener('pagehide',stop);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)stop();});

  function samplesView(canvas,data,rate){
    // A two-millisecond slice of the first note. Dots are recorded values,
    // with a fixed time axis and vertical scale across settings.
    const ctx=canvas.getContext('2d'),{width:w,height:h}=canvas;
    if(!ctx)return;
    ctx.clearRect(0,0,w,h);
    ctx.fillStyle='#c7c9ee';
    for(let j=1;j<8;j++)ctx.fillRect(j*w/8,0,2,h);
    ctx.fillRect(0,h/2-1,w,2);
    const n=rate/500,from=rate/20;
    for(let i=0;i<n;i++){
      const x=(i+.5)*w/n,y=(.5-data[from+i]*.7)*h;
      ctx.fillStyle='#9c94dd';
      ctx.fillRect(x-2,h/2,4,y-h/2);
      ctx.fillStyle='#5140a2';
      ctx.beginPath();ctx.arc(x,y,9,0,Math.PI*2);ctx.fill();
    }
  }

  function mount(host,sound,{add,button,id}){
    const box=add(host,'div','lab-media '+(sound?'lab-audio':'lab-picture'));
    const canvas=add(box,'canvas','');
    canvas.setAttribute('role','img');
    const caption=add(box,'div','lab-caption');
    const spec=add(caption,'span','');
    const err=add(box,'p','lab-audio-error');
    err.setAttribute('role','status');
    let samples,rate,bits,playing=false,zoom=false,toggle,play;
    function drawSound(){
      const hint=zoom?number(rate/500)+' recorded values in 2 ms':'Two seconds of three rising notes';
      canvas.setAttribute('aria-label',hint+' at '+number(rate)+' Hz, '+bits+' bits per sample.');
      if(zoom)samplesView(canvas,samples,rate);
      else window.LabSound.draw(canvas,samples,rate,'#5b49b4');
      toggle.textContent=zoom?'Full wave':'Zoom to 2 ms';
      const fixed=id===2?' · '+bits+' bits':id===3?' · '+number(rate)+' Hz':'';
      spec.textContent=zoom?(rate/500)+' samples in 2 ms':'2 s · Mono'+fixed;
    }
    if(sound){
      canvas.width=960;canvas.height=300;
      toggle=button(caption,'lab-zoom','',()=>{zoom=!zoom;drawSound();});
      function reset(){
        playing=false;
        play.textContent='Play';play.classList.remove('playing');
      }
      play=button(box,'lab-play','Play',()=>{
        const pause=playing;
        stop();
        if(pause)return;
        err.textContent='';
        playing=true;release=reset;
        play.textContent='Stop';play.classList.add('playing');
        window.LabSound.play(samples,rate,reset).catch(()=>{
          reset();err.textContent='Audio could not start. Use the waveform or tap Play to try again.';
        });
      });
    }
    return settings=>{
      stop();err.textContent='';
      const [x,depth]=settings;
      if(sound){
        rate=x;bits=depth;
        samples=window.LabSound.make(x,depth);drawSound();
      }else{
        try{
          window.LabImage.draw(canvas,x,depth);
        }catch{
          canvas.hidden=true;
          err.textContent='Your browser cannot show the preview. You can still compare the data sizes.';
        }
        spec.textContent=dimensions(x)+' · '+depth+(depth===1?' bit':' bits')+' per pixel';
        canvas.setAttribute('aria-label','Mountain lake and hot air balloon at sunset. '+spec.textContent);
      }
    };
  }
  function meter(host,sound,add,folded=false){
    const detail=add(host,'details','lab-formula');
    add(detail,'summary','','How is this calculated?');
    const area=add(folded?detail:host,'div','lab-meter');
    if(!folded)host.insertBefore(area,detail);
    area.setAttribute('aria-live','polite');area.setAttribute('aria-atomic','true');
    const row=add(area,'div','lab-bytes');
    const copy=add(row,'span','',sound?'Sound data':'Pixel data');
    const total=add(row,'strong','');
    const line=add(area,'p','');
    const formula=add(detail,'strong','');
    add(detail,'p','',sound?'One channel, two seconds. Divide by 8 to convert bits to bytes. No compression or file header.':
      'Width × height gives the pixel count. Divide the bits by 8 for bytes. This excludes compression, headers and any palette table.');
    return settings=>{
      const info=measure(sound,settings);
      total.textContent=number(info.bytes)+' bytes';
      copy.title=info.formula;
      line.textContent=info.detail;
      formula.textContent=info.formula+' = '+number(info.bytes)+' bytes';
    };
  }
  return Object.freeze({mount,meter,stop});
})();
