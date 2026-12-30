'use strict';
// The checked public card data and the local review are deliberately separate.
// A decision can add a draft. Only an explicit withdrawal can remove a live ID.
window.PaperCardTeacher=(()=>{
  let stopSession;
  function stop(){stopSession?.();stopSession=undefined;}
  function start(){
    const host=document.getElementById('paper-card-teacher');
    if(!host||stopSession)return;
    const cloud=window.ClassCloud,pack=window.PaperCardPack;
    let active=true,busy=false,loaded=false,stale=false,dirty=false;
    let drafts=null,live=new Map(),review=new Map(),stamp=null,selected=null;
    const withdrawn=new Set();
    const current=()=>active&&host.isConnected;
    function add(parent,tag,text,cls){
      const node=document.createElement(tag);
      if(cls)node.className=cls;
      if(text!==undefined)node.textContent=text;
      parent.append(node);
      return node;
    }
    function button(parent,id,label,action){
      const node=add(parent,'button',label);
      node.type='button';
      if(id)node.id='pct-'+id;
      node.onclick=()=>{if(current()&&!busy)return action();};
      return node;
    }
    function file(parent,id,label,read){
      const node=add(parent,'input');
      node.type='file';node.accept='.json,application/json';node.hidden=true;
      node.id='pct-'+id;
      const trigger=button(parent,id+'-open',label,()=>node.click());
      node.onchange=()=>{
        const value=node.files[0];node.value='';
        if(value&&current()&&!busy)return read(value);
      };
      return trigger;
    }
    const wrap=add(host,'div',undefined,'pct-wrap');
    if(pack?.author)add(wrap,'small','Original drafts by '+pack.author+' · Chapters 13–17','pct-credit');
    const message=add(wrap,'p');
    message.id='pct-status';message.setAttribute('role','status');
    const tell=(text,error=false)=>{
      message.textContent=text;
      message.classList.toggle('pct-alert',error);
    };
    const controls=add(wrap,'fieldset');
    controls.setAttribute('aria-label','G12 flashcard review');
    const top=add(controls,'div',undefined,'pct-row');
    const count=add(top,'strong');count.id='pct-count';
    const reload=button(top,'reload','Reload published cards',read);
    const body=add(controls,'div');body.hidden=true;
    const intro=add(body,'p','Open Paper-3-PR-1.json to review the 380 drafts by chapter or topic. Only cards you confirm with Publish to G12 are visible to the class.');
    const files=add(body,'div',undefined,'pct-row pct-files');
    const open=file(files,'pack','Open card pack',f=>importFile(f,false));
    const restore=file(files,'review','Restore review',f=>importFile(f,true));
    const download=button(files,'export','Export review',exportFile);
    const removeAll=button(files,'remove-all','Withdraw all live cards',()=>{
      if(withdrawn.size===live.size)withdrawn.clear();
      else for(const id of live.keys())withdrawn.add(id);
      tell('Check the change counts before publishing.');render();
    });
    const workspace=add(body,'div',undefined,'pct-work');
    const filters=add(workspace,'div',undefined,'pct-filters');
    function field(id,caption,options){
      const label=add(filters,'label',caption);
      const input=add(label,options?'select':'input');
      input.id='pct-'+id;
      if(options)for(const [value,title] of options)add(input,'option',title).value=value;
      else{input.type='search';input.placeholder='Word or card ID';input.maxLength=100;input.autocomplete='off';input.spellcheck=false;input.autocapitalize='off';input.enterKeyHint='search';}
      input.oninput=()=>render();
      return input;
    }
    const search=field('query','Search');
    const chapter=field('chapter','Chapter',[['all','All chapters'],...[13,14,15,16,17].map(n=>[n,'Ch. '+n])]);
    const topicFilter=field('topic','Topic',[['all','All topics']]);
    function updateTopics(){
      const previous=topicFilter.value;
      const topics=new Map();
      for(const card of cards()){
        if(chapter.value!=='all'&&chapter.value!==card.id.slice(3,5))continue;
        topics.set(card.topic,(topics.get(card.topic)||0)+1);
      }
      topicFilter.replaceChildren();
      add(topicFilter,'option','All topics').value='all';
      for(const [text,n] of topics)add(topicFilter,'option',text+' ('+n+')').value=text;
      topicFilter.value=topics.has(previous)?previous:'all';
      topicFilter.disabled=topics.size<2&&topicFilter.value==='all';
    }
    chapter.oninput=()=>{topicFilter.value='all';updateTopics();render();};
    const filter=field('filter','Review',[['all','All cards'],['pending','Pending'],['accept','Accepted'],
      ['edit','Needs edits'],['skip','Skipped'],['live','Published'],['withdraw','Withdrawing']]);
    const length=field('length','Length',[['all','All lengths'],['long','Answer > 240'],['topic','Topic > 64']]);
    const tools=add(workspace,'div',undefined,'pct-row');
    const total=add(tools,'small');
    const batch=button(tools,'batch','Accept pending',()=>{
      const matches=eligible();
      if(!matches.length||!window.confirm('Accept '+quantity(matches.length)+' awaiting review in this selection? You can review the changes before publishing.'))return;
      for(const c of matches)setDecision(c.id,'accept');
      tell('Accepted '+quantity(matches.length)+' locally. Check the counts before publishing.');
      render();
    });
    const view=add(workspace,'div');
    const nav=add(view,'div',undefined,'pct-nav');
    const prev=button(nav,'prev','Previous',()=>move(-1));
    const jump=add(nav,'select');jump.id='pct-card';jump.setAttribute('aria-label','Choose a flashcard');
    jump.onchange=()=>show(jump.value);
    const next=button(nav,'next','Next',()=>move(1));
    const pane=add(view,'div',undefined,'pct-pane');
    const card=add(pane,'article');
    const topic=add(card,'small');
    const front=add(card,'h3',undefined,'pct-front');
    const back=add(card,'p',undefined,'pct-back');
    const reference=add(card,'small');
    const original=add(card,'details');
    add(original,'summary','Compare original draft');
    const originalText=add(original,'p',undefined,'pct-back');
    const exam=c=>pack?.exam?.(c)??c;
    const aside=add(pane,'aside');
    const visible=add(aside,'strong');
    const choices=add(aside,'div',undefined,'pct-choices');
    choices.setAttribute('role','group');choices.setAttribute('aria-label','Review decision');
    for(const [key,label] of [['accept','Accept'],['edit','Needs edits'],['skip','Skip']]){
      const option=button(choices,null,label,()=>{
        if(!selected)return;
        setDecision(selected,decision(selected)===key?'':key);
        tell('');render();
      });
      option.dataset.choice=key;
    }
    const noteLabel=add(aside,'label','Private review note');
    const note=add(noteLabel,'textarea');
    note.id='pct-note';note.maxLength=900;note.rows=3;note.placeholder='Optional · Omit student details';
    note.oninput=()=>{
      if(!current()||!selected||busy)return;
      setDecision(selected,review.get(selected)?.decision||'',note.value);
      summary();
    };
    const remove=button(aside,'remove','Withdraw card',()=>{
      if(!live.has(selected))return;
      if(withdrawn.has(selected))withdrawn.delete(selected);else withdrawn.add(selected);
      tell('Check the change counts before publishing.');render();
    });
    const reminder=add(body,'p',undefined,'pct-reminder');
    const warning=add(body,'p','Reload published cards before publishing any changes.','pct-alert');
    warning.hidden=true;
    const bar=add(body,'div',undefined,'pct-row pct-release');
    const diff=add(bar,'strong');diff.id='pct-diff';
    const publish=button(bar,'publish','Publish to G12',send);
    const quantity=n=>n+(n===1?' card':' cards');
    const cards=()=>drafts||Array.from(live.values());
    const decision=id=>review.get(id)?.decision||(live.has(id)?'accept':'');
    const additions=()=>cards().filter(c=>!live.has(c.id)&&decision(c.id)==='accept');
    const eligible=()=>matches().filter(c=>!decision(c.id)&&!live.has(c.id));
    function setDecision(id,value,memo=review.get(id)?.note||''){
      if(value||memo)review.set(id,{decision:value,note:memo});else review.delete(id);
      dirty=true;
    }
    function matches(){
      const word=search.value.trim().normalize('NFKC').toLowerCase(),state=filter.value;
      return cards().filter(c=>
        (chapter.value==='all'||chapter.value===c.id.slice(3,5))&&
        (topicFilter.value==='all'||topicFilter.value===c.topic)&&
        (length.value==='all'||(length.value==='long'?c.back.length>240:c.topic.length>64))&&
        (state==='all'||(state==='live'?live.has(c.id):state==='withdraw'?withdrawn.has(c.id):
          (decision(c.id)||'pending')===state))&&
        (!word||[c.id,c.topic,c.front,c.back,...Object.values(exam(c))].some(v=>v.normalize('NFKC').toLowerCase().includes(word))));
    }
    function summary(){
      const n=additions().length;
      count.textContent='G12 · '+live.size+' published'+(drafts?' · '+cards().filter(c=>!decision(c.id)).length+' pending':'');
      intro.hidden=open.hidden=!!drafts;
      restore.hidden=download.hidden=!drafts;
      removeAll.hidden=!live.size;
      removeAll.textContent=withdrawn.size===live.size?'Keep all live cards':'Withdraw all live cards';
      workspace.hidden=!cards().length;
      bar.hidden=!n&&!withdrawn.size;
      diff.textContent='Add '+n+' · Withdraw '+withdrawn.size;
      publish.disabled=stale||bar.hidden;
      reminder.textContent=dirty?'Export before closing or signing out. Review notes stay in this tab.':
        drafts?'Only accepted cards are added. To remove a published card, choose Withdraw.':'';
      const pending=eligible().length;
      batch.hidden=!drafts||!pending;
      batch.textContent='Accept '+pending+' pending';
    }
    function show(id){
      const c=cards().find(item=>item.id===id);
      selected=c?.id||null;
      view.hidden=!c;
      if(!c){total.textContent='No cards match these filters.';return;}
      jump.value=c.id;
      const i=jump.selectedIndex;
      total.textContent='Card '+(i+1)+' of '+jump.options.length+' in this selection';
      prev.disabled=i===0;next.disabled=i===jump.options.length-1;
      const shown=exam(c);
      topic.textContent=c.topic;front.textContent=shown.front;back.textContent=shown.back;
      original.hidden=reference.hidden=!shown.source;
      reference.textContent=shown.source?'Exam answer · '+shown.source:'';
      original.open=false;
      originalText.textContent=shown.source?c.front+'\n\n'+c.back:'';
      visible.textContent=withdrawn.has(c.id)?'Pending withdrawal':live.has(c.id)?'Published':
        ({accept:'Ready to publish',edit:'Needs edits',skip:'Skipped'})[decision(c.id)]||'Pending';
      choices.hidden=noteLabel.hidden=!drafts;
      for(const b of choices.children){
        b.setAttribute('aria-pressed',String(b.dataset.choice===decision(c.id)));
        b.disabled=b.dataset.choice==='accept'&&live.has(c.id)&&decision(c.id)==='accept';
      }
      note.value=review.get(c.id)?.note||'';
      remove.hidden=!live.has(c.id);
      remove.textContent=withdrawn.has(c.id)?'Keep published':'Withdraw card';
    }
    function render(){
      summary();
      const list=matches();
      jump.replaceChildren();
      for(const c of list)add(jump,'option',c.id+' · '+exam(c).front).value=c.id;
      show(list.some(c=>c.id===selected)?selected:list[0]?.id);
    }
    function move(delta){
      const option=jump.options[jump.selectedIndex+delta];
      if(option)show(option.value);
    }
    function lock(value){
      busy=controls.disabled=value;
      wrap.setAttribute('aria-busy',String(value));
    }
    function snapshot(data){
      // If another session withdrew a card, an old acceptance in this tab
      // must not put it back the next time we publish an unrelated change.
      const incoming=new Map(data.cards.map(c=>[c.id,c]));
      for(const id of live.keys()){
        if(!incoming.has(id)&&review.get(id)?.decision==='accept')setDecision(id,'');
      }
      stamp=data.stamp;
      live=incoming;warning.hidden=true;
      withdrawn.clear();stale=false;loaded=true;body.hidden=false;
      reload.textContent='Reload published cards';
      updateTopics();render();
    }
    async function read(){
      if(!current()||busy)return;
      if(withdrawn.size&&!window.confirm('Reload the class list and clear your pending withdrawals? Your review decisions will stay in this tab.'))return;
      lock(true);tell('Checking published cards…');
      try{
        const data=await cloud.paperCards();
        if(!current())return;
        snapshot(data);tell('');
      }catch{
        if(!current())return;
        stale=true;publish.disabled=true;warning.hidden=false;
        reload.textContent='Retry';
        tell('Could not verify the published cards. Reload before publishing.',true);
      }finally{if(current())lock(false);}
    }
    async function importFile(file,isReview){
      if(!loaded||isReview&&!drafts)return;
      lock(true);
      try{
        if(file.size>2400000)throw Error();
        const text=await file.text();
        if(!current())return;
        if(isReview){
          const saved=await pack.restore(text);
          if(!current())return;
          if((review.size||withdrawn.size)&&!window.confirm('Replace local decisions and notes? Pending withdrawals will be cleared. Published cards stay live.'))return;
          review=saved;dirty=false;withdrawn.clear();
          tell('Review restored. Check the changes before publishing.');
        }else{
          const data=await pack.load(text);
          if(!current())return;
          drafts=data.cards;
          tell('Card pack opened. Choose cards for G12 or restore a review.');
        }
        search.value='';chapter.value=topicFilter.value=filter.value=length.value='all';
        updateTopics();render();
      }catch{
        if(current())tell(isReview?'Choose a review exported for this revision. Your current decisions are unchanged.':
          'Choose the original Paper-3-PR-1.json file. Your class list is unchanged.',true);
      }finally{if(current())lock(false);}
    }
    function exportFile(){
      const url=URL.createObjectURL(new Blob([pack.exportReview(review)],{type:'application/json'}));
      const a=add(wrap,'a');a.href=url;a.download='PR-1-review.json';a.click();a.remove();
      setTimeout(()=>URL.revokeObjectURL(url),20000);
      dirty=false;summary();
      tell('Check your downloads before leaving. Withdrawals are separate from the review file.');
    }
    async function send(){
      if(stale||!loaded)return;
      const pending=additions();
      if(!pending.length&&!withdrawn.size)return;
      const kept=Array.from(live.values()).filter(c=>!withdrawn.has(c.id));
      const rows=[...kept,...pending].map(({id,topic,front,back})=>({id,topic,front,back}));
      if(!window.confirm('Publish to signed-in G12 students? Add '+quantity(pending.length)+', withdraw '+quantity(withdrawn.size)+' and keep '+quantity(kept.length)+'. Private notes stay on this device.'))return;
      lock(true);tell('Publishing to G12…');
      try{
        const data=await cloud.publishPaperCards(rows,stamp);
        if(!current())return;
        snapshot(data);tell('G12 now has '+quantity(live.size)+'.');
      }catch(error){
        if(!current())return;
        stale=true;publish.disabled=true;warning.hidden=false;
        tell(error?.code==='conflict'?'The class list changed elsewhere. Reload and review the changes before publishing.':
          'Publication could not be verified. Reload to check the class list before trying again.',true);
      }finally{if(current())lock(false);}
    }
    const unload=e=>{if(dirty||withdrawn.size){e.preventDefault();e.returnValue=true;}};
    const openPanel=()=>{if(host.open&&!loaded)read();};
    window.addEventListener('beforeunload',unload);
    host.addEventListener('toggle',openPanel);
    stopSession=()=>{
      active=false;
      window.removeEventListener('beforeunload',unload);
      host.removeEventListener('toggle',openPanel);
      host.open=false;wrap.remove();
      drafts=null;live.clear();review.clear();withdrawn.clear();
    };
    if(globalThis.location?.hash==='#paper-card-teacher'){
      host.open=true;
      host.querySelector('summary')?.focus({preventScroll:true});
      host.scrollIntoView({block:'start'});
    }
    openPanel();
  }
  return Object.freeze({start,stop});
})();
