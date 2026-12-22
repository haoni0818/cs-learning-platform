'use strict';

// The caller owns the Shanghai calendar day, attempt counters and persistence.
// Only an actual miss starts a schedule. Existing progress cannot imply a miss.
((root) => {
  const intervals = [1, 3, 7];
  const natural = n => Number.isSafeInteger(n) && n >= 0;
  const skill = id => natural(id) && id < 24;
  const map = value => value !== null && typeof value === 'object' && !Array.isArray(value);
  const verified = row => natural(row?.independent) && row.independent <= row.stage ? row.independent : undefined;

  function entry(state, id) {
    const rows = state?.reviews;
    if (!map(rows) || !Object.hasOwn(rows, id)) return null;
    const row = rows[id];
    if (!map(row) || !natural(row.stage) || row.stage > intervals.length ||
        !natural(row.lastItem) || !natural(row.sourceItem) || !natural(row.day)) return null;
    const due = row.stage === intervals.length ? null : row.day + (row.assisted === true ? 1 : intervals[row.stage]);
    return due === row.due ? row : null;
  }

  // An omitted hint flag is unknown on older clients. Only explicit false
  // gives evidence of an independent pass. Never infer it from the stage.
  function record(state, id, itemIndex, day, correct, scheduled = false, assisted) {
    if (!map(state) || !skill(id) || !natural(itemIndex) || !natural(day) ||
        typeof correct !== 'boolean' || typeof scheduled !== 'boolean' ||
        (assisted !== undefined && typeof assisted !== 'boolean')) return false;
    const prior = entry(state, id);
    if (prior && prior.day > day) return false;
    if (scheduled) {
      // Includes duplicate submissions and a paused review superseded by a new miss.
      if (!prior || prior.due === null || prior.due > day) return false;
    } else if (correct) {
      return false;
    }

    // A correct answer with help keeps earlier passes. Move to a fresh
    // variant tomorrow, even if the current interval is three or seven days.
    const helped = correct && assisted === true;
    const stage = correct ? prior.stage + Number(!helped) : 0;
    const due = stage === intervals.length ? null : day + (helped ? 1 : intervals[stage]);
    if (due !== null && !natural(due)) return false;
    if (!map(state.reviews)) state.reviews = {};
    const next = {
      day, stage, due, lastItem: itemIndex,
      sourceItem: scheduled ? prior.sourceItem : itemIndex,
    };
    if (helped) next.assisted = true;
    const passed = verified(prior);
    if (assisted !== undefined || passed !== undefined) {
      next.independent = correct ? (passed ?? 0) + Number(assisted === false) : 0;
    }
    state.reviews[id] = next;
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
      const item = {id, due, stage, lastItem, status};
      if (row.assisted === true && due !== null) item.assisted = true;
      if (verified(row) !== undefined) item.independent = row.independent;
      rows.push(item);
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
        typeof correct !== 'boolean' || ![1, 2, 4, 8].includes(origin)) return;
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

  // Keep one real card reference per study day. Previous clients retained
  // only the most recent rating on each card. A due date or an undated
  // self-rating is never evidence that the student studied on that date.
  function calendar(state, today) {
    const days = {};
    const saved = state?.goalCards;
    const valid = d => natural(d) && d >= today - 89 && d <= today;
    if (map(saved)) {
      for (const [key, id] of Object.entries(saved)) {
        if (String(+key) !== key || !valid(+key)) continue;
        const last = cardEntry(state, id);
        if (last && last.day >= +key) days[key] = id;
      }
    }
    for (const id of cardIds) {
      const row = cardEntry(state, id);
      if (row && valid(row.day)) days[row.day] ??= id;
    }
    return days;
  }

  root.GuestCards = Object.freeze({record: rateCard, queue: cardQueue, entry: cardEntry, calendar});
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
    normalise: (id, raw) => parse(id, raw).value ?? null,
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
  function candidates(){
    if(!available)return [];
    try{
      const options=[];
      for(const id of index().ids){
        const name=id===firstKey?base:base+':'+id;
        const raw=localStorage.getItem(name);
        if(!raw)continue;
        try{
          const state=window.CleanProfile.copy(JSON.parse(raw));
          if(!state.marks?.length&&!state.warmupMisses&&!state.reasoning&&!state.reasoningPending&&!state.days.length&&
             !Object.keys(state.tries).length&&!Object.keys(state.cards).length&&
             !Object.keys(state.sessions).length&&!state.homework?.draft&&!state.homework?.versions?.length)continue;
          options.push({id,current:id===identity,state,unchanged:()=>localStorage.getItem(name)===raw});
        }catch{} // Inconsistent local data is never uploaded.
      }
      return options;
    }catch{return [];}
  }
  return {open,read,candidates,peek:()=>localStorage.getItem(storageKey()),save,alert,stale,conflict,get id(){return identity;}};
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

;
'use strict';

// Original short questions for the skills in Week 1. A saved attempt refers
// to a field ID and an index, so append variants without reordering the lists.
(() => {
  const bits = (value, width) => value.toString(2).padStart(width, '0');
  const grouped = word => word.match(/..../g).join(' ');
  const invert = word => word.replace(/[01]/g, bit => bit === '1' ? '0' : '1');
  const places = value => [...bits(value, 12)].flatMap((bit, i) =>
    bit === '1' ? [2 ** (11 - i)] : []).join(' + ');

  function storage(size) {
    const answer = String(size * 1024);
    const hint = size === 1 ? 'Which power of two is just above 1000?' :
      size === 1.5 ? 'Find the bytes in one KiB and add half as many again.' :
      size < 1 ? 'Find the bytes in one KiB. ' + (size === 0.5 ? 'Halve that number.' : 'Halve it twice.') :
      'Find the bytes in one KiB. ' + (size === 2 ? 'Double that number.' : 'Double it twice.');
    const working = size === 1 ? '' : size < 1 ? ` Divide by ${1 / size} to get ${answer} bytes.` :
      size === 1.5 ? ' One and a half KiB takes 1024 + 512 = 1536 bytes.' :
      ` For ${size} KiB, multiply ${size} × 1024 = ${answer} bytes.`;
    return {
      prompt: `A file occupies ${size} KiB. How many bytes is that?`,
      answer, format: 'denary', unit: 'bytes', hint,
      explanation: 'The binary prefix Ki means 2¹⁰. One KiB holds 1024 bytes.' + working,
    };
  }

  function hexadecimal(value) {
    const byte = bits(value, 8);
    const answer = value.toString(16).toUpperCase().padStart(2, '0');
    const steps = byte.match(/..../g).map((part, index) => {
      const digit = answer[index];
      const n = parseInt(part, 2);
      return `${part} gives ${n}` + (n >= 10 ? ` (hex ${digit})` : '');
    });
    return {
      prompt: `Convert the byte ${byte} to exactly two hexadecimal digits.`,
      answer, format: 'hex', unit: '2 hex digits',
      hint: 'Split the byte in half. Each four-bit group gives one digit, with A to F for 10 to 15.',
      explanation: `${steps.join(' and ')}. Keep both digits in order to get ${answer}.`,
    };
  }

  function bcd(value) {
    const digits = [...String(value)];
    const groups = digits.map(d => bits(Number(d), 4));
    return {
      prompt: `A counter stores ${groups.join(' ')} in BCD. What denary number does it show?`,
      answer: String(value), format: 'denary', unit: 'denary',
      hint: 'Use the weights 8, 4, 2 and 1 separately for each group of four bits.',
      explanation: `Each group is one digit. Read ${digits.join(', ')} from left to right to get ${value}.`,
    };
  }

  function unsigned(value) {
    const answer = bits(value, 12);
    return {
      prompt: `Write denary ${value} in unsigned 12-bit binary. Keep the leading zeros.`,
      answer, format: 'binary', unit: '12 bits',
      hint: 'Find the largest power of two that fits, then repeat with the remainder.',
      explanation: `${value} = ${places(value)}. Set those positions to 1 and all others to 0 to get ${grouped(answer)}.`,
    };
  }

  function encode(magnitude, twos) {
    const positive = bits(magnitude, 8);
    const flipped = invert(positive);
    const answer = twos ? bits(parseInt(flipped, 2) + 1, 8) : flipped;
    return {
      prompt: `Represent denary −${magnitude} in 8-bit ${twos ? 'two’s' : 'one’s'} complement.`,
      answer, format: 'binary', unit: '8 bits',
      hint: 'Start with the positive value in eight bits. ' + (twos ? 'Flip each bit and add 1.' : 'Flip each bit and stop.'),
      explanation: `+${magnitude} is ${grouped(positive)}. Flipping all eight bits gives ${grouped(flipped)}.` +
        (twos ? ` Add 1 to get ${grouped(answer)}.` : ' That is the final one’s complement pattern.'),
    };
  }

  function decode(value) {
    const word = bits(value < 0 ? 4096 + value : value, 12);
    return {
      prompt: `A 12-bit two’s complement register contains ${grouped(word)}. What is its denary value?`,
      answer: String(value), format: 'denary', unit: 'denary',
      hint: 'Check the first bit. For a negative value, flip the bits and add 1 to find the magnitude.',
      explanation: value < 0 ?
        `The leading 1 means negative. Flip to ${grouped(invert(word))} and add 1 to get ${grouped(bits(-value, 12))}. The magnitude is ${-value}, so the value is −${-value}.` :
        `The leading 0 means the value is non-negative. Add the set positions to get ${places(value)} = ${value}.`,
    };
  }

  const items = {
    s24_13_q1_a: [2, 1, 4, 0.5, 0.25, 1.5].map(storage),
    w22_13_q9_a_i: [0x25, 0xA2, 0x0F, 0xC0, 0x7D, 0xEB].map(hexadecimal),
    w23_12_q3_b_ii: [214, 503, 702, 940, 118, 680].map(bcd),
    s25_12_q2_a: [18, 35, 69, 130, 260, 513].map(unsigned),
    s22_11_q1_b: [3, 6, 8, 12, 17, 20].map(n => encode(n, true)),
    s23_12_q4_b: [4, 9, 10, 13, 18, 24].map(n => encode(n, false)),
    s26_13_q6_c: [5, 9, 20, 26, 34, 72].map(decode),
    w25_11_q1_a_iii: [-2, -5, -7, -10, -16, -21].map(decode),
  };
  for (const list of Object.values(items)) {
    list.forEach(Object.freeze);
    Object.freeze(list);
  }
  window.GuestTransfer = Object.freeze({items: Object.freeze(items)});
})();

;
'use strict';

// A follow-up belongs to a particular homework field, even when two fields
// share a practice skill. Only the scheduler and missed variants are stored.
((root) => {
  const skills = [0, 2, 3, 1, 5, 4, 6, 6];
  const gaps = [1, 3, 7];
  const natural = n => Number.isSafeInteger(n) && n >= 0;
  const map = v => v !== null && typeof v === 'object' && !Array.isArray(v);
  const shanghaiDay = stamp => Math.floor((Date.parse(stamp) + 8 * 3600000) / 86400000);

  // The start version distinguishes two misses separated by a correction,
  // including resubmissions on the same day. A draft has no effect here.
  function sources(state) {
    const week = root.WeekOne, work = state?.homework;
    if (!week || work?.id !== week.id || !Array.isArray(work.versions) ||
        !work.versions.length || work.versions.length > 100) return [];
    const fields = week.items.map(({id}, i) => ({
      id, number:i + 1, skill:skills[i], start:0, corrected:true,
    }));
    for (const [i, v] of work.versions.entries()) {
      if (v?.version !== i + 1 || !map(v.answers) || typeof v.submitted !== 'string') return [];
      const day = shanghaiDay(v.submitted);
      if (!natural(day)) return [];
      for (const field of fields) {
        const answer = v.answers[field.id];
        if (week.validate(field.id, answer)) return [];
        const correct = week.check(field.id, answer);
        if (!correct && field.corrected) {
          field.start = v.version;
          field.day = day;
        }
        field.corrected = correct;
      }
    }
    return fields.filter(f => f.start && root.GuestTransfer?.items[f.id]?.length);
  }

  function progress(state, source, today) {
    const {id, number, skill, start, corrected} = source;
    const count = root.GuestTransfer.items[id].length;
    const prior = state.followUps?.[id];
    const active = prior?.start === start && natural(prior.day) && prior.day >= source.day &&
      natural(prior.stage) && prior.stage <= gaps.length;
    const day = active ? prior.day : source.day;
    const stage = active ? prior.stage : 0;
    const helped = active && prior.assisted === true && stage < gaps.length;
    const due = stage === gaps.length ? null : day + (helped ? 1 : gaps[stage]);
    const status = due === null ? 'kept' : due <= today ? 'due' : 'waiting';
    const valid = i => natural(i) && i < count;
    const index = valid(prior?.index) ? prior.index : 0;
    // Keep specific misses through a new cycle. Never return storage references.
    const misses = [];
    if (Array.isArray(prior?.misses)) {
      for (const m of prior.misses) {
        if (valid(m?.index) && typeof m.corrected === 'boolean' && !misses.some(p => p.index === m.index)) {
          misses.push({index:m.index, corrected:m.corrected});
        }
      }
    }
    const row = {id, number, skill, stage, due, status, index, corrected, misses};
    if (helped) row.assisted = true;
    if (active && natural(prior.independent) && prior.independent <= stage) row.independent = prior.independent;
    return {day, row};
  }

  function rows(state, today) {
    if (!natural(today)) return [];
    return sources(state).map(source => progress(state, source, today).row)
      .sort((a,b) => (a.due ?? Infinity) - (b.due ?? Infinity) ||
        Number(a.corrected) - Number(b.corrected) || a.number - b.number);
  }

  function record(state, id, index, today, correct, scheduled = false, assisted) {
    if (!map(state) || !natural(today) || !natural(index) ||
        typeof correct !== 'boolean' || typeof scheduled !== 'boolean' ||
        (assisted !== undefined && typeof assisted !== 'boolean')) return false;
    const source = sources(state).find(f => f.id === id);
    if (!source) return false;
    const count = root.GuestTransfer.items[id].length;
    if (index >= count) return false;
    const {day, row} = progress(state, source, today);
    if (today < day || (scheduled && row.status !== 'due')) return false;

    const misses = row.misses.filter(m => m.index !== index);
    if (!correct) misses.unshift({index, corrected:false});
    else if (misses.length < row.misses.length) misses.push({index, corrected:true});
    const next = {start:source.start, day, stage:row.stage, index:row.index, misses};
    if (scheduled) {
      next.day = today;
      const helped = correct && assisted === true;
      if (helped) next.assisted = true;
      next.stage = correct ? row.stage + Number(!helped) : 0;
      if (next.stage < gaps.length && !natural(today + (helped ? 1 : gaps[next.stage]))) return false;
      // Old passes still count towards the schedule. Only a recorded
      // unassisted answer is evidence of an independent check.
      if (assisted !== undefined || row.independent !== undefined) {
        next.independent = correct ? (row.independent ?? 0) + Number(assisted === false) : 0;
      }
      next.index = (index + 1) % count;
    } else {
      // An optional retry updates the exact miss only.
      if (row.assisted) next.assisted = true;
      if (row.independent !== undefined) next.independent = row.independent;
    }
    if (!map(state.followUps)) state.followUps = {};
    state.followUps[id] = next;
    return true;
  }

  root.GuestFollowUp = Object.freeze({rows, record});
})(window);

;
'use strict';

// A round can be left without a rating. The host owns the submission and
// profile, and decides whether a classroom collection service is available.
window.RoundRating = (() => {
  let serial = 0;
  const add = (host,tag,cls,text) => {
    const node = document.createElement(tag);
    node.className = cls;
    if (text != null) node.textContent = text;
    host.append(node);
    return node;
  };
  function button(host,cls,label,action) {
    const b = add(host,'button',cls,label);
    b.type = 'button';
    b.onclick = action;
    return b;
  }
  function stars(host,caption,choose,selected = 0) {
    const row = add(host,'div','rating-stars');
    row.setAttribute('role','toolbar');
    row.setAttribute('aria-label',caption);
    const buttons = [];
    function paint(level) {
      for (const b of buttons) b.classList.toggle('rating-lit',Number(b.dataset.stars) <= level);
    }
    function select(level) {
      selected = level;
      for (const b of buttons) b.setAttribute('aria-pressed',String(Number(b.dataset.stars) === level));
      paint(level);
    }
    for (let n = 1; n <= 5; n++) {
      const b = button(row,'rating-star',null,() => choose(n));
      b.dataset.stars = String(n);
      b.tabIndex = n === (selected || 1) ? 0 : -1;
      const label = n + (n === 1 ? ' star' : ' stars');
      b.setAttribute('aria-label',label);
      if (n === 5) b.title = 'Submit 5 stars without a comment';
      else if (!selected) b.setAttribute('aria-haspopup','dialog');
      const ns = 'http://www.w3.org/2000/svg';
      const icon = document.createElementNS(ns,'svg');
      const star = document.createElementNS(ns,'path');
      icon.setAttribute('viewBox','0 0 24 24');
      icon.setAttribute('aria-hidden','true');
      star.setAttribute('d','M12 2.4 15 8.7 22 9.6 16.9 14.5 18.2 21.5 12 18.1 5.8 21.5 7.1 14.5 2 9.6 9 8.7Z');
      icon.append(star);
      b.append(icon);
      buttons.push(b);
      b.onpointerenter = e => { if (e.pointerType === 'mouse') paint(n); };
      // One Tab skips all five controls. Arrow keys only preview a rating.
      b.onfocus = () => {
        for (const other of buttons) other.tabIndex = other === b ? 0 : -1;
        paint(n);
      };
      b.onblur = () => paint(selected);
      b.onkeydown = e => {
        const to = {ArrowLeft:n-2,ArrowRight:n,Home:0,End:4}[e.key];
        if (!Number.isInteger(to)) return;
        e.preventDefault();
        buttons[Math.max(0,Math.min(4,to))].focus();
      };
    }
    row.onpointerleave = () => paint(selected);
    if (selected) select(selected);
    return {buttons,select,paint};
  }

  function mount(parent,{activity,submit,cloud}) {
    const root = add(parent,'section','round-rating');
    const title = activity === 'daily' ? 'How was the Daily three?' : 'How was this practice round?';
    const destination = cloud ? 'Shared with your teacher' : 'Saved on this device only';
    const id = 'round-rating-' + (++serial);
    root.setAttribute('aria-label','Optional feedback');
    add(root,'strong','rating-question',title);
    const choices = stars(root,title,n => {
      if (busy || done) return;
      notice.replaceChildren();
      if (n === 5) save(5,'');
      else comment(n);
    });
    const note = add(root,'small','rating-destination','Optional · ' + destination);
    note.id = id;
    for (const b of choices.buttons) b.setAttribute('aria-describedby',id);
    const notice = add(root,'div','rating-notice');
    notice.setAttribute('role','status');
    let busy = false, done = false;

    async function save(n,text,popup) {
      if (busy || done || !root.isConnected) return;
      busy = true;
      const working = cloud ? 'Sending…' : 'Saving…';
      const error = cloud ? 'Could not send your rating.' : 'Could not save your rating on this device.';
      choices.paint(n);
      for (const b of choices.buttons) b.disabled = true;
      notice.textContent = working;
      if (popup) popup.pending(working);
      try {
        await submit(n,n === 5 ? '' : text.trim());
        done = true;
      } catch {
        busy = false;
        if (!root.isConnected) return;
        for (const b of choices.buttons) b.disabled = false;
        notice.replaceChildren();
        if (popup?.dialog.open) {
          popup.failed(error);
        } else {
          add(notice,'span','rating-error',error);
          const retry = button(notice,'rating-retry','Try again',() => {
            if (n === 5) save(5,'');
            else comment(n,text);
          });
          retry.focus({preventScroll:true});
        }
        return;
      }
      if (!root.isConnected) return;
      if (popup?.dialog.open) popup.dialog.close();
      root.replaceChildren(notice);
      notice.replaceChildren();
      add(notice,'div','rating-receipt',cloud ? 'Thanks! Your rating was sent to your teacher.' :
        'Thanks! Your rating was saved on this device.');
    }

    function comment(n,draft = '') {
      if (busy || done || !root.isConnected) return;
      notice.replaceChildren();
      const dialog = add(root,'dialog','rating-dialog');
      const heading = add(dialog,'h2','rating-heading',title);
      heading.id = id + '-heading';
      dialog.setAttribute('aria-labelledby',heading.id);
      const levels = stars(dialog,'Change your rating',value => {
        if (busy) return;
        n = value;
        levels.select(n);
        error.textContent = '';
        send.textContent = action;
        if (n === 5) save(n,'',popup);
      },n);
      const label = add(dialog,'label','rating-label','Comment (optional)');
      const field = add(dialog,'textarea','rating-comment');
      field.id = label.htmlFor = id + '-comment';
      field.placeholder = 'What could we improve?';
      field.autocomplete = 'off';
      field.rows = 3;
      field.maxLength = 300;
      field.value = draft;
      const counter = add(label,'span','rating-counter');
      field.oninput = () => {
        counter.textContent = field.value.length + ' / 300';
        error.textContent = '';
      };
      const hint = add(dialog,'small','rating-hint',destination + '. Please leave out names and contact details.');
      hint.id = id + '-hint';
      field.setAttribute('aria-describedby',hint.id);
      const error = add(dialog,'div','rating-error');
      error.setAttribute('role','alert');
      const actions = add(dialog,'div','rating-actions');
      const cancel = button(actions,'rating-cancel','Cancel',() => dialog.close());
      const action = cloud ? 'Send rating' : 'Save rating';
      const send = button(actions,'primary rating-submit',action,() => {
        if (n < 5 && /CS-[A-Z0-9]{8}|[\w.+-]+@[\w.-]+\.[a-z]{2,}|(?:\d[\s-]*){10,}/i.test(field.value)) {
          error.textContent = 'Please remove account codes and contact details.';
          field.focus();
          return;
        }
        if (n < 5 && field.value.length > field.maxLength) {
          error.textContent = 'Keep your comment to 300 characters.';
          field.focus();
          return;
        }
        save(n,field.value,popup);
      });
      const popup = {
        dialog,
        pending(message) {
          error.textContent = '';
          send.textContent = message;
          cancel.textContent = 'Close';
          for (const b of [...levels.buttons,field,send]) b.disabled = true;
        },
        failed(message) {
          error.textContent = message;
          send.textContent = 'Try again';
          cancel.textContent = 'Cancel';
          for (const b of [...levels.buttons,field,send]) b.disabled = false;
          send.focus();
        }
      };
      dialog.onclose = () => {
        dialog.remove();
        if (!busy && !done) choices.paint(0);
      };
      field.oninput();
      levels.buttons[n-1].autofocus = true;
      dialog.showModal();
    }
    return root;
  }
  return Object.freeze({mount});
})();

;
'use strict';

// Choose a single memory prompt. Nothing here marks a question, rates a card
// or moves a review date. The deck view still offers all scheduled cards.
((root) => {
  // Practice skill -> concept cards, most direct first. Exercise numbers
  // and card IDs refer to different things. No card covers bit packing or
  // percentage saved closely enough to claim a link to these mistakes.
  const concepts = [
    [0], [1], [2], [3],              // storage, binary, hex, BCD
    [10], [10,12], [11], [13],       // signs and arithmetic
    [20], [20], [22], [],            // character codes
    [30], [33], [31], [31,30],       // images
    [42,40], [41], [43], [41],       // audio
    [51,52], [51], [50], [],         // compression
  ];

  function pick(state, today, topics, pendingIds) {
    const homework = root.GuestFollowUp.rows(state, today);
    const planned = state.sessions?.daily;
    const pending = pendingIds ?? (planned?.day === today && Array.isArray(planned.ids)
      ? planned.ids.slice(planned.results?.length || 0, 3) : []);
    const avoid = new Set();
    for (const id of pending) {
      const skill = Number.isInteger(id) ? id : homework.find(row => row.id === id)?.skill;
      for (const card of concepts[skill] || []) avoid.add(card);
      if (skill === 6) avoid.add(10); // decoding a negative value can use negation
    }

    // A draft supplies no evidence. Wait until at least the next Shanghai
    // day after submission. A practice miss can also inform the card after
    // the student has answered that question today.
    const links = new Map();
    function link(row, skill, reason) {
      if (row.stage !== 0 || row.due < today - 6) return;
      for (const id of concepts[skill] || []) {
        if (!links.has(id)) links.set(id, reason);
      }
    }
    // A failed Daily three transfer has already moved its next due date to
    // tomorrow. It is still eligible once the scheduled attempt is recorded.
    const log = state.logs?.[today] ?? (planned?.day === today ? planned.history : null);
    for (const row of homework) {
      const missed = row.due === today + 1 && Array.isArray(log) && log.slice(0,3).some(r =>
        r?.id === row.id && r.scheduled === true && r.correct === false);
      if (missed || (row.due <= today && (!row.corrected || row.misses.some(m => !m.corrected)))) {
        link(row, row.skill, 'From homework');
      }
    }
    const practice = root.GuestRecall.queue(state, today);
    for (const row of practice) {
      if (row.due <= today + 1) link(row, row.id, 'From a missed question');
    }

    const entries = new Map(root.GuestCards.queue(state, today).map(r => [r.id, r]));
    const ids = topics.flatMap((topic, i) => topic.cards.map((_, j) => 10 * i + j));
    const seen = id => typeof state.cards?.[id] === 'boolean';
    const calendar = root.GuestCards.calendar(state, today);
    const history = Object.keys(calendar).map(Number).filter(day => day < today)
      .sort((a,b) => b-a).map(day => calendar[day]);
    const available = ids.filter(id => id !== calendar[today] &&
      (!entries.has(id) || entries.get(id).day < today));
    const safe = available.filter(id => !avoid.has(id));
    const pool = safe.length ? safe : available;
    const ready = pool.filter(id => !entries.has(id) || entries.get(id).status === 'due');
    const due = ready.filter(id => entries.has(id) || state.cards?.[id] === false)
      .sort((a, b) => (entries.get(a)?.due ?? 0) - (entries.get(b)?.due ?? 0));
    const fresh = ready.filter(id => !seen(id));
    const linked = [...links.keys()];

    // Reserve space for new material after two repeat picks, including a
    // card rated Again on consecutive visits. Use study days, not weekdays.
    const repeated = history.length >= 2 && (history[0] === history[1] ||
      (history.includes(history[0], 1) && history.includes(history[1], 2)));
    if (!fresh.length || !repeated) {
      // A stubborn Again should not indefinitely crowd out older reviews.
      // After a week overdue they share the same oldest-first priority.
      const urgent = due.find(id => !state.cards[id] || entries.get(id).due <= today - 7);
      if (urgent !== undefined) {
        return {id:urgent, reason:state.cards[urgent] ? 'Due for review' : 'Marked Again'};
      }
      const match = linked.find(id => ready.includes(id));
      if (match !== undefined) return {id:match, reason:links.get(match)};
      if (due.length) return {id:due[0], reason:'Due for review'};
    }
    if (fresh.length) {
      const match = linked.find(id => fresh.includes(id));
      if (match !== undefined) return {id:match, reason:links.get(match)};
      // Move to a different topic before introducing another card from
      // the same deck. Keep the original teaching order inside each deck.
      const firstVisits = [...new Set(history.reverse())];
      const previous = Math.floor((firstVisits.at(-1) ?? -1) / 10);
      return {id:fresh.find(id => Math.floor(id / 10) > previous) ?? fresh[0], reason:'New card'};
    }
    // A fully rated bank may be between due dates. Pick the nearest review
    // without treating this early recall as a successful scheduled review.
    const id = pool.slice().sort((a, b) => (entries.get(a)?.due ?? 0) - (entries.get(b)?.due ?? 0))[0];
    return {id:id ?? ids[0], reason:'Recall practice'};
  }

  root.GoalCard = Object.freeze({pick});
})(window);

;
'use strict';

window.GoalWeek = (() => {
  // Day numbers already follow the Shanghai calendar. Use UTC only to
  // format the corresponding date, even when the device is elsewhere.
  const weekday = new Intl.DateTimeFormat('en-GB',{weekday:'short',timeZone:'UTC'});
  const dateLabel = new Intl.DateTimeFormat('en-GB',{
    weekday:'long',day:'numeric',month:'long',timeZone:'UTC'
  });

  function streak(today,days,cardDays) {
    const active = new Set([...days,...cardDays]);
    // Yesterday's run stays alive until today's opportunity has passed.
    const end = active.has(today) ? today : today-1;
    let length = 0;
    while (active.has(end-length)) length++;
    return length;
  }

  function add(parent,tag,cls,label) {
    const node = document.createElement(tag);
    node.className = cls;
    if (label !== undefined) node.textContent = label;
    parent.append(node);
    return node;
  }

  function icon(parent,kind) {
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns,'svg');
    svg.setAttribute('viewBox','0 0 24 24');
    svg.setAttribute('aria-hidden','true');
    const path = (d,fill) => {
      const p = document.createElementNS(ns,'path');
      p.setAttribute('d',d);
      p.setAttribute('fill',fill);
      svg.append(p);
    };
    if (kind === 'flame') {
      path('M12 23a9 9 0 0 1-9-9c0-3 1.6-5.6 3.5-7.4 0 2 .7 3.2 1.6 3.9C9 7 12 6 11 1c4 1.5 6 5.5 5.7 9.6 1-.6 1.8-1.7 2.1-3C20.5 10 21 12 21 14a9 9 0 0 1-9 9Z','#ed6c28');
      path('M12 22a4.5 4.5 0 0 1-4.5-4.5c0-2.8 3.3-4.6 4.6-7.4.2 3.2 4.4 4.6 4.4 7.4A4.5 4.5 0 0 1 12 22Z','#ffd063');
    } else {
      path('M4 12L9.4 17.5 20 6.5','none');
    }
    parent.append(svg);
  }

  function render(host,{today,days,cardDays,openDay,scenes,openWeek}) {
    const daily = new Set(days),cards = new Set(cardDays);
    const length = streak(today,days,cardDays);
    const week = add(host,'section','goal-week');
    week.setAttribute('aria-label','Last 7 days of daily goals');
    const summary = add(week,'div','goal-week-summary');
    const heading = add(summary,openWeek?'button':'strong',openWeek?'goal-run open-week':'goal-run');
    if (length) icon(heading,'flame');
    add(heading,'span','',length>=90 ? '90+ day streak' : length ? length+'-day streak' : 'Last 7 days');
    if (openWeek) {
      heading.type = 'button';
      heading.title = 'View your week';
      heading.setAttribute('aria-label',heading.textContent+' · View your week');
      heading.setAttribute('aria-haspopup','dialog');
      heading.onclick = openWeek;
    }
    if(scenes) scenes(summary);
    else add(summary,'span','goal-rule',length ? 'Either goal counts' : 'Either goal starts a streak');
    const strip = add(week,'div','goal-dates');
    for (let d=today-6; d<=today; d++) {
      const count = Number(daily.has(d))+Number(cards.has(d));
      const stamp = new Date(d*86400000);
      const day = add(strip,count ? 'button' : 'div','goal-day');
      const when = (d===today ? 'Today, ' : '')+dateLabel.format(stamp);
      if (count) {
        const progress = count===2 ? 'Both goals complete' :
          (daily.has(d) ? 'Daily three' : 'One flashcard')+' complete, 1 of 2 goals';
        day.type = 'button';
        day.title = when+' · '+progress;
        day.setAttribute('aria-label',day.title+'. View details');
        day.setAttribute('aria-haspopup','dialog');
        day.onclick = () => openDay(d);
      } else {
        day.setAttribute('role','img');
        day.setAttribute('aria-label',when+', no goals recorded');
      }
      if (d===today) day.setAttribute('aria-current','date');
      add(day,'span','goal-weekday',d===today ? 'Today' : weekday.format(stamp));
      const mark = add(day,'span','goal-stamp '+['empty','partial','full'][count]);
      if (count===2) icon(mark,'check');
      else mark.textContent = stamp.getUTCDate();
    }
  }
  return Object.freeze({render,streak});
})();

;
'use strict';

window.GoalRecap = (() => {
  function add(parent,tag,cls='',text) {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text!==undefined) node.textContent = text;
    parent.append(node);
    return node;
  }

  // Only the outcome leaves this form. First attempts and the review
  // calendar remain independent of these optional corrections.
  function retry(detail,row,status,{check,record,offer}) {
    const form = add(detail,'form','recap-retry');
    form.autocomplete = 'off';
    const field = add(form,'label','field');
    const input = add(field,'input');
    input.placeholder = 'Try again';
    input.setAttribute('aria-label','Retry '+row.skill.name);
    input.maxLength = 32;
    input.spellcheck = false;
    input.autocapitalize = 'off';
    input.setAttribute('autocorrect','off');
    if (row.item.format==='binary') input.inputMode = 'numeric';
    if (row.item.unit) add(field,'span','',row.item.unit);
    add(form,'button','primary','Check').type = 'submit';
    const note = add(detail,'p','recap-result');
    note.setAttribute('role','status');
    form.onsubmit = e => {
      e.preventDefault();
      if (!form.isConnected) return;
      let right;
      try { right = check(row.item,input.value); }
      catch (error) { note.textContent = error.message; input.focus(); return; }
      const saved = record(row,right);
      if (right && saved) {
        status.className = 'was-fixed';
        status.textContent = 'Corrected';
        form.remove();
        note.textContent = 'Correct. Your score and review dates stay the same.';
        note.classList.add('is-fixed');
        offer?.(detail,row.id,row.index);
        note.tabIndex = -1;
        note.focus({preventScroll:true});
        return;
      }
      if (saved) {
        status.className = 'was-missed';
        status.textContent = 'Missed';
        note.textContent = 'Not quite. '+(row.item.hint || 'Try again or check the solution.');
      } else {
        note.textContent = (right ? 'Correct.' : 'Not quite.')+' Could not save this retry.';
      }
      input.focus();
      input.select();
    };
  }

  function questions(body,options) {
    const {rows,terms,corrected,focus} = options;
    const caption = add(body,'div','recap-caption');
    add(caption,'strong','','Daily three');
    if (!rows?.length) {
      add(caption,'span','','Completed');
      add(body,'p','recap-note','Questions were not saved for this check-in.');
      return;
    }
    const score = rows.filter(row=>row.correct).length;
    add(caption,'span','','Original score · '+score+' / '+rows.length);
    const firstMiss = rows.findIndex(row=>!row.correct);
    rows.forEach((row,i) => {
      const {item,skill,correct} = row;
      const detail = add(body,'details','recap-row');
      detail.open = focus!=='card' && i===Math.max(0,firstMiss);
      const summary = add(detail,'summary');
      add(summary,'span','',skill.name);
      const fixed = !correct && corrected(row);
      const status = add(summary,'small',correct?'was-right':fixed?'was-fixed':'was-missed',
        correct?(row.hintUsed?'With hint':'Correct'):fixed?'Corrected':'Missed');
      if (skill.number) add(detail,'small','recap-note','Practice only · Homework unchanged');
      else if (row.scheduled) add(detail,'small','recap-note','Scheduled review');
      const prompt=add(detail,'div','recap-question');
      terms(add(prompt,'p','recap-prompt'),item.prompt);
      options.marks?.mount(prompt,{kind:skill.number?'follow':'practice',id:row.id,index:row.index},{compact:true,label:skill.name});
      if (!correct && !fixed) retry(detail,row,status,options);
      const solution = add(detail,'details','recap-solution');
      add(solution,'summary','','Solution');
      const box = add(solution,'div','worked');
      const unit = item.format==='denary' && item.unit && item.unit!=='denary' ? ' '+item.unit : '';
      add(box,'strong','',item.answer+unit);
      terms(add(box,'p'),item.explanation);
      solution.open = correct || fixed;
      if(correct||fixed)options.offer?.(detail,row.id,row.index);
    });
  }

  function flashcard(body,{card,terms,focus,daily,marks}) {
    const detail = add(body,'details','recap-row recap-card');
    detail.open = focus==='card' || !daily;
    add(detail,'summary','','Flashcard · '+card.topic);
    const prompt=add(detail,'div','recap-question');
    terms(add(prompt,'p','recap-prompt'),card.front);
    marks?.mount(prompt,{kind:'card',id:card.id},{compact:true,label:card.topic});
    const answer = add(detail,'details','recap-solution');
    add(answer,'summary','','Answer');
    terms(add(answer,'p','worked'),card.back);
  }

  function open(options) {
    const {date,card,daily,focus} = options;
    const from = document.activeElement;
    const dlg = add(document.body,'dialog','recap');
    const header = add(dlg,'div','recap-header');
    add(header,'h2','',date).id = 'recap-title';
    dlg.setAttribute('aria-labelledby','recap-title');
    const done = add(header,'button','small-btn','Done');
    done.type = 'button';
    done.autofocus = true;
    done.onclick = () => dlg.close();
    const body = add(dlg,'div','recap-body');
    if (card && focus==='card') flashcard(body,options);
    if (daily) questions(body,options);
    if (card && focus!=='card') flashcard(body,options);
    if (!daily && !card) add(body,'p','recap-note','No details were saved for this day.');
    dlg.onclose = () => {
      dlg.remove();
      options.closed?.();
      if (from?.isConnected) from.focus({preventScroll:true});
    };
    dlg.showModal();
  }
  return Object.freeze({open});
})();

