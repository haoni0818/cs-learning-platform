'use strict';
// Keep the question index separate from protected per-question scans and answers.
window.SchoolNavigation = (() => {
  let bank = [], rows = [], visible = [], busy = false, pane = 'write';
  let activeSet = null;
  const elements = new Map(), index = new Map(), positions = new Map();
  const pageSize = 30;
  let page = 0;
  const chapters = ['', 'Information representation', 'Communication', 'Hardware', 'Processor fundamentals', 'System software',
    'Security, privacy and data integrity', 'Ethics and ownership', 'Databases', 'Algorithm design and problem-solving', 'Data types and structures',
    'Programming', 'Software development', 'Data representation', 'Communication and Internet technologies', 'Hardware and virtual machines', 'System software',
    'Security', 'Artificial intelligence', 'Computational thinking and problem-solving', 'Further programming'];
  const normalize = value => value.normalize('NFKC').toLowerCase().trim();
  const narrow = matchMedia('(max-width:1100px)');
  const compact = matchMedia('(max-width:850px)');
  const byQuestion = new Map();
  const unread = new Set();
  // These are personal review flags for the paper bank. Timed papers keep
  // a separate per-sitting list. Neither shares a store with answer drafts.
  const flagPath='/v1/question-flags';
  const canFlag=id=>/^9618_[sw]\d{2}_[1-4][1-3]_q[1-9]\d?$/.test(id);
  const savingFlags=new Set(),failedFlags=new Set();
  let flags=null,onlyFlags=false,readingFlags=false,flagRevision=0,hasPapers=false,removedAt=null;
  let strandedFlag=null,strandedNav=null;
  function paintFlags(){
    if(['question-flag','flagged-only','flagged-shortcut'].includes(document.activeElement?.id))
      strandedFlag=document.activeElement.id;
    const button=el('question-flag');
    const marked=!!flags?.has(current);
    const failed=failedFlags.has(current)||(!flags&&!readingFlags);
    button.hidden=!canFlag(current);
    button.disabled=savingFlags.has(current)||(!flags&&readingFlags);
    button.setAttribute('aria-pressed',String(marked));
    button.title=failed?'Retry flag update':marked?'Remove flag':'Flag for review';
    button.setAttribute('aria-label',button.title);
    button.querySelector('span').textContent=failed?'Retry':marked?'Flagged':'Flag';
    for(const id of ['flagged-only','flagged-shortcut']){
      const control=el(id);
      control.hidden=!hasPapers||!!activeSet;
      control.disabled=!flags&&readingFlags;
      control.querySelector('.flag-count').textContent=flags?String(flags.size):readingFlags?'…':'Retry';
    }
    el('flagged-only').setAttribute('aria-pressed',String(onlyFlags));
    window.FlagReview.sync(flags,onlyFlags&&!activeSet?visible:null);
    const note=el('flag-status');
    note.hidden=button.hidden;
    note.classList.toggle('visually-hidden',!failed);
    const message=failed?'Could not confirm your flag. Tap the flag to retry.':
      !flags?'':marked?'Flagged for review.':'Not flagged.';
    if(note.textContent!==message)note.textContent=message;
    if(strandedFlag&&document.activeElement===document.body){
      const target=el(strandedFlag);
      if(target&&!target.disabled&&!target.hidden){
        target.focus({preventScroll:true});strandedFlag=null;
      }
    }
  }
  function syncFlagList(){
    // Never pick a different paper in response to a network reply, even
    // when the last flag was removed from the filtered list.
    if(onlyFlags){
      const list=el('question-list'),offset=list.scrollTop;
      const focus=list.contains(document.activeElement)?document.activeElement.dataset.id:null;
      filter(current,false,positions.get(current)??removedAt);
      list.scrollTop=offset;
      if(focus)elements.get(focus)?.button.focus({preventScroll:true});
    }else update();
  }
  async function readFlags(){
    if(leaving||readingFlags||savingFlags.size||!hasPapers)return;
    const revision=flagRevision;
    readingFlags=true;
    paintFlags();
    try{
      const result=await api(flagPath);
      if(leaving||revision!==flagRevision)return;
      const next=new Set(result.question_ids.filter(id=>canFlag(id)&&index.has(id)));
      const changed=!flags||flags.size!==next.size||[...flags].some(id=>!next.has(id));
      flags=next;
      failedFlags.clear();
      if(changed)syncFlagList();
    }catch{
      // Keep the last confirmed list on a failed background refresh.
    }finally{
      readingFlags=false;
      if(!leaving)paintFlags();
    }
  }
  async function toggleFlag(){
    const id=current;
    if(leaving||!canFlag(id)||savingFlags.has(id))return;
    if(!flags)return readFlags();
    return setFlag(id,!flags.has(id));
  }
  async function setFlag(id,flagged){
    if(leaving||!flags||!canFlag(id)||savingFlags.has(id))return false;
    flagRevision++;
    savingFlags.add(id);
    paintFlags();
    try{
      const result=await api(flagPath,'PUT',{question_id:id,flagged});
      if(leaving)return;
      if(result.question_id!==id||result.flagged!==flagged)throw Error('Flag not confirmed');
      failedFlags.delete(id);
      if(flagged)flags=new Set([id,...flags]);
      else flags.delete(id);
      syncFlagList();
      return true;
    }catch{
      failedFlags.add(id);
      return false;
    }finally{
      savingFlags.delete(id);
      if(!leaving)paintFlags();
    }
  }
  function showFlags(shortcut){
    if(!flags)return readFlags();
    if(busy||activeSet)return;
    const on=shortcut||!onlyFlags;
    clearFilters();
    onlyFlags=on;
    filter(current,false);
    if(shortcut)drawer(true);
  }
  let assignedAttempts=new Set(),newMarks=new Set();
  // A teacher mark on an assignment belongs in Homework. Keep the general
  // My answers alert for independent practice so the same mark is counted once.
  function homeworkAttempts(items){
    assignedAttempts=new Set(items.filter(q=>q.attempt_id).map(q=>q.attempt_id));
    newMarks=new Set(items.filter(q=>q.newFeedback).map(q=>q.attempt_id));
    for(const id of assignedAttempts)unread.delete(id);
    indicateChanges();
    for(const b of el('journal-entries').querySelectorAll('[data-attempt]')){
      const id=b.dataset.attempt;
      const tag=b.querySelector('.new-tag');
      if(!unread.has(id)&&!newMarks.has(id))tag?.remove();
      else if(!tag)text(b.querySelector('.journal-meta'),'span','New feedback').className='new-tag';
    }
  }
  function indicateChanges() {
    const badge=el('new-feedback');
    badge.hidden=unread.size===0;
    badge.textContent=unread.size ? String(unread.size) : '';
    badge.setAttribute('aria-label',unread.size+' feedback updates');
    el('feedback-tab').classList.toggle('has-update',rows.some(r=>r.question_id===current && unread.has(r.id)));
  }
  function describe(q) {
    if(!q||typeof q!=='object'||typeof q.id!=='string')return {label:'',series:'Cambridge 9618',title:'Past papers',topic:'Past papers'};
    const parts = /^9618_([msw])(\d\d)_(\d\d)_q(\d+)$/i.exec(q.id);
    const topic = window.CSEnglish.text(q.topic)?.split(' · ').pop() || q.task_type || 'Past papers';
    if (!parts) return {label:q.id, series:'Cambridge 9618', title:topic, topic};
    const [,season,year,component,n] = parts;
    const month = {s:'06',w:'11',m:'03'}[season.toLowerCase()];
    const date = '20'+year+'/'+month;
    return {label:date+' · '+component+' · Q'+n, topic,
      series:'9618/'+component+'  ·  20'+year+'/'+Number(month)+'',
      title:'Q'+n+'  ·  '+topic};
  }
  function drawer(open, moveFocus = true) {
    if (!narrow.matches) el('study').classList.toggle('no-rail',!open);
    el('study').classList.toggle('drawer-visible',open && narrow.matches);
    el('drawer-mask').hidden = !(open && narrow.matches);
    el('expand').setAttribute('aria-expanded',String(open));
    el('desk').inert = el('topbar').inert = open && narrow.matches;
    if (!moveFocus) return;
    if (open) {
      el('collapse').focus();
      elements.get(current)?.button.scrollIntoView({block:'nearest'});
    } else el('expand').focus({preventScroll:true});
  }
  function setItems(data,preferred) {
    index.clear();
    const chapterNumbers = new Set(), years = new Set();
    bank = (Array.isArray(data)?data:[]).filter(q=>q&&typeof q==='object'&&typeof q.id==='string').map(q=>{
      const meta = describe(q);
      const chapter = String(q.chapter || /^Chapter\s+(\d+)\b/i.exec(q.topic)?.[1] || '');
      const year = String(q.year || /^20\d\d/.exec(meta.label)?.[0] || '');
      if (chapter) chapterNumbers.add(chapter);
      if (year) years.add(year);
      const terms = normalize([q.id,q.topic,q.task_type,meta.title,meta.label,meta.series,
        chapters[chapter],chapter && 'Ch. '+chapter+'','Paper '+q.paper].join(' '));
      const record = {...q,...meta,chapter,year,terms};
      index.set(q.id,record);
      return record;
    });
    el('chapter').replaceChildren(new Option('All chapters',''),...[...chapterNumbers].sort((a,b)=>a-b)
      .map(n=>new Option('Chapter '+n+' · '+(chapters[n] || 'Other'),n)));
    el('year').replaceChildren(new Option('All years',''),...[...years].sort().reverse().map(y=>new Option(y+'',y)));
    const target = index.has(preferred)?preferred:rows.find(r=>index.has(r.question_id))?.question_id || bank[0]?.id;
    hasPapers=bank.some(q=>canFlag(q.id));
    if(hasPapers)readFlags();
    filter(target);
    const saved=history.state;
    return go(target,saved?.csHomework&&saved.csAssigned===false&&target===preferred?saved.csAttempt:null);
  }
  function displayPage(number) {
    const stranded=['catalog-prev','catalog-next'].includes(document.activeElement?.id);
    const total = Math.ceil(visible.length/pageSize);
    page = Math.max(0,Math.min(number,total-1));
    elements.clear();
    const fragment = document.createDocumentFragment();
    const start = page*pageSize;
    for (const q of visible.slice(start,start+pageSize)) {
      const button = text(fragment,'button','');
      button.className='question-link';
      button.dataset.id = q.id;
      button.title = q.id+' · '+window.CSEnglish.text(q.topic);
      text(button,'strong',activeSet ? q.practiceTitle : q.label);
      text(button,'small',activeSet ? q.label+' · '+q.max_marks+' marks' : window.CSEnglish.text(q.topic));
      const icon = text(button,'i','');
      icon.setAttribute('aria-hidden','true');
      button.addEventListener('click',()=>go(q.id));
      elements.set(q.id,{button,icon});
    }
    if (!visible.length) text(fragment,'p',onlyFlags&&!flags.size?'Flag a question to review it here. Only you can see this list.':
      bank.length ? 'Try another chapter, paper or year, or clear the filters.' :
      'No practice available yet.').className='filter-help';
    el('question-list').replaceChildren(fragment);
    el('question-list').scrollTop=0;
    el('question-pages').hidden=total<=1;
    el('catalog-prev').disabled=page===0;
    el('catalog-next').disabled=page>=total-1;
    el('catalog-page').textContent='Page '+(page+1)+' / '+total+'';
    update();
    if(stranded&&document.activeElement===document.body){
      const target=['catalog-next','catalog-prev'].map(id=>el(id)).find(n=>!n.disabled);
      (target||el('search-questions')).focus({preventScroll:true});
    }
  }
  function filter(target=current,reveal=true,previousIndex=null) {
    if(activeSet){
      activeSet=null;
      el('navigator').classList.remove('set-active');
      el('navigator').querySelector('h2').textContent='Questions';
      el('clear-filters').textContent='Clear filters';
      window.PracticeSets?.guide(null);
    }
    const term = normalize(el('search-questions').value);
    const paper = el('paper').value, year=el('year').value, chapter=el('chapter').value;
    const words = term.replace(/\bch(?:apter|\.)?\s*(\d+)\b/g,(_,n)=>'chapter'+Number(n))
      .replace(/第\s*(\d+)\s*章/g,(_,n)=>'chapter'+Number(n))
      .replace(/paper\s*0*([1-4])\b/g,'paper$1').split(/\s+/);
    const exact = /^9618_[msw]\d{2}_\d{2}_q\d+$/.test(term);
    // "9618_s22_13_q01" must find q1, like the words path below does.
    const exactId = term.replace(/_q0+(\d+)$/, '_q$1');
    function matches(q,word) {
      if (/^chapter\d+$/.test(word)) return String(q.chapter)===word.slice(7);
      if (/^q\d+$/.test(word)) return q.id.toLowerCase().endsWith('_q'+Number(word.slice(1)));
      if (/^paper[1-4]$/.test(word)) return String(q.paper)===word.at(-1);
      return q.terms.includes(word);
    }
    const source=onlyFlags?[...flags].map(id=>index.get(id)).filter(Boolean):bank;
    visible = source.filter(q=>(!paper || String(q.paper)===paper) && (!year || q.year===year) &&
      (!chapter || q.chapter===chapter) && (exact ? q.id.toLowerCase()===exactId :
        words.every(word=>matches(q,word))));
    positions.clear();
    visible.forEach((q,i)=>positions.set(q.id,i));
    el('results-count').textContent = visible.length ? ''+visible.length+(visible.length===1?' question':' questions') : 'No matching questions';
    el('clear-filters').disabled=!(term || paper || year || chapter || onlyFlags);
    removedAt=onlyFlags&&!positions.has(current)&&previousIndex!=null?Math.min(previousIndex,visible.length):null;
    displayPage(Math.floor((positions.get(target)??removedAt??0)/pageSize));
    if(reveal)elements.get(target)?.button.scrollIntoView({block:'nearest'});
  }
  function clearFilters() {
    onlyFlags=false;
    removedAt=null;
    for (const id of ['paper','year','chapter','search-questions']) el(id).value='';
  }
  function resultLabel(row) {
    if (row.revision && Number.isInteger(row.score) && Number.isInteger(row.max_marks) && row.score>=0 && row.score<=row.max_marks) return 'Teacher · '+row.score+' / '+row.max_marks+' marks';
    if (Number.isInteger(row.ai_score) && row.ai_score>=0 && row.ai_score<=row.max_marks) {
      return 'AI · '+row.ai_score+' / '+row.max_marks+' marks';
    }
    return typeof row.status_message==='string'?row.status_message:'';
  }
  function adjacent(step){
    // Unflagging the middle question leaves the paper open. The two arrows
    // still lead to its former neighbours in the review list.
    if(onlyFlags&&!positions.has(current)&&removedAt!=null)return visible[removedAt+(step<0?-1:0)];
    return visible[(positions.get(current)??-1)+step];
  }
  function update() {
    if(['first','more'].includes(document.activeElement?.id))
      strandedNav=document.activeElement.id;
    paintFlags();
    const position = positions.get(current) ?? -1;
    el('position').textContent = (position>=0 ? position+1 : '–')+' / '+visible.length;
    el('first').disabled = busy || !adjacent(-1);
    el('more').disabled = busy || !adjacent(1);
    for (const [id,{button,icon}] of elements) {
      const row = byQuestion.get(id);
      const state = (id===current ? el('answer').value : drafts.get(id)) ? ['pencil','Draft']
        : row?.revision ? ['circle-check',resultLabel(row)]
        : Number.isInteger(row?.ai_score) ? ['sparkles',resultLabel(row)]
        : ['queued','grading','retry'].includes(row?.phase) ? ['clock',row.status_message]
        : row?.phase==='review' ? ['info-circle',row.status_message]
        : row?.practice_only ? (row.self_feedback ? ['sparkles','AI hints available'] : ['device-floppy','Practice saved'])
        : row ? ['clock','Submitted'] : ['circle','Unanswered'];
      button.setAttribute('aria-current',String(id===current));
      icon.className = 'ti ti-'+state[0];
      button.title=icon.title=state[1];
      const marked=flags?.has(id);
      button.classList.toggle('is-flagged',!!marked);
      button.setAttribute('aria-label',button.textContent+', '+state[1]+(marked?', Flagged':''));
    }
    let count=0;
    const receipt=history.state?.csHomework&&history.state.csAssigned===false&&
      location.hash==='#papers/'+current?history.state.csAttempt:null;
    const pinned=Boolean(receipt&&studentCards.has(receipt));
    for (const [attemptId,{card,row}] of studentCards) {
      card.hidden = card.dataset.question !== current || (pinned && attemptId!==receipt);
      if (!card.hidden) {
        card.querySelector('h3').textContent=pinned?'Your submission':byQuestion.get(current)?.id===attemptId ? 'Latest' : 'Earlier';
        const back=card.querySelector('.co-back-answers');
        if(back)back.hidden=!history.state?.csAnswers||location.hash!=='#papers/'+current;
        if(pinned&&!el('submit-state').classList.contains('error')){
          if(row.revision||Number.isInteger(row.ai_score))showSubmission('');
          else if(row.phase==='teacher')showSubmission('Homework submitted. Awaiting teacher feedback.');
        }
        count++;
      }
    }
    const total=AttemptHistory.count(current)||count;
    el('feedback-count').textContent = total || '';
    el('no-feedback').hidden = total>0 || !!lastSubmitted;
    window.HomeworkFeedback.watch();
    window.FeedbackCheck.watch();
    el('jump').textContent = pane==='feedback' ? 'See feedback ↓' : 'Answer ↓';
    showJump();
    if(strandedNav&&document.activeElement===document.body){
      // Boundary: hand over to the opposite arrow. Busy (submitting): both
      // arrows are disabled, so keep the marker until they re-enable.
      const target=[strandedNav,strandedNav==='more'?'first':'more']
        .map(id=>el(id)).find(n=>!n.disabled);
      if(target){target.focus({preventScroll:true});strandedNav=null;}
    }else if(strandedNav&&document.activeElement!==document.body)strandedNav=null;
  }
  function showJump() {
    el('jump').hidden = !current || !compact.matches || el('desk').hidden ||
      el('side-pane').getBoundingClientRect().top < innerHeight-35;
  }
  function answerChanged() {
    const value = el('answer').value;
    el('answer-count').textContent = value.length+' / '+el('answer').maxLength;
    if(!window.HomeworkEditor.render(current))el('draft-label').textContent = value ? 'Draft stays on this page' : '';
  }
  function showPane(name) {
    pane=name;
    el('editor').hidden = !current || name!=='write';
    el('history-section').hidden = !current || name!=='feedback';
    el('write-tab').setAttribute('aria-pressed',String(name==='write'));
    el('feedback-tab').setAttribute('aria-pressed',String(name==='feedback'));
    if (name==='feedback') {
      for (const row of rows) if (row.question_id===current) unread.delete(row.id);
    }
    indicateChanges();
    update();
  }
  function mode(scan) {
    el('illustration').hidden = !scan || !illustration;
    el('zoom').hidden = scan ? !illustration : !readingURL;
    if (!scan) el('image-message').textContent='';
    el('transcript').hidden = scan;
    el('view-scan').setAttribute('aria-pressed',String(scan));
    el('view-text').setAttribute('aria-pressed',String(!scan));
    el('illustration').parentElement.scrollTop=0;
    if(scan)requestOriginal();
  }
  function question(q) {
    const meta=describe(q);
    if(!el('study').hidden&&!el('desk').hidden&&location.hash.startsWith('#papers/')&&location.hash!=='#papers/'+q.id){
      history.replaceState({...history.state,csHomework:null,csAnswers:null},'','#papers/'+q.id);
    }
    el('title').textContent=meta.title;
    el('series').textContent=meta.series;
    el('marks').textContent=(Number.isInteger(q.max_marks)&&q.max_marks>=0?q.max_marks:'—')+' marks';
    el('view-scan').disabled=!q.has_image;
    el('viewer-title').textContent=meta.label;
    el('question').hidden=false;
    window.HomeworkEditor.attach(q.id);
    window.PracticeSets?.guide(activeSet,q.id);
    mode(q.has_image && !readingURL);
    answerChanged();
    const assigned=history.state?.csHomework?history.state.csAssigned:null;
    showPane(assigned===true?'write':assigned===false||byQuestion.has(current)&&!el('answer').value?'feedback':'write');
    el('desk').scrollTop=el('editor').scrollTop=el('history-section').scrollTop=0;
    elements.get(current)?.button.scrollIntoView({block:'nearest'});
  }
  let selection=0;
  async function go(id,attempt) {
    if (busy || !id || !index.has(id)) return;
    const intent=++selection;
    inform('');
    if (positions.has(id) && !elements.has(id)) displayPage(Math.floor(positions.get(id)/pageSize));
    if (narrow.matches && !el('drawer-mask').hidden) drawer(false);
    if (id!==current) {
      el('item').replaceChildren(new Option(index.get(id).label,id,true,true));
      try { await loadQuestion(attempt); }
      catch (e) { if (el('item').value===id) inform('Could not load this question. Select it again.'); }
    } else {
      window.HomeworkEditor.attach(id);
      if(attempt)await AttemptHistory.openQuestion(id,attempt);
    }
    if(intent!==selection||id!==current||el('study').hidden||el('desk').hidden)return false;
    if (attempt) {
      showPane('feedback');
      const view=studentCards.get(attempt);
      if(view){
        const reviewing=history.state?.csHomework&&history.state.csAssigned===false;
        view.card.querySelector('.attempt-answer').open=!reviewing||!view.row.revision;
        if(!reviewing)view.card.scrollIntoView({block:'nearest'});
      }
    }
    return true;
  }
  async function openPractice(chapter=null,id=null) {
    if (busy) return;
    if (id && !index.has(id)) { inform('Practice unavailable for this question.'); return; }
    const number = chapter == null ? '' : String(chapter);
    if (number && !id && !bank.some(q=>q.chapter===number)) {
      inform('This chapter has no available questions.');
      return;
    }
    journal(false);
    clearFilters();
    if (!id || index.get(id).chapter===number) el('chapter').value=number;
    filter(id);
    const target = id || visible[0]?.id;
    if(id&&!location.hash.startsWith('#view=')&&location.hash!=='#papers/'+id)
      history.replaceState({...history.state,csLesson:null,csHomework:null,csAnswers:null},'','#papers/'+id);
    if(await go(target))showPane('write');
  }
  async function openSet(set,id) {
    if(busy)return;
    if(!set.items.some(q=>q.question_id===id) || set.items.some(q=>!index.has(q.question_id))){
      inform('Could not load this set. Try again later.');
      return;
    }
    journal(false);
    clearFilters();
    activeSet=set;
    el('navigator').classList.add('set-active');
    el('navigator').querySelector('h2').textContent='Practice set';
    el('results-count').textContent=set.title;
    el('clear-filters').textContent='All papers';
    el('clear-filters').disabled=false;
    visible=set.items.map((item,i)=>({...index.get(item.question_id),max_marks:item.max_marks,
      practiceTitle:(item.optional?'Optional':String(i+1).padStart(2,'0'))+' · '+item.title}));
    positions.clear();
    visible.forEach((q,i)=>positions.set(q.id,i));
    displayPage(0);
    if(current===id)window.PracticeSets?.guide(set,id);
    if(await go(id))showPane(history.state?.csAssigned||drafts.get(id)||!byQuestion.has(id)?'write':'feedback');
  }
  function journal(open) {
    selection++;
    if(role==='student'&&!location.hash.startsWith('#view=')){
      const target=open?'#answers':location.hash.startsWith('#papers/')?location.hash:'#papers';
      if(location.hash!==target)history.replaceState({...history.state,csLesson:null,csHomework:null,csAnswers:null},'',target);
    }
    if(!history.state?.csHomework&&el('sm-context').querySelector('.hw-heading'))el('sm-context').hidden=true;
    window.Revision?.leave();
    if(open)el('practice-link').removeAttribute('aria-current');
    else el('practice-link').setAttribute('aria-current','page');
    if(open)el('history-link').setAttribute('aria-current','page');
    else el('history-link').removeAttribute('aria-current');
    el('study').classList.toggle('show-journal',open);
    el('desk').hidden = el('navigator').hidden = open;
    el('journal').hidden = !open;
    if(!open)requestAnimationFrame(requestOriginal);
    showJump();
  }
  function openAttempt(id,attempt) {
    if(busy)return;
    if(!index.has(id)){inform('Practice unavailable for this question.');return;}
    if(!positions.has(id)){clearFilters();filter(id);}
    journal(false);
    if(!location.hash.startsWith('#view=')&&location.hash!=='#papers/'+id)
      history.replaceState({...history.state,csLesson:null,csHomework:null,csAnswers:null},'','#papers/'+id);
    if(history.state?.csHomework&&history.state.csAssigned===false){
      el('desk').scrollTop=el('history-section').scrollTop=0;
      if(id===current)showPane('feedback');
    }
    return go(id,attempt||byQuestion.get(id)?.id);
  }
  function render(items,overview,journalRows) {
    const previousRows=new Map(rows.map(r=>[r.id,r]));
    const changedGrade=items.some(r=>r.ai_score!==previousRows.get(r.id)?.ai_score || r.revision!==previousRows.get(r.id)?.revision);
    const changedAttempt=items.some(r=>previousRows.get(r.id)?.phase!==r.phase);
    if((changedGrade && !el('revision').hidden && rows.length) ||
        (window.PracticeSets?.assigned() && (changedAttempt||changedGrade)))window.Revision?.refresh();
    const present=new Set(items.map(r=>r.id));
    for (const id of unread) if (!present.has(id)) unread.delete(id);
    for (const item of items) {
      const previous=previousRows.get(item.id);
      const visible=!el('study').hidden && !el('desk').hidden && item.question_id===current && pane==='feedback';
      if (!visible && previous) {
        const checked=item.practice_only && item.self_feedback && !previous.self_feedback;
        const graded=['assessed','review','published'].includes(item.phase) &&
          (item.phase!==previous.phase || item.revision!==previous.revision ||
           item.ai_score!==previous.ai_score || item.ai_feedback!==previous.ai_feedback);
        if ((checked || graded)&&!assignedAttempts.has(item.id)) unread.add(item.id);
      }
    }
    rows=items;
    indicateChanges();
    byQuestion.clear();
    for(const q of overview.questions)byQuestion.set(q.question_id,q.latest);
    for(const row of [...items].reverse())byQuestion.set(row.question_id,row);
    let previous = document.activeElement?.dataset.attempt;
    const fragment = document.createDocumentFragment();
    if (!journalRows.length) text(fragment,'p','Save or submit your first answer to see it here.').className='empty';
    for (const row of journalRows) {
      const id=row.question_id;
      if (!byQuestion.has(id)) byQuestion.set(id,row);
      const button=text(fragment,'button','');
      button.className='journal-row';
      button.dataset.attempt=row.id;
      const info=text(button,'div','');
      info.className='journal-meta';
      const q=index.get(id);
      text(info,'strong',q ? q.title : describe({id}).label);
      const when=new Date(row.created_at);text(info,'small',describe({id}).label+' · '+(Number.isNaN(when.getTime())?'—':when.toLocaleDateString('en-GB',{timeZone:'Asia/Shanghai'})));
      if (unread.has(row.id)||newMarks.has(row.id)) text(info,'span','New feedback').className='new-tag';
      text(button,'span',resultLabel(row)).className='journal-result';
      const chevron=text(button,'i','');chevron.className='ti ti-chevron-right';chevron.setAttribute('aria-hidden','true');
      button.addEventListener('click',()=>{
        if(busy)return;
        if(location.hash==='#answers')history.pushState({...history.state,csAnswers:true},'','#papers/'+id);
        openAttempt(id,row.id);
      });
    }
    el('journal-entries').replaceChildren(fragment);
    if(previous) Array.from(el('journal-entries').children).find(v=>v.dataset.attempt===previous)?.focus({preventScroll:true});
    update();
  }
  function staff(bank) {
    window.Revision?.leave();
    const destination=bank?'#bank':'#marking';
    if(location.hash!==destination)history.replaceState(history.state,'',destination);
    if(bank)el('queue-link').removeAttribute('aria-current');
    else el('queue-link').setAttribute('aria-current','page');
    if(bank)el('bank-link').setAttribute('aria-current','page');
    else el('bank-link').removeAttribute('aria-current');
    el('teacher-workspace').hidden=bank;
    el('bank-page').hidden=!bank;
    if (bank) el('catalogue').open=true;
  }
  function split() {
    const grab=el('split'), area=el('workspace');
    let width=60;
    function resize(value) {
      const max = Math.min(68,Math.floor(100*(1-323/(area.clientWidth || 1000))));
      width=Math.max(42,Math.min(value,max));
      grab.setAttribute('aria-valuemax',max);
      grab.setAttribute('aria-valuenow',Math.round(width));
      grab.setAttribute('aria-valuetext',Math.round(width)+'% question width');
      area.style.setProperty('--scan-width',width+'%');
    }
    grab.addEventListener('pointerdown',e=>grab.setPointerCapture(e.pointerId));
    grab.addEventListener('pointermove',e=>{
      if (grab.hasPointerCapture(e.pointerId)) resize((e.clientX-area.getBoundingClientRect().left-9)*100/area.clientWidth);
    });
    grab.addEventListener('dblclick',()=>resize(60));
    grab.addEventListener('keydown',e=>{
      const sizes={ArrowLeft:width-3,ArrowRight:width+3,Home:42,End:68,Enter:60};
      if (Object.hasOwn(sizes,e.key)) {e.preventDefault();resize(sizes[e.key]);}
    });
    new ResizeObserver(()=>{ if (area.clientWidth && !compact.matches) resize(width); }).observe(area);
  }
  function init(teacher) {
    el('topbar').hidden = el(teacher?'staff-nav':'study-nav').hidden = false;
    el('role-name').textContent=teacher?'Teacher':'Student';
    if (teacher) {
      el('bank-link').onclick=()=>staff(true);
      el('queue-link').onclick=()=>staff(false);
      for (const [tag,style] of [['select','form-select'],['input','form-control'],['button','btn btn-outline-primary']])
        document.querySelectorAll('#catalogue '+tag).forEach(node=>node.classList.add(...style.split(' ')));
      el('bank-image').onclick=()=>openImage(el('bank-image').src,el('bank-title').textContent);
      return;
    }
    el('expand').onclick=()=>drawer(true);
    el('question-flag').onclick=toggleFlag;
    el('flag-review-start').onclick=()=>{if(onlyFlags&&!busy&&!activeSet)window.FlagReview.open(visible.map(q=>q.id));};
    el('flagged-only').onclick=()=>showFlags(false);
    el('flagged-shortcut').onclick=()=>showFlags(true);
    document.addEventListener('visibilitychange',()=>{
      if(!document.hidden&&(!el('study').hidden||document.querySelector('.fr-book')))readFlags();
    });
    el('collapse').onclick=el('drawer-mask').onclick=()=>drawer(false);
    // Crossing the breakpoint (rotate/resize) syncs the drawer only;
    // it must not pull focus out of the answer being typed.
    narrow.addEventListener('change',()=>drawer(!narrow.matches,false));
    document.addEventListener('keydown',e=>{if(e.key==='Escape' && !document.querySelector('dialog[open]') && !el('drawer-mask').hidden) drawer(false);});
    el('practice-link').onclick=()=>{
      if(history.state?.csHomework&&!location.hash.startsWith('#view=')){
        history.replaceState({...history.state,csHomework:null,csAssigned:null,csAttempt:null},'','#papers');
      }
      if(el('sm-context').querySelector('.hw-heading'))el('sm-context').hidden=true;
      journal(false);
      window.HomeworkEditor.attach(current);
      update();
    };
    el('history-link').onclick=()=>{ AttemptHistory.draw(); journal(true); };
    el('write-tab').onclick=()=>{selection++;showPane('write');};
    el('start-writing').onclick=()=>{showPane('write');el('answer').focus();};
    el('feedback-tab').onclick=()=>{selection++;showPane('feedback');};
    el('view-scan').onclick=()=>mode(true);
    el('view-text').onclick=()=>mode(false);
    for (const name of ['paper','year','chapter']) el(name).onchange=()=>{
      filter();
      if (!onlyFlags && !positions.has(current) && !narrow.matches) go(visible[0]?.id);
    };
    el('clear-filters').onclick=()=>{clearFilters(); filter(); el('search-questions').focus();};
    el('catalog-prev').onclick=()=>displayPage(page-1);
    el('catalog-next').onclick=()=>displayPage(page+1);
    el('search-questions').oninput=e=>{if(!e?.isComposing)filter();};
    el('search-questions').addEventListener('compositionend',()=>filter());
    el('search-questions').onkeydown=e=>{
      if (e.isComposing||e.keyCode===229) return;
      if (e.key==='Enter') go(visible[0]?.id);
      if (e.key==='ArrowDown') {
        e.preventDefault();
        el('question-list').querySelector('button')?.focus();
      }
    };
    el('question-list').onkeydown=e=>{
      const pos=positions.get(e.target.dataset.id);
      if (pos===undefined) return;
      const move={ArrowUp:pos-1,ArrowDown:pos+1,Home:0,End:visible.length-1};
      if (!Object.hasOwn(move,e.key)) return;
      e.preventDefault();
      const target=visible[move[e.key]];
      if (!target) return;
      if (!elements.has(target.id)) displayPage(Math.floor(move[e.key]/pageSize));
      elements.get(target.id).button.focus();
    };
    el('item').onchange=()=>go(el('item').value);
    for (const [button,step] of [['first',-1],['more',1]]) {
      el(button).onclick=()=>go(adjacent(step)?.id);
    }
    el('answer').oninput=()=>{
      selection++;
      showSubmission('');
      const changed=Boolean(drafts.get(current))!==Boolean(el('answer').value);
      drafts.set(current,el('answer').value);
      window.HomeworkEditor.edit(current,el('answer').value);
      answerChanged();
      if (changed) update();
    };
    el('jump').onclick=()=>el('side-pane').scrollIntoView({block:'start'});
    el('desk').addEventListener('scroll',showJump,{passive:true});
    new ResizeObserver(showJump).observe(el('question'));
    split();
  }
  return {readFlags,removeFlag:id=>setFlag(id,false),describe,init,setItems,render,question,showPane,mode,answerChanged,openPractice,openAttempt,openSet,journal,homeworkAttempts,
    chapterTitle:number=>Number.isInteger(number)&&number>=1&&number<chapters.length?chapters[number]:'',
    resume(){
      const latest=rows.find(row=>index.has(row.question_id));
      if (!latest) return openPractice(1);
      journal(false);
      clearFilters();
      filter(latest.question_id);
      return go(latest.question_id, latest.id);
    },
    submitting(now) {
      busy=el('navigator').inert=el('history-link').disabled=el('expand').disabled=now;
      update();
    }};
})();
