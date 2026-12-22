'use strict';

// The caller owns the Shanghai calendar day, attempt counters and persistence.
// Only an actual miss starts a schedule. Existing progress cannot imply a miss.
((root) => {
  const intervals = [1, 3, 7];
  const natural = n => Number.isSafeInteger(n) && n >= 0;
  const skill = id => natural(id) && id < 24;
  const map = value => value !== null && typeof value === 'object' && !Array.isArray(value);

  function entry(state, id) {
    const rows = state?.reviews;
    if (!map(rows) || !Object.hasOwn(rows, id)) return null;
    const row = rows[id];
    if (!map(row) || !natural(row.stage) || row.stage > intervals.length ||
        !natural(row.lastItem) || !natural(row.sourceItem) || !natural(row.day)) return null;
    const due = row.stage === intervals.length ? null : row.day + intervals[row.stage];
    return due === row.due ? row : null;
  }

  function record(state, id, itemIndex, day, correct, scheduled = false) {
    if (!map(state) || !skill(id) || !natural(itemIndex) || !natural(day) ||
        typeof correct !== 'boolean' || typeof scheduled !== 'boolean') return false;
    const prior = entry(state, id);
    if (prior && prior.day > day) return false;
    if (scheduled) {
      // Includes duplicate submissions and a paused review superseded by a new miss.
      if (!prior || prior.due === null || prior.due > day) return false;
    } else if (correct) {
      return false;
    }

    const stage = correct ? prior.stage + 1 : 0;
    const due = stage === intervals.length ? null : day + intervals[stage];
    if (due !== null && !natural(due)) return false;
    if (!map(state.reviews)) state.reviews = {};
    state.reviews[id] = {
      day, stage, due, lastItem: itemIndex,
      sourceItem: scheduled ? prior.sourceItem : itemIndex,
    };
    return true;
  }

  function queue(state, day) {
    const rows = [];
    if (!natural(day)) return rows;
    for (let id = 0; id < 24; id++) {
      const row = entry(state, id);
      if (!row) continue;
      const {due, stage, lastItem} = row;
      const status = due === null ? 'kept' : due <= day ? 'due' : 'waiting';
      rows.push({id, due, stage, lastItem, status});
    }
    return rows.sort((a, b) => (a.due ?? Infinity) - (b.due ?? Infinity) || a.id - b.id);
  }

  function pick(state, id, day, count) {
    if (!skill(id) || !natural(day) || !natural(count) || !count) return null;
    const row = entry(state, id);
    const tries = state?.tries?.[id];
    const skip = [];
    // With just two items, avoiding an immediate repeat takes priority.
    if (row) {
      for (const i of [row.lastItem, row.sourceItem]) {
        if (skip.length < count - 1 && i < count && !skip.includes(i)) skip.push(i);
      }
    }
    // Rotate through the allowed indices. Skipping *after* selection could
    // give the same exercise on consecutive attempts around a blocked index.
    let index = (day + id + (natural(tries) ? tries : 0)) % (count - skip.length);
    for (const i of skip.sort((a, b) => a - b)) if (index >= i) index++;
    return index;
  }

  // Keep one reference per missed question, independent of the schedule.
  // This also covers extra practice. No free text goes into the book.
  function remember(state, id, index, correct, origin) {
    if (!map(state) || !skill(id) || !natural(index) ||
        typeof correct !== 'boolean' || ![1, 2, 4].includes(origin)) return;
    const saved = state.skillMisses?.[id];
    const previous = Array.isArray(saved) ? saved : [];
    const before = previous.find(m => m?.index === index);
    if (correct && !before) return;
    if (!map(state.skillMisses)) state.skillMisses = {};
    const via = (before?.via || 0) | (correct ? 0 : origin);
    const row = {index, via, corrected: correct};
    const others = previous.filter(m => m?.index !== index);
    state.skillMisses[id] = correct ? others.concat(row) : [row, ...others];
  }

  function book(state, day) {
    const rows = queue(state, day);
    for (let id = 0; id < 24; id++) {
      const history = state.skillMisses?.[id];
      if (!Array.isArray(history) || !history.length) continue;
      if (rows.some(r => r.id === id)) continue;
      rows.push({id, status:'extra', corrected:history.every(m => m?.corrected)});
    }
    return rows;
  }

  root.GuestRecall = Object.freeze({record, queue, pick, remember, book});

  // Guest cards have stable topic * 10 + position IDs. Skill IDs overlap,
  // so a self-rating must never update the exercise queue or daily check-in.
  const cardIds = new Set([
    0, 1, 2, 3, 10, 11, 12, 13, 20, 21, 22,
    30, 31, 32, 33, 34, 40, 41, 42, 43, 50, 51, 52, 53,
  ]);
  const cardIntervals = [1, 1, 3, 7, 14]; // Again, then four levels of Got it.

  function cardEntry(state, id) {
    const rows = state?.cardReviews, ratings = state?.cards;
    if (!cardIds.has(id) || !map(rows) || !Object.hasOwn(rows, id) ||
        !map(ratings) || !Object.hasOwn(ratings, id) || !map(rows[id])) return null;
    const {stage, day, due} = rows[id], known = ratings[id];
    // Early practice can leave less than a full interval until the due date.
    if (!natural(stage) || stage >= cardIntervals.length || known !== (stage > 0) ||
        !natural(day) || !natural(due) || due <= day || due - day > cardIntervals[stage]) return null;
    return {id, stage, due, day, known};
  }

  function rateCard(state, id, day, known) {
    if (!map(state) || !cardIds.has(id) || !natural(day) || typeof known !== 'boolean') return false;
    const prior = cardEntry(state, id);
    if (prior && day < prior.day) return false;
    let stage = 0;
    if (known) {
      // Only a successful recall on or after the due day earns a longer gap.
      // Recalling a missed card on the same day still schedules it for tomorrow.
      stage = prior?.known ? Math.min(prior.stage + Number(day >= prior.due), cardIntervals.length - 1) : 1;
    }
    const due = known && prior && day < prior.due ? prior.due : day + cardIntervals[stage];
    if (!natural(due)) return false;
    if (!map(state.cards)) state.cards = {};
    if (!map(state.cardReviews)) state.cardReviews = {};
    state.cards[id] = known;
    state.cardReviews[id] = {day, stage, due};
    return true;
  }

  function cardQueue(state, day) {
    const rows = [];
    if (!natural(day)) return rows;
    for (const id of cardIds) {
      const row = cardEntry(state, id);
      if (row) rows.push({...row, status: row.due <= day ? 'due' : 'waiting'});
    }
    return rows.sort((a, b) => a.due - b.due || a.id - b.id);
  }

  root.GuestCards = Object.freeze({record: rateCard, queue: cardQueue, entry: cardEntry});
})(typeof window === 'undefined' ? globalThis : window);