;
'use strict';

// Start with a real Chapter 1 card. A reveal alone is never a learning event.
// Existing study records and links directly into the library always take priority.
window.FirstSteps = (() => {
  const cardId = 2;
  function phase(state, hash) {
    if (!['','#today'].includes(hash) || state.guide === 'skip' || state.days.length) return null;
    if (state.homework?.draft || state.homework?.versions?.length) return null;
    if (state.reasoning||state.reasoningPending) return null;
    if (state.guide === 'daily' && typeof state.cards[cardId] === 'boolean') {
      if (Object.keys(state.cards).length > 1 || Object.keys(state.sessions||{}).some(k=>k!=='daily')) return null;
      if (Object.keys(state.tries||{}).some(k=>!state.sessions?.daily?.ids?.includes(Number(k)))) return null;
      return 'daily';
    }
    if (['cards','tries','sessions','reviews','passed','skillMisses','marks','warmupMisses'].some(k => Object.keys(state[k] || {}).length)) return null;
    return 'card';
  }

  function render(host, {step, card, paused, known, add, button, art, terms, rate, start, skip}) {
    const daily = step === 'daily';
    const panel = add(host,'section','first-steps banner');
    panel.setAttribute('aria-label','Quick start');
    art(panel,'meadow');
    const content = add(panel,'div','first-copy');
    const bar = add(content,'div','first-bar');
    const label = add(bar,'strong','',daily ? 'Step 2 · Daily three' : 'Step 1 · Flashcard');
    label.setAttribute('aria-label',daily ? 'Step 2 of 2, Daily three' : 'Step 1 of 2, One flashcard');
    const track = add(bar,'span','first-track');
    track.setAttribute('aria-hidden','true');
    add(track,'i',daily ? 'complete' : 'current');
    add(track,'i',daily ? 'current' : '');
    const title = add(content,'h2');
    if (daily) {
      title.textContent = paused ? 'Pick up where you left off' : 'Daily three unlocked!';
      const message = paused ? paused.results.length+' of 3 answered. Your place is saved.' :
        (known ? 'Card recalled. ' : 'We’ll bring that card back. ')+'Try three short questions. Use a hint if you need one.';
      add(content,'p','first-guide',message);
      button(content,'primary',paused ? 'Continue daily three' : 'Start daily three',start);
      add(content,'span','first-next','Finish to unlock your weekly review.');
    } else {
      terms(title,card.front);
      const turn = add(content,'div','first-turn');
      add(turn,'p','first-guide','Think of your answer, then flip the card.');
      button(turn,'primary','Show answer',() => {
        turn.replaceChildren();
        const answer = add(turn,'p','first-answer');
        terms(answer,card.back);
        answer.tabIndex = -1;
        const line = add(turn,'p','first-guide','Did you remember it?');
        const choices = add(turn,'div','pair');
        choices.setAttribute('role','group');
        choices.setAttribute('aria-label',line.textContent);
        for (const [rating,caption] of [[false,'Again'],[true,'Got it']]) {
          button(choices,rating?'primary':'secondary',caption,() => {
            if (turn.isConnected) rate(cardId,rating);
          });
        }
        add(turn,'span','first-next','Either choice unlocks Daily three.');
        answer.focus({preventScroll:true});
      });
      add(turn,'span','first-next','Next up · Daily three');
    }
    button(content,'first-skip','Skip guide',skip);
    return title;
  }
  return Object.freeze({phase,render});
})();

