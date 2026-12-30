'use strict';
// Device-only notes. Never add these to the profile, sync queue or paper answer.
window.ConceptBook=(()=>{
  const sources=[
    '.question>h2','.question:not(.challenge-question) form details>p','.memory>h2','.memory-back>p',
    'dialog.cc-dialog[open]>.cc-body>h2.cc-question','.original-miss[data-variant]>p:first-of-type',
    '.network-feedback .network-tip','.book-choice>.network-tip',
    '.case-prompt','.case-choice-text','.case-line-text','.case-solution>p:not(.case-incorrect)',
    '.case-fault','.case-point p','.case-point strong','.case-revisit>p','.network-text',
    '.fb-why','.fb-answer:not(.daily-key)','.repair-prompt','.repair-tip',
    '.hw-prompt','.hw-original','.hw-why','.hw-coach','.hw-text','.hw-instruction>span',
    '.library-grid>div:first-child>.library-prompt','.wk-text:not(.wk-notice)','.ps-alternative .ps-part>p',
    '.recall-panel .recall-prompt','.p3-round .study>h1','.p3-round .study .reveal .en',
    '.p3-round .prompt','.p3-round .solution .en','.studio-round-prompt'
  ].join(',');
  const block='input,textarea,select,button:not(.term-help-word),a,[contenteditable],.cb-ui,.fb-picked,.wk-answer,.network-miss,'+
    '.repair-compare,.hw-answer,.pp-answer,.cm-editor,.monaco-editor,[hidden],[aria-hidden=true]';
  const validPaper=id=>typeof id==='string'&&/^9618_[ws]\d\d_[1-4][123]_q[1-9]\d?$/.test(id);
  const clean=s=>s.trim().replace(/\s+/g,' ');
  const sensitive=s=>/[\x00-\x08\x0b\x0c\x0e-\x1f]|\b(?:CS|TEACHER)-[A-Z0-9]{6,}\b|\bsk-[\w-]{14,}|[\w.+-]+@[\w.-]+\.|https?:\/\/|\b(?:password|access token)\s*[:=]/i.test(s);
  const termOK=s=>typeof s==='string'&&s.length<=96&&clean(s)!==''&&!sensitive(s);
  const validBox=b=>Array.isArray(b)&&b.length===4&&b.every(n=>Number.isFinite(n)&&n>=0&&n<=1)&&b[2]>b[0]&&b[3]>b[1];
  const valid=r=>r&&typeof r.id==='string'&&r.id.length<=48&&termOK(r.term)&&typeof r.note==='string'&&
    r.note.length<=480&&!sensitive(r.note)&&(!r.paper&&!r.box||validPaper(r.paper)&&validBox(r.box)&&Number.isInteger(r.page)&&r.page>=0)&&
    (!r.lines||Array.isArray(r.lines)&&r.lines.length<=96&&r.lines.every(validBox))&&
    (!r.quote||termOK(r.quote))&&[r.before,r.after].every(s=>s===undefined||typeof s==='string'&&s.length<=160&&!sensitive(s));
  const papers=new Set(),colour='cb-concept';
  let app,profile,owner,rows=[],popup,dialog,observer,scheduled,warning,pattern;
  const key=()=>{
    const id=profile?.();
    return typeof id==='string'&&id&&!/:(null|undefined|)$/.test(id)?'cs-concepts-v1:'+id:null;
  };
  function read(id){
    const data=JSON.parse(localStorage.getItem(id)??'[]');
    if(!Array.isArray(data)||!data.every(valid))throw Error('Unreadable concepts');
    return data;
  }
  function el(p,tag,cls='',text=''){
    const x=document.createElement(tag);x.className=cls;x.textContent=text;p.append(x);return x;
  }
  function action(p,label,fn,cls=''){
    const b=el(p,'button',cls,label);b.type='button';b.onclick=fn;return b;
  }
  function sheet(id){
    const [,series,paper,q]=id.split('_');
    return '9618/'+paper+' · '+(series[0]==='s'?'Jun':'Nov')+' 20'+series.slice(1)+' · '+q.toUpperCase();
  }
  function sourceName(row){return sheet(row.paper)+(row.page?' · Page '+row.page:'');}
  function quotation(host,row){
    if(!row.quote)return;
    const excerpt=el(host,'span','cb-quote');
    if(row.before)el(excerpt,'span','',row.before+(/[(\[“‘]$/.test(row.before)?'':' '));
    el(excerpt,'mark','',row.quote);
    if(row.after)el(excerpt,'span','',(/^[,.;:!?)\]”’]/.test(row.after)?'':' ')+row.after);
  }
  // Render only the original image, never the student's annotations. A
  // previous region-only note is still recoverable from its old coordinates.
  async function original(host,row){
    const id=owner,slot=el(host,'div','cb-original');
    const current=()=>slot.isConnected&&id===key()&&id===owner;
    const status=el(slot,'p','cb-note','Opening original…');
    try{
      const n=Math.max(0,row.page-1);
      let source=[...papers].find(p=>p.frame.isConnected&&p.qid===row.paper)?.images[n];
      if(!source){
        const question=await window.ClassCloud.pastPapers().question(row.paper);
        if(!current())return;
        source=new Image();source.src=question.images[n];
      }
      if(source.decode)await source.decode();
      if(!current())return;
      const w=source.naturalWidth||source.width,h=source.naturalHeight||source.height;
      const [l,t,r,b]=row.box;
      const width=Math.min(w,Math.max(520,w*.47,(r-l)*w+120));
      const height=Math.min(h,Math.max(68,(b-t)*h+38));
      const left=Math.max(0,Math.min(w-width,(l+r)*w/2-width/2));
      const top=Math.max(0,Math.min(h-height,(t+b)*h/2-height/2));
      const crop=el(slot,'canvas');
      crop.width=Math.ceil(width);crop.height=Math.ceil(height);
      crop.setAttribute('role','img');crop.setAttribute('aria-label','Original excerpt · '+(row.quote||row.term));
      const c=crop.getContext('2d');
      c.drawImage(source,left,top,width,height,0,0,width,height);
      c.globalCompositeOperation='multiply';c.fillStyle='#ffe284';
      for(const [x,y,u,v] of row.lines||[row.box])c.fillRect(x*w-left,y*h-top,(u-x)*w,(v-y)*h);
      status.remove();
    }catch{
      if(current())status.textContent='Original image unavailable. Open this paper while signed in to view it.';
    }
  }
  function hide(){popup?.remove();popup=null;}
  function close(){
    const old=dialog;dialog=null;
    if(old){old.close();old.remove();}
  }
  function panel(title){
    if(!dialog){
      hide();
      dialog=el(document.body,'dialog','cb-ui cb-dialog');
      dialog.oncancel=e=>{e.preventDefault();close();};
      const current=dialog;
      current.onclose=()=>{if(current===dialog)close();};
    }
    dialog.replaceChildren();
    dialog.setAttribute('aria-label',title);
    const header=el(dialog,'div','cb-head');
    el(header,'h2','',title);
    action(header,'×',close,'cb-close').setAttribute('aria-label','Close concept book');
    const body=el(dialog,'div','cb-body');
    if(!dialog.open)dialog.showModal();
    return body;
  }
  // Personal self-ratings stay on the concept itself. This never updates a
  // course profile, a check-in, a flashcard or an assessed skill.
  const intervals=[0,1,3,7,14,30];
  const today=()=>Math.floor((Date.now()+8*3600000)/86400000);
  const hasContext=row=>!!(clean(row.note)||row.quote&&(row.before||row.after||row.term!==row.quote));
  const countLabel=n=>n===1?'1 concept':n+' concepts';
  function schedule(row,day){
    const {seen,level}=row.recall||{};
    if(!Number.isInteger(seen)||seen<0||seen>day||
        !Number.isInteger(level)||level<0||level>=intervals.length)return;
    return {seen,level,due:seen+intervals[level]};
  }
  function plan(day){
    const ready=[],later=[];
    for(const row of rows){
      if(!hasContext(row))continue;
      const last=schedule(row,day);
      if(last?.due>day)later.push({row,due:last.due});
      // Unseen entries and overdue concepts come before same-day retries.
      else ready.push({row,due:last?.due??day-0.5});
    }
    const pool=ready.length?ready:later;
    pool.sort((a,b)=>a.due-b.due);
    return {items:pool.map(x=>x.row),ready:ready.length,next:pool[0]?.due};
  }
  function review(queue,day,rest=queue.slice(3)){
    const id=owner,missed=[],items=queue.slice(0,3);
    let pos=0;
    function back(){list();}
    function stop(message){
      const body=panel('Concept review');
      el(body,'p','cb-note',message).setAttribute('role','status');
      action(body,'Back to book',back,'cb-save').focus();
    }
    // Recheck the exact item before showing context or committing a rating.
    // A second tab may have changed this note or written a newer rating.
    function current(row){
      if(!id||id!==key()||id!==owner){refresh();return;}
      if(day!==today())return stop('A new day has started. Open your book for today’s concepts.');
      try{
        const data=read(id),saved=data.find(x=>x.id===row.id);
        if(saved&&JSON.stringify(saved)===JSON.stringify(row))return {data,saved};
        stop('This concept changed. Open your book to see the latest version.');
      }catch{stop('Could not read this device. Check browser storage and try again.');}
    }
    function finish(){
      const body=panel('Concept review');
      const done=items.length-missed.length;
      const summary=el(body,'h3','cb-summary',missed.length?done+' of '+items.length+' remembered':'All remembered');
      summary.tabIndex=-1;summary.focus();
      const more=rest.length===1?'One more concept is available.':rest.length+' more concepts are available.';
      el(body,'p','cb-note',missed.length?'Revisit the ones you marked Again.':rest.length?more:'Your next review is saved on this device.');
      const controls=el(body,'div','cb-actions');
      action(controls,'Back to book',back,missed.length||rest.length?'':'cb-save');
      if(missed.length)action(controls,'Review again',()=>review(missed,day,rest),'cb-save');
      else if(rest.length)action(controls,rest.length===1?'Next concept':'Next '+countLabel(Math.min(3,rest.length)),()=>review(rest,day),'cb-save');
    }
    function show(){
      if(pos===items.length)return finish();
      const row=items[pos];
      if(!current(row))return;
      const body=panel('Concept review');
      const track=el(body,'div','cb-track');
      action(track,'Back to book',back);
      el(track,'span','',String(pos+1)+' of '+items.length);
      const face=el(body,'div','cb-face');
      const term=el(face,'h3','cb-term',row.term);
      term.tabIndex=-1;term.focus({preventScroll:true});
      const prompt=el(face,'p','',clean(row.note)?'Explain it in your own words.':'How was this used in the question?');
      const flip=action(body,'Show context',()=>{
        if(!flip.isConnected||!current(row))return;
        prompt.remove();flip.remove();
        face.classList.add('cb-revealed');
        const context=el(body,'div','cb-evidence');
        if(clean(row.note)){
          el(context,'strong','','Your note');
          el(context,'p','cb-personal',row.note);
        }
        if(row.quote){
          el(context,'strong','',row.paper?sourceName(row):'In context');
          quotation(context,row);
        }
        if(row.paper){
          const image=action(context,'View original',()=>{
            if(!image.isConnected||!current(row))return;
            image.remove();original(context,row);
          },'cb-source');
        }
        context.tabIndex=-1;context.focus({preventScroll:true});
        const controls=el(body,'div','cb-ratings');
        for(const [known,label] of [[false,'Again'],[true,'Got it']])action(controls,label,()=>{
          if(!controls.isConnected)return;
          const fresh=current(row);
          if(!fresh)return;
          const {data,saved}=fresh,prior=schedule(saved,day);
          // An early repeat can flag a lapse but cannot advance the interval.
          if(!known||!prior||prior.due<=day){
            saved.recall={seen:day,level:known?Math.min(intervals.length-1,(prior?.level||0)+1):0};
            try{localStorage.setItem(id,JSON.stringify(data));}
            catch{return stop('Could not save this review. Check browser storage and try again.');}
          }
          if(!known)missed.push(saved);
          pos++;show();
        },known?'cb-save':'cb-again');
      },'cb-save cb-flip');
    }
    show();
  }
  function list({browse=false}={}){
    refresh();
    const body=panel('Concept book');
    const day=today(),{items,ready,next}=plan(day);
    let shelf=body;
    if(items.length){
      const label=countLabel(Math.min(3,items.length));
      const when=next-day===1?'tomorrow':'in '+(next-day)+' days';
      el(body,'p','cb-note',ready?'Recall your saved terms before you see your notes.':'Next review '+when+'. You can still practise now.');
      action(body,ready?'Review '+label:'Practise now',()=>review(items,day),'cb-save cb-review-start');
      shelf=el(body,'details','cb-shelf');
      el(shelf,'summary','','All concepts · '+rows.length);
      shelf.open=browse;
    }else if(!warning)el(body,'p','cb-note',rows.length?'Add a note to a concept to review it.':'Select words in a question to save them here.');
    const search=el(shelf,'input','cb-search');
    search.type='search';search.autocomplete='off';search.spellcheck=false;search.autocapitalize='off';search.enterKeyHint='search';search.maxLength=100;search.placeholder='Find a concept';search.setAttribute('aria-label',search.placeholder);
    search.hidden=rows.length<5;
    const holder=el(shelf,'div','cb-rows');
    function draw(){
      holder.replaceChildren();
      const filter=clean(search.value).normalize('NFKC').toLowerCase();
      for(const row of rows){
        if(!clean([row.term,row.quote,row.note,row.paper?sourceName(row):''].join(' ').normalize('NFKC').toLowerCase()).includes(filter))continue;
        const b=action(holder,'',()=>edit(row,true),'cb-row');
        el(b,'strong','',row.term);
        if(row.paper)el(b,'small','',sourceName(row));
        quotation(b,row);
        if(row.paper&&!row.quote)el(b,'small','','Open to see the highlighted area');
        if(row.note)el(b,'span','',row.note);
        if(!hasContext(row))el(b,'small','','Add a note to include this in review');
        b.setAttribute('aria-label','Edit '+row.term+(row.paper?' · '+sourceName(row):''));
      }
      if(!holder.childElementCount)el(holder,'p','cb-note',warning||(!rows.length?'No concepts saved yet.':'No matching concepts.'));
    }
    search.oninput=draw;
    draw();
    const tools=el(body,'div','cb-tools');
    action(tools,'Add a concept',()=>edit({},true),'cb-add');
    el(tools,'small','','This device only');
  }
  function edit(row,fromList=false){
    const id=owner;
    if(!id||key()!==id)return refresh();
    const body=panel(row.id?'Edit concept':'Save concept');
    if(row.paper)el(body,'p','cb-note',sourceName(row));
    quotation(body,row);
    if(row.paper)original(body,row);
    const form=el(body,'form','cb-form');
    const term=el(el(form,'label','','Concept'),'input');
    term.autocomplete='off';term.placeholder='Name the concept';term.maxLength=96;term.required=true;term.value=row.term||'';
    const note=el(el(form,'label','','Note (optional)'),'textarea');
    note.maxLength=480;note.rows=3;note.placeholder='What do you want to remember?';note.value=row.note||'';
    el(form,'p','cb-note','Only on this device. Leave out names and personal details.');
    const status=el(form,'p','cb-error',warning);status.setAttribute('role','alert');
    const controls=el(form,'div','cb-actions');
    const back=()=>fromList?list({browse:true}):close();
    function commit(remove){
      if(id!==key()||!form.isConnected)return refresh();
      try{
        const data=read(id);
        const index=data.findIndex(x=>x.id===row.id);
        if(row.id&&(index<0||JSON.stringify(data[index])!==JSON.stringify(row))){
          status.textContent='This concept changed. Reopen the concept book.';return;
        }
        if(remove)data.splice(index,1);
        else{
          const next={...row,id:row.id||crypto.getRandomValues(new Uint32Array(3)).join('-'),term:clean(term.value),note:note.value.trim()};
          if(row.term!==next.term||row.note!==next.note)delete next.recall;
          if(!valid(next)){status.textContent='Use a short concept without personal details, links or passwords.';return;}
          if(data.some(x=>x.id!==next.id&&!x.paper&&!next.paper&&x.term.toLowerCase()===next.term.toLowerCase())){
            status.textContent='Already saved. Edit the existing concept in your book.';return;
          }
          if(index<0)data.unshift(next);else data[index]=next;
        }
        localStorage.setItem(id,JSON.stringify(data));
      }catch{
        status.textContent='Could not update this device. Check browser storage and try again.';return;
      }
      close();refresh();
      if(fromList)list({browse:true});
      else if(!remove)notice();
    }
    if(row.id){
      const del=action(controls,'Delete',()=>{
        if(del.textContent==='Delete')del.textContent='Confirm delete';
        else commit(true);
      },'cb-delete');
    }
    action(controls,'Cancel',back);
    el(controls,'button','cb-save','Save').type='submit';
    form.onsubmit=e=>{e.preventDefault();commit(false);};
    // On phones the keyboard would cover the excerpt before it can be read.
    (term.value?controls.querySelector('.cb-save'):term).focus({preventScroll:true});
  }
  function notice(){
    hide();
    const host=Array.from(document.querySelectorAll('dialog[open]')).at(-1)||document.body;
    const box=popup=el(host,'div','cb-ui cb-notice');
    box.setAttribute('role','status');
    el(box,'span','','Saved');
    action(box,'Open concept book',()=>list({browse:true}));
    setTimeout(()=>{if(popup===box)hide();},5000);
  }
  function approved(node){
    const target=node.nodeType===1?node:node.parentElement;
    if(!target||target.closest(block))return;
    const root=target.closest(sources);
    if(root&&(app.contains(root)||root.closest('dialog[open].recall-panel,dialog[open].p3-round')))return root;
  }
  // Keep a short question readable even if inline glossary buttons split
  // its text. Never expand the range into controls, hidden text or answers.
  function context(root,range){
    let before=range.startContainer.nodeType===3?range.startContainer.data.slice(0,range.startOffset):'';
    let after=range.endContainer.nodeType===3?range.endContainer.data.slice(range.endOffset):'';
    if(root.matches('.cc-question,.question>h2,.original-miss>p,.network-tip')&&
        !root.querySelector(block+',pre,code,br,.term-help-note')){
      const side=range.cloneRange();
      side.selectNodeContents(root);
      side.setEnd(range.startContainer,range.startOffset);
      before=side.toString();
      side.selectNodeContents(root);
      side.setStart(range.endContainer,range.endOffset);
      after=side.toString();
    }
    if(sensitive(before+range.toString()+after))return {};
    before=clean(before);after=clean(after);
    if(before.length>160)before='… '+before.slice(-159).replace(/^\S*\s?/,'');
    if(after.length>160)after=after.slice(0,159).replace(/\s?\S*$/,'')+' …';
    return {before:before.trim(),after:after.trim()};
  }
  function selection(){
    if(dialog)return;
    const s=getSelection();
    if(popup?.classList.contains('cb-notice')&&s?.isCollapsed)return;
    if(!s||s.isCollapsed||s.rangeCount!==1)return hide();
    const r=s.getRangeAt(0);
    const layer=r.startContainer.parentElement?.closest('.cb-words');
    if(layer&&layer===r.endContainer.parentElement?.closest('.cb-words'))return layer.onRange?.(r,s);
    const root=approved(r.startContainer);
    if(!root||root!==approved(r.endContainer)||[...root.querySelectorAll(block)].some(n=>r.intersectsNode(n)))return hide();
    const term=clean(r.toString()),id=key();
    if(!termOK(term)||!id)return hide();
    const a=r.getBoundingClientRect();
    if(!a.width||a.bottom<0||a.top>innerHeight)return hide();
    if(owner!==id)refresh();
    hide();
    const old=rows.find(x=>!x.paper&&x.term.toLowerCase()===term.toLowerCase());
    const chip=action(root.closest('dialog[open]')||document.body,old?'Edit concept':'Save concept',()=>{
      if(key()!==id||!root.isConnected||approved(r.startContainer)!==root||
          approved(r.endContainer)!==root||clean(r.toString())!==term)return hide();
      const row=old||{term,quote:term,...context(root,r)};
      s.removeAllRanges();
      edit(row);
    },'cb-ui cb-popup');
    popup=chip;
    chip.onpointerdown=e=>e.preventDefault();
    chip.style.left=Math.max(8,Math.min(innerWidth-chip.offsetWidth-8,a.left+(a.width-chip.offsetWidth)/2))+'px';
    chip.style.top=Math.max(8,Math.min(innerHeight-chip.offsetHeight-8,a.top>chip.offsetHeight+16?
      a.top-chip.offsetHeight-8:a.bottom+8))+'px';
  }
  // Native ranges don't alter the question, label interactions or answer text.
  function highlight(){
    if(!window.CSS?.highlights||!window.Highlight)return;
    CSS.highlights.delete(colour);
    if(!pattern)return;
    const ranges=new Highlight();
    for(const root of document.querySelectorAll(sources)){
      if(!approved(root)||root.parentElement.closest(sources))continue;
      const walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);
      let node;
      while((node=walker.nextNode())){
        // Choices can be saved by hand, but a saved term must never single out an option.
        if(!approved(node)||node.parentElement.closest('.network-text,.case-choice-text'))continue;
        for(const m of node.data.matchAll(pattern)){
          const range=new Range();
          range.setStart(node,m.index);range.setEnd(node,m.index+m[0].length);
          ranges.add(range);
        }
      }
    }
    CSS.highlights.set(colour,ranges);
  }
  function refresh(){
    if(!app)return;
    const id=key();
    if(id!==owner){close();hide();owner=id;}
    warning='';rows=[];
    if(id){
      try{rows=read(id);}catch{warning='Concepts are unavailable. Check browser storage.';}
    }
    const words=[...new Set(rows.map(x=>x.term))].sort((a,b)=>b.length-a.length)
      .map(s=>s.replace(/[.*+?^{}$()|[\]\\]/g,'\\$&').replaceAll(' ','\\s+'));
    pattern=null;
    // Older WebKit versions can still use the book without range painting.
    if(words.length&&window.CSS?.highlights&&window.Highlight){
      try{pattern=new RegExp('(?<![\\p{L}\\p{N}_])(?:'+words.join('|')+')(?![\\p{L}\\p{N}_])','giu');}
      catch{ /* Saving and reviewing are independent of browser highlighting. */ }
    }
    for(const b of document.querySelectorAll('.cb-book'))b.textContent=caption();
    for(const page of papers)page.draw();
    highlight();
  }
  function hasEntries(){
    if(key()!==owner)refresh();
    return rows.length>0;
  }
  function caption(){return 'Concepts'+(rows.length?' · '+rows.length:'');}
  function button(host){
    if(key()!==owner)refresh();
    const b=action(host,caption(),list,'cb-ui cb-book');
    b.setAttribute('aria-haspopup','dialog');return b;
  }
  // Underlined glossary words are already buttons. On touch screens they
  // can be difficult to select, so offer the same action in the open hint.
  function fromGlossary(event){
    const word=event.target.closest?.('button.term-help-word[aria-expanded="true"]');
    if(!word||!approved(word))return;
    const help=document.getElementById(word.getAttribute('aria-describedby'));
    const id=key(),term=clean(word.textContent);
    if(!id||!termOK(term)||!help?.classList.contains('term-help-note')||help.hidden||help.querySelector('.cb-glossary'))return;
    if(owner!==id)refresh();
    const note=clean(help.textContent.slice(help.firstElementChild?.textContent.length||0));
    const find=()=>rows.find(row=>row.term.toLowerCase()===term.toLowerCase());
    action(help,find()?'Edit concept':'Save concept',()=>{
      if(key()!==id||!word.isConnected)return;
      edit(find()||{term,note:note.length<=480?note:''});
    },'cb-ui cb-glossary');
  }
  function init(options){
    app=options.app;profile=options.profile;refresh();
    if(observer)return;
    document.addEventListener('selectionchange',selection);
    document.addEventListener('click',fromGlossary);
    const dismiss=()=>{if(popup?.classList.contains('cb-popup'))hide();};
    document.addEventListener('scroll',dismiss,true);
    window.addEventListener('resize',dismiss);
    window.addEventListener('hashchange',hide);
    window.addEventListener('storage',e=>{if(!e.key||e.key===key())refresh();});
    window.addEventListener('pageshow',()=>refresh());
    document.addEventListener('keydown',e=>{
      if(e.key==='Escape'){hide();for(const page of papers)page.cancel();}
    });
    observer=new MutationObserver(changes=>{
      if(changes.every(c=>c.target.closest?.('.cb-ui')))return;
      if(owner!==key())return refresh();
      for(const page of papers)if(!page.frame.isConnected)papers.delete(page);
      if(!pattern||scheduled)return;
      scheduled=requestAnimationFrame(()=>{scheduled=0;highlight();});
    });
    observer.observe(document.body,{childList:true,subtree:true,characterData:true});
  }
  function place(el,[l,t,r,b]){
    Object.assign(el.style,{left:l*100+'%',top:t*100+'%',width:(r-l)*100+'%',height:(b-t)*100+'%'});
  }
  const union=(a,b)=>[Math.min(a[0],b[0]),Math.min(a[1],b[1]),Math.max(a[2],b[2]),Math.max(a[3],b[3])];
  function excerpt(p,page,paper,start,end){
    const {w,h,words}=p;
    const join=group=>group.map(word=>word[4]).join(' ').replace(/\s+([.,;:!?])/g,'$1');
    const selected=words.slice(start,end+1);
    const quote=clean(join(selected));
    const term=quote.replace(/^[“‘"(]+|[”’".,;:!?]+$/gu,'').replace(/\)$/,s=>quote.includes('(')?s:'');
    if(!termOK(term)||!termOK(quote))return;
    const lines=[];
    for(const [x,y,r,b] of selected){
      const box=[x/w,y/h,r/w,b/h],old=lines.at(-1);
      if(old&&Math.min(old[3],box[3])-Math.max(old[1],box[1])>(b-y)*.35/h&&
        (box[0]-old[2])*w<2*(b-y))lines[lines.length-1]=union(old,box);
      else lines.push(box);
    }
    const safe=s=>sensitive(s)||s.length>160?'':s;
    // Stop at a printed answer gap or unrelated table cell. Omitting a
    // blank must not turn a fill-in question into an apparent statement.
    const gap=(a,b)=>b[1]-a[3]>Math.max(a[3]-a[1],b[3]-b[1])||
      b[0]-a[2]>1.8*Math.max(a[3]-a[1],b[3]-b[1]);
    let left=start,right=end;
    while(left>0&&start-left<7&&!gap(words[left-1],words[left]))left--;
    while(right+1<words.length&&right-end<8&&!gap(words[right],words[right+1]))right++;
    const before=safe((left&&left<start?'… ':'')+join(words.slice(left,start)));
    const after=safe(join(words.slice(end+1,right+1))+(right+1<words.length?' …':''));
    return {term,quote,before,after,paper,page,lines,box:lines.reduce(union)};
  }
  function paper({frame,canvas,layer,layers,item,host}){
    if(!validPaper(item.id)||!key()||!(layer||layers?.length))return;
    if(owner!==key())refresh();
    const id=owner;
    const images=canvas?[canvas]:[...frame.querySelectorAll('img')];
    const current=()=>id===key()&&id===owner&&frame.isConnected&&papers.has(view);
    let active=false,ready=false,pending=false,anchor=null;
    const sheets=(layers||[layer]).map((target,i)=>{
      const marks=el(target,'div','cb-ui cb-regions');
      const area=el(marks,'div','cb-words');
      return {area,marks,page:layers?i+1:0};
    });
    const tool=action(host,'Loading text…',()=>ready?activate(!active):load(),'cb-ui cb-tool');
    const tip=el(host,'span','cb-ui cb-tip');
    tip.setAttribute('role','status');tip.hidden=true;
    function activate(on){
      active=on;anchor=null;
      for(const {area} of sheets)area.classList.toggle('cb-selecting',active);
      tool.setAttribute('aria-pressed',String(active));
      tip.hidden=!active;
      tip.textContent=active?'Tap a word, or tap the first and last words of a phrase.':'';
      if(ready){
        tool.textContent=active?'Done selecting':'Select text';
        tool.title=active?'Tap the first and last word of a phrase.':'Drag across words, or tap a word. Select text to tap both ends of a phrase.';
      }
      if(popup?.classList.contains('cb-popup'))hide();
    }
    function draw(){
      for(const {marks,page} of sheets){
        marks.querySelectorAll('.cb-region').forEach(x=>x.remove());
        if(id!==owner)continue;
        for(const row of rows)if(row.paper===item.id&&Math.max(1,row.page)===Math.max(1,page)){
          for(const box of row.lines||[row.box]){
            const region=el(marks,'div','cb-region');
            region.setAttribute('aria-hidden','true');
            place(region,box);
          }
        }
      }
    }
    function mount({area,page},p){
      // Keep the original typography visible. Native text sits exactly over
      // its PDF word boxes, in reading order, even after a paper zoom.
      const measure=document.createElement('canvas').getContext('2d');
      measure.font='100px Arial';
      const fragment=document.createDocumentFragment();
      for(const [i,[x,y,r,b,s]] of p.words.entries()){
        const span=el(fragment,'span','cb-word',s+' ');
        span.dataset.i=String(i);
        span.style.left=x/p.w*100+'%';span.style.top=y/p.h*100+'%';
        span.style.fontSize=(b-y)/p.w*100+'cqw';
        span.style.transform='scaleX('+((r-x)*100/Math.max(1,measure.measureText(s).width)/(b-y))+')';
      }
      area.replaceChildren(fragment);
      function show(first,last){
        if(!current()||dialog)return;
        const start=Math.min(first,last),end=Math.max(first,last);
        if(!area.children[start]||!area.children[end])return;
        const rect=area.children[last].getBoundingClientRect();
        if(rect.bottom<0||rect.top>innerHeight)return;
        const row=excerpt(p,page,item.id,start,end);
        const saved=row&&rows.find(x=>x.paper===item.id&&x.quote===row.quote&&
          Math.max(1,x.page)===Math.max(1,page)&&x.box.every((v,i)=>Math.abs(v-row.box[i])<.001));
        hide();
        const chip=popup=action(frame.closest('dialog[open]')||document.body,
          !row?'Select a shorter phrase':saved?'Edit concept':'Save concept',()=>{
            if(!current()||!row)return hide();
            getSelection()?.removeAllRanges();
            activate(false);edit(saved||row);
          },'cb-ui cb-popup');
        chip.onpointerdown=e=>e.preventDefault();
        chip.style.left=Math.max(8,Math.min(innerWidth-chip.offsetWidth-8,rect.left+(rect.width-chip.offsetWidth)/2))+'px';
        chip.style.top=Math.max(8,Math.min(innerHeight-chip.offsetHeight-8,rect.top>chip.offsetHeight+16?
          rect.top-chip.offsetHeight-8:rect.bottom+8))+'px';
      }
      area.onRange=r=>{
        const a=r.startContainer.parentElement,b=r.endContainer.parentElement;
        if(!a?.matches('.cb-word')||!b?.matches('.cb-word'))return hide();
        let first=Number(a.dataset.i),last=Number(b.dataset.i);
        if(first<last&&r.startOffset>=r.startContainer.length-1)first++;
        if(first<last&&r.endOffset===0)last--;
        show(first,last);
      };
      area.onclick=e=>{
        const hit=e.target.closest('.cb-word');
        if(!hit||!current())return;
        const s=getSelection();
        if(!s||!s.isCollapsed&&s.type==='Range'&&area.contains(s.anchorNode)&&
          area.contains(s.focusNode)&&s.anchorNode!==s.focusNode)return;
        const i=Number(hit.dataset.i);
        const first=active&&anchor?.area===area?anchor.i:i;
        anchor=active&&!anchor?{area,i}:null;
        const r=new Range();
        r.setStart(area.children[Math.min(first,i)].firstChild,0);
        const end=area.children[Math.max(first,i)].firstChild;
        r.setEnd(end,end.length);
        s.removeAllRanges();s.addRange(r);
        show(first,i);
      };
    }
    async function load(){
      if(pending)return;
      pending=true;tool.disabled=true;tool.textContent='Loading text…';
      try{
        const data=await window.ClassCloud.pastPapers().textLayer(item.id);
        if(!current())return;
        if(data.length!==sheets.length||data.some((p,i)=>p.w!==(canvas?item.width:Number(images[i].getAttribute('width')))||
          p.h!==(canvas?item.height:Number(images[i].getAttribute('height')))))throw Error();
        for(const [i,sheet] of sheets.entries())mount(sheet,data[i]);
        ready=true;activate(false);
      }catch{
        if(!current())return;
        tool.textContent='Retry text';tool.title='Text unavailable. You can keep answering and retry when connected.';
      }finally{pending=false;tool.disabled=false;}
    }
    const view={frame,images,qid:item.id,draw,cancel:()=>activate(false)};
    papers.add(view);draw();load();
    return ()=>{papers.delete(view);for(const {marks} of sheets)marks.remove();tool.remove();tip.remove();};
  }
  return Object.freeze({init,button,paper,refresh,hasEntries});
})();
