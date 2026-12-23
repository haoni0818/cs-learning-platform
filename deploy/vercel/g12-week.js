'use strict';

// Share the exact task specifications used by the in-browser Python checker.
window.G12Week = window.OOPTasks && (() => {
  const limit = 6000;
  function python(id, task) {
    const spec = window.OOPTasks.find(t => t.id === task);
    return {
      id, task, topic:'Python OOP', marks:5, title:spec.title,
      prompt:spec.brief + '\n\n' + spec.requirements.map(s => '• ' + s).join('\n') +
        '\n\nSubmit the complete Python class. Example calls are shown below.',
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
        'on(Book, Bay) records the bay holding a book. open(Bay) means readers can enter that bay. Uppercase initials indicate variables. Lowercase initials indicate constants or predicate names.',
        '(a) How many clauses are there? Give the line numbers of the facts and of the rule. [2]',
        '(b) Name the predicate on line 1 and state its number of arguments. [1]',
        '(c) Write two new facts. The book dunes is in bay gold, and bay gold is open. [2]',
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
        'Use only the facts below. wants(M, T) gives member M’s preferred topic. about(B, T) links book B to its topic. free(B) means B is available.',
        '(a) Write one general rule for offer(M, B). A book must match the member’s topic and be available. Use IF and AND. [2]',
        '(b) Write a goal using offer to find all books for member m1. [1]',
        '(c) Try the facts from top to bottom. List every book returned in order and explain why tides fails. [2]',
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
        'A counter totals returned books. All numbers are denary. M[a] means the value at address a. IX is the index register and ACC is the accumulator.',
        '(a) Each time LDX runs, record IX, the address read and ACC immediately after the load. Include the final load. [3]',
        '(b) Give the final value of M[210]. Explain why the counter skips the value at address 203. [2]',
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
        'A loan terminal keeps the number of available copies at address 220 (0 to 99). Address 221 holds the result of the previous request, either 0 or 1.',
        'Write an assembly program for one new request. If a copy is available, reduce the stock by one and store 1 at 221. Otherwise leave stock at zero and store 0 at 221. Stop in both cases. [5]',
        'Use the instructions below. M[a] means the value at address a. ACC is the accumulator. Write a label as a name followed by a colon.',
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