;
'use strict';

// Practice uses four consecutive skill IDs per topic. Card IDs overlap those
// numbers and homework follow-ups have their own marks and review schedules.
window.TopicPlan = (() => {
  const natural = n => Number.isSafeInteger(n) && n >= 0;

  function plan(state, topics, topic) {
    const unit = topics?.[topic];
    if (!natural(topic) || topic >= 6 || !Array.isArray(unit?.skills) || unit.skills.length !== 4) return null;
    const ids = [0,1,2,3].map(i => 4*topic+i);
    const passed = state?.passed;
    const remaining = ids.filter(id => !passed || !Object.hasOwn(passed,id) || passed[id] !== true);
    return {topic,name:unit.name,passed:4-remaining.length,total:4,remaining,resume:false,key:'focus'};
  }

  function resumable(session, topics, topic, today, focus) {
    if (!session || session.cards || session.optional || session.title === 'Review' ||
        !natural(session.day) || session.day > today) return false;
    if (focus && session.scheduled?.length) return false;
    const {ids,results,pos,item} = session;
    if (!Array.isArray(ids) || !ids.length || ids.length > 4 || new Set(ids).size !== ids.length ||
        !ids.every(id => natural(id) && Math.floor(id/4) === topic) ||
        !Array.isArray(results) || !results.every(value => typeof value === 'boolean') ||
        !natural(pos) || results.length > ids.length || ![pos,pos+1].includes(results.length)) return false;
    // A standard unit always starts with all four skills. Older optional
    // retries used the same slot with just the missed questions.
    if (!focus && (ids.length !== 4 || ids.some((id,i) => id !== 4*topic+i))) return false;
    // A feedback screen must retain the exact prompt it was marked against.
    if (results.length > pos) {
      const items = topics[topic].skills[ids[pos]%4]?.items;
      if (!natural(item) || (items && !items[item])) return false;
    }
    return true;
  }

  // A last answer can earn the reward before the learner dismisses its
  // feedback. Keep that screen accessible even when no new practice is due.
  function pending(state, topics, today) {
    const session = state?.sessions?.focus;
    const first = session?.ids?.[0];
    if (!natural(first)) return null;
    const topic = Math.floor(first/4);
    const entry = plan(state,topics,topic);
    if (!entry || !resumable(session,topics,topic,today,true)) return null;
    return {...entry,resume:true};
  }

  function unanswered(session, remaining) {
    return session.ids.slice(session.results.length).some(id => remaining.includes(id));
  }

  function closest(state, topics, today) {
    const focus = pending(state,topics,today);
    if (focus && unanswered(state.sessions.focus,focus.remaining)) return focus;
    const due = new Set(window.GuestRecall.queue(state,today).filter(r => r.status === 'due').map(r => r.id));
    const candidates = [];
    for (let topic=0; topic<6; topic++) {
      const entry = plan(state,topics,topic);
      if (!entry?.remaining.length) continue;
      const key = 'skills-'+topic;
      const session = state?.sessions?.[key];
      if (resumable(session,topics,topic,today,false) && unanswered(session,entry.remaining)) {
        entry.key = key;
        entry.resume = true;
      }
      candidates.push(entry);
    }
    const hasDue = entry => entry.remaining.some(id => due.has(id));
    candidates.sort((a,b) => b.resume-a.resume || b.passed-a.passed || hasDue(b)-hasDue(a) || a.topic-b.topic);
    return candidates[0] || null;
  }

  return Object.freeze({closest,pending});
})();

;
'use strict';

// Cosmetic, private milestones. They never affect marks, assignment access,
// or review intervals. No page visit or card flip earns a day on its own.
window.StudyScenes = (() => {
  const titles = {meadow:'Meadow',coast:'Paper boat',grove:'Autumn grove',starlight:'Starlight'};
  const steps = {grove:3,starlight:7};
  const ids = Object.keys(titles);

  function progress(state,today) {
    const days = [...new Set([...(state.days || []), ...Object.keys(window.GuestCards.calendar(state,today)).map(Number)])]
      .filter(d=>Number.isSafeInteger(d) && d>=0 && d<=today).sort((a,b)=>a-b);
    let best = 0, count = 0;
    for (const [i,day] of days.entries()) {
      count = day===days[i-1]+1 ? count+1 : 1;
      best = Math.max(best,count);
    }
    const previous = state.scenes;
    if ([3,7].includes(previous?.run)) best = Math.max(best,previous.run);
    const run = best>=7 ? 7 : best>=3 ? 3 : 0;
    const complete = Array.from({length:6},(_,i)=>i).some(i=>
      [0,1,2,3].every(j=>state.passed?.[4*i+j]===true));
    const earned = ids.filter(id=>id==='meadow'||(id==='coast' ? complete : run>=steps[id]));
    const choice = earned.includes(previous?.choice) ? previous.choice : 'meadow';
    const seen = earned.filter(id=>id!=='meadow' &&
      (id===choice || (Array.isArray(previous?.seen) && previous.seen.includes(id))));
    const fresh = earned.filter(id=>id!=='meadow'&&!seen.includes(id));
    const current = window.GoalWeek.streak(today,days,[]);
    return {choice,current,earned,fresh,record:earned.length>1 ? {choice,run,seen} : null};
  }

  function icon(host,kind) {
    const ns='http://www.w3.org/2000/svg';
    const svg=document.createElementNS(ns,'svg'),p=document.createElementNS(ns,'path');
    svg.setAttribute('aria-hidden','true');
    svg.setAttribute('viewBox','0 0 24 24');
    const shapes={
      lock:'M6 10h12q2 0 2 2v7q0 2-2 2H6q-2 0-2-2v-7q0-2 2-2ZM8 10V7a4 4 0 0 1 8 0v3M12 15v2',
      tick:'M4 12 9 17 20 6',
      picture:'M5 4h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V6q0-2 2-2Zm-2 12 6-6 6 6 3-3 3 3M15 8h.3'
    };
    p.setAttribute('d',shapes[kind]);
    svg.append(p);host.append(svg);
  }

  function label(button,view) {
    button.replaceChildren();
    icon(button,'picture');
    const total = view.earned.length+' of '+ids.length+' unlocked';
    button.append(view.fresh.length ? 'New scene' : 'My scenes');
    button.classList.toggle('has-new',!!view.fresh.length);
    button.setAttribute('aria-label','My scenes · '+total+(view.fresh.length?' · New scene':''));
    button.setAttribute('aria-haspopup','dialog');
  }

  function open({view,plan,add,button,art,save,start}) {
    const dlg=add(document.body,'dialog','scene-dialog');
    const heading=add(dlg,'div','scene-heading');
    add(heading,'h2','','My scenes').id='scene-title';
    dlg.setAttribute('aria-labelledby','scene-title');
    const done=button(heading,'small-btn','Done',()=>dlg.close());
    done.autofocus=true;
    const copy=add(dlg,'p','scene-instruction','Choose a background for Today.');
    copy.setAttribute('role','status');
    const grid=add(dlg,'div','scene-grid');
    let selected=view.choice;
    function select(id) {
      if (!view.earned.includes(id)) return;
      if (!save(id)) {
        copy.textContent='Could not save. Check your connection or browser storage.';
        return;
      }
      selected=id;
      for (const tile of grid.children) {
        const active=tile.dataset.scene===selected;
        tile.setAttribute('aria-pressed',String(active));
        if (!tile.disabled) tile.querySelector('small').textContent=active?'In use':'Available';
      }
      copy.textContent='Selected · '+titles[id];
    }
    for (const id of ids) {
      const locked=!view.earned.includes(id),active=id===selected;
      const tile=button(grid,'scene-tile','',()=>select(id));
      tile.type='button';
      tile.dataset.scene=id;
      tile.disabled=locked;
      tile.setAttribute('aria-pressed',String(active));
      const picture=add(tile,'span','scene-picture');
      art(picture,id);
      const mark=add(picture,'span','scene-mark');
      icon(mark,locked?'lock':'tick');
      add(tile,'strong','',titles[id]);
      const status=locked?(id==='coast'?'Finish one topic':steps[id]+'-day streak'):active?'In use':'Available';
      add(tile,'small','',status);
      if (locked)tile.setAttribute('aria-label',titles[id]+' locked · '+status);
    }
    if (plan) {
      const area=add(dlg,'div','scene-topic');
      const detail=add(area,'div');
      add(detail,'strong','',plan.name);
      add(detail,'span','',plan.passed+' / '+plan.total+' skills passed');
      const n=plan.remaining.length;
      const action=plan.resume?'Continue':n===1?'Try 1 question':'Try '+n+' questions';
      button(area,'small-btn',action,()=>{dlg.close();start();});
      if (!view.earned.includes('coast')) {
        const hint=plan.targets?.length?'Pass '+plan.targets.join(' and ')+' to unlock Paper boat.':
          'Pass all four skills in one topic to unlock Paper boat. You can do this over several days.';
        add(dlg,'p','scene-note',hint);
      }
    }
    const next=view.earned.includes('starlight')?null:view.earned.includes('grove')?'starlight':'grove';
    if (next) {
      const run=add(dlg,'div','scene-streak');
      add(run,'strong','',view.current+' / '+steps[next]+' days');
      add(run,'span','','Finish either daily goal each day for '+titles[next]+'.');
    }
    dlg.onclose=()=>dlg.remove();
    dlg.showModal();
  }

  return Object.freeze({progress,label,open,titles:Object.freeze(titles)});
})();

;
'use strict';

// Version 1 addresses the original six topics in build_vercel.bank(). Keep
// the item order stable. A link carries three choices and no sender state.
window.PeerQuestion = (() => {
  const site = 'https://haoni0818.github.io/cs-learning-platform/';
  const prefix = '#challenge/1/';
  const approach = [
    // Number systems
    'A kB holds 1,000 bytes. A KiB holds 1,024. How many extra bytes does each block contribute?',
    'Divide by two repeatedly. Read the remainders backwards and pad on the left to eight bits.',
    'Read each half of the byte using the weights 8, 4, 2, 1. After 9, the hex digits continue with A.',
    'Write 8, 4, 2, 1 above each half of the byte. Fit one decimal digit in each half.',
    // Signed integers
    'Ignore the minus sign and subtract the positive number from 255. Write the result in eight bits.',
    'Start with the positive byte. From the right, copy up to and including the first 1. Flip all bits to its left.',
    'Read the byte as unsigned first. A leading 1 here means you then subtract 256.',
    'Add the two values. How far short of 256 is the sum? Give that distance a minus sign.',
    // Character encoding
    'Capital A has code 65. Add the number of steps from A to the target letter, then convert to seven bits.',
    'Subtract 96 from the code to find the position in the alphabet. Count the first letter as 1.',
    'Allow one byte per character first. Add two more bytes for each Chinese character in this label.',
    'Multiply the number of codes by seven bits. Divide by eight and round up to a whole byte.',
    // Images
    'Find the smallest power of two that covers all the colours. Its exponent gives the bit depth.',
    'Each circle needs three numbers and one RGB fill. Multiply their combined size by the circle count, then add the header.',
    'Find width × height × bits per pixel. Divide by eight before adding the header bytes.',
    'Subtract the header in bytes. Multiply the remaining bytes by eight, then divide by the number of pixels.',
    // Sound sampling
    'Each binary pattern represents one level. Count all possible patterns, including all zeros.',
    'Use just the left channel. Multiply the rate in kHz by the time in ms. The factors of 1,000 cancel.',
    'Multiply the rate in kHz by the time in ms, two channels and the bits per sample. Convert the total bits to bytes.',
    'Multiply the size in kB by eight. Divide by the bits per sample and then by the rate in kHz.',
    // Data compression
    'Count colour changes and add one for the opening run. Allow two bytes per run.',
    'Divide the number of pixels by the maximum count per byte and round up to a whole byte.',
    'Each occurrence saves the word length minus one byte. Subtract the cost of storing the word and code once.',
    'Find the percentage left after compression, then subtract it from 100%.',
  ];

  const valid = (n,limit) => Number.isInteger(n) && n>=0 && n<limit;
  const size = skill => skill===0 || skill===16 ? 9 : 16;
  const allowed = (skill,index,style) =>
    valid(skill,approach.length) && valid(index,size(skill)) && valid(style,2);

  function get(topics,skill,index,style) {
    if (!allowed(skill,index,style)) return null;
    const unit = topics?.[Math.floor(skill/4)]?.skills?.[skill%4];
    const item = unit?.items?.[index];
    if (!item || ![unit.name,item.prompt,item.hint,item.answer,item.explanation].every(
      text => typeof text==='string' && text.length)) return null;
    return {skill,index,style,name:unit.name,item,hint:style===0 ? item.hint : approach[skill]};
  }

  function options(topics,skill,exclude) {
    const source = get(topics,skill,exclude,0);
    if (!source) return [];
    const choices = [];
    for (let i=0; i<size(skill); i++) {
      const next = get(topics,skill,i,0);
      if (next && next.item.prompt!==source.item.prompt) choices.push(i);
    }
    return choices;
  }

  function url(challenge) {
    if (!challenge) return null;
    const {skill,index,style} = challenge;
    return allowed(skill,index,style) ? site+prefix+skill+'/'+index+'/'+style : null;
  }

  function parse(topics,hash) {
    if (typeof hash!=='string' || !hash.startsWith(prefix)) return null;
    const parts = /^([0-9]{1,2})\/([0-9]{1,2})\/([01])$/.exec(hash.slice(prefix.length));
    if (!parts) return null;
    const question = get(topics,Number(parts[1]),Number(parts[2]),Number(parts[3]));
    return question && site+hash===url(question) ? question : null;
  }

  return Object.freeze({options,get,url,parse});
})();

