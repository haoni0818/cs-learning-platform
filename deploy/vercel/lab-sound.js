'use strict';

// A two-second mono chime. Each recorded sample uses the same musical clock
// so changing the rate never changes the melody or its duration.
window.LabSound=(()=>{
  const rates=[4000,8000,16000];
  const notes=[[0,392],[0.56,493.88],[1.12,587.33]];
  // Harmonic, relative amplitude, phase. Upper harmonics fade first.
  const voices=[[1,1,0],[2,.23,.7],[3,.14,2.5],[5,.17,.3],[6,.14,3.2],[9,.1,1],[12,.09,4]];
  function make(rate,bits){
    if(!rates.includes(rate)||![4,8,16].includes(bits))throw new RangeError('Unknown recording setting');
    const samples=new Float32Array(rate*2);
    const scale=2**(bits-1);
    for(const [start,frequency] of notes){
      const offset=Math.round(start*rate);
      // Band-limit before sampling. Allow room for the attack envelope
      // below the highest representable frequency.
      for(const [n,level,phase] of voices){
        if(n*frequency>=.46*rate)continue;
        const step=2*Math.PI*frequency*n/rate;
        const decay=Math.exp(-(4.4+.36*n)/rate);
        let amplitude=.46*level;
        for(let i=offset;i<samples.length;i++){
          const j=i-offset;
          const rise=j<.018*rate ? .5-.5*Math.cos(Math.PI*j/(.018*rate)):1;
          samples[i]+=rise*amplitude*Math.sin(step*j+phase);
          amplitude*=decay;
        }
      }
    }
    // Round the final mix onto the signed sample grid, including true zero.
    for(let i=0;i<samples.length;i++){
      const tail=Math.min(1,(samples.length-1-i)/(.055*rate));
      samples[i]=Math.round(samples[i]*tail*scale)/scale||0;
    }
    return samples;
  }

  // Some audio devices cannot play a 4 kHz buffer directly. Reconstruct
  // the recorded samples at 48 kHz with a short Lanczos filter so playback
  // preserves timing without adding high-pitched copies of the melody.
  function playbackBuffer(ctx,samples,rate){
    const stride=48000/rate;
    const buffer=ctx.createBuffer(1,samples.length*stride,48000);
    const data=buffer.getChannelData(0);
    for(let i=0;i<samples.length;i++)data[i*stride]=samples[i];
    const radius=16;
    for(let phase=1;phase<stride;phase++){
      for(let k=1-radius;k<=radius;k++){
        const x=Math.PI*(phase/stride-k);
        const weight=Math.sin(x)/x*Math.sin(x/radius)/(x/radius);
        const end=Math.min(samples.length,samples.length-k);
        for(let i=Math.max(0,-k);i<end;i++){
          data[i*stride+phase]+=weight*samples[i+k];
        }
      }
    }
    return buffer;
  }

  let context,active;
  function stop(){
    const source=active;
    if(!source)return;
    active=null;
    source.onended=null;
    try{source.stop();}catch{}
    source.disconnect();
  }

  async function play(samples,rate,onEnd){
    stop();
    if(!rates.includes(rate)||!(samples instanceof Float32Array)||samples.length!==2*rate){
      throw new RangeError('Expected a two-second recording');
    }
    const Audio=window.AudioContext||window.webkitAudioContext;
    if(!Audio)throw new Error('Audio is unavailable in this browser');
    if(!context||context.state==='closed')context=new Audio();
    const source=context.createBufferSource();
    active=source;
    try{
      source.buffer=playbackBuffer(context,samples,rate);
      source.connect(context.destination);
      source.onended=()=>{
        if(active!==source)return;
        active=null;
        source.disconnect();
        onEnd?.();
      };
      // Start and resume in the same tap, including on mobile Safari.
      source.start();
      if(context.state!=='running'){
        let timer;
        try{
          await Promise.race([context.resume(),new Promise((_,reject)=>{
            timer=setTimeout(()=>reject(new Error('Audio did not start')),3000);
          })]);
        }finally{clearTimeout(timer);}
        if(context.state!=='running')throw new Error('Audio is paused');
      }
    }catch(error){
      if(active!==source)return;
      stop();
      throw error;
    }
  }

  // Each column spans the same time at all three rates. Keep one fixed
  // vertical scale for both recordings. The two layers show peak and RMS.
  function draw(canvas,samples,rate,color){
    const ctx=canvas.getContext('2d');
    if(!ctx)return;
    const {width,height}=canvas;
    const count=120,step=width/count,mid=height/2;
    ctx.clearRect(0,0,width,height);
    ctx.save();
    ctx.lineCap='round';
    ctx.strokeStyle=color;
    ctx.lineWidth=step*.68;
    const levels=[];
    for(let col=0;col<count;col++){
      const start=Math.floor(col*rate*2/count),end=Math.floor((col+1)*rate*2/count);
      let peak=0,sum=0;
      for(let i=start;i<end;i++){
        peak=Math.max(peak,Math.abs(samples[i]));
        sum+=samples[i]*samples[i];
      }
      levels.push([peak,Math.sqrt(sum/(end-start))]);
    }
    for(let layer=0;layer<2;layer++){
      ctx.globalAlpha=layer===0 ? .35:1;
      ctx.beginPath();
      for(let col=0;col<count;col++){
        const x=(col+.5)*step,y=Math.max(.5,levels[col][layer]*mid*1.32);
        ctx.moveTo(x,mid-y);
        ctx.lineTo(x,mid+y);
      }
      ctx.stroke();
    }
    ctx.restore();
  }
  return Object.freeze({make,play,stop,draw});
})();
