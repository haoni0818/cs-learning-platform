'use strict';

// Unchecked work belongs to this tab only. Never add it to the account
// profile, the question bank, a submission, or a progress record.
window.PromptDraft=(()=>{
  const storageKey='cs-prompt-drafts-v1',limit=24;
  const memory=new Map();
  let epoch=0;
  const natural=n=>Number.isSafeInteger(n)&&n>=0;
  const text=(s,max)=>typeof s==='string'&&s.length<=max;
  function valid(row){
    return text(row?.answer,32)&&text(row.work,1200)&&
      (row.radio===null||natural(row.radio)&&row.radio<64);
  }
  function clear(){
    epoch++;memory.clear();
    try{window.sessionStorage.removeItem(storageKey);}catch{}
  }
  function read(day){
    try{
      const raw=window.sessionStorage.getItem(storageKey);
      if(!raw)return [];
      const data=JSON.parse(raw);
      if(data?.day!==day){
        window.sessionStorage.removeItem(storageKey);
        return [];
      }
      if(Array.isArray(data.rows))return data.rows.slice(-limit).filter(row=>
        typeof row?.key==='string'&&/^[a-f0-9]{64}$/.test(row.key)&&valid(row));
    }catch{}
    return [];
  }
  function write(day,key,value){
    const rows=read(day).filter(row=>row.key!==key);
    if(value)rows.push({key,...value});
    try{
      if(rows.length)window.sessionStorage.setItem(storageKey,JSON.stringify({day,rows:rows.slice(-limit)}));
      else window.sessionStorage.removeItem(storageKey);
      return true;
    }catch{
      // A quota error must not resurrect an older version on reload.
      try{window.sessionStorage.removeItem(storageKey);}catch{}
      return false;
    }
  }
  // Only the digest crosses into sessionStorage. Without Web Crypto the
  // in-memory draft still works when moving between activities.
  async function fingerprint(identity){
    try{
      const bytes=new TextEncoder().encode(identity);
      const digest=await window.crypto.subtle.digest('SHA-256',bytes);
      return [...new Uint8Array(digest)].map(n=>n.toString(16).padStart(2,'0')).join('');
    }catch{return null;}
  }
  function bind(form,{profile,day,slot,id,index,item,pos,run,submit}={}){
    if(!form||!text(profile,512)||!profile||!natural(day)||!text(slot,64)||!slot||
       !(natural(id)||text(id,128)&&id)||!natural(index)||!natural(pos)||
       typeof run!=='string'||!run||typeof item?.prompt!=='string'||!item.prompt)return;
    const answer=form.querySelector('input[name="answer"]');
    const radios=[...form.querySelectorAll('input[type="radio"][name="network"]')];
    if(!answer&&!radios.length)return;
    const area=form.querySelector('.exam-working')||
      (form.previousElementSibling?.matches('.exam-working')?form.previousElementSibling:null);
    const work=area?.querySelector('textarea'),note=area?.querySelector('span');
    const identity=JSON.stringify([profile,day,slot,id,index,pos,run,item.format,item.prompt,item.options,item.unit]);
    const version=epoch;
    let key=null,closed=false,edited=false;
    form.autocomplete='off';
    if(note)note.textContent='Optional · this tab only';
    function restore(value){
      if(!valid(value)||edited||closed||version!==epoch||!form.isConnected||
          answer?.value||work?.value||radios.some(r=>r.checked))return;
      if(answer){
        if(value.radio!==null||value.answer.length>answer.maxLength)return;
        answer.value=value.answer;
      }else if(value.radio!==null&&radios[value.radio]){
        radios[value.radio].checked=true;
        if(submit)submit.disabled=false;
      }
      if(work)work.value=value.work;
    }
    function save(value){
      memory.delete(identity);
      memory.set(identity,value);
      if(memory.size>limit)memory.delete(memory.keys().next().value);
      if(key&&!write(day,key,value)&&note)note.textContent='Optional · until reload';
    }
    function change(){
      if(closed||version!==epoch||!form.isConnected)return;
      edited=true;
      const n=radios.findIndex(r=>r.checked);
      const row={answer:answer?.value||'',work:work?.value||'',radio:n<0?null:n};
      save(valid(row)&&(row.answer||row.work||n>=0)?row:null);
    }
    const controls=[answer,work,...radios].filter(Boolean);
    for(const el of controls){
      el.addEventListener('input',change);
      el.addEventListener('change',change);
    }
    if(memory.has(identity))restore(memory.get(identity));
    fingerprint(identity).then(hash=>{
      if(version!==epoch)return;
      key=hash;
      if(!key){if(note)note.textContent='Optional · until reload';return;}
      if(memory.has(identity)){
        if(!write(day,key,memory.get(identity))&&note)note.textContent='Optional · until reload';
      }else restore(read(day).find(row=>row.key===key));
    });
    // Only the caller knows whether validation succeeded. A failed check,
    // closing the dialog or navigating away must leave the draft intact.
    return ()=>{
      if(closed||version!==epoch)return;
      closed=true;
      for(const el of controls){
        el.removeEventListener('input',change);
        el.removeEventListener('change',change);
      }
      save(null);
    };
  }
  return Object.freeze({bind,clear});
})();