;
'use strict';

// The picker only knows the public practice bank and the item to exclude.
// It never receives a profile, a result or the sender's answer.
window.ChallengePicker = (() => {
  function add(host,tag,cls,text) {
    const node=document.createElement(tag);
    if(cls)node.className=cls;
    if(text!==undefined)node.textContent=text;
    host.append(node);
    return node;
  }

  function action(host,cls,caption) {
    const button=add(host,'button',cls,caption);
    button.type='button';
    return button;
  }

  function icon(host,shape) {
    const ns='http://www.w3.org/2000/svg';
    const svg=document.createElementNS(ns,'svg');
    const path=document.createElementNS(ns,'path');
    svg.setAttribute('viewBox','0 0 24 24');
    svg.setAttribute('aria-hidden','true');
    path.setAttribute('d',shape);
    svg.append(path);
    host.prepend(svg);
  }

  function open({topics,skill,exclude,terms}) {
    const api=window.PeerQuestion;
    const choices=api.options(topics,skill,exclude);
    if(!choices.length)return null;
    const from=document.activeElement;
    const dialog=add(document.body,'dialog','challenge-picker');
    const top=add(dialog,'div','pick-heading');
    add(top,'h2','','Challenge a friend').id='pick-title';
    dialog.setAttribute('aria-labelledby','pick-title');
    const done=action(top,'small-btn','Done');
    done.autofocus=true;
    done.onclick=()=>dialog.close();

    const body=add(dialog,'div','pick-body');
    const card=add(body,'div','pick-preview');
    const line=add(card,'div','pick-line');
    const title=add(line,'strong');
    const swap=action(line,'pick-swap','Swap');
    swap.setAttribute('aria-label','Swap question');
    swap.hidden=choices.length===1;
    icon(swap,'M4 10a8 8 0 0 1 13-4l3 3M20 4v5h-5M20 14a8 8 0 0 1-13 4l-3-3M4 20v-5h5');
    const prompt=add(card,'p');
    prompt.setAttribute('aria-live','polite');
    const hints=add(body,'fieldset','pick-hints');
    add(hints,'legend','','Choose a hint');
    let pos=Math.floor(Math.random()*choices.length),style=0,revision=0;
    const texts=[0,1].map(n=>{
      const label=add(hints,'label');
      const radio=add(label,'input');
      radio.type='radio';
      radio.name='challenge-hint';
      radio.value=String(n);
      radio.checked=n===style;
      radio.onchange=()=>{
        if(!radio.checked)return;
        style=n;
        resetCopy();
      };
      return add(label,'span');
    });

    const bottom=add(dialog,'div','pick-bottom');
    const copy=action(bottom,'primary pick-copy');
    const caption=add(copy,'span','','Copy challenge link');
    icon(copy,'M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7L12 5M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7L12 19');
    const status=add(bottom,'div','pick-status');
    status.setAttribute('role','status');
    const link=add(bottom,'input','pick-link');
    link.type='text';
    link.readOnly=true;
    link.hidden=true;
    link.setAttribute('aria-label','Challenge link');
    link.onclick=()=>link.select();
    add(bottom,'p','pick-privacy','Anyone with the link can open it. No names or scores are included.');

    function resetCopy() {
      revision++;
      copy.hidden=false;
      copy.removeAttribute('aria-disabled');
      caption.textContent='Copy challenge link';
      status.textContent='';
      link.hidden=true;
      link.value='';
    }
    function question(n) {
      return api.get(topics,skill,choices[pos],n);
    }
    function preview() {
      const row=question(0);
      title.textContent=row.name;
      terms(prompt,row.item.prompt);
      texts.forEach((node,n)=>{node.textContent=question(n).hint;});
      resetCopy();
    }
    swap.onclick=()=>{
      pos=(pos+1)%choices.length;
      preview();
    };
    copy.onclick=async()=>{
      if(copy.hasAttribute('aria-disabled'))return;
      const current=revision;
      const url=api.url(question(style));
      copy.setAttribute('aria-disabled','true');
      try{
        await navigator.clipboard.writeText(url);
        if(current!==revision||!dialog.open)return;
        caption.textContent='Link copied';
        status.textContent='Challenge link copied.';
      }catch{
        if(current!==revision||!dialog.open)return;
        copy.hidden=true;
        status.textContent='Copy the selected link to share it.';
        link.value=url;
        link.hidden=false;
        link.focus({preventScroll:true});
        link.select();
      }finally{
        if(current===revision)copy.removeAttribute('aria-disabled');
      }
    };
    dialog.onclose=()=>{
      dialog.remove();
      if(from?.isConnected)from.focus({preventScroll:true});
    };
    preview();
    dialog.showModal();
    return dialog;
  }

  return Object.freeze({open});
})();

;
'use strict';

// Scheduling evidence belongs to the skill, not to a particular version of
// a student's homework. Only recorded, later checks can light these steps.
window.ReviewProgress = (() => {
  function node(parent,tag,cls,text) {
    const el=document.createElement(tag);
    el.className=cls;
    if(text!==undefined)el.textContent=text;
    parent.append(el);
    return el;
  }

  function steps(host,entry,when) {
    const bar=node(host,'div','review-steps');
    const count=entry.stage;
    const kept=count===3;
    const verified=entry.independent===3;
    const date=kept?'':when(entry.due);
    const label=kept ? verified?'3 checks without hints':'3 reviews passed' : count+' / 3 · '+(/^\d/.test(date)?'Next ':'')+date;
    const dots=node(bar,'span','review-dots');
    dots.setAttribute('aria-hidden','true');
    for(let i=0;i<3;i++)node(dots,'i',i<count?'is-lit':'');
    node(bar,'span',entry.status==='due'?'ready':'',label);
    if(kept)bar.classList.add('complete');
    return bar;
  }

  function result(host,entry,{right,when,follow,used}) {
    const note=node(host,'div','review-evidence');
    if(right&&entry.independent===3) {
      note.classList.add('achieved');
      node(note,'strong','','Remembered on three different days');
    } else if(right&&entry.assisted) {
      node(note,'span','','Your answer counts. Try a new question without a hint next time.');
    } else if(right&&entry.stage<3) {
      node(note,'span','',used===false?'You recalled it without a hint.':'Review passed.');
    }
    steps(note,entry,when);
    if(follow)node(note,'small','','Homework unchanged');
  }

  // The button never sends anything. The student previews a new item
  // before choosing whether to copy a public link.
  function challenge(host,open,label='Challenge a friend') {
    const b=node(host,'button','peer-offer');
    b.type='button';
    b.setAttribute('aria-haspopup','dialog');
    const ns='http://www.w3.org/2000/svg';
    const svg=document.createElementNS(ns,'svg'),path=document.createElementNS(ns,'path');
    svg.setAttribute('viewBox','0 0 24 24');
    svg.setAttribute('aria-hidden','true');
    path.setAttribute('d','M14 4h6v6M20 4 10 14M10 5H6q-2 0-2 2v11q0 2 2 2h11q2 0 2-2v-4');
    svg.append(path);b.append(svg);
    node(b,'span','',label);
    b.onclick=open;
  }
  return Object.freeze({steps,result,challenge});
})();

;
'use strict';

// Keep only public item references, newest first. A mark is independent of
// answers, submission versions, review dates and card self-ratings.
window.StudyMarks = (() => {
  const map = v => v !== null && typeof v === 'object' && !Array.isArray(v);
  const valid = (n,size) => Number.isInteger(n) && n >= 0 && n < size;
  const cardSizes = [4,4,3,5,4,4];

  function reference(value) {
    if (!map(value) || !Object.hasOwn(value,'kind') || !Object.hasOwn(value,'id')) return;
    const {kind,id} = value;
    const index = Object.hasOwn(value,'index') ? value.index : undefined;
    if (kind === 'card' && valid(id,54) && id%10 < cardSizes[Math.floor(id/10)]) {
      return {kind,id};
    }
    if (kind === 'practice' && valid(id,24) && valid(index,id === 0 || id === 16 ? 9 : 16)) {
      return {kind,id,index};
    }
    if (kind === 'warmup' && valid(id,8) && valid(index,4)) return {kind,id,index};
    if ((kind === 'beat' || kind === 'exam') && valid(id,18)) return {kind,id};
    if (typeof id !== 'string' || !window.WeekOne?.items.some(q => q.id === id)) return;
    if (kind === 'homework') return {kind,id};
    if (kind === 'follow' && valid(index,window.GuestTransfer?.items[id]?.length)) {
      return {kind,id,index};
    }
  }

  const same = (a,b) => a.kind === b.kind && a.id === b.id && a.index === b.index;
  const saved = state => map(state) && Object.hasOwn(state,'marks') && Array.isArray(state.marks)
    ? state.marks : [];
  function list(state) {
    // The finite bank bounds the list. Never evict an older valid mark to
    // make room for a duplicate or an invalid reference during import.
    const seen = new Set(), rows = [];
    for (const raw of saved(state)) {
      const item = reference(raw);
      if (!item) continue;
      const key = item.kind+'/'+item.id+'/'+(item.index ?? '');
      if (seen.has(key)) continue;
      seen.add(key);
      rows.push(item);
    }
    return rows;
  }

  function has(state,ref) {
    const item = reference(ref);
    // Called for each visible row. Do not rebuild the entire list per button.
    return !!item && saved(state).some(raw => {
      if (raw?.kind !== item.kind || raw.id !== item.id) return false;
      const row = reference(raw);
      return row && same(row,item);
    });
  }

  function toggle(state,ref) {
    const item = reference(ref);
    if (!map(state) || !item) return false;
    const rows = list(state);
    const pos = rows.findIndex(row => same(row,item));
    if (pos < 0) rows.unshift(item);
    else rows.splice(pos,1);
    if (rows.length) state.marks = rows;
    else delete state.marks;
    return true;
  }

  return Object.freeze({list,has,toggle});
})();

;
'use strict';

// All actions work on references to the bundled material. A bookmark never
// contains an answer, a question body, an account code or a grade.
window.SavedShelf = (() => {
  function add(host,tag,cls,text) {
    const el=document.createElement(tag);
    el.className=cls;
    if(text!=null)el.textContent=text;
    host.append(el);
    return el;
  }
  function icon(host) {
    const ns='http://www.w3.org/2000/svg';
    const svg=document.createElementNS(ns,'svg');
    svg.setAttribute('viewBox','0 0 24 24');
    svg.setAttribute('aria-hidden','true');
    const path=document.createElementNS(ns,'path');
    path.setAttribute('d','M5 21V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16l-7-4.6Z');
    svg.append(path);
    host.append(svg);
  }
  function controls(state,save,alert) {
    const model=window.StudyMarks;
    const has=ref=>model.has(state,ref);
    function change(ref){
      const before=state.marks;
      if(!model.toggle(state,ref))return false;
      try{if(save())return true;}catch{}
      if(before===undefined)delete state.marks;
      else state.marks=before;
      alert('Could not save this change. Check your profile and try again.');
      return false;
    }
    function mount(host,ref,{compact=false,label='',after}={}){
      const b=add(host,'button','save-mark'+(compact?' compact':''));
      b.type='button';
      icon(b);
      const text=compact?null:add(b,'span','');
      function update(){
        const saved=has(ref);
        const action=saved?'Remove from Saved':'Save for later';
        b.title=action;
        b.setAttribute('aria-label',action+(label?' · '+label:''));
        b.setAttribute('aria-pressed',String(saved));
        if(text)text.textContent=saved?'Saved':'Save';
      }
      update();
      b.onclick=()=>{
        if(!b.isConnected||!change(ref))return;
        update();
        after?.(ref);
      };
      return b;
    }
    return {mount,has,change};
  }

  function render(host,{items,marks,open,update,filter='all',select}){
    const section=add(host,'section','saved-shelf');
    section.setAttribute('aria-label','Saved for later');
    const lead=add(section,'div','shelf-lead');
    const title=add(lead,'h2','','Saved for later');
    title.tabIndex=-1;
    const fields={all:'All',questions:'Questions',card:'Flashcards',homework:'Homework'};
    const group=r=>['practice','follow','warmup','beat','exam'].includes(r.kind)?'questions':r.kind;
    const groups=new Set(items.map(group));
    let kind=groups.has(filter)&&groups.size>1?filter:'all';
    const picker=add(lead,'select','shelf-filter');
    picker.setAttribute('aria-label','Filter saved items');
    for(const [value,name] of Object.entries(fields)){
      if(value!=='all'&&!groups.has(value))continue;
      const option=add(picker,'option','',name);
      option.value=value;
    }
    picker.value=kind;
    picker.hidden=groups.size<2;
    const message=add(section,'div','shelf-change');
    message.setAttribute('role','status');
    const list=add(section,'div','shelf-list');
    function draw(){
      list.replaceChildren();
      const visible=items.filter(r=>marks.has(r.ref)&&(kind==='all'||group(r)===kind));
      if(!visible.length){
        const empty=add(list,'div','shelf-empty');
        icon(empty);
        add(empty,'strong','',kind==='all'?'Nothing saved yet':'No saved '+fields[kind].toLowerCase());
        add(empty,'p','','Use the bookmark on a question or flashcard to keep it here.');
      }
      for(const item of visible){
        const row=add(list,'article','shelf-item');
        const content=add(row,'button','shelf-open');
        content.type='button';
        content.onclick=()=>open(item.ref);
        const tag=add(content,'span','shelf-meta',item.type+' · '+item.topic);
        tag.title=item.topic;
        add(content,'span','shelf-preview',item.prompt);
        const label=add(content,'span','shelf-go',item.action);
        label.setAttribute('aria-hidden','true');
        content.setAttribute('aria-label',item.action+' · '+tag.textContent+' · '+item.prompt);
        marks.mount(row,item.ref,{compact:true,label:item.topic,after:()=>{
          message.replaceChildren();
          add(message,'span','','Removed from Saved');
          const undo=add(message,'button','','Undo');
          undo.type='button';
          undo.onclick=()=>{
            if(!undo.isConnected||!marks.change(item.ref))return;
            message.replaceChildren();
            draw();
            update();
            title.focus({preventScroll:true});
          };
          draw();
          update();
          undo.focus({preventScroll:true});
        }});
      }
    }
    picker.onchange=()=>{
      kind=picker.value;
      select(kind);
      draw();
    };
    draw();
  }
  return Object.freeze({controls,render});
})();

;
'use strict';

