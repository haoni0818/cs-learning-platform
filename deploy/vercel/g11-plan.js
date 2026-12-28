'use strict';

// Monday-based weeks in the Shanghai school calendar. References only.
// A plan never creates or closes a class assignment.
window.G11Plan=(()=>{
  const first=Date.UTC(2026,11,28)/86400000;
  const iso=day=>new Date(day*86400000).toISOString().slice(0,10);
  const pretty=new Intl.DateTimeFormat('en-GB',{month:'short',day:'numeric',timeZone:'UTC'});
  const date=d=>pretty.format(new Date(d*86400000));
  const range=w=>date(w.start)+' – '+date(w.end);
  const label=id=>{
    const [,s,p,q]=id.split('_');
    return '9618/'+p+' · '+s.toUpperCase()+' · '+q.toUpperCase();
  };
  function ref(text){
    const [short,m]=text.split(':');
    return {id:'9618_'+short,marks:Number(m)};
  }
  // The three prompts are for an immediate check, a changed example and a
  // delayed unaided check. Only the teacher chooses whether to send them.
  const rows=[
    [1,'Chapter 1 · Find the gaps','1.1–1.3',
     'Complete the eight assigned questions on numbers and character sets. If you have already submitted, check your working and use the daily rounds to practise images, sound and compression.',
     's24_13_q1:9 w22_13_q9:4 w23_12_q3:6 s25_12_q2:7 s22_11_q1:5 s23_12_q4:6 s26_13_q6:8 w25_11_q1:7',
     'How do 1 kB and 1 KiB differ?|What is the range of an 8-bit two’s complement integer?|Why might a plain text file need lossless compression?'],
    [1,'Images, sound and compression','1.2–1.3',
     'Write units on each line. Change one recording setting and explain both the file size and quality effects.',
     'w23_13_q2:4 w21_11_q7:8',
     'If both dimensions double, how many times larger is a raw bitmap?|Which factor counts the number of samples each second?|When is lossless compression essential, and why?'],
    [2,'Networks and decisions','2.1 · 9.2',
     'Justify a network choice in context. Translate one short algorithm and name the condition that stops it.',
     'w25_13_q4:7 s22_22_q2:4',
     'Which office user needs mobility and why?|What changes if radio interference becomes frequent?|Trace a loop when its very first input is the stopping value.'],
    [3,'Memory and logic','3.1–3.2',
     'Connect memory technology to its use. Work from a condition to a circuit and verify one row independently.',
     'w24_13_q2:6 w22_12_q3:7',
     'Which mismatch in speeds makes a buffer useful?|How do the outputs of OR and XOR differ when both inputs are high?|Give one reason why control firmware survives power loss.'],
    [4,'Register transfers and interrupts','4.1',
     'Read each transfer in the correct direction and distinguish an address from the contents of that address.',
     's22_13_q2:8 s23_11_q6:5',
     'Which register points to the next instruction?|What must be preserved when an interrupt is accepted?|Describe the steps from the end of the handler to the next normal instruction.'],
    [4,'Assembly and masks','4.2–4.3',
     'One short holiday task. Track ACC and IX separately. Test a mask on just four bits before using a full word.',
     's25_11_q8:7',
     'Does an immediate operand supply data or an address?|Trace a load from base 20 with index 2.|Which bitwise operation clears a selected bit while preserving the others?'],
    [5,'Operating systems and translators','5.1–5.2',
     'Distinguish memory management from scheduling. Choose a translation or debugging tool for a specific task.',
     's24_12_q6:4 s24_11_q3:5',
     'Which resource does the scheduler allocate?|Why might a breakpoint be more useful than extra output statements?|Describe one consequence of compiling before distribution.'],
    [6,'Security and data integrity','6.1–6.2',
     'Explain how a control addresses a threat. Distinguish verification from validation and identify the limits of each.',
     's23_13_q6:7 w22_12_q4:6',
     'How does a firewall decide whether to allow a connection?|Can a valid date still be the wrong date?|Name a verification method and one error it could catch.'],
    [7,'Ownership and responsible design','7.1 · 12.1',
     'Separate permission from ethical judgement. Compare development choices and explain one consequence for a user.',
     'w25_12_q2:6 w24_11_q6:4 s23_21_q5:6',
     'Does public access give permission to redistribute software?|Who could be affected by keeping location data indefinitely?|Which development approach would you choose for changing requirements, and why?'],
    [8,'Data models and keys','8.1–8.2 · 9.1',
     'Define what one row represents. Identify repeating groups and justify the attributes needed in a model.',
     'w23_12_q2:11 w22_21_q2:5',
     'Can two rows share a primary key?|How would you represent a customer with several orders?|Name one detail you would omit when modelling a library loan and justify it.'],
    [8,'SQL and records','8.2–8.3 · 10.1, 10.3',
     'Write a query from the relationship, then check which rows it counts. Read one fixed-width record without losing a field.',
     'w25_12_q4:10 s22_21_q5:6',
     'Which fields connect the two tables?|How would an omitted join condition affect a count?|How can a field starting one character too late change a numeric result?'],
    [9,'Trace and explain','9.1–9.2 · 11.2',
     'Trace a loop, then state its purpose in one sentence. Check a boundary before explaining what the final values mean.',
     's24_21_q2:7 s25_21_q4:8',
     'What does each counter represent?|What changes if the two inputs are equal?|Describe the purpose of the algorithm without reading out the instructions.'],
    [10,'Arrays and abstract data types','10.1–10.2, 10.4',
     'Show what changes after each operation. Separate the value stored at a node from the index of the next node.',
     's25_21_q5:7 w23_22_q3:9',
     'Which item leaves a stack first?|Show the pointer changes when the first node is removed.|How can an empty structure be detected before a removal?'],
    [10,'Files and validation','10.3 · 11.2 · 6.2',
     'Trace the first and last record. Check each field before writing. In class, insert into an empty file and after the last record.',
     'w25_22_q3:10 w23_22_q6:9',
     'Where must an end-of-file check occur?|Give one malformed field that converts to a number but breaks a business rule.|Show how to insert a record at the end without losing or duplicating an existing row.'],
    [11,'Write a routine from scratch','11.1–11.3',
     'Use meaningful identifiers, choose parameters deliberately and test a loop on the smallest valid input.',
     's23_21_q4:6 s23_22_q6:6 w22_22_q5:4',
     'What value should the function return?|What happens when the outer loop runs just once?|Rewrite a nested selection and test a branch that should not execute.'],
    [12,'Design, testing and maintenance','12.1–12.3',
     'Distinguish design outputs from implementation. Draw the module relationships, choose test data and explain how a stub helps.',
     'w23_22_q7:6 s23_23_q5:4 w24_21_q5:10',
     'Give a concrete output of the design stage.|Which output should a stub supply to exercise the error branch?|State the input, expected outcome and reason for a boundary test.'],
    [11,'Mixed rehearsal · close the gaps','1.2–1.3 · 10.3 · 11.2',
     'Combine one short media question with a file algorithm and a boundary trace. Rewrite only the step that lost marks.',
     'w25_13_q1:7 s26_22_q3:6 w24_21_q2:6',
     'How does doubling sample resolution affect raw file size?|What should happen when a search reaches the last record?|Trace a rollover across midnight and identify every variable that changes.'],
    [0,'Final mock · two timed papers','P1 + P2',
     'Proposed in class on 27 April for P1 (90 minutes) and 29 April for P2 (120 minutes). No new written set. Keep the two scripts separate.',
     '', 'Which command word did you misread?|Where did time run out?|Which mark could you recover by checking one boundary?'],
    [0,'Repair and ask','P1 + P2',
     'Correct the two highest-value errors from the mock. Bring one unresolved question to the 6 May Q&A. Use 7 May for a short independent recheck.',
     '', 'What was the missing marking point?|Apply the same rule to a different example.|Can you explain the correction without notes?'],
    [0,'Between the papers','P2',
     'After P1 on 10 May, keep 11–12 May for a short file trace and questions about loops or tests. No new set before P2 on 13 May.',
     '', 'Which value stops your loop?|Which record is processed last?|Which boundary test would expose a missing update?']
  ];
  // Short retrieval during the lesson. These do not create submissions.
  const retrieval=[
    'Ask for one independent conversion, then change the unit. Record the missing step before showing a solution.',
    'Trace a loop that counts samples above a threshold. Say what it counts in one sentence.',
    'Use the same loop with the stopping value first. Predict the result before tracing.',
    'Choose inputs that distinguish two similar Boolean conditions. Explain which branch runs.',
    'Pause a trace before an update. Identify the value to inspect and the value you expect next.',
    'Change an index by one. Predict the effect on the value loaded and explain why.',
    'Place one breakpoint to find a wrong counter. Say which values you would inspect.',
    'Read a single record. Reject a field of the wrong length before converting it to a number.',
    'Sketch a module interface for a licence check. Identify an input, an output and one stub result.',
    'Represent two related rows as records. Show exactly which field a search compares.',
    'Read the last record once. Explain how an end-of-file test in the wrong place can skip it.',
    'After tracing, describe the result without naming any variables. Retest with one item.',
    'Insert at the head of a linked list. Show the two links that change and the one that must be kept.',
    'Trace sorted insertion before the first record, between two records and after the last.',
    'Pass a counter by value, then by reference. Predict what the caller can see.',
    'Replace one unfinished routine with a stub. Choose its return value to exercise the error path.',
    'Revisit the most common error on a fresh example. Ask for a prediction before any working.'
  ];
  const weeks=rows.map(([chapter,title,notes,aim,refs,checks],i)=>{
    const start=first+i*7, end=start+(i===19?2:6),questions=refs?refs.split(' ').map(ref):[];
    return {week:i+1,chapter,title,notes,aim,retrieval:retrieval[i],questions,checks:checks.split('|'),start,end,
      marks:questions.reduce((sum,q)=>sum+q.marks,0),
      due:!refs?'':iso(i===0?start+2:i===1?start+3:end),
      daily:[],phase:i<2?'Diagnose':i<8?'Short sets':i<16?'Build fluency':i===16?'Rehearse':i===17?'Final mock':'Consolidate'};
  });
  function current(day){
    return weeks.find(w=>w.start<=day&&day<=w.end);
  }
  function draft(n){
    const w=weeks[n-1];
    const prompts=window.G11TeacherChecks;
    if(!w||!w.marks||w.week===1||!prompts)return null;
    return {year:2026,week:n,course:'g11',title:w.title,due:w.due,open:true,policy:'hints',
      maxima:w.questions.map(q=>q.marks),questions:w.questions.map(q=>label(q.id)+'\nAnswer all parts of the original question. Label each part and show your working.'),
      cards:w.questions.map(q=>prompts[q.id].split('|').join('\n'))};
  }
  function source(text){
    const top=text.split('\n')[0].trim();
    return weeks.slice(1).flatMap(w=>w.questions).find(q=>label(q.id)===top);
  }
  return Object.freeze({weeks,current,draft,range,label,source,iso});
})();
