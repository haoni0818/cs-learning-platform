'use strict';

// Private question images live in this view only. Neither the class profile
// synchroniser nor the Week 1 submission code receives any part of a pack.
window.PaperPack=(()=>{
  const MiB=1024*1024, maxFile=16*MiB, maxImage=2*MiB, maxAnswer=4000, maxVersions=10;
  const prefix='data:image/png;base64,';
  const code=/^CS-[A-Z0-9]{8}$/;
  const keys=(obj,names)=>obj && typeof obj==='object' && !Array.isArray(obj) &&
    Object.keys(obj).length===names.length && names.every(k=>Object.hasOwn(obj,k));
  const valid=(ok,msg='Choose a valid paper JSON file from your teacher.')=>{
    if(!ok)throw Error(msg);
  };
  const formatTime=iso=>new Date(iso).toLocaleString('en-GB',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Shanghai'});
  const timestamp=v=>typeof v==='string' && Number.isFinite(Date.parse(v)) && new Date(v).toISOString()===v;
  const field=v=>typeof v==='string' && v.length<=maxAnswer && !/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(v);
  const attempted=text=>!!text.replace(/\((?:[a-d]|i{1,3})\)/g,'').trim();
  const shanghai=new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Shanghai',day:'numeric',month:'short',
    hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
  const receivedAt=value=>timestamp(value)?shanghai.format(new Date(value))+' Shanghai':'';
  let guard;
  const prepareLeave=()=>!guard||guard.check();
  const stop=()=>guard?.dispose();

  // Read the dimensions before handing any compressed bytes to the browser.
  // The teacher tool writes a single still PNG and no text or profile chunks.
  function png(url) {
    valid(typeof url==='string' && url.startsWith(prefix) && url.length<=prefix.length+4*Math.ceil(maxImage/3));
    const data=url.slice(prefix.length);
    let binary;
    try{binary=atob(data);}catch{valid(false);}
    valid(binary.length>=57 && binary.length<=maxImage && btoa(binary)===data &&
      binary.startsWith('\x89PNG\r\n\x1a\n'));
    const bytes=new Uint8Array(binary.length);
    for(let i=0;i<binary.length;i++)bytes[i]=binary.charCodeAt(i);
    const view=new DataView(bytes.buffer);
    const width=view.getUint32(16), height=view.getUint32(20);
    valid(width && height && width<=12000 && height<=12000 && width*height<=16000000);
    let pixels=0, end=false;
    for(let pos=8;pos<bytes.length;){
      valid(pos+12<=bytes.length);
      const length=view.getUint32(pos),type=binary.slice(pos+4,pos+8);
      if(pos===8)valid(type==='IHDR' && length===13);
      else if(type==='IDAT')pixels+=length;
      else if(type==='IEND'){
        valid(pixels>0 && length===0 && pos+12===bytes.length);
        end=true;
      }else valid(type==='pHYs' && !pixels && length===9);
      pos+=12+length;
    }
    valid(end);
    return {width,height,blob:new Blob([bytes],{type:'image/png'})};
  }

  async function parse(file) {
    valid(file && /\.json$/i.test(file.name) && file.size>0 && file.size<=maxFile,
      'Choose a paper JSON file of up to 16 MB.');
    let input;
    try{
      const buffer=await file.arrayBuffer();
      valid(buffer.byteLength===file.size);
      input=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(buffer));
    }catch{valid(false);}
    return parsePack(input);
  }

  function parsePack(input) {
    return readPack(input,false);
  }

  // Only the authenticated class adapter can supply a lossless transport
  // variant. Private files and the public parsePack API stay PNG-only.
  function readPack(input,fromCloud) {
    valid(keys(input,['format','title','items']) && input.format==='cs-paper-pack-v1');
    const {title,items}=input;
    valid(typeof title==='string' && title.trim()===title &&
      /^[A-Za-z0-9][A-Za-z0-9 .,&()'·–-]{0,59}$/.test(title) && !/CS-[A-Z0-9]{8}/i.test(title));
    valid(Array.isArray(items) && items.length>=1 && items.length<=12);
    valid(JSON.stringify(input).length<=maxFile);
    const seen=new Set();
    const questions=items.map(item=>{
      valid(keys(item,['id','marks','images']));
      const {id,marks,images}=item;
      valid(typeof id==='string' && /^9618_[sw][0-9]{2}_[1-4][1-3]_q[1-9][0-9]?$/.test(id) && !seen.has(id));
      valid(Number.isInteger(marks) && marks>0 && marks<=100);
      valid(Array.isArray(images) && images.length===1);
      seen.add(id);
      const url=images[0];
      if(fromCloud&&typeof url==='string'&&url.startsWith('data:image/webp;base64,')){
        const {width,height,blob}=window.ClassCloud.losslessImage(url);
        valid(blob.type==='image/webp');
        return {id,marks,width,height,blob};
      }
      return {id,marks,...png(url)};
    });
    return {title,items:questions};
  }

  async function decode(item) {
    let image;
    try{image=await createImageBitmap(item.blob);}catch{throw Error('Could not read an image. Ask for a fresh paper file or try a newer browser.');}
    if(image.width!==item.width || image.height!==item.height){image.close();valid(false);}
    return image;
  }

  function validDraft(d,ids){
    return keys(d,['base','current','updated','answers'])&&ids.includes(d.current)&&timestamp(d.updated)&&
      keys(d.answers,ids)&&ids.every(id=>field(d.answers[id]))&&Number.isInteger(d.base)&&d.base>=0&&d.base<=maxVersions;
  }
  // Read only the signed-in student's existing local class-paper archive.
  // Never create a second draft, send the answers, or use a similarly named
  // guest file as evidence of progress. Question order comes from the pack.
  function localDraft(profile,storageKey,expected){
    if(!code.test(profile)||!storageKey||!expected?.length)return null;
    const prefix=storageKey+':paper-v1:';
    const start=prefix+JSON.stringify([profile,true]).slice(0,-1)+',';
    try{
      let result=null;
      for(let i=0;i<localStorage.length;i++){
        const key=localStorage.key(i);
        if(!key?.startsWith(start))continue;
        const parts=JSON.parse(key.slice(prefix.length)),ids=parts?.[3];
        if(!Array.isArray(parts)||parts.length!==4||parts[0]!==profile||parts[1]!==true||
          !Array.isArray(ids)||ids.length!==expected.length||!expected.every(id=>ids.includes(id)))continue;
        const stored=JSON.parse(localStorage.getItem(key));
        if(!keys(stored,['versions','draft'])||!Array.isArray(stored.versions)||stored.versions.length)throw Error();
        const d=stored.draft;
        if(d===null)continue;
        if(!validDraft(d,ids)||result)throw Error();
        const answered=ids.filter(id=>attempted(d.answers[id])).length;
        if(answered||d.base)result={ids,draft:d,answered};
      }
      return result;
    }catch{return {unavailable:true};}
  }
  function draftInfo(profile,storageKey,expected){
    const copy=localDraft(profile,storageKey,expected);
    if(!copy?.draft)return copy;
    const {ids,draft,answered}=copy;
    return {base:draft.base,question:ids.indexOf(draft.current)+1,answered};
  }

  function archive(pack,{profile,storageKey,cloud,due,draftUnavailable},versions=[],accountDraft=null) {
    valid(typeof profile==='string' && code.test(profile) && typeof storageKey==='string' && storageKey.length,
      'Select a student or local profile before opening a paper.');
    const ids=pack.items.map(q=>q.id);
    const paper=JSON.stringify([profile,!!cloud,pack.title,ids]);
    const key=storageKey+':paper-v1:'+paper,origin=storageKey+':paper-origin-v1:'+paper;
    const check=answers=>keys(answers,ids)&&ids.every(id=>field(answers[id]));
    const same=(a,b)=>!!a && !!b && ids.every(id=>a[id]===b[id]);
    const inspect=state=>{
      valid(keys(state,['versions','draft']) && Array.isArray(state.versions) && state.versions.length<=maxVersions);
      state.versions.forEach((v,i)=>{
        valid(keys(v,['version','submitted','answers']) && v.version===i+1 && timestamp(v.submitted) &&
          check(v.answers) && ids.some(id=>v.answers[id].trim()));
      });
      const d=state.draft;
      valid(d===null || validDraft(d,ids));
      return state;
    };
    let previous,work,remote=null,reviewed=false,reset=false;
    const resetKey=d=>'reset:'+d.base+':';
    const atBaseline=()=>!work.draft||!work.draft.base&&!ids.some(id=>work.draft.answers[id].trim());
    const validCopy=d=>keys(d,['base','current','answers','stamp'])&&d.base===work.versions.length&&
      d.base<maxVersions&&ids.includes(d.current)&&check(d.answers)&&ids.some(k=>d.answers[k].trim())&&
      typeof d.stamp==='string'&&Number.isFinite(Date.parse(d.stamp));
    const latest=()=>work.versions.at(-1);
    try{
      previous=localStorage.getItem(key);
      work=previous===null ? {versions:[],draft:null} : inspect(JSON.parse(previous));
      if(cloud){
        // Confirmed class versions come from the teacher service. Only the
        // current draft is retained locally, under a separate storage key.
        inspect({versions,draft:null});work.versions=versions;
        if(accountDraft)valid(validCopy(accountDraft));
        if(work.draft?.base<versions.length && same(work.draft.answers,latest()?.answers)){
          work.draft=null;
          // A response may have been lost after the server received this
          // exact draft. Do not keep offering it as unsent on Today.
          try{unchanged();localStorage.removeItem(key);previous=null;localStorage.removeItem(origin);}catch{}
        }
      }
      valid(!work.draft||work.draft.base<=work.versions.length);
      if(cloud&&accountDraft){
        remote=accountDraft;
        const stamp=previous===null?null:localStorage.getItem(origin);
        if(!due&&atBaseline()&&stamp?.startsWith(resetKey(remote))){
          // A local reset belongs to the observed account draft only. If
          // another device has edited it, compare before using either copy.
          reset=true;
          reviewed=stamp===resetKey(remote)+remote.stamp;
        }else if(atBaseline()){
          // Open in memory. A student reading a draft on another device need
          // not leave a second stored copy just by opening Homework.
          work.draft={base:remote.base,current:remote.current,answers:{...remote.answers},
            updated:new Date(remote.stamp).toISOString()};
          reviewed=true;
        }else{
          reviewed=work.draft.base===remote.base&&(same(work.draft.answers,remote.answers)||
            stamp===remote.stamp);
        }
      }
    }catch{throw Error('Cannot open saved answers safely. Check access and browser storage before continuing.');}
    const places=window.PaperParts?.places?.(key,work.draft);
    function unchanged(){
      valid(localStorage.getItem(key)===previous,'Another tab changed this paper. Copy any unsaved text and reopen it.');
    }
    function save(state,replace=false){
      const text=JSON.stringify(inspect(cloud?{versions:[],draft:state.draft}:state));
      const hadEdits=!atBaseline();
      unchanged();
      localStorage.setItem(key,text);
      previous=text;work=state;
      places?.updated(state.draft,replace);
      rememberOrigin(hadEdits);
    }
    // Store version metadata only. Timed papers must still show whatever is
    // queued for submission if removing a reset draft was interrupted.
    function rememberOrigin(hadEdits=false){
      if(!cloud)return;
      try{
        unchanged();
        // Moving between questions also saves the position. A failed account
        // read must not erase an earlier reset. For a new reset, omit the
        // unverified stamp so a later account copy always needs comparison.
        if(draftUnavailable&&!due&&!remote&&atBaseline()){
          if(hadEdits)localStorage.setItem(origin,resetKey({base:work.versions.length}));
          return;
        }
        if(remote&&reviewed&&(work.draft||!due))localStorage.setItem(origin,(!due&&atBaseline()?resetKey(remote):'')+remote.stamp);
        else localStorage.removeItem(origin);
      }catch{/* The answer archive itself was already saved. */}
    }
    const compare=()=>!!remote&&!reviewed&&(reset||!!work.draft&&!same(work.draft.answers,remote.answers));
    function applyCopy({current,answers}){
      valid(!pending&&!stale()&&remote&&check(answers)&&ids.includes(current));
      writeDraft(current,answers,!same(work.draft?.answers,answers));
      reviewed=true;
      rememberOrigin();
    }
    async function syncCopy(remove=false,background=false){
      valid(!pending&&!unconfirmed&&!stale()&&!compare()&&cloud,'Compare your drafts first.');
      unchanged();
      const d=work.draft;
      pending=background?'background':true;
      try{
        if(remove){
          valid(remote);
          await cloud.removeDraft(remote.stamp);
          remote=null;
        }else{
          valid(d&&ids.some(id=>d.answers[id].trim()),'Add an answer before saving.');
          const copy=await cloud.saveDraft({base:d.base,current:d.current,answers:{...d.answers}},remote?.stamp??null);
          valid(validCopy(copy)&&same(copy.answers,d.answers)&&copy.current===d.current);
          remote=copy;
        }
        reviewed=true;
        rememberOrigin();
      }finally{pending=false;}
    }
    // A draft can predate multiple confirmed revisions. Compare each answer
    // with the exact version it started from. A first draft starts blank.
    const stale=()=>work.draft?.base<work.versions.length;
    function merge(){
      if(!stale())return null;
      const d=work.draft,base=work.versions[d.base-1]?.answers;
      const answers={...latest().answers},conflicts=[];
      for(const id of ids){
        const before=base?.[id]??'',mine=d.answers[id];
        if(mine===before||mine===answers[id])continue;
        if(answers[id]===before)answers[id]=mine;
        else conflicts.push(id);
      }
      return {answers,conflicts};
    }
    function writeDraft(current,answers,replace=false){
      const draft=same(answers,latest()?.answers)?null:
        {base:work.versions.length,current,updated:new Date().toISOString(),answers:{...answers}};
      save({versions:work.versions,draft},replace);
    }
    function rebase(choices={}){
      const plan=merge();
      if(!plan)return;
      valid(keys(choices,plan.conflicts),'Choose an answer for every conflict first.');
      for(const id of plan.conflicts){
        valid(['draft','latest'].includes(choices[id]),'Choose which answer to keep.');
        if(choices[id]==='draft')plan.answers[id]=work.draft.answers[id];
      }
      writeDraft(work.draft.current,plan.answers,true);
      if(remote&&same(work.draft?.answers,remote.answers)){
        reviewed=true;
        rememberOrigin();
      }else if(remote&&!work.draft){
        work.draft={base:remote.base,current:remote.current,answers:{...remote.answers},
          updated:new Date(remote.stamp).toISOString()};
        reviewed=true;
      }
    }
    function draft(current,answers){
      valid(!stale(),'Compare your draft with the latest version before editing.');
      valid(!unconfirmed&&(!pending||pending==='background')&&!compare(),'Compare your drafts before editing.');
      valid(check(answers),'Use plain text, up to 4,000 characters per answer.');
      writeDraft(current,answers);
    }
    let pending=false,unconfirmed=null;
    function confirmed(row){
      work={versions:[...work.versions,row],draft:null};
      places?.updated(null);
      remote=unconfirmed=null;
      // Never erase a draft edited in a second tab while awaiting confirmation.
      try{
        unchanged();localStorage.removeItem(key);previous=null;localStorage.removeItem(origin);
      }catch{/* The server receipt still stands if local cleanup is unavailable. */}
    }
    async function checkReceipt(){
      valid(!pending&&unconfirmed&&cloud?.checkReceipt,'Reopen the paper to check your submission.');
      pending=true;
      try{
        // Match the original version, device time and every answer. Only a
        // verified missing record allows a fresh, student-initiated attempt.
        const receipt=await cloud.checkReceipt(unconfirmed);
        if(receipt===null){unconfirmed=null;return null;}
        valid(timestamp(receipt?.received));
        confirmed(unconfirmed);
        return receipt;
      }finally{pending=false;}
    }
    async function submit(){
      valid(!unconfirmed,'Check your receipt before trying again.');
      valid(!stale(),'Compare your draft with the latest version before submitting.');
      valid(!compare(),'Compare your drafts before submitting.');
      const answers=work.draft?.answers;
      valid(answers||!latest(),'Change an answer to submit a new version.');
      valid(!pending && answers && ids.some(id=>answers[id].trim()),'Answer at least one question first.');
      valid(!same(answers,latest()?.answers),'Change an answer to submit a new version.');
      valid(work.versions.length<maxVersions,'The limit of 10 versions has been reached.');
      const row={version:work.versions.length+1,submitted:new Date().toISOString(),answers:{...answers}};
      if(!cloud)return save({versions:[...work.versions,row],draft:null});
      // A revision opened directly from an account draft may still be in
      // memory only. Keep a device copy before making the hand-in request.
      if(cloud.checkReceipt&&!same(JSON.parse(previous)?.draft?.answers,answers))save(work);
      else unchanged();
      pending=true;
      let receipt;
      try{
        receipt=await cloud.submit(row,remote?.stamp??null);
        if(receipt===false||cloud.checkReceipt&&!timestamp(receipt?.received))throw Error();
      }catch(e){
        if(cloud.checkReceipt)unconfirmed=row;
        if(e?.code==='conflict')throw e;
        if(!cloud.checkReceipt)throw Error('Submission not confirmed. Your draft stays on this device. Check your connection and reopen this paper before trying again.');
        throw Object.assign(Error('Submission not confirmed. Check the receipt before trying again.'),
          {code:'unconfirmed',reason:e?.code,sendCode:e?.sendCode,receiptCode:e?.receiptCode});
      }finally{pending=false;}
      confirmed(row);
      return receipt;
    }
    function exportFile(){
      valid(latest());
      if(!cloud)unchanged();
      const {versions}=inspect(cloud?work:JSON.parse(previous));
      return {format:'cs-paper-submission-v1',profile,title:pack.title,versions};
    }
    return {
      draft,submit,checkReceipt,exportFile,latest,rebase,syncCopy,applyCopy,
      places,
      get savedHere(){
        try{unchanged();return !!work.draft&&!!previous;}
        catch{return false;}
      },
      get comparison(){
        if(!compare()||stale())return null;
        return {local:{current:this.current,answers:this.answers},remote,reset,baseline:latest()?.answers??{}};
      },
      get resetComparison(){
        if(due||!remote||!reviewed||pending||unconfirmed||stale()||!atBaseline()||same(this.answers,remote.answers))return null;
        return {local:{current:this.current,answers:this.answers},remote,reset:true,baseline:latest()?.answers??{}};
      },
      get copy(){
        const d=work.draft;
        return {saved:!!remote,matches:!!d&&!!remote&&same(d.answers,remote.answers),
          changed:!!d&&ids.some(id=>d.answers[id].trim())&&!same(d.answers,latest()?.answers),
          current:remote?.current,stamp:remote?.stamp};
      },
      get current(){return work.draft?.current ?? ids[0];},
      get answers(){return {...((work.draft || latest())?.answers ?? Object.fromEntries(ids.map(id=>[id,''])))};},
      get editing(){return !!work.draft || !latest();},
      get stale(){return stale();},
      get conflicts(){return merge()?.conflicts??[];},
    };
  }

  // This is a view of the current draft. Editing a response says nothing
  // about its correctness, and neither grades nor text belong in the plan.
  function plan(pack,book,marked){
    if(!Array.isArray(pack?.items)||typeof book?.latest!=='function'||book.stale||
       !Number.isInteger(marked?.version)||marked.version<1||marked.version>=maxVersions||
       !Array.isArray(marked.review)||!marked.review.length)return null;
    const latest=book.latest();
    if(latest?.version!==marked.version)return null;
    const answers=book.answers,review=new Set(marked.review);
    const indices=[],edited=[],remaining=[];
    const content=text=>text.trim().replace(/\r\n?/g,'\n');
    for(const [i,q] of pack.items.entries()){
      const id=q?.id,mark=marked.items?.[id]?.mark;
      const before=latest.answers?.[id],draft=answers?.[id];
      if(!id||!Number.isInteger(q.marks)||q.marks<1||!Number.isInteger(mark)||mark<0||mark>q.marks||
         review.has(i)!==(mark<q.marks)||!field(before)||!field(draft))return null;
      if(mark===q.marks)continue;
      indices.push(i);
      const value=content(draft);
      if(value&&value!==content(before))edited.push(i);
      else remaining.push(i);
    }
    if(indices.length!==marked.review.length)return null;
    const current=book.editing?pack.items.findIndex(q=>q.id===book.current):0;
    if(current<0)return null;
    const resume=remaining.find(i=>i>=current)??remaining[0]??null;
    return {indices,edited,remaining,resume};
  }

  // A return is a complete set of marks for exactly one submitted version.
  // Keep it separate from the archive, including exports and local drafts.
  function returnedMarks(pack,versions,rows){
    const result=new Map();
    if(!Array.isArray(rows)||rows.length>maxVersions)return result;
    const ids=pack.items.map(q=>q.id);
    const maximum=pack.items.reduce((n,q)=>n+q.marks,0);
    for(const row of rows){
      if(!keys(row,['version','stamp','items']))continue;
      const {version,items}=row;
      // Firestore UTC update times can include microseconds or omit fractions.
      const stamp=typeof row.stamp==='string'&&row.stamp.replace(/:(\d\d)(?:\.(\d{1,9}))?Z$/,
        (_,seconds,fraction='')=>':'+seconds+'.'+fraction.padEnd(3,'0').slice(0,3)+'Z');
      if(!Number.isInteger(version)||versions[version-1]?.version!==version||!timestamp(stamp)||
        rows.filter(r=>r?.version===version).length!==1||!keys(items,ids))continue;
      let score=0;
      const review=[];
      if(!pack.items.every((q,i)=>{
        const value=items[q.id];
        if(!keys(value,['mark','comment'])&&!keys(value,['mark','comment','skill']))return false;
        const {mark,comment}=value;
        if(!Number.isInteger(mark)||mark<0||mark>q.marks||
          !field(comment)||comment.length>400||/[\x80-\x9f]/.test(comment))return false;
        if(Object.hasOwn(value,'skill')&&(mark===q.marks||!Number.isInteger(value.skill)||
          value.skill<0||value.skill>=24))return false;
        score+=mark;
        if(mark<q.marks)review.push(i);
        return true;
      }))continue;
      result.set(version,{version,stamp,items,review,score,maximum});
    }
    return result;
  }

  function render(host,{add,button,back,profile,storageKey,cloud,practise,focus,recall,progress,resume,due='',modes={},showNotes=false,initialQuestion=null}){
    stop();
    const root=add(host,'section','paper-pack');
    const head=add(root,'div','pp-bar');
    const leave=button(head,'pp-link','‹ Back',close);
    const scope=add(head,'small','pp-note');
    const overview=button(head,'pp-link pp-all-questions','',()=>{if(!sending&&!overview.hidden)review();});
    overview.hidden=true;
    const desk=window.StudyDesk;
    const expired=()=>!!desk&&desk.closed(due);
    const weekOne=cloud&&!due&&window.WeekOneStudent;
    const dueLabel=cloud&&add(head,'span','sd-due',due?'Due '+due+' at 23:59 Shanghai':weekOne?.due||'Due Wed 30 Dec · 23:59 Shanghai');

    const error=add(root,'p','pp-error');
    error.setAttribute('role','alert');
    const page=add(root,'div','pp-sheet');
    let pack,book,answers,current,loading=false,dirty=false,sending=false,rebased=false;
    let draftUnavailable=false;
    const notebook=desk?.notes(head,profile,()=>pack?pack.title+' · Q'+((current??0)+1):'Original past papers');
    let feedback=new Map(),feedbackUnavailable=false,returnTimer=null,stopLayout=null;
    const received=new Map();
    let automatic=[],timer,syncing,again=false,checkedDeadline=false;
    let autoSave=false;
    const syncLabel=add(root,'div','sd-sync');
    if(desk)page.before(syncLabel);
    function schedule(){
      if(!desk||(!due&&!autoSave)||!cloud?.saveDraft||expired()||draftUnavailable)return;
      clearTimeout(timer);again=true;
      syncLabel.textContent='Saved here · Syncing…';
      timer=setTimeout(sync,Math.max(0,Math.min(450,desk.cutoff(due)-Date.now()-2500)));
    }
    async function sync(){
      clearTimeout(timer);
      if(syncing)return syncing;
      if(!again||expired()||!book||draftUnavailable){again=false;return;}
      const local=book;
      syncing=(async()=>{
        try{
          while(again&&book===local&&!expired()){
            again=false;
            const copy=local.copy;
            if(copy.changed&&!copy.matches)await local.syncCopy(false,true);
            else if(due&&copy.saved&&!copy.changed)await local.syncCopy(true,true);
          }
          if(book!==local||expired())return;
          syncLabel.textContent=local.copy.matches?
            (due?'Synced · Your latest draft will be submitted at the deadline':'Saved to your account · Not submitted'):
            local.copy.saved?'Your previous account draft is still available.':'No new answers to save';
          page.querySelector('.pp-transfer')?.refresh?.();
        }catch(e){
          if(book!==local)return;
          syncLabel.textContent='Account save unconfirmed. Your answers are still on this device. Reopen the assignment to compare.';
          again=false;if(e.code==='conflict')draftUnavailable=true;
        }
      })();
      try{await syncing;}finally{syncing=null;}
    }
    const available=()=>root.isConnected;
    function showError(e){
      error.textContent=e?.name==='Error'?e.message:'Could not save on this device. Check browser storage and try again.';
      error.scrollIntoView({block:'nearest'});
    }
    function clear(){
      overview.hidden=true;scope.hidden=false;
      stopLayout?.();stopLayout=null;
      if(returnTimer!==null){clearTimeout(returnTimer);returnTimer=null;}
      root.querySelector('.pp-view')?.dispose?.();
      const canvas=page.querySelector('canvas');
      if(canvas)canvas.width=0;
      page.replaceChildren();error.textContent='';
    }
    function release(){
      if(timer)clearTimeout(timer);again=false;clear();feedback.clear();received.clear();feedbackUnavailable=false;pack=book=answers=null;
      paperToken=null;
      dirty=loading=rebased=draftUnavailable=false;
    }
    function close(){
      if(sending || (dirty&&!save(current)))return;
      if(again||syncing){sync().then(()=>{if(available())close();});return;}
      if(pack&&!cloud){start();return;}
      release();back();
    }
    // Keep a small, in-memory hint for Today. Never send draft text, teacher
    // feedback or a list of edits to the synced practice profile.
    function reportProgress(){
      if(!cloud||!progress||!available())return;
      const v=book.latest()?.version;
      const path=plan(pack,book,feedback.get(v));
      progress(path?.edited.length?{version:v,resume:path.resume,
        ids:path.indices.map(i=>pack.items[i].id),edited:path.edited.map(i=>pack.items[i].id)}:null);
    }
    // The position belongs to this history entry only. A new visit from
    // Today, a different profile or a newer submission gets its own view.
    let paperToken;
    function rememberView(view,index){
      if(!paperToken||!book||!available()||window.location?.hash!=='#homework')return;
      try{
        const entry={...window.history.state};
        if(view)entry.paperView={token:paperToken,version:book.latest()?.version??0,view,index};
        else delete entry.paperView;
        window.history.replaceState(entry,'');
      }catch{/* A blocked history API must not interrupt editing. */}
    }
    function restoreView(){
      if(!paperToken||focus||resume!=null||book.stale||book.comparison)return false;
      const version=book.latest()?.version??0;
      let saved;
      try{saved=window.history.state?.paperView;}catch{return false;}
      if(initialQuestion==null&&saved?.token===paperToken&&saved.version===version){
        const {view,index}=saved;
        if(view==='receipt'&&version){receipt();return true;}
        if(Number.isInteger(index)&&pack.items[index]){
          if(view==='view'&&version)initialQuestion=pack.items[index].id;
          if(version<maxVersions&&['edit','revise','review'].includes(view)){
            const revision=view==='review'&&version?'review':view==='revise'&&feedback.has(version);
            edit(index,revision);return true;
          }
        }
      }
      const index=pack.items.findIndex(q=>q.id===initialQuestion);
      if(index>=0&&version){
        if(feedback.has(version)){initialQuestion=null;markedQuestion(version,index);return true;}
        rememberView('view',index);
      }
      return false;
    }
    async function open(data,versions,anchor,returns,unavailable,times,copy){
      // Decode one at a time, releasing the full-size surface immediately.
      // A corrupt later question must not leave an unusable assignment.
      for(const item of data.items){
        if(!anchor.isConnected)return;
        // The cloud adapter already decoded each WebP and chose a PNG
        // fallback where necessary. The displayed page is checked again.
        if(item.blob.type==='image/webp')continue;
        (await decode(item)).close();
      }
      if(!anchor.isConnected)return;
      const local=archive(data,{profile,storageKey,cloud,due,draftUnavailable},versions,copy);
      pack=data;book=local;
      current=Math.max(0,pack.items.findIndex(q=>q.id===book.current));
      if(showNotes)notebook?.open(true);
      if(cloud&&due)syncLabel.textContent=expired()?'':cloud.saveDraft?
        'Answers save automatically. At the deadline, your latest synced draft will be submitted even if incomplete. Empty drafts are skipped.':'Local preview · Automatic submissions stay in this browser';
      if(cloud){
        for(const {version} of versions)if(timestamp(times?.[version]))received.set(version,times[version]);
        feedback=returnedMarks(data,versions,returns);
        feedbackUnavailable=unavailable===true||(returns!=null&&(!Array.isArray(returns)||feedback.size!==returns.length));
      }
      if(cloud&&!due&&window.location?.hash==='#homework'&&local.places?.paperToken){
        const token=await local.places.paperToken();
        if(!anchor.isConnected||book!==local||window.location.hash!=='#homework')return;
        paperToken=token;
        if(restoreView()){reportProgress();return;}
      }
      if(desk&&due){
        const lock=()=>{
          if(book!==local)return;
          if(sending){setTimeout(lock,150);return;}
          dueLabel.textContent='Closed · '+due+' at 23:59 Shanghai';
          dueLabel.classList.add('expired');
          closedView(current??0);
          if(!checkedDeadline&&cloud?.saveDraft&&book.editing&&!dirty&&book.copy.matches){
            checkedDeadline=true;
            setTimeout(()=>{if(book===local&&available())start();},6000);
          }
        };
        desk.watch(root,desk.cutoff(due),lock);
        if(expired())return;
      }
      // A protected duplicate can point at this assignment without being
      // the same question. Only an exact pack id gets a question-level link.
      const jump=pack.items.findIndex(q=>q.id===initialQuestion);
      initialQuestion=null;
      if(!cloud)leave.textContent='‹ Close paper';
      else{
        reportProgress();
        const direct=jump>=0&&!due&&!focus&&resume==null&&!book.stale;
        const version=focus?.version,index=pack.items.findIndex(q=>q.id===focus?.id);
        focus=null;
        if(feedback.has(version)&&index>=0)return markedQuestion(version,index);
        const marked=feedback.get(book.latest()?.version);
        if(book.comparison)return edit(pack.items.findIndex(q=>q.id===book.current));
        if(marked&&resume==='draft'&&book.editing&&marked.version<maxVersions){
          return edit(pack.items.findIndex(q=>q.id===book.current));
        }
        if(direct&&book.latest()){
          current=jump;
          return marked?markedQuestion(marked.version,jump):submittedQuestion(jump);
        }
        if(marked){
          const path=resume===marked.version?plan(pack,book,marked):null;
          resume=null;
          if(path?.edited.length)return path.resume==null?reviewDraft():markedQuestion(marked.version,path.resume);
          return receipt();
        }
      }
      if(!book.editing||book.latest()?.version===maxVersions)return receipt();
      edit(jump>=0?jump:pack.items.findIndex(q=>q.id===book.current));
    }
    function closedView(i){
      current=i;again=false;
      const item=pack.items[i];
      heading('Read only · Q'+(i+1)+' / '+pack.items.length);
      showImage(item);
      const box=add(page,'section','pp-response sd-closed');
      const last=book.latest();
      syncLabel.textContent=automatic.includes(last?.version)?'Auto-submitted · V'+last.version:
        last?'Submission saved · V'+last.version:'No submission receipt yet';
      if(cloud&&cloud.saveDraft)button(box,'pp-link','Refresh receipt',()=>{current=i;start();});
      if(book.editing){
        add(box,'h3','','Draft · Not submitted');
        add(box,'pre','pp-submitted-answer',answers?.[item.id]??book.answers[item.id]);
      }
      if(last){
        add(box,'h3','','Submitted · V'+last.version);
        add(box,'pre','pp-submitted-answer',last.answers[item.id]||'—');
        teacherNote(box,item,last.version);
        const history=add(box,'details','pp-history');
        add(history,'summary','','View submissions');
        for(const row of book.exportFile().versions){
          add(history,'strong','','V'+row.version+' · '+receivedAt(row.submitted));
          add(history,'pre','',row.answers[item.id]||'—');
        }
        button(box,'pp-link','Download submissions',download);
      }
      const bar=add(box,'div','pp-bar');
      if(i)button(bar,'pp-link','‹ Previous',()=>closedView(i-1));
      if(i+1<pack.items.length)button(bar,'primary','Next',()=>closedView(i+1));
    }
    async function start(){
      release();
      leave.textContent='‹ Back';
      scope.textContent=cloud?'Class paper':'This browser only · '+(code.test(profile)?profile:'Guest');
      if(cloud){
        const status=add(page,'p','pp-note','Opening your class paper…');
        status.setAttribute('role','status');
        try{
          const result=await cloud.load();
          if(!status.isConnected)return;
          valid(Array.isArray(result?.versions));
          draftUnavailable=!!result.draftUnavailable;
          automatic=result.automatic||[];
          await open(readPack(result.pack,true),result.versions,status,result.feedback,result.feedbackUnavailable,result.received,result.accountDraft);
        }catch{
          if(!status.isConnected)return;
          status.textContent='Could not open the class paper. Check your sign-in and connection, then try again.';
          button(page,'primary','Try again',start);
          const copy=!due&&localDraft(profile,storageKey,Object.keys(window.ClassCloud?.paperMaxima||{}));
          if(copy?.draft){
            add(page,'p','pp-note','This device has a draft. Downloading it does not submit your answers.');
            backup(page,copy.ids,copy.draft.answers);
          }else button(page,'pp-link','Use a private file instead',()=>{cloud=null;start();});
        }
        return;
      }
      add(page,'span','pp-tag','Private assignment');
      add(page,'h1','','Open a paper');
      add(page,'p','pp-intro','Choose the paper JSON file your teacher shared. Reopen the same file here to continue your draft.');
      const input=add(page,'input');
      input.type='file';input.accept='.json,application/json';input.hidden=true;
      input.setAttribute('aria-label','Paper JSON file');
      const choose=button(page,'primary','Choose paper',()=>input.click());
      add(page,'p','pp-note','Use a private device. Answers stay in this browser, even after sign-out. Download your submission and send it privately to your teacher.');
      input.onchange=async()=>{
        const file=input.files?.[0];input.value='';
        if(!file || loading)return;
        error.textContent='';
        choose.disabled=loading=true;choose.textContent='Opening paper…';
        try{await open(await parse(file),[],input);}
        catch(e){if(input.isConnected)showError(e);}
        finally{loading=choose.disabled=false;choose.textContent='Choose paper';}
      };
    }
    function save(index){
      if(expired()){showError(Error('The deadline has passed. Answers are now read only.'));return false;}
      try{
        book.draft(pack.items[index].id,answers);
        reportProgress();
        dirty=false;error.textContent='';return true;
      }catch(e){dirty=true;showError(e);return false;}
    }
    function heading(title){
      clear();
      add(page,'span','pp-tag',pack.title);
      const h=add(page,'h1','pp-heading',title);
      h.tabIndex=-1;h.focus({preventScroll:true});
      // Keep the site header still when the question is already in view.
      if(root.getBoundingClientRect().top<0)root.scrollIntoView({block:'start'});
    }
    function showImage(item,container=page,editable=false){
      const tools=add(container,'div','pp-bar pp-tools');
      const [,series,paper,no]=item.id.split('_');
      add(tools,'span','pp-note','9618/'+paper+' · '+(series[0]==='s'?'Jun':'Nov')+' 20'+series.slice(1)+' · '+no.toUpperCase());
      const zoom=add(tools,'div','pp-zoom');
      let scale=0;
      const levels=[100,150,200,300,400];
      const less=button(zoom,'','−',()=>resize(scale-1));
      const fit=button(zoom,'pp-fit','100%',()=>resize(0));
      const more=button(zoom,'','+',()=>resize(scale+1));
      less.setAttribute('aria-label','Zoom out');
      more.setAttribute('aria-label','Zoom in');
      fit.setAttribute('aria-label','Fit to width');
      fit.title='Fit to width';
      const frame=add(container,'div','pp-view');
      frame.tabIndex=0;
      frame.setAttribute('role','region');
      frame.setAttribute('aria-label','Question image. Scroll or drag to pan.');
      const stage=editable&&desk?add(frame,'div','sd-stage'):frame;
      const canvas=add(stage,'canvas');
      canvas.setAttribute('role','img');
      canvas.setAttribute('aria-label',item.id+' · Original question');
      // Resize scans to the physical viewport pixels before compositing.
      // Drawing the full raster at phone width loses thin strokes in print.
      let original;
      const paint=()=>{
        if(!original||!frame.isConnected)return;
        const width=Math.min(item.width,Math.ceil(frame.clientWidth*levels[scale]/100*(devicePixelRatio||1)));
        if(!width||canvas.width===width&&canvas.dataset.ready)return;
        canvas.width=width;canvas.height=Math.ceil(width*item.height/item.width);
        const ctx=canvas.getContext('2d');
        valid(ctx,'This browser cannot display the paper. Try a newer browser.');
        ctx.imageSmoothingEnabled=true;
        ctx.imageSmoothingQuality='high';
        ctx.drawImage(original,0,0,width,canvas.height);
        const first=!canvas.dataset.ready;
        canvas.dataset.ready='true';
        if(first)canvas.dispatchEvent?.(new Event('paperpaint'));
      };
      const observer=new ResizeObserver(paint);
      observer.observe(frame);
      frame.dispose=()=>{observer.disconnect();original?.close();original=null;};
      function resize(next){
        if(next<0||next>=levels.length)return;
        const ratio=levels[next]/levels[scale];
        const left=(frame.scrollLeft+frame.clientWidth/2)*ratio;
        const top=(frame.scrollTop+frame.clientHeight/2)*ratio;
        scale=next;
        fit.textContent=levels[next]+'%';
        (stage===frame?canvas:stage).style.width=fit.textContent;
        const keys=frame.querySelector?.('.hw-scan-keys');
        if(keys)keys.style.width=fit.textContent;
        paint();
        less.disabled=scale===0;more.disabled=scale===levels.length-1;
        frame.scrollLeft=left-frame.clientWidth/2;
        frame.scrollTop=top-frame.clientHeight/2;
      }
      resize(0);
      let drag;
      frame.onpointerdown=e=>{
        if(e.pointerType!=='mouse'||e.button!==0||e.target!==canvas)return;
        frame.setPointerCapture(e.pointerId);
        drag={x:e.clientX+frame.scrollLeft,y:e.clientY+frame.scrollTop};
      };
      frame.onpointermove=e=>{
        if(!drag||!frame.hasPointerCapture(e.pointerId))return;
        frame.scrollLeft=drag.x-e.clientX;frame.scrollTop=drag.y-e.clientY;
      };
      frame.onlostpointercapture=()=>{drag=null;};
      decode(item).then(image=>{
        if(!canvas.isConnected){image.close();return;}
        original=image;
        paint();
        if(editable&&desk&&!expired()){
          desk.paper(frame,stage,original,page.querySelector('.pp-answer'),tools,
            profile+':'+pack.title+':'+item.id,modes[item.id]);
        }
      }).catch(e=>{if(canvas.isConnected)showError(e);});
      let previousScale;
      return wide=>{
        if(wide&&frame.clientWidth<600&&scale===0){
          previousScale=scale;
          const top=frame.scrollTop;
          resize(2);
          frame.scrollLeft=0;frame.scrollTop=top*2;
        }else if(!wide&&previousScale!==undefined){
          resize(previousScale);
          previousScale=undefined;
        }
      };
    }
    function feedbackImage(item){
      const media=window.matchMedia?.('(max-width:939px)');
      if(!media)return showImage(item);
      const original=add(page,'details','pp-original');
      const control=add(original,'summary','','Original question');
      let smallOpen=false;
      control.onclick=()=>{if(media.matches)smallOpen=!original.open;};
      const adapt=()=>{original.open=!media.matches||smallOpen;};
      adapt();
      media.addEventListener?.('change',adapt);
      stopLayout=()=>media.removeEventListener?.('change',adapt);
      showImage(item,original);
    }
    function teacherNote(host,item,version,editing=false){
      const comment=feedback.get(version)?.items[item.id].comment.trim();
      if(!comment)return;
      const block=add(host,'div','pp-teacher-note');
      add(block,'strong','',editing?'Teacher comment · Version '+version:'Teacher comment');
      add(block,'p','',comment);
    }
    function feedbackRetry(host,question=null){
      if(!feedbackUnavailable||!book.latest())return;
      const note=add(host,'div','pp-bar pp-retry');
      add(note,'span','pp-note','Some feedback could not be loaded.');
      button(note,'pp-link','Retry',()=>{
        if(host.isConnected&&(!dirty||save(current))){
          initialQuestion=question;
          return start();
        }
      });
    }
    function previousAnswer(host,v,id,marked){
      const detail=add(host,'details','pp-previous-answer');
      const score=marked?' · '+marked.mark+' / '+pack.items.find(q=>q.id===id).marks:'';
      add(detail,'summary','','Submitted answer · Version '+v.version+score);
      const answer=v.answers[id];
      add(detail,'pre','pp-submitted-answer',answer.trim()?answer:'No answer submitted.');
      if(marked)teacherNote(detail,{id},v.version);
    }
    function compareDrafts(comparison,done,cancel){
      heading('Compare drafts');
      const panel=add(page,'div');
      window.PaperCompare.render(panel,{pack,...comparison,onApply:choice=>{
        if(!panel.isConnected||sending||expired())return;
        try{book.applyCopy(choice);}
        catch(e){showError(e);return;}
        done(choice);
      }});
      if(cancel)button(panel,'pp-link pp-cancel-compare','Cancel',cancel);
    }
    function edit(index,revision=false){
      const begin=()=>{
        const comparison=book.comparison;
        if(comparison){
          return compareDrafts(comparison,choice=>{
            if(!revision)index=pack.items.findIndex(q=>q.id===choice.current);
            begin();
          });
        }
        answers=book.answers;
        reportProgress();
        question(index,revision);
      };
      if(!book.stale)return begin();
      const latest=book.latest(),draft=book.answers,conflicts=book.conflicts;
      const choices={};
      function resolve(){
        try{book.rebase(choices);}
        catch(e){showError(e);return;}
        rebased=true;
        begin();
      }
      if(!conflicts.length){
        try{book.rebase();}
        catch(e){
          heading('Your draft is still on this device');
          button(page,'primary','Try again',resolve);
          button(page,'pp-link','View submissions',receipt);
          showError(e);return;
        }
        rebased=true;
        return begin();
      }
      heading('Choose which answers to keep');
      add(page,'p','pp-intro','Your draft and version '+latest.version+
        ' both changed '+(conflicts.length===1?'this answer.':'these answers.')+' Other edits will be kept.');
      for(const id of conflicts){
        const n=pack.items.findIndex(q=>q.id===id)+1;
        const group=add(page,'fieldset','pp-conflict');
        add(group,'legend','','Question '+n);
        for(const [source,text,title] of [['latest',latest.answers[id],'Version '+latest.version],
          ['draft',draft[id],'Draft on this device']]){
          const label=add(group,'label');
          const choice=add(label,'input');
          choice.type='radio';choice.name='keep-'+n;choice.value=source;
          add(label,'strong','',title);
          add(label,'span','pp-submitted-answer',text.trim()?text:'No answer');
          choice.onchange=()=>{
            choices[id]=source;
            keep.disabled=Object.keys(choices).length!==conflicts.length;
          };
        }
      }
      add(page,'p','pp-note','You can edit your draft again before submitting.');
      const keep=button(page,'primary pp-keep','Update draft',resolve);
      keep.disabled=true;
      button(page,'pp-link','Decide later',receipt);
    }
    // Only the latest graded version can receive edits. Progress is derived
    // from the private draft every time, including after a reload or undo.
    function nextReview(path,index){
      return path?.remaining.find(i=>i>index)??path?.remaining.find(i=>i<index);
    }
    function reviewDraft(){
      if(book.comparison||book.stale)return edit(pack.items.findIndex(q=>q.id===book.current));
      answers=book.answers;
      current=pack.items.findIndex(q=>q.id===book.current);
      showReview();
    }
    function reloadCopy(host,message){
      draftUnavailable=true;
      const note=add(host,'div','pp-warning pp-reload');
      add(note,'span','',message);
      button(note,'pp-link pp-reload-copy','Reopen paper',()=>{
        if(!sending&&(!dirty||save(current))){resume='draft';start();}
      });
    }
    // Typing always uses the existing local archive. Only an explicit
    // student action writes a private copy, separate from the teacher inbox.
    function transfer(host,{submit,intro,status,revision=false}={}){
      if(!cloud?.saveDraft)return;
      if(draftUnavailable){
        reloadCopy(host,'Could not check the account draft. You can keep editing here.');
        if(submit)submit.disabled=true;
        return;
      }
      const quick=status&&window.HomeworkWorkspace&&button(host,'pp-quick-save','Save to account',()=>persist(false));
      if(quick)quick.title='Save all answers privately to continue on another device. Submit separately for marking.';
      const box=add(host,'details','pp-transfer');
      const label=add(box,'summary');
      const body=add(box,'div','pp-copy-body');
      const help=add(body,'p','pp-note');
      const compare=compareAccount(body,revision,submit?()=>showReview():()=>edit(current,revision));
      const store=button(body,'pp-link pp-send-copy','Save private draft',()=>persist(false));
      if(desk&&!due){
        const opt=add(body,'label','sd-private');
        const check=add(opt,'input');
        check.type='checkbox';check.checked=autoSave;
        add(opt,'span','','Auto-save edits to this account while this paper is open');
        check.onchange=()=>{
          autoSave=check.checked;
          if(autoSave)schedule();
          else{clearTimeout(timer);again=false;syncLabel.textContent='Auto-save to account off. Edits still save on this device.';}
        };
      }
      const discard=button(body,'pp-link pp-discard-copy','Remove account copy',()=>{
        discard.hidden=true;
        ask.hidden=false;
        confirm.focus();
      });
      const ask=add(body,'div','pp-remove');
      add(ask,'p','pp-note','Remove this account copy? Your answers will stay on this device.');
      const confirm=button(ask,'pp-link','Remove copy',()=>persist(true));
      button(ask,'pp-link','Cancel',()=>{ask.hidden=true;discard.hidden=false;discard.focus();});
      const live=add(host,'span','pp-transfer-status');
      live.setAttribute('role','status');
      function update(){
        const copy=book.copy;
        if(intro)intro.textContent=copy.saved?
          'Submit these answers to your teacher and remove the private account draft.':
          'Submit your answers to your teacher. Your draft stays on this device until confirmed.';
        if(status&&!dirty)status.textContent=copy.matches?'Saved to account · Not submitted':book.editing?'Draft on this device':'Matches submission';
        ask.hidden=true;
        const here=pack.items[current].id===copy.current;
        box.hidden=dirty||!copy.saved&&!copy.changed;
        if(quick){
          quick.hidden=dirty||!copy.changed||copy.matches;
          quick.textContent=copy.saved?'Update account draft':'Save to account';
          if(!copy.saved)box.hidden=true;
        }
        live.textContent='';
        label.textContent=copy.matches?'Saved to account':copy.saved?
          (copy.changed?'Update account copy':'Manage account copy'):'Save to account';
        if(quick&&copy.saved&&!copy.matches)label.textContent='Account options';
        store.hidden=!copy.changed||copy.matches&&here;
        store.textContent=copy.matches?'Save this position':'Save private draft';
        if(compare)compare.hidden=!book.resetComparison;
        discard.hidden=!copy.saved;
        const question=pack.items.findIndex(q=>q.id===copy.current)+1;
        const saved=copy.saved?'Account copy · Q'+question+' · '+shanghai.format(new Date(copy.stamp))+' Shanghai. ':'';
        help.textContent=saved+(copy.matches?'Continue on another device with the same sign-in.':
          copy.changed?'Save all your answers to continue on another device.':
          'Your account still has earlier edits.')+' Only you can open this draft. Submit separately for marking.';
      }
      async function persist(remove){
        if(expired()||sending||!box.isConnected||!save(current))return;
        if(again||syncing)await sync();
        if(!box.isConnected||!book||expired()||sending||draftUnavailable)return;
        if(!remove&&book.copy.matches&&book.copy.current===pack.items[current].id)return update();
        sending=leave.disabled=true;
        const controls=[...page.querySelectorAll('button:not(:disabled),input:not(:disabled),select:not(:disabled),textarea.hw-ink:not(:disabled)')];
        controls.forEach(b=>b.disabled=true);
        const area=page.querySelector('.pp-answer'),parts=page.querySelector('.hw-paper-parts');
        if(area)area.readOnly=true;
        if(parts)parts.disabled=true;
        live.textContent=remove?'Removing…':'Saving…';
        if(quick&&!quick.hidden)quick.textContent=live.textContent;
        let failed=false;
        try{
          await book.syncCopy(remove);
          if(remove){
            autoSave=false;
            const check=body.querySelector?.('.sd-private input');
            if(check)check.checked=false;
          }
          if(!box.isConnected)return;
          update();
          box.open=false;
          live.textContent=remove?'Account copy removed.':'Saved to account. Not submitted.';
          syncLabel.textContent=remove?'Account copy removed.':due?'Synced · Will submit at the deadline':'';
          if(!box.hidden)label.focus({preventScroll:true});
        }catch(e){
          if(!box.isConnected)return;
          failed=true;
          box.hidden=true;
          if(quick)quick.hidden=true;
          live.textContent='';
          reloadCopy(host,e?.code==='conflict'?'Your account changed elsewhere. Reopen to compare drafts.':
            'Account update unconfirmed. Reopen to check. Your device draft is safe.');
        }finally{
          sending=leave.disabled=false;
          if(area)area.readOnly=false;
          if(parts)parts.disabled=false;
          controls.forEach(b=>b.disabled=false);
          if(failed&&submit)submit.disabled=true;
        }
      }
      update();
      box.refresh=()=>{if(!draftUnavailable)update();};
      return box.refresh;
    }
    // Timed papers remove a reverted draft from the auto-submission queue.
    // Only offer the still-loaded private copy for manual-save papers.
    function compareAccount(host,revision,cancel){
      if(due||!window.PaperCompare?.render)return;
      return button(host,'pp-link pp-compare-account','Compare with account',()=>{
        if(!host.isConnected||dirty||sending||syncing||draftUnavailable||expired())return;
        const comparison=book.resetComparison;
        if(!comparison)return;
        // An opt-in save queued before the reset must not save a later choice.
        if(again){clearTimeout(timer);again=false;syncLabel.textContent='';}
        comparison.local.current=pack.items[current].id;
        compareDrafts(comparison,()=>edit(current,revision),cancel);
      });
    }
    const missingParts=q=>window.PaperParts?.missing(q,answers[q.id])||[];
    function question(index,revision=false){
      current=index;
      rememberView(revision==='review'?'review':revision?'revise':'edit',index);
      const item=pack.items[index],last=index===pack.items.length-1;
      heading('Question '+(index+1)+' of '+pack.items.length+' · '+item.marks+(item.marks===1?' mark':' marks'));
      const workspace=window.HomeworkWorkspace;
      const refresh=workspace?.header({panel:page,items:pack.items,index,add,button,
        progress:q=>!attempted(answers[q.id])?'Unanswered':missingParts(q).length?'Partly answered':'Answered',
        go:revision?null:n=>{if(!sending)move(n);}
      });
      const showCount=()=>{
        if(!cloud)return;
        scope.hidden=true;overview.hidden=false;
        const n=pack.items.filter(q=>attempted(answers[q.id])&&!missingParts(q).length).length;
        overview.textContent='All questions · '+n+'/'+pack.items.length;
        overview.setAttribute('aria-label','All questions · '+n+' of '+pack.items.length+' answered');
      };
      showCount();
      const expandImage=showImage(item,page,!window.PaperParts?.layout(item));
      const response=add(page,'div','pp-response');
      const line=add(response,'div','pp-bar pp-answer-line');
      const label=add(line,'label','','Your answer');
      const status=add(line,'small','pp-note','Draft on this device');
      feedbackRetry(response);
      const previous=book.latest();
      if(previous){
        if(rebased)add(response,'p','pp-note','Draft updated with version '+previous.version+'. Check your changes before submitting.');
        teacherNote(response,item,previous.version,true);
        previousAnswer(response,previous,item.id);
      }
      const area=add(response,'textarea','pp-answer');
      label.htmlFor=area.id='pp-answer';
      area.autocomplete='off';area.spellcheck=false;area.autocapitalize='off';
      area.setAttribute('autocorrect','off');area.rows=revision?4:6;
      area.placeholder='Label each part on a new line. Keep your code indentation.';
      area.value=answers[item.id];area.maxLength=4000;
      const footer=add(response,'div','pp-answer-footer');
      const refreshCopy=transfer(footer,{status,revision});
      const count=add(footer,'div','pp-count');
      count.textContent=area.value.length+' / 4,000';
      let updateRoute=null;
      area.oninput=()=>{
        if(expired()||sending){area.value=answers[item.id];return;}
        count.textContent=area.value.length+' / 4,000';
        answers[item.id]=area.value;
        showCount();
        refresh?.();
        status.textContent=save(index)?(book.editing?'Saved here · Not submitted':'Matches submission'):'Not saved';
        if(!dirty)schedule();
        updateRoute?.();
        refreshCopy?.();
      };
      const nav=add(response,'div','pp-bar pp-actions');
      if(revision){
        if(revision==='review'){
          button(nav,'pp-link','‹ Versions',()=>{if(!dirty||save(index))receipt();});
        }else button(nav,'pp-link','‹ Feedback',()=>{
          if(!dirty||save(index))markedQuestion(previous.version,index);
        });
        const returned=feedback.get(previous.version);
        const route=revision===true&&plan(pack,book,returned);
        if(route&&route.indices.includes(index)&&route.indices.length>1){
          const go=button(nav,'primary pp-next-fix','',()=>{
            if(!save(index))return;
            const next=nextReview(plan(pack,book,returned),index);
            if(next==null)return review();
            markedQuestion(previous.version,next);
          });
          const skip=button(response,'pp-link pp-check-draft','Review answers',review);
          updateRoute=()=>{
            const path=plan(pack,book,returned),next=nextReview(path,index);
            go.textContent=next==null?'Review answers':'Next · Q'+(next+1)+' →';
            skip.hidden=next==null;
            if(!dirty)status.textContent=path?.edited.includes(index)?'Edit saved on this device':
              'Draft on this device';
          };
          updateRoute();
          refreshCopy?.();
        }else button(nav,'primary','Review answers',review);
      }else{
        const prev=button(nav,'pp-link','‹ Previous',()=>move(index-1));
        prev.disabled=index===0;
        button(nav,'primary',last?'Review answers':'Next',()=>last?review():move(index+1));
        if(previous){
          const tools=add(response,'div','pp-bar');
          button(tools,'pp-link','View submissions',()=>{if(!dirty||save(index))receipt();});
          if(!cloud&&!last)button(tools,'pp-link pp-review-shortcut','Review changes',review);
        }
      }
      const returnedRow=revision===true&&previous&&answers[item.id]===previous.answers[item.id]
        ?feedback.get(previous.version)?.items[item.id]:null;
      workspace?.paper({panel:page,area,add,button,expandImage,item,place:book.places?.forQuestion(index,item,returnedRow)});
      function move(next){if(save(next))question(next);}
    }
    function review(){
      if(!save(current))return;
      showReview();
    }
    function showReview(message){
      rememberView();
      heading('Review answers');
      if(message)add(page,'p','pp-intro',message).setAttribute('role','status');
      const answered=pack.items.filter(q=>attempted(answers[q.id])).length;
      const previous=book.latest();
      const changed=previous?pack.items.filter(q=>answers[q.id]!==previous.answers[q.id]).length:0;
      if(previous){
        add(page,'p','pp-change-count',changed+(changed===1?' answer':' answers')+' changed · '+
          (pack.items.length-changed)+' unchanged from version '+previous.version);
      }
      const blanks=pack.items.filter(q=>!attempted(answers[q.id]));
      const partial=cloud&&answered>0&&blanks.length>0;
      const unfinished=pack.items.filter(q=>attempted(answers[q.id])&&missingParts(q).length);
      add(page,'p','pp-note',(answered-unfinished.length)+' of '+pack.items.length+' answered. Select a question to edit it.');
      if(unfinished.length){
        const warn=add(page,'div','hw-omissions');
        const details=unfinished.map(q=>'Q'+(pack.items.indexOf(q)+1)+' '+missingParts(q).join(', '));
        add(warn,'span','','Check missing parts · '+details.join(' · '));
        const next=pack.items.indexOf(unfinished[0]);
        button(warn,'pp-link','Go to Q'+(next+1),()=>{if(!sending&&save(next))question(next);});
      }
      if(cloud&&blanks.length){
        const points=blanks.reduce((sum,q)=>sum+q.marks,0);
        const next=pack.items.indexOf(blanks[0]);
        const tip=add(page,'div','pp-bar pp-outstanding pp-missing');
        add(tip,'span','pp-note',blanks.length+' unanswered · '+points+(points===1?' mark':' marks'));
        button(tip,'pp-link','Go to Q'+(next+1),()=>{if(!sending&&save(next))question(next);});
      }
      const path=previous&&plan(pack,book,feedback.get(previous.version));
      if(path?.remaining.length){
        const info=add(page,'div','pp-bar pp-outstanding');
        const pending=path.remaining.map(i=>'Q'+(i+1)).join(', ');
        add(info,'span','pp-note','Still to revise · '+pending);
        button(info,'pp-link','Review Q'+(path.resume+1),()=>markedQuestion(previous.version,path.resume));
      }
      const list=add(page,'div','pp-list');
      pack.items.forEach((q,i)=>{
        const text=answers[q.id];
        const revised=previous&&text!==previous.answers[q.id];
        const type=previous?(revised?' pp-changed':' pp-unchanged'):'';
        const row=button(list,'pp-row'+type,'',()=>{
          if(save(i))question(i,previous?'review':false);
        });
        add(row,'strong','','Q'+(i+1));
        add(row,'span',attempted(text)?'':'pp-blank',attempted(text)?text.trim():'No answer');
        const missing=missingParts(q);
        add(row,'span','pp-note',!attempted(text)?q.marks+(q.marks===1?' mark':' marks'):missing.length?
          'Check '+missing.join(' '):
          previous?(revised?'Changed':'Unchanged'):'Edit');
      });
      const preview=answered&&window.HomeworkWorkspace?.preview({panel:page,add,
        entries:pack.items.map((q,i)=>({title:'Q'+(i+1)+' · '+q.marks+' marks',text:answers[q.id]}))});
      if(preview&&cloud&&!due&&!draftUnavailable)backup(preview,pack.items.map(q=>q.id),answers);
      const version=(book.latest()?.version||0)+1;
      if(due)add(page,'p','pp-note','Due '+due+' at 23:59 Shanghai. You can resubmit until then. Your latest non-empty synced draft will be submitted automatically.');
      if(cloud&&weekOne&&answered&&(!previous||changed))
        add(page,'p','pp-note','Only submitted versions count. Late submissions are accepted and marked late.');
      const intro=add(page,'p','pp-intro',previous&&!changed?'Edit an answer to submit another version.':cloud?
        'Submit your answers to your teacher. Your draft stays on this device until confirmed.':
        'This saves a version on this device. Download it and send it privately to your teacher.');
      let confirmBlanks=null;
      if(partial&&(!previous||changed)){
        const label=add(page,'label','pp-confirm-blanks');
        confirmBlanks=add(label,'input');
        confirmBlanks.type='checkbox';
        add(label,'span','',blanks.length===1?'Submit with 1 question blank':'Submit with '+blanks.length+' questions blank');
        confirmBlanks.onchange=()=>{submit.disabled=draftUnavailable||!confirmBlanks.checked;};
      }
      const submit=button(page,'primary','Submit version '+version,async()=>{
        if(expired()||sending||submit.disabled||draftUnavailable||confirmBlanks&&!confirmBlanks.checked)return;
        sending=leave.disabled=true;error.textContent='';
        const actions=[...page.querySelectorAll('button')].filter(el=>!el.disabled);
        if(confirmBlanks)actions.push(confirmBlanks);
        actions.forEach(el=>el.disabled=true);
        submit.textContent=cloud?'Submitting…':'Saving…';
        try{
          if(again||syncing)await sync();
          valid(!expired()&&!draftUnavailable,'Check the deadline and the draft saved to your account.');
          const confirmation=await book.submit();
          if(submit.isConnected)showReceipt(version,confirmation);
        }catch(e){
          if(!submit.isConnected)return;
          if(cloud&&!due&&(e?.code==='unconfirmed'||e?.code==='conflict')){
            return recovery(version,e);
          }
          actions.forEach(el=>el.disabled=false);
          submit.textContent='Submit version '+version;
          if(e?.code==='conflict'){
            submit.disabled=true;
            const control=page.querySelector('.pp-transfer');
            if(control)control.hidden=true;
            reloadCopy(page,'Your account changed elsewhere. Check the latest version before submitting.');
          }else showError(e);
        }finally{sending=leave.disabled=false;}
      });
      const canSubmit=answered&&(!previous||changed);
      submit.disabled=!canSubmit||!!confirmBlanks;
      transfer(page,{submit,intro:canSubmit?intro:null});
      if(cloud&&!due&&draftUnavailable&&answered)backup(page,pack.items.map(q=>q.id),answers);
      if(book.latest())button(page,'pp-link','View saved submissions',receipt);
    }
    function showReceipt(version,confirmation){
      syncLabel.textContent='';
      if(timestamp(confirmation?.received))received.set(version,confirmation.received);
      rebased=false;
      receipt();
    }
    function recovery(version,failure){
      heading('Submission not confirmed');
      syncLabel.textContent='';
      const local=book;
      const status=add(page,'p','pp-intro');
      status.setAttribute('role','status');
      const controls=add(page,'div','pp-bar pp-actions');
      const action=button(controls,'primary pp-check-receipt','Check receipt',check);
      backup(controls,pack.items.map(q=>q.id),local.answers);
      const saved=add(page,'p','pp-note');
      const reference=add(page,'p','pp-note pp-receipt-status');
      const safe=value=>typeof value==='string'&&/^(?:[45][0-9]{2}|timeout|network|session|invalid|unavailable|conflict|permission|quota)$/.test(value)?value:'';
      const issue=safe(failure.reason)||safe(failure.code);
      const sent=safe(failure.sendCode)||issue||'unavailable';
      const messages={
        session:'Sign in again with the same account, then reopen this paper to check version '+version+'.',
        permission:'Your account could not access this submission. Ask your teacher to check your access.',
        changed:'No receipt found for version '+version+'. Reopen the paper to see the current draft.',
        conflict:'Your account has a different draft or submission. Reopen the paper to compare your answers.',
        quota:'The service is busy. Wait a moment, then check the receipt for version '+version+'.',
        invalid:'The submission or receipt failed validation. Check the receipt. If this continues, show the status below to your teacher.',
        unavailable:'The receipt service is unavailable. Try checking again in a moment.',
        network:'The connection failed. Reconnect, then check the receipt for version '+version+'.',
        timeout:'The request timed out. Check the receipt for version '+version+' before trying again.'
      };
      function explain(code,receiptCode){
        reference.textContent='Send '+sent+(receiptCode==='404'?' · No receipt':receiptCode?' · Receipt '+receiptCode:'');
        const kept=local.savedHere;
        saved.textContent=kept?'Your draft is saved on this device. Downloading a copy does not submit it.':
          'The saved draft may have changed. Download these answers before leaving this page.';
        const blocked=code==='session'||code==='permission';
        const reopen=code==='conflict'||code==='changed'||!cloud.checkReceipt;
        action.hidden=blocked;
        action.textContent=reopen?'Reopen paper':'Check receipt';
        action.onclick=reopen?()=>{if(!sending){resume='draft';start();}}:check;
        status.textContent=messages[code]||(reopen?'Reopen this paper to check for version '+version+'.':
          'Version '+version+' may have reached your teacher. Checking the receipt will not send your answers again.');
      }
      async function check(){
        if(sending||action.hidden||book!==local||!action.isConnected)return;
        sending=leave.disabled=action.disabled=true;
        action.textContent='Checking…';
        error.textContent='';
        try{
          const confirmation=await local.checkReceipt();
          if(book!==local||!action.isConnected)return;
          if(confirmation)return showReceipt(version,confirmation);
          if(!local.savedHere)return explain('changed','404');
          showReview('No receipt found for version '+version+'. Review your answers and submit again when ready.');
        }catch(e){
          if(book===local&&action.isConnected)explain(safe(e?.code)||'invalid',safe(e?.receiptCode)||safe(e?.code)||'invalid');
        }finally{sending=leave.disabled=action.disabled=false;}
      }
      explain(issue,safe(failure.receiptCode));
    }
    function saveFile(file,name){
      const a=add(document.body,'a');
      const url=URL.createObjectURL(file);
      a.href=url;
      a.download=name;
      a.click();a.remove();
      setTimeout(()=>URL.revokeObjectURL(url),60000);
    }
    // Plain text for the student's own device. No account code, questions,
    // feedback or images. A draft copy must never look like a receipt.
    function backup(host,ids,copy){
      button(host,'pp-link pp-download-answers','Download answers (.txt)',()=>{
        try{
          const text=['G11 Week 1 · Draft copy · No submission receipt',
            ...ids.map((id,i)=>'Q'+(i+1)+' · '+id+'\n'+copy[id])].join('\n\n');
          saveFile(new Blob([text],{type:'text/plain;charset=utf-8'}),'G11-Week-1-answers.txt');
        }catch{showError(Error('Could not download your answers. Check that downloads are allowed.'));}
      });
    }
    function download(){
      try{
        const data=book.exportFile();
        const file=new Blob([JSON.stringify(data,null,2)],{type:'application/json'});
        saveFile(file,data.profile+'-paper-v'+data.versions.length+'.json');
      }catch(e){showError(e);}
    }
    function earlierReturn(version){
      for(let v=version-1;v>=1;v--)if(feedback.has(v))return feedback.get(v);
      return null;
    }
    function changeNote(host,delta,version){
      const amount=Math.abs(delta),unit=amount===1?' mark':' marks';
      const comment=delta>0?'+'+amount+unit+' since ':delta<0?amount+unit+' below ':'Same mark as ';
      add(host,'p','pp-mark-change'+(delta>0?' pp-improved':''),comment+'version '+version);
    }
    function submittedQuestion(index){
      const last=book.latest(),item=pack.items[index],answer=last.answers[item.id];
      heading('Submitted · Version '+last.version+' · Q'+(index+1));
      const nav=add(page,'div','pp-bar pp-feedback-nav');
      button(nav,'pp-link','‹ Versions',receipt);
      feedbackImage(item);
      const panel=add(page,'section','pp-response pp-feedback');
      add(panel,'strong','pp-submitted-label','Your submitted answer');
      add(panel,'pre','pp-submitted-answer',answer.trim()?answer:'No answer submitted.');
      const note=add(panel,'p','pp-note',receiptTime(last)+(feedbackUnavailable?'':' · Awaiting feedback'));
      watchReturn(note,last.version,()=>markedQuestion(last.version,index));
      feedbackRetry(panel,item.id);
      const revised=book.editing&&book.answers[item.id]!==answer;
      if(revised)add(panel,'p','pp-outstanding','You have a separate draft for this question.');
      if(!expired()&&last.version<maxVersions)button(panel,'pp-link pp-revise-question',
        revised?'Continue draft here':'Edit this answer',()=>edit(index));
    }
    function practiceFor(item,row){
      // Older returns may have no skill. Only inspect comments already
      // present in this returned version. Never rewrite the saved choice.
      const planner=window.PaperFocus;
      if(!cloud||due||!planner?.feedback)return {skill:row.skill,related:true};
      const result=planner.feedback(item.id,row.mark,item.marks,row.comment);
      const skill=row.skill??result?.skill;
      // A whole-question warm-up may be about a different part entirely.
      return {skill,bcd:result?.bcd,related:skill!==undefined||!!result&&!result.missed};
    }
    function bcdCheck(panel,id){
      const section=add(panel,'details','pp-bcd');
      const part=id.split('_').at(-1).toUpperCase()+'(c)';
      add(section,'summary','','Practise '+part+' · BCD applications');
      add(section,'p','','A scoreboard shows 25 on two decimal displays. Why might the designer choose BCD?');
      const choices=[
        ['BCD makes the score more accurate.',
          'The score is already an exact whole number. Think about how the board displays each digit. Try again.'],
        ['Each four-bit group can drive one display digit through a decoder.',
          'Correct. In BCD, 0010 gives the 2 and 0101 gives the 5. In '+part+', name a device and explain how separate digit groups help it display a number.'],
        ['BCD stores every score in fewer bits than unsigned binary.',
          'BCD needs eight bits for 25. Unsigned binary needs only five. Think about the two display digits and try again.']
      ];
      for(const [answer,reason] of choices){
        button(section,'pp-bcd-choice',answer,()=>{response.textContent=reason;});
      }
      const response=add(section,'p','pp-bcd-response');
      response.setAttribute('role','status');
    }
    function markedQuestion(version,index){
      const result=feedback.get(version);
      if(!result||!pack?.items[index]||!available())return;
      current=index;
      const item=pack.items[index],row=result.items[item.id],{mark}=row;
      const {skill,bcd,related:offerPractice}=practiceFor(item,row);
      const history=book.exportFile().versions;
      const answer=history[version-1].answers[item.id];
      const latest=book.latest().version;
      rememberView(version===latest?'view':'receipt',index);
      const partial=mark<item.marks;
      const path=plan(pack,book,result);
      const revised=path?.edited.includes(index);
      heading('Teacher feedback · Version '+version);
      const nav=add(page,'div','pp-bar pp-feedback-nav');
      button(nav,'pp-link','‹ Versions',receipt);
      const select=add(nav,'select','pp-question-select');
      select.setAttribute('aria-label','Review another question');
      pack.items.forEach((q,i)=>{
        const points=result.items[q.id].mark;
        const option=add(select,'option','','Item '+(i+1)+' · '+q.id.split('_').at(-1).toUpperCase()+' · '+points+'/'+q.marks+
          (points===q.marks?' · Full marks':path?.edited.includes(i)?' · Draft edited':' · Review'));
        option.value=String(i);
      });
      select.value=String(index);
      select.onchange=()=>markedQuestion(version,Number(select.value));
      feedbackImage(item);
      const panel=add(page,'section','pp-response pp-feedback');
      const line=add(panel,'div','pp-bar pp-result'+(partial?' pp-partial':''));
      add(line,'strong','','Item '+(index+1)+' · '+mark+' / '+item.marks);
      add(line,'span','',!partial?'Full marks':revised?'Draft edited':'To review');
      const earlier=earlierReturn(version);
      if(earlier)changeNote(panel,mark-earlier.items[item.id].mark,earlier.version);
      let scheme;
      if(cloud&&!due&&window.PaperScheme){
        try{
          scheme=window.PaperScheme.mount(panel,{id:item.id,version,max:item.marks,returned:result,
            active:()=>available()&&feedback.get(version)===result});
        }catch{ /* Keep the returned comment readable if this optional view fails. */ }
      }
      if(!scheme)teacherNote(panel,item,version);
      if(revised){
        add(panel,'strong','pp-submitted-label','Your draft · Not submitted');
        add(panel,'pre','pp-submitted-answer',book.answers[item.id]);
        previousAnswer(panel,history[version-1],item.id);
      }else{
        add(panel,'strong','pp-submitted-label','Your submitted answer');
        add(panel,'pre','pp-submitted-answer',answer.trim()?answer:'No answer submitted.');
      }
      if(earlier)previousAnswer(panel,history[earlier.version-1],item.id,earlier.items[item.id]);
      if(version===latest&&partial&&row.skill!==undefined){
        recall?.(panel,{skill:row.skill,stamp:result.stamp,version,id:item.id});
      }
      if(partial&&bcd)bcdCheck(panel,item.id);
      if(version!==latest){
        add(panel,'p','pp-note','This is an earlier submission. Version '+latest+' is your latest.');
      }else if(!expired()&&latest<maxVersions){
        const useDraft=book.editing&&book.answers[item.id]!==answer;
        button(panel,partial?'primary pp-revise-question':'pp-link pp-revise-question',
          useDraft?'Continue draft here':'Edit this answer',()=>edit(index,true));
      }
      if(partial&&offerPractice&&typeof practise==='function'){
        // Keep focus on the trigger so the practice dialog can restore it.
        let pending=false;
        const label=window.PaperFocus?.label(item.id,skill);
        const related=button(panel,'pp-link pp-practise',label?'Practise · '+label:'Try a related question',async()=>{
          if(pending||!related.isConnected||(dirty&&!save(current)))return;
          pending=true;error.textContent='';
          try{
            related.focus({preventScroll:true});
            const revision=path?{number:index+1,onEdit:()=>{
              if(!available()||!related.isConnected||page.querySelector('.pp-practise')!==related||
                  sending||book?.latest()?.version!==version)return;
              edit(index,true);
              const area=page.querySelector('.pp-answer');
              area?.focus({preventScroll:true});
              area?.scrollIntoView({block:'nearest'});
            }}:null;
            const launched=revision?practise(item.id,version,skill,revision):
              label?practise(item.id,version,skill):practise(item.id,version);
            if(await launched===false)throw Error();
          }catch{
            if(related.isConnected)showError(Error('Related practice is unavailable right now. Try again later.'));
          }finally{pending=false;}
        });
      }
      const next=path?nextReview(path,index):result.review.find(i=>i>index);
      if(next!=null)button(panel,'pp-link pp-next-review','Review Q'+(next+1)+' →',()=>markedQuestion(version,next));
      else if(path?.edited.length)button(panel,'pp-link pp-next-review','Review draft',reviewDraft);
    }
    function returnedSummary(marked){
      const n=marked.review.length;
      const path=plan(pack,book,marked);
      const box=add(page,'div','pp-bar pp-returned');
      const info=add(box,'div');
      add(info,'strong','pp-score',marked.score+' / '+marked.maximum+' marks');
      const earlier=earlierReturn(marked.version);
      if(earlier)changeNote(info,marked.score-earlier.score,earlier.version);
      if(!path){
        add(info,'p','pp-note',n?n+' to review · '+(pack.items.length-n)+' with full marks':'Full marks on every question');
        button(box,'primary pp-review-feedback',n?'Review feedback':'See marked answers',
          ()=>markedQuestion(marked.version,marked.review[0]??0));
        return;
      }
      const done=path.edited.length;
      const progress=add(info,'p','pp-fix-summary',done+' of '+n+' '+(n===1?'answer':'answers')+' revised');
      const strip=add(info,'div','pp-fix-track');
      strip.setAttribute('aria-hidden','true');
      for(const i of path.indices)add(strip,'span',path.edited.includes(i)?'pp-edited':'');
      if(done)progress.textContent+=' · Draft only';
      button(box,'primary pp-review-feedback',path.resume===null?'Review draft':
        (done?'Continue · Q':'Review Q')+(path.resume+1),
        ()=>path.resume===null?reviewDraft():markedQuestion(marked.version,path.resume));
      const list=add(page,'details','pp-breakdown');
      add(list,'summary','','All '+pack.items.length+' questions');
      pack.items.forEach((q,i)=>{
        const {mark}=marked.items[q.id];
        const {skill,bcd}=practiceFor(q,marked.items[q.id]);
        const row=button(list,'pp-breakdown-row','',()=>markedQuestion(marked.version,i));
        add(row,'strong','','Q'+(i+1));
        add(row,'span','',mark===q.marks?'Full marks':path.edited.includes(i)?'Draft edited':
          (window.PaperFocus?.label(q.id,skill)||(bcd?'BCD applications':'To review')));
        add(row,'strong','',mark+' / '+q.marks);
      });
    }
    // Check just this receipt while it is visible. Never refresh the entire
    // sheet, move focus, or replace a revision the student has started.
    function watchReturn(note,version,view=receipt){
      if(!cloud.checkReturn||feedbackUnavailable)return;
      let left=10;
      const check=async()=>{
        if(!note.isConnected)return;
        if(!document.hidden){
          try{
            const reply=await cloud.checkReturn(version);
            if(!note.isConnected)return;
            if(reply){
              const result=returnedMarks(pack,book.exportFile().versions,[reply]).get(version);
              if(!result)return;
              feedback.set(version,result);
              note.textContent='Your teacher has returned version '+version+'. ';
              button(note,'pp-link','View feedback',view);
              return;
            }
          }catch{/* A transient error must not disturb the submission receipt. */}
        }
        if(note.isConnected&&--left>0)returnTimer=setTimeout(check,60000);
      };
      note.setAttribute('role','status');
      returnTimer=setTimeout(check,60000);
    }
    function receiptTime(row){
      if(cloud&&weekOne)return weekOne.receipt(received.get(row.version));
      const at=receivedAt(received.get(row.version));
      return !cloud?formatTime(row.submitted):at?'Received '+at:'Received · Server time unavailable';
    }
    function receipt(){
      const last=book.latest();
      rememberView('receipt');
      const marked=feedback.get(last.version);
      reportProgress();
      heading((marked?'Teacher feedback':cloud?'Submitted':'Saved locally')+' · Version '+last.version);
      if(cloud&&weekOne&&marked)add(page,'p','pp-note',receiptTime(last));
      add(page,'p','pp-note',marked?'Returned '+formatTime(marked.stamp):
        receiptTime(last)+' · '+last.version+' of '+maxVersions+' versions');
      if(cloud&&weekOne){
        const rows=Array.from({length:last.version},(_,i)=>({version:i+1,received:received.get(i+1)}));
        const note=weekOne.notice('g11',rows);
        if(note)add(page,'p','pp-note pp-deadline-history',note);
      }
      if(cloud&&book.editing)add(page,'p','pp-outstanding','Your local edits have not been submitted.');
      if(marked)returnedSummary(marked);
      else if(cloud){
        const note=add(page,'p','pp-intro','Your teacher can now see this submission.'+
          (feedbackUnavailable?'':' Awaiting feedback for version '+last.version+'.'));
        if(last.version>1){
          const before=book.exportFile().versions[last.version-2];
          const changes=pack.items.flatMap(({id},i)=>last.answers[id]===before.answers[id]?[]:['Q'+(i+1)]);
          if(changes.length)add(page,'p','pp-note pp-sent-changes','Changed since version '+before.version+' · '+changes.join(', '));
        }
        watchReturn(note,last.version);
      }
      else add(page,'p','pp-intro','Send this file privately to your teacher. It contains your profile code and all submitted versions, without images or drafts.');
      feedbackRetry(page);
      const actions=add(page,'div','pp-bar pp-actions');
      button(actions,cloud?'pp-link':'primary',cloud?'Download a copy':'Download submission',download);
      if(!expired()&&last.version<maxVersions)button(actions,cloud&&!marked?'primary':'pp-link',book.editing?'Continue draft':'Revise answers',
        ()=>edit(pack.items.findIndex(q=>q.id===book.current)));
      if(!draftUnavailable&&!expired()&&book.resetComparison)compareAccount(actions,false,receipt);
      const history=add(page,'div','pp-history');
      if(last.version===maxVersions&&book.editing){
        const draft=add(history,'details'),saved=book.answers;
        add(draft,'summary','','Unsubmitted draft on this device');
        add(draft,'p','pp-note','The 10-version limit has been reached. You can still copy your draft.');
        pack.items.forEach((q,i)=>{
          add(draft,'small','pp-note','Q'+(i+1));
          add(draft,'pre','',saved[q.id].trim()?saved[q.id]:'No answer');
        });
      }
      add(history,'h2','','Version history');
      for(const row of book.exportFile().versions.slice().reverse()){
        const returned=feedback.get(row.version);
        const detail=add(history,'details');
        const summary=add(detail,'summary','','Version '+row.version+' · '+receiptTime(row));
        if(returned){
          add(summary,'strong','pp-history-score','Returned · '+returned.score+' / '+returned.maximum);
          button(detail,'pp-link pp-history-feedback','View feedback for version '+row.version,
            ()=>markedQuestion(row.version,returned.review[0]??0));
        }else if(cloud&&!feedbackUnavailable&&row.version!==last.version)
          add(summary,'span','pp-note','Awaiting feedback');
        pack.items.forEach((q,i)=>{
          add(detail,'small','pp-note','Q'+(i+1)+' · '+q.id+
            (returned?' · '+returned.items[q.id].mark+' / '+q.marks:''));
          add(detail,'pre','',row.answers[q.id].trim()?row.answers[q.id]:'No answer');
        });
      }
    }

    // Also release surfaces when a route change removes the view or the
    // browser puts it in the back/forward cache.
    function hide(){
      if(again&&!expired())sync();
      release();
      if(available())button(page,'primary','Reopen paper',start);
    }
    function warn(event){
      if(!available()||(!dirty&&!sending&&!again&&!syncing))return;
      event.preventDefault();event.returnValue=true;
    }
    function check(){
      if(!available())return true;
      if(sending)return false;
      if(again||syncing){sync();syncLabel.textContent='Syncing. Wait for confirmation before leaving.';return false;}
      return !dirty||save(current)||window.confirm('This answer could not be saved. Discard the unsaved text and leave?');
    }
    function dispose(){
      if(guard?.dispose!==dispose)return;
      guard=null;
      observer.disconnect();
      window.removeEventListener('pagehide',hide);
      window.removeEventListener('beforeunload',warn);
      release();
    }
    const observer=new MutationObserver(()=>{if(!available())dispose();});
    guard={check,dispose};
    observer.observe(host,{childList:true});
    window.addEventListener('pagehide',hide);
    window.addEventListener('beforeunload',warn);
    start();
  }
  return Object.freeze({render,parse,parsePack,archive,plan,draftInfo,receivedAt,prepareLeave,stop});
})();