window.WeekInsight = (() => {
  const date = (day,format) => new Date(day*86400000).toLocaleDateString('en-GB',{...format,timeZone:'UTC'});
  const stamp = day => date(day,{day:'numeric',month:'short'});
  const weekday = day => date(day,{weekday:'short'});

  function skillName(row,topics) {
    if (!Number.isInteger(row?.index) || row.index<0 || typeof row.correct!=='boolean') return;
    if (Number.isInteger(row.id) && row.id>=0) {
      const skill = topics[Math.floor(row.id/4)]?.skills[row.id%4];
      if (skill?.items[row.index]) return skill.name;
    } else if (typeof row.id==='string' && window.GuestTransfer?.items[row.id]?.[row.index]) {
      return window.WeekOne?.items.find(q=>q.id===row.id)?.topic;
    }
  }

  // Use the same seven Shanghai dates as the calendar. A completed day
  // without a saved round counts for attendance only, never as a zero.
  function summary({state,today,topics}) {
    const days = [], attempts = [];
    const latest = new Map();
    let rounds=0, gain=null;
    for (let day=today-6; day<=today; day++) {
      const daily = state.days.includes(day);
      const id = state.goalCards?.[day];
      const card = Number.isInteger(id) && id>=0 && !!topics[Math.floor(id/10)]?.cards[id%10];
      days.push({day,daily,card});
      const log = state.logs?.[day];
      if (!daily || !Array.isArray(log) || log.length!==3 || new Set(log.map(r=>r?.id)).size!==3 ||
          !log.every(r=>skillName(r,topics))) continue;
      rounds++;
      for (const row of log) {
        const prior = latest.get(row.id);
        // Do not infer independent recall from a missing flag on legacy records.
        if (prior && prior.index!==row.index && row.correct && row.hintUsed===false &&
            (!prior.correct || prior.hintUsed===true)) {
          gain={skill:skillName(row,topics),from:prior.day,to:day,helped:prior.correct};
        }
        latest.set(row.id,{...row,day});
        attempts.push(row);
      }
    }
    const right = attempts.filter(r=>r.correct);
    const solo = right.filter(r=>r.hintUsed===false).length;
    const helped = right.filter(r=>r.hintUsed===true).length;
    return {days,active:days.filter(d=>d.daily||d.card).length,rounds,
      missing:days.filter(d=>d.daily).length-rounds,correct:right.length,solo,helped,
      unknown:right.length-solo-helped,gain};
  }

  function next({state,today,topics,upcoming,daily,card,review,practice}) {
    const first = upcoming?.find(row=>Number.isInteger(row.due));
    if (daily && !state.days.includes(today)) {
      return {label:state.sessions?.daily?.day===today?'Continue daily three':'Start daily three',go:daily};
    }
    if (card) return {label:'Review one flashcard',go:card};
    if (first && review) {
      const when = first.due<=today?'Ready now':first.due===today+1?'Tomorrow':stamp(first.due);
      return {note:when+' · '+first.name,label:'Open Mistakes',go:review};
    }
    const topic = topics.findIndex((t,i)=>t.skills.some((_,j)=>!state.passed?.[i*4+j]));
    const index = topic<0 ? 0 : topic;
    return {label:'Practise '+topics[index].name,go:()=>practice(index)};
  }

  function add(host,tag,cls,text) {
    const node=document.createElement(tag);
    if (cls) node.className=cls;
    if (text!==undefined) node.textContent=text;
    host.append(node);
    return node;
  }

  function plant(host,{day,daily,card},today) {
    const slot=add(host,'div','insight-plant');
    const status=daily&&card?'Both goals':daily?'Daily three':card?'Flashcard':'No goals';
    slot.setAttribute('role','img');
    slot.setAttribute('aria-label',stamp(day)+', '+status);
    const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
    svg.setAttribute('viewBox','0 0 48 60');
    svg.setAttribute('aria-hidden','true');
    slot.append(svg);
    function path(d,fill) {
      const shape=document.createElementNS(svg.namespaceURI,'path');
      shape.setAttribute('fill',fill);
      shape.setAttribute('d',d);
      svg.append(shape);
    }
    const bloom=daily&&card;
    if (daily||card) {
      path(bloom?'M22 51V16h4v35Z':'M22 51V35h4v16Z','#166b4e');
      path('M24 43Q7 43 5 26Q21 24 24 43','#47a16c');
      path('M24 39Q23 22 43 21Q41 37 24 39','#23885b');
      if (bloom) {
        path('M18 10a6 6 0 1 1 12 0a6 6 0 1 1 4 11a6 6 0 1 1-10 6a6 6 0 1 1-10-6a6 6 0 1 1 4-11Z','#ffb73d');
        path('M18 17a6 6 0 1 0 12 0a6 6 0 1 0-12 0Z','#fff7cc');
      }
    }
    path('M5 54Q8 44 18 46Q31 37 43 54Z',daily||card?'#9b6944':'#c2d9c7');
    path('M5 54Q8 44 18 46Q24 46 28 54Z',daily||card?'#c99160':'#d2e3d3');
    add(slot,'span','',day===today?'Today':weekday(day));
  }

  function open(options) {
    const info=summary(options), {today}=options;
    const dialog=add(document.body,'dialog','week-insight');
    const head=add(dialog,'div','insight-head');
    const title=add(head,'div');
    add(title,'h2','','Your week').id='insight-title';
    dialog.setAttribute('aria-labelledby','insight-title');
    add(title,'span','',stamp(today-6)+' – '+stamp(today));
    const done=add(head,'button','small-btn','Done');
    done.type='button';
    done.autofocus=true;
    done.onclick=()=>dialog.close();
    const body=add(dialog,'div','insight-body');
    const garden=add(body,'div','insight-garden');
    add(garden,'strong','',info.active?'Active on '+info.active+' of 7 days':'Grow a new sprout');
    const strip=add(garden,'div','insight-strip');
    info.days.forEach(d=>plant(strip,d,today));
    add(garden,'p','','One goal to sprout. Two to bloom.');
    if (info.rounds) {
      const score=add(body,'div','insight-score');
      add(score,'strong','','Daily three');
      add(score,'strong','',info.correct+' / '+info.rounds*3+' correct');
      const detail=[];
      if (info.solo) detail.push(info.solo+(info.solo===1?' without a hint':' without hints'));
      if (info.helped) detail.push(info.helped+(info.helped===1?' with a hint':' with hints'));
      add(body,'p','',['First tries',...detail].join(' · '));
      if (info.unknown) add(body,'p','','Hint use unknown for '+info.unknown+' correct '+(info.unknown===1?'answer.':'answers.'));
    }
    if (info.missing) {
      add(body,'p','',info.missing+(info.missing===1?' round has':' rounds have')+' no saved results.');
    } else if (!info.rounds) {
      add(body,'p','','Finish Daily three to see your first attempts here.');
    }
    if (info.gain) {
      const {skill,from,to,helped}=info.gain;
      const gain=add(body,'div','insight-gain');
      add(gain,'strong','',skill);
      add(gain,'p','','You '+(helped?'used a hint':'missed one')+' on '+weekday(from)+'. '+
        (to===today?'Today':'On '+weekday(to))+' you solved a new question without '+(helped?'one.':'a hint.'));
    }
    const action=next(options);
    const cta=add(body,'div','insight-next');
    if (action.note) add(cta,'strong','',action.note);
    const go=add(cta,'button','primary',action.label);
    go.type='button';
    go.onclick=()=>{
      if (!dialog.open) return;
      dialog.close();
      action.go();
    };
    dialog.onclose=()=>dialog.remove();
    dialog.showModal();
    return dialog;
  }
  return Object.freeze({open,summary,next});
})();

;
'use strict';

// Submitted Week 1 answers only. An exact numerical match is a clue for
// discussion. It cannot establish which method the learner actually used.
window.AnswerPatterns = (() => {
  const week = window.WeekOne;
  const rules = new Map();
  const reverse = text => [...text].reverse().join('');
  const bits = n => n.toString(2).padStart(8,'0');

  for (const {id,answer} of week.items) {
    const matches = new Map();
    rules.set(id,matches);
    function add(value,key,label,student,teacher) {
      const result = week.normalise(id,String(value));
      if (result === null || result === answer) return;
      // Suppress collisions, even if a third rule has the same result.
      matches.set(result, matches.has(result) ? null : Object.freeze({key,label,student,teacher}));
    }
    switch (id) {
      case 's24_13_q1_a':
        add(Number(answer)/1024*1000, 'decimal-kb', 'Decimal kilobytes',
          'This matches a conversion using 1,000 bytes per unit. The “i” in KiB signals a power of two.',
          'How many bytes make one kB and one KiB? Which unit is printed here?');
        add(Number(answer)*8, 'bit-count', 'Size in bits',
          'This matches the size in bits. Check the requested unit and group eight bits into each byte.',
          'What changes when the same file size is expressed in bits and then in bytes?');
        break;
      case 'w22_13_q9_a_i': {
        const byte = bits(parseInt(answer,16));
        add(reverse(answer), 'swapped-groups', 'Hex digits swapped',
          'The two hex digits are in reverse order. The first four bits give the left digit.',
          'Which four bits contribute to the sixteens place?');
        add(parseInt(reverse(byte),2).toString(16).padStart(2,'0'), 'reversed-byte', 'Byte read backwards',
          'This matches reading all eight bits from right to left. Split the byte first, then use weights 8, 4, 2, 1 in each half.',
          'Where does the highest weight go in each four-bit group?');
        break;
      }
      case 'w23_12_q3_b_ii':
        add(parseInt(answer,16), 'whole-word', 'BCD read as one binary value',
          'This matches the value of the entire binary word. In BCD, each four-bit group gives one decimal digit.',
          'Where do the weights 8, 4, 2, 1 restart in BCD?');
        add(reverse(answer), 'reversed-bcd', 'BCD digits reversed',
          'The decimal digits are in reverse order. Keep the four-bit groups in their original order.',
          'Which group represents the hundreds digit?');
        break;
      case 's25_12_q2_a': {
        const decimal = String(parseInt(answer,2));
        const packed = [...decimal].map(d=>Number(d).toString(2).padStart(4,'0')).join('');
        add(packed, 'packed-bcd', 'BCD encoding',
          'This matches a separate four-bit code for each digit. Use one set of binary place values for the whole number.',
          'How does the value of the leftmost group change between BCD and unsigned binary?');
        add(reverse(answer), 'reversed-register', 'Register read backwards',
          'The 12 bits are in reverse order. Label the rightmost position 1 and double the weight at each step to the left.',
          'Which end holds the units bit? What does the last bit tell you about an even number?');
        add(answer.replace(/^0+/,'').padEnd(answer.length,'0'), 'right-padding', 'Zeros on the right',
          'The digits match a value padded on the right. Each extra zero on the right doubles the value.',
          'Where can we add zeros to an unsigned value without changing it?');
        break;
      }
      case 's22_11_q1_b':
      case 's23_12_q4_b': {
        const twos = id === 's22_11_q1_b';
        const magnitude = (twos ? 256 : 255)-parseInt(answer,2);
        add(bits(magnitude), 'positive-word', 'Positive magnitude',
          'This matches the positive value. Start there, then apply the requested complement rule to all eight bits.',
          'What should the leading bit be for a negative value?');
        add(bits(128+magnitude), 'sign-magnitude', 'Sign and magnitude',
          'This matches a sign bit followed by the positive magnitude. In a complement representation, the other bits change too.',
          'Which bits change when we switch from a positive number to its complement representation?');
        if (twos) {
          add(bits(255-magnitude), 'ones-word', 'One’s complement pattern',
            'This matches the inverted bits. For two’s complement, add one and follow the carry.',
            'After inverting the bits, where does the carry stop when we add one?');
        } else {
          add(bits(256-magnitude), 'twos-word', 'Two’s complement pattern',
            'This matches the inverted bits plus one. For one’s complement, stop after inverting all eight bits.',
            'At which step do the two complement methods diverge?');
        }
        break;
      }
      case 's26_13_q6_c':
        add(-Number(answer), 'negative-sign', 'Negative sign on a positive value',
          'The magnitude matches. A leading zero in two’s complement means the value is non-negative.',
          'Which bit decides the sign in a 12-bit register?');
        add(Number(answer)%256, 'low-byte', 'Low eight bits',
          'This matches the last eight bits alone. Include the contributions of the leftmost four positions.',
          'What is the weight of the first position to the left of the low byte?');
        break;
      case 'w25_11_q1_a_iii':
        add(4096+Number(answer), 'unsigned-word', 'Unsigned value',
          'This matches an unsigned reading. The leftmost bit in 12-bit two’s complement has weight −2,048.',
          'How does the leading bit’s weight change when we switch from unsigned to two’s complement?');
        add(-Number(answer), 'magnitude-only', 'Magnitude without the sign',
          'The magnitude matches. Read the leading bit of the original register to decide which sign to use.',
          'After finding the magnitude, which bit tells us whether to use a minus sign?');
        add(Number(answer)+1, 'ones-reading', 'One’s complement value',
          'This matches the negative of the inverted bits. In two’s complement, add one to the inverted bits to find the magnitude.',
          'How do we recover the magnitude after inverting a negative two’s complement word?');
        break;
    }
  }

  function diagnose(id,raw) {
    const matches = rules.get(id);
    if (!matches) return null;
    return matches.get(week.normalise(id,raw)) ?? null;
  }
  return Object.freeze({diagnose});
})();

;
'use strict';

// Version 1 uses the public WeekOne order. Keep these positions stable for
// existing links. Projector steps stop before the final answer is revealed.
window.Warmup = (() => {
  const bits = (n,width) => n.toString(2).padStart(width,'0');
  const group = word => word.match(/..../g).join(' ');
  const places = n => [...bits(n,12)].flatMap((bit,i)=>bit==='1'?[2**(11-i)]:[]).join(' + ');

  function storage([size,working]) {
    const answer = String(size*1024);
    return {
      prompt:`A file takes up ${size} KiB. How many bytes does it contain?`,
      format:'denary',unit:'bytes',answer,
      hint:'The Ki prefix means a power of two. Start with the number of bytes in one KiB.',
      steps:['1 KiB contains 2¹⁰ bytes, which is 1,024 bytes.',working],
      explanation:`${working} This gives ${answer} bytes.`
    };
  }

  function hex(n) {
    const word = bits(n,8);
    const answer = n.toString(16).toUpperCase().padStart(2,'0');
    const parts = group(word).split(' ');
    const read = (part,i) => {
      const decimal = parseInt(part,2);
      return part+' gives '+decimal+(decimal>9?' ('+answer[i]+')':'');
    };
    return {
      prompt:`Write the byte ${group(word)} as two hexadecimal digits.`,
      format:'hex',unit:'2 hex digits',answer,
      hint:'Each hexadecimal digit represents four bits. Keep both digits, even if one is zero.',
      steps:['Use the weights 8, 4, 2, 1 within each group.',
        `The left group ${parts[0]} gives ${n>>4} in denary. Work out the right group.`,
        'Map values 10 to 15 to A through F, then write the left digit first.'],
      explanation:parts.map(read).join(' and ')+'. Together they give '+answer+'.'
    };
  }

  function bcd(n) {
    const digits = [...String(n)];
    const parts = digits.map(d=>bits(Number(d),4));
    return {
      prompt:`A display stores ${parts.join(' ')} in 8421 BCD. What denary number does it show?`,
      format:'denary',unit:'denary',answer:String(n),
      hint:'Each group of four bits represents one decimal digit.',
      steps:[`Read the first group with weights 8, 4, 2 and 1. ${parts[0]} gives ${digits[0]}.`,
        'Restart the weights at 8 for each group. Keep a zero wherever a group contains four zeros.'],
      explanation:parts.map((part,i)=>part+' gives '+digits[i]).join(', ')+'. The display reads '+n+'.'
    };
  }

  function unsigned(n) {
    const answer = bits(n,12);
    const largest = 2**Math.floor(Math.log2(n));
    return {
      prompt:`Store denary ${n} in a 12-bit unsigned register. Write all twelve bits.`,
      format:'binary',unit:'12 bits',answer,
      hint:'Find the highest power of two that fits. Put zeros to its left.',
      steps:[`Set the ${largest} position to 1. That leaves ${n-largest}.`,
        'Fill the remaining positions, then check that you have three groups of four bits.'],
      explanation:`Use the place value${n===largest?'':'s'} ${places(n)}. With leading zeros the register holds ${group(answer)}.`
    };
  }

  function encode(n,twos) {
    const positive = group(bits(n,8));
    const inverted = bits(255-n,8);
    const answer = twos?bits(256-n,8):inverted;
    const steps = [`Write +${n} in eight bits as ${positive}.`];
    if (twos) steps.push(`Flip every bit to get ${group(inverted)}.`,'Add 1 at the right. Carry across any run of ones.');
    else steps.push('Swap every 0 and 1 in all eight positions. Stop after this inversion.');
    return {
      prompt:`Write −${n} in 8-bit ${twos?'two’s':'one’s'} complement.`,
      format:'binary',unit:'8 bits',answer,
      hint:twos?'Write the positive magnitude, flip all eight bits, then add one.':
        'Write the positive magnitude using eight bits, then flip each bit once.',
      steps,
      explanation:`Flip the bits of ${positive} to get ${group(inverted)}.`+
        (twos?` Adding 1 gives ${group(answer)}.`:' This is the one’s complement value.')
    };
  }

  function signed(n) {
    const word = group(bits(n<0?4096+n:n,12));
    const flipped = n<0?group(bits(-n-1,12)):null;
    return {
      prompt:`A 12-bit two’s complement register holds ${word}. What is its denary value?`,
      format:'denary',unit:'denary',answer:String(n),
      hint:'Start with the leftmost bit. Decide whether the number is negative.',
      steps:n<0?['The leading 1 means the value is negative.',`Flip all twelve bits to get ${flipped}.`,
        'Add 1 to find the magnitude, then apply the negative sign.']:
        ['The leading 0 means the value is non-negative. Read the other bits directly.',
          `Add the place values of the ones (${places(n)}).`],
      explanation:n<0?`Flip the bits to get ${flipped}. Add 1 for a magnitude of ${-n}. The leading 1 means the result is −${-n}.`:
        `The leading 0 means the number is non-negative. The ones give ${places(n)} = ${n}.`
    };
  }

  const items = [
    [[5,'Split 5 × 1,024 into 5,000 + 120.'],[0.125,'One eighth of a KiB is 1,024 ÷ 8.'],
      [0.75,'Three quarters of a KiB is 1,024 − 256.'],[1.25,'One and a quarter KiB is 1,024 + 256.']].map(storage),
    [0x0B,0xD0,0x4E,0xA5].map(hex),
    [409,650,881,216].map(bcd),
    [17,64,129,264].map(unsigned),
    [1,7,16,22].map(n=>encode(n,true)),
    [14,23,32,33].map(n=>encode(n,false)),
    [6,19,40,68].map(signed),
    [-1,-4,-9,-18].map(signed)
  ];
  for (const row of items) {
    for (const item of row) {
      Object.freeze(item.steps);
      Object.freeze(item);
    }
    Object.freeze(row);
  }

  function url(q,variant) {
    if (!Number.isInteger(q)||q<0||q>=items.length||
        !Number.isInteger(variant)||variant<0||variant>=items[q].length) return null;
    return 'https://haoni0818.github.io/cs-learning-platform/#warmup/1/'+(q+1)+'/'+(variant+1);
  }

  function parse(hash) {
    if (typeof hash!=='string') return null;
    const match = /^#warmup\/1\/([1-8])\/([1-4])$/.exec(hash);
    return match?{q:Number(match[1])-1,variant:Number(match[2])-1}:null;
  }
  return Object.freeze({items:Object.freeze(items),url,parse});
})();

;
'use strict';

