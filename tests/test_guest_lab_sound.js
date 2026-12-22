'use strict';

const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const path=require('node:path');
const test=require('node:test');
const vm=require('node:vm');
const code=readFileSync(path.join(__dirname,'../deploy/vercel/lab-sound.js'),'utf8');
function load(window={}){
  vm.runInNewContext(code,{window,Math,Float32Array,setTimeout,clearTimeout});
  return window.LabSound;
}

test('all recording settings produce two seconds on the signed sample grid with headroom',()=>{
  const sound=load();
  for(const rate of [4000,8000,16000]){
    for(const bits of [4,8,16]){
      const s=sound.make(rate,bits);
      assert.equal(s.length,2*rate);
      assert.equal(s[0],0);
      assert.equal(s.at(-1),0);
      assert(s.every(x=>Math.abs(x)<.9&&Number.isInteger(x*2**(bits-1))));
      assert(s.some(x=>x>.3)&&s.some(x=>x<-.3));
    }
    const softTail=sound.make(rate,16).slice(-rate/5);
    assert(softTail.some(x=>x!==0));
    assert(sound.make(rate,4).slice(-rate/5).every(x=>x===0));
  }
  assert.throws(()=>sound.make(123,4));
  assert.throws(()=>sound.make(4000,0));
});

// Hann-windowed amplitude over the attack of the first note.
function amplitude(samples,rate,hz){
  let x=0,y=0;
  const n=rate/4;
  for(let i=0;i<n;i++){
    const value=samples[i]*(1-Math.cos(2*Math.PI*i/n));
    const phase=2*Math.PI*hz*i/rate;
    x+=value*Math.cos(phase);
    y+=value*Math.sin(phase);
  }
  return 2*Math.hypot(x,y)/n;
}

test('pitch stays fixed and out-of-band overtones are removed before sampling',()=>{
  const sound=load();
  const lo=sound.make(4000,16),mid=sound.make(8000,16),hi=sound.make(16000,16);
  for(const [signal,rate] of [[lo,4000],[mid,8000],[hi,16000]]){
    assert(amplitude(signal,rate,392)>.2);
  }
  assert(amplitude(hi,16000,4704)>.01);
  assert(amplitude(mid,8000,8000-4704)<.0001);
  assert(amplitude(mid,8000,2352)>.02);
  assert(amplitude(lo,4000,4000-2352)<.0001);
});

test('playback keeps duration and original sample values, with only the latest completion delivered',async()=>{
  const sources=[];
  class Audio{
    state='suspended';
    async resume(){this.state='running';}
    createBuffer(channels,length,rate){
      assert.equal(channels,1);
      assert.equal(length,rate*2);
      const data=new Float32Array(length);
      return {rate,getChannelData:()=>data};
    }
    createBufferSource(){
      const node={connect(){},start(){},stop(){this.stopped=true;},disconnect(){this.detached=true;}};
      sources.push(node);
      return node;
    }
  }
  const sound=load({webkitAudioContext:Audio});
  const done=[];
  for(const rate of [4000,8000,16000]){
    const s=sound.make(rate,16);
    await sound.play(s,rate,()=>done.push(rate));
    const current=sources.at(-1),buffer=current.buffer,data=buffer.getChannelData(0);
    assert(data.every(x=>Math.abs(x)<1));
    assert(s.every((x,i)=>x===data[i*buffer.rate/rate]));
    assert(amplitude(data,buffer.rate,392)>.2);
    if(rate===4000)assert(amplitude(data,buffer.rate,4000-392)<.001);
    current.finish=current.onended;
  }
  assert(sources.slice(0,2).every(s=>s.stopped&&s.detached));
  for(const source of sources)source.finish();
  assert.deepEqual(done,[16000]);
  assert(sources.at(-1).detached);
  await sound.play(sound.make(4000,4),4000,()=>done.push(4000));
  const finish=sources.at(-1).onended;
  sound.stop();
  finish();
  assert.deepEqual(done,[16000]);
});

test('without Web Audio the waveform remains available and playback rejects',async()=>{
  const sound=load();
  const data=sound.make(8000,8);
  const lines=[];
  const mock={clearRect(){},save(){},restore(){},beginPath(){},stroke(){},moveTo(x,y){this.top=y;},
    lineTo(x,y){lines.push([x,this.top,y]);}};
  sound.draw({width:960,height:300,getContext:()=>mock},data,8000,'#164238');
  assert(lines.length>0);
  assert(lines.every(([x,start,end])=>x>=0&&x<960&&start>=0&&end<=300&&Math.abs(start+end-300)<1e-6));
  await assert.rejects(sound.play(data,8000),/unavailable/);
});
