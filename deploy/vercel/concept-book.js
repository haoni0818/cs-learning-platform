'use strict';
// Device-only notes. Never add these to the profile, sync queue or paper answer.
window.ConceptBook=(()=>{
  const sources=[
    '.question>h2','.question:not(.challenge-question) form details>p','.memory>h2','.memory-back>p',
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
    r.note.length<=480&&!sensitive(r.note)&&(!r.paper&&!r.box||validPaper(r.paper)&&validBox(r.box)&&Number.isInteger(r.page)&&r.page>=0);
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
  function list(){
    refresh();
    const body=panel('Concept book');
    el(body,'p','cb-note','Saved only on this device. Select text in a question or use Highlight on a paper.');
    const search=el(body,'input','cb-search');
    search.type='search';search.placeholder='Find a concept';search.setAttribute('aria-label',search.placeholder);
    search.hidden=rows.length<5;
    const holder=el(body,'div','cb-rows');
    function draw(){
      holder.replaceChildren();
      const filter=clean(search.value).toLowerCase();
      for(const row of rows){
        if(!(row.term+' '+row.note+' '+(row.paper?sourceName(row):'')).toLowerCase().includes(filter))continue;
        const b=action(holder,'',()=>edit(row,true),'cb-row');
        el(b,'strong','',row.term);
        if(row.paper)el(b,'small','',sourceName(row));
        if(row.note)el(b,'span','',row.note);
        b.setAttribute('aria-label','Edit '+row.term+(row.paper?' · '+sourceName(row):''));
      }
      if(!holder.childElementCount)el(holder,'p','cb-note',warning||(!rows.length?'No concepts saved yet.':'No matching concepts.'));
    }
    search.oninput=draw;
    draw();
    action(body,'Add a concept',()=>edit({},true),'cb-save');
  }
  function edit(row,fromList=false){
    const id=owner;
    if(!id||key()!==id)return refresh();
    const body=panel(row.id?'Edit concept':'Save concept');
    if(row.paper)el(body,'p','cb-note',sourceName(row));
    const form=el(body,'form','cb-form');
    const term=el(el(form,'label','','Concept'),'input');
    term.autocomplete='off';term.placeholder='Name the concept';term.maxLength=96;term.required=true;term.value=row.term||'';
    const note=el(el(form,'label','','Note (optional)'),'textarea');
    note.maxLength=480;note.rows=3;note.placeholder='What do you want to remember?';note.value=row.note||'';
    el(form,'p','cb-note','Only on this device. Leave out names and personal details.');
    const status=el(form,'p','cb-error',warning);status.setAttribute('role','alert');
    const controls=el(form,'div','cb-actions');
    const back=()=>fromList?list():close();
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
      if(fromList)list();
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
    (term.value?note:term).focus({preventScroll:true});
  }
  function notice(){
    hide();
    const host=Array.from(document.querySelectorAll('dialog[open]')).at(-1)||document.body;
    const box=popup=el(host,'div','cb-ui cb-notice');
    box.setAttribute('role','status');
    el(box,'span','','Saved');
    action(box,'Open concept book',list);
    setTimeout(()=>{if(popup===box)hide();},5000);
  }
  function approved(node){
    const target=node.nodeType===1?node:node.parentElement;
    if(!target||target.closest(block))return;
    const root=target.closest(sources);
    if(root&&(app.contains(root)||root.closest('dialog[open].recall-panel,dialog[open].p3-round')))return root;
  }
  function selection(){
    if(dialog)return;
    const s=getSelection();
    if(popup?.classList.contains('cb-notice')&&s?.isCollapsed)return;
    if(!s||s.isCollapsed||s.rangeCount!==1)return hide();
    const r=s.getRangeAt(0),root=approved(r.startContainer);
    if(!root||root!==approved(r.endContainer)||[...root.querySelectorAll(block)].some(n=>r.intersectsNode(n)))return hide();
    const term=clean(r.toString()),id=key();
    if(!termOK(term)||!id)return hide();
    const a=r.getBoundingClientRect();
    if(!a.width||a.bottom<0||a.top>innerHeight)return hide();
    if(owner!==id)refresh();
    hide();
    const old=rows.find(x=>x.term.toLowerCase()===term.toLowerCase());
    const chip=action(root.closest('dialog[open]')||document.body,old?'Edit concept':'Save concept',()=>{
      if(key()!==id||!root.isConnected)return hide();
      s.removeAllRanges();
      edit(old||{term});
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
        if(!approved(node))continue;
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
  function paper({frame,layer,layers,item,host}){
    if(!validPaper(item.id)||!key()||!(layer||layers?.length))return;
    if(owner!==key())refresh();
    const id=owner;
    const tool=action(host,'Highlight',()=>activate(!active),'cb-ui cb-tool');
    const sheets=(layers||[layer]).map((target,i)=>{
      const marks=el(target,'div','cb-ui cb-regions');
      const area=el(marks,'div','cb-draw');
      const page=layers?i+1:0;
      function point(e){
        const rect=area.getBoundingClientRect();
        const clamp=n=>Math.max(0,Math.min(1,n));
        return [clamp((e.clientX-rect.left)/rect.width),clamp((e.clientY-rect.top)/rect.height)];
      }
      function box(e){
        const [x,y]=point(e);
        return [Math.min(x,drag.x),Math.min(y,drag.y),Math.max(x,drag.x),Math.max(y,drag.y)];
      }
      area.onpointerdown=e=>{
        if(!active||drag||e.button!==0||key()!==id)return;
        e.preventDefault();
        const [x,y]=point(e);
        drag={x,y,pointer:e.pointerId};
        area.setPointerCapture(e.pointerId);
        preview=el(area,'div','cb-region cb-drawing');
        place(preview,box(e));
      };
      area.onpointermove=e=>{if(drag?.pointer===e.pointerId)place(preview,box(e));};
      area.onpointerup=e=>{
        if(drag?.pointer!==e.pointerId)return;
        const coords=box(e),[l,t,r,b]=coords;
        activate(false);
        if(id!==key()||!frame.isConnected)return;
        if((r-l)*marks.clientWidth<5||(b-t)*marks.clientHeight<4)return;
        edit({paper:item.id,box:coords,page});
      };
      area.onlostpointercapture=()=>{if(drag)activate(false);};
      area.onpointercancel=()=>activate(false);
      return {area,marks,page};
    });
    let active=false,drag,preview;
    function activate(on){
      active=on&&owner===id&&key()===id;
      for(const {area} of sheets)area.hidden=!active;
      tool.setAttribute('aria-pressed',String(active));
      tool.textContent=active?'Cancel highlight':'Highlight';
      tool.title=active?'Drag a box around the concept.':'Highlight part of the paper';
      preview?.remove();preview=drag=null;
    }
    function draw(){
      activate(false);
      for(const {marks,page} of sheets){
        marks.querySelectorAll('.cb-region').forEach(x=>x.remove());
        if(id!==owner)continue;
        for(const row of rows)if(row.paper===item.id&&row.page===page){
          const region=el(marks,'div','cb-region');
          region.setAttribute('aria-hidden','true');
          place(region,row.box);
        }
      }
    }
    const view={frame,draw,cancel:()=>activate(false)};
    papers.add(view);draw();
    return ()=>{papers.delete(view);for(const {marks} of sheets)marks.remove();tool.remove();};
  }
  return Object.freeze({init,button,paper,refresh,hasEntries});
})();
