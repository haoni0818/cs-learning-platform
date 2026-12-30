'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const vm=require('node:vm');

test('late microphone permission releases only the cancelled call while its replacement plays',async t=>{
  const pending=[],starts=[];
  const mediaDevices={getUserMedia:()=>new Promise(resolve=>pending.push(resolve))};
  class Peer {
    constructor(){this.iceGatheringState='complete';}
    addTrack(){}
    createDataChannel(){return {close(){}};}
    async createOffer(){return {sdp:'fixture offer'};}
    async setLocalDescription(offer){this.localDescription=offer;}
    async setRemoteDescription(){}
    close(){}
  }
  const Transport=vm.runInNewContext(readFileSync(__dirname+'/../web/live.js','utf8')+'\nLiveTutorTransport',
    {navigator:{mediaDevices},RTCPeerConnection:Peer,performance,clearTimeout,setTimeout});
  const request=async(path,data)=>{
    if(path==='/api/live/start')starts.push(data.question_id);
    return {session:{id:'fixture'},transport:{sdp:'fixture answer'}};
  };
  const audio={srcObject:null,paused:true,async play(){this.paused=false;},pause(){this.paused=true;}};
  const mic=()=>({stopped:false,getTracks(){return [{stop:()=>{this.stopped=true;}}];}});
  const oldMic=mic(),newMic=mic(),output={};
  let ended;
  const stopped=new Promise(resolve=>{ended=resolve;});
  const first=new Transport({request,onState(){},onFinish:ended});
  const late=first.connect('first','',audio);
  first.stop();
  await stopped;

  const current=new Transport({request,onState(){},onFinish(){}});
  t.after(()=>current.stop());
  const connected=current.connect('second','',audio);
  pending[1](newMic);
  await connected;
  current.pc.ontrack({streams:[output]});
  assert.equal(audio.srcObject,output);
  pending[0](oldMic);
  await late;

  assert.equal(oldMic.stopped,true);
  assert.equal(newMic.stopped,false);
  assert.deepEqual(starts,['second']);
  assert.equal(audio.srcObject,output);
  assert.equal(audio.paused,false);
  assert.equal(current.closed,false);
});
