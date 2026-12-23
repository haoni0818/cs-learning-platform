'use strict';

// Keep G12 work out of the Chapter 1 roster and the shared practice reports.
// An edit belongs to one immutable receipt for the life of this sign-in.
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
  const same = (a, b) => a.comment === (b?.comment || '') &&
    week.items.every(q => a.marks[q.id] === b?.marks[q.id]);
  const valid = f => typeof f?.stamp === 'string' && !!f.stamp &&
    typeof f.comment === 'string' && f.comment.length <= 1000 &&
    week.items.every(q => Number.isInteger(f.marks?.[q.id]) &&
      f.marks[q.id] >= 0 && f.marks[q.id] <= q.marks);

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
            (v.feedback === null || valid(v.feedback))))) throw Error();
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
  const roster = add(box, 'div', undefined, 'g12-roster');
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
    const submitted = rows.filter(r => r.versions.length);
    const pending = submitted.filter(r => !r.versions.at(-1).feedback).length;
    count.textContent = submitted.length + ' of ' + rows.length + ' submitted' +
      (pending ? ' · ' + pending + ' to mark' : '');
    for (const {code, versions} of rows) {
      const v = versions.at(-1);
      const open = button(roster, '', () => {
        current = {code, version:v.version};
        preview.open = false;
        drawRoster();
        drawReview();
        roster.querySelector('[aria-pressed=true]').focus({preventScroll:true});
      });
      open.disabled = !v || saving;
      open.setAttribute('aria-pressed', String(current?.code === code));
      add(open, 'strong', code);
      const result = !v ? 'Not submitted' : v.feedback ? 'Returned · ' + score(v.feedback.marks) : 'To mark';
      add(open, 'span', result);
      if (v) add(open, 'small', 'Version ' + v.version + ' · Received ' + time(v.received) + ' Shanghai');
      add(open, 'small', 'Unsaved marks', 'g12-unsaved').hidden =
        !versions.some(item => edits.has(key(code, item)));
    }
  }

  function drawReview() {
    view.replaceChildren();
    const row = rows.find(r => r.code === current?.code);
    const v = row?.versions[current.version - 1];
    if (!v) { current = null; return; }
    const code = row.code, id = key(code, v);
    const old = v !== row.versions.at(-1);
    const stamp = v.feedback?.stamp ?? null;
    const draft = edits.get(id) || {stamp, marks:{...v.feedback?.marks}, comment:v.feedback?.comment || ''};
    const conflict = edits.has(id) && (old || draft.stamp !== stamp);
    const top = add(view, 'div', undefined, 'bar g12-receipt');
    add(top, 'h3', code);
    const history = add(top, 'select');
    history.setAttribute('aria-label', 'Submission history for ' + code);
    for (const entry of [...row.versions].reverse()) {
      const title = (entry === row.versions.at(-1) ? 'Latest · ' : '') +
        'Version ' + entry.version + ' · ' + time(entry.received) + ' Shanghai';
      add(history, 'option', title).value = entry.version;
    }
    history.value = v.version;
    history.onchange = () => {
      current.version = Number(history.value);
      drawReview();
      view.querySelector('select').focus({preventScroll:true});
    };
    if (conflict) {
      add(view, 'p', 'A newer submission or feedback is available. Your unsaved marks are shown below. ' +
        'They cannot overwrite a newer record.', 'wrong');
      button(view, 'Discard edits and open latest', () => {
        if (!window.confirm('Discard your unsaved marks for ' + code + ' · Version ' + v.version + '?')) return;
        edits.delete(id);
        current.version = row.versions.length;
        drawRoster();
        drawReview();
      });
    } else if (old) {
      add(view, 'p', 'Earlier submission · Read only. Choose the latest version to return feedback.');
    } else if (v.feedback) {
      add(view, 'p', 'Feedback returned · ' + score(v.feedback.marks) + '. Send an update to replace it.');
    }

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
        if (mark.value === '') delete draft.marks[q.id];
        else draft.marks[q.id] = Number(mark.value);
        update();
      };
      // Code and prose are always inert, even for a complete Python program.
      add(section, 'pre', v.answers[q.id], 'g12-answer');
    }

    const label = add(view, 'label', 'Overall feedback (optional)');
    const comment = add(label, 'textarea');
    comment.rows = 3;
    comment.maxLength = 1000;
    comment.value = draft.comment;
    comment.autocomplete = 'off';
    comment.readOnly = old || conflict;
    comment.oninput = () => { draft.comment = comment.value; update(); };
    const footer = add(view, 'div', undefined, 'bar');
    const total = add(footer, 'strong');
    const send = button(footer, v.feedback ? 'Update feedback' : 'Return feedback', save);
    send.hidden = old || conflict;
    const note = add(view, 'p', '', 'g12-note');
    note.setAttribute('role', 'status');

    function update() {
      if (same(draft, v.feedback)) edits.delete(id);
      else edits.set(id, draft);
      const changed = edits.has(id);
      roster.querySelector('[aria-pressed=true] .g12-unsaved').hidden =
        !row.versions.some(item => edits.has(key(code, item)));
      const n = week.items.filter(q => Number.isInteger(draft.marks[q.id])).length;
      const complete = n === week.items.length;
      total.textContent = code + ' · ' + (complete ? score(draft.marks) : n + ' of ' + week.items.length + ' marked');
      send.disabled = saving || !ready || !changed || !complete || conflict || old;
      note.textContent = changed ? 'Unsaved · Edits stay in this tab until you return feedback or sign out.' : '';
    }
    update();
    async function save() {
      if (send.disabled || saving || !ready || !view.contains(send)) return;
      const ticket = ++epoch;
      saving = true;
      drawRoster();
      for (const node of view.querySelectorAll('select,textarea,button')) node.disabled = true;
      note.textContent = 'Returning feedback…';
      try {
        const result = await cloud.g12Mark(code, v.version, {...draft.marks}, draft.comment, stamp);
        if (ticket !== epoch) return;
        if (!valid(result) || !same(draft, result)) throw Error();
        v.feedback = result;
        edits.delete(id);
        saving = false;
        drawRoster();
        drawReview();
        view.querySelector('.g12-note').textContent = 'Feedback returned to ' + code + ' · Version ' + v.version + '.';
      } catch (error) {
        if (ticket !== epoch || expired(error)) return;
        saving = ready = false;
        drawRoster();
        drawReview();
        status.textContent = 'Could not confirm the return. Refresh class to check the latest record. Your edits are still here.';
      }
    }
  }

  async function refresh() {
    if (saving) return;
    const ticket = ++epoch;
    if (!panel.contains(box)) {
      box.open = false;
      count.textContent = 'Checking submissions…';
      panel.replaceChildren(box, status);
      panel.hidden = false;
    }
    try {
      const result = await cloud.g12Roster();
      if (ticket !== epoch) return;
      rows = checked(result);
      for (const {code, versions} of rows) {
        for (const v of versions) {
          const draft = edits.get(key(code, v));
          if (draft && same(draft, v.feedback)) edits.delete(key(code, v));
        }
      }
      ready = true;
      status.textContent = '';
    } catch (error) {
      if (ticket !== epoch || expired(error)) return;
      if (error?.status === 403) {
        reset();
        panel.replaceChildren(status);
        panel.hidden = false;
        status.textContent = 'Access to G12 submissions is unavailable.';
        return;
      }
      ready = false;
      status.textContent = 'Could not check G12 submissions. Refresh class to try again.';
    }
    drawRoster();
    if (!ready) count.textContent = 'Check unavailable';
    drawReview();
  }

  document.getElementById('sign-out').addEventListener('click', e => {
    if (e.isTrusted && edits.size && !window.confirm('Sign out and discard unsaved G12 marks?')) {
      e.preventDefault();
      e.stopImmediatePropagation();
    }
  }, true);
  window.addEventListener('beforeunload', e => {
    if (edits.size) { e.preventDefault(); e.returnValue = true; }
  });
  return Object.freeze({refresh, reset});
})();
