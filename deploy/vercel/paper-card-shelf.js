'use strict';

// An optional collection. Published IDs do not share the numbered lesson
// slots. The synced record contains a date and a review stage, never text.
window.PaperCardShelf=(()=>{
  const intervals=[1,1,3,7,14];
  const natural=n=>Number.isSafeInteger(n)&&n>=0;
  const chapterOf=card=>card.id.slice(3,5);
  const count=n=>n+(n===1?' card':' cards');
  const roundSize=4;
  // Only an unfinished class round belongs to this tab. Never attach the
  // cursor to the synced profile or store a prompt, topic, answer or rating.
  let memory=new WeakMap();
  function cursorKey(){return 'cs-guest-ch1-v1:account:paper-card-cursor:'+new URL('./',location.href).pathname;}
  function clearCursors(){
    memory=new WeakMap();
    try{sessionStorage.removeItem(cursorKey());}catch{}
  }
  async function tabScope(owner){
    try{
      const key=cursorKey();
      const bytes=new TextEncoder().encode(JSON.stringify([key,owner]));
      const hash=await crypto.subtle.digest('SHA-256',bytes);
      return {key,tag:Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,'0')).join('')};
    }catch{return null;}
  }
  let dispose;
  function stop(){dispose?.();dispose=null;}
  // Revocation sends an event. Explicit sign-out clears ClassCloud and then
  // reloads; a normal reload leaves its student account intact at pagehide.
  window.addEventListener?.('cs-session-ended',event=>{
    if(event.detail?.role==='student'){stop();clearCursors();}
  });
  window.addEventListener?.('pagehide',()=>{
    if(!window.ClassCloud?.g12||!window.ClassCloud.code){stop();clearCursors();}
  });

  function prior(state,id){
    const row=state.paperCards?.[id];
    return row&&natural(row.day)&&natural(row.stage)&&natural(row.due)&&row.due>row.day&&
      row.due-row.day<=intervals[row.stage]?row:null;
  }
  function plan(cards,state,day,chapter){
    const ready=[],waiting=[],fresh=[];
    for(const card of cards){
      if(chapter!=='all'&&chapterOf(card)!==chapter)continue;
      const row=prior(state,card.id);
      if(!row)fresh.push(card);
      else if(row.due<=day)ready.push(card);
      else waiting.push(card);
    }
    const byDate=(a,b)=>prior(state,a.id).due-prior(state,b.id).due;
    const remaining=ready.sort(byDate).concat(fresh);
    return {due:ready.length,fresh:fresh.length,remaining:remaining.length,
      batch:(remaining.length?remaining:waiting.sort(byDate)).slice(0,roundSize)};
  }
  function rate(state,id,day,known,save){
    const previous=prior(state,id);
    if(!natural(day)||day<previous?.day)return false;
    const early=previous&&day<previous.due;
    const stage=known?previous?.stage?Math.min(4,previous.stage+Number(!early)):1:0;
    const due=known&&early?previous.due:day+intervals[stage];
    const original=state.paperCards;
    state.paperCards={...original,[id]:{day,stage,due}};
    try{if(save())return true;}catch{}
    if(original===undefined)delete state.paperCards;
    else state.paperCards=original;
    return false;
  }

  // Use plain text throughout. Keep a table in its own scrollable area so
  // wide columns cannot move the controls or the surrounding page sideways.
  function answer(host,back,add){
    const note=back.search(/\n\s*\n(?=Exam note:)/i);
    if(note>0){
      const extra=back.slice(note).trim().replace(/^Exam note:\s*/i,'');
      textBlock(host,back.slice(0,note),add);
      const details=add(host,'details');
      add(details,'summary','','Exam note');
      textBlock(details,extra,add);
    }else textBlock(host,back,add);
  }
  function textBlock(host,back,add){
    const groups=[];
    for(const line of back.split(/\r?\n/)){
      const table=/^\s*\|.*\|\s*$/.test(line);
      if(groups.at(-1)?.table!==table)groups.push({table,lines:[]});
      groups.at(-1).lines.push(line);
    }
    for(const group of groups){
      const text=group.lines.join('\n').trimEnd();
      if(!text)continue;
      if(group.table){
        const pre=add(host,'pre','',text);
        pre.tabIndex=0;
        pre.setAttribute('aria-label','Table in the answer');
      }else add(host,'p','',text);
    }
  }
  function mount(host,{add,button,state,save,today,report,when,returnFocus}){
    stop();
    const cloud=window.ClassCloud,owner=cloud?.code;
    // Mistakes is account-wide, including when the learner browses Chapter 1.
    // Only look up a publication when an Again rating could appear here.
    const book=typeof report==='function';
    const needsRetry=id=>prior(state,id)?.stage===0;
    const relevant=()=>book||state.chapter===3;
    if(!owner||!cloud.g12)clearCursors();
    if(!owner||!cloud.g12||!relevant()||typeof cloud.paperCards!=='function'||
        (book&&!Object.keys(state.paperCards||{}).some(needsRetry))){
      if(book)report(false,0);
      return;
    }
    const wrap=add(host,'div',book?'paper-shelf-book':'paper-shelf');
    const scope=book?null:tabScope(owner);
    let tab;
    function byline(parent){
      if(window.PaperCardPack?.author)add(parent,'small','paper-card-credit','Cards by '+window.PaperCardPack.author);
    }
    wrap.hidden=true;
    let active=true,dialog,open,observer,paused,chapter='all',topic='';
    let busy=false,stamp=0,refresh=false,requested=false;
    const live=()=>active&&wrap.isConnected&&relevant()&&cloud===window.ClassCloud&&
      cloud.g12&&owner===cloud.code&&!wrap.closest('[inert],#app[hidden]');
    function close(){
      observer?.disconnect();
      observer=null;
      if(dialog?.open)dialog.close();
      dialog?.remove();dialog=null;
    }
    const visibility=()=>{
      if(!guard())return;
      if(document.hidden){refresh=true;requested=false;}
      else if(!dialog)load();
    };
    document.addEventListener('visibilitychange',visibility);
    dispose=()=>{
      active=false;
      document.removeEventListener('visibilitychange',visibility);
      close();wrap.remove();
    };
    function guard(){
      if(live())return true;
      if(active){
        if(cloud!==window.ClassCloud||!cloud.g12||owner!==cloud.code)clearCursors();
        stop();
      }
      return false;
    }
    function remember(round){
      if(book||!live())return;
      const row=round&&{day:round.day,ids:round.batch.map(c=>c.id),pos:round.pos,
        filter:topic?'topic':chapter==='all'?'all':'chapter',early:round.early};
      memory.set(state,{cloud,owner,row});
      if(tab)try{
        if(row)sessionStorage.setItem(tab.key,JSON.stringify({tag:tab.tag,row}));
        else sessionStorage.removeItem(tab.key);
      }catch{/* Navigation in this page still uses the in-memory cursor. */}
    }
    function restore(cards){
      const copy=memory.get(state);
      let row;
      if(copy?.cloud===cloud&&copy.owner===owner)row=copy.row;
      else if(tab)try{
        const raw=sessionStorage.getItem(tab.key);
        if(!raw)return;
        const stored=raw.length<512&&JSON.parse(raw);
        if(stored?.tag===tab.tag)row=stored.row;
      }catch{/* Ignore malformed or unavailable tab storage. */}
      const reset=()=>{paused=null;chapter='all';topic='';remember(null);};
      if(!row||row.day!==today()||!natural(row.pos)||!Array.isArray(row.ids)||
          row.ids.length>roundSize||row.pos>=row.ids.length||new Set(row.ids).size!==row.ids.length||
          !['all','chapter','topic'].includes(row.filter)||typeof row.early!=='boolean')return reset();
      // Only resolve IDs against this account's freshly verified publication.
      // Any withdrawal invalidates the old round, even if its order changed.
      const batch=row.ids.map(id=>cards.find(c=>c.id===id));
      if(batch.some(c=>!c))return reset();
      chapter=row.filter==='all'?'all':chapterOf(batch[0]);
      topic=row.filter==='topic'?batch[0].topic:'';
      if(batch.some(c=>chapter!=='all'&&chapterOf(c)!==chapter||topic&&c.topic!==topic))return reset();
      const done=batch.slice(0,row.pos);
      if(done.some(c=>prior(state,c.id)?.day!==row.day))return reset();
      // A learner may have corrected a card in Mistakes in the meantime.
      const remaining=batch.slice(row.pos).filter(c=>{
        const entry=prior(state,c.id);
        return row.early||entry?.day!==row.day||entry.stage===0;
      });
      if(!remaining.length)return reset();
      paused={batch:done.concat(remaining),day:row.day,pos:row.pos,early:row.early,again:done.filter(c=>needsRetry(c.id))};
    }
    function summary(cards){
      const next=plan(cards,state,today(),'all');
      const label=paused? 'Resume · '+count(paused.batch.length-paused.pos)+' left':
        next.due?count(next.due)+' due':next.fresh?next.fresh+' new':'Caught up';
      open.replaceChildren();
      const name=add(open,'span','paper-shelf-name');
      add(name,'strong','','Class flashcards');
      add(name,'small','','Paper 3 · '+count(cards.length)+' · '+label);
      byline(name);
      add(open,'span','paper-shelf-arrow','›').setAttribute('aria-hidden','true');
    }
    // Derive rows from the current teacher selection, never from an ID or
    // card text held by the profile. Recheck before reopening a specific card.
    let group,lastRows;
    function mistakes(cards,focusId){
      const rows=cards.filter(c=>needsRetry(c.id))
        .sort((a,b)=>prior(state,a.id).due-prior(state,b.id).due);
      // Stable IDs refer to immutable cards. Keep focus and the open state
      // across refreshes that leave the same prompts and dates in place.
      const key=today()+'|'+rows.map(c=>c.id+'-'+prior(state,c.id).due).join('|');
      if(lastRows===key)return;
      lastRows=key;
      const expanded=group?.open??true;
      wrap.replaceChildren();
      wrap.hidden=!rows.length;
      report(!!rows.length,rows.length);
      if(!rows.length){
        if(focusId)returnFocus?.();
        return;
      }
      group=add(wrap,'details','book-group paper-card-misses');
      group.open=expanded;
      const heading=add(group,'summary','','Class flashcards · '+rows.length+' to recall');
      byline(group);
      let target;
      for(const card of rows){
        const row=add(group,'article','mistake memory-miss');
        const line=add(row,'div','book-line'),copy=add(line,'div');
        add(copy,'strong','',card.front);
        add(copy,'span','book-date','Ch. '+Number(chapterOf(card))+' · '+when(prior(state,card.id).due));
        const retry=button(line,'small-btn','Recall',()=>load(card.id));
        retry.setAttribute('aria-label','Recall · '+card.front);
        retry.setAttribute('aria-haspopup','dialog');
        if(card.id===focusId)target=retry;
      }
      if(focusId)(target||heading).focus({preventScroll:true});
    }
    function study(cards,selected){
      if(!guard()||dialog)return;
      if(paused&&paused.day!==today()){paused=null;chapter='all';topic='';remember(null);}
      const chapters=[...new Set(cards.map(chapterOf))].sort();
      if(!chapters.includes(chapter))chapter='all';
      if(selected||chapter==='all'||!cards.some(c=>chapterOf(c)===chapter&&c.topic===topic))topic='';
      if(selected)paused=null;
      const panel=dialog=add(wrap,'dialog','paper-shelf-dialog');
      panel.setAttribute('aria-labelledby','paper-shelf-title');
      const header=add(panel,'div','profile-title');
      add(header,'h2','','Class flashcards').id='paper-shelf-title';
      const dismiss=button(header,'close-profiles','',()=>panel.close());
      dismiss.setAttribute('aria-label','Close class flashcards');
      byline(panel);
      const bar=add(panel,'div','paper-shelf-bar');
      if(selected)add(bar,'span','','From Mistakes');
      else{
        const filter=add(bar,'select','paper-shelf-filter');
        filter.setAttribute('aria-label','Choose a chapter');
        add(filter,'option','','All chapters').value='all';
        for(const c of chapters)add(filter,'option','','Chapter '+Number(c)).value=c;
        filter.value=chapter;
        // Build choices solely from the teacher's current publication.
        const topics=add(bar,'select','paper-shelf-topics');
        topics.setAttribute('aria-label','Choose a topic');
        function updateTopics(){
          const names=new Set(cards.filter(c=>chapterOf(c)===chapter).map(c=>c.topic));
          topics.replaceChildren();
          add(topics,'option','','All topics').value='';
          for(const name of names)add(topics,'option','',name).value=name;
          topics.hidden=names.size<2;
          topics.value=topic;
        }
        filter.onchange=()=>{
          if(!guard()||dialog!==panel)return;
          chapter=filter.value;topic='';paused=null;updateTopics();show();
        };
        topics.onchange=()=>{
          if(!guard()||dialog!==panel)return;
          topic=topics.value;paused=null;show();
        };
        updateTopics();
      }
      const tracker=add(bar,'span');
      const body=add(panel,'div','paper-shelf-body');
      const tools=add(panel,'div','paper-shelf-tools');
      const status=add(panel,'p','paper-shelf-alert');
      status.setAttribute('role','alert');
      function show(batch){
        if(!guard()||dialog!==panel)return;
        const day=today();
        const pool=selected?[selected]:topic?cards.filter(c=>c.topic===topic):cards;
        const next=plan(pool,state,day,chapter);
        if(batch||!paused)paused={batch:batch||next.batch,day,pos:0,again:[],early:!batch&&!next.remaining};
        const current=paused;
        body.replaceChildren();tools.replaceChildren();status.textContent='';
        const activeView=()=>guard()&&dialog===panel&&panel.open;
        const focus=node=>{node.tabIndex=-1;node.focus({preventScroll:true});body.scrollTop=0;};
        if(current.pos===current.batch.length){
          paused=null;
          remember(null);
          const n=current.batch.length,missed=current.again;
          tracker.textContent=n+' / '+n;
          if(selected){
            const title=add(body,'h3','',missed.length?'Try again tomorrow':'Card recalled');
            add(body,'p','',missed.length?'This card stays in Mistakes.':'Removed from Mistakes. Your next review is tomorrow.');
            button(tools,'primary','Back to mistakes',()=>panel.close());
            focus(title);
            return;
          }
          const title=add(body,'h3','','Round complete');
          add(body,'p','','Got it · '+(n-missed.length)+'   /   Again · '+missed.length);
          if(missed.length){
            add(body,'p','','Cards marked Again return tomorrow.');
            button(tools,'primary','Retry '+count(missed.length),()=>show(missed));
          }else if(next.remaining){
            button(tools,'primary','Next '+count(next.batch.length),()=>show(next.batch));
          }else{
            add(body,'p','','You’re caught up. You can revisit these cards any time.');
            button(tools,'primary','Done',()=>panel.close());
          }
          focus(title);
          return;
        }
        const card=current.batch[current.pos];
        remember(current);
        tracker.textContent=(current.pos+1)+' / '+current.batch.length;
        add(body,'p','paper-shelf-topic',card.topic);
        const front=add(body,'h3','',card.front);
        add(body,'p','paper-shelf-note',current.early?'Extra practice · Got it keeps your review date.':'Try to recall the answer before you check.');
        const flip=button(tools,'primary','Show answer',()=>{
          if(!activeView()||!flip.isConnected)return;
          tools.replaceChildren();body.lastChild.remove();
          const reply=add(body,'section','paper-shelf-answer');
          const marker=add(reply,'strong','',card.source?'Exam answer':'Answer');
          answer(reply,card.back,add);
          if(card.source)add(reply,'small','paper-shelf-note',card.source);
          function choice(label,known){
            const btn=button(tools,known?'primary':'secondary',label,()=>{
              if(!activeView()||!btn.isConnected)return;
              if(!rate(state,card.id,today(),known,save)){
                status.textContent='Rating not saved. Check the date or close this window to check account sync.';
                return;
              }
              if(!known)current.again.push(card);
              current.pos++;
              show();
            });
          }
          choice('Again',false);choice('Got it',true);
          focus(marker);
          if(marker.getBoundingClientRect().bottom>body.getBoundingClientRect().bottom-48)
            body.scrollTop=reply.offsetTop-body.offsetTop;
        });
        focus(front);
      }
      panel.onclose=()=>{
        if(dialog!==panel)return;
        close();
        if(!guard())return;
        if(selected){
          paused=null;
          mistakes(cards,selected.id);
        }else{
          if(!paused){chapter='all';topic='';}
          summary(cards);
          open.focus({preventScroll:true});
        }
        if(refresh&&!document.hidden)load();
      };
      observer=new MutationObserver(guard);
      observer.observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:['hidden','inert']});
      panel.showModal();show();
    }
    // Revalidate idle decks and returns to this tab without polling or
    // replacing a learner's answer while a short round is open.
    async function load(launch=false){
      if(!guard()||dialog)return;
      requested||=launch;
      if(busy)return;
      busy=true;
      refresh=false;
      wrap.setAttribute('aria-busy','true');
      try{
        const [{cards:published},binding]=await Promise.all([cloud.paperCards(),scope]);
        if(!guard())return;
        tab=binding;
        const cards=published.map(c=>window.PaperCardPack?.exam?.(c)??c);
        if(book){
          const target=requested&&cards.find(c=>c.id===requested&&needsRetry(c.id));
          mistakes(cards,requested);
          if(target&&!document.hidden&&!document.querySelector('dialog[open]'))study(cards,target);
          return;
        }
        stamp=Date.now();
        restore(cards);
        if(!cards.length){wrap.hidden=true;wrap.replaceChildren();return;}
        wrap.hidden=false;
        if(!open?.isConnected){
          wrap.replaceChildren();
          open=button(wrap,'paper-shelf-open','',()=>{});
        }
        open.onclick=()=>{
          if(!guard())return;
          if(busy||refresh||Date.now()-stamp>60000)return load(true);
          study(cards);
        };
        open.setAttribute('aria-haspopup','dialog');
        summary(cards);
        if(requested&&!document.hidden&&!document.querySelector('dialog[open]'))study(cards);
      }catch{
        if(!guard())return;
        wrap.hidden=false;wrap.replaceChildren();
        const retry=button(wrap,'paper-shelf-retry','Class flashcards unavailable · Retry',()=>load());
        if(book){
          lastRows=null;
          report(true,0);
          if(requested)retry.focus({preventScroll:true});
        }
      }finally{
        requested=false;busy=false;wrap.removeAttribute('aria-busy');
        if(refresh&&active&&!document.hidden&&!dialog)load();
      }
    }
    load();
  }
  return Object.freeze({mount,stop});
})();
