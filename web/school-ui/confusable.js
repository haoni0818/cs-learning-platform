'use strict';

// Confusable pairs (Phase 2): side-by-side contrasts for concepts students
// mix up, each with one discrimination question whose feedback names the
// confusion. Shared by the public guest bundle and the school page like
// mastery-map.js. Practice only: nothing is stored, scheduled or counted
// as evidence, and no due dates or mastery states move.
//
// Content note: these pairs are original general-knowledge contrasts
// written for this module. They are not copied from the school notes
// package or the question bank, and they still need a teacher spot-check
// before being treated as approved teaching material.
window.Confusable = (() => {
  const PAIRS = Object.freeze([
    {
      id:'bcd-vs-binary', chapter:'Ch.1 · Information representation',
      a:{name:'BCD', idea:'Each decimal digit is stored separately in its own 4 bits.',
         example:'59 → 0101 1001 (5 = 0101, 9 = 1001)'},
      b:{name:'Pure binary', idea:'The whole value is one binary number; place values run across the full width.',
         example:'59 → 0011 1011 (32 + 16 + 8 + 2 + 1)'},
      difference:'Ask “one number, or one code per digit?” BCD keeps decimal digits visible; pure binary does not.',
      trap:'Converting the whole number to binary and calling it BCD. In BCD the patterns 1010–1111 never appear, because a single digit is at most 9.',
      question:{prompt:'What is 47 stored in BCD (8 bits)?',
        options:['0100 0111','0010 1111','0111 0100','0100 1011'], answer:0,
        why:'4 = 0100 and 7 = 0111, side by side. 0010 1111 is 47 as one pure binary number.'},
    },
    {
      id:'stack-vs-queue', chapter:'Ch.10 · Data types and structures',
      a:{name:'Stack', idea:'Last in, first out (LIFO). Push and pop happen at the same end, the top.',
         example:'Undo history: the most recent action is undone first.'},
      b:{name:'Queue', idea:'First in, first out (FIFO). Items join at the rear and leave from the front.',
         example:'Print jobs: the first document sent is printed first.'},
      difference:'One end or two? A stack uses one end for both operations; a queue uses opposite ends.',
      trap:'Saying “first in, first out” for a stack because the first item pushed sits at the bottom — it is the last one you can reach.',
      question:{prompt:'A browser Back button returns to the page you visited most recently. Which structure fits?',
        options:['Queue — first visited, first returned','Queue — items leave from the rear',
                 'Stack — last visited, first returned','Stack — items leave from the bottom'], answer:2,
        why:'The newest page comes back first: LIFO, a stack. A queue would return the oldest page first.'},
    },
    {
      id:'compiler-vs-interpreter', chapter:'Ch.5 · System software',
      a:{name:'Compiler', idea:'Translates the whole source program into machine code before it runs, producing an executable file.',
         example:'The finished program runs without the source code or translator present.'},
      b:{name:'Interpreter', idea:'Translates and executes the program statement by statement, each time it runs.',
         example:'Execution stops at the first statement it cannot translate.'},
      difference:'When does translation happen — all up front, or line by line during the run?',
      trap:'Claiming an interpreter “does not translate”. It does; it just never produces a separate executable.',
      question:{prompt:'A program is distributed as a single executable file and runs on machines without the source code. How was it translated?',
        options:['Interpreted line by line','Not translated at all',
                 'Assembled from mnemonics only','Compiled as a whole before running'], answer:3,
        why:'A standalone executable is the compiler’s output. An interpreter needs the source (or bytecode) and the interpreter present at run time.'},
    },
    {
      id:'ram-vs-rom', chapter:'Ch.3 · Hardware',
      a:{name:'RAM', idea:'Volatile read/write memory holding the programs and data currently in use.',
         example:'Loses its contents when power is removed.'},
      b:{name:'ROM', idea:'Non-volatile memory holding firmware such as the boot instructions.',
         example:'Keeps its contents with the power off, so the machine can start up.'},
      difference:'Does it survive power-off? RAM does not; ROM does — which is why start-up code lives in ROM.',
      trap:'“ROM is read-only so it can never change.” Modern firmware ROM (flash) can be updated, just not used as working memory.',
      question:{prompt:'Why are the boot instructions stored in ROM rather than RAM?',
        options:['ROM is faster than RAM','ROM keeps its contents without power',
                 'RAM cannot store instructions','ROM has a larger capacity'], answer:1,
        why:'At switch-on RAM is empty. The first instructions must already be present, so they sit in non-volatile ROM.'},
    },
    {
      id:'lossy-vs-lossless', chapter:'Ch.1 · Information representation',
      a:{name:'Lossy compression', idea:'Permanently discards some data (often detail humans barely notice) for much smaller files.',
         example:'JPEG photos and MP3 audio: the original cannot be recovered exactly.'},
      b:{name:'Lossless compression', idea:'Reduces size with no data lost; the original is reconstructed exactly.',
         example:'ZIP archives and PNG images: every bit comes back.'},
      difference:'Can you get the exact original back? Lossless yes; lossy never.',
      trap:'Choosing lossy for text or program files to “save more space” — one changed character can corrupt meaning or code.',
      question:{prompt:'A scanned signed contract must be archived so it can be reproduced exactly. Which compression is suitable?',
        options:['Lossy, because documents compress well','Neither — files cannot be compressed',
                 'Either — both restore the original','Lossless, because no data may be lost'], answer:3,
        why:'Exact reproduction rules out lossy. Lossless (e.g. ZIP/PNG-style) restores every bit.'},
    },
    {
      id:'bitmap-vs-vector', chapter:'Ch.1 · Information representation',
      a:{name:'Bitmap image', idea:'A grid of pixels, each with a colour. File size grows with resolution and colour depth.',
         example:'Photographs: rich detail, but enlarging makes pixels visible.'},
      b:{name:'Vector graphic', idea:'A list of drawing objects (lines, shapes, fills) described mathematically.',
         example:'Logos and diagrams: scales to any size with no loss of quality.'},
      difference:'Pixels or objects? Bitmaps store what each point looks like; vectors store how to draw the shapes.',
      trap:'“Vector is always better.” A photograph has no simple shapes to describe, so it belongs in a bitmap.',
      question:{prompt:'A company logo must print crisply on both a business card and a billboard from one file. Which format?',
        options:['Vector graphic','Bitmap with low resolution',
                 'Bitmap with high colour depth','Either — both scale losslessly'], answer:0,
        why:'Vector objects are redrawn at each size. A bitmap stretched to billboard size would show its pixels.'},
    },
    {
      id:'switch-vs-router', chapter:'Ch.2 · Communication',
      a:{name:'Switch', idea:'Connects devices within one LAN and forwards frames to the correct device using MAC addresses.',
         example:'Sends a frame only to the port of the destination device on the same network.'},
      b:{name:'Router', idea:'Connects different networks and forwards packets between them using IP addresses.',
         example:'Your home router is the gateway between the LAN and the internet.'},
      difference:'Inside one network or between networks? Switch = within a LAN (MAC); router = between networks (IP).',
      trap:'Using the words interchangeably because home “routers” contain a switch. The functions are still distinct.',
      question:{prompt:'A packet must travel from a school LAN to a web server on the internet. Which device forwards it off the LAN?',
        options:['Switch, using the server’s MAC address','Router, using IP addresses',
                 'Switch, because it is faster','Neither — packets stay on the LAN'], answer:1,
        why:'Leaving the local network is routing. The switch only delivers frames inside the LAN.'},
    },
    {
      id:'validation-vs-verification', chapter:'Ch.6 · Security, privacy and data integrity',
      a:{name:'Validation', idea:'Checks entered data is sensible and follows rules (range, format, length, presence).',
         example:'Rejecting a month of 13 or a blank required field.'},
      b:{name:'Verification', idea:'Checks data was copied or entered accurately, matching the source.',
         example:'Typing a password twice, or proofreading against the original form.'},
      difference:'Sensible, or accurate? Validation asks “could this be right?”; verification asks “is this what the source said?”',
      trap:'Believing validation proves data is correct. A wrong-but-plausible value (age 25 instead of 52) passes validation.',
      question:{prompt:'A form rejects a date of birth in the future. Which check is this?',
        options:['Verification','Encryption','Validation','Normalisation'], answer:2,
        why:'It tests the value against a rule (not in the future) — validation. Verification would compare it with a source document.'},
    },
    {
      id:'ascii-vs-unicode', chapter:'Ch.1 · Information representation',
      a:{name:'ASCII', idea:'7-bit code with 128 characters: English letters, digits, punctuation and control codes.',
         example:'“A” = 65. No characters for Chinese, Arabic or emoji.'},
      b:{name:'Unicode', idea:'A character set assigning a code point to characters from most writing systems.',
         example:'Encoded for storage with schemes such as UTF-8, which uses 1–4 bytes per character.'},
      difference:'Coverage: ASCII covers English only; Unicode covers the world’s scripts. UTF-8 is one way to encode Unicode.',
      trap:'“Unicode means 16 bits per character.” Unicode is the character set; UTF-8/UTF-16 are encodings with different byte lengths.',
      question:{prompt:'Why can ASCII not represent a Chinese character?',
        options:['Chinese characters need colour depth','ASCII has only 128 codes, all assigned to English/control characters',
                 'ASCII is a compression method','Chinese text must be stored as an image'], answer:1,
        why:'128 codes leave no room beyond basic English. Unicode assigns code points to Chinese characters.'},
    },
    {
      id:'syntax-vs-logic-error', chapter:'Ch.12 · Software development',
      a:{name:'Syntax error', idea:'The code breaks the grammar rules of the language, so it cannot be translated or run.',
         example:'A missing bracket or a misspelled keyword.'},
      b:{name:'Logic error', idea:'The code runs, but the algorithm is wrong, so the output is incorrect.',
         example:'Using < instead of <=, so the last value is never processed.'},
      difference:'Does it run? Syntax errors stop translation; logic errors run and quietly produce wrong results.',
      trap:'Hunting for a syntax error when the program runs fine. If it runs but answers wrongly, think logic.',
      question:{prompt:'A program runs without complaint but the total is always slightly too small. What kind of error is most likely?',
        options:['Logic error','Syntax error','Both equally','Neither — running means correct'], answer:0,
        why:'It translated and ran, so syntax is fine. A wrong total points to the algorithm — a logic error.'},
    },
  ].map(pair => Object.freeze({...pair,
    a:Object.freeze(pair.a), b:Object.freeze(pair.b),
    question:Object.freeze({...pair.question,
      options:Object.freeze([...pair.question.options])})})));

  const byId = id => PAIRS.find(pair => pair.id === id) || null;

  // Structural check used by tests; returns a list of problems (empty = ok).
  function validate(pairs = PAIRS) {
    const problems = [];
    const seen = new Set();
    for (const pair of pairs) {
      if (!pair.id || seen.has(pair.id)) problems.push('duplicate or missing id: '+pair.id);
      seen.add(pair.id);
      for (const side of ['a','b']) {
        const c = pair[side];
        if (!c?.name || !c?.idea || !c?.example)
          problems.push(pair.id+': concept '+side+' incomplete');
      }
      if (pair.a?.name === pair.b?.name) problems.push(pair.id+': concepts identical');
      if (!pair.difference || !pair.trap) problems.push(pair.id+': missing difference/trap');
      const q = pair.question;
      if (!q?.prompt || !q?.why) problems.push(pair.id+': question incomplete');
      if (!Array.isArray(q?.options) || q.options.length < 3)
        problems.push(pair.id+': needs at least 3 options');
      else {
        if (new Set(q.options).size !== q.options.length)
          problems.push(pair.id+': duplicate options');
        if (!Number.isInteger(q.answer) || q.answer < 0 || q.answer >= q.options.length)
          problems.push(pair.id+': answer out of range');
      }
    }
    return problems;
  }

  // Judge one discrimination answer. Feedback always explains the split;
  // a wrong pick also names the trap that makes the pair confusable.
  function judge(id, choice) {
    const pair = byId(id);
    if (!pair || !Number.isInteger(choice) ||
        choice < 0 || choice >= pair.question.options.length) return null;
    const correct = choice === pair.question.answer;
    return Object.freeze({
      correct,
      headline: correct ? 'Correct — you kept them apart.'
                        : 'Not quite — that is the usual mix-up.',
      detail: correct ? pair.question.why
                      : pair.trap+' '+pair.question.why,
      difference: pair.difference,
    });
  }

  function el(tag, cls, text) {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text != null) node.textContent = text;
    return node;
  }
  function btn(parent, cls, caption, act) {
    const b = el('button', cls, caption);
    b.type = 'button';
    b.onclick = act;
    parent.append(b);
    return b;
  }

  // Entry tile for flashcard surfaces; opens the pairs view via onOpen.
  function entry(container, {onOpen} = {}) {
    const tile = btn(container, 'cf-entry', '', () => onOpen?.());
    tile.append(el('strong', 'cf-entry-title', 'Easily confused pairs'));
    tile.append(el('span', 'cf-entry-note',
      PAIRS.length+' contrasts students mix up — BCD vs binary, stack vs queue… '+
      'One quick question each. Practice only; it does not change your schedule.'));
    return tile;
  }

  // Full view: pair list → contrast + one question → feedback naming the
  // confusion. onExit (optional) renders a back control.
  function render(container, {onExit, exitLabel = '‹ Back'} = {}) {
    const root = el('section', 'confusable');
    container.replaceChildren(root);
    const solved = new Set();
    // Rotate the balanced choices once per visit. Keep the original index
    // for judging and highlighting, even when a student revisits a pair.
    const rotation = Math.random();

    function showList() {
      root.replaceChildren();
      if (onExit) btn(root, 'cf-exit', exitLabel, onExit);
      root.append(el('h2', 'cf-title', 'Easily confused pairs'));
      root.append(el('p', 'cf-sub',
        'Concepts that look alike but behave differently. Pick a pair, '+
        'read the contrast, then answer one question. Practice only — '+
        'nothing here changes your schedule or mastery.'));
      const grid = el('div', 'cf-grid');
      for (const pair of PAIRS) {
        const card = btn(grid, 'cf-card', '', () => showPair(pair));
        card.append(el('span', 'cf-card-chapter', pair.chapter));
        card.append(el('strong', 'cf-card-names',
          pair.a.name+'  vs  '+pair.b.name));
        card.append(el('span', 'cf-card-state',
          solved.has(pair.id) ? 'Answered ✓ — revisit any time' : 'One question'));
      }
      root.append(grid);
    }

    function showPair(pair) {
      root.replaceChildren();
      btn(root, 'cf-exit', '‹ All pairs', showList);
      root.append(el('p', 'cf-chapter', pair.chapter));
      root.append(el('h2', 'cf-title', pair.a.name+' vs '+pair.b.name));
      const cols = el('div', 'cf-cols');
      for (const concept of [pair.a, pair.b]) {
        const col = el('article', 'cf-concept');
        col.append(el('h3', '', concept.name));
        col.append(el('p', '', concept.idea));
        col.append(el('p', 'cf-example', concept.example));
        cols.append(col);
      }
      root.append(cols);
      const diff = el('p', 'cf-difference');
      diff.append(el('strong', '', 'Key difference: '));
      diff.append(document.createTextNode(pair.difference));
      root.append(diff);

      const quiz = el('div', 'cf-quiz');
      quiz.append(el('h3', '', 'Check you can tell them apart'));
      quiz.append(el('p', 'cf-prompt', pair.question.prompt));
      const feedback = el('div', 'cf-feedback');
      feedback.setAttribute('aria-live', 'polite');
      const options = el('div', 'cf-options');
      const choices = pair.question.options;
      const offset = Math.floor(rotation * choices.length);
      const order = choices.map((_, i) => (i + offset) % choices.length);
      order.forEach(index => {
        btn(options, 'cf-option', choices[index], () => {
          const result = judge(pair.id, index);
          if (!result) return;
          if (result.correct) solved.add(pair.id);
          for (const [position, other] of [...options.children].entries()) {
            other.disabled = true;
            const i = order[position];
            if (i === pair.question.answer) other.classList.add('cf-right');
            else if (i === index) other.classList.add('cf-wrong');
          }
          feedback.replaceChildren(
            el('strong', result.correct ? 'cf-good' : 'cf-bad', result.headline),
            el('p', '', result.detail));
          const next = PAIRS[(PAIRS.indexOf(pair) + 1) % PAIRS.length];
          const row = el('div', 'cf-actions');
          btn(row, 'cf-next', 'Next pair: '+next.a.name+' vs '+next.b.name+' ›',
            () => showPair(next));
          btn(row, 'cf-list-link', 'All pairs', showList);
          feedback.append(row);
        });
      });
      quiz.append(options, feedback);
      root.append(quiz);
    }

    showList();
    return root;
  }

  // School surface: same view in a dialog, opened from the #confusable
  // hash or the flashcard entry tile. Closing returns via onClose.
  function open({onClose} = {}) {
    const selector = 'dialog.confusable-dialog[open]';
    const existing = document.querySelector(selector);
    if (existing) return existing;
    const dialog = el('dialog', 'confusable-dialog');
    const body = el('div', 'cf-dialog-body');
    dialog.append(body);
    document.body.append(dialog);
    render(body, {exitLabel:'Close', onExit:() => dialog.close()});
    const leave = () => { if (location.hash !== '#confusable') dialog.close(); };
    window.addEventListener('hashchange', leave);
    window.navigation?.addEventListener('currententrychange', leave);
    dialog.addEventListener('close', () => {
      window.removeEventListener('hashchange', leave);
      window.navigation?.removeEventListener('currententrychange', leave);
      dialog.remove();
      if (location.hash === '#confusable' && !document.querySelector(selector)) onClose?.();
    });
    dialog.showModal();
    return dialog;
  }

  return Object.freeze({PAIRS, byId, validate, judge, entry, render, open});
})();
