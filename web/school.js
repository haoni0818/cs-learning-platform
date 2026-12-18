'use strict';
const el = id => document.getElementById(id);
const personal = el('personal-entry');
const previewId = /^#view=([0-9a-f]{32})$/.exec(location.hash)?.[1];
const localRole = new URLSearchParams(location.search).get('view')==='teacher' ? 'teacher' : previewId || 'student';
// An operator may switch between two preview links in the same browser tab.
// Never keep the prior learner's credentials when a new slot is selected.
if(personal && localRole!=='teacher')window.addEventListener('hashchange',()=>{
  const next=/^#view=([0-9a-f]{32})$/.exec(location.hash)?.[1];
  if(next&&next!==previewId)location.reload();
  else if(previewId&&!next)history.replaceState(null,'','#view='+previewId);
});
let token = '', replay = null, current = null, illustration = null, generation = 0;
let sessionTag = '';
function authHeaders() {
  if (personal) return {'X-CS-Workspace':localRole};
  if (token) return {Authorization:'Bearer '+token};
  return sessionTag ? {'X-CS-Session-Tag':sessionTag} : {};
}
function loginMessage() {
  return personal ? '请双击「打开本机平台」恢复本机会话。' : '登录已过期，请重新登录。';
}
const inform = message => { el('notice').textContent = message; };
async function api(path, method = 'GET', body, metadata) {
  const opts = {method, headers:authHeaders(),cache:'no-store'};
  if (body !== undefined) {
    opts.headers['Content-Type'] = 'application/json';
    opts.body = JSON.stringify(body);
  }
  opts.signal = AbortSignal.timeout(35000);
  const response = await fetch(path,opts);
  if (!response.ok) {
    if (response.status===401 && method!=='DELETE') closeAccountPage('expired');
    const detail = await response.json().catch(() => ({}));
    const message = response.status === 401 ? loginMessage() : detail.detail;
    const error = new Error(message || '请求失败，请重试。');
    error.status = response.status;
    throw error;
  }
  if (metadata) metadata.total=Number(response.headers.get('X-Queue-Total'));
  return response.json();
}
function click(element, action, eventName = 'click') {
  element.addEventListener(eventName, async event => {
    event.preventDefault();
    const button = event.submitter || element;
    button.disabled = true;
    inform('');
    try { await action(); } catch (e) { inform(e.message); }
    finally { button.disabled = false; }
  });
}
function text(parent, tag, content) {
  const node = document.createElement(tag);
  node.textContent = content;
  parent.append(node);
  return node;
}

