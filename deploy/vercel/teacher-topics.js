'use strict';

// A share is optional. The service returns one row per student, with the
// latest shared result for each topic. Keep only the totals in the view.
window.TeacherTopics = (() => {
  const panel = document.getElementById('teacher-topics');
  function add(parent, tag, text = '', cls = '') {
    const node = document.createElement(tag);
    node.textContent = text;
    node.className = cls;
    parent.append(node);
    return node;
  }
  const bar = add(panel, 'div', '', 'topics-bar');
  const stamp = add(bar, 'strong');
  const reload = add(bar, 'button', 'Refresh');
  reload.type = 'button';
  reload.setAttribute('aria-label', 'Refresh topic review');
  add(panel, 'p', 'Students choose whether to share new practice results. Only their latest share per topic counts. Do not use these counts as grades.');
  const note = add(panel, 'p');
  note.setAttribute('role', 'status');
  const grid = add(panel, 'div', '', 'topics-grid');
  const day = 86400000, offset = 8 * 3600000;
  const today = () => Math.floor((Date.now() + offset) / day);
  const date = new Intl.DateTimeFormat('en-GB', {
    timeZone:'Asia/Shanghai', day:'numeric', month:'short', year:'numeric',
  });
  const outcomes = [['retry','Still missed'], ['corrected','Corrected'], ['first','1st try']];
  let active = false, generation = 0, pending, shownDay, expiry, selected = 'g11';
  const visible = () => active && panel.open && !document.hidden;

  function group(course, rows, end) {
    const catalog = window.TopicCatalog?.[course];
    if (!Array.isArray(catalog)) throw Error();
    const topics = new Map();
    for (const item of catalog) {
      if (typeof item?.id !== 'string' || !/^[a-z][a-z0-9-]*$/.test(item.id) ||
          typeof item.name !== 'string' || !item.name.trim()) continue;
      topics.set(item.id, {id:item.id, name:item.name, first:0, corrected:0, retry:0});
    }
    let students = 0;
    for (const row of rows) {
      if (row?.course !== course || !row.topics || typeof row.topics !== 'object' || Array.isArray(row.topics)) continue;
      let shared = false;
      for (const [id, result] of Object.entries(row.topics)) {
        const topic = topics.get(id);
        if (!topic || !Number.isInteger(result?.day) || result.day < end - 6 || result.day > end ||
            !outcomes.some(([key]) => key === result.result)) continue;
        topic[result.result]++;
        shared = true;
      }
      if (shared) students++;
    }
    if (!students) return;
    const ranked = [...topics.values()].filter(t => t.first || t.corrected || t.retry)
      .sort((a,b) => b.retry - a.retry || b.corrected - a.corrected);
    const table = document.createElement('table');
    const title = add(table, 'caption');
    add(title, 'strong', course.toUpperCase());
    add(title, 'span', students + (students === 1 ? ' student shared' : ' students shared'));
    const head = add(add(table, 'thead'), 'tr');
    add(head, 'th', 'Open topic').scope = 'col';
    for (const [,label] of outcomes) add(head, 'th', label).scope = 'col';
    const body = add(table, 'tbody');
    for (const topic of ranked) {
      const tr = add(body, 'tr');
      const th = add(tr, 'th');
      th.scope = 'row';
      const link = add(th, 'a', topic.name);
      link.href = './?v=99#topic/' + topic.id;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      link.setAttribute('aria-label', topic.name + ' · Open a class question in a new tab');
      for (const [key,label] of outcomes) {
        const cell = add(tr, 'td');
        add(cell, 'small', label).setAttribute('aria-hidden', 'true');
        add(cell, 'span', String(topic[key]), topic[key] ? 'topics-' + key : '');
      }
    }
    return table;
  }

  function clear() {
    generation++;
    clearTimeout(expiry);
    shownDay = pending = undefined;
    grid.replaceChildren();
    stamp.textContent = note.textContent = '';
    reload.disabled = false;
  }
  function expire() {
    if (shownDay === undefined || shownDay === today()) return;
    clear();
    if (active && panel.open) note.textContent = 'A new day has started in Shanghai. Refresh to see the past seven days.';
  }
  async function read(ticket, end) {
    try {
      const rows = await window.ClassCloud.readTopicShares({classOnly:true});
      if (ticket !== generation || !visible()) return;
      if (today() !== end) return expire();
      if (!Array.isArray(rows)) throw Error();
      const table = group(selected, rows, end);
      if (table) grid.replaceChildren(table);
      else grid.replaceChildren();
      note.textContent = table ? 'Open a topic to project a practice question in a new tab.' :
        'No results shared in the past seven days.';
    } catch (error) {
      if (ticket !== generation || !visible()) return;
      if (today() !== end) return expire();
      grid.replaceChildren();
      const denied = [400,401,403].includes(error?.status) ||
        ['Signed out','Please sign in again.','Sign in with the right class account.'].includes(error?.message);
      note.textContent = denied ? 'Sign in again to view topic review.' : 'Could not load shared results. Try Refresh.';
    }
  }
  function refresh() {
    if (!visible()) return;
    expire();
    if (pending) return pending;
    const ticket = generation, end = today();
    shownDay = end;
    stamp.textContent = date.formatRange((end - 6) * day, end * day) + ' · Shanghai';
    note.textContent = 'Checking shared results…';
    reload.disabled = true;
    // Expire the date range at midnight without requesting another report.
    clearTimeout(expiry);
    expiry = setTimeout(expire, Math.max(0, (end + 1) * day - offset - Date.now()));
    pending = read(ticket, end).finally(() => {
      if (ticket !== generation) return;
      pending = undefined;
      reload.disabled = false;
    });
    return pending;
  }
  reload.onclick = refresh;
  panel.addEventListener('toggle', () => {
    if (panel.open) refresh();
    else clear();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && pending) {
      clear();
      if (active && panel.open) note.textContent = 'Refresh to check shared results.';
    } else expire();
  });
  return Object.freeze({
    // The class dashboard already renders the topic table and chart from
    // one snapshot. Only standalone teacher pages need this older panel.
    start() {
      active = !window.TeacherDashboard;
      if (!active) { clear(); panel.open = false; panel.hidden = true; return; }
      return refresh();
    },
    setCourse(course) {
      if (course === selected) return;
      clear(); panel.open = false;
      selected = course;
    },
    refresh,
    reset() { active = false; clear(); panel.open = false; selected = 'g11'; },
  });
})();
