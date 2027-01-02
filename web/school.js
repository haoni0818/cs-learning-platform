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
window.SchoolSession={headers:authHeaders};
function loginMessage() {
  return personal ? 'Restart the local preview to reconnect.' : 'Session expired. Sign in again.';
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
    const raw = detail?.detail;
    const message = response.status === 401 ? loginMessage() :
      typeof raw === 'string' ? raw :
      Array.isArray(raw) ? raw.map(x=>typeof x?.msg==='string'?x.msg:'').filter(Boolean).slice(0,2).join(' ').slice(0,200) : '';
    const error = new Error(message || 'Request failed. Please try again.');
    error.status = response.status;
    throw error;
  }
  if (metadata) metadata.total=Number(response.headers.get('X-Queue-Total'));
  return response.json().catch(() => { const error=new Error('Request failed. Please try again.'); error.status=response.status; throw error; });
}
function click(element, action, eventName = 'click') {
  element.addEventListener(eventName, async event => {
    event.preventDefault();
    const button = event.submitter || element;
    const hadFocus = document.activeElement === button;
    button.disabled = true;
    inform('');
    try { await action(); } catch (e) { inform(typeof e?.message==='string'&&e.message?e.message:'Something went wrong. Please try again.'); }
    finally {
      button.disabled = false;
      // Disabling dropped keyboard focus to body; put it back unless the
      // action moved focus somewhere deliberate in the meantime.
      if (hadFocus && button.isConnected && document.activeElement === document.body)
        button.focus({preventScroll:true});
    }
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
let role = '', lastSubmitted = null;
let leaving = false;
const studentCards = new Map(), reviewCards = new Map();
function showSubmission(message, error = false) {
  el('submit-state').textContent = message;
  el('submit-state').classList.toggle('error',error);
}
// Typeset only a verified, text-only paper. Coordinates and advances come
// from the printed QP. No diagrams, markup or paths are inferred from prose.
let readingURL = null, scanRequest = null;
function renderPaper(pages) {
  const host=el('paper-layout');
  host.replaceChildren();
  if(readingURL){URL.revokeObjectURL(readingURL);readingURL=null;}
  readingURL=paperLayoutURL(pages,host);
  return !!readingURL;
}
function paperLayoutURL(pages,host) {
  if(!Array.isArray(pages)||!pages.length||pages.length>8)return null;
  for(const page of pages){
    if(!page||typeof page!=='object'||!(page.width>0&&page.width<=900)||
       !(page.height>0&&page.height<=1200)||!Array.isArray(page.runs)||
       !page.runs.length||page.runs.length>2000)return null;
  }
  const make=(parent,tag,attrs)=>{
    const node=document.createElementNS('http://www.w3.org/2000/svg',tag);
    for(const [k,v] of Object.entries(attrs))node.setAttribute(k,v);
    parent.append(node);
    return node;
  };
  const w=Math.max(...pages.map(p=>p.width));
  const h=pages.reduce((total,p)=>total+p.height+12,-12);
  const svg=make(host,'svg',{viewBox:'0 0 '+w+' '+h,width:w*2,height:h*2,
    'font-family':'Arial, Helvetica, sans-serif',fill:'#111','aria-label':'Exam question'});
  svg.setAttributeNS('http://www.w3.org/XML/1998/namespace','xml:space','preserve');
  make(svg,'rect',{width:w,height:h,fill:'#fff'});
  let top=0;
  for(const page of pages){
    if(top)make(svg,'rect',{x:0,y:top-7,width:w,height:1,fill:'#dee6e4'});
    const group=make(svg,'g',{transform:'translate(0 '+top+')'});
    for(const run of page.runs){
      if(!Array.isArray(run))continue;
      const [x,y,width,size,style,word]=run;
      if(![x,y,width,size].every(Number.isFinite)||width<=0||size<6||size>24)continue;
      const label=typeof word==='number'&&Number.isFinite(word)?
        '.'.repeat(Math.min(1024,Math.max(0,Math.floor(word)))) :
        typeof word==='string'?word.slice(0,1024):'';
      if(!label)continue;
      const attrs={x,y,'font-size':size,textLength:width,lengthAdjust:'spacingAndGlyphs'};
      if(style&1)attrs['font-weight']='700';
      if(style&2)attrs['font-style']='italic';
      if(style&4)attrs['font-family']='Courier New, monospace';
      make(group,'text',attrs).textContent=label;
    }
    top+=page.height+12;
  }
  return URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(svg)],{type:'image/svg+xml'}));
}
async function originalBlob(id,signal){
  const response=await fetch('/v1/questions/'+encodeURIComponent(id)+'/image',{
    headers:{...authHeaders(),Accept:'image/webp, image/png'},cache:'no-store',
    mode:'same-origin',redirect:'error',signal:AbortSignal.any([signal,AbortSignal.timeout(15000)])
  });
  if(response.status===401)closeAccountPage('expired');
  if(!response.ok)throw Error('Original unavailable');
  const blob=await response.blob();
  if(!['image/png','image/webp'].includes(blob.type))throw Error('Invalid scan');
  return blob;
}
async function requestOriginal(){
  const run=generation,id=current;
  if(!id || illustration || scanRequest || leaving || el('study').hidden || el('desk').hidden ||
     el('view-scan').disabled || el('view-scan').getAttribute('aria-pressed')!=='true')return;
  const control=new AbortController();
  scanRequest=control;
  el('image-message').textContent='Loading the original…';
  let url;
  try {
    const blob=await originalBlob(id,control.signal);
    if(run!==generation || control.signal.aborted)return;
    url=URL.createObjectURL(blob);
    const image=el('illustration');
    image.src=url;
    await image.decode();
    if(run!==generation || control.signal.aborted){URL.revokeObjectURL(url);return;}
    illustration=url;
    el('image-message').textContent='';
    if(el('view-scan').getAttribute('aria-pressed')==='true')navigation.mode(true);
  }catch{
    if(url)URL.revokeObjectURL(url);
    if(run!==generation || control.signal.aborted)return;
    navigation.mode(false);
    el('image-message').textContent=readingURL?'Original unavailable. Select Original to retry.':
      'Original unavailable. The text may omit diagrams. Select Original to retry.';
  }finally{
    if(scanRequest===control)scanRequest=null;
  }
}
async function loadQuestion(attempt) {
  const run = ++generation, id = el('item').value;
  scanRequest?.abort();scanRequest=null;
  el('image-message').textContent='';
  if(el('sm-context').dataset.question!==id)el('sm-context').hidden=true;
  AttemptHistory.reset();
  if (current) drafts.set(current,el('answer').value);
  window.HomeworkEditor.detach();
  current = replay = null;
  el('question').hidden = el('editor').hidden = el('history-section').hidden = true;
  el('title').textContent='Loading…';
  el('series').textContent='';
  showSubmission('');
  el('illustration').hidden = el('zoom').hidden = true;
  el('illustration').removeAttribute('src');
  if (illustration) { URL.revokeObjectURL(illustration); illustration = null; }
  if (!id) { el('title').textContent=''; return; }
  let q;
  try {
    q = await api('/v1/questions/'+encodeURIComponent(id)+'?reading=true');
  } catch (error) {
    if (run === generation) el('title').textContent='Could not load this question';
    throw error;
  }
  if (run !== generation) return;
  if (!q || typeof q !== 'object' || q.id !== id) {
    el('title').textContent='Could not load this question';
    throw Error('Could not load this question. Please try again.');
  }
  current = q.id;
  replay = pendingSubmissions.get(current) || null;
  el('answer').value = drafts.get(current) || '';
  el('answer').placeholder=q.paper===4 ? 'Write and run the program locally, then paste your code and explanation for each part.' :
    'Start each part on a new line, e.g. (a), (b)…';
  const typeset=renderPaper(q.reading);
  el('prompt').textContent=q.prompt||'';
  el('prompt').hidden=typeset;
  el('paper-layout').hidden=!typeset;
  el('view-text').hidden=!typeset;
  el('view-scan').hidden=!q.has_image;
  el('view-scan').parentElement.hidden=!q.has_image;
  navigation.question(q);
  return AttemptHistory.openQuestion(current,attempt);
}
function openImage(url=illustration,title=el('series').textContent+' · '+el('title').textContent) {
  if (!url) return;
  el('viewer-title').textContent=title;
  const image = el('large-image');
  image.src = url;
  if (!el('viewer').open) el('viewer').showModal();
  scaleImage(1);
  image.parentElement.scrollTo(0,0);
}
el('illustration').addEventListener('click',()=>openImage());
el('illustration').addEventListener('keydown',event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();openImage();}});
el('zoom').addEventListener('click',()=>openImage(el('transcript').hidden?illustration:readingURL));
el('close-image').addEventListener('click',()=>el('viewer').close());
let scaleFactor=1;
function scaleImage(factor) {
  const img=el('large-image'), area=img.parentElement;
  const priorWidth=img.offsetWidth || 1;
  const x=(area.scrollLeft+area.clientWidth/2)/priorWidth;
  const y=(area.scrollTop+area.clientHeight/2)/(img.offsetHeight || 1);
  const original=factor===null;
  img.classList.toggle('original',original);
  scaleFactor=original ? (img.naturalWidth>0?img.naturalWidth/Math.max(area.clientWidth,1):1) : Math.min(5,Math.max(1,factor));
  img.style.maxWidth='none';
  img.style.width=original?'auto':scaleFactor*100+'%';
  el('magnification').textContent=Math.round(100*scaleFactor)+'%';
  el('zoom-out').disabled=scaleFactor<=1;
  el('zoom-in').disabled=scaleFactor>=5;
  el('scale').textContent=original || scaleFactor!==1 ? 'Fit to width' : 'Actual size';
  if (factor===1) area.scrollTo(0,0);
  else area.scrollTo(x*img.offsetWidth-area.clientWidth/2,y*img.offsetHeight-area.clientHeight/2);
}
el('zoom-in').addEventListener('click',()=>{
  scaleImage(scaleFactor+.5);
  // Reaching 5x disables the clicked button; hand focus to zoom-out.
  if(el('zoom-in').disabled&&[document.body,el('zoom-in')].includes(document.activeElement))
    el('zoom-out').focus({preventScroll:true});
});
el('zoom-out').addEventListener('click',()=>{
  scaleImage(scaleFactor-.5);
  if(el('zoom-out').disabled&&[document.body,el('zoom-out')].includes(document.activeElement))
    el('zoom-in').focus({preventScroll:true});
});
el('scale').addEventListener('click',()=>scaleImage(
  el('large-image').classList.contains('original') || scaleFactor!==1 ? 1 : null
));
async function list() {
  const all=[];
  const seen=new Set();
  let cursor='';
  // Bound the walk: unique-but-endless cursors (or empty pages that still
  // carry a next cursor) must not page forever and block navigation.
  for (let pages=0; pages<100; pages++) {
    const page=await api('/v1/questions?'+new URLSearchParams({after:cursor,limit:'100'}));
    if (!page||typeof page!=='object'||!Array.isArray(page.items)||!page.items.length) break;
    all.push(...page.items.slice(0,Math.max(0,10000-all.length)));
    // A repeated cursor would page forever (and duplicate the bank);
    // stop instead of looping on a malformed next value.
    cursor=typeof page.next==='string'&&page.next&&!seen.has(page.next)?page.next:'';
    seen.add(cursor);
    if (!cursor || leaving) break;
  }
  if (!all.length) inform('No practice available yet.');
  return all;
}
function buildTutor(card, attemptId) {
  const details = text(card,'details','');
  details.className = 'tutor';
  text(details,'summary','Ask the AI tutor');
  const dialogue = text(details,'div','');
  const suggestions = text(details,'div','');
  suggestions.className='suggestions';
  const input = text(details,'input','');
  input.maxLength = 2000;
  input.className = 'form-control';
  input.setAttribute('aria-label','Ask about your answer');
  input.placeholder = 'Give me a hint without telling me the answer.';
  for (const [label,question] of [
    ['Hint','Give me one hint without revealing the answer.'],
    ['Explain','Explain the task in plain English. Keep the technical terms.'],
    ['New question','Give me a short question on the same skill. Let me try it first.']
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
  const consent = option('I agree to share this question, my anonymised request and relevant anonymous learning evidence with OpenAI.');
  const include = option('Include my answer');
  include.parentElement.classList.add('answer-sharing');
  const button = text(details,'button','Ask tutor');
  button.className='btn btn-outline-primary';
  const status = text(details,'p','');
  status.className = 'form-error';
  status.setAttribute('role','status');
  let pending;
  click(button,async () => {
    const message = input.value.trim();
    if (!message) { status.textContent = 'Enter a question.'; input.focus(); return; }
    if (!consent.checked) { status.textContent = 'Confirm what you want to share.'; return; }
    if (!pending || pending.message !== message || pending.include_answer !== include.checked) {
      pending = {request_id:crypto.randomUUID(),message,consent:true,include_answer:include.checked};
    }
    status.textContent = '';
    button.textContent = 'Thinking…';
    input.disabled = consent.disabled = include.disabled = true;
    try {
      const reply = await api('/v1/attempts/'+encodeURIComponent(attemptId)+'/tutor','POST',pending);
      if (!reply || typeof reply.reply !== 'string' || !reply.reply) throw Error('Tutor reply unavailable. Please try again.');
      text(dialogue,'p','You · '+message);
      text(dialogue,'pre',reply.reply);
      input.value = '';
      suggestions.hidden=false;
      pending = null;
      consent.checked = include.checked = false;
    } catch (error) {
      if (error.status === 409) pending = null;
      status.textContent = error.message;
    } finally {
      button.textContent = 'Ask tutor';
      input.disabled = consent.disabled = include.disabled = false;
    }
  });
}
function buildAttempt(row) {
  const card = document.createElement('article');
  const head = text(card,'div','');
  card.dataset.question = row.question_id;
  card.dataset.attemptId = row.id;
  text(head,'h3','My answer');
  head.title=row.question_id;
  const date = new Date(row.created_at);
  const valid=!Number.isNaN(date.getTime());
  const stamp=text(head,'time',valid?date.toLocaleString('en-GB',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit',second:'2-digit',timeZone:'Asia/Shanghai'}):'');
  if(valid)stamp.dateTime=date.toISOString();
  const answer = text(card,'details','');
  answer.className='attempt-answer';
  const source=navigation.describe({id:row.question_id}).label;
  const reference=text(head,'button','Question · '+source);
  reference.type='button';
  reference.className='attempt-source';
  reference.title='Compare with question';
  reference.addEventListener('click',()=>{
    if (current!==row.question_id) return;
    if (illustration) openImage(illustration,source);
    else {
      navigation.mode(false);
      el('question').scrollIntoView({block:'start'});
    }
  });
  const summary=text(answer,'summary','Show my answer');
  answer.ontoggle=()=>{summary.textContent=answer.open?'My answer':'Show my answer';};
  text(answer,'pre',row.answer);
  const outcome = text(card,'div','');
  outcome.className = 'outcome';
  outcome.setAttribute('role','status');
  const actions=text(card,'div','');
  actions.className='attempt-actions';
  const edit=text(actions,'button','Revise');
  edit.type='button';
  edit.className='btn btn-sm load-answer';
  const forward=text(actions,'button','Send to teacher');
  forward.type='button';
  forward.className='btn btn-sm btn-outline-primary forward-answer';
  forward.title='Send this original answer to your teacher without sharing it with OpenAI';
  const status=text(card,'p','');
  status.className='attempt-notice';
  status.setAttribute('role','status');
  const view={card,outcome,forward,status,row};
  edit.addEventListener('click',()=>{
    if (saving || leaving || current!==row.question_id) return;
    const field=el('answer');
    if (field.value && field.value!==view.row.answer) {
      status.textContent='Save or clear your current draft before opening another answer.';
      return;
    }
    status.textContent='';
    field.value=view.row.answer;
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
  const score=text(header,'strong','AI mark · ');
  score.className='ai-score';
  text(score,'span',row.ai_score);
  score.append(' / '+row.max_marks+' marks');
  text(header,'small','Practice feedback');
  const bar=text(outcome,'progress','');
  bar.className='ai-meter';
  bar.max=row.max_marks;
  bar.value=row.ai_score;
  bar.setAttribute('aria-label','AI mark');
  if (row.ai_feedback) text(outcome,'pre',row.ai_feedback).className='ai-feedback';
  const points=Array.isArray(row.ai_points) ? row.ai_points.filter(p=>
    p && typeof p.part==='string' && Number.isInteger(p.awarded) && typeof p.feedback==='string') : [];
  if (points.length) {
    text(outcome,'h4','Breakdown');
    const list=text(outcome,'ul','');
    list.className='ai-points';
    for (const point of points.slice(0,50)) {
      const line=text(list,'li','');
      line.className='ai-point';
      const section=text(line,'div','');
      text(section,'strong',point.part);
      text(section,'span',point.awarded+' marks').className=point.awarded===0 ? 'no-credit' : 'earned';
      if (point.feedback) text(line,'p',point.feedback);
    }
  }
}
function updateAttempt(view,row) {
  if((view.row.answer_revision||0)>(row.answer_revision||0))return;
  view.row=row;
  window.SubmissionEdit.show(view);
  const outcome = view.outcome;
  const assessed=Number.isInteger(row.ai_score) && row.ai_score>=0 && row.ai_score<=row.max_marks;
  view.forward.hidden=!row.practice_only || row.phase!=='review' || assessed || !!row.revision;
  const key=JSON.stringify([row.phase,row.revision,row.study_tip,row.status_message,row.self_feedback,
    row.ai_score,row.max_marks,row.ai_feedback,row.ai_points,row.score,row.feedback,row.teacher_points]);
  if (view.version===key) return;
  outcome.replaceChildren();
  outcome.dataset.phase=row.phase;
  outcome.classList.toggle('pending',['queued','grading','retry'].includes(row.phase));
  outcome.classList.toggle('ai-result',assessed && !row.revision);
  if (row.revision) {
    text(outcome,'strong','Teacher mark · '+row.score+' / '+row.max_marks+' marks');
    text(outcome,'pre',typeof row.feedback==='string'?row.feedback:'');
    const teacherPoints=Array.isArray(row.teacher_points)?row.teacher_points.filter(p=>
      p&&typeof p.part==='string'&&Number.isInteger(p.awarded)&&Number.isInteger(p.max_marks)&&
      p.max_marks>=1&&p.awarded>=0&&p.awarded<=p.max_marks):[];
    if(teacherPoints.length){
      const scores=text(outcome,'div','');
      scores.className='part-awards';
      scores.setAttribute('aria-label','Teacher breakdown');
      for(const p of teacherPoints.slice(0,50)){
        text(scores,'span',p.part+'  '+p.awarded+'/'+p.max_marks).className=
          p.awarded===p.max_marks?'part-full':'part-mark';
      }
    }
    if (assessed) {
      const earlier=text(outcome,'details','');
      text(earlier,'summary','See earlier AI mark');
      showAIResult(earlier,row);
    }
  } else if (assessed) {
    showAIResult(outcome,row);
    if (row.study_tip && !row.ai_feedback) text(outcome,'p',row.study_tip);
  } else if (row.self_feedback) {
    text(outcome,'strong','Practice · AI hints');
    text(outcome,'pre',row.self_feedback);
  } else {
    text(outcome,'strong',typeof row.status_message==='string'&&row.status_message?row.status_message:'Submitted');
    if (row.ai_feedback) text(outcome,'pre',row.ai_feedback).className='ai-feedback';
    else if (row.study_tip) text(outcome,'p',row.study_tip);
  }
  if (row.revision||assessed) window.Community?.attach(outcome,row);
  // Only mark this row rendered once rendering succeeded, so a malformed
  // payload cannot freeze the card in a half-rendered state.
  view.version=key;
}
// Retain the card and its controls when only the grading state has changed.
function renderRows(rows,total) {
  rows=(Array.isArray(rows)?rows:[]).filter(row=>row&&typeof row==='object'&&row.id!=null);
  const learner = role === 'student';
  const container = el(learner ? 'history' : 'reviews');
  const cards = learner ? studentCards : reviewCards;
  const present = new Set(rows.map(row => row.id));
  for (const [id,view] of cards) {
    if (!present.has(id)) { view.dispose?.(); view.card.remove(); cards.delete(id); }
  }
  const empty = container.querySelector('.empty');
  if (learner || rows.length) empty?.remove();
  else if (!empty) text(container,'p','Your marking queue is clear.').className='empty';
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
      if(role==='student'){await AttemptHistory.synchronize();window.TimedFeedback?.refresh();}
      else{
        const rows=await api('/v1/teacher/queue','GET',undefined,meta);
        // A malformed (non-array) queue takes the failure/retry path and
        // keeps the current queue, instead of crashing renderRows.
        if(!Array.isArray(rows))throw Error('Malformed teacher queue');
        if(!leaving)renderRows(rows,meta.total);
      }
      if (leaving) return;
      if (lastSubmitted && studentCards.has(lastSubmitted)) {
        lastSubmitted = null;
      }
      if (connected) el('connection').textContent = '';
    }
  } catch (error) {
    el('connection').textContent = error.status === 401 ? error.message : 'Reconnecting…';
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
      if (!response.ok || !response.body) throw Error('Live updates unavailable');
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
        // Events are tiny; an unbounded remainder means a malformed or
        // misbehaving stream. Abort into the existing backoff/reconnect
        // instead of growing (and re-splitting) forever.
        if (buffer.length > 65536) { abortStream(); break; }
        const events = buffer.split('\n\n');
        buffer = events.pop();
        if(events.includes('data: club')){
          window.Community?.changed();
          window.StudyPlan?.clubChanged();
            window.PeerCheck?.sync();
        }
        if (role==='teacher'&&events.includes('data: daily'))window.Insights?.changed('daily');
        if (events.includes('data: sync')) {
          syncRows();
          window.Community?.gradeChanged();
          window.ExamBadges?.sync();
            window.PeerCheck?.sync();
          window.Insights?.changed();
          window.ChapterClass?.changed();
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
    el('connection').textContent = 'Reconnecting. Answers will sync automatically.';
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
      personal.textContent=error.status ? error.message : 'Cannot connect. Restart the preview.';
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
    document.title=(teacher?'Teacher':'Student')+' · CS Learning';
    const login=text(el('role-name').parentElement,'a','Student sign-in');
    login.id='student-login-link';
    login.className='btn btn-sm';
    login.href='/?login=1';
    login.target='_blank';
    login.rel='noopener noreferrer';
    const link=text(el('role-name').parentElement,'a',teacher?'Student view':'Teacher view');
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
  if (personal && role==='student') el('role-name').textContent='Student';
  if (role==='teacher') {
    el('staff').hidden=false;
    window.SchoolCatalog.mount(api,path=>fetch(path,{headers:authHeaders(),cache:'no-store',signal:AbortSignal.timeout(35000)}));
    window.addEventListener('hashchange',()=>{
      if (leaving || role!=='teacher') return;
      if (location.hash==='#materials') el('materials-link')?.click();
      if (location.hash==='#class' && !el('class-link').hidden) el('class-link').click();
      if (location.hash==='#marking') el('queue-link').click();
      if (location.hash==='#bank') el('bank-link').click();
    });
    if(location.hash==='#materials')el('materials-link')?.click();
    Revision.staff().catch(()=>inform('Class list unavailable.'));
    if(location.hash==='#bank')el('bank-link').click();
    if(location.hash==='#insights')window.Insights?.open();
    if(location.hash==='#transfer')window.Insights?.open('transfer');
    if(location.hash==='#verification')window.Insights?.open('verification');
    if(location.hash==='#daily-review')window.Insights?.open('daily');
    if(location.hash==='#community')window.Community?.open();
    if(location.hash==='#relay')window.Community?.relay();
    if(location.hash==='#checkpoint')window.Community?.checkpoint();
  } else {
    const home=await api('/v1/revision').catch(()=>null);
    if (home?.enabled) Revision.student(home);
    else {
      el('study').hidden=false;
      if(home)Revision.basic();
      if (!home) inform('History unavailable.');
    }

    el('timed-entry').onclick=()=>window.TimedPaper.open();
    document.addEventListener('timed-closed',()=>{
      if(location.hash==='#timed')history.replaceState(null,'',location.pathname+location.search);
      if(!leaving)window.StudyPlan?.changed();
    });
    const paperLink=()=>/^#papers(?:\/(9618_[sw]\d\d_[1-4][1-3]_q[1-9]\d?))?$/.exec(location.hash);
    async function loadIndex() {
      let items;
      try { items=await list(); }
      catch (error) {
        if (leaving) return;
        inform(error.status===401 ? error.message : 'Reconnecting to the question bank…');
        if (error.status!==401) setTimeout(loadIndex,4000);
        return;
      }
      if (leaving) return;
      inform('');
      await navigation.setItems(items,paperLink()?.[1]);
      if (home?.enabled) Revision.ready(items);
      window.StudyPlan?.ready(items);
      const link=paperLink();
      if(link?.[1]&&current===link[1]&&history.state?.csHomework){
        window.StudyPlan.workContext({question_id:current},history.state.csHomework);
      }
    }
    // Apply the starting tab once, before the paginated catalog loads. A slow
    // question image or index must never overwrite a newer user selection.
    if(['#today','#tasks','#map','#progress','#chapter1','#chapter2','#recall','#quick-review','#records','#library'].includes(location.hash)){
      const resume=history.state?.csLesson;
      const set=resume&&location.hash==='#chapter'+resume.chapter?resume.unit:undefined;
      if(home?.enabled)window.StudyPlan.tab(location.hash.slice(1),set);
      else window.StudyPlan?.go(location.hash.slice(1));
    }
    if(location.hash==='#parts')window.StudyMap.parts();
    function openPaperDrills(){
      const match=/^#chapter([12])-papers(?:\/([1-9]))?$/.exec(location.hash);
      if(!match||leaving||!window.PaperDrill)return;
      const chapter=Number(match[1]),unit=Number(match[2]||0);
      window.StudyPlan?.go('chapter'+chapter);
      window.PaperDrill.open(chapter===1&&unit>6?0:unit,document.activeElement,false,chapter,null,true);
    }
    openPaperDrills();
    const savedPaper=history.state?.csPaper;
    if(savedPaper&&[1,2].includes(savedPaper.chapter)&&!location.hash.startsWith('#view=')){
      const {chapter,unit,fromSet}=savedPaper;
      const set=history.state?.csLesson;
      const resume=fromSet&&set?.chapter===chapter?
        ()=>window.StudyPlan.tab('chapter'+chapter,set.unit):null;
      window.PaperDrill.open(unit,document.activeElement,false,chapter,resume);
    }
    async function openTeacherCheck(){
      if(location.hash!=='#quick-check'||leaving||!window.QuickCheck)return;
      const current=await api('/v1/quick-checks/current').catch(()=>null);
      if(location.hash!=='#quick-check'||leaving)return;
      if(current?.task)window.QuickCheck.open(current.task);
      else {
        const page=home?.enabled?'tasks':'today';
        history.replaceState(history.state,'','#'+page);
        window.StudyPlan?.go(page);
        if(!current)inform('Could not load your teacher follow-up. Please try again.');
      }
    }
    openTeacherCheck();
    if(paperLink())navigation.journal(false);
    if(location.hash==='#answers')el('history-link').click();
    window.addEventListener('hashchange',()=>{
      if(!leaving&&location.hash==='#answers')el('history-link').click();
      if(paperLink()&&!leaving){
        if(paperLink()[1]){
          const q=paperLink()[1];
          if(history.state?.csHomework)window.StudyPlan.workContext({question_id:q},history.state.csHomework);
          if(history.state?.csHomework&&history.state.csAssigned===false)navigation.openAttempt(q,history.state.csAttempt);
          else if(history.state?.csAnswers)navigation.openAttempt(q);
          else navigation.openPractice(null,q);
        }
        else {navigation.journal(false);window.HomeworkEditor.attach(current);}
      }
      openTeacherCheck();
      openPaperDrills();
      if(location.hash==='#timed'&&!leaving)window.TimedPaper.open();
      if(location.hash==='#daily'&&!leaving)window.Daily?.open();
      if(location.hash==='#daily-history'&&!leaving)window.DailyHistory?.open();
      if(location.hash==='#confusable'&&!leaving)window.Confusable?.open({
        onClose:()=>{if(location.hash==='#confusable')
          history.replaceState(history.state,'','#flashcards');}});
      if(location.hash==='#parts'&&!leaving)window.StudyMap.parts();
      if(location.hash==='#achievements'&&!leaving)window.Community?.achievements();
      if(!leaving&&['#today','#tasks','#map','#progress','#chapter1','#chapter2','#recall','#quick-review','#records','#library'].includes(location.hash)){
        window.StudyPlan?.go(location.hash.slice(1));
        window.StudyPlan?.restoreWork();
      }
    });
    AttemptHistory.init();
    const initial=syncRows();
    watchAttempts();
    await initial;
    await loadIndex();
    if(location.hash==='#community')window.Community?.open();
    if(location.hash==='#flashcards')window.Community?.cardsHome();
    if(location.hash==='#achievements')window.Community?.achievements();
    if(location.hash==='#creator')window.Community?.creator();
    if(location.hash==='#impact')window.Community?.impact();
    if(location.hash==='#relay')window.Community?.relay();
    if(location.hash==='#checkpoint')window.Community?.checkpoint();
    if(location.hash==='#timed')window.TimedPaper.open();
    if(location.hash==='#daily')window.Daily?.open();
    if(location.hash==='#daily-history'&&!leaving)window.DailyHistory?.open();
    if(location.hash==='#confusable'&&!leaving)window.Confusable?.open({
      onClose:()=>{if(location.hash==='#confusable')
        history.replaceState(history.state,'','#flashcards');}});
    return;
  }
  watchAttempts();
}
if (personal && location.hash.startsWith('#invite=')) location.replace('/?login=1'+location.hash);
else if (personal) enterWorkspace().catch(()=>inform('Could not connect. Restart the preview.'));
else Accounts.mount(enterWorkspace,authenticateToken,()=>closeAccountPage('changed'))
  .catch(()=>inform('Sign-in unavailable. Reload this page.'));
function updateAIStatus(who) {
  el('ai-status').textContent='OpenAI is off. You can still practise, submit work and mark answers.';
  el('ai-status').hidden=who.ai_key_configured!==false;
}
let voiceWindow = null, voiceTicketPending = false;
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
  else inform('Allow this site to open the voice tutor.');
});
window.addEventListener('message', async event => {
  const session = voiceWindow;
  if (!session || event.origin !== location.origin || event.source !== session.child || role!=='student' || leaving) return;
  try { if (session.child.location.pathname !== '/v1/voice/') return; }
  catch { return; }
  if (event.data?.type === 'school.voice.hello') {
    session.child.postMessage({type:'school.voice.attached',question:session.question},location.origin);
  }
  if (event.data?.type === 'school.voice.requestTicket' && event.data.consent === true && typeof event.data.requestId === 'string' && event.data.requestId.length<=128 && !voiceTicketPending) {
    voiceTicketPending = true;
    const response = {type:'school.voice.ticket',requestId:event.data.requestId};
    try { response.value = await api('/v1/voice/tickets','POST',{question_id:session.question, consent:true}); }
    catch (error) { response.status = error.status || 503; }
    voiceTicketPending = false;
    if (session === voiceWindow && !session.child.closed) session.child.postMessage(response,location.origin);
  }
});
window.addEventListener('pagehide',detachVoice);
function closeAccountPage(reason) {
  // Only cookie-backed student pages share a login across tabs. Personal previews
  // and bearer sessions have their own identity and must remain independent.
  if (leaving || personal || token || role!=='student') return;
  leaving=true;
  window.DailyHistory?.reset(); window.QuickCheck?.reset(); window.TimedPaper?.reset(); window.PaperDrill?.leave();
  document.body.hidden=true;
  stopUpdates.abort();
  clearTimeout(retryTimer);
  detachVoice();
  generation++;
  scanRequest?.abort();
  if(readingURL)URL.revokeObjectURL(readingURL);
  if(illustration)URL.revokeObjectURL(illustration);
  current=replay=lastSubmitted=null;
  window.HomeworkFeedback.reset();
  window.SubmissionEdit.reset();
  window.FeedbackCheck.reset();
  window.FlagReview.reset();
  window.HomeworkEditor.reset();
  drafts.clear();
  pendingSubmissions.clear();
  studentCards.clear();
  document.querySelectorAll('textarea,input:not([type=radio],[type=checkbox])').forEach(field=>{ field.value=''; });
  location.replace('/?login=1'+(reason ? '&session='+reason : ''));
}
click(el('out'),async () => {
  if(window.SubmissionEdit.pending()&&!window.confirm('Discard your unsent changes and sign out?'))return;
  if(!await window.HomeworkEditor.canSignOut())return;
  try { await api('/v1/session','DELETE'); }
  catch (error) {
    if (error.status!==401) throw Error('Sign-out failed. Check your connection and try again.');
  }
  if (!personal && !token && role==='student') {
    Accounts.announceChange();
    closeAccountPage();
    return;
  }
  leaving = true; window.DailyHistory?.reset(); window.QuickCheck?.reset(); window.TimedPaper?.reset(); window.PaperDrill?.leave(); stopUpdates.abort(); clearTimeout(retryTimer); detachVoice();
  window.HomeworkFeedback.reset();
  window.SubmissionEdit.reset();
  window.FeedbackCheck.reset();
  window.FlagReview.reset();
  window.HomeworkEditor.reset();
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
  const assigned=window.HomeworkEditor.active(current);
  if(assigned&&(source||mode!=='teacher'))return;
  const answer=source ? source.row.answer : assigned ? el('answer').value : el('answer').value.trim();
  if (!answer.trim()) {
    showSubmission('Enter your answer.',true);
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
    source.status.textContent='Sending your original answer…';
    source.forward.disabled=true;
  } else {
    replay=request;
    pendingSubmissions.set(questionId,request);
  }
  saving=true;
  let submitted=false;
  const origin=source?source.forward:el({'ai':'send-answer','local':'save-answer','teacher':'send-teacher'}[mode]);
  const hadFocus=[origin,el('answer')].includes(document.activeElement);
  const controls=['answer','item','paper',...Object.keys(submitActions)];
  controls.forEach(id=>el(id).disabled=true);
  navigation.submitting(true);
  inform('');
  showSubmission(source ? '' : practice ? 'Saving…' : 'Sending to teacher…');
  try {
    if(assigned&&!request.homework_version){
      const version=await window.HomeworkEditor.prepare(questionId,answer);
      if(!version||leaving||current!==questionId){
        if(!leaving&&current===questionId)showSubmission('Homework not submitted. Check your draft below.',true);
        return;
      }
      request.homework_version=version;
    }
    const saved=await api('/v1/attempts','POST',request);
    if (!(typeof saved?.attempt_id==='string'&&saved.attempt_id||Number.isInteger(saved?.attempt_id))) throw Error();
    submitted=true;
    if (source) {
      source.forwarded=true;
      source.forward.textContent='Sent';
      source.status.textContent='Your original answer was sent to your teacher.';
    } else {
      pendingSubmissions.delete(questionId);
      drafts.delete(questionId);
    }
    if(!practice)window.HomeworkEditor.submitted(questionId,saved.attempt_id);
    if (current===questionId) {
      AttemptHistory.reset();
      lastSubmitted=saved.attempt_id;
      if (!source) {
        replay=null;
        el('answer').value='';
        navigation.answerChanged();
      }
      if(!el('study').hidden&&!el('desk').hidden)navigation.showPane('feedback');
      showSubmission(assigned ? 'Homework submitted. Awaiting teacher feedback.' : share ? 'Practice saved.' :
        practice ? 'Saved privately. No copy sent to OpenAI or your teacher.' : 'Saved and sent to your teacher.');
    }
    syncRows();
  } catch (error) {
    if(assigned&&error.status===409){
      pendingSubmissions.delete(questionId);
      if(replay===request)replay=null;
      window.HomeworkEditor.failed(questionId);
    }
    const message=error.status ? error.message : 'No confirmation yet. Your answer is still here. Try sending it again.';
    if (source) source.status.textContent=message;
    else if (current===questionId) showSubmission(message,true);
  } finally {
    saving=false;
    if (source) source.forward.disabled=!!source.forwarded;
    controls.forEach(id=>el(id).disabled=false);
    navigation.submitting(false);
    navigation.answerChanged();
    // Disabling the controls dropped focus to the body: success lands on
    // the feedback tab now shown, failure returns to the submit button.
    if(hadFocus&&!leaving&&document.activeElement===document.body){
      const target=submitted&&!el('history-section').hidden?el('feedback-tab'):
        origin.isConnected&&!origin.disabled?origin:el('answer');
      target.focus({preventScroll:true});
    }
  }
}
