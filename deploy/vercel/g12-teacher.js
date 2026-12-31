'use strict';

// Keep G12 work out of the Chapter 1 roster and the shared practice reports.
// An edit belongs to one immutable receipt. Only an explicit save or return
// leaves this tab. A saved marking draft never counts as returned feedback.
window.G12Teacher = (() => {
  const panel = document.getElementById('g12-teacher');
  const week = window.G12Week, cloud = window.ClassCloud;
  const edits = new Map();
  let rows = [], current = null, epoch = 0, saving = false, ready = false;
  const date = new Intl.DateTimeFormat('en-GB', {
    timeZone:'Asia/Shanghai', day:'numeric', month:'short', hour:'2-digit', minute:'2-digit',
  });
  const time = stamp => date.format(new Date(stamp));
  const key = (code, v) => code + '/' + v.version;
  const score = marks => week.items.reduce((n, q) => n + marks[q.id], 0) + ' / ' + week.total;
  const noteLimit = 300;
  const noteFor = (f, q) => f?.notes?.[q.id] || '';
  const validNotes = notes => notes === undefined ||
    (notes && typeof notes === 'object' && !Array.isArray(notes) &&
      Object.entries(notes).every(([id, text]) => week.items.some(q => q.id === id) &&
        typeof text === 'string' && text.length <= noteLimit));
  const same = (a, b) => a.comment === (b?.comment || '') &&
    week.items.every(q => a.marks[q.id] === b?.marks[q.id] && noteFor(a, q) === noteFor(b, q));
  const marked = f => week.items.filter(q => Number.isInteger(f.marks[q.id])).length;
  const progress = f => marked(f) + ' of ' + week.items.length + ' marked';
  const baseline = v => v.feedback || v.markingDraft;
  const valid = (f, partial = false) => typeof f?.stamp === 'string' && !!f.stamp &&
    typeof f.comment === 'string' && f.comment.length <= 1000 && validNotes(f.notes) &&
    f.marks && typeof f.marks === 'object' && !Array.isArray(f.marks) &&
    Object.keys(f.marks).every(id => week.items.some(q => q.id === id)) &&
    week.items.every(q => (partial && !Object.hasOwn(f.marks, q.id)) ||
      (Number.isInteger(f.marks[q.id]) && f.marks[q.id] >= 0 && f.marks[q.id] <= q.marks));

  function add(parent, tag, text, style) {
    const node = document.createElement(tag);
    if (text !== undefined) node.textContent = text;
    if (style) node.className = style;
    parent.append(node);
    return node;
  }
  function button(parent, text, click) {
    const action = add(parent, 'button', text);
    action.type = 'button';
    action.onclick = click;
    return action;
  }
  function reset() {
    epoch++;
    rows = [];
    current = null;
    edits.clear();
    saving = ready = false;
    preview.open = false;
    preview.querySelectorAll('details').forEach(item => { item.open = false; });
    insights.reset();
    window.WeekOneReceipts?.render(deadlines,'g12',null);
    roster.replaceChildren();
    view.replaceChildren();
    status.textContent = count.textContent = '';
    panel.hidden = true;
    panel.replaceChildren();
  }
  function checked(roster) {
    if (!Array.isArray(roster) || new Set(roster.map(r => r.code)).size !== roster.length ||
        !roster.every(row => /^CS-[A-Z0-9]{8}$/.test(row.code) && Array.isArray(row.versions) &&
          row.versions.every((v, i) => v?.version === i + 1 && Number.isFinite(Date.parse(v.received)) &&
            week.items.every(q => typeof v.answers?.[q.id] === 'string') &&
            (v.feedback === null || valid(v.feedback)) &&
            (v.markingDraft == null || (!v.feedback && valid(v.markingDraft, true)))))) throw Error();
    return roster;
  }
  function expired(error) {
    if (error?.status === 401 || ['Signed out','Please sign in again.','Sign in as a teacher.'].includes(error?.message)) {
      document.getElementById('sign-out').click();
      return true;
    }
    return false;
  }

  const box = document.createElement('details');
  const heading = add(box, 'summary');
  add(heading, 'strong', 'G12 · Week 1 · ' + week.title);
  const count = add(heading, 'span', '', 'badge');
  const deadlines = window.WeekOneReceipts && add(box,'details',undefined,'receipt-check');
  const roster = add(box, 'div', undefined, 'g12-roster');
  const review = add(box, 'details', undefined, 'g12-insights');
  const insights = createG12Insights(review, week.items, add);
  function prompt(parent, q, i) {
    const question = add(parent, 'details');
    add(question, 'summary', 'Q' + (i + 1) + ' · ' + q.title);
    add(question, 'p', q.prompt);
    if (q.code) add(question, 'pre', q.code);
  }
  const preview = add(box, 'details', undefined, 'g12-preview');
  add(preview, 'summary', 'Preview questions · ' + week.total + ' marks');
  week.items.forEach((q, i) => prompt(add(preview, 'div', undefined, 'g12-item'), q, i));
  const view = add(box, 'div');
  const status = document.createElement('p');
  status.setAttribute('role', 'status');

  function drawRoster() {
    roster.replaceChildren();
    window.WeekOneReceipts?.render(deadlines,'g12',ready?rows:null);
    insights.render(rows);
    const submitted = rows.filter(r => r.versions.length);
    const pending = submitted.filter(r => !r.versions.at(-1).feedback).length;
    count.className = pending ? 'badge needs' : 'badge';
    count.textContent = submitted.length + ' of ' + rows.length + ' submitted' +
      (submitted.length ? ' · ' + pending + ' to mark' : '');
    for (const {code, versions} of rows) {
      const v = versions.at(-1);
      const open = button(roster, '', () => {
        current = {code, version:v.version};
        preview.open = false;
        review.open = false;
        drawRoster();
        drawReview();
        roster.querySelector('[aria-pressed=true]').focus({preventScroll:true});
      });
      open.disabled = !v || saving;
      open.setAttribute('aria-pressed', String(current?.code === code));
      const label=add(open, 'strong', code);
      window.TeacherAliases?.mark(label,code);
      const result = !v ? 'Not submitted' : v.feedback ? 'Returned · ' + score(v.feedback.marks) :
        v.markingDraft ? 'Private draft · ' + progress(v.markingDraft) : 'To mark';
      add(open, 'span', result);
      if (v) add(open, 'small', 'Version ' + v.version + ' · Received ' + time(v.received) + ' Shanghai');
      add(open, 'small', 'Unsaved feedback', 'g12-unsaved').hidden =
        !versions.some(item => edits.has(key(code, item)));
    }
  }

  // An earlier return is evidence for comparison, never a default marking
  // decision. Preserve whitespace when comparing submitted Python code.
  function annotations(section, q, number, v, previous, draft, readOnly, update) {
    const initial = noteFor(draft, q);
    if (!previous && readOnly && !initial) return;
    const controls = add(section, 'div', undefined, 'g12-tools');
    if (previous) {
      const different = v.answers[q.id] !== previous.answers[q.id];
      const version = 'V' + previous.version;
      const prior = add(section, 'div', undefined, 'g12-past');
      prior.id = 'g12-past-' + q.id;
      prior.hidden = true;
      const {feedback} = previous;
      add(prior, 'strong', version + ' · ' + (feedback ? feedback.marks[q.id] + ' / ' + q.marks : 'Not marked'));
      add(prior, 'pre', previous.answers[q.id]);
      if (noteFor(feedback, q)) add(prior, 'p', 'Teacher note · ' + noteFor(feedback, q));
      const toggle = button(controls, '', () => { prior.hidden = !prior.hidden; caption(); });
      toggle.setAttribute('aria-controls', prior.id);
      function caption() {
        toggle.textContent = (different ? 'Changed' : 'Unchanged') + (prior.hidden ? ' · View ' : ' · Hide ') + version;
        toggle.setAttribute('aria-label', toggle.textContent + ' for Q' + number);
        toggle.setAttribute('aria-expanded', String(!prior.hidden));
      }
      caption();
    }
    if (readOnly && !initial) return;
    const field = add(section, 'label', undefined, 'g12-field');
    field.id = 'g12-field-' + q.id;
    field.hidden = !initial;
    const count = add(field, 'span');
    const input = add(field, 'textarea', undefined, 'g12-question-note');
    input.rows = 2;
    input.maxLength = noteLimit;
    input.value = initial;
    input.placeholder = 'Which step should the student revisit?';
    input.setAttribute('aria-label', 'Feedback for Q' + number + ' · ' + q.title);
    input.autocomplete = 'off';
    input.readOnly = readOnly;
    const toggle = button(controls, '', () => {
      field.hidden = !field.hidden;
      caption();
      if (!field.hidden) input.focus({preventScroll:true});
    });
    toggle.setAttribute('aria-controls', field.id);
    function caption() {
      toggle.textContent = !field.hidden ? 'Hide note' : input.value.trim() ? 'View note' : 'Add note';
      toggle.setAttribute('aria-label', toggle.textContent + ' for Q' + number);
      toggle.setAttribute('aria-expanded', String(!field.hidden));
      count.textContent = 'Q' + number + ' feedback · ' + input.value.length + ' / ' + noteLimit;
    }
    caption();
    input.onkeydown = e => {
      if (e.key !== 'Escape' || e.isComposing) return;
      e.preventDefault();
      field.hidden = true;
      caption();
      toggle.focus();
    };
    input.oninput = () => {
      if (readOnly || saving || !view.contains(input)) return;
      if (input.value.trim()) draft.notes[q.id] = input.value;
      else delete draft.notes[q.id];
      caption();
      update();
    };
    return text => {
      input.value = text;
      field.hidden = false;
      caption();
    };
  }

  // Only the immediately preceding return can supply a mark. Leave a
  // teacher's partial decisions intact, even when only a note was entered.
  function reuseMarks(v, previous, draft, editors, update) {
    const source = previous.feedback;
    const candidates = () => week.items.filter(q =>
      v.answers[q.id] === previous.answers[q.id] && Number.isInteger(source.marks[q.id]) &&
      draft.marks[q.id] === undefined && !noteFor(draft, q));
    const controls = add(view, 'div', undefined, 'g12-reuse');
    const copy = button(controls, '', () => {
      if (!ready || saving || !view.contains(copy)) return;
      const items = candidates();
      if (!items.length) return;
      for (const q of items) {
        const {mark, showNote} = editors.get(q.id);
        draft.marks[q.id] = source.marks[q.id];
        mark.value = String(source.marks[q.id]);
        if (noteFor(source, q)) {
          draft.notes[q.id] = noteFor(source, q);
          showNote(draft.notes[q.id]);
        }
        draft.reused.add(q.id);
      }
      update();
      report.focus({preventScroll:true});
    });
    const help = add(controls, 'span', 'Includes question notes. Review before returning.');
    const report = add(view, 'p', '', 'g12-reused');
    report.tabIndex = -1;
    report.setAttribute('role', 'status');
    return () => {
      const n = candidates().length;
      controls.hidden = !n;
      copy.disabled = !ready || saving || !n;
      copy.textContent = 'Reuse ' + n + ' unchanged mark' + (n === 1 ? '' : 's');
      help.hidden = !n;
      const reused = [];
      for (const [i, q] of week.items.entries()) {
        if (!draft.reused.has(q.id)) continue;
        const mark = draft.marks[q.id] === source.marks[q.id];
        const note = noteFor(source, q) && noteFor(draft, q) === noteFor(source, q);
        if (mark || note) reused.push('Q' + (i + 1) + ' ' +
          (mark ? source.marks[q.id] + '/' + q.marks : '') + (note ? (mark ? ' + note' : 'note') : ''));
      }
      report.textContent = reused.length ? 'Reused from V' + previous.version + ' · ' +
        reused.join(' · ') + '. Review before returning.' : '';
    };
  }

  function drawReview() {
    view.replaceChildren();
    const row = rows.find(r => r.code === current?.code);
    const v = row?.versions[current.version - 1];
    if (!v) { current = null; return; }
    const code = row.code, id = key(code, v);
    const old = v !== row.versions.at(-1);
    const previous = row.versions[v.version - 2];
    const stamp = v.feedback?.stamp ?? null;
    const draftStamp = v.markingDraft?.stamp ?? null;
    const saved = baseline(v);
    const draft = edits.get(id) || {stamp, draftStamp, marks:{...saved?.marks}, comment:saved?.comment || '',
      notes:{...saved?.notes}, reused:new Set()};
    const conflict = edits.has(id) && (old || draft.stamp !== stamp || draft.draftStamp !== draftStamp);
    const top = add(view, 'div', undefined, 'bar g12-receipt');
    const student=add(top, 'h3', code);
    window.TeacherAliases?.mark(student,code);
    const history = add(top, 'select');
    history.setAttribute('aria-label', 'Submission history for ' + code);
    for (const entry of [...row.versions].reverse()) {
      const title = (entry === row.versions.at(-1) ? 'Latest · ' : '') +
        'Version ' + entry.version + ' · ' + time(entry.received) + ' Shanghai' +
        (entry.markingDraft ? ' · Private draft' : '');
      add(history, 'option', title).value = entry.version;
    }
    history.value = v.version;
    history.onchange = () => {
      current.version = Number(history.value);
      drawReview();
      view.querySelector('select').focus({preventScroll:true});
    };
    const back = button(top, 'Back to roster', () => {
      if (saving || !view.contains(back)) return;
      current = null;
      drawRoster();
      drawReview();
      heading.focus({preventScroll:true});
      heading.scrollIntoView?.({block:'nearest'});
    });
    back.disabled = saving;
    if (conflict) {
      add(view, 'p', 'This submission or its marking has changed. Your unsaved edits are shown below. ' +
        'They cannot overwrite a newer record.', 'wrong');
      if (saved) {
        const compare = add(view, 'details', undefined, 'g12-compare');
        add(compare, 'summary', v.feedback ? 'View returned feedback' : 'View saved private draft');
        week.items.forEach((q, i) => {
          const n = saved.marks[q.id];
          add(compare, 'strong', 'Q' + (i + 1) + ' · ' + (n === undefined ? 'Unmarked' : n + ' / ' + q.marks));
          if (noteFor(saved, q)) add(compare, 'p', noteFor(saved, q));
        });
        if (saved.comment) add(compare, 'p', 'Overall · ' + saved.comment);
      }
      button(view, 'Discard edits and open latest', () => {
        if (!window.confirm('Discard your unsaved feedback for ' + code + ' · Version ' + v.version + '?')) return;
        edits.delete(id);
        current.version = row.versions.length;
        drawRoster();
        drawReview();
      });
    } else if (v.markingDraft) {
      add(view, 'p', 'Private draft · ' + progress(v.markingDraft) + ' · Only teachers can see this draft.' +
        (old ? ' Earlier submission · Read only.' : ''), 'g12-private');
    } else if (old) {
      add(view, 'p', 'Earlier submission · Read only. Choose the latest version to return feedback.');
    } else if (v.feedback) {
      add(view, 'p', 'Feedback returned · ' + score(v.feedback.marks) + '. Send an update to replace it.');
    }
    if (previous) {
      const changes = week.items.filter(q => v.answers[q.id] !== previous.answers[q.id]).length;
      add(view, 'p', changes + ' of ' + week.items.length + ' answers changed since V' + previous.version + '.');
    }
    const editors = new Map();
    const refreshReuse = !old && !conflict && !v.feedback && previous?.feedback
      ? reuseMarks(v, previous, draft, editors, update) : null;
    const aiHost = !old && !conflict && !v.feedback ? add(view, 'div') : null;

    for (const [i, q] of week.items.entries()) {
      const section = add(view, 'section', undefined, 'g12-item');
      const line = add(section, 'div', undefined, 'g12-line');
      prompt(line, q, i);
      const mark = add(line, 'select');
      mark.setAttribute('aria-label', 'Mark for Q' + (i + 1) + ' · ' + q.title);
      add(mark, 'option', '– / ' + q.marks).value = '';
      for (let n = 0; n <= q.marks; n++) add(mark, 'option', n + ' / ' + q.marks).value = n;
      mark.value = draft.marks[q.id] ?? '';
      mark.disabled = old || conflict;
      mark.onchange = () => {
        if (old || conflict || saving || !view.contains(mark)) return;
        if (mark.value === '') delete draft.marks[q.id];
        else draft.marks[q.id] = Number(mark.value);
        update();
      };
      // Code and prose are always inert, even for a complete Python program.
      add(section, 'pre', v.answers[q.id], 'g12-answer');
      const showNote = annotations(section, q, i + 1, v, previous, draft, old || conflict, update);
      editors.set(q.id, {mark, showNote});
    }

    const label = add(view, 'label', 'Overall feedback (optional)');
    const comment = add(label, 'textarea', undefined, 'g12-overall');
    comment.rows = 3;
    comment.maxLength = 1000;
    comment.value = draft.comment;
    comment.autocomplete = 'off';
    comment.readOnly = old || conflict;
    comment.oninput = () => {
      if (old || conflict || saving || !view.contains(comment)) return;
      draft.comment = comment.value;
      update();
    };
    const footer = add(view, 'div', undefined, 'bar g12-actions');
    const total = add(footer, 'strong');
    const keep = button(footer, 'Save draft', () => save(true));
    keep.className = 'g12-save-draft';
    keep.hidden = old || conflict || !!v.feedback;
    const send = button(footer, v.feedback ? 'Update feedback' : 'Return feedback', () => save(false));
    send.hidden = old || conflict;
    const note = add(view, 'p', '', 'g12-note');
    note.setAttribute('role', 'status');
    const canSuggest = () => ready && !saving && !v.feedback && view.contains(aiHost) &&
      current?.code === code && current.version === v.version;
    const refreshAI = aiHost && window.PaperAssist?.mountClass?.(aiHost, {
      sheet:v, version:v.version, active:canSuggest,
      questions:week.items.map((q, i) => ({
        id:q.id, number:i+1, marks:q.marks, answer:v.answers[q.id],
        changed:!previous?.feedback || previous.answers[q.id] !== v.answers[q.id],
        material:{course:'g12', question:q.prompt+'\n\n'+q.code, marks:q.marks, guide:''}
      })),
      read:q => ({mark:draft.marks[q.id] ?? null, comment:noteFor(draft, q)}),
      apply(q, mark, text) {
        if (!canSuggest() || draft.marks[q.id] !== undefined || noteFor(draft, q) || text.length > noteLimit) return false;
        const editor = editors.get(q.id);
        editor.mark.value = String(mark);
        draft.marks[q.id] = mark;
        if (text) {
          draft.notes[q.id] = text;
          editor.showNote(text);
        }
        update();
        return true;
      }
    });

    function update() {
      refreshReuse?.();
      refreshAI?.();
      if (same(draft, saved)) edits.delete(id);
      else edits.set(id, draft);
      const changed = edits.has(id);
      roster.querySelector('[aria-pressed=true] .g12-unsaved').hidden =
        !row.versions.some(item => edits.has(key(code, item)));
      const complete = marked(draft) === week.items.length;
      total.textContent = code + ' · ' + (complete ? score(draft.marks) : progress(draft));
      keep.disabled = saving || !ready || !changed || keep.hidden;
      send.disabled = saving || !ready || (!changed && !v.markingDraft) || !complete || send.hidden;
      note.textContent = changed ? (keep.hidden ? 'Unsaved · Edits stay in this tab.' :
        'Unsaved · Save a private draft to continue later.') :
        v.markingDraft ? 'Private draft saved. Students see marks only after you return feedback.' : '';
    }
    update();
    async function save(privateCopy) {
      const action = privateCopy ? keep : send;
      if (action.disabled || saving || !ready || !view.contains(action)) return;
      const ticket = ++epoch;
      saving = true;
      drawRoster();
      for (const node of view.querySelectorAll('select,textarea,button')) node.disabled = true;
      note.textContent = privateCopy ? 'Saving private draft…' : 'Returning feedback…';
      try {
        const result = privateCopy
          ? await cloud.g12SaveMarkingDraft(code, v.version, {...draft.marks}, draft.comment, draftStamp, {...draft.notes})
          : await cloud.g12Mark(code, v.version, {...draft.marks}, draft.comment, stamp, {...draft.notes},
              ...(draftStamp ? [draftStamp] : []));
        if (ticket !== epoch) return;
        if (!valid(result, privateCopy) || !same(draft, result)) throw Error();
        if (privateCopy) v.markingDraft = result;
        else { v.feedback = result; v.markingDraft = null; }
        edits.delete(id);
        saving = false;
        drawRoster();
        drawReview();
        if (!privateCopy) view.querySelector('.g12-note').textContent = 'Feedback returned to ' + code + ' · Version ' + v.version + '.';
      } catch (error) {
        if (ticket !== epoch || expired(error)) return;
        saving = ready = false;
        drawRoster();
        drawReview();
        status.textContent = (error?.code === 'conflict' ? 'The submission or marking changed.' :
          privateCopy ? 'Could not confirm the draft save.' : 'Could not confirm the return.') +
          ' Refresh class to check the latest record. Your edits are still here.';
        view.querySelector('.g12-note').textContent = status.textContent;
      }
    }
  }

  const editing = () => saving || edits.size > 0;
  const reviewing = () => !!(box.open && (current || preview.open || review.open));
  async function refresh(automatic = false, applicable = () => true) {
    const paused = () => automatic && (reviewing() || editing() || document.hidden || !applicable());
    if (saving || paused()) return false;
    const ticket = ++epoch;
    if (!panel.contains(box)) {
      box.open = false;
      count.textContent = 'Checking submissions…';
      panel.replaceChildren(box, status);
      panel.hidden = false;
    }
    try {
      const result = await cloud.g12Roster();
      if (ticket !== epoch || paused()) return false;
      rows = checked(result);
      for (const {code, versions} of rows) {
        for (const v of versions) {
          const draft = edits.get(key(code, v));
          if (draft && same(draft, baseline(v))) edits.delete(key(code, v));
        }
      }
      ready = true;
      status.textContent = '';
    } catch (error) {
      if (ticket !== epoch || expired(error) || paused()) return false;
      if (error?.status === 403) {
        reset();
        panel.replaceChildren(status);
        panel.hidden = false;
        status.textContent = 'Access to G12 submissions is unavailable.';
        return false;
      }
      ready = false;
      status.textContent = (rows.length ? 'Showing previous G12 records. ' : '') +
        'Could not check G12 submissions. Refresh class to try again.';
    }
    drawRoster();
    if (!ready) count.textContent = 'Check unavailable';
    drawReview();
    return ready;
  }

  document.getElementById('sign-out').addEventListener('click', e => {
    if (e.isTrusted && edits.size && !window.confirm('Sign out and discard unsaved G12 feedback?')) {
      e.preventDefault();
      e.stopImmediatePropagation();
    }
  }, true);
  window.addEventListener('beforeunload', e => {
    if (edits.size) { e.preventDefault(); e.returnValue = true; }
  });
  function trend() {
    if (!ready) return null;
    return rows.map(({code, versions}) => {
      const v = versions.at(-1);
      return {code, version:v?.version || 0, marks:v?.feedback ? {...v.feedback.marks} : null};
    });
  }
  return Object.freeze({refresh, reset, editing, reviewing, trend});
})();
