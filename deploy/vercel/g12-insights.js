'use strict';

// The roster has already been validated and sorted by submission version.
// Use only published marks. A pending revision replaces its earlier score.
function g12ClassReview(rows, items) {
  const questions = items.map(({id, marks}, i) =>
    ({id, number:i + 1, max:marks, total:0, below:0, improved:0}));
  let returned = 0, pending = 0, compared = 0, improved = 0;
  for (const {versions} of rows) {
    if (!versions.length) continue;
    const latest = versions.at(-1).feedback;
    if (!latest) { pending++; continue; }
    returned++;
    const previous = versions.slice(0, -1).findLast(v => v.feedback)?.feedback;
    let change = 0;
    for (const q of questions) {
      const mark = latest.marks[q.id];
      q.total += mark;
      if (mark < q.max) q.below++;
      if (previous) {
        const delta = mark - previous.marks[q.id];
        change += delta;
        if (delta > 0) q.improved++;
      }
    }
    if (previous) {
      compared++;
      if (change > 0) improved++;
    }
  }
  // Prioritise shared gaps, then the lowest mean as a fraction of full marks.
  questions.sort((a, b) => b.below - a.below || a.total / a.max - b.total / b.max || a.number - b.number);
  return {returned, pending, compared, improved, questions};
}

function createG12Insights(host, items, add) {
  let last = '';
  function reset() {
    last = '';
    host.open = false;
    host.hidden = true;
    host.replaceChildren();
  }
  function render(rows) {
    const data = g12ClassReview(rows, items);
    const {returned, pending, compared, improved, questions} = data;
    if (!items.length || (!returned && !pending)) return reset();
    const snapshot = JSON.stringify(data);
    if (last === snapshot) return;
    last = snapshot;
    host.hidden = false;
    host.replaceChildren();
    const summary = add(host, 'summary');
    add(summary, 'strong', 'Class review · ' + returned + ' of ' + (returned + pending) + ' returned');
    const first = questions[0];
    if (returned) add(summary, 'span', first.below ?
      'Q' + first.number + ' · ' + first.below + ' below full marks' : 'Full marks throughout');
    const body = add(host, 'div');
    add(body, 'p', 'Latest submissions only · ' + pending + ' awaiting marks');
    if (!returned) {
      add(body, 'p', 'Return marks to see which questions to revisit.');
      return;
    }
    if (first.below) {
      const suggestion = add(body, 'div', undefined, 'g12-example');
      add(suggestion, 'strong', 'Review Q' + first.number + ' · ' + items[first.number - 1].title);
      const skill = window.G12Focus.related(first.id)[0];
      if (Number.isInteger(skill)) {
        const link = add(suggestion, 'a', 'Open practice example ↗');
        link.href = './?v=99#skill/' + skill;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        link.setAttribute('aria-label', 'Open a practice example for Q' + first.number + ' in a new tab');
      }
    }
    const table = add(body, 'table');
    table.setAttribute('aria-label', 'Returned marks by question');
    const heading = add(add(table, 'thead'), 'tr');
    for (const column of ['Question', 'Below full marks', 'Mean', 'Improved']) {
      add(heading, 'th', column).scope = 'col';
    }
    const results = add(table, 'tbody');
    for (const q of questions) {
      const row = add(results, 'tr');
      const label = add(row, 'th', 'Q' + q.number);
      label.scope = 'row';
      add(label, 'span', ' · ' + items[q.number - 1].title);
      add(row, 'td', q.below + ' of ' + returned);
      add(row, 'td', (q.total / returned).toFixed(1) + ' / ' + q.max);
      add(row, 'td', compared ? q.improved + ' of ' + compared : '—');
    }
    add(body, 'p', compared ? improved + ' of ' + compared +
      ' scored higher overall than on their previous returned submission.' :
      'Improvement compares two returned submissions per student. No comparisons yet.');
  }
  reset();
  return {reset, render};
}