;
'use strict';
// Keep glosses independent of answer keys, unit conversions and study records.
// The same renderer runs on the school site and in the offline guest file.
((root)=>{
  const terms=new Map([
    ['PCM','Pulse-code modulation. A way to store sound as a sequence of numbers, each representing the signal level at one instant.'],
    ['RLE','Run-length encoding. A compression method for repeated values in a sequence.'],
    ['RGB','Red, green and blue. A colour is described by the intensity of each of these components.'],
    ['ASCII','A character set that assigns a number to each letter, digit and symbol it supports.'],
    ['UTF-8','A way to encode Unicode text as a sequence of bytes.'],
    ['BCD','Binary-coded decimal. A way of writing decimal digits using binary codes.'],
    ['Hz','Hertz. A unit of frequency.'],
    ['kHz','Kilohertz. In audio, this describes how often the recorder takes a sample.'],
    ['ms','Milliseconds. A unit of time used for short durations.'],
    ['KiB','Kibibyte. A unit of storage with a binary prefix.'],
    ['MiB','Mebibyte. A unit of storage with a binary prefix.'],
    ['kB','Kilobyte. A unit of storage with a decimal prefix.'],
    ['MB','Megabyte. A unit of storage with a decimal prefix.'],
    ['LAN','Local area network.'],
    ['WAN','Wide area network.'],
    ['DSL','Digital subscriber line. A type of broadband connection.'],
    ['MAC','Media access control. A MAC address identifies a network interface.'],
    ['CSMA/CD','Carrier sense multiple access with collision detection. A method for sharing an Ethernet link.'],
    ['IP','Internet Protocol. A set of rules for sending packets across networks.'],
    ['IPv4','Internet Protocol version 4. A version of IP with its own address format.'],
    ['IPv6','Internet Protocol version 6. A version of IP with its own address format.'],
    ['DNS','Domain Name System. A naming service used on the Internet.'],
    ['IMAP','Internet Message Access Protocol. A way for a mail app to access messages on a server.']
  ]);
  const units=new Set(['kHz','Hz','ms','KiB','MiB','kB','MB']);
  const tokens=/CSMA\/CD|UTF[-‑]8|LANs?|WANs?|IPv[46]|IMAP|ASCII|PCM|RLE|RGB|BCD|DSL|MAC|DNS|IP|kHz|Hz|ms|KiB|MiB|kB|MB/g;
  const word=/[\p{L}\p{M}\p{N}_]/u;
  const panels=new WeakMap();
  let serial=0;
  function render(parent,text){
    const source=String(text??'');
    panels.get(parent)?.remove();
    panels.delete(parent);
    parent.textContent=source;
    // Never put a button inside another interactive control, or reveal the
    // expansion when that is the question being asked.
    if(parent.closest('button,a,label,summary,code,pre,[role="button"]')||
       /\b(?:define|expand|meaning of|stands? for|short for|what does .{1,24} mean|full (?:form|name))\b/i.test(source)||
       /\bwhat is (?:an? |the )?[A-Z][A-Za-z0-9/-]*\s*\?/i.test(source))return;
    const doc=parent.ownerDocument,seen=new Set();
    let offset=0,panel,current;
    for(const match of source.matchAll(tokens)){
      const [raw]=match,i=match.index,end=i+raw.length;
      const key=raw.replace('‑','-').replace(/^(LAN|WAN)s$/,'$1');
      const left=source[i-1]||'';
      if(!terms.has(key)||seen.has(key)||word.test(source[end]||'')||
         (word.test(left)&&!(units.has(key)&&/\d/.test(left))))continue;
      seen.add(key);
      if(!panel){
        panel=doc.createElement('div');
        panel.className='term-help-note';
        panel.id='term-help-'+(++serial);
        panel.hidden=true;
        panel.setAttribute('role','status');
        panels.set(parent,panel);
        parent.replaceChildren();
      }
      parent.append(source.slice(offset,i));
      const b=doc.createElement('button');
      b.type='button';
      b.className='term-help-word';
      b.textContent=raw;
      b.title='Explain '+raw;
      b.setAttribute('aria-expanded','false');
      function close(){
        current.setAttribute('aria-expanded','false');
        current.removeAttribute('aria-describedby');
        current=null;
        panel.hidden=true;
        panel.replaceChildren();
      }
      b.onclick=()=>{
        if(current===b){close();return;}
        if(current)close();
        current=b;
        if(panel.parentNode!==parent.parentNode)parent.after(panel);
        panel.hidden=false;
        const title=doc.createElement('strong');
        title.textContent=raw+' · ';
        panel.append(title,terms.get(key));
        b.setAttribute('aria-expanded','true');
        b.setAttribute('aria-describedby',panel.id);
      };
      b.onkeydown=event=>{
        if(event.key==='Escape'&&current){
          event.preventDefault();event.stopPropagation();close();
        }
      };
      parent.append(b);
      offset=end;
    }
    if(panel)parent.append(source.slice(offset));
  }
  root.TermHelp=Object.freeze({render});
})(typeof window==='undefined'?globalThis:window);

