'use strict';

// The bundle contains fingerprints and editorial wording, not the original pack.
// Validate the teacher's file AND every published subset against the same
// revision. Review notes never enter a flashcard or a network request.
window.PaperCardPack=(({commit,digests,exam:edits={}})=>{
  const fields=['id','topic','front','back'];
  const ids=Object.freeze(Object.keys(digests));
  const object=o=>o!==null&&typeof o==='object'&&!Array.isArray(o);
  const exact=(o,keys)=>object(o)&&Object.keys(o).length===keys.length&&keys.every(k=>Object.hasOwn(o,k));
  const fail=()=>{throw Object.assign(Error('Use the original Paper 3 PR #1 file for this revision.'),{code:'invalid'});};
  function read(text,keys){
    if(typeof text!=='string'||text.length>2400000)fail();
    let file;
    try{file=JSON.parse(text.replace(/^\uFEFF/,''));}catch{fail();}
    if(!exact(file,keys)||file.commit!==commit)fail();
    return file;
  }
  async function verify(card){
    const bytes=new TextEncoder().encode(JSON.stringify(fields.map(k=>card[k])));
    const hash=await crypto.subtle.digest('SHA-256',bytes);
    if(btoa(String.fromCharCode(...new Uint8Array(hash)))!==digests[card.id])fail();
  }
  async function validate(cards){
    if(!Array.isArray(cards)||cards.length>ids.length)fail();
    const seen=new Set(),copy=[];
    for(const c of cards){
      if(!exact(c,fields)||!fields.every(k=>typeof c[k]==='string'&&c[k].length>0&&c[k].length<=3000)
        ||!Object.hasOwn(digests,c.id)||seen.has(c.id))fail();
      seen.add(c.id);
      const {id,topic,front,back}=c;
      copy.push(Object.freeze({id,topic,front,back}));
    }
    if(copy.length&&!globalThis.crypto?.subtle)throw Error('Open the secure class website to verify cards.');
    await Promise.all(copy.map(verify));
    return copy;
  }
  async function load(text){
    const file=read(text,['commit','cards']);
    if(!Array.isArray(file.cards)||file.cards.length!==ids.length)fail();
    const cards=await validate(file.cards);
    cards.sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0);
    return {commit,cards};
  }
  function restore(text){
    const file=read(text,['format','commit','entries']);
    if(file.format!==1||!object(file.entries))fail();
    const results=new Map();
    for(const [id,row] of Object.entries(file.entries)){
      if(!Object.hasOwn(digests,id)||!exact(row,['decision','note'])||!['','accept','edit','skip'].includes(row.decision)
          ||typeof row.note!=='string'||row.note.length>900)fail();
      results.set(id,{decision:row.decision,note:row.note});
    }
    return results;
  }
  function exportReview(map){
    const text=JSON.stringify({format:1,commit,entries:Object.fromEntries(map)},null,2);
    // Only produce files readable by both review interfaces.
    restore(text);
    return text;
  }
  // The original worked examples put both the givens and the solution on
  // the back. Separate them only after the teacher or class has loaded a
  // verified card. Keep the examples' data and results out of the bundle.
  function worked(card){
    if(!card.front.endsWith(' · Worked example'))return card;
    const lines=card.back.split('\n');
    const show=(front,...points)=>({id:card.id,topic:card.topic,front,
      back:points.join('\n'),source:'Worked example from the original card'});
    switch(card.id){
      case 'p3-13-28':{
        const [sets,result]=lines[0].split('. ');
        return show(sets+'\nFind the union, the intersection and the difference A − B.',result);
      }
      case 'p3-13-37':{
        const [first,second,third]=lines[0].split(/; (?=a Car)|\. (?=Circle)/);
        const cases=[first,second.replace(/^a /,'A '),third.split('. A private')[0]];
        return show('Name the object-oriented concept illustrated in each case.\n'+
          cases.map(s=>s.split(' (')[0]+'.').join('\n'),...cases);
      }
      case 'p3-13-63':{
        const [hash,rest]=lines[0].split(' maps ');
        const [keys]=rest.split(' to slot ');
        return show('Insert keys '+keys+' in that order into an empty file. Use '+hash+' and linear probing.\n'+
          'Explain the collision and how to find the second record later.',lines[0]);
      }
      case 'p3-13-83':{
        const [format,examples]=lines[0].split(': ');
        const values=examples.match(/[01]+ [01]+/g);
        return show(format+', both in two’s complement, the binary point follows the mantissa sign bit.\n'+
          values.join('\n')+'\nConvert each value to denary. Normalise the last value.',
          examples.replace(/\. (?=[01])/g,'.\n'),'Normalised value · '+values[0]);
      }
      case 'p3-13-97':{
        const [large,small,precision]=lines[0].split('. ');
        const [limit,multiply]=large.split(' can overflow')[0].split(', ');
        const [minimum,divide]=small.split(' can underflow')[0].split(', ');
        return show('Identify the type of error in each case.\n'+limit.slice(3).replace(/^a /,'A ')+'. Try '+multiply+'.\n'+
          minimum.slice(3).replace(/^its /,'Its ')+'. Try '+divide+'.\nA fractional low-order bit is discarded.',
          ...[large,small].map(s=>s.split(', ')[1].replace(/^./,c=>c.toUpperCase())+'.'),precision);
      }
      case 'p3-14-06':
        return show('A browser uses HTTP. The computer switches from Ethernet to Wi-Fi.\n'+
          'Explain why the browser can keep using HTTP.',lines[0]);
      case 'p3-14-21':
        return show('Two browser connections use the same host IP address.\n'+
          'How are they distinguished? Does the same Ethernet frame cross every link?',
          lines[0].split('. ')[0]+'.','An '+lines[0].split('; an ')[1]);
      case 'p3-14-33':{
        const [seed,sharing]=lines[1].split('. Peer X receives ');
        return show('A user wants to synchronise email across a phone and laptop. Which protocol suits this and why?\n'+
          seed+'. Peer X receives '+sharing.split(' and can')[0]+'. Can X share it now? When does X become a seed?',
          lines[0].split('. ')[1],'Peer X receives '+sharing);
      }
      case 'p3-14-53':
        return show('Compare an intermittent email transfer with a circuit-switched call.\n'+
          'How does each use network capacity? Give two challenges for packet-based voice.',lines[0]);
      case 'p3-15-06':
        return show('Two values are in memory. Their sum must be stored in memory.\n'+
          'Describe the steps on a load/store RISC processor. How might a CISC instruction differ?',lines[0]);
      case 'p3-15-15':{
        const [cycles,branch]=lines[0].split('. ');
        return show(cycles.split(' take ')[0]+'. Each stage takes one clock cycle.\n'+
          'Compare the cycle counts with and without pipelining. How can a branch delay completion?',
          cycles+'.',branch+'.');
      }
      case 'p3-15-34':
        return show('Compare adjusting image brightness with forecasting the weather.\n'+
          'How could each task be divided between processors? What limits the speed-up for the forecast?',
          lines[0]);
      case 'p3-15-41':
        return show('One host runs '+lines[1].split(' with ')[0].replace('Running ','')+'.\n'+
          'Which machines are affected by too little host RAM, a crash in one guest or a host power failure?',lines[1]);
      case 'p3-15-50':{
        const [heading,outputs]=lines[0].split(': ');
        return show(heading+'\nC is the carry input. List the two outputs for every input combination in ascending binary order.',
          ...outputs.split('. ')[0].split('; '));
      }
      case 'p3-15-58':{
        const [sr,jk]=lines[0].split('. JK with ');
        const inputs=sr.match(/S=\d,R=\d|00/g).map(s=>s.replace(/[^\d]/g,''));
        return show('Trace Q for a NOR SR latch. Apply these (S,R) pairs in order.\n'+inputs.join(' → ')+
          '\nFor a JK flip-flop with '+jk.split(' alternates')[0]+', what happens on each active clock edge?',
          sr+'.','JK with '+jk);
      }
      case 'p3-15-70':{
        const [given,reason]=lines[0].split(', ');
        return show(given.replace(/^If the /,'The ')+'. All other cells contain zeros.\nWhich term does the group give? Explain why.',
          reason.split('. ')[0]+'.');
      }
      case 'p3-15-74':{
        // Use the two-half-adder notation from the accompanying construction (15-72).
        const inputs=lines.slice(1,3).map(line=>line.split(':')[0].slice(4).replace(/[^\d]/g,''));
        return show('Two half adders give (sum, carry). A and B give (P, C1). P and Cin give (Sum, C2). Carry is C1 OR C2.\n'+
          'For inputs (A,B,Cin) '+inputs.join(' and ')+', find P, C1, C2, Sum and Carry.',
          lines[1],lines[2]);
      }
      case 'p3-15-77':
        return show('A cross-coupled NOR latch has R at the upper gate (Q) and S at the lower gate.\n'+
          'Explain how feedback holds Q after a pulse on S or R, with the other input held low.',lines[0],lines[1]);
      case 'p3-15-80':
        return show(lines[0].replace(/\.$/,'')+'\nSimplify F using Boolean algebra. Show your working and name the laws used.',
          ...lines.slice(1,5));
      case 'p3-16-04':
        return show('A user saves a document. A print process is waiting for a printer and a calculation is ready to run.\n'+
          'How does the OS hide storage details and keep the CPU busy?',lines[0].split('. ')[0]+'.',
          'The '+lines[1].split(', the ')[1].split('. ')[0]+'.');
      case 'p3-16-09':{
        const events=lines.slice(1).map(s=>s.split(': '));
        return show(lines[0]+'\nGive the process state after each event.\n'+events.map(e=>e[0]).join('\n'),
          ...events.map(([event,change])=>event+' → '+change));
      }
      case 'p3-16-13':{
        const [given,...points]=lines[0].split('. ');
        return show(given+'.\nCompare the response under pre-emptive and non-pre-emptive scheduling. '+
          'What is the cost of switching too often?',points.join('. '),lines[1].split('. ')[0]+'.');
      }
      case 'p3-16-17':
        return show(lines[0].replace('ties use arrival order','use the listed order for simultaneous arrivals')+
          '\nFor FCFS and non-pre-emptive SJF, give the schedule and mean waiting time.',lines[1],lines[2]);
      case 'p3-16-22':
        return show(lines[0]+'\n'+lines[2]+'\nFor each example, give the CPU schedule. Ignore switching overhead.',
          'SRT · '+lines[1],'Round robin · '+lines[3]);
      case 'p3-16-26':
        return show('A timer interrupt ends the time slice of unfinished process A. Process B is next.\n'+
          'Trace the switch to B. How does a disk completion interrupt affect a process waiting for that I/O?',
          lines[0].split(': ')[1].replace(/^enter/,'Enter'),lines[1].split('; ').slice(0,2).join('; ')+'.');
      case 'p3-16-30':{
        const [address,steps]=lines[0].split(' gives ');
        return show(address+'. The required page is '+lines[1].split(' is ')[1]+
          '\nUsing zero-based addresses, find the page number, byte offset and physical address.',
          'Page calculation · '+steps,lines[2]);
      }
      case 'p3-16-35':
        return show(lines[0]+'\nFor FIFO and LRU, count the page faults and identify each page evicted.',
          lines[1],lines[2]);
      case 'p3-16-40':{
        const addresses=lines[1].match(/\(\d+,\d+\)/g);
        return show(lines[0].split(';')[0]+'.\nTranslate '+addresses.join(' and ')+
          ' to physical addresses, or explain why an address is invalid.',
          lines[0].split('; ')[1].replace(/^valid/,'Valid'),lines[1]);
      }
      case 'p3-16-45':
        return show('A student repeatedly changes one calculation and runs the program. Later they distribute it to compatible machines.\n'+
          'Explain one benefit of interpreting during development and compiling for distribution.',
          'Development · '+lines[0].split('; ')[1],lines[1]);
      case 'p3-16-49':
        return show(lines[0]+'\nList each lexeme and give its token category.',lines[1],lines[2]);
      case 'p3-16-53':{
        const errors=lines.slice(1);
        const code=errors.map(s=>s.split(/ is syntactically| may have| can be/)[0]);
        return show('All variables are numeric. The + operator requires numbers. Area should hold a rectangle’s area.\n'+
          'Classify each error as syntax, type or logic. Explain why.\n'+code.join('\n'),
          'Syntax · '+errors[0].split(': ')[1],'Type · '+errors[1].split(' but ')[1],
          'Logic · '+errors[2].split(' when ')[1]);
      }
      case 'p3-16-57':
        return show(lines[0]+'\nWrite intermediate code using temporary variables. Preserve operator precedence.',
          ...lines.slice(1,5));
      case 'p3-16-63':{
        const examples=lines.slice(4);
        return show(lines.slice(0,4).join('\n')+'\nWhich identifiers are valid? Explain each choice.\n'+
          examples.map(line=>line.split(' ')[0]).join(', '),...examples);
      }
      case 'p3-16-68':
        return show(lines[0].split('. ')[0]+'.\nWrite the BNF rules for <identifier> using <letter> and <digit>.',
          ...lines.slice(2,5));
      case 'p3-16-72':{
        const pairs=lines.slice(0,3).map(line=>line.split(' → '));
        return show('Convert each expression to reverse Polish notation.\n'+pairs.map(p=>p[0]).join('\n'),
          ...pairs.map(p=>p[1]));
      }
      case 'p3-16-76':
        return show(lines[0].replace(/\.$/,'')+'\nStart with an empty stack. Show the stack from bottom to top after each token.',
          ...lines.slice(6));
      case 'p3-16-80':
        return show(lines[0].replace('Use the SRT example: ','')+
          '\nAssume no I/O. Calculate turnaround and waiting times for each process.',lines[1]);
      case 'p3-16-84':
        return show(lines[0].split(';')[0]+' to reverse Polish notation.\nShow the operator stack after each token.',
          ...lines.slice(1,7));
      case 'p3-17-04':
        return show(lines[0].split('. ')[0]+'.\nWhat does this protect if C is intercepted? '+
          'Which two checks still need a signature or an authenticated protocol?',lines[0].split('. ')[1],lines[1]);
      case 'p3-17-08':{
        const [given,pairs]=lines[2].split(', the pairs are ');
        return show('There are '+given.slice(4)+'.\n'+
          'Label the users alphabetically. List the pairs and count the keys.',
          'The pairs are '+pairs);
      }
      case 'p3-17-12':
        return show(lines[0]+' '+lines[1].slice(3)+'\n'+
          'In the simplified asymmetric model, which key must Alice authenticate and use? How does O recover the report?',
          ...lines.slice(2,5).map(s=>s.slice(3)));
      case 'p3-17-16':
        return show('Organisation O has a public key PubO and a private key PrivO.\n'+
          'Name the keys and operations for a private report sent to O and a signed public announcement from O.',
          lines[0],lines[1],lines[2]);
      case 'p3-17-21':
        return show(lines[0]+'\nAlice’s private key is PrivA. Show how she creates a digital signature using a digest and list what she sends.',
          ...lines.slice(1,4));
      case 'p3-17-25':
        return show('Alice signs M and encrypts the message and signature with Bob’s public key. Bob has Alice’s authenticated public key.\n'+
          'Which keys does Bob use and in what order? How does he detect a change to M?',lines[1],lines[2]);
      case 'p3-17-29':
        return show('Organisation O has generated PubO and PrivO and needs a digital certificate.\n'+
          'What does O send to the certificate authority? What does the authority check, include and sign?',lines[0],lines[1]);
      case 'p3-17-35':{
        const [host,other]=lines[0].match(/\w+\.example/g);
        return show('A client requests '+host+'.\nExplain why a genuine certificate for '+other+
          ' fails. Give two reasons a certificate for '+host+' could also fail.',lines[0].split('. ')[1],lines[1]);
      }
      case 'p3-17-40':
        return show('A shopper enters an address and payment details on a website.\nWhat protection does TLS provide in transit? '+
          'Distinguish the roles of the handshake and record protocols.',lines[0].split('. ')[1],lines[1]);
      case 'p3-17-45':
        return show('A browser connects to a server using TLS.\n'+
          'Outline the main steps from the first request to protected application data. Include the certificate check.',
          lines[0]);
      case 'p3-17-49':{
        // Keep the decision column off the front. The result here is sifted, not a final secret key.
        const rows=lines.filter(s=>/^\| \d+ \|/.test(s)).map(s=>s.split('|').map(v=>v.trim()));
        return show(lines[0].split('. ')[0]+'. Number the positions from 1.\n'+
          'Sent bits · '+rows.map(r=>r[2].split(' / ')[0]).join(' ')+'\n'+
          'Sender bases · '+rows.map(r=>r[2].split(' / ')[1]).join(' ')+'\n'+
          'Receiver bases · '+rows.map(r=>r[3]).join(' ')+'\nWhich positions and sifted bits remain?',
          'Positions · '+rows.filter(r=>r[4].startsWith('Yes')).map(r=>r[1]).join(', '),
          'Sifted bits · '+lines[1].split(' are ')[1].split('.')[0],lines[0].split('. ')[1]);
      }
      case 'p3-17-57':
        return show(lines[0].replace(/^.*: public/,'Textbook example · Public')+
          '\nFor each private exponent k, find g^k MOD p, then (received value)^k MOD p.',lines[1],lines[2],lines[3]);
      default:return card;
    }
  }
  // Render a checked card without changing the four signed-off fields. The
  // teacher's publication, withdrawal, import and progress use the original ID.
  function exam(card){
    if(!Object.hasOwn(edits,card.id))return worked(card);
    const {source,front=card.front,back=card.back,suffix}=edits[card.id];
    return {id:card.id,topic:card.topic,front,back:suffix?back+'\n'+suffix:back,source};
  }
  // Credit this collection in both interfaces, outside the card and review data.
  const author='Zhao Jiachen';
  return Object.freeze({author,ids,commit,load,validate,restore,exportReview,exam});
})(/*PAPER_CARD_MANIFEST*/null);
