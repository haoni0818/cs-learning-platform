'use strict';

// One view per question. The adapter checks permissions again on each read.
// Never send a student's answer, mark or comment to the scheme endpoint.
window.PaperScheme=(()=>{
  function add(parent,tag,cls,text){
    const node=document.createElement(tag);
    if(cls)node.className=cls;
    if(text!=null)node.textContent=text;
    parent.append(node);
    return node;
  }
  const marks=n=>n+(n===1?' mark':' marks');
  function feedback(host,comment,teacher,{id,max},mark){
    host.replaceChildren();
    if(!comment.trim())return;
    const parse=window.PaperFocus?.feedback;
    const lines=parse?.(id,mark,max,comment,teacher&&mark==null)?.lines;
    if(teacher&&parse&&!lines){
      const target=id.split('_').at(-1).toUpperCase()+(mark==null?'':' ('+mark+'/'+max+')');
      add(host,'p','ps-warning wrong','Check the part labels and scores for '+target+'.').setAttribute('role','status');
      return;
    }
    if(!lines?.some(row=>row.part)){
      if(teacher)return; // The editable field already shows this text.
      add(host,'strong','','Teacher comment');
      add(host,'p','',comment);
      return;
    }
    if(teacher){
      host=add(host,'details','ps-preview');
      add(host,'summary','','Preview student feedback');
    }else add(host,'strong','','Teacher feedback');
    for(const {part,score,max,text} of lines){
      if(!part){if(text.trim())add(host,'p','',text);continue;}
      const line=add(host,'div','ps-point'+(score<max?' ps-lost':''));
      add(line,'strong','',part+' · '+score+'/'+max);
      add(line,'span','',score<max?marks(max-score)+' lost':'Full marks');
      if(text)add(line,'p','',text);
    }
  }

  function validImage(url){
    // Keep binary, dimension and static-image checks identical to the adapter.
    return typeof url==='string'&&url.length<=800000&&
      (url.startsWith('data:image/png;base64,')||url.startsWith('data:image/webp;base64,'))&&
      window.ClassCloud.schemeImage(url)===true;
  }
  function validPart(p){
    return p&&typeof p.part==='string'&&p.part.trim()&&p.part.length<=64&&
      Number.isInteger(p.max)&&p.max>0&&p.max<=100&&
      [p.answer,p.criteria].every(t=>typeof t==='string'&&t.length<=16000)&&
      (p.answer.trim()||p.criteria.trim());
  }
  function alternative(parent,parts){
    const text=add(parent,'details','ps-alternative');
    add(text,'summary','','View text alternative');
    for(const part of parts){
      const box=add(text,'div','ps-part');
      add(box,'strong','',part.part+' · '+marks(part.max));
      if(part.answer.trim())add(box,'p','',part.answer);
      if(part.criteria.trim()&&part.criteria!==part.answer)add(box,'p','',part.criteria);
    }
  }
  function guide(host,{id,version,max,active}){
    const panel=add(host,'section','ps-guide');
    const title='Original mark scheme · '+id.split('_').at(-1).toUpperCase();
    const live=()=>panel.isConnected&&active();
    async function load(){
      if(!live())return;
      panel.replaceChildren();
      const bar=add(panel,'div','ps-bar');
      const heading=add(bar,'strong','',title);
      const body=add(panel,'div','ps-content');
      const notice=add(panel,'div','ps-notice');
      add(body,'p','','Loading mark scheme…').setAttribute('role','status');
      function failed(message,parts){
        if(!notice.isConnected||!live())return;
        notice.replaceChildren();
        add(notice,'p','',message).setAttribute('role','status');
        const retry=add(notice,'button','ps-button','Retry');
        retry.type='button';
        retry.onclick=()=>{if(retry.isConnected)return load();};
        if(parts)alternative(notice,parts);
      }
      let data;
      try{
        data=await window.ClassCloud.paperScheme(id,version);
        if(!live())return;
        const {parts}=data;
        if(!Array.isArray(parts)||!parts.length||parts.length>64||!parts.every(validPart)||
            parts.reduce((n,p)=>n+p.max,0)!==max)throw Error();
      }catch{
        body.replaceChildren();
        failed('The mark scheme could not be loaded.');
        return;
      }
      const {images,parts}=data;
      body.replaceChildren();
      try{
        if(!Array.isArray(images)||!images.length||images.length>6||!images.every(validImage))throw Error();
      }catch{
        failed('The original mark scheme could not be displayed.',parts);
        return;
      }
      if(images.length>1)heading.textContent=title+' · '+images.length+' pages';
      const zoom=add(bar,'button','ps-button','Enlarge');
      zoom.type='button';
      zoom.setAttribute('aria-pressed','false');
      const frame=add(body,'div','ps-pages');
      frame.tabIndex=0;
      frame.setAttribute('role','region');
      frame.setAttribute('aria-label',title);
      zoom.onclick=()=>{
        if(!live()||!frame.isConnected)return;
        const ratio=frame.scrollTop/Math.max(1,frame.scrollHeight);
        const wide=frame.classList.toggle('ps-wide');
        zoom.textContent=wide?'Fit width':'Enlarge';
        zoom.setAttribute('aria-pressed',String(wide));
        frame.scrollTop=ratio*frame.scrollHeight;
      };
      let missing=0;
      for(const [i,url] of images.entries()){
        const page=add(frame,'div','ps-page');
        const img=add(page,'img');
        img.alt=title+' · Page '+(i+1)+' of '+images.length;
        img.draggable=false;
        img.onerror=()=>{
          if(!live()||!img.isConnected)return;
          page.replaceChildren();
          add(page,'p','','Page '+(i+1)+' could not be displayed.');
          if(++missing===images.length){
            zoom.remove();
            body.replaceChildren();
            failed('The original mark scheme could not be displayed.',parts);
          }else if(missing===1)failed('Some pages could not be displayed.',parts);
        };
        img.src=url;
      }
    }
    load();
  }
  function mount(parent,options){
    const {id,version,max,teacher=false,returned,active}=options;
    if(!Number.isInteger(version)||version<1||version>10||!/^9618_[msw]\d\d_1[123]_q[1-9]\d?$/.test(id)||
        !Number.isInteger(max)||max<1||!active())return;
    if(teacher!==true&&(returned?.version!==version||typeof returned.items?.[id]?.comment!=='string'))return;
    const host=add(parent,'div','paper-scheme');
    const showGuide=typeof window.ClassCloud?.paperScheme==='function';
    if(teacher&&showGuide)guide(host,options);
    const notes=add(host,'div','ps-notes'+(teacher?'':' pp-teacher-note'));
    if(!teacher&&showGuide)guide(host,options);
    let previous,previousMark;
    function update(comment,mark){
      if(!teacher)mark=returned.items[id].mark;
      if(previous===comment&&previousMark===mark)return;
      feedback(notes,comment,teacher,options,mark);
      previous=comment;previousMark=mark;
    }
    if(!teacher)update(returned.items[id].comment);
    return {update};
  }
  return Object.freeze({mount});
})();