// A public class example has no connection to homework versions or check-ins.
// A missed example can be corrected in the learner's own mistake book.
window.WarmupView=(()=>{
  function title(q){
    return q===6?'Reading positive values':q===7?'Reading negative values':window.WeekOne.items[q].topic;
  }
  function misses(state){
    const rows=[];
    for(let n=0;n<32;n++){
      const value=state.warmupMisses?.[n];
      if(typeof value==='boolean')rows.push({q:Math.floor(n/4),variant:n%4,corrected:value});
    }
    return rows.sort((a,b)=>Number(a.corrected)-Number(b.corrected));
  }
  function record(state,q,variant,right,save){
    const n=4*q+variant;
    const previous=state.warmupMisses;
    if(right&&typeof previous?.[n]!=='boolean')return null;
    if(previous?.[n]===right)return true;
    state.warmupMisses={...previous,[n]:right};
    try{if(save())return true;}catch{}
    if(previous)state.warmupMisses=previous;
    else delete state.warmupMisses;
    return false;
  }

  function render(host,{q,variant,state,save,marks,terms,add,button,check,close,change,back}){
    const item=window.Warmup.items[q][variant];
    host.replaceChildren();
    const top=add(host,'div','warmup-head');
    add(top,'strong','','Class warm-up');
    button(top,'small-btn',back,close);
    const question=add(host,'article','question');
    const header=add(question,'div','question-kicker');
    add(header,'span','eyebrow',title(q)+' · Ex. '+(variant+1));
    marks.mount(header,{kind:'warmup',id:q,index:variant});
    const prompt=add(question,'h2');
    prompt.id='warmup-title';
    prompt.tabIndex=-1;
    terms(prompt,item.prompt);
    const form=add(question,'form');
    const field=add(form,'label','field');
    const input=add(field,'input');
    input.name='answer';input.autocomplete='off';input.spellcheck=false;
    input.autocapitalize='off';input.placeholder='Your answer';input.maxLength=32;
    input.setAttribute('aria-label','Your answer');
    if(item.format==='binary')input.inputMode='numeric';
    if(item.unit)add(field,'span','',item.unit);
    const error=add(form,'p','error');
    error.setAttribute('role','alert');
    const hint=add(form,'details');
    const tip=add(hint,'summary','','Hint');
    terms(add(hint,'p'),item.hint);
    let helped=false;
    const useHint=()=>{helped=true;tip.textContent='Hint used';};
    tip.onclick=()=>{if(!hint.open)useHint();};
    hint.ontoggle=()=>{if(hint.open)useHint();};
    add(form,'button','primary','Check answer').type='submit';
    const note=add(question,'p','warmup-note','Practice only · No score sent to your teacher.');
    form.onsubmit=e=>{
      e.preventDefault();
      if(!form.isConnected)return;
      let right;
      try{right=check(item,input.value);}
      catch(err){error.textContent=err.message;input.focus();return;}
      const result=record(state,q,variant,right,save);
      const answer=item.format==='binary'?item.answer.match(/..../g).join(' '):
        item.answer+(item.unit==='bytes'?' bytes':'');
      form.remove();note.remove();
      const feedback=add(question,'div','feedback '+(right?'yes':'no'));
      feedback.setAttribute('role','status');
      add(feedback,'strong','',right?(helped?'Correct with a hint':'Correct'):'Answer · '+answer);
      terms(add(feedback,'p'),item.explanation);
      if(result!==null)add(feedback,'small','review-note',
        result?(right?'Corrected in Mistakes':'Saved to Mistakes'):'Practice only · Changes could not be saved.');
      const done=button(question,'primary','Done',close);
      button(question,'exit','Try another example',()=>change((variant+1)%4));
      done.focus({preventScroll:true});
      done.scrollIntoView({block:'nearest'});
    };
    prompt.focus({preventScroll:true});
    host.scrollTop=0;
  }
  return Object.freeze({render,title,misses});
})();

;
'use strict';

// Stable v1 case positions for bookmarks and reviews. The proposed solutions
// are authored examples. error is the first faulty step, counting from zero.
// A sound solution still needs a reason. Only the follow-up uses key.
window.BeatCases = (() => {
  const cases = [
    {
      topic:1, skill:'Two’s complement',
      prompt:'Represent −13 in 8-bit two’s complement.',
      steps:[
        'Write +13 as 00001101.',
        'Flip every bit to get 11110010.',
        'Stop here and store 11110010.'
      ],
      error:2, ask:'What should be stored after the bits are flipped?',
      options:['Subtract one to get 11110001.', 'Add one to get 11110011.', 'Keep the inverted bits 11110010.'],
      key:1,
      why:'Inverting alone gives one’s complement. Add 1 to get 11110011. Its signed value is −128 + 115 = −13.'
    },
    {
      topic:0, skill:'Binary to hex',
      prompt:'Write the byte 0000 1110 as exactly two hexadecimal digits.',
      steps:[
        'Split the byte into two groups of four bits.',
        'The groups have values 0 and 14.',
        'Use E for 14 and write 0E.'
      ],
      error:null, ask:'Why keep the zero in the answer?',
      options:['The zero tells us E is negative.', 'The zero moves E into the sixteens place.', 'The left four bits need their own digit.'],
      key:2,
      why:'Each group of four bits maps to one hex digit. The high group is 0, so the two-digit form is 0E.'
    },
    {
      topic:3, skill:'Colour depth',
      prompt:'A bitmap uses five distinct colours. Find the minimum fixed number of bits per pixel.',
      steps:[
        'Two bits allow four different codes.',
        'Give black and white the same code to fit five colours.',
        'Choose two bits per pixel.'
      ],
      error:1, ask:'Which change lets a decoder distinguish all five colours?',
      options:['Use 3 bits to give 8 possible codes.', 'Keep 2 bits and treat 00 as a fifth code.', 'Use 2 bits and reserve 11 for black.'],
      key:0,
      why:'The decoder needs a unique code for each colour. Two bits give only four codes. Three bits give eight, so the minimum is 3 bits per pixel.'
    },
    {
      topic:5, skill:'Run-length encoding',
      prompt:'Encode ABABAB as runs. Each original letter uses one byte. Each run stores a one-byte count and a one-byte letter.',
      steps:[
        'No two adjacent letters match, so there are six runs.',
        'The runs take 6 × 2 = 12 bytes.',
        'The encoded data is twice the original size.'
      ],
      error:null, ask:'Why does this encoding increase the size?',
      options:['Every one-letter run adds a count byte.', 'Each distinct letter needs a separate dictionary.', 'The decoder sorts the letters into two runs.'],
      key:0,
      why:'Runs group consecutive equal letters. Here each letter stands alone, so storing six counts alongside six letters takes 12 bytes instead of 6.'
    },
    {
      topic:4, skill:'Stereo sound',
      prompt:'A two-second stereo clip stores 8,000 samples per second per channel at one byte per sample. How many data bytes are needed?',
      steps:[
        'Share the 8,000 samples per second equally between the two channels.',
        'Each channel then stores 4,000 × 2 = 8,000 samples.',
        'The clip takes 16,000 bytes.'
      ],
      error:0, ask:'How much space does the clip actually need?',
      options:['16,000 bytes across both channels.', '64,000 bytes across both channels.', '32,000 bytes across both channels.'],
      key:2,
      why:'Each channel gets the full sampling rate. Two channels × 8,000 samples per second × 2 seconds × 1 byte = 32,000 bytes.'
    },
    {
      topic:2, skill:'ASCII codes',
      prompt:'Uppercase A has denary ASCII code 65. Find the code for uppercase C.',
      steps:[
        'Uppercase letters have consecutive codes.',
        'Moving from A to C takes three increments.',
        'The code for C is 65 + 3 = 68.'
      ],
      error:1, ask:'How many increments take us from A to C?',
      options:['One increment gives 66.', 'Two increments give 67.', 'Three increments give 68.'],
      key:1,
      why:'Count the gaps. A to B is one increment, and B to C is another. C has code 67.'
    },
    {
      topic:3, skill:'Vector file size',
      prompt:'A vector file has a 6-byte header and three circles. Each stores x, y and radius at one byte each, plus a 3-byte fill. Find the file size.',
      steps:[
        'One circle takes 3 + 3 = 6 bytes.',
        'Three circles take 18 bytes.',
        'Add the header once for a total of 24 bytes.'
      ],
      error:null, ask:'If you add a fourth circle, what changes?',
      options:['Add 3 bytes for the coordinates and radius only.', 'Add 6 bytes for one complete circle.', 'Add 12 bytes for a circle and another header.'],
      key:1,
      why:'The 6-byte header belongs to the whole file. Three circles bring the total to 24 bytes. One more record takes it to 30 bytes.'
    },
    {
      topic:1, skill:'Signed overflow',
      prompt:'A 4-bit two’s complement adder adds 0111 and 0001. Does signed overflow occur?',
      steps:[
        'Adding the bits gives 1000.',
        'There is no carry out, so signed overflow is impossible.',
        'The stored word represents +8.'
      ],
      error:1, ask:'How should we interpret the result?',
      options:['Overflow occurred and 1000 represents −8.', 'There was no overflow and 1000 represents +8.', 'Overflow occurred and the adder stored +7.'],
      key:0,
      why:'Four-bit two’s complement ranges from −8 to +7. The sum +8 is outside that range. The stored word 1000 represents −8.'
    },
    {
      topic:2, skill:'UTF-8 storage',
      prompt:'A label stores A€ in UTF-8. A uses one byte and € uses three bytes. Count the data bytes only.',
      steps:[
        'Allow one byte for every character in the label.',
        'There are two characters.',
        'The label uses two bytes.'
      ],
      error:0, ask:'Which total uses the stated sizes?',
      options:['Two characters use 2 bytes.', 'Two characters use 6 bytes.', 'The two sizes add up to 4 bytes.'],
      key:2,
      why:'UTF-8 characters can take different numbers of bytes. A uses 1 and € uses 3, for 4 bytes in total.'
    },
    {
      topic:0, skill:'Reading BCD',
      prompt:'A display stores 0101 1001 in 8421 BCD. What denary number does it show?',
      steps:[
        'Read all eight bits as one unsigned binary number.',
        'The set bits have weights 64, 16, 8 and 1.',
        'The display shows 89.'
      ],
      error:0, ask:'What do the two groups mean in BCD?',
      options:['The digits are 5 then 9, giving 59.', 'The digits are 9 then 5, giving 95.', 'The digits add to 14, giving 14.'],
      key:0,
      why:'Restart the weights 8, 4, 2, 1 in each group. The first digit is 4 + 1 = 5. The next is 8 + 1 = 9. The display shows 59.'
    },
    {
      topic:5, skill:'Space saved',
      prompt:'A file shrinks from 80 bytes to 20 bytes. What percentage of the original size is saved?',
      steps:[
        'The file is 60 bytes smaller.',
        'The new file occupies 20 ÷ 80 × 100 = 25% of the original space.',
        'The saving is 25%.'
      ],
      error:2, ask:'Which calculation gives the percentage saved?',
      options:['20 ÷ 80 × 100 = 25%.', '60 ÷ 80 × 100 = 75%.', '60 ÷ 20 × 100 = 300%.'],
      key:1,
      why:'Use the reduction, 60 bytes, as a fraction of the original 80 bytes. The saving is 75% and 25% remains.'
    },
    {
      topic:4, skill:'Sample resolution',
      prompt:'A recorder changes from 4 bits to 5 bits per sample. What happens to the number of possible amplitude levels?',
      steps:[
        'Four bits allow 16 levels.',
        'Five bits allow 32 levels.',
        'The number of possible levels doubles.'
      ],
      error:null, ask:'How does the extra bit create more levels?',
      options:['It adds one extra level to the whole range.', 'It doubles the number of samples per second.', 'It gives each old bit pattern two possible endings.'],
      key:2,
      why:'Each four-bit pattern can be extended with 0 or 1. That gives 2 × 16 = 32 levels. Sampling rate is a separate setting.'
    },
    {
      topic:3, skill:'Bitmap file size',
      prompt:'An uncompressed icon has 8 × 3 pixels, 2 bits per pixel and a 10-byte header. Find its size in bytes without padding.',
      steps:[
        'The icon contains 24 pixels.',
        'The pixels use 24 × 2 = 48 bits.',
        'Adding the header gives 48 + 10 = 58 bytes.'
      ],
      error:2, ask:'Which total puts both sizes in bytes?',
      options:['48 + 10 = 58 bytes.', '48 ÷ 8 = 6 bytes.', '48 ÷ 8 + 10 = 16 bytes.'],
      key:2,
      why:'Eight bits make one byte. The pixels take 6 bytes and the header takes another 10, so the file uses 16 bytes.'
    },
    {
      topic:5, skill:'Dictionary coding',
      prompt:'PLAN occurs three times. A single 5-byte dictionary entry stores PLAN and its code. Each occurrence uses a 1-byte code. Find the total size.',
      steps:[
        'Store a fresh dictionary entry for each occurrence.',
        'The dictionary takes 3 × 5 = 15 bytes.',
        'Add three code bytes for a total of 18 bytes.'
      ],
      error:0, ask:'How much storage does the scheme require?',
      options:['3 bytes for the codes alone.', '18 bytes for three entries and three codes.', '8 bytes for one entry and three codes.'],
      key:2,
      why:'All three occurrences refer to the same entry. Count the entry once and each code once, giving 5 + 3 = 8 bytes.'
    },
    {
      topic:4, skill:'Sampling rate',
      prompt:'An uncompressed mono clip is recorded at 16 kHz instead of 8 kHz. Duration and bits per sample stay fixed. How does the audio data size change?',
      steps:[
        'The number of samples per second doubles.',
        'Each sample must now use twice as many bits.',
        'The audio data becomes four times as large.'
      ],
      error:1, ask:'Which prediction keeps the sample resolution fixed?',
      options:['Twice as many samples take twice the space.', 'Each sample takes half the space, so the total stays fixed.', 'Twice as many bits per sample make the total four times larger.'],
      key:0,
      why:'The sampling rate doubles while the size of each sample stays the same. The total audio data size doubles.'
    },
    {
      topic:2, skill:'Packing ASCII',
      prompt:'Pack ten 7-bit ASCII codes together and pad only at the end. How many whole bytes are needed?',
      steps:[
        'Ten codes take 70 bits.',
        'Eight full bytes hold 64 bits, leaving 6 bits to store.',
        'One more byte holds those 6 bits, giving 9 bytes.'
      ],
      error:null, ask:'How much padding is in the final byte?',
      options:['The final byte needs 6 padding bits.', 'The final byte needs 2 padding bits.', 'The final byte needs 1 padding bit.'],
      key:1,
      why:'Nine bytes hold 72 bits. The ten codes use 70 bits, leaving 2 padding bits in the last byte.'
    },
    {
      topic:0, skill:'Storage units',
      prompt:'How many more bytes does 2 KiB hold than 2 kB?',
      steps:[
        'One KiB holds 1,024 bytes and one kB holds 1,000 bytes.',
        'A single pair differs by 24 bytes.',
        'The difference for two units is also 24 bytes.'
      ],
      error:2, ask:'How do you scale the difference to two units?',
      options:['Double 24 to get 48 bytes.', 'Halve 24 to get 12 bytes.', 'Keep the difference at 24 bytes.'],
      key:0,
      why:'Two KiB hold 2,048 bytes and two kB hold 2,000 bytes. The difference is 2 × 24 = 48 bytes.'
    },
    {
      topic:1, skill:'One’s complement',
      prompt:'Represent −5 in 8-bit one’s complement.',
      steps:[
        'Write +5 as 00000101.',
        'Flip each bit to get 11111010.',
        'Store 11111010 without adding one.'
      ],
      error:null, ask:'Which check confirms this represents −5?',
      options:['The leading 1 followed by 0000101 encodes −5 here.', 'Flipping all eight bits back gives +5.', 'Adding one produces the original +5.'],
      key:1,
      why:'One’s complement uses the bitwise inverse of the positive word. Flipping 11111010 restores 00000101, which is +5.'
    }
  ];
  for (const item of cases) {
    Object.freeze(item.steps);
    Object.freeze(item.options);
    Object.freeze(item);
  }
  return Object.freeze(cases);
})();

;
'use strict';

