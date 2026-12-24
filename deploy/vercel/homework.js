'use strict';

// The host owns the selected local profile, storage and export. A draft is
// separate from the immutable snapshots used by feedback and the teacher file.
window.GuestHomework = (() => {
  const limit = 100;
  const date = new Intl.DateTimeFormat('en-GB', {
    timeZone:'Asia/Shanghai', day:'numeric', month:'short', hour:'2-digit', minute:'2-digit', hourCycle:'h23',
  });
  const stamp = iso => date.format(new Date(iso));
  const add = (p, tag, cls, text) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    p.append(n);
    return n;
  };

  function mount(host, ctx) {
    const week = window.WeekOne, items = week.items, count = items.length;
    const {state} = ctx;
    const target = items.findIndex(q => q.id === ctx.openItem);
    const markRef = q => ({kind:'homework',id:q.id});
    const marked = q => !!ctx.marks?.has(markRef(q));
    const deadline = Date.parse(ctx.deadline);
    const late = time => time > deadline;
    const saved = state.homework;
    let work = saved ?? {id:week.id, draft:null, versions:[]};
    let writing = false, error, saveNote;
    const latest = () => work.versions.at(-1);
    const version = () => latest()?.version || 0;
    const valid = (q, value) => typeof value === 'string' && !!value.trim() &&
      week.safeDraft(q.id, value) && !week.validate(q.id, value.trim());
    const score = v => items.filter(q => week.check(q.id, v.answers[q.id])).length;
    const copy = answers => Object.fromEntries(items.map(q => {
      const raw = answers?.[q.id];
      return [q.id, typeof raw === 'string' && week.safeDraft(q.id, raw) ? raw : ''];
    }));
    const complete = answers => items.filter(q => valid(q, answers[q.id])).length;
    const same = answers => latest() && items.every(q => answers[q.id].trim() === latest().answers[q.id]);
    const box = (p, css) => add(p, 'div', css);
    let answers = {};
    host.replaceChildren();
    const root = add(host, 'section', 'hw-week');
    root.setAttribute('aria-label','Week 1 homework');
    function live(node) {
      return !writing && ctx.state === state && host.contains(root) && root.contains(node);
    }
    function button(p, css, label, act) {
      const b = add(p, 'button', css, label);
      b.type = 'button';
      b.onclick = () => { if (live(b)) act(); };
      return b;
    }
    function markButton(host, q, after) {
      ctx.marks?.mount(host,markRef(q),{compact:true,after,
        label:'Question '+(items.indexOf(q)+1)+' · '+q.topic});
    }
    function source(parent, q, withTopic = false, after) {
      const line = box(parent,'hw-source-line');
      add(line,'span','hw-source',q.source+(withTopic?' · '+q.topic:''));
      markButton(line,q,after);
    }
    function page(label, back = ctx.home, backLabel = ctx.backLabel || (target >= 0?'Back to Saved':'Back to Today')) {
      root.replaceChildren();
      const bar = box(root,'hw-top');
      button(bar,'hw-link hw-back',backLabel,back);
      add(bar,'span','hw-profile',ctx.profile);
      window.StudyDesk?.notes(bar,ctx.profile,'Week 1 · Short answers');
      const panel = box(root,'hw-panel');
      const header = box(panel,'hw-meta');
      add(header,'strong','',label);
      const due = add(header,'span','hw-due','Due '+stamp(ctx.deadline)+' Shanghai');
      error = add(panel,'p','hw-error');
      error.setAttribute('role','alert');
      saveNote = null;
      return {panel, due};
    }
    function show(title) {
      title.tabIndex = -1;
      title.focus({preventScroll:true});
      window.scrollTo(0,0);
    }
    function persist(next) {
      if (late(Date.now())) { error.textContent='This assignment is closed. You can still read your answers.';return false; }
      if (writing || ctx.state !== state || !host.contains(root)) return false;
      const old = state.homework;
      if (old !== work && !(old == null && version() === 0 && !work.draft)) {
        error.textContent = 'Your work changed elsewhere. Reopen homework to see the latest copy.';
        return false;
      }
      writing = true;
      const present = Object.hasOwn(state,'homework');
      state.homework = next;
      let ok = false;
      try { ok = ctx.save() === true; } catch { /* Keep the last confirmed version. */ }
      writing = false;
      if (!ok) {
        if (state.homework === next) {
          if (present) state.homework = old;
          else delete state.homework;
        }
        if (saveNote) saveNote.textContent = 'Not saved';
        error.textContent = 'Could not save on this device. Keep this page open and try again.';
        return false;
      }
      work = next;
      error.textContent = '';
      if (saveNote) saveNote.textContent = ctx.account ? 'Draft saved in this tab · Auto-sync on' : 'Draft saved on this device';
      return true;
    }
    function saveDraft(index, reviewing = false) {
      const draft = {base:version(), answers:copy(answers), current:items[index].id,
        reviewing, updated:new Date().toISOString()};
      return persist({...work, draft});
    }
    function endEdit() {
      if (same(answers)) {
        if (!persist({...work, draft:null})) return;
      }
      receipt(latest());
    }
    function beginEdit() {
      if(late(Date.now()))return closedView();
      const draft = work.draft;
      if (version() >= limit) return;
      answers = copy(draft?.answers || latest().answers);
      if (draft) resume(draft);
      else if (saveDraft(0)) question(0);
    }
    function resume(draft) {
      const index = Math.max(0,items.findIndex(q => q.id === draft.current));
      if (draft.reviewing) review(index);
      else question(index);
    }
    function editTitle() {
      return latest() ? 'Week 1 · Editing V'+(version()+1) : 'Week 1 · Chapter 1';
    }
    function question(index, fromReview = false) {
      const q = items[index];
      const {panel} = page(editTitle(), () => {
        if (saveNote.dataset.failed && !saveDraft(index)) {
          button(error,'hw-link hw-unsaved','Leave without saving',ctx.home);
          error.scrollIntoView({block:'nearest'});
          return;
        }
        ctx.home();
      });
      const line = box(panel,'hw-progress');
      add(line,'strong','', 'Question '+(index+1)+' of '+count);
      const goReview = () => { if (saveDraft(index,true)) review(index); };
      button(line,'hw-link hw-review','Review answers',goReview);
      const steps = box(panel,'hw-steps');
      steps.setAttribute('aria-hidden','true');
      for (const [n,item] of items.entries()) {
        add(steps,'span',n===index?'hw-active':valid(item,answers[item.id])?'hw-answered':'');
      }
      const form = add(panel,'form','hw-question');
      form.autocomplete = 'off';
      source(form,q,true,() => {
        if (marked(q)) markInvalid('');
        refreshAction();
      });
      const prompt = add(form,'h1','hw-prompt');
      prompt.id = 'hw-prompt';
      ctx.terms(prompt,q.prompt);
      const label = add(form,'label','hw-label','Your answer');
      label.htmlFor = 'hw-answer';
      const field = box(form,'hw-field');
      const input = add(field,'input');
      input.id = 'hw-answer';
      input.type = 'text';
      input.autocomplete = 'off';
      input.autocapitalize = /hex/i.test(q.format) ? 'characters' : 'off';
      input.spellcheck = false;
      input.setAttribute('autocorrect','off');
      if (!/signed|hex/i.test(q.format)) input.inputMode = 'numeric';
      input.setAttribute('aria-describedby','hw-format hw-error');
      input.value = answers[q.id];
      add(field,'span','',q.format).id = 'hw-format';
      const msg = add(form,'p','hw-error');
      msg.id = 'hw-error';msg.setAttribute('role','alert');
      saveNote = add(form,'p','hw-save',ctx.account?'Drafts sync with your account':work.draft?'Draft saved on this device':'Saved on this device as you type');
      saveNote.setAttribute('role','status');
      const markInvalid = text => {
        msg.textContent = text;
        if (text) input.setAttribute('aria-invalid','true');
        else input.removeAttribute('aria-invalid');
      };
      function change() {
        if (!live(input)) return false;
        const raw = input.value;
        if (!week.safeDraft(q.id,raw)) {
          input.value = answers[q.id];
          markInvalid('That entry was not added. Use the requested answer format only.');
          return false;
        }
        markInvalid('');
        answers[q.id] = raw;
        refreshAction();
        const ok = saveDraft(index);
        if (ok) delete saveNote.dataset.failed;
        else saveNote.dataset.failed = 'true';
        return ok;
      }
      input.oninput = change;
      const actions = box(form,'hw-actions');
      if (index > 0 && !fromReview) {
        button(actions,'hw-link hw-prev','Previous',() => {
          if (saveDraft(index-1)) question(index-1);
        });
      }
      const last = fromReview || index === count-1;
      const submit = add(actions,'button','primary hw-next');
      submit.type = 'submit';
      function refreshAction() {
        submit.textContent = last?'Review answers':marked(q)&&!valid(q,input.value)?'Skip for now':'Next question';
      }
      refreshAction();
      form.onsubmit = e => {
        e.preventDefault();
        if (!live(form)) return;
        if (input.value !== answers[q.id] && !change()) return;
        // Saving a question for later permits navigation, never a blank submission.
        if (!valid(q,input.value) && !marked(q)) {
          markInvalid(week.validate(q.id,input.value.trim()) || 'Enter an answer to continue.');
          input.focus();return;
        }
        if (last) goReview();
        else if (saveDraft(index+1)) question(index+1);
      };
      if (latest()) button(panel,'hw-link hw-view-current','View submitted version',() => {
        if (saveDraft(index)) endEdit();
      });
      show(prompt);
    }
    function review(index) {
      const {panel} = page(editTitle());
      const n = complete(answers);
      const heading = add(panel,'h1','hw-heading','Review answers');
      const tally = add(panel,'p','hw-count');
      tally.setAttribute('role','status');
      const refreshCount = () => {
        const saved = items.filter(marked).length;
        tally.textContent = n+' of '+count+' complete'+(saved?' · '+saved+' saved for later':'');
      };
      refreshCount();
      const list = box(panel,'hw-list');
      let missing = -1;
      for (const [i,q] of items.entries()) {
        const ok = valid(q,answers[q.id]);
        if (!ok && missing < 0) missing = i;
        const line = ctx.marks?box(list,'hw-check-item'):list;
        const b = button(line,'hw-row','',() => {
          if (saveDraft(i)) question(i,true);
        });
        b.dataset.question = q.id;
        add(b,'span','hw-num',i+1);
        add(b,'span','hw-topic',q.topic);
        add(b,'span',ok?'hw-answer':'hw-missing',ok?answers[q.id].trim():answers[q.id].trim()?'Incomplete':'Blank');
        add(b,'span','hw-change','Edit');
        if (ctx.marks) {
          const refresh = () => { line.dataset.saved = String(marked(q)); };
          refresh();
          markButton(line,q,() => { refresh(); refreshCount(); });
        }
      }
      if (missing >= 0) {
        button(panel,'primary hw-full','Continue at question '+(missing+1),() => {
          if (saveDraft(missing)) question(missing);
        });
      } else if (same(answers)) {
        add(panel,'p','hw-help','No changes since version '+version()+'. Edit an answer above to submit a new version.');
        button(panel,'primary hw-full','Return to submission',endEdit);
      } else {
        const action = latest()?'Update submission':'Submit homework';
        const note = late(Date.now())?'This version will be marked late. ':'';
        add(panel,'p','hw-help',note+(ctx.account?
          'This sends version '+(version()+1)+' to your teacher. Earlier versions stay in your history.':
          'This saves version '+(version()+1)+' on this device. Download the record afterwards and give it to your teacher.'));
        button(panel,'primary hw-full hw-submit',action,() => submit(index));
      }
      if (latest() && !same(answers)) button(panel,'hw-link hw-view-current','View submitted version',endEdit);
      show(heading);
    }
    function submit(index) {
      if (version() >= limit || work.draft?.base !== version()) {
        error.textContent = 'Could not submit this draft. Check your latest submission.';
        return;
      }
      const picked = Object.fromEntries(items.map(q => [q.id, answers[q.id].trim()]));
      if (complete(picked) !== count || same(picked)) return review(index);
      const snapshot = {version:version()+1, submitted:new Date().toISOString(), answers:picked};
      if (!persist({...work, versions:[...work.versions, snapshot], draft:null})) {
        error.scrollIntoView({block:'nearest'});
        return;
      }
      answers = {};
      receipt(snapshot);
    }
    function explanation(parent, q, raw, correct) {
      source(parent,q);
      ctx.terms(add(parent,'p','hw-original'),q.prompt);
      const pair = box(parent,'hw-comparison');
      add(pair,'span','','Your answer');
      add(pair,'strong','hw-answer',raw);
      if (!correct) {
        add(pair,'span','','Correct answer');
        add(pair,'strong','hw-answer',q.answer);
        const pattern=window.AnswerPatterns?.diagnose(q.id,raw);
        if(pattern)ctx.terms(add(parent,'p','hw-coach'),pattern.student);
      }
      ctx.terms(add(parent,'p','hw-why'),q.explanation);
      if(ctx.warmup)button(parent,'hw-example','Try a new example',()=>ctx.warmup(items.indexOf(q)));
    }
    function feedback(panel, v) {
      add(panel,'h2','hw-subheading','Feedback by question');
      const list = box(panel,'hw-feedback');
      let first = true;
      for (const [i,q] of items.entries()) {
        const raw = v.answers[q.id], correct = week.check(q.id,raw);
        const item = add(list,'details',correct?'hw-good':'hw-miss');
        const row = add(item,'summary','hw-row');
        add(row,'span','hw-num',i+1);
        add(row,'span','hw-topic',q.topic);
        add(row,'span','hw-label-score',correct?'Correct':'Incorrect');
        explanation(box(item,'hw-detail'),q,raw,correct);
        if (!correct && first) {
          item.open = true;
          first = false;
        }
      }
    }
    // Opening a saved answer must not silently start a new draft or resend a version.
    function submittedQuestion(index) {
      const q = items[index], v = latest(), raw = v.answers[q.id];
      const correct = week.check(q.id,raw);
      const {panel} = page('Week 1 · Version '+v.version);
      const header = box(panel,correct?'hw-progress hw-good':'hw-progress hw-miss');
      add(header,'strong','','Question '+(index+1)+' of '+count);
      add(header,'span','hw-label-score',correct?'Correct':'Incorrect');
      const title = add(panel,'h1','hw-heading',q.topic);
      explanation(panel,q,raw,correct);
      if (version() < limit) button(panel,'primary hw-full hw-edit','Edit this answer',() => {
        answers = copy(v.answers);
        if (saveDraft(index)) question(index,true);
      });
      button(panel,'hw-link hw-view-current','View submission',() => receipt(v));
      show(title);
    }
    function when(v) {
      return stamp(v.submitted)+' Shanghai · '+(late(Date.parse(v.submitted))?'Late':'On time');
    }
    function receipt(v, historic = false) {
      const {panel} = historic ? page('Week 1 · History',historyList,'Back to history') : page('Week 1 · Chapter 1');
      const correct = score(v);
      const title = add(panel,'h1','hw-heading',historic?'Version '+v.version:ctx.account?'Sending submission…':'Submitted on this device');
      add(panel,'p','hw-time',(historic?'':'Version '+v.version+' · ')+when(v));
      const result = box(panel,'hw-score');
      const tally = box(result,'');
      add(tally,'span','','Practice score');
      add(tally,'strong','',correct+' / '+count);
      const bar = box(result,'hw-meter');
      bar.setAttribute('aria-hidden','true');
      for (const q of items) add(bar,'span',week.check(q.id,v.answers[q.id])?'hw-hit':'');
      if (!historic) {
        if (ctx.account) {
          const note = add(panel,'p','hw-help');
          note.setAttribute('role','status');
          const retry = button(panel,'primary hw-full hw-send','Retry submission',send);
          async function send() {
            retry.hidden = true;
            title.textContent = 'Sending submission…';
            note.textContent = 'Waiting for confirmation. Keep this tab open.';
            try {
              if (ctx.account.received() < v.version) await ctx.account.flush();
              if (ctx.account.received() < v.version) throw Error();
              title.textContent = 'Submitted to your teacher';
              note.textContent = 'Version '+v.version+' received. No file to send.';
            } catch {
              title.textContent = 'Submission not confirmed';
              note.textContent = 'Saved in this tab. Check your connection before leaving.';
              retry.hidden = false;
            }
          }
          send();
        } else {
          add(panel,'p','hw-help','To hand in your work, download the record and send the file to your teacher.');
          button(panel,'primary hw-full hw-download','Download record',ctx.download);
        }
        const links = box(panel,'hw-links');
        if (ctx.account) button(links,'hw-link hw-download','Download a copy',ctx.download);
        if (version() < limit) {
          button(links,'hw-link hw-edit',work.draft?'Continue editing':'Edit submission',beginEdit);
        } else {
          add(panel,'span','hw-help','Version limit reached.');
        }
        button(links,'hw-link hw-history','View history',historyList);
        if (correct < count && typeof ctx.openMistakes === 'function') {
          button(links,'hw-link hw-mistakes','Open mistakes',ctx.openMistakes);
        }
      }
      feedback(panel,v);
      show(title);
    }
    function historyList() {
      const {panel} = page('Week 1 · Chapter 1',() => receipt(latest()),'Back to submission');
      const title = add(panel,'h1','hw-heading','Submission history');
      add(panel,'p','hw-help','Open any version to see your answers and feedback.');
      const list = box(panel,'hw-list');
      for (const v of [...work.versions].reverse()) {
        const b = button(list,'hw-row hw-version','',() => receipt(v,true));
        const text = add(b,'span','');
        add(text,'strong','','Version '+v.version+(v === latest()?' · Latest':''));
        add(text,'small','',when(v));
        add(b,'span','hw-answer',score(v)+' / '+count);
        add(b,'span','hw-change','View');
      }
      show(title);
    }

    function closedView(){
      const {panel}=page('Week 1 · Closed');
      add(panel,'h1','hw-heading','Closed · Read only');
      for(const q of items){
        add(panel,'h3','',q.prompt||q.id);
        if(work.draft)add(panel,'p','','Draft · '+(work.draft.answers[q.id]||'—'));
        add(panel,'p','','Submitted · '+(latest()?.answers[q.id]||'—'));
      }
      if(latest())button(panel,'hw-link','View previous submissions',historyList);
    }
    if(window.StudyDesk&&!late(Date.now()))window.StudyDesk.watch(root,deadline+1,closedView);
    // Never silently reuse a draft for a different student version, assignment
    // or item set. Opening a receipt is read-only, including on reload.
    const draft = work.draft;
    if (work.id !== week.id || !Array.isArray(work.versions) || work.versions.length > limit ||
        work.versions.some((v,i) => v?.version !== i+1 || !Number.isFinite(Date.parse(v.submitted)) ||
          !v.answers || complete(v.answers) !== count) ||
        (draft && (draft.base !== version() || !draft.answers))) {
      const {panel} = page('Week 1 · Chapter 1');
      const title = add(panel,'h1','hw-heading','Check your local copy');
      add(panel,'p','hw-help','This record does not match the current homework. It has been left unchanged.');
      show(title);
    } else if (late(Date.now())) {closedView();
    } else if (draft && version() < limit) {
      answers = copy(draft.answers);
      if (target >= 0) question(target,draft.reviewing);
      else resume(draft);
    } else if (latest()) {
      if (target >= 0) submittedQuestion(target);
      else receipt(latest());
    } else {
      answers = copy({});
      question(Math.max(0,target));
    }
  }

  return Object.freeze({mount});
})();
