'use strict';
// An original-paper self-check is separate from a submitted exam attempt.
window.PaperDrill=(()=>{
  const path='/v1/paper-drill';
  const glyphs=['binary','math-function','typography','photo','headphones','box'];
  let session;
  function add(host,tag,style,text){
    const el=document.createElement(tag);
    if(style)el.className=style;
    if(text!=null)el.textContent=text;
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
  function entry(parent,unit=0){
    const b=button(parent,'pd-entry',unit?'试一道原卷小问':'原卷小练 · 第一章',()=>open(unit,b),'file-search');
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
    if(notify&&!leaving&&role==='student'){
      if(s.trigger?.isConnected)s.trigger.focus({preventScroll:true});
      if(s.changed)window.StudyPlan?.changed?.();
    }
  }
  function open(unit=0,trigger=document.activeElement,correction=false){
    if(leaving||role!=='student'||!Number.isInteger(unit)||unit<0||unit>6||session)return;
    const el=add(document.body,'dialog','pd-dialog');
    el.setAttribute('aria-labelledby','pd-heading');
    const s=session={el,trigger,id:0};
    const top=box(el,'pd-top');
    s.back=tool(top,'arrow-left','回到考点',()=>load(s,0),'pd-back');
    s.title=add(top,'h2','pd-heading');
    s.title.id='pd-heading';s.title.tabIndex=-1;
    s.close=tool(top,'x','关闭原卷小练',()=>close(s),'pd-close');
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
    s.title.textContent='原卷小练';
    add(s.body,'p','pd-loading',unit?'正在读取小问…':'正在整理第一章练习…');
    focus(s);
    let data;
    try{data=await api(path+'?unit='+unit);}
    catch(e){
      if(!current(s,id))return;
      if(e.status===403||e.status===401)return close(s);
      return problem(s,'暂时无法读取进度，请稍后重试。','重新读取',()=>load(s,unit,correction));
    }
    if(!current(s,id))return;
    s.body.replaceChildren();
    if(!unit)return topics(s,data);
    if(correction&&!data.item?.tries){
      s.changed=true;
      return problem(s,'订正进度有变化，请查看最新安排。','查看考点',()=>load(s,0));
    }
    const group=data.units.find(g=>g.unit===unit);
    if(!group)return problem(s,'这组练习已更新。','查看考点',()=>load(s,0));
    s.title.textContent=group.topic;
    if(!data.item)return recap(s,group,data);
    const q=data.item;
    if(q.unit!==unit||!(q.start>=0&&q.end>q.start&&q.end<=1)){
      return problem(s,'原卷区域暂时不可用。','重新读取',()=>load(s,unit,correction));
    }
    add(s.body,'p','pd-loading','正在载入原卷…');
    const image=new Image();
    try{
      s.controller=new AbortController();
      const response=await fetch('/v1/questions/'+encodeURIComponent(q.question_id)+'/image',{
        headers:authHeaders(),cache:'no-store',mode:'same-origin',redirect:'error',
        signal:AbortSignal.any?AbortSignal.any([s.controller.signal,AbortSignal.timeout(15000)]):AbortSignal.timeout(15000)
      });
      if(!current(s,id))return;
      if(response.status===401){close(s);closeAccountPage('expired');return;}
      if(!response.ok)throw Error();
      const blob=await response.blob();
      if(!current(s,id))return;
      if(blob.type!=='image/png')throw Error();
      s.url=URL.createObjectURL(blob);image.src=s.url;
      await image.decode();
    }catch{
      if(!current(s,id))return;
      clear(s);
      return problem(s,'原卷图像未能载入。可重试或返回考点。','重新载入',()=>load(s,unit,correction));
    }
    if(current(s,id))exercise(s,id,q,group,image);
  }
  // Prefer a group in progress, but never direct a learner to a held paper.
  function nextGroup(s,data,skip){
    const available=data.units.filter(g=>g.unit!==skip&&g.passed+g.blocked<g.total);
    return available.find(g=>g.pending&&g.unit===s.recent)||available.find(g=>g.pending)||
      available.find(g=>g.unit===s.recent)||available.find(g=>g.passed>0)||available[0];
  }
  function emblem(host){
    const img=add(host,'img','pd-mascot');
    img.src='/ui/chapter-flag.svg';img.alt='';img.width=240;img.height=176;
  }
  function progress(host,data){
    const summary=add(host,'span','pd-tally');
    add(summary,'span','','第一章进度');
    add(summary,'strong','',data.completed+' / '+data.total+' 题');
    const line=add(host,'span','pd-meter');
    line.setAttribute('aria-hidden','true');
    add(line,'span').style.width=(data.completed/data.total*100)+'%';
  }
  function topics(s,data){
    const lead=nextGroup(s,data);
    const rows=box(s.body,'pd-groups');
    if(lead){
      const b=button(rows,'pd-group pd-atlas pd-lead','',()=>load(s,lead.unit));
      b.dataset.unit=lead.unit;
      const tag=add(b,'span','pd-tag');
      icon(tag,'book-2');tag.append('第 1 章 · 数据表示');
      add(b,'strong','pd-lead-topic',lead.topic);
      add(b,'span','pd-lead-meta',(lead.pending?'待订正 '+lead.pending+' 题 · 已过 ':'本组已通过 ')+lead.passed+' / '+lead.total+' 题'+
        (lead.blocked?' · '+lead.blocked+' 题有任务或待评':''));
      const action=add(b,'span','pd-lead-action',lead.pending?'继续订正':lead.passed||lead.unit===s.recent?'接着练':'开始练习');
      icon(action,'arrow-right');
      emblem(b);
      progress(b,data);
    }else{
      const head=box(rows,'pd-atlas');
      const tag=box(head,'pd-tag');icon(tag,'book-2');tag.append('第 1 章 · 数据表示');
      add(head,'h3','',!data.total?'暂无原卷小问':data.total===data.completed?'本章小练全部通过':'剩余小问有任务或待评');
      if(data.total)progress(head,data);
    }
    for(const g of data.units){
      if(g===lead)continue;
      const done=g.total>0&&g.passed===g.total;
      const b=button(rows,'pd-group','',()=>load(s,g.unit));
      b.dataset.unit=g.unit;
      const patch=add(b,'span','pd-glyph');icon(patch,glyphs[g.unit-1]);
      const title=add(b,'span','pd-name');
      add(title,'strong','',g.topic);
      if(g.pending)add(title,'small','',g.pending+' 题待订正');
      if(g.blocked)add(title,'small','',g.blocked+' 题有任务或待评');
      add(b,'span','pd-stat',!g.total?'待发布':done?'已通过':g.passed+' / '+g.total);
      icon(b,done?'circle-check':'chevron-right');
      b.disabled=!g.total;
    }
    add(s.body,'p','pd-note','小练只核对指定答案，不计入考试成绩。');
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
      emblem(scene);
      const seal=add(scene,'span','pd-seal');
      icon(seal,'circle-check');seal.append(g.passed+' / '+g.total+' 题');
      add(card,'h3','',all?'第一章原卷小练全部通过':'本组小练全部通过');
      add(card,'p','',g.topic+'的 '+g.passed+' 道原卷小问，你都答对了。');
      progress(card,data);
      if(next){
        const text=(next.passed?'接着练':'下一组')+' · '+next.topic;
        const go=button(card,'pd-action pd-forward',text,()=>load(s,next.unit));
        icon(go,'arrow-right');
      }else{
        if(!all)add(card,'p','','剩余小问有整题任务或待评，收到评分后再来。');
        button(card,'pd-action','回到考点',()=>load(s,0),'arrow-left');
      }
    }else{
      icon(card,g.blocked?'clock':'file-search');
      add(card,'h3','',g.blocked?'整题有任务或待评':'这组暂时没有小问');
      add(card,'p','',g.blocked?'还有 '+g.blocked+' 题涉及整题任务或待评。完成任务并收到评分后再试。':'可以先选其他考点。');
      button(card,'pd-action','回到考点',()=>load(s,0),'arrow-left');
    }
    focus(s);
  }
  function paper(s,host,q,image){
    const ref=navigation.describe({id:q.question_id}).label+' '+q.part;
    const b=button(host,'pd-scan',null,()=>viewer(s,q,image,ref));
    b.setAttribute('aria-label',ref+'，放大查看完整原题');
    b.setAttribute('aria-haspopup','dialog');
    const caption=add(b,'span','pd-source');
    add(caption,'strong','',ref);
    const action=add(caption,'span','pd-expand');icon(action,'arrows-maximize');action.append('放大原图');
    const crop=add(b,'span','pd-crop');
    // Place the untouched, authorised scan behind a viewport, preserving its aspect ratio.
    crop.style.aspectRatio=image.naturalWidth+' / '+(image.naturalHeight*(q.end-q.start));
    image.alt=ref+' 原卷小问';
    image.style.transform='translateY('+(-q.start*100)+'%)';
    crop.append(image);
  }
  function viewer(s,q,preview,ref){
    if(s!==session||s.viewer)return;
    const dialog=s.viewer=add(s.el,'dialog','pd-viewer');
    dialog.setAttribute('aria-label','完整原题 '+ref);
    const head=box(dialog,'pd-vhead');
    const back=button(head,'pd-return','返回小练',()=>dialog.close(),'arrow-left');
    add(head,'span','',ref);
    const pane=box(dialog,'pd-page');
    pane.tabIndex=0;
    pane.setAttribute('aria-label','原题图像，可拖动或用方向键滚动');
    const sheet=box(pane,'pd-sheet');
    const image=add(sheet,'img','pd-full');
    image.width=preview.naturalWidth;image.height=preview.naturalHeight;
    image.alt=ref+' 所在完整原题';image.draggable=false;image.src=s.url;
    const marker=box(sheet,'pd-target');
    marker.style.top=(100*q.start)+'%';marker.style.height=(100*(q.end-q.start))+'%';
    const tools=box(dialog,'pd-tools');
    const minus=tool(tools,'minus','缩小',()=>resize(-1));
    const number=add(tools,'output','pd-scale');
    const plus=tool(tools,'plus','放大',()=>resize(1));
    button(tools,'pd-locate','定位本问',()=>resize(0,true),'file-search');
    const scales=[1,1.25,1.5,1.75,2,2.5,3,4];
    let level=0,drag;
    function resize(direction,reset=false){
      const w=pane.clientWidth,h=pane.clientHeight;
      const x=(pane.scrollLeft+w/2)/sheet.clientWidth,y=(pane.scrollTop+h/2)/sheet.clientHeight;
      level=reset?Math.max(0,scales.findIndex(k=>k*w>=570)):Math.min(scales.length-1,Math.max(0,level+direction));
      sheet.style.width=(100*scales[level])+'%';
      minus.disabled=level===0;plus.disabled=level===scales.length-1;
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
    add(tag,'span','','原卷小练');
    add(tag,'span','pd-pass','已过 '+g.passed+' / '+g.total);
    const task=add(root,'h3','pd-task',q.task);task.id='pd-task';
    paper(s,root,q,image);
    const form=add(root,'form','pd-form');
    const label=add(form,'label','pd-label','你的答案');
    label.htmlFor='pd-answer';
    const row=box(form,'pd-input');
    const answer=add(row,'input','pd-answer');
    answer.id='pd-answer';answer.required=true;answer.maxLength=64;
    answer.spellcheck=false;answer.autocapitalize='off';answer.autocomplete='off';
    answer.placeholder=({integer:'填写整数',hex:'填写十六进制数',binary:'按题目位数填写 0 或 1',
      letter:'填写字母',word:'按题目要求填写',decimal:'填写数字'})[q.format]||'填写答案';
    answer.setAttribute('aria-describedby','pd-task pd-feedback');
    answer.inputMode=q.format==='decimal'?'decimal':['binary','integer'].includes(q.format)?'numeric':'text';
    answer.enterKeyHint='done';
    if(['integer','decimal'].includes(q.format)){
      // The numeric keyboards on some phones omit the minus sign.
      const sign=button(row,'pd-sign','±',()=>{
        if(answer.disabled)return;
        if(answer.value.startsWith('-'))answer.value=answer.value.slice(1);
        else if(answer.value.length<64)answer.value='-'+answer.value;
        answer.dispatchEvent(new Event('input'));answer.focus();
      });
      sign.setAttribute('aria-label','切换正负号');
    }
    const note=box(form,'pd-feedback');
    note.id='pd-feedback';note.setAttribute('role','status');
    const go=button(form,'pd-action pd-submit','核对答案');
    go.type='submit';go.disabled=true;
    add(form,'p','pd-note','只核对这一处答案，整题成绩不变。');
    function feedback(kind,title,detail){
      note.replaceChildren();note.dataset.kind=kind;
      const name=add(note,'strong');
      icon(name,kind==='right'?'circle-check':kind==='hint'?'bulb':'info-circle');
      name.append(title);
      if(detail)add(note,'p','',detail);
    }
    function lock(value){
      answer.disabled=value;
      for(const b of row.querySelectorAll('button'))b.disabled=value;
    }
    if(q.hint)feedback('hint','上次的提示',q.hint);
    let tries=q.tries,pending,busy=false;
    answer.oninput=()=>{
      go.disabled=busy||!answer.value.trim();
      if(note.dataset.kind==='invalid')note.replaceChildren();
    };
    form.onsubmit=async e=>{
      e.preventDefault();
      const value=answer.value.trim();
      if(!current(s,id)||!value||busy||go.disabled)return;
      if(!pending||pending.answer!==value||pending.tries!==tries){
        pending={unit:q.unit,key:q.key,tries,answer:value,request_id:crypto.randomUUID()};
      }
      busy=true;lock(true);go.disabled=true;go.textContent='正在核对…';
      // A retry of the same value after a lost response must use the same ID.
      let reply;
      try{reply=await api(path+'/check','POST',pending);}
      catch(e){
        if(!current(s,id))return;
        if(e.status===403||e.status===401)return close(s);
        if(e.status===409||e.status===404){
          feedback('stale','进度已变化','请读取最新的小问。');
          go.type='button';go.disabled=false;go.textContent='查看最新进度';go.onclick=()=>load(s,q.unit);
          go.focus();return;
        }
        const invalid=e.status===422;
        if(invalid)pending=null;
        feedback('invalid',invalid?'检查填写格式':'暂时无法确认结果',
          invalid?(e.message&&!e.message.includes('[object')?e.message:'请按题目要求填写。'):
          e.status===429?'请稍等片刻再试。':'答案仍保留在本页，请重试。');
        busy=false;lock(false);go.disabled=false;go.textContent=invalid?'重新核对':'重试';
        answer.focus({preventScroll:true});go.scrollIntoView({block:'nearest'});
        return;
      }
      if(!current(s,id))return;
      s.recent=q.unit;tries=reply.tries;pending=null;go.disabled=false;s.changed=true;
      if(!reply.correct){
        busy=false;lock(false);go.textContent='再核对一次';
        feedback('hint','再试一次',reply.hint);
        answer.focus({preventScroll:true});answer.select();
      }else{
        tag.querySelector('.pd-pass').textContent='已过 '+(g.passed+1)+' / '+g.total;
        feedback('right',tries>1?'订正成功':'核对正确',reply.explanation);
        if(tries>1){
          const line=add(note,'div','pd-scheduled');
          icon(line,'calendar-event');
          add(line,'span','','已加入错题本，明天换一道同类题。');
        }
        go.type='button';go.textContent=g.passed+1+g.blocked>=g.total?'查看本组进度':'下一道';
        icon(go,'arrow-right');go.onclick=()=>load(s,q.unit);go.focus({preventScroll:true});
      }
      go.scrollIntoView({block:'nearest'});
    };
    focus(s);
  }
  window.addEventListener('pagehide',()=>close(session,false));
  return {open,entry,leave:()=>close(session,false)};
})();
