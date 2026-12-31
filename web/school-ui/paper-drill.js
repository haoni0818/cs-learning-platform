'use strict';
// An original-paper self-check is separate from a submitted exam attempt.
window.PaperDrill=(()=>{
  const display=value=>window.CSEnglish?.text?.(value)??value;
  const path='/v1/paper-drill';
  const glyphs=['binary','math-function','typography','photo','headphones','box'];
  let session;
  function add(host,tag,style,text){
    const el=document.createElement(tag);
    if(style)el.className=style;
    if(text!=null)el.textContent=display(text);
    host.append(el);
    return el;
  }
  const box=(host,style)=>add(host,'div',style);
  function icon(host,name){
    add(host,'i','ti ti-'+name).setAttribute('aria-hidden','true');
  }
  function button(host,style,text,action,glyph){
    const b=add(host,'button',style);b.type='button';b.onclick=action;
    if(glyph)icon(b,glyph);
    if(text)b.append(text);
    return b;
  }
  function tool(host,glyph,label,action,style){
    const b=button(host,'pd-tool '+(style||''),null,action,glyph);
    b.setAttribute('aria-label',label);b.title=label;
    return b;
  }
  function entry(parent,unit=0,chapter=1){
    const b=button(parent,'pd-entry',unit?'Try a past-paper question':'Paper drills · Ch. '+chapter,()=>open(unit,b,false,chapter),'file-search');
    b.setAttribute('aria-haspopup','dialog');
    icon(b,'chevron-right');return b;
  }
  function current(s,id){
    return session===s&&s.el.open&&s.id===id&&!leaving&&role==='student';
  }
  function clear(s){
    s.id++;
    s.controller?.abort();s.controller=null;
    if(s.viewer){s.viewer.close();s.viewer.remove();s.viewer=null;}
    if(s.url){URL.revokeObjectURL(s.url);s.url=null;}
    s.body.replaceChildren();
  }
  function close(s,notify=true){
    if(!s||session!==s)return;
    s.unbind?.();session=null;
    clear(s);
    s.el.close();s.el.remove();
    if(s.pop)window.removeEventListener('popstate',s.pop);
    if(!leaving&&s.route===location.hash){
      if(s.direct)history.replaceState(history.state,'',s.origin);
      else if(history.state?.csPaper?.id===s.marker)history.back();
    }
    if(notify&&!leaving&&role==='student'){
      if(s.trigger?.isConnected)s.trigger.focus({preventScroll:true});
      if(s.changed){
        window.StudyPlan?.changed?.();
        s.after?.();
      }
    }
  }
  function open(unit=0,trigger=document.activeElement,correction=false,chapter=1,after=null,direct=false){
    if(leaving||role!=='student'||!Number.isInteger(unit)||unit<0||unit>(chapter===2?9:6)||session)return;
    const el=add(document.body,'dialog','pd-dialog');
    el.setAttribute('aria-labelledby','pd-heading');
    const s=session={el,trigger,id:0,chapter,after,origin:location.href,fromSet:!!(after&&unit)};
    s.direct=direct;
    if(!direct){
      const saved=history.state?.csPaper;
      s.marker=saved?.id||crypto.randomUUID();
      if(!saved)history.pushState({...history.state,csPaper:{id:s.marker}},'');
      s.pop=()=>{if(history.state?.csPaper?.id!==s.marker)close(s);};
      window.addEventListener('popstate',s.pop);
    }
    el.dataset.chapter=chapter;
    const top=box(el,'pd-top');
    s.back=tool(top,'arrow-left','Back to topics',()=>load(s,0),'pd-back');
    s.title=add(top,'h2','pd-heading');
    s.title.id='pd-heading';s.title.tabIndex=-1;
    s.close=tool(top,'x','Close past-paper practice',()=>close(s),'pd-close');
    s.body=box(el,'pd-body');
    s.body.setAttribute('aria-live','polite');
    el.oncancel=e=>{e.preventDefault();close(s);};
    el.onclose=()=>close(s);
    fitKeyboard(s);el.showModal();
    load(s,unit,correction);
  }
  // On phones the visual viewport can shrink while the layout viewport does not.
  function fitKeyboard(s){
    const view=window.visualViewport;
    if(!view)return;
    const fit=()=>{
      const active=view.scale===1&&window.innerHeight-view.height>100&&s.el.dataset.view==='question';
      s.el.classList.toggle('pd-typing',active);
      if(!active)return;
      s.el.style.setProperty('--pd-top',view.offsetTop+'px');
      s.el.style.setProperty('--pd-height',view.height+'px');
      const submit=s.body.querySelector('.pd-submit');
      if(submit&&s.body.querySelector('.pd-answer:focus')){
        submit.scrollIntoView({block:'nearest'});
      }
    };
    view.addEventListener('resize',fit);
    s.unbind=()=>view.removeEventListener('resize',fit);
  }
  function focus(s){
    s.body.scrollTop=0;s.title.focus({preventScroll:true});
  }
  function problem(s,message,label,action){
    s.body.replaceChildren();
    const card=box(s.body,'pd-empty');
    icon(card,'info-circle');
    add(card,'p','',message).setAttribute('role','alert');
    button(card,'pd-action',label,action,'refresh');
    focus(s);
  }
  async function load(s,unit,correction=false){
    if(s!==session||leaving)return;
    clear(s);
    s.el.classList.remove('pd-typing');
    const id=s.id;
    s.el.dataset.view=unit?'question':'topics';
    s.back.hidden=!unit;
    if(s.direct){
      s.route='#chapter'+s.chapter+'-papers'+(unit?'/'+unit:'');
      history.replaceState(history.state,'',s.route);
    }else{
      s.route=location.hash;
      history.replaceState({...history.state,csPaper:{id:s.marker,chapter:s.chapter,unit,fromSet:s.fromSet}},'');
    }
    s.title.textContent='Paper drills';
    add(s.body,'p','pd-loading',unit?'Loading question…':'Loading Chapter '+s.chapter+'…');
    focus(s);
    let data;
    try{
      data=await api(path+(s.chapter===2?'?chapter=2&unit=':'?unit=')+unit);
      if((data.chapter||1)!==s.chapter)throw Error('Chapter unavailable');
    }
    catch(e){
      if(!current(s,id))return;
      if(e.status===403||e.status===401)return close(s);
      return problem(s,'Unable to load progress. Please try again.','Retry',()=>load(s,unit,correction));
    }
    if(!current(s,id))return;
    if(!data||typeof data!=='object'||!Array.isArray(data.units))
      return problem(s,'Unable to load progress. Please try again.','Retry',()=>load(s,unit,correction));
    data={...data,units:data.units.filter(g=>g&&typeof g==='object')};
    s.body.replaceChildren();
    if(!unit)return topics(s,data);
    if(correction&&!data.item?.tries){
      s.changed=true;
      return problem(s,'Your corrections have changed. Check your progress.','See topics',()=>load(s,0));
    }
    const group=data.units.find(g=>g.unit===unit);
    if(!group)return problem(s,'This set has changed.','See topics',()=>load(s,0));
    s.title.textContent=group.title||display(group.topic);
    if(!data.item)return recap(s,group,data);
    const q=data.item;
    if(q.unit!==unit||!(q.start>=0&&q.end>q.start&&q.end<=1)){
      return problem(s,'This part of the paper is unavailable.','Retry',()=>load(s,unit,correction));
    }
    add(s.body,'p','pd-loading','Loading paper…');
    const image=new Image();
    try{
      s.controller=new AbortController();
      const response=await fetch('/v1/questions/'+encodeURIComponent(q.question_id)+'/image',{
        headers:{...authHeaders(),Accept:'image/webp, image/png'},cache:'no-store',mode:'same-origin',redirect:'error',
        signal:AbortSignal.any?AbortSignal.any([s.controller.signal,AbortSignal.timeout(15000)]):AbortSignal.timeout(15000)
      });
      if(!current(s,id))return;
      if(response.status===401){close(s);closeAccountPage('expired');return;}
      if(!response.ok)throw Error();
      const blob=await response.blob();
      if(!current(s,id))return;
      if(!['image/png','image/webp'].includes(blob.type))throw Error();
      s.url=URL.createObjectURL(blob);image.src=s.url;
      await image.decode();
    }catch{
      if(!current(s,id))return;
      clear(s);
      return problem(s,'Unable to load the paper. Try again or return to topics.','Reload',()=>load(s,unit,correction));
    }
    if(current(s,id))exercise(s,id,q,group,image);
  }
  // Prefer a group in progress, but never direct a learner to a held paper.
  function nextGroup(s,data,skip){
    const available=data.units.filter(g=>g.unit!==skip&&g.passed+g.blocked<g.total);
    return available.find(g=>g.pending&&g.unit===s.recent)||available.find(g=>g.pending)||
      available.find(g=>g.unit===s.recent)||available.find(g=>g.unit===data.recommended)||
      available.find(g=>g.passed>0)||available[0];
  }
  function emblem(host,s){
    const img=add(host,'img','pd-mascot');
    img.src=s.chapter===2?'/ui/signal-hill.svg':'/ui/chapter-flag.svg';img.alt='';img.width=240;img.height=176;
  }
  const tally=(done,total)=>{
    const cap=Number.isFinite(total)&&total>0?Math.trunc(total):0;
    const value=Number.isFinite(done)?Math.min(cap,Math.max(0,Math.trunc(done))):0;
    return [value,cap];
  };
  function progress(host,data){
    const [completed,total]=tally(data.completed,data.total);
    const summary=add(host,'span','pd-tally');
    add(summary,'span','','Chapter '+(data.chapter||1)+' drills');
    add(summary,'strong','',completed+' / '+total);
    const line=add(host,'span','pd-meter');
    line.setAttribute('aria-hidden','true');
    add(line,'span').style.width=(total?completed/total*100:0)+'%';
  }
  function topics(s,data){
    if(!data.total){
      const card=box(s.body,'pd-empty');
      icon(card,'book-2');
      add(card,'h3','','No past papers here yet');
      add(card,'p','','Once your teacher publishes Chapter '+s.chapter+' questions, they’ll appear here. In the meantime, practise the same skills in a lesson.');
      button(card,'pd-action','Go to Chapter '+s.chapter,()=>{
        close(s,false);
        window.StudyPlan.go('chapter'+s.chapter);
      },'arrow-right');
      return focus(s);
    }
    const lead=nextGroup(s,data);
    const rows=box(s.body,'pd-groups');
    if(lead){
      const b=button(rows,'pd-group pd-atlas pd-lead','',()=>load(s,lead.unit));
      b.dataset.unit=lead.unit;
      const tag=add(b,'span','pd-tag');
      icon(tag,'book-2');tag.append(s.chapter===2?'Ch. 2 · Communication':'Ch. 1 · Information representation');
      add(b,'strong','pd-lead-topic',lead.title||lead.topic);
      add(b,'span','pd-lead-meta',(lead.pending?'To correct · '+lead.pending+' · Passed ':'Passed ')+tally(lead.passed,lead.total).join(' / ')+
        (lead.blocked?' · '+lead.blocked+' on hold':''));
      const action=add(b,'span','pd-lead-action',lead.pending?'Correct now':lead.passed||lead.unit===s.recent?'Resume':'Start');
      icon(action,'arrow-right');
      emblem(b,s);
      progress(b,data);
    }else{
      const head=box(rows,'pd-atlas');
      const tag=box(head,'pd-tag');icon(tag,'book-2');tag.append(s.chapter===2?'Ch. 2 · Communication':'Ch. 1 · Information representation');
      add(head,'h3','',data.total===data.completed?'Drills complete':'Remaining questions are on hold');
      if(data.total)progress(head,data);
    }
    for(const g of data.units){
      if(g===lead)continue;
      const done=g.total>0&&g.passed===g.total;
      const b=button(rows,'pd-group','',()=>load(s,g.unit));
      b.dataset.unit=g.unit;
      const patch=add(b,'span','pd-glyph');if(s.chapter===2)patch.textContent=g.unit;
      else icon(patch,glyphs[g.unit-1]);
      const title=add(b,'span','pd-name');
      add(title,'strong','',g.title||g.topic);
      if(g.pending)add(title,'small','',g.pending+' to correct');
      if(g.blocked)add(title,'small','',g.blocked+' on hold');
      add(b,'span','pd-stat',!g.total?'Not available':done?'Passed':tally(g.passed,g.total).join(' / '));
      icon(b,done?'circle-check':'chevron-right');
      b.disabled=!g.total;
    }
    add(s.body,'p','pd-note','Only the requested answer is checked. Exam marks stay the same.');
    focus(s);
  }
  function recap(s,g,data){
    s.el.dataset.view='recap';
    const card=box(s.body,'pd-empty');
    const done=g.total>0&&g.total===g.passed;
    if(done){
      const next=nextGroup(s,data,g.unit);
      const all=data.completed===data.total;
      card.classList.add('pd-finish');
      const scene=box(card,'pd-scene');
      emblem(scene,s);
      const seal=add(scene,'span','pd-seal');
      icon(seal,'circle-check');seal.append(g.passed+' / '+g.total);
      add(card,'h3','',all?'All Chapter '+s.chapter+' drills passed':'Set complete');
      add(card,'p','',(g.title||g.topic)+' · '+g.passed+' correct');
      progress(card,data);
      if(next){
        const text=(next.passed?'Resume':'Next')+' · '+(next.title||display(next.topic));
        const go=button(card,'pd-action pd-forward',text,()=>load(s,next.unit));
        icon(go,'arrow-right');
      }else{
        if(!all)add(card,'p','','More drills will open when your exam or marking is complete.');
        button(card,'pd-action','Back to topics',()=>load(s,0),'arrow-left');
      }
    }else{
      icon(card,g.blocked?'clock':'file-search');
      add(card,'h3','',g.blocked?'Practice on hold':'No questions in this set');
      add(card,'p','',g.blocked?'Questions on hold · '+g.blocked+'. A timed practice session, assignment or pending mark can pause a drill.':'Choose another topic for now.');
      button(card,'pd-action','Back to topics',()=>load(s,0),'arrow-left');
    }
    focus(s);
  }
  function paper(s,host,q,image){
    const ref=navigation.describe({id:q.question_id}).label+(q.part==='Full question'?'':' '+q.part);
    const b=button(host,'pd-scan',null,()=>viewer(s,q,image,ref));
    b.setAttribute('aria-label',ref+', enlarge the full question');
    b.setAttribute('aria-haspopup','dialog');
    const caption=add(b,'span','pd-source');
    add(caption,'strong','',ref);
    const action=add(caption,'span','pd-expand');icon(action,'arrows-maximize');action.append('Zoom in');
    const crop=add(b,'span','pd-crop');
    // Place the untouched, authorised scan behind a viewport, preserving its aspect ratio.
    crop.style.aspectRatio=image.naturalWidth+' / '+(image.naturalHeight*(q.end-q.start));
    image.alt=ref+' question crop';
    image.style.transform='translateY('+(-q.start*100)+'%)';
    crop.append(image);
  }
  function viewer(s,q,preview,ref){
    if(s!==session||s.viewer)return;
    const dialog=s.viewer=add(s.el,'dialog','pd-viewer');
    dialog.setAttribute('aria-label','Full question '+ref);
    const head=box(dialog,'pd-vhead');
    const back=button(head,'pd-return','Back',()=>dialog.close(),'arrow-left');
    add(head,'span','',ref);
    const pane=box(dialog,'pd-page');
    pane.tabIndex=0;
    pane.setAttribute('aria-label','Question image. Drag or use the arrow keys to scroll.');
    const sheet=box(pane,'pd-sheet');
    const image=add(sheet,'img','pd-full');
    image.width=preview.naturalWidth;image.height=preview.naturalHeight;
    image.alt=ref+' in full';image.draggable=false;image.src=s.url;
    const marker=box(sheet,'pd-target');
    marker.style.top=(100*q.start)+'%';marker.style.height=(100*(q.end-q.start))+'%';
    const tools=box(dialog,'pd-tools');
    const minus=tool(tools,'minus','Zoom out',()=>resize(-1));
    const number=add(tools,'output','pd-scale');number.setAttribute('aria-label','Zoom level');
    const plus=tool(tools,'plus','Zoom in',()=>resize(1));
    button(tools,'pd-locate','Find part',()=>resize(0,true),'file-search');
    const scales=[1,1.25,1.5,1.75,2,2.5,3,4];
    let level=0,drag;
    function resize(direction,reset=false){
      const w=pane.clientWidth,h=pane.clientHeight;
      const x=(pane.scrollLeft+w/2)/sheet.clientWidth,y=(pane.scrollTop+h/2)/sheet.clientHeight;
      level=reset?Math.max(0,scales.findIndex(k=>k*w>=570)):Math.min(scales.length-1,Math.max(0,level+direction));
      sheet.style.width=(100*scales[level])+'%';
      minus.disabled=level===0;plus.disabled=level===scales.length-1;
      if(document.activeElement===document.body&&(minus.disabled||plus.disabled))
        (minus.disabled?plus:minus).focus({preventScroll:true});
      number.textContent=Math.round(100*scales[level])+'%';
      pane.scrollLeft=reset?0:x*sheet.clientWidth-w/2;
      pane.scrollTop=reset?Math.min(q.start*sheet.clientHeight-18,(q.start+q.end)*sheet.clientHeight/2-h/2):y*sheet.clientHeight-h/2;
    }
    pane.onpointerdown=e=>{
      if(e.pointerType!=='mouse'||e.button!==0)return;
      pane.setPointerCapture(e.pointerId);
      drag={x:e.clientX+pane.scrollLeft,y:e.clientY+pane.scrollTop};
    };
    pane.onpointermove=e=>{
      if(drag){pane.scrollLeft=drag.x-e.clientX;pane.scrollTop=drag.y-e.clientY;}
    };
    pane.onlostpointercapture=()=>{drag=null;};
    dialog.onclose=()=>{dialog.remove();if(s.viewer===dialog)s.viewer=null;};
    dialog.showModal();back.focus({preventScroll:true});resize(0,true);
  }
  function exercise(s,id,q,g,image){
    if(q.tries)s.recent=q.unit;
    const root=s.body;root.replaceChildren();
    const tag=box(root,'pd-tag');
    icon(tag,'file-search');
    add(tag,'span','',s.chapter===2?'One marking point':'Past papers');
    add(tag,'span','pd-pass','Passed '+g.passed+' / '+g.total);
    const task=add(root,'h3','pd-task',q.task);task.id='pd-task';
    paper(s,root,q,image);
    const form=add(root,'form','pd-form');
    // IME composition Enter confirms the candidate; it must not submit.
    form.addEventListener('keydown',e=>{if(e.key==='Enter'&&(e.isComposing||e.keyCode===229))e.preventDefault();});
    const choice=q.format==='choice'&&Array.isArray(q.options)&&q.options.length===3&&q.options.every(o=>typeof o==='string');
    const label=add(form,choice?'div':'label','pd-label',choice?'Choose one · Practice options':'Your answer');
    if(!choice)label.htmlFor='pd-answer';
    const row=box(form,choice?'pd-choices':'pd-input');
    const answer=add(row,'input','pd-answer');
    answer.id='pd-answer';answer.required=true;answer.maxLength=64;
    const radios=[];
    if(choice){
      answer.type='hidden';row.setAttribute('role','radiogroup');
      row.setAttribute('aria-labelledby','pd-task');row.setAttribute('aria-describedby','pd-feedback');
      for(const [n,text] of q.options.entries()){
        const option=add(row,'label','pd-option');
        const radio=add(option,'input');
        radio.type='radio';radio.name='pd-choice';radio.value=n+1;radio.required=true;
        radio.onchange=()=>{answer.value=radio.value;answer.dispatchEvent(new Event('input'));};
        radios.push(radio);
        add(option,'b','','ABC'[n]).setAttribute('aria-hidden','true');
        add(option,'span','',text);
      }
    }
    answer.spellcheck=false;answer.autocapitalize='off';answer.autocomplete='off';
    const placeholders={integer:'Whole number',hex:'Hexadecimal digits',binary:'Enter the required bits',
      letter:'Letter',word:'Follow the prompt',term:'Short answer',decimal:'Number'};
    answer.placeholder=Object.hasOwn(placeholders,q.format)?placeholders[q.format]:'Your answer';
    answer.setAttribute('aria-describedby','pd-task pd-feedback');
    answer.inputMode=q.format==='decimal'?'decimal':['binary','integer'].includes(q.format)?'numeric':'text';
    answer.enterKeyHint='done';
    if(['integer','decimal'].includes(q.format)){
      // The numeric keyboards on some phones omit the minus sign.
      const sign=button(row,'pd-sign','±',()=>{
        if(answer.disabled)return;
        // Fold a leading space / full-width minus first, or the toggle
        // would produce "- -5" / "-－5" instead of flipping the sign.
        const value=answer.value.trim().replace(/^[－−]/,'-');
        if(value.startsWith('-'))answer.value=value.slice(1);
        else if(value.length<64)answer.value='-'+value;
        else answer.value=value;
        answer.dispatchEvent(new Event('input'));answer.focus();
      });
      sign.setAttribute('aria-label','Change sign');
    }
    const note=box(form,'pd-feedback');
    note.id='pd-feedback';note.setAttribute('role','status');
    const go=button(form,'pd-action pd-submit','Check answer');
    go.type='submit';go.disabled=true;
    add(form,'p','pd-note',s.chapter===2?'Practice only · Exam marks stay unchanged.':'This checks one answer and leaves your exam marks unchanged.');
    function feedback(kind,title,detail){
      note.replaceChildren();note.dataset.kind=kind;
      const name=add(note,'strong');
      icon(name,kind==='right'?'circle-check':kind==='hint'?'bulb':'info-circle');
      name.append(title);
      if(detail)add(note,'p','',detail);
    }
    function lock(value){
      answer.disabled=value;
      for(const b of row.querySelectorAll('button,input[type=radio]'))b.disabled=value||b.parentElement.dataset.result==='miss';
    }
    if(q.hint)feedback('hint','Previous hint',q.hint);
    let tries=q.tries,pending,busy=false,missed='';
    // Mirror the server's answer folding (paper_drills.check /
    // network_papers._term) so the same wrong answer rewritten
    // (full-width, hex case, 0x/0b prefix, grouping spaces, leading
    // zeros/sign, a unit suffix, word case) cannot burn another try.
    const fold=v=>{
      let s=v.normalize('NFKC').replace(/[\u2212\u2013\ufe63]/g,'-')
        .replace(/[\u3000\u00a0\u202f]/g,' ').trim();
      if(q.format==='binary'||q.format==='hex'){
        if(/^0[xb]/i.test(s))s=s.slice(2);
        return s.replace(/ /g,'').toUpperCase();
      }
      if(q.format==='integer'||q.format==='decimal'){
        s=s.replace(/(?:\s*(?:bytes?|kibibytes?|megabytes?|samples\/s|samples per second|bits?|B|KiB|MB|Hz|字节|次\/秒|位))$/i,'');
        const m=s.replace(/[,\s]/g,'').match(/^([+-]?)(\d+)(?:\.(\d+))?$/);
        if(m){
          const whole=m[2].replace(/^0+(?=\d)/,'');
          const frac=(m[3]||'').replace(/0+$/,'');
          const zero=whole==='0'&&!frac;
          return (m[1]==='-'&&!zero?'-':'')+whole+(frac?'.'+frac:'');
        }
        return s.toLowerCase();
      }
      s=s.replace(/,/g,'').replace(/\s+/g,' ').toLowerCase().replace(/\.$/,'').trim();
      if(/^[a-z](?:\.[a-z]){1,5}$/.test(s))s=s.replace(/\./g,'');
      return s;
    };
    answer.oninput=()=>{
      go.disabled=busy||!answer.value.trim()||fold(answer.value)===missed;
      if(note.dataset.kind==='invalid')note.replaceChildren();
    };
    form.onsubmit=async e=>{
      e.preventDefault();
      const value=answer.value.trim();
      if(!current(s,id)||!value||fold(value)===missed||busy||go.disabled)return;
      if(!pending||pending.answer!==value||pending.tries!==tries){
        pending={unit:q.unit,key:q.key,tries,answer:value,request_id:crypto.randomUUID()};
        if(s.chapter===2)pending.chapter=2;
      }
      busy=true;lock(true);go.disabled=true;go.textContent='Checking…';
      // A retry of the same value after a lost response must use the same ID.
      let reply;
      try{reply=await api(path+'/check','POST',pending);if(!reply||typeof reply!=='object')throw Error('Empty reply');}
      catch(e){
        if(!current(s,id))return;
        if(e.status===403||e.status===401)return close(s);
        if(e.status===409||e.status===404){
          feedback('stale','Progress changed','Load the latest question.');
          go.type='button';go.disabled=false;go.textContent='View progress';go.onclick=()=>load(s,q.unit);
          go.focus();return;
        }
        const invalid=e.status===422;
        if(invalid)pending=null;
        feedback('invalid',invalid?'Check the format':'No result yet',
          invalid?(e.message&&!e.message.includes('[object')?e.message:'Follow the format in the question.'):
          e.status===429?'Wait a moment and try again.':'Your answer is still here. Try again.');
        busy=false;lock(false);go.disabled=false;go.textContent=invalid?'Check again':'Retry';
        (choice?radios.find(b=>b.checked):answer)?.focus({preventScroll:true});go.scrollIntoView({block:'nearest'});
        return;
      }
      if(!current(s,id))return;
      s.recent=q.unit;tries=reply.tries;pending=null;go.disabled=false;s.changed=true;
      if(!reply.correct){
        missed=fold(value);busy=false;lock(false);go.disabled=true;go.textContent='Check again';
        feedback('hint','Try again',reply.hint);
        if(choice){
          const previous=radios.find(b=>b.checked);
          if(previous){previous.checked=false;previous.disabled=true;previous.parentElement.dataset.result='miss';}
          answer.value='';go.disabled=true;
          radios.find(b=>b.parentElement.dataset.result!=='miss')?.focus({preventScroll:true});
        }else{answer.focus({preventScroll:true});answer.select();}
      }else{
        tag.querySelector('.pd-pass').textContent='Passed '+(g.passed+1)+' / '+g.total;
        feedback('right',tries>1?'Correction complete':'Correct',reply.explanation);
        if(tries>1){
          const line=add(note,'div','pd-scheduled');
          icon(line,'calendar-event');
          add(line,'span','','Added to Mistakes. Try a similar question tomorrow.');
        }
        if(choice)radios.find(b=>b.checked).parentElement.dataset.result='pass';
        go.type='button';
        go.textContent=s.fromSet?'Back to lesson':g.passed+1+g.blocked>=g.total?'See progress':'Next question';
        icon(go,'arrow-right');
        go.onclick=s.fromSet?()=>close(s):()=>load(s,q.unit);
        go.focus({preventScroll:true});
      }
      go.scrollIntoView({block:'nearest'});
    };
    focus(s);
  }
  window.addEventListener('hashchange',()=>{
    if(session&&location.hash!==session.route)close(session);
  });
  window.addEventListener('pagehide',()=>{
    if(session)session.route=null;
    close(session,false);
  });
  return {open,entry,leave:()=>close(session,false)};
})();
