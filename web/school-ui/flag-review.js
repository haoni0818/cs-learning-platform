'use strict';
// Review has no submission, XP or check-in path. Only a deliberate unflag
// changes the account. Notes survive closing the dialog in this page only.
window.FlagReview=(()=>{
  const notes=new Map(),seen=new Map();
  let active=null,flags=null,ordinal=0;
  const add=(parent,tag,css='',value)=>{
    const n=document.createElement(tag);
    if(css)n.className=css;
    if(value!=null)n.textContent=value;
    parent.append(n);
    return n;
  };
  const box=(p,c)=>add(p,'div',c);
  function button(p,css,title,fn){
    const n=add(p,'button',css,title);n.type='button';n.onclick=fn;return n;
  }
  function icon(p,key){add(p,'i','ti ti-'+key).setAttribute('aria-hidden','true');}
  function focus(n){n.tabIndex=-1;n.focus({preventScroll:true});}
  function bookLabel(){
    const entry=document.querySelector('.fr-book');
    if(!entry)return;
    entry.hidden=!flags?.size;
    if(entry.hidden)return;
    const count=flags.size;
    entry.querySelector('strong').textContent='Flagged questions · '+count;
    entry.querySelector('small').textContent=[...flags].some(id=>notes.has(id))?'Continue your private review':
      count===1?'Try it again before seeing feedback':'Try up to three, one at a time';
  }
  function sync(next,filtered){
    if(!Array.isArray(filtered))filtered=[];
    flags=next;
    for(const id of notes.keys())if(!next?.has(id))notes.delete(id);
    for(const id of seen.keys())if(!next?.has(id))seen.delete(id);
    const b=el('flag-review-start');
    if(!b){bookLabel();return;}
    b.hidden=!filtered.length;
    if(!b.hidden){
      const n=Math.min(3,filtered.length);
      const label=filtered.some(q=>notes.has(q.id))?'Continue review':'Review '+n+' flagged '+(n===1?'question':'questions');
      if(b.textContent!==label)b.textContent=label;
    }
    bookLabel();
  }
  function entry(p){
    const b=button(p,'fr-book','',()=>open([...(flags||[])]));
    b.setAttribute('aria-haspopup','dialog');
    icon(b,'flag');
    const words=box(b,'');
    add(words,'strong');add(words,'small');icon(b,'chevron-right');
    bookLabel();
    navigation.readFlags();
  }
  function live(s,card){
    return !leaving&&active===s&&s.d.open&&(!card||card===s.card);
  }
  function release(s){
    const card=s.card;
    if(!card)return;
    card.abort.abort();
    if(card.url)URL.revokeObjectURL(card.url);
    s.card=null;
  }
  function dismiss(s){
    if(active!==s)return;
    release(s);active=null;
    s.d.remove();
    bookLabel();
    if(!leaving){
      if(s.parent.isConnected&&!s.parent.hidden)s.parent.focus({preventScroll:true});
      else if(!el('study').hidden)el('flagged-only').focus({preventScroll:true});
      else document.querySelector('#sp-recall h2')?.focus({preventScroll:true});
      navigation.readFlags();
    }
  }
  function reset(){
    if(active){
      const s=active;active=null;release(s);s.d.close();s.d.remove();
    }
    notes.clear();seen.clear();flags=null;ordinal=0;
  }
  window.addEventListener('pagehide',reset);
  function open(ids){
    if(active||leaving||role!=='student')return;
    // Keep the chosen filter stable for this short round. Give unfinished
    // notes priority, then prefer papers not yet seen in this tab.
    const order=id=>notes.has(id)?-1:seen.get(id)||0;
    const queue=(Array.isArray(ids)?ids:[]).filter(id=>flags?.has(id)).sort((a,b)=>order(a)-order(b)).slice(0,3);
    if(!queue.length)return;
    const d=add(document.body,'dialog','fr-dialog');
    d.setAttribute('aria-label','Review flagged questions');
    const s=active={d,queue,parent:document.activeElement,at:0,kept:0,removed:0,card:null};
    d.onclose=()=>dismiss(s);
    d.oncancel=e=>{if(s.writing)e.preventDefault();};
    d.showModal();
    next(s);
  }
  function bar(s){
    const top=box(s.d,'fr-bar');
    const title=box(top,'fr-title');
    icon(title,'flag');add(title,'strong','','Flag review');
    if(s.at<s.queue.length)add(title,'span','',(s.at+1)+' of '+s.queue.length);
    s.close=button(top,'fr-close','',()=>s.d.close());
    icon(s.close,'x');s.close.setAttribute('aria-label','Close review');
    const steps=box(s.d,'fr-steps');steps.setAttribute('aria-hidden','true');
    for(let i=0;i<s.queue.length;i++)add(steps,'span',i<s.at?'fr-done':i===s.at?'fr-current':'');
  }
  function next(s){
    if(!live(s))return;
    release(s);
    s.d.replaceChildren();
    while(s.at<s.queue.length&&!flags?.has(s.queue[s.at]))s.at++;
    bar(s);
    if(s.at===s.queue.length){
      const end=box(s.d,'fr-end');
      const count=s.kept+s.removed;
      const emblem=box(end,'fr-emblem');icon(emblem,count?'check':'flag');
      const title=add(end,'h2','',count?'Review complete':'No flags left in this round');
      add(end,'p','',count?s.kept+' kept for later · '+s.removed+' removed':'Your flagged list has changed.');
      button(end,'fr-primary','Done',()=>s.d.close());
      focus(title);return;
    }
    const id=s.queue[s.at];
    const card=s.card={id,abort:new AbortController(),url:null};
    const area=box(s.d,'fr-area');
    const left=box(area,'fr-left');
    const ref=add(left,'h2','fr-ref',navigation.describe({id}).label);
    const paper=box(left,'fr-paper');
    paper.setAttribute('aria-busy','true');
    add(paper,'p','fr-muted','Opening question…');
    const right=box(area,'fr-right');
    const actions=box(s.d,'fr-actions');
    focus(ref);
    load(s,card,paper,ref,right,actions);
  }
  async function question(s,card,host,data){
    host.replaceChildren();
    if(Array.isArray(data.reading)&&data.reading.length){
      card.url=paperLayoutURL(data.reading,host);
    }else if(data.has_image){
      add(host,'p','fr-muted','Opening the original…');
      const blob=await originalBlob(card.id,card.abort.signal);
      if(!live(s,card))return;
      host.replaceChildren();
      const img=add(host,'img');
      img.alt='Original exam question';
      img.src=card.url=URL.createObjectURL(blob);
      await img.decode();
    }else{
      if(!data.prompt)throw Error('No question');
      add(host,'p','fr-prompt',data.prompt);
    }
    if(!live(s,card)||!card.url)return;
    const zoom=button(host,'fr-zoom','',()=>openImage(card.url,navigation.describe({id:card.id}).label));
    zoom.setAttribute('aria-label','Enlarge question');
    icon(zoom,'zoom-in');
  }
  async function load(s,card,host,ref,right,actions){
    const id=card.id;
    try{
      const data=await api('/v1/questions/'+encodeURIComponent(id)+'?reading=true');
      if(!live(s,card))return;
      if(!data||typeof data!=='object'||data.id!==id)throw Error('Wrong question');
      await question(s,card,host,data);
      if(!live(s,card))return;
      host.removeAttribute('aria-busy');
      if(Number.isFinite(data.max_marks)&&data.max_marks>0)add(ref,'span','',data.max_marks+(data.max_marks===1?' mark':' marks'));
      const label=add(right,'label','fr-label','Your new answer');
      label.htmlFor='fr-note';
      const help=add(right,'p','fr-muted','Type a rough answer or work on paper.');
      help.id='fr-help';
      const input=add(right,'textarea','fr-note');
      input.id='fr-note';input.autocomplete='off';input.maxLength=12000;
      input.setAttribute('aria-describedby','fr-help fr-private');
      input.placeholder='Try from memory…';
      input.value=notes.get(id)||'';
      input.oninput=()=>{if(input.value)notes.set(id,input.value);else notes.delete(id);};
      add(right,'p','fr-muted fr-privacy','Private scratchpad. Cleared when you finish this question or reload.').id='fr-private';
      const results=box(right,'fr-results');
      results.setAttribute('aria-live','polite');
      const compare=button(actions,'fr-primary','Compare answers',()=>reveal(s,card,results,actions,compare));
      icon(compare,'arrow-right');
    }catch{
      if(!live(s,card))return;
      host.removeAttribute('aria-busy');
      host.replaceChildren();
      add(host,'p','fr-error','Could not open the question. Your flag is unchanged.');
      const retry=button(actions,'fr-primary','Try again',()=>next(s));
      if(document.activeElement===document.body)retry.focus({preventScroll:true});
    }
  }
  async function reveal(s,card,results,actions,compare){
    if(!live(s,card)||compare.disabled)return;
    compare.disabled=true;results.replaceChildren();
    add(results,'p','fr-muted','Checking previous work…');
    const id=card.id;
    try{
      const data=await api('/v1/question-flags/review?'+new URLSearchParams({question_id:id}));
      if(!live(s,card))return;
      if(!data||typeof data!=='object'||data.question_id!==id||!['held','empty','ready'].includes(data.status))throw Error('Unexpected response');
      results.replaceChildren();
      const prev=data.previous;
      if(data.status==='ready'&&prev){
        add(results,'h3','','Your previous answer');
        add(results,'p','fr-answer',typeof prev.answer==='string'?prev.answer:'');
        if(Number.isInteger(prev.score)){
          const panel=box(results,'fr-mark');
          add(panel,'strong','','Teacher feedback · '+prev.score+(Number.isFinite(prev.max_marks)&&prev.max_marks>0?' / '+prev.max_marks:''));
          if(typeof prev.feedback==='string'&&prev.feedback)add(panel,'p','fr-answer',prev.feedback);
        }
      }else{
        add(results,'h3','',data.status==='held'?'Comparison locked':'No previous answer');
        add(results,'p','fr-muted',data.status==='held'?
          'Come back after assessment or marking is complete.':'Check each part against your working. Keep the flag if you’re unsure.');
      }
      actions.replaceChildren();
      const keep=button(actions,'fr-primary','Keep flagged',()=>finish(s,card,false,results,actions));
      const remove=button(actions,'fr-secondary','Remove flag',()=>finish(s,card,true,results,actions));
      if(!flags?.has(id)){
        keep.textContent='Continue';remove.hidden=true;
      }
      const title=results.querySelector('h3');
      focus(title);
      results.scrollIntoView({block:'start'});
    }catch(e){
      if(!live(s,card))return;
      results.replaceChildren();
      if(e.status===404){
        add(results,'p','fr-muted','This flag is no longer available.');
        actions.replaceChildren();
        const cont=button(actions,'fr-primary','Continue',()=>finish(s,card,false,results,actions));
        if(document.activeElement===document.body)cont.focus({preventScroll:true});
        navigation.readFlags();
      }else{
        add(results,'p','fr-error','Could not load previous work. Your notes are still here.');
        compare.disabled=false;compare.textContent='Try again';
        if(document.activeElement===document.body)compare.focus({preventScroll:true});
      }
    }
  }
  async function finish(s,card,remove,results,actions){
    if(!live(s,card)||s.writing)return;
    const id=card.id;
    if(remove){
      s.writing=true;
      const buttons=[s.close,...actions.querySelectorAll('button')];
      for(const b of buttons)b.disabled=true;
      const ok=await navigation.removeFlag(id);
      if(!live(s,card))return;
      s.writing=false;
      for(const b of buttons)b.disabled=false;
      if(!ok){
        const removeBtn=buttons.find(b=>b.textContent.includes('Remove'));
        if(removeBtn&&document.activeElement===document.body)removeBtn.focus({preventScroll:true});
        results.querySelector('.fr-error')?.remove();
        const err=add(results,'p','fr-error','Could not confirm removal. Try removing again or close to refresh.');
        err.setAttribute('role','alert');
        err.scrollIntoView({block:'nearest'});return;
      }
      s.removed++;
    }else if(flags?.has(id)){
      s.kept++;
      seen.set(id,++ordinal);
    }
    notes.delete(id);
    s.at++;next(s);
  }
  return {sync,entry,open,reset};
})();
