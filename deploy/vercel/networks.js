'use strict';

// Chapters share the old four-slot skill numbering. Unused positions
// stay empty. Card IDs use a separate base of ten.
window.GuestNetworks=((topics)=>{
  // Values 1, 2 and 3 are persisted course keys. Key 3 has always meant
  // G12. New AS topics follow the full G12 bank so its saved IDs stay put.
  const courses=[
    {key:1,label:'Chapter 1',title:'Information representation',first:0,end:6},
    {key:2,label:'Chapter 2',title:'Communication',first:6,end:15},
    {key:3,label:'G12',title:'G12 review',first:15,end:Math.min(24,6+topics.length)}
  ];
  const added=[];
  function append(bank,key,title,first){
    if(!bank)return;
    if(first!==6+topics.length||bank.topics.length!==6||bank.links.length!==6)throw Error('Invalid AS bank order');
    added.push(...bank.links);
    topics=topics.concat(bank.topics);
    courses.push({key,label:'Chapter '+(key-1),title,first,end:first+6});
  }
  append(window.ASHardwareBank,4,'Hardware',24);
  append(window.ASProcessorBank,5,'Processor fundamentals',30);
  for(const bank of window.G11Extension||[]){
    const first=6+topics.length;
    if(first<36||bank.key!==courses.length+1)throw Error('Invalid revision bank order');
    added.push(...bank.links);
    topics=topics.concat(bank.topics);
    courses.push({key:bank.key,label:'Chapter '+(bank.key-1),title:bank.title,first,end:6+topics.length});
  }
  // Keep the published ranges intact. Lesson plans and feedback mappings
  // use those ranges, while new exam topics have their own persistent IDs.
  const exams=window.ExamPoints||[];
  const firstExam=6+topics.length;
  const examKeys=[];
  const examIds=new Map();
  exams.forEach(({examChapter:chapter,cards,skills},i)=>{
    const key=chapter>=13?3:chapter===2?2:chapter+1;
    if(firstExam!==68||!Number.isInteger(chapter)||chapter<2||chapter>20||
        !courses.some(c=>c.key===key)||skills.length<2||skills.length>4||cards.length!==skills.length)
      throw Error('Invalid exam topic '+i);
    examKeys.push(key);
    if(!examIds.has(chapter))examIds.set(chapter,[]);
    examIds.get(chapter).push(...skills.map((_,j)=>4*(firstExam+i)+j));
    added.push(skills.map((_,j)=>j));
  });
  topics=topics.concat(exams);
  const examSkills=chapter=>[...(examIds.get(chapter)||[])];
  const variantCount=id=>Number.isInteger(id)?topics[Math.floor(id/4)-6]?.skills?.[id%4]?.items?.length:undefined;
  // Keep the published skill and variant numbers. Each trace begins with
  // the structure, then one operation per symbol. A minus removes an item.
  const traces=new WeakMap();
  const traceRows=[
    ['QABC-','SABC--','QAB-C','SAB--','S835--','SKM-R','QFGH-','Q49-2'],
    ['SABC-','QABC-','QAB-C-','SAB-C','SDEF-','S61-4-','Q73-5-','QLNP-'],
    ['SABC-','QABC--','SAB-C','QAB-C','S27-9','SHJK--','Q528--','QXYZ--']
  ];
  traceRows.forEach((row,j)=>{
    if(variantCount(232+j)!==row.length)return;
    topics[58-6].skills[j].items.forEach((item,index)=>{
      const [kind,...ops]=row[index],remaining=[],removed=[];
      for(const op of ops){
        if(op==='-')removed.push(kind==='S'?remaining.pop():remaining.shift());
        else remaining.push(op);
      }
      if(kind==='S')remaining.reverse();
      traces.set(item,{kind:kind==='S'?'stack':'queue',remaining,removed});
    });
  });
  function traceKind(id,index){
    if(!Number.isInteger(id)||id<232||id>234||!Number.isInteger(index))return;
    return traces.get(topics[58-6]?.skills[id%4]?.items?.[index])?.kind;
  }
  // Only an explicitly registered question can extend a published operation.
  function choiceOperation(id,index){
    if(!Number.isInteger(id)||!operations[id]||!Number.isInteger(index)||index<0)return;
    const items=topics[Math.floor(id/4)-6]?.skills?.[id%4]?.items;
    const original=index<4?index:items?.[index]?.parallelOf;
    if(Number.isInteger(original)&&original>=0&&original<4&&items?.[original]&&
       items[original+4]?.parallelOf===original)return original;
  }
  const programmingOperation=(id,index)=>id>=84?choiceOperation(id,index):undefined;
  // Each row follows the four original prompts. Use a short title for a
  // group of examples, never the wording of a particular correct option.
  const operations={
    24:['Local coverage','Linking distant sites','Crossing the site boundary','Using a remote service'],
    25:['Local resources','Shared data','Printer queues','Folder permissions'],
    26:['Staying connected on the move','Line equipment','Internet access','Sharing mobile data'],
    28:['Requesting information','A second request','Uploading a file','Providing a service'],
    29:['Peer roles','A missing peer','Another copy','Peer permissions'],
    30:['Remote processing','Evidence of local processing','Working offline','Server workload'],
    32:['Receiving a bus frame','Bus termination','Signal direction','Station failure'],
    33:['Central failure','Lost link','Single desk fault','Alternate route'],
    34:['Total mesh links','Adding a node','Missing mesh link','Links after removal'],
    36:['Known destination','Connecting segments','Learning a port','Unknown destination'],
    37:['Connecting wireless clients','Joining Wi-Fi','Using a cable','Sending a frame'],
    38:['First hop','Choosing a route','End-to-end destination','Gateway failure'],
    40:['Electrical interference','Short cable runs','Link distance','Signals on a cable'],
    41:['Mobile devices','Shared bandwidth','Obstacles and signal strength','Channels and interference'],
    42:['Line of sight','Round trip time','Signal path length','Delay-sensitive applications'],
    44:['Busy channel','During transmission','Checking the medium','Shared access'],
    45:['Overlapping transmissions','Full-duplex links','Collision timing','A busy switch port'],
    46:['Reporting a collision','Waiting before a retry','Repeated collisions','Checking before a retry'],
    48:['IPv4 notation','IPv6 width','IPv4 storage','IPv6 notation'],
    49:['Reusing addresses','Address allocation','Provider assignment','Public reachability'],
    50:['Same subnet','Usable host addresses','Host identifier','Address conflict'],
    52:['Exclusive use','Private data on a shared service','Public access to a resource','Managing shared files'],
    53:['Short demand peaks','Usage and one-off fees','Storage allowance','Processing capacity'],
    54:['Access without a connection','Restoring an earlier version','Site failure','Backup timing'],
    56:['Accessing email','Local websites','Transferring files','Internet services'],
    57:['URL components','Cached records','Resource paths','After a lookup'],
    58:['Viewing options','Playback during download','Live delay','Remaining playback time'],
    60:['Named values','Grouping fields','Unique collections','References to records'],
    61:['File organisation','Finding a record','Hash collisions','Finding a free slot'],
    62:['Reading floating point','Normalising a mantissa','Range and precision','Exponent limits'],
    64:['Mailbox synchronisation','Sending email','File transfer','Sharing file pieces'],
    65:['Ports and applications','Routing IP packets','Local frame delivery','TCP/IP layer order'],
    66:['Reserved capacity','Sharing a link','Packet order','Changes of route'],
    68:['Load and store instructions','Register use','Pipeline timing','Handling interrupts'],
    69:['One instruction stream','Independent instruction streams','Guest operating systems','Virtual machine resources'],
    70:['Full adder outputs','JK flip-flops','Rewriting logic expressions','Karnaugh map groups'],
    72:['Process states','Round robin','Shortest remaining time','Shortest job first'],
    73:['Paging and segmentation','Handling page faults','Page replacement','Frequent page faults'],
    74:['Compiler stages','Checking syntax rules','Evaluating RPN','Optimising code'],
    76:['Sending a private message','Shared keys','Encryption terminology','Key distribution'],
    77:['Signing a message','Verifying a signature','Certificate checks','Identity and public keys'],
    78:['Protecting data in transit','Checking the server name','Session encryption','What TLS guarantees'],
    80:['Edge weights','Choosing the next vertex','Updating path costs','Comparing A* estimates'],
    81:['Learning from labels','Finding groups','Learning from rewards','Predicting a number'],
    82:['Weighted inputs','Hidden layers','Training with errors','Using a trained network'],
    84:['Constructor arguments','Setting instance attributes','Tracing separate objects','Tracing object references'],
    85:['Writing a getter','Calling a getter','Double underscores in Python','Printed and returned values'],
    86:['Setter range checks','Tracing setter calls','Validation and assignment','Testing boundary values'],
    88:['Identifying a predicate','Counting arguments','Writing a fact','Finding a variable'],
    89:['Facts and rules','Counting clauses','Identifying the rule head','Completing the rule body'],
    90:['Writing a goal','Order of matches','Testing rule conditions','Repeated variables in a goal'],
    92:['Loading a constant','Reading a memory location','Indexed addresses and offsets','Loading a table entry'],
    93:['Tracing the index register','Tracing ACC after a comparison','Tracing stores and subtraction','Tracing memory updates'],
    94:['Following a branch','Choosing a jump instruction','Updating a memory value','Counting instructions in a loop']
  };
  function choiceLabel(id,index){
    const op=choiceOperation(id,index);
    if(op!==undefined)return operations[id]?.[op];
  }
  const isProgramming=i=>i>=21&&i<24||exams[i-firstExam]?.examChapter>=19;
  const course=key=>courses.find(c=>c.key===(key||1));
  const labelFor=key=>course(key)?.label;
  function notesChapter(key,topic){
    if(Number.isInteger(topic)&&exams[topic-firstExam])return exams[topic-firstExam].examChapter;
    const current=Number.isInteger(topic)?courses.find(c=>topic>=c.first&&topic<c.end):course(key);
    if(!current)return 1;
    if(current.key===3){
      // The six A Level topic groups start with Chapter 13. The remaining
      // three are OOP, declarative programming and assembly in Chapter 20.
      const unit=(topic??current.first)-current.first;
      return unit<6?13+unit:20;
    }
    return current.key>=4?current.key-1:current.key;
  }
  const hashFor=key=>key===3?'#g12':'#chapter-'+(key>=4?key-1:key||1);
  const fromHash=hash=>courses.find(c=>hashFor(c.key)===hash)?.key;
  const displayOrder=courses.filter(c=>c.key!==3).concat(courses[2]);
  const sketches=[
    'M12 4h8v7h-8zM4 21h8v7H4zM20 21h8v7h-8zM16 11v5M8 21v-5h16v5',
    'M4 5h24v8H4zM4 19h24v8H4zM8 9h1M8 23h1M20 9h4M20 23h4',
    'M12 12h8v8h-8zM4 4h5v5H4zM23 4h5v5h-5zM4 23h5v5H4zM23 23h5v5h-5zM9 9l3 3M23 9l-3 3M23 23l-3-3M9 23l3-3',
    'M5 15h22v11H5zM9 15V7M23 15V7M10 21h1M15 21h1M20 21h2',
    'M4 12q12-11 24 0M8 17q8-8 16 0M12 22q4-4 8 0M15 26h2',
    'M3 10h8l-3-3M11 10l-3 3M29 22h-8l3-3M21 22l3 3M18 5l-6 12h8l-6 10',
    'M4 6h24v20H4zM4 12h24M8 9h1M13 9h1M8 19h3M15 19h3M22 19h2',
    'M9 25a6 6 0 1 1 0-12 8 8 0 0 1 15 2 5 5 0 0 1 0 10z',
    'M16 3a13 13 0 1 0 0 26 13 13 0 1 0 0-26M16 3q-12 13 0 26M16 3q12 13 0 26M4 16h24',
    'M5 6h22v20H5zM5 13h22M5 19h22M13 13v13',
    'M4 10h23l-5-5M28 22H5l5 5M5 15v2M13 15v2M21 15v2',
    'M7 7h18v18H7zM12 12h8v8h-8zM12 3v4M20 3v4M3 12h4M3 20h4M25 12h4M25 20h4M12 25v4M20 25v4',
    'M4 5h24v20H4zM4 11h24M9 16l3 3-3 3M16 22h6',
    'M6 13h20v14H6zM10 13V9a6 6 0 0 1 12 0v4M16 19v3',
    'M4 5h6v6H4zM4 21h6v6H4zM22 13h6v6h-6zM10 8l12 8-12 8',
    'M16 3 4 9v14l12 6 12-6V9zM4 9l12 6 12-6M16 15v14M10 6l12 6',
    'M11 4h10v7H11zM16 11v5M7 21v-5h18v5M3 21h8v7H3zM21 21h8v7h-8z',
    'M5 4h22v24H5zM10 10h4M18 10h4M10 16h4M18 16h4M10 22h4M18 22h4',
    'M4 9h24v13H4zM9 13v5m5-5v5m5-5v5m5-5v5M8 22v3m6-3v3m6-3v3m6-3v3',
    'M5 6h22v20H5zM9 10h14v7H9zM10 22h1m5 0h6',
    'M4 5h24v17H4zM16 22v5m-6 0h12M9 14h12l-4-4m4 4-4 4',
    'M10 27h12M16 27V15M11 11a5 5 0 1 1 10 0 5 5 0 1 1-10 0M4 8q-2 4 0 8M28 8q2 4 0 8',
    'M4 11h6M4 21h6M10 7h5a9 9 0 0 1 0 18h-5zM24 16h5',
    'M4 5h8v6H4zM4 21h8v6H4zM20 13h8v6h-8zM12 8h4v16h-4M16 16h4',
    'M7 7h18v18H7zM12 12h8v8h-8zM12 3v4m8-4v4m-8 18v4m8-4v4M3 12h4m-4 8h4m18-8h4m-4 8h4',
    'M5 10h22l-5-5m5 5-5 5M27 22H5l5 5m-5-5 5-5',
    'M7 13a10 10 0 1 1 2 11M6 6v8h8M16 10v6l4 3',
    'M4 5h24v22H4zM9 12l4 4-4 4M16 20h6',
    'M6 5h20v22H6zM11 11h10m-10 5h6m-6 5h10',
    'M4 8h24v16H4zM10 8v16m6-16v16m6-16v16M8 4h15l-3-3'
  ];
  const symbols=[12,13,9,17,16,11,27,26];
  for(const bank of window.G11Extension||[])
    for(const t of bank.topics)sketches.push(sketches[symbols[bank.key-6]]);
  exams.forEach(({examChapter:chapter},i)=>{
    const icon=chapter<13?course(examKeys[i]).first-6:chapter<19?chapter-4:chapter===19?16:12;
    sketches.push(sketches[icon]);
  });
  // Link cards to skills only when they practise the same distinction.
  const transfer=[
    [0,0,0,0],[1,0,2,2],[0,1,2,1],[0,1,2,0],[0,0,2,2],
    [0,1,2,1],[0,1,2,2],[0,1,1,2],[0,1,1,1],
    ...topics.slice(9,15).map(()=>[0,1,2,0]),
    [0,1,2,0], [0,1,2,1], [0,1,2,0], // Python, declarative, assembly
    ...added
  ].slice(0,topics.length);
  const links=new Map();
  transfer.forEach((row,i)=>row.forEach((skill,j)=>links.set(60+10*i+j,24+4*i+skill)));
  const skills=topics.flatMap((t,i)=>t.skills.map((_,j)=>24+4*i+j));
  function inChapter(state,i){
    if(i>=firstExam)return Number.isInteger(i)&&examKeys[i-firstExam]===(state.chapter||1);
    const c=course(state.chapter);
    return !!c&&i>=c.first&&i<c.end;
  }
  function roundLabel(ids){
    return courses.find(c=>ids.every(id=>inChapter({chapter:c.key},Number.isInteger(id)?Math.floor(id/4):0)))?.label||'Mixed topics';
  }

  function cycle(state,day,extra){
    const all=skills.filter(id=>inChapter(state,Math.floor(id/4)));
    const pool=all.filter(id=>id<firstExam*4);
    const points=all.filter(id=>id>=firstExam*4);
    const tries=id=>state.tries?.[id]||0;
    const shuffled=ids=>ids.map((_,i)=>ids[(day*5+i*(ids.length%7?7:1))%ids.length]);
    function withExam(legacy){
      if(!points.length)return legacy;
      // Use one new point after two familiar skills. Leave the complete
      // fallback pool available when a review has reserved a place.
      const start=day%points.length;
      const fresh=points.slice(start).concat(points.slice(0,start)).sort((a,b)=>tries(a)-tries(b));
      const result=[];
      let next=0;
      for(const id of legacy){
        result.push(id);
        if(result.length%3===2&&next<fresh.length)result.push(fresh[next++]);
      }
      return result.concat(fresh.slice(next));
    }
    if(state.chapter!==3)return withExam(extra?shuffled(pool):pool.sort((a,b)=>tries(a)-tries(b)||a-b));
    // Rank the two strands independently so earlier Paper 3 attempts never
    // crowd out programming (or vice versa). Scheduled reviews take priority
    // over this rotation in the host's daily planner.
    function rank(ids,first,units){
      if(extra)return shuffled(ids);
      const order=id=>(id%4)*units+((Math.floor(id/4)-first+day)%units);
      return ids.sort((a,b)=>tries(a)-tries(b)||order(a)-order(b));
    }
    const paper=rank(pool.filter(id=>id<84),15,6);
    const code=rank(pool.filter(id=>id>=84),21,3);
    if(!code.length)return withExam(paper);
    return withExam(code.flatMap((id,i)=>[paper[2*i],id,paper[2*i+1]]));
  }
  function mixG12(state,pool,day,due,skip){
    const {mix}=window.GuestRecall;
    if(!exams.length)return mix(state,pool,day,due,skip);
    // Global attempt counts would otherwise exhaust the smaller strand
    // first. Rank within each strand while retaining scheduled checks.
    let ids=due.slice();
    function include(match){
      if(ids.length>=3||ids.some(id=>Number.isInteger(id)&&match(id)))return;
      ids=mix(state,pool.filter(match),day,ids,skip).slice(0,ids.length+1);
    }
    include(id=>!isProgramming(Math.floor(id/4)));
    include(id=>isProgramming(Math.floor(id/4)));
    include(id=>id>=firstExam*4);
    return mix(state,pool,day,ids,skip);
  }
  function heading(host,state,{add,button,count,choose,lineIcon}){
    const current=state.chapter||1;
    const line=add(host,'div','course-line');
    add(line,'span','eyebrow','9618 Computer Science');
    const label=labelFor(current);
    const change=button(line,'chapter-select',label,open);
    change.setAttribute('aria-haspopup','dialog');
    change.setAttribute('aria-label','Choose course, currently '+label);
    add(host,'h1','',course(current).title);
    function open(){
      const dlg=add(document.body,'dialog','chapter-dialog');
      const top=add(dlg,'div','chapter-header');
      const title=add(top,'h2','','Choose course');
      title.id='chapter-heading';
      dlg.setAttribute('aria-labelledby',title.id);
      button(top,'exit','Cancel',()=>dlg.close());
      displayOrder.forEach(({key:n,title:name,label})=>{
        let completed=0,total=0;
        for(let i=0;i<6+topics.length;i++)if(inChapter({chapter:n},i)){
          completed+=count('passed',i);
          total+=i<6?4:topics[i-6].skills.length;
        }
        const b=button(dlg,'chapter-row','',()=>{
          dlg.close();
          if(current!==n)choose(n);
        });
        b.dataset.chapter=n;
        const copy=add(b,'span','');
        add(copy,'small','',n===3?'G12 · A Level':'G11 · '+label);
        add(copy,'strong','',n===3?'Paper 3 & programming':name);
        add(copy,'span','chapter-score',completed+' / '+total+' skills passed');
        if(n===current){
          b.setAttribute('aria-current','true');b.autofocus=true;
          lineIcon(add(b,'span','chapter-tick'),'check');
        }
      });
      add(dlg,'p','','Daily goals are shared. You can finish a round you’ve already started.');
      dlg.onclose=()=>dlg.remove();
      dlg.showModal();
    }
  }
  function choices(form,item,add){
    form.classList.add('network-form');
    const set=add(form,'fieldset','network-options');
    add(set,'legend','network-legend','Tick (✓) one box.');
    item.options.forEach((text,i)=>{
      const label=add(set,'label','network-choice');
      const input=add(label,'input');
      input.type='radio';input.name='network';input.value=String(i);
      const tag=add(label,'span','network-letter exam-tick');
      tag.setAttribute('aria-hidden','true');
      const option=add(label,'span','network-text',text);
      window.ExamLayout?.option(option,item.prompt);
    });
    return set;
  }
  function read(form,item){
    const selected=form.querySelector('input[name="network"]:checked');
    if(!selected||!item.options[selected.value])throw Error('Choose one answer.');
    return item.options[selected.value];
  }
  function showTrace(host,item,add){
    const trace=traces.get(item);
    if(!trace)return;
    const stack=trace.kind==='stack';
    const box=add(host,'div','adt-trace');
    function row(label,values){
      const line=add(box,'div','adt-trace-row');
      add(line,'span','adt-trace-label',label);
      values.forEach((value,i)=>{
        if(i)add(line,'span','adt-trace-next','→');
        add(line,'span','adt-trace-cell'+(value===item.answer?' is-answer':''),value);
      });
      if(!values.length)add(line,'span','adt-trace-empty','Empty');
    }
    row(stack?'Popped':'Dequeued',trace.removed);
    row(trace.remaining.length<2?(stack?'Stack':'Queue'):(stack?'Top → bottom':'Front → rear'),trace.remaining);
  }
  function picked(host,item,answer,{add,terms,label='Your answer'}){
    const index=item.options?.indexOf(answer)??-1;
    if(index<0||answer===item.answer)return;
    add(host,'small','network-picked',label);
    const value=add(host,'p','network-miss',answer);
    window.ExamLayout?.option(value,item.prompt);
    const reason=item.tips?.[index];
    if(reason)terms(add(host,'p','network-tip'),reason);
  }
  function explain(host,item,answer,right,used,{add,button,terms,reviewOnly=false}){
    host.classList.add('network-feedback');
    if(!right&&item.check)host.classList.add('repair-feedback');
    add(host,'small','network-key',right?(used?'Correct with a hint':'Correct'):'Correct answer');
    const correct=add(host,'strong','network-answer fb-answer',item.answer);
    window.ExamLayout?.option(correct,item.prompt);
    terms(add(host,'p','network-why fb-why'),item.explanation);
    showTrace(host,item,add);
    if(!right&&answer!==undefined)picked(host,item,answer,{add,terms});
    if(!right&&item.check&&!reviewOnly)window.RepairCoach.step(host,item.check,{add,button,terms});
  }
  return Object.freeze({topics,sketches,links,skills,course,inChapter,cycle,mixG12,heading,choices,read,explain,picked,labelFor,hashFor,fromHash,roundLabel,notesChapter,examSkills,variantCount,choiceOperation,choiceLabel,programmingOperation,isProgramming,traceKind});
})(/*NETWORK_TOPICS*/[]);