const navigation = window.SchoolNavigation;
const drafts = new Map(), pendingSubmissions = new Map();
let saving = false;
let role = '', lastSubmitted = null, heartbeat = null;
let leaving = false;
const studentCards = new Map(), reviewCards = new Map();
function showSubmission(message, error = false) {
  el('submit-state').textContent = message;
  el('submit-state').classList.toggle('error',error);
}
async function loadQuestion(attempt) {
  const run = ++generation, id = el('item').value;
  if(el('sm-context').dataset.question!==id)el('sm-context').hidden=true;
  AttemptHistory.reset();
  if (current) drafts.set(current,el('answer').value);
  current = replay = null;
  el('question').hidden = el('editor').hidden = el('history-section').hidden = true;
  el('title').textContent='加载中…';
  el('series').textContent='';
  showSubmission('');
  el('illustration').hidden = el('zoom').hidden = true;
  el('illustration').removeAttribute('src');
  if (illustration) { URL.revokeObjectURL(illustration); illustration = null; }
  if (!id) return;
  const q = await api('/v1/questions/'+encodeURIComponent(id));
  if (run !== generation) return;
  current = q.id;
  replay = pendingSubmissions.get(current) || null;
  el('answer').value = drafts.get(current) || '';
  el('answer').placeholder=q.paper===4 ? '在本地完成程序后，按题号粘贴代码与说明。' :
    '按原卷小题编号分行作答，例如 (a)、(b)…';
  el('prompt').textContent = q.prompt;
  navigation.question(q);
  const previous=AttemptHistory.openQuestion(current,attempt);
  el('image-message').textContent = q.has_image ? '正在载入原卷…' : '';
  if (!q.has_image) return previous;
  let url;
  try {
    const response = await fetch('/v1/questions/'+encodeURIComponent(id)+'/image',{
      headers:authHeaders(),cache:'no-store',signal:AbortSignal.timeout(15000)
    });
    if (!response.ok) throw Error('原图暂时不可用');
    const blob = await response.blob();
    if (run !== generation) return;
    url = URL.createObjectURL(blob);
    const image = el('illustration');
    image.src = url;
    await image.decode();
    if (run !== generation) { URL.revokeObjectURL(url); return; }
    illustration = url;
    navigation.mode(el('view-scan').getAttribute('aria-pressed')==='true');
    el('image-message').textContent = '';
  } catch {
    if (url) URL.revokeObjectURL(url);
    if (run !== generation) return;
    el('view-scan').disabled=true;
    navigation.mode(false);
    el('image-message').textContent = '原图暂时无法载入，已展开文字版。';
  }
  await previous;
}
function openImage(url=illustration,title=el('series').textContent+' · '+el('title').textContent) {
  if (!url) return;
  el('viewer-title').textContent=title;
  const image = el('large-image');
  image.src = url;
  el('viewer').showModal();
  scaleImage(1);
  image.parentElement.scrollTo(0,0);
}
el('illustration').addEventListener('click',()=>openImage());
el('zoom').addEventListener('click',()=>openImage());
el('close-image').addEventListener('click',()=>el('viewer').close());
let scaleFactor=1;
function scaleImage(factor) {
  const img=el('large-image'), area=img.parentElement;
  const priorWidth=img.offsetWidth || 1;
  const x=(area.scrollLeft+area.clientWidth/2)/priorWidth;
  const y=(area.scrollTop+area.clientHeight/2)/(img.offsetHeight || 1);
  const original=factor===null;
  img.classList.toggle('original',original);
  scaleFactor=original ? img.naturalWidth/Math.max(area.clientWidth,1) : Math.min(5,Math.max(1,factor));
  img.style.maxWidth='none';
  img.style.width=original?'auto':scaleFactor*100+'%';
  el('magnification').textContent=Math.round(100*scaleFactor)+'%';
  el('zoom-out').disabled=scaleFactor<=1;
  el('zoom-in').disabled=scaleFactor>=5;
  el('scale').textContent=original || scaleFactor!==1 ? '适应窗口' : '原始尺寸';
  if (factor===1) area.scrollTo(0,0);
  else area.scrollTo(x*img.offsetWidth-area.clientWidth/2,y*img.offsetHeight-area.clientHeight/2);
}
el('zoom-in').addEventListener('click',()=>scaleImage(scaleFactor+.5));
el('zoom-out').addEventListener('click',()=>scaleImage(scaleFactor-.5));
el('scale').addEventListener('click',()=>scaleImage(
  el('large-image').classList.contains('original') || scaleFactor!==1 ? 1 : null
));
async function list() {
  const all=[];
  let cursor='';
  do {
    const page=await api('/v1/questions?'+new URLSearchParams({after:cursor,limit:'100'}));
    all.push(...page.items);
    cursor=page.next;
  } while (cursor && !leaving);
  if (!all.length) inform('暂无开放的练习。');
  return all;
}
function buildTutor(card, attemptId) {
  const details = text(card,'details','');
  details.className = 'tutor';
  text(details,'summary','请教 AI 导师');
  const dialogue = text(details,'div','');
  const suggestions = text(details,'div','');
  suggestions.className='suggestions';
  const input = text(details,'input','');
  input.maxLength = 2000;
  input.className = 'form-control';
  input.setAttribute('aria-label','关于此次作答的问题');
  input.placeholder = '例如：给我一个提示，先别告诉我答案';
  for (const [label,question] of [
    ['给我提示','请只给一个让我继续思考的提示，先不揭晓答案。'],
    ['解释题意','用简单中文解释题目要我做什么，保留关键英文术语。'],
    ['出一道变式','出一道考查相同知识点的短题，让我先独立尝试。']
  ]) {
    const suggestion = text(suggestions,'button',label);
    suggestion.type='button';
    suggestion.addEventListener('click',()=>{
      if (input.disabled) return;
      input.value=question;
      suggestions.hidden=true;
      input.focus();
    });
  }
  input.addEventListener('input',()=>{ suggestions.hidden=!!input.value; });
  function option(message) {
    const label = text(details,'label',message);
    const box = document.createElement('input');
    box.type = 'checkbox';
    box.className='form-check-input';
    label.prepend(box);
    return box;
  }
  const consent = option('同意将本题、已去除个人信息的提问及相关匿名学习证据发给 OpenAI。');
  const include = option('同时分享这次作答');
  const button = text(details,'button','请教导师');
  button.className='btn btn-outline-primary';
  const status = text(details,'p','');
  status.className = 'form-error';
  status.setAttribute('role','status');
  let pending;
  click(button,async () => {
    const message = input.value.trim();
    if (!message) { status.textContent = '请先输入问题。'; input.focus(); return; }
    if (!consent.checked) { status.textContent = '请先确认本轮提问的分享范围。'; return; }
    if (!pending || pending.message !== message || pending.include_answer !== include.checked) {
      pending = {request_id:crypto.randomUUID(),message,consent:true,include_answer:include.checked};
    }
    status.textContent = '';
    button.textContent = '导师正在思考…';
    input.disabled = consent.disabled = include.disabled = true;
    try {
      const reply = await api('/v1/attempts/'+attemptId+'/tutor','POST',pending);
      text(dialogue,'p','我问 · '+message);
      text(dialogue,'pre',reply.reply);
      input.value = '';
      suggestions.hidden=false;
      pending = null;
      consent.checked = include.checked = false;
    } catch (error) {
      if (error.status === 409) pending = null;
      status.textContent = error.message;
    } finally {
      button.textContent = '请教导师';
      input.disabled = consent.disabled = include.disabled = false;
    }
  });
}
function buildAttempt(row) {
  const card = document.createElement('article');
  const head = text(card,'div','');
  card.dataset.question = row.question_id;
  card.dataset.attemptId = row.id;
  text(head,'h3','我的作答');
  head.title=row.question_id;
  const date = new Date(row.created_at);
  text(head,'time',date.toLocaleString('zh-CN',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit',second:'2-digit'}));
  const answer = text(card,'details','');
  answer.className='attempt-answer';
  const source=navigation.describe({id:row.question_id}).label;
  const reference=text(head,'button','原题 · '+source);
  reference.type='button';
  reference.className='attempt-source';
  reference.title='对照原题';
  reference.addEventListener('click',()=>{
    if (current!==row.question_id) return;
    if (illustration) openImage(illustration,source);
    else {
      navigation.mode(false);
      el('question').scrollIntoView({block:'start'});
    }
  });
  text(answer,'summary','查看我的作答');
  text(answer,'pre',row.answer);
  const outcome = text(card,'div','');
  outcome.className = 'outcome';
  outcome.setAttribute('role','status');
  const actions=text(card,'div','');
  actions.className='attempt-actions';
  const edit=text(actions,'button','载入订正');
  edit.type='button';
  edit.className='btn btn-sm load-answer';
  const forward=text(actions,'button','直接交给教师');
  forward.type='button';
  forward.className='btn btn-sm btn-outline-primary forward-answer';
  forward.title='将这份原作答交给教师，不会发送给 OpenAI';
  const status=text(card,'p','');
  status.className='attempt-notice';
  status.setAttribute('role','status');
  const view={card,outcome,forward,status,row};
  edit.addEventListener('click',()=>{
    if (saving || leaving || current!==row.question_id) return;
    const field=el('answer');
    if (field.value && field.value!==row.answer) {
      status.textContent='作答区已有不同的草稿。请先保存或清空草稿，再载入这份作答。';
      return;
    }
    status.textContent='';
    field.value=row.answer;
    field.dispatchEvent(new Event('input'));
    navigation.showPane('write');
    field.focus();
  });
  forward.addEventListener('click',()=>submitAttempt('teacher',view));
  buildTutor(card,row.id);
  return view;
}

function showAIResult(outcome,row) {
  const header=text(outcome,'div','');
  header.className='ai-summary';
  const score=text(header,'strong','AI 评分 · ');
  score.className='ai-score';
  text(score,'span',row.ai_score);
  score.append(' / '+row.max_marks+' 分');
  text(header,'small','练习参考');
  const bar=text(outcome,'progress','');
  bar.className='ai-meter';
  bar.max=row.max_marks;
  bar.value=row.ai_score;
  bar.setAttribute('aria-label','本题 AI 得分');
  if (row.ai_feedback) text(outcome,'pre',row.ai_feedback).className='ai-feedback';
  const points=Array.isArray(row.ai_points) ? row.ai_points.filter(p=>
    p && typeof p.part==='string' && Number.isInteger(p.awarded) && typeof p.feedback==='string') : [];
  if (points.length) {
    text(outcome,'h4','分项反馈');
    const list=text(outcome,'ul','');
    list.className='ai-points';
    for (const point of points) {
      const line=text(list,'li','');
      line.className='ai-point';
      const section=text(line,'div','');
      text(section,'strong',point.part);
      text(section,'span',point.awarded+' 分').className=point.awarded===0 ? 'no-credit' : 'earned';
      if (point.feedback) text(line,'p',point.feedback);
    }
  }
}
function updateAttempt(view,row) {
  view.row=row;
  const outcome = view.outcome;
  const assessed=Number.isInteger(row.ai_score) && row.ai_score>=0 && row.ai_score<=row.max_marks;
  view.forward.hidden=!row.practice_only || row.phase!=='review' || assessed || !!row.revision;
  const key=JSON.stringify([row.phase,row.revision,row.study_tip,row.status_message,row.self_feedback,
    row.ai_score,row.max_marks,row.ai_feedback,row.ai_points,row.score,row.feedback,row.teacher_points]);
  if (view.version===key) return;
  view.version=key;
  outcome.replaceChildren();
  outcome.dataset.phase=row.phase;
  outcome.classList.toggle('pending',['queued','grading','retry'].includes(row.phase));
  outcome.classList.toggle('ai-result',assessed && !row.revision);
  if (row.revision) {
    text(outcome,'strong','教师评分 · '+row.score+' / '+row.max_marks+' 分');
    text(outcome,'pre',row.feedback);
    if(row.teacher_points?.length){
      const scores=text(outcome,'div','');
      scores.className='part-awards';
      scores.setAttribute('aria-label','教师分项评分');
      for(const p of row.teacher_points){
        text(scores,'span',p.part+'  '+p.awarded+'/'+p.max_marks).className=
          p.awarded===p.max_marks?'part-full':'part-mark';
      }
    }
    if (assessed) {
      const earlier=text(outcome,'details','');
      text(earlier,'summary','查看此前的 AI 评分');
      showAIResult(earlier,row);
    }
  } else if (assessed) {
    showAIResult(outcome,row);
    if (row.study_tip && !row.ai_feedback) text(outcome,'p',row.study_tip);
  } else if (row.self_feedback) {
    text(outcome,'strong','自主练习 · AI 自查提示');
    text(outcome,'pre',row.self_feedback);
  } else {
    text(outcome,'strong',row.status_message);
    if (row.ai_feedback) text(outcome,'pre',row.ai_feedback).className='ai-feedback';
    else if (row.study_tip) text(outcome,'p',row.study_tip);
  }
  if (row.revision||assessed) window.Community?.attach(outcome,row);
}
// Retain the card and its controls when only the grading state has changed.
function renderRows(rows,total) {
  const learner = role === 'student';
  const container = el(learner ? 'history' : 'reviews');
  const cards = learner ? studentCards : reviewCards;
  const present = new Set(rows.map(row => row.id));
  for (const [id,view] of cards) {
    if (!present.has(id)) { view.dispose?.(); view.card.remove(); cards.delete(id); }
  }
  const empty = container.querySelector('.empty');
  if (learner || rows.length) empty?.remove();
  else if (!empty) text(container,'p','已完成当前队列的批改。').className='empty';
  for (const [index,row] of rows.entries()) {
    let view = cards.get(row.id);
    if (!view) {
      view = learner ? buildAttempt(row) : Reviews.build(row);
      cards.set(row.id,view);
    }
    if (container.children[index]!==view.card)
      container.insertBefore(view.card,container.children[index] || null);
    if (learner) updateAttempt(view,row);
    else Reviews.update(view,row);
  }
  if (!learner) Reviews.render(rows,reviewCards,total);
}
let syncing = false, dirty = false, retryTimer;
async function syncRows() {
  dirty = true;
  if (syncing || !role || leaving) return;
  syncing = true;
  try {
    while (dirty && !leaving) {
      dirty = false;
      const meta={};
      if(role==='student')await AttemptHistory.synchronize();
      else{
        const rows=await api('/v1/teacher/queue','GET',undefined,meta);
        if(!leaving)renderRows(rows,meta.total);
      }
      if (leaving) return;
      if (lastSubmitted && studentCards.has(lastSubmitted)) {
        const card = studentCards.get(lastSubmitted).card;
        if (!el('answer').value && !card.contains(document.activeElement)) {
          card.scrollIntoView({block:'nearest'});
        }
        lastSubmitted = null;
      }
      if (connected) el('connection').textContent = '';
    }
  } catch (error) {
    el('connection').textContent = error.status === 401 ? error.message : '进度同步中断，正在自动恢复…';
    clearTimeout(retryTimer);
    if (error.status !== 401) retryTimer = setTimeout(syncRows,2500);
  } finally { syncing = false; }
}
let connected = false;
const stopUpdates = new AbortController();
async function watchAttempts() {
  let backoff = 1000;
  while (!leaving) {
    const streamController = new AbortController();
    const abortStream = () => streamController.abort();
    stopUpdates.signal.addEventListener('abort',abortStream,{once:true});
    let timeout = setTimeout(abortStream,20000);
    try {
      const response = await fetch('/v1/attempt-events',{
        headers:{...authHeaders(),Accept:'text/event-stream'},
        cache:'no-store',signal:streamController.signal
      });
      if (response.status === 401) {
        closeAccountPage('expired');
        el('connection').textContent = loginMessage();
        return;
      }
      if (!response.ok || !response.body) throw Error('实时连接暂不可用');
      const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
      window.Community?.changed();
      window.StudyPlan?.clubChanged();
      window.ExamBadges?.sync();
      window.PeerCheck?.sync();
      let buffer = '';
      while (!leaving) {
        const {value,done} = await reader.read();
        if (done) break;
        connected = true;
        backoff = 1000;
        clearTimeout(timeout);
        timeout = setTimeout(abortStream,35000);
        buffer += value;
        const events = buffer.split('\n\n');
        buffer = events.pop();
        if(events.includes('data: club')){
          window.Community?.changed();
          window.StudyPlan?.clubChanged();
            window.PeerCheck?.sync();
        }
        if (events.includes('data: sync')) {
          syncRows();
          window.Community?.gradeChanged();
          window.ExamBadges?.sync();
            window.PeerCheck?.sync();
          window.Insights?.changed();
          window.StudyPlan?.changed();
        }
      }
    } catch {
      // On a broken stream fetch the latest durable state, then resubscribe.
    } finally {
      connected = false;
      clearTimeout(timeout);
      stopUpdates.signal.removeEventListener('abort',abortStream);
      streamController.abort();
    }
    if (leaving) return;
    el('connection').textContent = '正在恢复实时连接，作答记录会自动同步。';
    syncRows();
    await new Promise(resolve=>setTimeout(resolve,backoff));
    backoff = Math.min(backoff*2,12000);
  }
}
document.addEventListener('visibilitychange',()=>{
  if (!document.hidden && role && !leaving) syncRows();
});
async function authenticateToken(access) {
  token=access;
  try { return await api('/v1/session'); }
  catch (error) { token=''; throw error; }
}
async function enterWorkspace(who) {
  if (personal) {
    try { who=await api('/v1/session'); }
    catch (error) {
      personal.textContent=error.status ? error.message : '工作台暂时无法连接，请双击「打开本机平台」。';
      return;
    }
  }
  role = who.role;
  if (!personal && !token) sessionTag=who.session_tag || '';
  el('open-voice').hidden=!personal&&!token;
  updateAIStatus(who);
  if (personal) {
    personal.hidden=true;
    const teacher = role==='teacher';
    window.name='cs-personal-'+localRole;
    document.title=(teacher?'教师':'学生')+' · CS Learning';
    const login=text(el('role-name').parentElement,'a','学生登录');
    login.id='student-login-link';
    login.className='btn btn-sm';
    login.href='/?login=1';
    login.target='_blank';
    login.rel='noopener noreferrer';
    const link=text(el('role-name').parentElement,'a',teacher?'学生端':'教师端');
    link.className='btn btn-sm btn-outline-primary profile-switch';
    link.id='switch-view';
    link.href=teacher?'/':'/?view=teacher';
    link.target='cs-personal-'+(teacher?'student':'teacher');
    link.addEventListener('click',event=>{
      const other=window.open('',link.target);
      if (!other) return;
      event.preventDefault();
      try {
        if (other.location.href!==link.href) other.location.replace(link.href);
      } catch { other.location=link.href; }
      other.focus();
    });
  } else {
    el('credential').value='';
    el('student-login').hidden=true;
    el('out').hidden=false;
  }
  navigation.init(role==='teacher');
  window.Materials?.mount(role==='teacher');
  window.Community?.mount(role==='teacher');
  window.Insights?.mount(role==='teacher');
  if (personal && role==='student') el('role-name').textContent='学生';
  if (role==='teacher') {
    el('staff').hidden=false;
    window.SchoolCatalog.mount(api,path=>fetch(path,{headers:authHeaders(),cache:'no-store'}));
    window.addEventListener('hashchange',()=>{
      if (leaving || role!=='teacher') return;
      if (location.hash==='#materials') el('materials-link')?.click();
      if (location.hash==='#class' && !el('class-link').hidden) el('class-link').click();
    });
    if(location.hash==='#materials')el('materials-link')?.click();
    Revision.staff().catch(()=>inform('班级列表暂时无法读取。'));
    if(location.hash==='#insights')window.Insights?.open();
    if(location.hash==='#transfer')window.Insights?.open('transfer');
    if(location.hash==='#community')window.Community?.open();
    if(location.hash==='#relay')window.Community?.relay();
    if(location.hash==='#checkpoint')window.Community?.checkpoint();
  } else {
    const home=await api('/v1/revision').catch(()=>null);
    if (home?.enabled) Revision.student(home);
    else {
      el('study').hidden=false;
      if(home)Revision.basic();
      if (!home) inform('复习记录暂时无法读取。');
    }
    heartbeat=setInterval(refreshPresence,25000);
    async function loadIndex() {
      let items;
      try { items=await list(); }
      catch (error) {
        if (leaving) return;
        inform(error.status===401 ? error.message : '题目目录暂不可用，正在尝试恢复…');
        if (error.status!==401) setTimeout(loadIndex,4000);
        return;
      }
      if (leaving) return;
      inform('');
      await navigation.setItems(items);
      if (home?.enabled) Revision.ready(items);
      window.StudyPlan?.ready(items);
    }
    // Apply the starting tab once, before the paginated catalog loads. A slow
    // question image or index must never overwrite a newer user selection.
    if(['#today','#tasks','#map','#progress','#chapter1','#recall'].includes(location.hash)){
      if(home?.enabled)window.StudyPlan.tab(location.hash.slice(1));
      else window.StudyPlan?.go(location.hash.slice(1));
    }
    if(location.hash==='#parts')window.StudyMap.parts();
    window.addEventListener('hashchange',()=>{
      if(location.hash==='#daily'&&!leaving)window.Daily?.open();
      if(location.hash==='#parts'&&!leaving)window.StudyMap.parts();
      if(location.hash==='#achievements'&&!leaving)window.Community?.achievements();
      if(!leaving&&['#today','#tasks','#map','#progress','#chapter1','#recall'].includes(location.hash))window.StudyPlan?.go(location.hash.slice(1));
    });
    AttemptHistory.init();
    const initial=syncRows();
    watchAttempts();
    await initial;
    await loadIndex();
    if(location.hash==='#community')window.Community?.open();
    if(location.hash==='#flashcards')window.Community?.open();
    if(location.hash==='#achievements')window.Community?.achievements();
    if(location.hash==='#creator')window.Community?.creator();
    if(location.hash==='#impact')window.Community?.impact();
    if(location.hash==='#relay')window.Community?.relay();
    if(location.hash==='#checkpoint')window.Community?.checkpoint();
    if(location.hash==='#daily')window.Daily?.open();
    return;
  }
  watchAttempts();
}
if (personal && location.hash.startsWith('#invite=')) location.replace('/?login=1'+location.hash);
else if (personal) enterWorkspace().catch(()=>inform('未能进入工作台，请重新打开本机平台。'));
else Accounts.mount(enterWorkspace,authenticateToken,()=>closeAccountPage('changed'))
  .catch(()=>inform('登录入口暂时不可用，请重新打开页面。'));
function updateAIStatus(who) {
  el('ai-status').textContent='OpenAI 项目密钥尚未配置。题库、交卷与教师批改可用。';
  el('ai-status').hidden=who.ai_key_configured!==false;
}
async function refreshPresence() {
  if (!role || leaving) return;
  try { updateAIStatus(await api('/v1/session')); }
  catch (error) { inform(error.message); }
}
let voiceWindow = null;
function detachVoice() {
  if (voiceWindow && !voiceWindow.child.closed) {
    voiceWindow.child.postMessage({type:'school.voice.signedOut'},location.origin);
  }
  voiceWindow = null;
}
el('open-voice').addEventListener('click', () => {
  if (role!=='student' || leaving || !current) return;
  if (voiceWindow && !voiceWindow.child.closed && voiceWindow.question === current) {
    voiceWindow.child.focus();
    return;
  }
  detachVoice();
  const child = window.open('/v1/voice/', '_blank');
  if (child) voiceWindow = {child,question:current};
  else inform('请允许此页面打开校内语音窗口。');
});
window.addEventListener('message', async event => {
  const session = voiceWindow;
  if (!session || event.origin !== location.origin || event.source !== session.child || role!=='student' || leaving) return;
  try { if (session.child.location.pathname !== '/v1/voice/') return; }
  catch { return; }
  if (event.data?.type === 'school.voice.hello') {
    session.child.postMessage({type:'school.voice.attached',question:session.question},location.origin);
  }
  if (event.data?.type === 'school.voice.requestTicket' && event.data.consent === true && typeof event.data.requestId === 'string') {
    const response = {type:'school.voice.ticket',requestId:event.data.requestId};
    try { response.value = await api('/v1/voice/tickets','POST',{question_id:session.question, consent:true}); }
    catch (error) { response.status = error.status || 503; }
    if (session === voiceWindow && !session.child.closed) session.child.postMessage(response,location.origin);
  }
});
window.addEventListener('pagehide',detachVoice);
function closeAccountPage(reason) {
  // Only cookie-backed student pages share a login across tabs. Personal previews
  // and bearer sessions have their own identity and must remain independent.
  if (leaving || personal || token || role!=='student') return;
  leaving=true;
  window.PaperDrill?.leave();
  document.body.hidden=true;
  stopUpdates.abort();
  clearTimeout(retryTimer);
  clearInterval(heartbeat);
  detachVoice();
  generation++;
  current=replay=lastSubmitted=null;
  drafts.clear();
  pendingSubmissions.clear();
  studentCards.clear();
  document.querySelectorAll('textarea,input:not([type=radio],[type=checkbox])').forEach(field=>{ field.value=''; });
  location.replace('/?login=1'+(reason ? '&session='+reason : ''));
}
click(el('out'),async () => {
  try { await api('/v1/session','DELETE'); }
  catch (error) {
    if (error.status!==401) throw Error('退出未完成，请检查连接并重试。');
  }
  if (!personal && !token && role==='student') {
    Accounts.announceChange();
    closeAccountPage();
    return;
  }
  leaving = true; window.PaperDrill?.leave(); stopUpdates.abort(); clearTimeout(retryTimer); clearInterval(heartbeat); detachVoice();
  token='';
  location.reload();
});
// Only the explicit AI action authorizes external processing. There is no implicit submit.
el('submission').addEventListener('submit',event=>event.preventDefault());
const submitActions = {'send-answer':'ai','save-answer':'local','send-teacher':'teacher'};
for (const [id,mode] of Object.entries(submitActions)) {
  el(id).addEventListener('click',()=>submitAttempt(mode));
}
async function submitAttempt(mode, source=null) {
  if (saving || leaving || role!=='student' || !current) return;
  if (source && (source.forward.hidden || source.forwarded || source.row.question_id!==current || mode!=='teacher')) return;
  const answer=source ? source.row.answer : el('answer').value.trim();
  if (!answer) {
    showSubmission('请填写作答内容。',true);
    el('answer').focus();
    return;
  }
  const practice=mode!=='teacher', share=mode==='ai';
  const questionId=current;
  let request=source ? source.request : replay;
  if (!request || request.answer!==answer || request.question_id!==questionId ||
      request.ai_grading_consent!==share || request.practice_only!==practice) {
    // A forwarded answer keeps a stable idempotency key across tabs and reloads.
    request={request_id:source ? source.row.id : crypto.randomUUID(),question_id:questionId,answer,practice_only:practice,ai_grading_consent:share};
  }
  if (source) {
    source.request=request;
    source.status.textContent='正在提交这份原作答…';
    source.forward.disabled=true;
  } else {
    replay=request;
    pendingSubmissions.set(questionId,request);
  }
  saving=true;
  const controls=['answer','item','paper',...Object.keys(submitActions)];
  controls.forEach(id=>el(id).disabled=true);
  navigation.submitting(true);
  inform('');
  showSubmission(source ? '' : practice ? '正在保存作答…' : '正在提交给教师…');
  try {
    const saved=await api('/v1/attempts','POST',request);
    if (!saved?.attempt_id) throw Error();
    if (source) {
      source.forwarded=true;
      source.forward.textContent='已交给教师';
      source.status.textContent='这份原作答已提交给教师。';
    } else {
      pendingSubmissions.delete(questionId);
      drafts.delete(questionId);
    }
    if (current===questionId) {
      AttemptHistory.reset();
      lastSubmitted=saved.attempt_id;
      if (!source) {
        replay=null;
        el('answer').value='';
        navigation.answerChanged();
      }
      navigation.showPane('feedback');
      showSubmission(share ? '自主练习已保存。' :
        practice ? '作答已保存，未发送给 OpenAI 或教师。' : '作答已保存并提交给教师。');
    }
    syncRows();
  } catch (error) {
    const message=error.status ? error.message : '暂未收到确认，已保留答案。请重试提交。';
    if (source) source.status.textContent=message;
    else if (current===questionId) showSubmission(message,true);
  } finally {
    saving=false;
    if (source) source.forward.disabled=!!source.forwarded;
    controls.forEach(id=>el(id).disabled=false);
    navigation.submitting(false);
  }
}
