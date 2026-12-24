'use strict';

// Share the exact task specifications used by the in-browser Python checker.
window.G12Week = window.OOPTasks && (() => {
  const limit = 6000;
  function python(id, task) {
    const spec = window.OOPTasks.find(t => t.id === task);
    return {
      id, task, topic:'Python OOP', marks:5, title:spec.title,
      prompt:spec.brief + '\n\n' + spec.requirements.map(s => '• ' + s).join('\n') +
        '\n\nReplace each pass with your code. Submit the complete class.',
      code:spec.example, starter:spec.starter,
    };
  }
  const logic = 'Declarative programming', asm = 'Assembly language';
  const items = [
    python('book', 'constructor'),
    python('log', 'setter'),
    {
      id:'clauses', topic:logic, marks:5, title:'Read the shelf catalogue',
      prompt:[
        'on(Book, Bay) gives the location of a book. open(Bay) means readers can enter that bay. Variables start with a capital letter. Constants and predicates start with a lower-case letter.',
        '(a) State the number of clauses. List the line numbers of the facts and the line number of the rule. [2]',
        '(b) Give the predicate name and the number of arguments on line 1. [1]',
        '(c) Write two facts, one per line. The book dunes is in bay gold. Bay gold is open. [2]',
      ].join('\n\n'),
      code:[
        '1  on(atlas, blue).',
        '2  on(tides, blue).',
        '3  on(orbits, green).',
        '4  open(blue).',
        '5  browse(B) IF on(B, S) AND open(S).',
      ].join('\n'),
      placeholder:'(a) Clause count and line numbers\n(b) Predicate and argument count\n(c) Two facts',
    },
    {
      id:'rules', topic:logic, marks:5, title:'Match books to a reader',
      prompt:[
        'Use only these facts. wants(M, T) gives the topic that member M wants. about(B, T) means book B is about topic T. free(B) means B is available.',
        '(a) Write a rule for offer(M, B). A book must be available and match the member’s topic. Use IF and AND. [2]',
        '(b) Write a goal using offer to find all books you can offer to m1. [1]',
        '(c) Search the facts from top to bottom. List the books returned in order. Explain why tides is not returned. [2]',
      ].join('\n\n'),
      code:[
        'wants(m1, sea).',
        'about(tides, sea).',
        'about(reefs, sea).',
        'about(moon, space).',
        'about(waves, sea).',
        'free(reefs).',
        'free(moon).',
        'free(waves).',
      ].join('\n'),
      placeholder:'(a) Rule\n(b) Goal\n(c) Matches and reason',
    },
    {
      id:'trace', topic:asm, marks:5, title:'Trace the returns counter',
      prompt:[
        'This program counts returned books. All values are denary. M[a] is the value at address a. IX is the index register. ACC is the accumulator.',
        '(a) Record one row immediately after each LDX. Give IX, the address read and ACC. Include the final load. [3]',
        '(b) State the final value of M[210]. Explain why the program does not read address 203. [2]',
      ].join('\n\n'),
      code:[
        'Address      200  201  202  203  210',
        'Start value    4    7    0    9    0',
        '',
        '      LDR #0',
        'NEXT: LDX 200',
        '      CMP #0',
        '      JPE DONE',
        '      ADD 210',
        '      STO 210',
        '      INC IX',
        '      JMP NEXT',
        'DONE: END',
        '',
        'LDR #n   IX ← n',
        'LDX a    ACC ← M[a + IX]',
        'CMP #n   Test ACC = n, keep ACC',
        'JPE L    Jump to L if equal',
        'ADD a    ACC ← ACC + M[a]',
        'STO a    M[a] ← ACC',
        'INC IX   IX ← IX + 1',
        'JMP L    Always jump to L',
        'END      Stop',
      ].join('\n'),
      placeholder:'(a) IX | Address | ACC\n(b) Total and reason',
    },
    {
      id:'program', topic:asm, marks:5, title:'Issue the last copy',
      prompt:[
        'Address 220 holds the number of copies available (0 to 99). Address 221 holds the previous result (0 or 1).',
        'Write an assembly language program for one request.\n• If a copy is available, reduce the value at 220 by one and store 1 at 221.\n• If no copy is available, leave 220 at zero and store 0 at 221.\n• Stop in both cases. [5]',
        'Use only the instructions below. M[a] is the value at address a. ACC is the accumulator. End each label with a colon.',
      ].join('\n\n'),
      code:[
        'LDD a    ACC ← M[a]',
        'LDM #n   ACC ← n',
        'CMP #n   Test ACC = n, keep ACC',
        'JPE L    Jump to L if equal',
        'JMP L    Always jump to L',
        'SUB #n   ACC ← ACC − n',
        'STO a    M[a] ← ACC',
        'END      Stop',
      ].join('\n'),
      placeholder:'One instruction per line',
    },
  ].map(Object.freeze);
  const byId = new Map(items.map(q => [q.id, q]));
  const safeDraft = (id, raw) => byId.has(id) && typeof raw === 'string' &&
    raw.length <= limit && !raw.includes('\0');
  // Editing only the template comments or reindenting the skeleton is not an attempt.
  const skeleton = raw => raw.replace(/#.*/g, '').replace(/\s+/g, '');
  function validate(id, raw) {
    if (!byId.has(id)) return 'Choose a question from this set.';
    if (!safeDraft(id, raw)) return 'Enter up to ' + limit + ' characters of plain text.';
    if (!raw.trim()) return 'Enter an answer first.';
    const {starter} = byId.get(id);
    if (starter && (!skeleton(raw) || skeleton(raw) === skeleton(starter))) {
      return 'Complete the Python starter before submitting.';
    }
    return '';
  }
  return Object.freeze({
    id:'g12-week-1', title:'Library systems', minutes:40, limit,
    total:items.reduce((n, q) => n + q.marks, 0),
    items:Object.freeze(items), safeDraft, validate,
  });
})();