// Original practice rubrics. Each point is worth one mark. A line index of
// zero means the first line earns credit. Only null denotes a missing point.
// Case positions are persistent references for bookmarks and corrections.
window.ExamCases = (() => {
  const point = (label,line,why) => Object.freeze({label,line,why});
  const cases = [
    {
      topic:4, skill:'Sampling rate',
      prompt:'A recorder doubles its sampling rate. Explain how this can capture a cymbal crash more accurately.',
      lines:[
        'It measures the sound twice as often.',
        'The recording takes up more space.'
      ],
      points:[
        point('More samples per second',0,'“Twice as often” gives the change in timing.'),
        point('Capture faster changes',null,'File size alone gives no reason for the change in accuracy.')
      ],
      ask:'Which sentence would earn the missing mark?',
      options:[
        'Each reading now has twice as many bits.',
        'Closer readings can capture quicker changes in the waveform.',
        'The extra samples make the cymbal louder.'
      ],
      key:1,
      why:'A shorter gap between samples helps capture rapid changes. Sample resolution can stay the same.'
    },
    {
      topic:0, skill:'BCD digits',
      prompt:'A scoreboard shows 25. Give the 8421 BCD pattern and explain how it is formed.',
      lines:[
        'Each decimal digit gets its own four bits.',
        'The pattern is 0010 0101.'
      ],
      points:[
        point('Encode digits separately',0,'The answer assigns a four-bit group to each digit.'),
        point('Give the correct pattern',1,'0010 represents 2 and 0101 represents 5, in that order.')
      ],
      ask:'Why would 0001 1001 lose the pattern mark?',
      options:[
        'A BCD pattern cannot start with a zero.',
        'The groups must be read from right to left.',
        'Those BCD groups represent the digits 1 and 9.'
      ],
      key:2,
      why:'0001 1001 is 25 in ordinary binary. In BCD the two groups display 19.'
    },
    {
      topic:1, skill:'Signed overflow',
      prompt:'A four-bit two’s complement adder adds 0111 and 0001. Does overflow occur? Justify your answer.',
      lines:[
        'There is no overflow.',
        'There is no carry out of the leftmost bit.'
      ],
      points:[
        point('Identify overflow',null,'The intended sum is +8, which will not fit.'),
        point('Justify using the signed range or sign',null,'A carry out alone cannot decide signed overflow.')
      ],
      ask:'Which fact gives a valid reason to change the verdict?',
      options:[
        'The largest positive value is +7.',
        'Four bits can store positive values up to +15 here.',
        'Every addition with a carry between two columns overflows.'
      ],
      key:0,
      why:'The sum exceeds +7. The stored bits 1000 represent −8 in this format.'
    },
    {
      topic:2, skill:'ASCII codes',
      prompt:'In ASCII, A is 65 and capital letters are consecutive. Show how to find the code for C in denary and as an eight-bit byte.',
      lines:[
        'C is two places after A, so I add 2.',
        'The denary code is 67.',
        'The byte is 0100 0010.'
      ],
      points:[
        point('Find the offset',0,'C is two positions after A.'),
        point('Give the denary code',1,'65 + 2 gives 67.'),
        point('Write the byte',null,'The byte shown has value 66. The first two marks stand.')
      ],
      ask:'Which byte would complete the answer?',
      options:['0100 0011','0100 0001','0100 0110'],
      key:0,
      why:'The 64, 2 and 1 positions give 67. Keep the leading zero for a full byte.'
    },
    {
      topic:3, skill:'Vector logos',
      prompt:'A logo contains one circle. Describe how a vector file stores it, give a property and explain why it scales cleanly.',
      lines:[
        'The drawing list contains a circle object.',
        'The designer could edit it later.',
        'The software redraws the circle at each new size.'
      ],
      points:[
        point('Identify a drawing object',0,'The circle is an object in the drawing list.'),
        point('Name a circle property',null,'Being able to edit an object does not name a stored property.'),
        point('Explain how the edge stays smooth',2,'The software redraws the shape at the required scale.')
      ],
      ask:'Which addition names a property of the circle itself?',
      options:[
        'The drawing list contains one object.',
        'The monitor is 1,920 pixels wide.',
        'The circle has a radius of 8 mm.'
      ],
      key:2,
      why:'The radius defines the size of this object. The other details describe the list or the display.'
    },
    {
      topic:5, skill:'Run-length encoding',
      prompt:'Encode AABAA as run-length pairs in (count, symbol) order. Explain how you decided where a run ends.',
      lines:[
        'The pairs are (4, A) (1, B).',
        'I combined every occurrence of the same letter.'
      ],
      points:[
        point('Encode the single B',0,'The pair (1, B) earns credit even though the full sequence is wrong.'),
        point('Keep both A runs in order',null,'The B splits the A symbols into two runs.'),
        point('State the boundary rule',null,'Matching symbols must be consecutive to form one run.')
      ],
      ask:'Which edit fixes the pairs?',
      options:[
        '(2, A) (1, B) (2, A)',
        '(1, B) (2, A) (2, A)',
        '(2, A) (2, A) (1, B)'
      ],
      key:0,
      why:'A change of symbol ends a run. The next A after B starts a fresh count.'
    },
    {
      topic:2, skill:'Multilingual text',
      prompt:'A sign must show both English and Chinese. Explain why the designer chooses Unicode over standard ASCII.',
      lines:[
        'Standard ASCII has no codes for Chinese characters.',
        'Unicode includes both scripts in one character set.'
      ],
      points:[
        point('Identify the ASCII limitation',0,'The answer names characters the sign needs but ASCII lacks.'),
        point('Relate Unicode coverage to the sign',1,'The same character set can represent both languages.')
      ],
      ask:'Which extra fact correctly supports the first point?',
      options:[
        'ASCII stores only digits and punctuation.',
        'Standard ASCII uses seven bits, giving 128 codes.',
        'Every ASCII code is reserved for a letter.'
      ],
      key:1,
      why:'Seven bits give 128 patterns. Standard ASCII covers Latin letters, digits and other symbols, with no Chinese characters.'
    },
    {
      topic:1, skill:'One’s complement',
      prompt:'Show the positive pattern, the inversion and the final four-bit one’s complement representation of −3.',
      lines:[
        'I write +3 as 0011.',
        'I invert all four bits to get 1100.',
        'I add one and submit 1101.'
      ],
      points:[
        point('Represent +3 in four bits',0,'0011 has value 3.'),
        point('Invert every bit',1,'All four bits are correctly inverted.'),
        point('Give the final one’s complement word',null,'The stated final answer includes an extra addition.')
      ],
      ask:'Which final instruction would earn the last mark?',
      options:[
        'Stop after the inversion and submit 1100.',
        'Keep the magnitude and set the sign bit to give 1011.',
        'Add one to the positive word before inverting it.'
      ],
      key:0,
      why:'One’s complement ends at inversion. Adding one after inversion gives the two’s complement form.'
    },
    {
      topic:4, skill:'Sampling resolution',
      prompt:'A recorder changes from 8 to 16 bits per sample at the same rate. State the new number of amplitude levels and explain the effect on rounding.',
      lines:[
        'It now has 16 possible levels.',
        'It takes readings more often, so rounding improves.'
      ],
      points:[
        point('Give the number of levels',null,'16 is the bit count. Each different pattern represents a level.'),
        point('Explain the smaller rounding error',null,'The rate is unchanged. The answer needs a link to the spacing of levels.')
      ],
      ask:'Which sentence would earn the rounding mark?',
      options:[
        'A louder signal makes each sample shorter.',
        'The time between readings is halved.',
        'Closer levels over the same range reduce the maximum rounding error.'
      ],
      key:2,
      why:'Sixteen bits allow 65,536 levels. With evenly spaced levels across the same range, the closest level can be a better fit.'
    },
    {
      topic:5, skill:'Lossless compression',
      prompt:'A studio sends a compressed copy of a program. Choose a compression type, describe recovery and explain why it matters.',
      lines:[
        'Use lossless compression.',
        'Decompression restores every original bit.',
        'Changing even one instruction could alter what the program does.'
      ],
      points:[
        point('Choose lossless compression',0,'The method is clearly named.'),
        point('Describe exact recovery',1,'Every original bit can be reconstructed.'),
        point('Explain the program risk',2,'The answer connects a changed instruction to changed behaviour.')
      ],
      ask:'Which argument best supports the method for a second file, a table of exam scores?',
      options:[
        'Changing a single digit could change a result.',
        'A smaller file is always easier to read.',
        'All files get smaller with lossless compression.'
      ],
      key:0,
      why:'The values must survive exactly. The reason depends on the purpose of the file.'
    },
    {
      topic:0, skill:'Hexadecimal notation',
      prompt:'Give two reasons a technician might write a long binary pattern in hexadecimal when checking it by hand.',
      lines:[
        'Displaying the pattern in hex halves the RAM occupied by the original data.',
        'The technician has fewer digits to copy.'
      ],
      points:[
        point('Give a benefit for the reader',1,'A shorter written pattern means fewer digits to copy.'),
        point('Give a second valid reason',null,'Changing the notation leaves the underlying bits unchanged.')
      ],
      ask:'Which sentence adds a distinct benefit?',
      options:[
        'Hexadecimal removes any errors already in the data.',
        'Each hex digit maps directly to a group of four bits.',
        'The same processor runs the pattern faster in hex.'
      ],
      key:1,
      why:'The technician can check a single group against its hex digit without converting the whole number.'
    },
    {
      topic:3, skill:'Colour depth',
      prompt:'A badge uses five colours. Find the minimum fixed bits per pixel. Show how many codes that gives and why one fewer bit fails.',
      lines:[
        'Two bits give only four codes.',
        'I need three bits per pixel.',
        'Three bits give six codes.'
      ],
      points:[
        point('Reject two bits',0,'Four codes cannot distinguish five colours.'),
        point('Choose three bits per pixel',1,'Three is the smallest bit count that works.'),
        point('Give the three-bit capacity',null,'Each extra bit doubles the number of patterns.')
      ],
      ask:'Which calculation completes the justification?',
      options:['3 × 2 = 6 codes','3 × 3 = 9 codes','2 × 2 × 2 = 8 codes'],
      key:2,
      why:'Each of the three positions can be 0 or 1. There are eight combinations, so three codes remain unused.'
    },
    {
      topic:1, skill:'Signed place values',
      prompt:'Read 1011 as a four-bit two’s complement number. Show the sign bit’s weight, the contribution of the other bits and the final value.',
      lines:[
        'The leftmost 1 contributes −8.',
        'The two rightmost ones add 2 + 1 = 3.',
        'The value is −5.'
      ],
      points:[
        point('Use the negative weight',0,'The leftmost bit in this four-bit format has weight −8.'),
        point('Read the other positions',1,'The 4 position is zero. The remaining ones add 3.'),
        point('Combine the contributions',2,'−8 + 3 equals −5.')
      ],
      ask:'Why would the same bits mean 11 in unsigned binary?',
      options:[
        'The rightmost bit becomes the sign bit.',
        'The leftmost weight changes from −8 to +8.',
        'Each of the four bits is inverted.'
      ],
      key:1,
      why:'Only the interpretation changes. The unsigned weights give 8 + 2 + 1.'
    },
    {
      topic:2, skill:'Extended ASCII',
      prompt:'How many codes are available in seven-bit ASCII and in an eight-bit extension? Explain the effect of the extra bit.',
      lines:[
        'The two sets have 7 and 8 codes.',
        'One more bit adds one more code.'
      ],
      points:[
        point('Give the ASCII capacity',null,'Seven bits give 2⁷ distinct patterns.'),
        point('Give the extended capacity',null,'Eight is the bit count. The number of patterns is 2⁸.'),
        point('Explain why the capacity doubles',null,'A new bit gives two versions of every existing pattern.')
      ],
      ask:'Which statement explains the extra capacity?',
      options:[
        'All the existing codes are shifted up by one.',
        'The new bit can be 0 or 1 for each seven-bit pattern.',
        'Every pair of old codes is merged into one.'
      ],
      key:1,
      why:'There are 128 seven-bit patterns and 256 eight-bit patterns. The extra position doubles the possibilities.'
    },
    {
      topic:5, skill:'Dictionary compression',
      prompt:'A map repeats the word “station” many times. Describe dictionary compression and give one cost that can limit the saving.',
      lines:[
        'Store “station” once in a dictionary.',
        'Replace each occurrence with a shorter code.',
        'The result must always be smaller.'
      ],
      points:[
        point('Store the repeated word once',0,'The dictionary keeps the original word.'),
        point('Refer to the stored word',1,'The shorter code takes the place of each occurrence.'),
        point('Identify an overhead',null,'The answer assumes a saving without allowing for the dictionary.')
      ],
      ask:'Which addition explains why a short map file might grow?',
      options:[
        'A shorter code always needs more space than the word.',
        'Every word must be stored twice after compression.',
        'The dictionary itself could take more bytes than the codes save.'
      ],
      key:2,
      why:'The file must carry the dictionary if the reader lacks a copy. Repeated codes need to save enough space to cover that cost.'
    },
    {
      topic:0, skill:'Storage units',
      prompt:'Two files are labelled 1 KiB and 1 kB. Which is larger and by how many bytes?',
      lines:[
        'Both files contain the same number of bytes.',
        'The difference is zero.'
      ],
      points:[
        point('Choose the larger file',null,'The prefixes represent different multipliers.'),
        point('Find the difference in bytes',null,'The difference is greater than zero.')
      ],
      ask:'Which calculation shows how many more bytes 1 KiB holds than 1 kB?',
      options:['1,024 ÷ 8 = 128','1,024 − 1,000 = 24','1,000 − 1,024 = −24'],
      key:1,
      why:'1 KiB contains 1,024 bytes. That is 24 bytes more than 1 kB.'
    },
    {
      topic:4, skill:'Audio file size',
      prompt:'A one-second mono clip uses 8 samples per second, 16 bits each. Find the sample count and raw size in bits and bytes.',
      lines:[
        'There are eight samples.',
        'The samples need 8 × 16 = 128 bits.',
        'That gives 128 bytes.'
      ],
      points:[
        point('Count the samples',0,'One second at eight samples per second gives eight samples.'),
        point('Compute the bit count',1,'The answer multiplies the sample count by the bits per sample.'),
        point('Convert bits to bytes',null,'The final line changes the unit without changing the number.')
      ],
      ask:'Which operation converts the 128 bits to bytes?',
      options:['Divide by 16 to get 8 bytes.','Multiply by 8 to get 1,024 bytes.','Divide by 8 to get 16 bytes.'],
      key:2,
      why:'A byte contains eight bits. Sixteen bits is the size of one sample here, so each sample occupies two bytes.'
    },
    {
      topic:3, skill:'Bitmap dimensions',
      prompt:'A bitmap doubles both pixel dimensions at fixed colour depth. Explain the changes to pixel count and raw pixel data size.',
      lines:[
        'Doubling rows and columns gives four times as many pixels.',
        'Each uses the same bits as before, so storage also quadruples.'
      ],
      points:[
        point('Explain the pixel count',0,'Both dimensions double, giving a factor of 2 × 2.'),
        point('Link pixel count to storage',1,'With fixed bits per pixel, storage grows by the same factor.')
      ],
      ask:'Which change alone would double the original pixel data size?',
      options:[
        'Double only the number of rows.',
        'Double the width and halve the height.',
        'Double the width and the height.'
      ],
      key:0,
      why:'Doubling just the row count doubles the number of pixels. The number of bits for each pixel stays fixed.'
    }
  ];
  for (const entry of cases) {
    for (const field of ['lines','points','options']) Object.freeze(entry[field]);
    Object.freeze(entry);
  }
  return Object.freeze(cases);
})();

;
'use strict';

// Case numbers refer to the public, ordered Chapter 1 scenarios. Store only
// the original and latest two-decision results, never the student's choices.
window.ReasoningLog = (() => {
  const modes = ['beat','exam'];
  const size = 18;
  const map = value => value !== null && typeof value === 'object' && !Array.isArray(value);
  const own = (obj,key) => map(obj) && Object.hasOwn(obj,key) ? obj[key] : undefined;
  const int = (value,limit) => Number.isSafeInteger(value) && value >= 0 && value < limit;

  function rows(state,mode) {
    if (!modes.includes(mode)) return [];
    const source = own(own(state,'reasoning'),mode);
    const result = [];
    if (!map(source)) return result;
    for (let id=0; id<size; id++) {
      const entry = own(source,id);
      if (!map(entry)) continue;
      const day = own(entry,'day'), first = own(entry,'first'), score = own(entry,'score');
      const missed = own(entry,'missed');
      if (!int(day,3000000) || !int(first,3) || !int(score,3) || typeof missed!=='boolean') continue;
      result.push({id,day,first,score,missed:missed || first<2 || score<2});
    }
    return result;
  }

  function copy(state) {
    let clean;
    for (const mode of modes) {
      for (const {id,...entry} of rows(state,mode)) {
        clean ??= {};
        (clean[mode] ??= {})[id] = entry;
      }
    }
    return clean;
  }

  function record(state,mode,id,day,firstCorrect,secondCorrect) {
    if (!map(state) || !modes.includes(mode) || !int(id,size) || !int(day,3000000) ||
        typeof firstCorrect!=='boolean' || typeof secondCorrect!=='boolean') return false;
    // Keep the entire previous reference available for rollback if saving fails.
    const clean = copy(state) ?? {};
    const cases = clean[mode] ??= {};
    const prior = cases[id];
    if (prior && day<prior.day) return false;
    const score = Number(firstCorrect) + Number(secondCorrect);
    cases[id] = {day,first:prior?.first ?? score,score,missed:score<2 || prior?.missed===true};
    state.reasoning = clean;
    return true;
  }

  return Object.freeze({record,rows,copy});
})();

;
'use strict';