;
'use strict';

// Eight adapted fields from reviewed Chapter 1 questions. Each check applies
// only to the requested value, never the original marks or a student's working.
(() => {
  const items = [
    {
      id: 's24_13_q1_a',
      source: '9618/13 · May/June 2024 · Q1(a) · Second blank',
      topic: 'Storage units',
      prompt: 'How many bytes does a file of exactly 3 KiB contain?',
      format: 'Bytes',
      answer: '3072',
      explanation: 'One kibibyte is 1,024 bytes. Three of them give 3 × 1,024 = 3,072 bytes.',
    },
    {
      id: 'w22_13_q9_a_i',
      source: '9618/13 · October/November 2022 · Q9(a)(i)',
      topic: 'Binary to hex',
      prompt: 'Write the unsigned byte 10010011 as two hexadecimal digits.',
      format: '2 hex digits',
      answer: '93',
      explanation: 'Split the byte into 1001 and 0011. These groups give the hex digits 9 and 3, in that order.',
    },
    {
      id: 'w23_12_q3_b_ii',
      source: '9618/12 · October/November 2023 · Q3(b)(ii)',
      topic: 'Binary-coded decimal',
      prompt: 'A display stores a number as 1000 0110 0101 in BCD. What denary number does it show?',
      format: 'Denary integer',
      answer: '865',
      explanation: 'BCD stores one decimal digit per four bits. The three groups read as 8, 6 and 5.',
    },
    {
      id: 's25_12_q2_a',
      source: '9618/12 · May/June 2025 · Q2(a) · Binary column',
      topic: 'Denary to binary',
      prompt: 'Write denary 558 in a 12-bit unsigned register. Include any leading zeros.',
      format: '12 bits',
      answer: '001000101110',
      explanation: 'Use the positions for 512, 32, 8, 4 and 2. Filling all twelve places gives 0010 0010 1110.',
    },
    {
      id: 's22_11_q1_b',
      source: '9618/11 · May/June 2022 · Q1(b) · Final value',
      topic: 'Two’s complement',
      prompt: 'What eight bits represent denary −100 in two’s complement?',
      format: '8 bits',
      answer: '10011100',
      explanation: 'Start with +100 as 0110 0100. Flip every bit to get 1001 1011, then add one to get 1001 1100.',
    },
    {
      id: 's23_12_q4_b',
      source: '9618/12 · May/June 2023 · Q4(b) · Final value',
      topic: 'One’s complement',
      prompt: 'What eight bits represent denary −120 in one’s complement?',
      format: '8 bits',
      answer: '10000111',
      explanation: 'Start with +120 as 0111 1000. Flip all eight bits to get 1000 0111. For one’s complement, stop here.',
    },
    {
      id: 's26_13_q6_c',
      source: '9618/13 · May/June 2026 · Q6(c)',
      topic: 'Reading signed binary',
      prompt: 'A 12-bit register holds 0110 1011 0001 in two’s complement. Give its denary value.',
      format: 'Signed denary integer',
      answer: '1713',
      explanation: 'The sign bit is zero. The set bits contribute 1,024 + 512 + 128 + 32 + 16 + 1 = 1,713.',
    },
    {
      id: 'w25_11_q1_a_iii',
      source: '9618/11 · October/November 2025 · Q1(a)(iii) · Final value',
      topic: 'Reading signed binary',
      prompt: 'A 12-bit register holds 1111 1011 1100 in two’s complement. Give its denary value.',
      format: 'Signed denary integer',
      answer: '-68',
      explanation: 'The sign bit is one. Flip all twelve bits and add one to get 0000 0100 0100. The magnitude is 68, so the value is −68.',
    },
  ].map(Object.freeze);
  const byId = new Map(items.map(item => [item.id, item]));

  // Match the keyboard variants accepted by paper_drills.py. Avoid NFKC,
  // which would silently turn superscripts or circled digits into answers.
  function parse(id, raw, draft = false) {
    const item = byId.get(id);
    if (!item) return {error: 'Choose a question from this set.'};
    if (typeof raw !== 'string' || raw.length > 64) return {error: 'Enter up to 64 characters.'};
    const text = raw.replace(/[！-～]/g, c => String.fromCharCode(c.charCodeAt(0) - 0xfee0))
      .replace(/[−–﹣]/g, '-').replace(/[　\u00a0\u202f]/g, ' ')
      .replace(/ +/g, ' ').replace(/^ | $/g, '');
    if (!text) return draft ? {} : {error: 'Enter an answer first.'};
    if (/[^ -~]/.test(text)) return {error: 'Use one line of digits, with a minus sign if needed.'};
    const hex = item.format === '2 hex digits';
    if (hex || item.format.endsWith(' bits')) {
      const value = text.toUpperCase().replace(hex ? /^0X/ : /^0B/, '').replaceAll(' ', '');
      const width = item.answer.length;
      if (value.length > width || (!draft && value.length !== width) ||
          !(hex ? /^[0-9A-F]*$/ : /^[01]*$/).test(value)) {
        return {error: hex ? 'Enter exactly two hexadecimal digits from 0–9 or A–F.'
          : 'Enter exactly ' + width + ' bits using only 0 and 1. Keep leading zeros.'};
      }
      return {value};
    }
    const number = item.format === 'Bytes'
      ? text.replace(draft ? /(\d) ?(?:B|b|by|byt|bytes?)$/ : /(\d) ?(?:B|bytes?)$/, '$1')
      : text;
    const digits = number.replace(/[ ,]/g, '');
    // A partial thousands group can be saved, but cannot be submitted.
    const complete = /^[+-]? ?(?:\d+|\d{1,3}(?:,\d{3})+|\d{1,3}(?: \d{3})+)$/;
    if (!/^[+-]?\d{0,6}$/.test(digits) || !(draft ? /^[+-]?[\d ,]*$/ : complete).test(number)) {
      return {error: 'Enter one whole number of up to six digits. Include a minus sign if negative.'};
    }
    return {value: String(Number(digits))};
  }

  const api = Object.freeze({
    id: 'ch1-week-01',
    items: Object.freeze(items),
    safeDraft: (id, raw) => !parse(id, raw, true).error,
    validate: (id, raw) => parse(id, raw).error || '',
    check(id, raw) {
      const parsed = parse(id, raw);
      return !parsed.error && parsed.value === byId.get(id).answer;
    },
  });
  if (typeof window !== 'undefined') window.WeekOne = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();

;
'use strict';
// Anonymous browser profiles. A code labels a local folder. It is not a secret
// or an authentication token and is never part of a URL or a server request.
window.LocalProfiles=(()=>{
  const valid=code=>typeof code==='string'&&/^CS-[A-F0-9]{8}$/.test(code);
  const code=()=> 'CS-'+Array.from(crypto.getRandomValues(new Uint8Array(4)),
    n=>n.toString(16).padStart(2,'0')).join('').toUpperCase();
  const select=document.querySelector('#profile');
  const warning=document.querySelector('#save-warning');
  const panel=document.querySelector('#profiles');
  const list=panel.querySelector('.profile-list');
  const body=document.querySelector('#app');
  let base,identity='',expected=null,blocked=false,firstKey,available=true;
  function index(){
    const result=JSON.parse(localStorage.getItem(base+':directory'));
    if(result===null)return null;
    if(!Array.isArray(result.ids)||!result.ids.length||!result.ids.every(valid)||
      !result.ids.includes(result.current)||new Set(result.ids).size!==result.ids.length)throw Error('Invalid directory');
    return result;
  }
  function set(row){
    localStorage.setItem(base+':directory',JSON.stringify(row));
    try{sessionStorage.setItem(base+':selected',row.current);}catch{}
    load(row.current,row.ids[0]);
  }
  function load(id,first){
    identity=id;firstKey=first;
    select.textContent=id;
    select.setAttribute('aria-label','Local profile '+id+' · Switch profile');
    panel.querySelector('.active-code').textContent=id;
  }
  function storageKey(){return identity===firstKey?base:base+':'+identity;}
  function alert(text,reload=false){
    warning.replaceChildren();
    const msg=document.createElement('span');msg.textContent=text;warning.append(msg);
    if(reload){
      blocked=true;
      body.inert=true;
      document.querySelector('#clear').disabled=true;
      const b=document.createElement('button');
      b.type='button';b.textContent='Load latest';
      b.onclick=()=>location.reload();warning.append(b);
    }
    warning.hidden=false;
  }
  function open(namespace){
    base=namespace;
    try{
      let row=index();
      if(!row){
        const id=code();
        row={current:id,ids:[id]};
        set(row);
      }else{
        let previous;
        try{previous=sessionStorage.getItem(base+':selected');}catch{}
        load(row.ids.includes(previous)?previous:row.current,row.ids[0]);
      }
    }catch{
      available=false;select.disabled=true;
      select.textContent='Guest';
      alert('Browser storage unavailable. Practice is temporary. Enable local storage to submit homework.');
    }
    return available;
  }
  function read(){
    if(!available)return null;
    expected=localStorage.getItem(storageKey());
    return expected;
  }
  function conflict(){
    alert('This profile changed in another tab. Reload before editing to protect the latest work.',true);
  }
  function save(state){
    if(blocked||!available)return false;
    try{
      if(localStorage.getItem(storageKey())!==expected||!index()?.ids.includes(identity)){
        conflict();return false;
      }
      const value=JSON.stringify(state);
      localStorage.setItem(storageKey(),value);expected=value;
      warning.hidden=true;return true;
    }catch{
      alert('Changes could not be saved. Free some browser storage and retry before leaving.');
      return false;
    }
  }
  function stale(e){
    if(!available||(e.key!==null&&e.key!==storageKey()))return false;
    try{return localStorage.getItem(storageKey())!==expected;}
    catch{return true;}
  }
  function switchTo(id){
    try{
      const row=index();
      if(id===null){
        do{id=code();}while(row.ids.includes(id));
        row.ids.push(id);
      }
      if(!row.ids.includes(id))throw Error();
      row.current=id;set(row);
      // A fresh document clears input, timers and previous profile state.
      body.inert=true;body.hidden=true;
      panel.close();location.reload();
    }catch{
      panel.querySelector('.profile-note').textContent='Could not switch profiles. Please try again.';
    }
  }
  select.onclick=()=>{
    try{
      list.replaceChildren();
      for(const id of index().ids){
        const b=document.createElement('button');
        b.type='button';b.textContent=id;
        if(id===identity){b.disabled=true;b.textContent+='   ·   Current';}
        else b.onclick=()=>switchTo(id);
        list.append(b);
      }
      panel.showModal();
    }catch{alert('Could not open your profiles. Check browser storage.');}
  };
  panel.querySelector('.create-profile').onclick=()=>switchTo(null);
  panel.querySelector('.close-profiles').onclick=()=>panel.close();
  return {open,read,peek:()=>localStorage.getItem(storageKey()),save,alert,stale,conflict,get id(){return identity;}};
})();

;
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
    function page(label, back = ctx.home, backLabel = 'Back to Today') {
      root.replaceChildren();
      const bar = box(root,'hw-top');
      button(bar,'hw-link hw-back',backLabel,back);
      add(bar,'span','hw-profile',ctx.profile);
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
      if (saveNote) saveNote.textContent = 'Draft saved on this device';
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
      add(form,'p','hw-source',q.source+' · '+q.topic);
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
      saveNote = add(form,'p','hw-save',work.draft?'Draft saved on this device':'Saved on this device as you type');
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
      const submit = add(actions,'button','primary hw-next',last?'Review answers':'Next question');
      submit.type = 'submit';
      form.onsubmit = e => {
        e.preventDefault();
        if (!live(form)) return;
        if (input.value !== answers[q.id] && !change()) return;
        if (!valid(q,input.value)) {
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
      add(panel,'p','hw-count',n+' of '+count+' complete');
      const list = box(panel,'hw-list');
      let missing = -1;
      for (const [i,q] of items.entries()) {
        const ok = valid(q,answers[q.id]);
        if (!ok && missing < 0) missing = i;
        const b = button(list,'hw-row','',() => {
          if (saveDraft(i)) question(i,true);
        });
        b.dataset.question = q.id;
        add(b,'span','hw-num',i+1);
        add(b,'span','hw-topic',q.topic);
        add(b,'span',ok?'hw-answer':'hw-missing',ok?answers[q.id].trim():answers[q.id].trim()?'Incomplete':'Blank');
        add(b,'span','hw-change','Edit');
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
        add(panel,'p','hw-help',note+'This saves version '+(version()+1)+' on this device. Download the record afterwards and give it to your teacher.');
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
        const answer = box(item,'hw-detail');
        add(answer,'small','hw-source',q.source);
        ctx.terms(add(answer,'p','hw-original'),q.prompt);
        const pair = box(answer,'hw-comparison');
        add(pair,'span','','Your answer');
        add(pair,'strong','hw-answer',raw);
        if (!correct) {
          add(pair,'span','','Correct answer');
          add(pair,'strong','hw-answer',q.answer);
          if (first) item.open = true;
          first = false;
        }
        ctx.terms(add(answer,'p','hw-why'),q.explanation);
      }
    }
    function when(v) {
      return stamp(v.submitted)+' Shanghai · '+(late(Date.parse(v.submitted))?'Late':'On time');
    }
    function receipt(v, historic = false) {
      const {panel} = historic ? page('Week 1 · History',historyList,'Back to history') : page('Week 1 · Chapter 1');
      const correct = score(v);
      const title = add(panel,'h1','hw-heading',historic?'Version '+v.version:'Submitted on this device');
      add(panel,'p','hw-time',(historic?'':'Version '+v.version+' · ')+when(v));
      const result = box(panel,'hw-score');
      const tally = box(result,'');
      add(tally,'span','','Practice score');
      add(tally,'strong','',correct+' / '+count);
      const bar = box(result,'hw-meter');
      bar.setAttribute('aria-hidden','true');
      for (const q of items) add(bar,'span',week.check(q.id,v.answers[q.id])?'hw-hit':'');
      if (!historic) {
        add(panel,'p','hw-help','To hand in your work, download the record and send the file to your teacher.');
        button(panel,'primary hw-full hw-download','Download record',ctx.download);
        const links = box(panel,'hw-links');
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
    } else if (draft && version() < limit) {
      answers = copy(draft.answers);
      resume(draft);
    } else if (latest()) {
      receipt(latest());
    } else {
      answers = copy({});
      question(0);
    }
  }

  return Object.freeze({mount});
})();
