'use strict';

// Teacher-only question generators. A saved v1 ID always denotes the same
// recipe. New wording or arithmetic needs a new ID to preserve past checks.
window.WeeklyVariants=(()=>{
  const W=window.Weekly;
  const bank=window.WeeklyBank,examples=bank.examples;
  // These are possible interpretations of an entire final answer. Keep
  // them on the teacher side. Free prose and partial traces stay unlabelled.
  const card=(prompt,answer,why,patterns=[])=>({prompt,answer,why,patterns});
  const pattern=(value,skill,observation,ask)=>({value,skill,observation,ask});
  function clue(item,answer){
    if(!item?.variant||!item.answer||typeof answer!=='string'||!answer.trim())return null;
    const clean=s=>s.trim().replace(/\.$/,'').replace(/->/g,'→')
      .replace(/\s*([,()→])\s*/g,'$1').replace(/\s+/g,' ').toLowerCase();
    let input=clean(answer).replace(/^−/,'-');
    const number=item.answer.match(/^\d+ (bits|bytes|KiB|seconds)$/);
    if(number){
      const parts=input.match(/^(\d+|\d{1,3}(?:,\d{3})+)(?:\.(\d+))? *(bits?|bytes?|kib|seconds?|s)?$/);
      if(!parts||parts[3]&&(parts[3]==='s'?'second':parts[3].replace(/s$/,''))!==number[1].toLowerCase().replace(/s$/,''))return null;
      const decimal=(parts[2]||'').replace(/0+$/,'');
      input=parts[1].replaceAll(',','').replace(/^0+(?=\d)/,'')+(decimal?'.'+decimal:'');
      if(input===item.answer.split(' ')[0])return null;
    }else if(input===clean(item.answer))return null;
    const matches=item.patterns.filter(p=>clean(String(p.value))===input);
    if(matches.length!==1)return null;
    const {skill,observation,ask}=matches[0];
    return {skill,observation,ask};
  }
  const range=(seed,min,count)=>min+seed%count;
  // Variation comes from the immutable receipt, never the learner's writing,
  // identity, language, AI declaration, score, or mutable roster position.
  function seed(s,v,q){
    let n=0;
    for(const ch of [s.course,W.key(s),v.version,q,v.received].join('/')){
      n=(n*131+ch.charCodeAt(0))%1000000007;
    }
    return n;
  }
  const width=(n,late)=>8*range(n,late?13:4,8);
  function bitmap(n,late,convert){
    const w=width(n,late),h=range(Math.floor(n/8),17,18),d=[2,4,6][Math.floor(n/144)%3];
    const count=late?2:1,pixels=count*w*h,bits=pixels*d;
    const start=late?'A game stores two icons. Each icon is '+w+' pixels wide and '+h+' pixels high.':
      'A camera stores one image, '+w+' pixels wide and '+h+' pixels high.';
    const unit=convert?'bytes':'bits';
    const prompt=start+' The colour depth is '+d+' bits per pixel. Calculate the total size of the pixel data in '+
      unit+'. Show your working. Ignore metadata, padding and compression.';
    const answer=(convert?bits/8:bits)+' '+unit;
    const why=(late?'2 × ':'')+w+' × '+h+' = '+pixels+' pixels. '+pixels+' × '+d+' = '+bits+' bits.'+
      (convert?' Divide by 8 because each byte contains 8 bits.':' Apply the colour depth to every pixel.');
    const patterns=[
      pattern(pixels,'pixels1','This is the number of pixels.','How many bits does each pixel need?')
    ];
    if(convert)patterns.push(
      pattern(bits,'bits1','This is the size in bits.','How many bits are there in one byte?'),
      pattern(pixels/8,'pixels1','This matches the pixel count divided by 8.','Where did you use the colour depth?'));
    else patterns.push(pattern(bits/8,'bits1','This is the size in bytes.','Which unit does the question ask for?'));
    if(late)patterns.push(pattern(convert?bits/16:bits/2,'pixels1','This is the size of one icon.','How many icons are stored?'));
    return card(prompt,answer,why,patterns);
  }
  function fifo(n,late){
    const letters='ABCDEFGHJKLMNPQRSTUVWXYZ';
    const start=n%letters.length;
    const [a,b,c,d,e,f]=(letters+letters).slice(start,start+6);
    const initial=late?[a,b,c,d]:[a,b,c];
    const events=late?[null,e,null,null,f]:[d,null,e,null];
    const waiting=initial.slice(),removed=[];
    for(const x of events)if(x===null)removed.push(waiting.shift());else waiting.push(x);
    const prompt=(late?'Packets arrive at a router.':'Print jobs enter a printer queue.')+
      ' The queue is '+initial.join(', ')+' from front to rear.\n'+
      events.map(x=>x===null?'Remove one item':'Add '+x).join('\n')+
      '\nList the items removed in order. Give the final queue from front to rear.';
    const stack=initial.slice(),popped=[];
    for(const x of events)if(x===null)popped.push(stack.pop());else stack.push(x);
    const trace=(out,left)=>'Removed '+out.join(', ')+'. Final queue '+left.join(', ')+'.';
    return card(prompt,trace(removed,waiting),'Add at the rear. Each removal takes the item at the front.',[
      pattern(trace(popped,stack),'fifo1','This order matches removing from the rear.','Which job or packet entered first?')]);
  }
  function log(n,late,boundary){
    const pages=range(n,late?75:30,35),old=range(Math.floor(n/35),5,20);
    const inputs=boundary?(late?[0,pages+1]:[pages,-1]):(late?[old-2,-1]:[pages+1]);
    const prompt='A reading log has '+pages+' pages. Its bookmark is at page '+old+
      '. set_page(p) accepts integers from 0 to '+pages+' inclusive. It returns True and saves an accepted page.'+
      ' Otherwise it returns False and keeps the bookmark.\n'+
      inputs.map(x=>'set_page('+x+')').join('\n')+
      '\nGive the return value and the bookmark after '+(inputs.length===1?'the call.':'each call, in order.');
    let saved=old;
    const result=inputs.map(x=>{
      const ok=x>=0&&x<=pages;
      if(ok)saved=x;
      return (ok?'True':'False')+', '+saved;
    });
    const wrong=result.slice();
    wrong[wrong.length-1]='False, '+inputs.at(-1);
    const patterns=[pattern(wrong.join(' → '),'keep1','The return value is False, but the bookmark moved to the rejected page.',
      'Which assignment runs when the page is outside the range?')];
    if(boundary)patterns.push(pattern('False, '+old+' → False, '+old,'limits1',
      'Both requests were rejected, including the endpoint.','Does the allowed range include '+inputs[0]+'?'));
    if(late)patterns.push(pattern(result[0]+' → False, '+old,'keep1',
      'The last value is the original bookmark.','What was the bookmark just before the failed call?'));
    return card(prompt,result.join(' → '),boundary?
      'Both endpoints are valid. Check the bounds before assigning the new page.':
      'A rejected update leaves the last valid bookmark unchanged.',patterns);
  }
  function counter(n,late,separate){
    const a=range(n,late?11:2,8),b=range(Math.floor(n/8),3,6),c=range(Math.floor(n/48),2,7);
    const calls=separate?(late?[['B',b],['A',a],['B',c]]:[['A',a],['B',b],['A',c]]):
      (late?[['A',a],['A',b],['A',c]]:[['A',a],['A',b]]);
    const state={A:0,B:0};
    const trace=calls.map(([o,x])=>{state[o]+=x;return separate?'('+state.A+', '+state.B+')':state.A;});
    const last={A:0,B:0};let total=0;
    const replace=calls.map(([o,x])=>{last[o]=x;return separate?'('+last.A+', '+last.B+')':x;});
    const patterns=[pattern(replace.join(' → '),'add1','The latest input replaced the previous value.',
      'What value was in the object before its last call?')];
    if(separate)patterns.push(pattern(calls.map(([,x])=>{total+=x;return '('+total+', '+total+')';}).join(' → '),
      'objects1','Both objects changed after every call.','Which object is on the left of the dot?'));
    return card((separate?'A and B are separate Counter objects. Both start at 0.':'Counter A starts at 0.')+
      ' The method add(n) increases the value of the object by n.\n'+calls.map(([o,x])=>o+'.add('+x+')').join('\n')+
      (separate?'\nGive (A, B) after each call.':'\nGive the value of A after each call.'),
      trace.join(' → '),separate?'Only the object on the left of the dot changes.':'Add n to the previous value each time.',patterns);
  }
  function generate(focus,s,v,q,stage){
    if(!W.focusOK(s.course,focus)||!['day2','day7'].includes(stage))throw Error('Invalid follow-up.');
    const late=stage==='day7',n=seed(s,v,q);
    switch(focus){
      case 'kib1':{
        const size=range(n,late?5:26,late?15:17),count=late?3:1;
        const prompt=(late?'A recorder saves three files of '+size*1024+' bytes each.':'A text file contains '+size*1024+' bytes.')+
          ' Calculate the total size in KiB. Show your working.';
        const patterns=[pattern(count*size*1024/1000,'kib1','This matches division by 1000.','How many bytes are in one KiB?')];
        if(late)patterns.push(pattern(size,'kib1','This is the size of one file.','How many copies must be included?'));
        return card(prompt,count*size+' KiB',(late?'3 × ':'')+size*1024+' ÷ 1024 = '+count*size+' KiB. One KiB is 1024 bytes.',patterns);
      }
      case 'bits1':return bitmap(n,late,true);
      case 'pixels1':return bitmap(n,late,false);
      case 'fifo1':return fifo(n,late);
      case 'keep1':return log(n,late,false);
      case 'limits1':return log(n,late,true);
      case 'objects1':return counter(n,late,true);
      case 'add1':return counter(n,late,false);
      default:return bank.generate(focus,n,late);
    }
  }

  // A topic suggestion requires the entire original prompt to match.
  // A possible explanation helps choose a question. It never alters a mark.
  function suggest(s,v,q){
    const focus=bank.match(s,q),answer=v.answers[q].trim();
    if(!focus)return {focus:window.WeeklyCodeBank?.match(s,q)?.focus||'',reason:''};
    if(focus==='kib1'&&/^7\.1680*(?:\s*KiB)?$/.test(answer))
      return {focus:'kib1',reason:'7.168 matches division by 1000. Ask how many bytes make one KiB.'};
    if(focus==='bits1'&&/^(?:12800|12,800)(?:\s*bytes?)?$/.test(answer))
      return {focus:'bits1',reason:'12,800 matches the bit count. Ask how to express it in bytes.'};
    if(focus==='bits1'&&/^(?:3200|3,200|400)(?:\s*bytes?)?$/.test(answer))
      return {focus:'pixels1',reason:'Check whether the learner included the colour depth of each pixel.'};
    const item=bank.get(s.course,focus);
    if(item.patterns){
      const found=clue({...item,variant:focus},answer);
      if(found)return {focus,reason:found.observation+' '+found.ask};
    }
    return {focus,reason:''};
  }
  function options(s,q){
    const key=bank.match(s,q),labels=W.focuses[s.course];
    if(!key)return labels;
    const related={bits1:['bits1','pixels1'],keep1:['keep1','limits1'],objects1:['objects1','add1']};
    return Object.fromEntries((related[key]||[key]).map(id=>[id,labels[id]]));
  }
  function choose(s,v,cards){
    const old=Object.values(v.checks)[0];
    if(old)return old.question;
    const pool=cards.flatMap((c,i)=>c?[i]:[]);
    if(v.feedback){
      const ratio=i=>v.feedback.marks[i]/s.maxima[i];
      const low=Math.min(...pool.map(ratio));
      if(low<1)return pool.find(i=>ratio(i)===low);
    }
    return pool.find(i=>suggest(s,v,i).reason)??pool[seed(s,v,0)%pool.length];
  }
  // A saved check owns its prompt. Later changes to the teacher's next
  // focus must never rewrite the question that was actually administered.
  function planned(v,q,stage){
    const checked=v.checks[stage];
    if(checked)return checked.variant||'';
    const prior=stage==='day7'?['day2','now']:stage==='day2'?['now']:[];
    for(const key of prior){
      const c=v.checks[key];
      if(!c||c.question!==q||c.outcome==='unchecked')continue;
      return c.outcome==='support'?c.focus||'':c.variant||'';
    }
    return '';
  }
  function prompt(s,v,q,stage,cards){
    const variant=planned(v,q,stage);
    if(variant)return {...generate(variant,s,v,q,stage),variant};
    const i=Object.keys(W.stages).indexOf(stage);
    const [text,...guide]=cards[q].split('\n')[i].split('|');
    return {prompt:text.trim(),answer:'',why:guide.join('|').trim(),variant:''};
  }
  // Eligibility starts at submission. A matched result also needs the
  // full interval since the classroom observation, even if it happened late.
  // A Day 2 check can set a new target for Day 7. The interval still
  // starts in class, even when the question or the skill has changed.
  function matched(v,stage,source='now'){
    const {now}=v.checks,later=v.checks[stage],target=v.checks[source];
    return ['day2','day7'].includes(stage)&&['shown','support'].includes(now?.outcome)&&
      (source==='now'||(source==='day2'&&stage==='day7'&&target?.outcome==='support'))&&
      !!later&&later.outcome!=='unchecked'&&target.question===later.question&&
      (target.focus||'')===(later.variant||'')&&
      Date.parse(later.first||later.received)-Date.parse(now.received)>=W.stages[stage]*86400000;
  }
  const comparable=(v,stage)=>v.checks.now?.outcome==='support'&&matched(v,stage);
  return Object.freeze({examples,generate,clue,suggest,options,choose,planned,prompt,matched,comparable});
})();
