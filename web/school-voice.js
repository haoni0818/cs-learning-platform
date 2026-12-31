'use strict';
const form = document.querySelector('form');
const token = document.querySelector('#token');
const personal = document.body.hasAttribute('data-personal');
if (personal) {
  token.required=false;
  token.closest('p').hidden=true;
}
const question = document.querySelector('#question');
const consent = document.querySelector('#consent');
const start = document.querySelector('#start');
const stop = document.querySelector('#stop');
const state = document.querySelector('#state');
let active;
let linked = false;
let awaitingTicket;
window.addEventListener('message', event => {
  if (!window.opener || event.origin !== location.origin || event.source !== window.opener) return;
  const message = event.data;
  if (message?.type === 'school.voice.attached' && !active && typeof message.question === 'string') {
    linked = true;
    token.value = '';
    token.required = false;
    token.closest('p').hidden = true;
    question.readOnly = true;
    question.value = message.question;
    state.textContent = 'Ready. Start a call to enable the microphone.';
  } else if (message?.type === 'school.voice.ticket' && awaitingTicket && awaitingTicket.id === message.requestId) {
    if (message.value?.protocol === 'cs.voice.v2' && typeof message.value.ticket === 'string' && message.value.ticket) {
      awaitingTicket.resolve(message.value);
    } else {
      awaitingTicket.reject(Error('Practice session ticket unavailable (HTTP ' + (message.status || 503) + ').'));
    }
  } else if (message?.type === 'school.voice.signedOut' && linked) {
    if (active) finish(active, 'Practice session closed.');
    linked = false;
    consent.checked = false;
    token.required = !personal;
    token.closest('p').hidden = personal;
    question.readOnly = false;
    question.value = '';
    state.textContent = personal?'Practice ended. Choose another question.':'Session ended. Sign in again.';
  }
});
if (window.opener) window.opener.postMessage({type:'school.voice.hello'},location.origin);

async function getTicket(call) {
  if (linked) {
    if (!window.opener || window.opener.closed) throw Error('Open the tutor from a practice question.');
    const id = crypto.randomUUID();
    try {
      return await new Promise((resolve,reject) => {
        awaitingTicket = {id,resolve,reject};
        call.abort.signal.addEventListener('abort', () => reject(Error('Call cancelled.')), {once:true});
        window.opener.postMessage({type:'school.voice.requestTicket',requestId:id,consent:consent.checked},location.origin);
      });
    } finally { if (awaitingTicket?.id === id) awaitingTicket = null; }
  }
  const response = await fetch('./tickets', {
    method:'POST',headers:{...(personal?{'X-CS-Workspace':'student'}:{'Authorization':'Bearer '+token.value.trim()}),'Content-Type':'application/json'},
    body:JSON.stringify({consent:consent.checked,question_id:question.value.trim() || null}),
    signal:call.abort.signal,cache:'no-store',
  });
  if (!response.ok) throw Error('Voice ticket unavailable (HTTP '+response.status+').');
  const value = await response.json().catch(() => null);
  if (value?.protocol !== 'cs.voice.v2' || typeof value.ticket !== 'string' || !value.ticket)
    throw Error('Voice ticket unavailable. Please try again.');
  return value;
}

function finish(call, message) {
  if (call !== active) return;
  active = null;
  clearTimeout(call.timer);
  call.abort.abort();
  call.stream?.getTracks().forEach(track => track.stop());
  try { call.encoder?.disconnect(); call.input?.disconnect(); } catch {}
  call.socket?.close();
  call.context.close().catch(() => {});
  start.disabled = false;
  stop.disabled = true;
  if (document.activeElement === stop || document.activeElement === document.body) start.focus();
  question.disabled = false;
  token.disabled = false;
  consent.checked = consent.disabled = false;
  state.textContent = message;
}

async function capture(call) {
  // A repeated 'ready' must not start a second microphone stream whose
  // tracks finish() can no longer stop (it only holds the latest stream).
  if (call.captureStarted) return;
  call.captureStarted = true;
  state.textContent = 'Allow microphone access to start speaking.';
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: {channelCount: 1, echoCancellation: true, noiseSuppression: true},
  });
  if (active !== call || call.stopping) {
    stream.getTracks().forEach(track => track.stop());
    return;
  }
  call.stream = stream;
  await call.context.audioWorklet.addModule('./pcm.js');
  if (active !== call || call.stopping) return;
  const input = call.input = call.context.createMediaStreamSource(stream);
  const encoder = call.encoder = new AudioWorkletNode(call.context, 'school-pcm');
  input.connect(encoder).connect(call.context.destination);
  encoder.port.onmessage = ({data}) => {
    if (active !== call || call.stopping || call.socket.readyState !== WebSocket.OPEN) return;
    if (call.socket.bufferedAmount > 48000) {
      finish(call, 'Upload delay too high. Call ended.');
      return;
    }
    call.socket.send(data);
  };
  state.textContent = 'Listening…';
}

