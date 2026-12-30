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
      case 'p3-15-15':{
        const [cycles,branch]=lines[0].split('. ');
        return show(cycles.split(' take ')[0]+'. Each stage takes one clock cycle.\n'+
          'Compare the cycle counts with and without pipelining. How can a branch delay completion?',
          cycles+'.',branch+'.');
      }
      case 'p3-15-50':{
        const [heading,outputs]=lines[0].split(': ');
        return show(heading+'\nC is the carry input. List the two outputs for every input combination in ascending binary order.',
          ...outputs.split('. ')[0].split('; '));
      }
      case 'p3-15-70':{
        const [given,reason]=lines[0].split(', ');
        return show(given.replace(/^If the /,'The ')+'. All other cells contain zeros.\nWhich term does the group give? Explain why.',
          reason.split('. ')[0]+'.');
      }
      case 'p3-15-80':
        return show(lines[0].replace(/\.$/,'')+'\nSimplify F using Boolean algebra. Show your working and name the laws used.',
          ...lines.slice(1,5));
      case 'p3-16-09':{
        const events=lines.slice(1).map(s=>s.split(': '));
        return show(lines[0]+'\nGive the process state after each event.\n'+events.map(e=>e[0]).join('\n'),
          ...events.map(([event,change])=>event+' → '+change));
      }
      case 'p3-16-17':
        return show(lines[0].replace('ties use arrival order','use the listed order for simultaneous arrivals')+
          '\nFor FCFS and non-pre-emptive SJF, give the schedule and mean waiting time.',lines[1],lines[2]);
      case 'p3-16-22':
        return show(lines[0]+'\n'+lines[2]+'\nFor each example, give the CPU schedule. Ignore switching overhead.',
          'SRT · '+lines[1],'Round robin · '+lines[3]);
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
      case 'p3-16-49':
        return show(lines[0]+'\nList each lexeme and give its token category.',lines[1],lines[2]);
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