// Every ID identifies a fixed authored example. No student work is used to
// generate questions. Dates come from the same Shanghai calendar as Today.
window.CasePractice=(()=>{
  const modes=['beat','exam'];
  const names={beat:'Beat the AI',exam:'Be the Examiner'};
  const cases=mode=>mode==='beat'?window.BeatCases:mode==='exam'?window.ExamCases:[];
  const key=(mode,id)=>mode[0]+id;
  const get=(mode,id)=>Number.isInteger(id)?cases(mode)[id]:undefined;
  const size=mode=>cases(mode).length;
  const history=(state,mode)=>window.ReasoningLog.rows(state,mode);
  const solved=(state,mode)=>history(state,mode).filter(row=>row.score===2).length;
  const answer=(mode,item)=>mode==='beat'?item.error??item.steps.length:
    item.points.filter(p=>p.line!==null).length;
  const limit=(mode,item)=>mode==='beat'?item.steps.length:item.points.length;
  function pending(state,mode,id){
    const value=state.reasoningPending?.[key(mode,id)];
    const item=get(mode,id);
    if(item&&Number.isInteger(value)&&value>=0&&value<=limit(mode,item))return value;
  }
  function next(state,mode,today,except){
    const rows=history(state,mode);
    const remaining=cases(mode).map((_,i)=>i).filter(i=>i!==except);
    const resume=remaining.find(i=>pending(state,mode,i)!==undefined);
    if(resume!==undefined)return resume;
    const queued=rows.filter(r=>r.id!==except&&r.score<2)
      .sort((a,b)=>a.day-b.day||a.id-b.id);
    if(queued[0]?.day<today)return queued[0].id;
    // A miss stays available immediately in Mistakes. Give the learner a
    // different situation before asking them to revisit it in the rotation.
    const fresh=remaining.filter(i=>!rows.some(r=>r.id===i));
    if(fresh.length){
      const previous=get(mode,except);
      return fresh.find(i=>get(mode,i).topic!==previous?.topic)??fresh[0];
    }
    return queued[0]?.id??null;
  }
  function misses(state){
    return modes.flatMap(mode=>history(state,mode).filter(r=>r.missed)
      .map(r=>({...r,mode,corrected:r.score===2})))
      .sort((a,b)=>a.corrected-b.corrected||b.day-a.day||a.id-b.id);
  }
  function hash(mode,id){
    return get(mode,id)?(mode==='beat'?'#beat-the-ai/':'#examiner/')+(id+1):null;
  }
  function parse(value){
    const match=/^#(beat-the-ai|examiner)(?:\/([1-9]|1[0-8]))?$/.exec(value);
    if(!match||match[0]!==value)return null;
    return {mode:match[1]==='beat-the-ai'?'beat':'exam',id:match[2]?Number(match[2])-1:undefined};
  }
  function update(state,mode,id,first,second,today,save){
    const item=get(mode,id);
    if(!item||!Number.isInteger(first)||first<0||first>limit(mode,item))return false;
    const prior=state.reasoning,unfinished=state.reasoningPending;
    const done=second!==undefined;
    const locked=pending(state,mode,id);
    if(done){
      if(locked!==first||!Number.isInteger(second)||!item.options[second])return false;
      if(!window.ReasoningLog.record(state,mode,id,today,first===answer(mode,item),second===item.key))return false;
    }else if(locked!==undefined)return false;
    const work={...unfinished};
    if(done)delete work[key(mode,id)];
    else work[key(mode,id)]=first;
    if(Object.keys(work).length)state.reasoningPending=work;
    else delete state.reasoningPending;
    try{if(save())return true;}catch{}
    if(prior===undefined)delete state.reasoning;else state.reasoning=prior;
    if(unfinished===undefined)delete state.reasoningPending;else state.reasoningPending=unfinished;
    return false;
  }
  function add(host,tag,cls,text){
    const node=document.createElement(tag);
    if(cls)node.className=cls;
    if(text!==undefined)node.textContent=text;
    host.append(node);
    return node;
  }
  function button(host,cls,text,action){
    const b=add(host,'button',cls,text);
    b.type='button';b.onclick=action;return b;
  }

  // The two activity tiles share a 72 by 60 illustration grid.
  function picture(host,mode){
    const ns='http://www.w3.org/2000/svg';
    const el=(p,tag,attrs)=>{
      const node=document.createElementNS(ns,tag);
      for(const [k,v] of Object.entries(attrs))node.setAttribute(k,v);
      p.append(node);return node;
    };
    const svg=el(host,'svg',{viewBox:'0 0 72 60','aria-hidden':'true',class:'case-art'});
    const path=(d,fill)=>el(svg,'path',{d,fill});
    const rect=(x,y,width,height,rx,fill)=>el(svg,'rect',{x,y,width,height,rx,fill});
    const dot=(cx,cy,r,fill)=>el(svg,'circle',{cx,cy,r,fill});
    const ink='#124740';
    el(svg,'ellipse',{cx:36,cy:55,rx:27,ry:3.3,fill:'#173a3619'});
    if(mode==='beat'){
      rect(28,8,4,11,2,ink);dot(30,7,5,ink);dot(30,7,3,'#ffbf52');
      rect(2,24,9,14,4,'#efa73f');rect(51,24,9,14,4,'#efa73f');
      rect(7,15,48,32,13,ink);rect(12,19,38,23,10,'#11675e');
      rect(19,25,4,9,2,'#fff5cc');rect(36,25,4,9,2,'#fff5cc');
      path('M26 34Q30 39 34 34Q30 44 26 34','#fff5cc');
      path('M54 41L68 51Q72 58 64 57L50 45Z',ink);
      dot(49,35,14,'#e48823');dot(49,34,14,'#ffc549');dot(49,34,10,'#f8fff9');
      path('M47 27H51L50 35H48Z',ink);dot(49,38,1.8,ink);
    }else{
      rect(9,12,42,42,7,'#daa662');rect(9,9,42,42,7,'#f0bc68');
      rect(14,13,32,33,3,'#fffefa');rect(21,6,18,9,4,ink);dot(30,7,4,ink);dot(30,7,1.7,'#fff2d1');
      for(const y of [21,28,35])rect(19,y,18,3,1.5,'#bcd7ce');
      path('M51 13L61 19 44 43 33 48 34 37Z','#158575');
      path('M51 13L55 7Q58 4 61 6L66 10Q69 13 66 16L61 21Z','#ef845c');
      path('M50 15L53 11 63 18 60 22Z',ink);
      path('M34 37L44 43 33 48Z','#ffe0b5');path('M33 43L38 46 33 48Z',ink);
      dot(56,42,11,ink);dot(56,41,10,'#38a97b');
      path('M49.5 41L52 38.5 55 42 60 36.5 62.5 39 55 46Z','white');
    }
  }
  function options(host,state,today,launch){
    const group=add(host,'section','case-tiles');
    group.setAttribute('aria-label','Reasoning practice');
    for(const mode of modes){
      const id=next(state,mode,today);
      const count=solved(state,mode);
      const resume=id!==null&&pending(state,mode,id)!==undefined;
      const action=button(group,'case-tile '+mode,'',()=>launch(mode,id??0));
      action.dataset.case=mode;
      picture(action,mode);
      const text=add(action,'span','case-tile-text');
      add(text,'strong','',names[mode]);
      const label=resume?'Continue case '+(id+1):count?count+' / '+size(mode)+' solved':
        mode==='beat'?'Spot a mistake':'Mark an answer';
      add(text,'small','',label);
    }
  }
  function describe(ref){
    const item=get(ref.kind,ref.id);
    return {ref,kind:ref.kind,type:names[ref.kind],topic:item.skill,prompt:item.prompt,action:'Open case'};
  }
  function mistakes(host,rows,launch){
    if(!rows.length)return;
    const group=add(host,'details','book-group case-misses');
    const count=rows.filter(row=>!row.corrected).length;
    group.open=!!count;
    add(group,'summary','',count?'Reasoning · '+count+' to retry':'Reasoning · All corrected');
    for(const {mode,id,corrected,score} of rows){
      const row=add(group,'article','mistake');
      const line=add(row,'div','book-line'),copy=add(line,'div');
      add(copy,'strong','',get(mode,id).skill);
      add(copy,'span','book-date',names[mode]+' · '+(corrected?'Corrected':score+' / 2'));
      const b=button(line,'small-btn',corrected?'Revisit':'Retry',()=>launch(mode,id));
      b.dataset.retryCase=key(mode,id);
    }
  }

  function notation(host,text){
    // Keep bit patterns legible and selectable without changing the text.
    for(const piece of text.split(/(\b[01]{4,16}\b)/g)){
      if(/^[01]{4,16}$/.test(piece))add(host,'span','case-word',piece);
      else if(piece)host.append(piece);
    }
  }
  function lines(host,item,beat,marked=false){
    const box=add(host,'div','case-sample');
    add(box,'strong','case-small',beat?'Simulated AI answer':'Sample answer');
    (beat?item.steps:item.lines).forEach((line,i)=>{
      const row=add(box,'div','case-line');
      if(marked){
        if(beat&&i===item.error)row.classList.add('is-flaw');
        if(!beat&&item.points.some(p=>p.line===i))row.classList.add('is-credit');
      }
      const num=add(row,'span','case-num',i+1);
      num.setAttribute('aria-label',(beat?'Step ':'Line ')+(i+1));
      notation(add(row,'span','case-line-text'),line);
    });
  }
  function label(mode,item,choice){
    if(mode==='beat')return choice===item.steps.length?'All steps correct':'Step '+(choice+1);
    return choice+' / '+item.points.length;
  }
  function response(host,mode,item,choice){
    const correct=answer(mode,item),yes=correct===choice;
    const bar=add(host,'div','case-verdict '+(choice===undefined?'':yes?'pass':'miss'));
    const line=mode==='exam'?'Practice mark · '+label(mode,item,correct):
      item.error===null?'All steps are correct':'First error · Step '+(correct+1);
    add(bar,'strong','',line);
    if(choice!==undefined)add(bar,'span','',yes?'You got it':'You chose '+label(mode,item,choice));
  }

  // Describe what to look for without revealing the allocation or the key.
  const criteria=[
    ['What changes in the timing of measurements?', 'How does this affect the waveform captured?'],
    ['Describe how BCD represents this value.', 'Give its complete bit pattern.'],
    ['Decide whether the result fits.', 'Justify using the range or the sign.'],
    ['Show the change from A to C.', 'Give the denary code.', 'Give the eight-bit representation.'],
    ['Describe the representation.', 'Give a property of the circle.', 'Account for a smooth edge after scaling.'],
    ['Encode the B run correctly.', 'Encode the A runs in order.', 'Explain the boundary between runs.'],
    ['Consider the character set of ASCII.', 'Relate Unicode to both languages.'],
    ['Give the positive pattern.', 'Show the inversion.', 'Give the final signed word.'],
    ['Give the exact number of amplitude levels.', 'Relate the spacing of levels to rounding.'],
    ['Choose a suitable method.', 'Explain what is recovered.', 'Connect this to the program.'],
    ['Give one benefit when checking by hand.', 'Give another distinct benefit.'],
    ['Rule out a shorter code.', 'Give the minimum width.', 'State its exact capacity.'],
    ['Give the leading bit’s contribution.', 'Give the contribution of the remaining bits.', 'Calculate the total.'],
    ['State the seven-bit capacity.', 'State the eight-bit capacity.', 'Explain how an extra bit changes the count.'],
    ['Explain how the word is stored.', 'Explain how repeats are represented.', 'Account for one cost.'],
    ['Choose the larger file.', 'Give the difference in bytes.'],
    ['Count the samples.', 'Calculate the size in bits.', 'Convert to bytes.'],
    ['Explain how the dimensions affect pixel count.', 'Relate this to storage at the same colour depth.'],
  ];
  function choose(host,{question,choices,kind,cta,submit}){
    const form=add(host,'form','case-form');
    const group=add(form,'fieldset','case-choices '+kind);
    add(group,'legend','',question);
    const list=add(group,'div','case-options');
    let selected;
    choices.forEach((text,index)=>{
      const opt=add(list,'label','case-option');
      const radio=add(opt,'input','');
      radio.type='radio';radio.name='decision';radio.value=String(index);
      radio.required=true;
      radio.onchange=()=>{
        if(!radio.checked)return;
        selected=index;
        confirm.disabled=false;
      };
      const mark=kind==='steps'?(index===3?'':index+1):kind==='marks'?index:'ABC'[index];
      const token=add(opt,'span','case-token',mark);
      token.setAttribute('aria-hidden','true');
      if(kind==='steps'&&index===3){
        const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
        const path=document.createElementNS(svg.namespaceURI,'path');
        svg.setAttribute('viewBox','0 0 24 24');
        path.setAttribute('d','M4 12L9.5 17.5 20 6.5');
        svg.append(path);token.append(svg);
      }
      const copy=add(opt,'span','case-choice-text');
      if(kind==='steps'&&index!==3)add(copy,'span','case-read','Step '+(index+1)+'. ');
      notation(copy,text);
    });
    const message=add(form,'p','error case-error');
    message.setAttribute('role','alert');
    const confirm=add(form,'button','primary',cta);
    confirm.disabled=true;
    confirm.type='submit';
    form.onsubmit=event=>{
      event.preventDefault();
      if(!form.isConnected||confirm.disabled||selected===undefined)return;
      confirm.disabled=true;
      if(!submit(selected)){
        message.textContent='Could not save this decision. Your choice is still here. Check your profile and try again.';
        confirm.disabled=false;
      }
    };
  }

  function result(host,{state,mode,id,first,second,exit,launch,day,source,persistent}){
    const item=get(mode,id);
    const rows=history(state,mode);
    const entry=rows.find(r=>r.id===id);
    const perfect=entry.score===2;
    const count=solved(state,mode);
    const headline=perfect?(count===size(mode)?'All 18 cases solved!':
      entry.missed?'Case corrected':mode==='beat'?'Case solved':'Marks well judged'):'Review the reasoning';
    const top=add(host,'div','case-result '+(perfect?'perfect':''));
    picture(top,mode);
    const title=add(top,'div','');
    add(title,'h2','',headline);
    add(title,'span','',entry.score+' / 2 decisions right'+
      (entry.first!==entry.score?' · First try '+entry.first+' / 2':''));
    if(!persistent)add(host,'small','case-stats','Practice only · Changes will not be saved.');
    response(host,mode,item,first);
    if(mode==='exam'){
      const guide=add(host,'div','case-rubric');
      for(const p of item.points){
        const earned=p.line!==null;
        const row=add(guide,'div','case-point');
        add(row,'span',earned?'earned':'missing',earned?'+1':'0');
        const copy=add(row,'div','');
        add(copy,'strong','',(earned?'Line '+(p.line+1)+' · ':'Missing · ')+p.label);
        add(copy,'p','',p.why);
      }
    }else{
      const line=item.error===null?'The method is sound.':item.steps[item.error];
      if(item.error!==null)notation(add(host,'p','case-fault'),line);
    }
    const solution=add(host,'section','case-solution');
    add(solution,'strong','',second===item.key?'Your reasoning was right':'Best explanation');
    if(second!==undefined&&second!==item.key){
      const other=add(solution,'p','case-incorrect');
      other.append('You chose “');notation(other,item.options[second]);other.append('”');
    }
    notation(add(solution,'p','case-best'),item.options[item.key]);
    notation(add(solution,'p',''),item.why);
    const details=add(host,'details','case-revisit');
    add(details,'summary','','See the original question');
    add(details,'p','',item.prompt);
    lines(details,item,mode==='beat',true);
    const note=!persistent?'':(perfect?count+' / '+size(mode)+' cases solved':'Saved in Mistakes · Retry when ready');
    if(note)add(host,'p','case-stats',note);
    const following=next(state,mode,day(),id);
    if(following!==null&&source==='skills'){
      const resume=pending(state,mode,following)!==undefined;
      const retry=rows.some(r=>r.id===following&&r.score<2);
      button(host,'primary',resume?'Continue case':retry?'Retry a missed case':'Next case',()=>launch(mode,following));
    }else if(count===size(mode)&&source==='skills'){
      button(host,'primary','Review next case',()=>launch(mode,(id+1)%size(mode)));
    }else{
      button(host,'primary',source==='mistakes'?'Back to Mistakes':source==='saved'?'Back to Saved':'Back to practice',exit);
    }
  }

  function render(host,options){
    const {state,mode,id,source,exit,marks,terms,day,save}=options;
    const item=get(mode,id),beat=mode==='beat';
    const panel=add(host,'section','lesson case-panel '+mode);
    const top=add(panel,'div','case-bar');
    const back=source==='mistakes'?'Mistakes':source==='saved'?'Saved':'Practice';
    button(top,'exit','‹ '+back,exit);
    add(top,'strong','',names[mode]);
    marks.mount(top,{kind:mode,id},{compact:true,label:item.skill});
    const progress=add(panel,'div','case-progress');
    progress.setAttribute('role','progressbar');
    progress.setAttribute('aria-label','Decisions made');
    progress.setAttribute('aria-valuemin','0');
    progress.setAttribute('aria-valuemax','2');
    add(progress,'i','');add(progress,'i','');
    const stage=add(panel,'div','case-stage');
    function draw(first,second,review=false){
      stage.replaceChildren();
      const follow=first!==undefined,done=review||second!==undefined;
      const step=done?2:follow?1:0;
      progress.setAttribute('aria-valuenow',String(step));
      [...progress.children].forEach((node,i)=>node.classList.toggle('lit',step>i));
      if(done){
        options.showResult();
        result(stage,{...options,first,second});
      }else{
        const meta=add(stage,'div','case-meta');
        add(meta,'span','eyebrow',item.skill);
        add(meta,'span','','Case '+(id+1)+' / '+size(mode));
        const prompt=add(stage,'h2','case-prompt');
        terms(prompt,item.prompt);
        if(!beat||follow)lines(stage,item,beat,follow);
        if(!beat&&!follow){
          const tips=add(stage,'details','case-guide');
          add(tips,'summary','','Marking criteria · '+item.points.length+' marks');
          const list=add(tips,'ul','');
          for(const point of criteria[id])add(list,'li','',point);
        }
        if(follow)response(stage,mode,item,first);
        const question=follow?item.ask:beat?'Where is the first mistake?':'How many marks would you award?';
        const choices=follow?item.options:beat?[...item.steps,'All steps are correct']:
          Array.from({length:item.points.length+1},(_,i)=>i+(i===1?' mark':' marks'));
        const cta=follow?'Check reasoning':beat?'Check answer':'Check my mark';
        choose(stage,{question,choices,kind:follow?'reasons':beat?'steps':'marks',cta,submit:value=>{
          const a=follow?first:value,b=follow?value:undefined;
          if(!update(state,mode,id,a,b,day(),save))return false;
          draw(a,b);
          return true;
        }});
        if(!follow)add(stage,'p','case-stats',beat?'Simulated AI solution · It could be correct.':
          'Original example · Practice marking guide');
      }
      const focus=stage.querySelector('h2');
      focus.tabIndex=-1;
      focus.focus({preventScroll:true});
      if(window.scrollY>panel.offsetTop)panel.scrollIntoView({block:'start',behavior:'instant'});
    }
    const locked=pending(state,mode,id);
    const review=options.restore&&locked===undefined&&history(state,mode).some(row=>row.id===id);
    draw(locked,undefined,review);
  }
  return Object.freeze({names,get,hash,parse,answer,next,update,misses,mistakes,describe,options,render,criteria});
})();