form.addEventListener('submit', async event => {
  event.preventDefault();
  if (active || !consent.checked) return;
  if (!navigator.mediaDevices || !window.AudioContext || !window.AudioWorkletNode) {
    state.textContent = 'Open via HTTPS or localhost in a browser with AudioWorklet support.';
    return;
  }
  let context;
  try { context = new AudioContext({sampleRate: 24000}); }
  catch { state.textContent = 'This device cannot open 24 kHz audio.'; return; }
  const call = {context, abort: new AbortController(), nextOutput: 0, playing: new Set(), timeline: []};
  active = call;
  start.disabled = token.disabled = question.disabled = consent.disabled = true;
  stop.disabled = false;
  stop.focus();
  state.textContent = 'Connecting to OpenAI Realtime…';
  call.timer = setTimeout(() => finish(call, 'Connection timed out.'), 20000);
  try {
    await context.resume();
    if (active !== call) return;
    if (context.sampleRate !== 24000) throw Error('24 kHz sampling is unavailable.');
    const ticket = await getTicket(call);
    if (active !== call) return;
    const target = new URL('./stream', location.href);
    target.protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
    const socket = new WebSocket(target, [ticket.protocol, 'ticket.' + ticket.ticket]);
    call.socket = socket;
    socket.binaryType = 'arraybuffer';
    socket.onmessage = async ({data}) => {
      if (active !== call) return;
      try {
        if (typeof data === 'string') {
          const control = JSON.parse(data);
          if (!control || typeof control !== 'object' || Array.isArray(control)) return;
          if (control.type === 'audio_start') {
            call.turn = control.turn;
            call.timeline = [];
          }
          if (control.type === 'interrupt') {
            if (control.turn !== call.turn) throw Error('Playback progress lost.');
            const rendered = context.getOutputTimestamp?.().contextTime ??
              Math.max(0, context.currentTime - (context.outputLatency || 0));
            const heard = call.timeline.reduce((sum, segment) =>
              sum + Math.max(0, Math.min(segment.duration, rendered - segment.start)), 0);
            const playing=[...call.playing];call.playing.clear();
            for (const source of playing){try{source.stop();}catch{}}
            call.nextOutput = context.currentTime;
            call.timeline = [];
            socket.send(JSON.stringify({type:'played',turn:call.turn,ms:Math.floor(heard*1000)}));
          }
          if (control.type === 'turn_ended' && control.status === 'incomplete') state.textContent = 'Response incomplete. You can ask again.';
          if (control.type === 'closed') finish(call, 'The server closed this voice session.');
          if (control.type === 'ready' && !call.stopping) {
            clearTimeout(call.timer);
            await capture(call);
          }
          return;
        }
        if (call.stopping) return;
        if (!(data instanceof ArrayBuffer)) return;
        if (data.byteLength>48000*2) return; // >2s at 24kHz: drop before converting
        const pcm = new Int16Array(data.byteLength % 2 ? data.slice(0, data.byteLength - 1) : data);
        // Drop empty/truncated frames instead of letting a zero-length
        // AudioBuffer throw and end the whole call.
        if (!pcm.length) return;
        const buffer = context.createBuffer(1, pcm.length, 24000);
        const output = buffer.getChannelData(0);
        for (let i = 0; i < pcm.length; i++) output[i] = pcm[i] / 32768;
        const source = context.createBufferSource();
        call.playing.add(source);
        source.onended = () => call.playing.delete(source);
        source.buffer = buffer;
        source.connect(context.destination);
        call.nextOutput = Math.max(context.currentTime, call.nextOutput);
        if (!call.turn || call.nextOutput > context.currentTime + 120 || call.timeline.length>=600 || call.playing.size>=600) throw Error('Playback queue full.');
        source.start(call.nextOutput);
        call.timeline.push({start:call.nextOutput,duration:buffer.duration});
        call.nextOutput += buffer.duration;
      } catch { finish(call, 'Audio or connection error. Call ended.'); }
    };
    socket.onclose = () => finish(call, 'Disconnected without confirmation from the voice service.');
    socket.onerror = () => finish(call, 'Could not connect. Check your network and service capacity.');
  } catch (err) { finish(call, typeof err?.message==='string'&&err.message?err.message:'Call unavailable. Please try again.'); }
});

stop.addEventListener('click', () => {
  const call = active;
  if (!call) return;
  call.stopping = true;
  call.stream?.getTracks().forEach(track => track.stop());
  if (call.socket?.readyState !== WebSocket.OPEN) return finish(call, 'Call cancelled.');
  try { call.socket.send('stop'); } catch { return finish(call, 'Call ended locally.'); }
  stop.disabled = true;
  state.textContent = 'Ending call…';
  clearTimeout(call.timer);
  call.timer = setTimeout(() => finish(call, 'Call ended locally. No server confirmation received.'), 5000);
});
window.addEventListener('pagehide', () => { if (active) finish(active, 'Call ended.'); });
