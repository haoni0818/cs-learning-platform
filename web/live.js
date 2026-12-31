/* GPT-Live WebRTC transport. Adult synthetic local demo only. */
class LiveTutorTransport {
 constructor({request,onState,onCaption,onFinish}){
  Object.assign(this,{request,onState,onCaption,onFinish});this.closed=false;this.events=[];this.seen=new Set();this.started=performance.now();this.firstCaption=null;this.confirmed=false;this.delegated=new Set();this.stages={};this.maxSessionMs=15*60*1000;
 }
 async connect(questionId,draft,audio,structured=null){
  try{
   this.stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true}});
   if(this.closed){this.cleanup();return;}
   // A cancelled microphone request may resolve after another call has taken the player.
   this.audio=audio;
   this.stages.microphone=Math.round(performance.now()-this.started);this.onState('Microphone ready · connecting network…');this.pc=new RTCPeerConnection();for(const track of this.stream.getTracks())this.pc.addTrack(track,this.stream);
   this.pc.ontrack=e=>{if(this.closed)return;audio.srcObject=e.streams[0]||new MediaStream([e.track]);audio.play().catch(()=>this.onState('Press Play on the audio player to hear the tutor.'));};
   this.pc.onconnectionstatechange=()=>{if(!this.closed&&['failed','closed'].includes(this.pc.connectionState))this.finish('Connection lost');};
   this.channel=this.pc.createDataChannel('oai-events');this.channel.onmessage=e=>{try{this.receive(JSON.parse(e.data));}catch{}};this.channel.onclose=()=>{if(!this.closed)this.finish('Voice channel closed');};
   await this.pc.setLocalDescription(await this.pc.createOffer());
   await new Promise((resolve,reject)=>{const pc=this.pc;if(pc.iceGatheringState==='complete')return resolve();const done=()=>{clearTimeout(timer);pc.removeEventListener('icegatheringstatechange',check);};const check=()=>{if(pc.iceGatheringState==='complete'){done();resolve();}};const timer=setTimeout(()=>{done();reject(Error('ICE gathering timed out. Retry on a supported network.'));},10000);pc.addEventListener('icegatheringstatechange',check);});
   if(this.closed)return;
   this.stages.ice=Math.round(performance.now()-this.started);this.onState('Network ready · establishing Live session…');
   const r=await this.request('/api/live/start',{question_id:questionId,draft,structured,sdp:this.pc.localDescription.sdp,synthetic_demo_consent:true});if(typeof r?.session?.id==='string'&&r.session.id)this.id=r.session.id;if(!this.id||typeof r?.transport?.sdp!=='string'||!r.transport.sdp)throw Error('Voice session unavailable. Please retry.');this.stages.answer=Math.round(performance.now()-this.started);
   if(this.closed){try{await this.save();}catch{this.onState('Voice session ended · transcript save failed');}return;}
   await this.pc.setRemoteDescription({type:'answer',sdp:r.transport.sdp});
   if(!this.ready&&!this.closed)this.timer=setTimeout(()=>this.finish('Voice session did not become ready'),25000);
  }catch(e){if(!this.closed)await this.finish(typeof e?.message==='string'&&e.message?e.message:'Voice session unavailable. Please retry.');}
 }
 receive(e){
  if(this.closed||!e||typeof e!=='object')return;
  if(e.type==='session.started'&&!this.ready){this.ready=true;this.stages.ready=Math.round(performance.now()-this.started);clearTimeout(this.timer);this.sessionTimer=setTimeout(()=>this.stop(),this.maxSessionMs);this.onState(`Live · ready in ${(this.stages.ready/1000).toFixed(1)}s · speak naturally; you can interrupt.`);}
  if(e.type==='session.delegation.created'&&typeof e.delegation?.id==='string'&&this.delegated.size<100){this.delegated.add(e.delegation.id);this.onState('Live · checking the question; you can keep speaking.');}
  if(e.type==='response.event'&&['response.completed','response.failed','response.incomplete'].includes(e.event?.type)){this.delegated.delete(e.delegation_id);if(!this.delegated.size)this.onState('Live · speak naturally; you can interrupt.');}
  if(e.type==='session.closed'){this.confirmed=true;this.finish('Voice session ended');return;}
  if(e.type==='error'){this.onState('Voice service reported an error. You can stop and retry.');}
  if(!['session.input_transcript.delta','session.output_transcript.delta'].includes(e.type)||typeof e.delta!=='string')return;
  if(e.event_id&&this.seen.has(e.event_id))return;if(e.event_id)this.seen.add(e.event_id);
  const speaker=e.type.includes('input_')?'You':'AI tutor';
  if(speaker==='AI tutor'&&this.firstCaption===null)this.firstCaption=Math.round(performance.now()-this.started);
  this.events.push({speaker,delta:e.delta.slice(-8000),start:Number.isFinite(e.start_ms)?e.start_ms:0,end:Number.isFinite(e.end_ms)?e.end_ms:0});
  if(this.events.length>2000)this.events.splice(0,this.events.length-2000);
  let chars=0;for(let i=this.events.length-1;i>=0;i--){chars+=this.events[i].delta.length+12;if(chars>64000){this.events.splice(0,i+1);break;}}
  if(this.seen.size>4000)this.seen.clear();
  this.onCaption(this.transcript());
 }
 transcript(){const events=this.events.map((e,i)=>({...e,i})).sort((a,b)=>a.start-b.start||a.i-b.i);let result='',prev=null;for(const e of events){if(e.speaker!==prev)result+=(result?'\n':'')+e.speaker+': ';result+=e.delta;prev=e.speaker;}return result.slice(-8000);}
 stop(){if(this.closed||this.stopping)return;this.stopping=true;this.onState('Ending voice session…');if(this.stream)for(const track of this.stream.getTracks())track.enabled=false;if(this.channel?.readyState==='open'){try{this.channel.send(JSON.stringify({type:'session.close'}));this.closeTimer=setTimeout(()=>this.finish('Closed locally; provider finalization unconfirmed'),5000);return;}catch{}}this.finish('Closed locally; provider finalization unconfirmed');}
 cleanup(){clearTimeout(this.timer);clearTimeout(this.closeTimer);clearTimeout(this.sessionTimer);if(this.stream)for(const track of this.stream.getTracks())track.stop();if(this.channel)this.channel.close();if(this.pc)this.pc.close();if(this.audio){this.audio.pause();this.audio.srcObject=null;}}
 async save(){
  if(!this.id||this.saved)return;
  // One in-flight save only: concurrent finish()/connect() paths share it
  // instead of posting the transcript twice.
  if(this.saving)return this.saving;
  const duration=Math.min(3600000,Math.round(performance.now()-this.started));
  const run=(async()=>{await this.request('/api/live/save',{session_id:this.id,transcript:this.transcript(),closed:this.confirmed,duration_ms:duration,first_caption_ms:this.firstCaption===null?null:Math.min(this.firstCaption,duration)});this.saved=true;})();
  // A hung save must not lock finish()/onFinish (and the UI behind it) for
  // the full API timeout: give up waiting after 15s and report the failure,
  // while the underlying request may still land server-side.
  let timer;const timed=Promise.race([run,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('Transcript save timed out')),15000);})]);
  this.saving=timed;
  run.then(()=>clearTimeout(timer),()=>clearTimeout(timer));
  // Keep sharing the in-flight request until it settles so a retry after
  // the timeout cannot duplicate a save that is still on the wire.
  run.then(()=>{if(this.saving===timed)this.saving=null;},()=>{if(this.saving===timed)this.saving=null;});
  return timed;
 }
 async finish(message){if(this.closed)return;this.closed=true;this.cleanup();let saved=true;try{await this.save();}catch{saved=false;}const metrics=this.stages.ready===undefined?'':` · local connection ${(this.stages.ready/1000).toFixed(1)}s · first caption ${this.firstCaption===null?'not observed':(this.firstCaption/1000).toFixed(1)+'s from Start'}`;this.onFinish(message+metrics+(saved?'':' · transcript save failed'));}
}
