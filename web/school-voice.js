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
    state.textContent = '已连接练习会话，点击开始通话后将请求麦克风权限。';
  } else if (message?.type === 'school.voice.ticket' && awaitingTicket?.id === message.requestId) {
    if (message.value?.protocol === 'cs.voice.v2' && typeof message.value.ticket === 'string') {
      awaitingTicket.resolve(message.value);
    } else {
      awaitingTicket.reject(Error('练习会话未能签发票据（HTTP ' + (message.status || 503) + '）。'));
    }
  } else if (message?.type === 'school.voice.signedOut' && linked) {
    if (active) finish(active, '练习会话已关闭。');
    linked = false;
    consent.checked = false;
    token.required = !personal;
    token.closest('p').hidden = personal;
    question.readOnly = false;
    question.value = '';
    state.textContent = personal?'练习已关闭。可以重新选择题目。':'练习会话已关闭，须重新登录。';
  }
});
if (window.opener) window.opener.postMessage({type:'school.voice.hello'},location.origin);

async function getTicket(call) {
  if (linked) {
    if (!window.opener || window.opener.closed) throw Error('请从练习页面重新进入。');
    const id = crypto.randomUUID();
    try {
      return await new Promise((resolve,reject) => {
        awaitingTicket = {id,resolve,reject};
        call.abort.signal.addEventListener('abort', () => reject(Error('通话已取消。')), {once:true});
        window.opener.postMessage({type:'school.voice.requestTicket',requestId:id,consent:consent.checked},location.origin);
      });
    } finally { if (awaitingTicket?.id === id) awaitingTicket = null; }
  }
  const response = await fetch('./tickets', {
    method:'POST',headers:{...(personal?{'X-CS-Workspace':'student'}:{'Authorization':'Bearer '+token.value.trim()}),'Content-Type':'application/json'},
    body:JSON.stringify({consent:consent.checked,question_id:question.value.trim() || null}),
    signal:call.abort.signal,cache:'no-store',
  });
  if (!response.ok) throw Error('语音服务未能签发通话票据（HTTP '+response.status+'）。');
  return response.json();
}

function finish(call, message) {
  if (call !== active) return;
  active = null;
  clearTimeout(call.timer);
  call.abort.abort();
  call.stream?.getTracks().forEach(track => track.stop());
  call.socket?.close();
  call.context.close().catch(() => {});
  start.disabled = false;
  stop.disabled = true;
  question.disabled = false;
  token.disabled = false;
  consent.checked = consent.disabled = false;
  state.textContent = message;
}

async function capture(call) {
  state.textContent = '允许使用麦克风后即可开始讲话。';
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
  const input = call.context.createMediaStreamSource(stream);
  const encoder = new AudioWorkletNode(call.context, 'school-pcm');
  input.connect(encoder).connect(call.context.destination);
  encoder.port.onmessage = ({data}) => {
    if (active !== call || call.stopping || call.socket.readyState !== WebSocket.OPEN) return;
    if (call.socket.bufferedAmount > 48000) {
      finish(call, '上传延迟过高，通话已结束。');
      return;
    }
    call.socket.send(data);
  };
  state.textContent = '通话中。';
}

form.addEventListener('submit', async event => {
  event.preventDefault();
  if (active || !consent.checked) return;
  if (!navigator.mediaDevices || !window.AudioContext || !window.AudioWorkletNode) {
    state.textContent = '此浏览器需要通过 HTTPS 或本机地址打开，并支持 AudioWorklet。';
    return;
  }
  let context;
  try { context = new AudioContext({sampleRate: 24000}); }
  catch { state.textContent = '此设备无法打开 24 kHz 音频。'; return; }
  const call = {context, abort: new AbortController(), nextOutput: 0, playing: new Set(), timeline: []};
  active = call;
  start.disabled = token.disabled = question.disabled = consent.disabled = true;
  stop.disabled = false;
  state.textContent = '正在连接 OpenAI Realtime…';
  call.timer = setTimeout(() => finish(call, '连接超时。'), 20000);
  try {
    await context.resume();
    if (context.sampleRate !== 24000) throw Error('此设备不支持 24 kHz 采样率。');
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
          if (control.type === 'audio_start') {
            call.turn = control.turn;
            call.timeline = [];
          }
          if (control.type === 'interrupt') {
            if (control.turn !== call.turn) throw Error('语音播放进度失效。');
            const rendered = context.getOutputTimestamp?.().contextTime ??
              Math.max(0, context.currentTime - (context.outputLatency || 0));
            const heard = call.timeline.reduce((sum, segment) =>
              sum + Math.max(0, Math.min(segment.duration, rendered - segment.start)), 0);
            for (const source of call.playing) source.stop();
            call.nextOutput = context.currentTime;
            call.timeline = [];
            socket.send(JSON.stringify({type:'played',turn:call.turn,ms:Math.floor(heard*1000)}));
          }
          if (control.type === 'turn_ended' && control.status === 'incomplete') state.textContent = '这次回复未完成，可以继续提问。';
          if (control.type === 'closed') finish(call, '服务器已关闭本次 OpenAI 语音连接。');
          if (control.type === 'ready' && !call.stopping) {
            clearTimeout(call.timer);
            await capture(call);
          }
          return;
        }
        if (call.stopping) return;
        const pcm = new Int16Array(data);
        const buffer = context.createBuffer(1, pcm.length, 24000);
        const output = buffer.getChannelData(0);
        for (let i = 0; i < pcm.length; i++) output[i] = pcm[i] / 32768;
        const source = context.createBufferSource();
        call.playing.add(source);
        source.onended = () => call.playing.delete(source);
        source.buffer = buffer;
        source.connect(context.destination);
        call.nextOutput = Math.max(context.currentTime, call.nextOutput);
        if (!call.turn || call.nextOutput > context.currentTime + 120) throw Error('播放队列超过上限。');
        source.start(call.nextOutput);
        call.timeline.push({start:call.nextOutput,duration:buffer.duration});
        call.nextOutput += buffer.duration;
      } catch { finish(call, '音频设备或传输发生错误，通话已结束。'); }
    };
    socket.onclose = () => finish(call, '语音连接已关闭，未收到语音服务结束确认。');
    socket.onerror = () => finish(call, '未能建立语音连接，请检查服务容量及网络。');
  } catch (err) { finish(call, err.message); }
});

stop.addEventListener('click', () => {
  const call = active;
  if (!call) return;
  call.stopping = true;
  call.stream?.getTracks().forEach(track => track.stop());
  if (call.socket?.readyState !== WebSocket.OPEN) return finish(call, '通话已取消。');
  call.socket.send('stop');
  stop.disabled = true;
  state.textContent = '正在结束通话…';
  clearTimeout(call.timer);
  call.timer = setTimeout(() => finish(call, '本机通话已结束，未收到服务端结束确认。'), 5000);
});
window.addEventListener('pagehide', () => { if (active) finish(active, '通话已结束。'); });
