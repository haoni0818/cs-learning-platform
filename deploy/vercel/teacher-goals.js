'use strict';

// The teacher receives the two check-ins only. A missing report is inconclusive.
window.TeacherGoals = (() => {
  const panel = document.getElementById('teacher-goals');
  const add = (parent, tag, text = '', cls = '') => {
    const node = document.createElement(tag);
    node.textContent = text;
    node.className = cls;
    parent.append(node);
    return node;
  };
  const stamp = add(panel, 'p', '', 'goals-date');
  add(panel, 'p', 'Only goals completed while signed in appear here. Reports can arrive late. See Check-ins for weekly goals and make-ups.');
  const note = add(panel, 'p');
  note.setAttribute('role', 'status');
  const grid = add(panel, 'div', '', 'goals-grid');
  const date = new Intl.DateTimeFormat('en-GB', {
    timeZone:'Asia/Shanghai', day:'numeric', month:'short', year:'numeric',
  });
  const day = 86400000, offset = 8 * 3600000;
  const midnight = () => Math.floor((Date.now() + offset) / day) * day - offset;
  let active = false, generation = 0, pending = null, timer, shownDay, previous, selected = 'g11';
  const visible = () => active && panel.open && !document.hidden;

  function group(course, rows) {
    const table = document.createElement('table');
    const title = add(table, 'caption');
    add(title, 'strong', course.toUpperCase());
    const both = rows.filter(r => r.card && r.daily).length;
    add(title, 'span', both + ' of ' + rows.length + ' completed both');
    const head = add(add(table, 'thead'), 'tr');
    add(head, 'th', 'Student').scope = 'col';
    const tasks = [['card', 'Flashcard'], ['daily', 'Daily three']];
    for (const [key, label] of tasks) {
      const th = add(head, 'th', label);
      th.scope = 'col';
      add(th, 'span', rows.filter(r => r[key]).length + ' of ' + rows.length);
    }
    const body = add(table, 'tbody');
    for (const row of rows) {
      const tr = add(body, 'tr');
      add(tr, 'th', row.code).scope = 'row';
      for (const [key] of tasks) {
        add(add(tr, 'td'), 'span', row[key] ? 'Done' : 'No report', row[key] ? 'goal-synced' : '');
      }
    }
    return table;
  }
  function present(rows) {
    const codes = new Set();
    if (!Array.isArray(rows)) throw Error();
    const list = rows.map(({code, course, daily, card}) => {
      if (!['g11','g12'].includes(course) || typeof code !== 'string' ||
          !/^CS-[A-Z0-9]{8}$/.test(code) || codes.has(code) ||
          typeof card !== 'boolean' || typeof daily !== 'boolean') throw Error();
      codes.add(code);
      return {code, course, daily, card};
    }).filter(row => row.course === selected).sort((a, b) => a.code.localeCompare(b.code));
    const signature = JSON.stringify(list);
    if (signature !== previous) {
      if (list.length) grid.replaceChildren(group(selected, list));
      else grid.replaceChildren();
      previous = signature;
    }
    note.textContent = list.length ? '' : 'No student accounts to show.';
    stamp.textContent = date.format(Date.now()) + ' · ' +
      new Date(Date.now() + offset).toISOString().slice(11,16) + ' Shanghai';
  }
  function clear() {
    grid.replaceChildren();
    note.textContent = stamp.textContent = '';
    previous = shownDay = undefined;
  }
  function pause() {
    clearTimeout(timer);
    generation++;
    pending = null;
  }
  async function read(ticket) {
    if (!previous) note.textContent = 'Checking daily goals…';
    try {
      const rows = await window.ClassCloud.readGoals({classOnly:true});
      if (ticket === generation && visible() && shownDay === midnight()) present(rows);
    } catch (error) {
      if (ticket !== generation || !visible()) return;
      if ([400,401,403].includes(error?.status) ||
          ['Please sign in again.', 'Signed out', 'Sign in as a teacher.'].includes(error?.message)) {
        clear();
        note.textContent = 'Sign in again to view daily goals.';
        return;
      }
      note.textContent = (previous ? 'Showing the last check. ' : '') +
        'Could not update daily goals. Use Refresh class to try again.';
    }
  }
  function refresh() {
    if (!visible()) return;
    if (pending) return pending;
    clearTimeout(timer);
    const ticket = generation;
    if (shownDay !== midnight()) {
      clear();
      shownDay = midnight();
      stamp.textContent = date.format(shownDay) + ' · Shanghai time';
    }
    pending = read(ticket).finally(() => {
      if (ticket !== generation) return;
      pending = null;
      if (visible() && shownDay !== undefined) {
        timer = setTimeout(refresh, Math.max(0, Math.min(90000, shownDay + day - Date.now())));
      }
    });
    return pending;
  }
  panel.addEventListener('toggle', () => {
    if (!panel.open) { pause(); clear(); }
    else refresh();
  });
  document.addEventListener('visibilitychange', () => document.hidden ? pause() : refresh());
  return {
    start() { active = true; return refresh(); },
    setCourse(course) {
      if (course === selected) return;
      pause(); clear(); panel.open = false;
      selected = course;
    },
    refresh,
    reset() { active = false; pause(); clear(); panel.open = false; selected = 'g11'; },
  };
})();
