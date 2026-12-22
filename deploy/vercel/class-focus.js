'use strict';

// Work with the reader's checked, deduplicated submissions. Only the public
// exercise number crosses into the separate class board.
window.ClassFocus = (() => {
  function sharedPattern(reader,index) {
    const counts = new Map();
    const {id} = window.WeekOne.items[index];
    for (const versions of reader.records.values()) {
      const last = versions.at(-1);
      if (last?.points[index] !== 0) continue;
      const hint = window.AnswerPatterns.diagnose(id,last.answers[index]);
      if (!hint) continue;
      const match = counts.get(hint.key) || {hint,count:0};
      match.count++;
      counts.set(hint.key,match);
    }
    // A tie must not depend on the order in which students submitted.
    return [...counts.values()].filter(m=>m.count>=2)
      .sort((a,b)=>b.count-a.count || a.hint.key.localeCompare(b.hint.key))[0];
  }

  function add(host,tag,cls,text) {
    const el = document.createElement(tag);
    el.className = cls;
    if (text) el.textContent = text;
    host.append(el);
    return el;
  }

  function card(host,reader,row,summary) {
    const q = window.WeekOne.items[row.index];
    if (!q) return;
    const number = row.index+1;
    const panel = add(host,'div',summary?'class-focus':'class-focus focus-inline');
    const body = add(panel,'div','focus-topic');
    if (summary) {
      add(body,'span','focus-label',row.missed?'Review first':'Check after revisions');
      add(body,'h2','','Q'+number+' · '+q.topic);
      add(body,'p','focus-score','Correct · First '+row.first+'/'+row.total+' · Latest '+row.latest+'/'+row.total);
    }
    const pattern = row.missed && sharedPattern(reader,row.index);
    if (pattern) {
      add(body,'p','focus-match',pattern.count+' latest answers match “'+pattern.hint.label+'”.');
      add(body,'p','focus-ask',pattern.hint.teacher);
    } else {
      add(body,'p','focus-ask',row.missed?'Try a new example together.':
        'Try the same skill with new numbers to check understanding.');
    }
    const action = add(panel,'div','focus-action');
    const link = add(action,'a','focus-board','Open class board');
    link.href = './board.html#warmup/1/'+number+'/1';
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.setAttribute('aria-label','Open class board for Q'+number+' in a new tab');
    add(action,'small','','New tab · No student data');
  }

  function render(host,reader) {
    host.replaceChildren();
    const rows = reader.questions();
    // Use the reader's order for current misses. Once resolved, revisit the
    // question with the most first-to-latest corrections.
    const choice = rows.find(row=>row.missed) ||
      rows.filter(row=>row.corrected).sort((a,b)=>b.corrected-a.corrected)[0];
    host.hidden = !choice;
    if (choice) card(host,reader,choice,true);
  }
  function attach(host,reader,row) {
    card(host,reader,row,false);
  }
  return Object.freeze({render,attach});
})();
