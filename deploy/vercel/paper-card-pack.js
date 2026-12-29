'use strict';

// Only fingerprints of the original contribution go into the application.
// Validate the teacher's file AND every published subset against the same
// revision. Review notes never enter a flashcard or a network request.
window.PaperCardPack=(({commit,digests,exam:edits={}})=>{
  const fields=['id','topic','front','back'];
  const ids=Object.freeze(Object.keys(digests));
  const object=o=>o!==null&&typeof o==='object'&&!Array.isArray(o);
  const exact=(o,keys)=>object(o)&&Object.keys(o).length===keys.length&&keys.every(k=>Object.hasOwn(o,k));
  const fail=()=>{throw Object.assign(Error('Use the original Paper 3 PR #1 file for this revision.'),{code:'invalid'});};
  function read(text,keys){
    if(typeof text!=='string'||text.length>2400000)fail();
    let file;
    try{file=JSON.parse(text.replace(/^\uFEFF/,''));}catch{fail();}
    if(!exact(file,keys)||file.commit!==commit)fail();
    return file;
  }
  async function verify(card){
    const bytes=new TextEncoder().encode(JSON.stringify(fields.map(k=>card[k])));
    const hash=await crypto.subtle.digest('SHA-256',bytes);
    if(btoa(String.fromCharCode(...new Uint8Array(hash)))!==digests[card.id])fail();
  }
  async function validate(cards){
    if(!Array.isArray(cards)||cards.length>ids.length)fail();
    const seen=new Set(),copy=[];
    for(const c of cards){
      if(!exact(c,fields)||!fields.every(k=>typeof c[k]==='string'&&c[k].length>0&&c[k].length<=3000)
        ||!Object.hasOwn(digests,c.id)||seen.has(c.id))fail();
      seen.add(c.id);
      const {id,topic,front,back}=c;
      copy.push(Object.freeze({id,topic,front,back}));
    }
    if(copy.length&&!globalThis.crypto?.subtle)throw Error('Open the secure class website to verify cards.');
    await Promise.all(copy.map(verify));
    return copy;
  }
  async function load(text){
    const file=read(text,['commit','cards']);
    if(!Array.isArray(file.cards)||file.cards.length!==ids.length)fail();
    const cards=await validate(file.cards);
    cards.sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0);
    return {commit,cards};
  }
  function restore(text){
    const file=read(text,['format','commit','entries']);
    if(file.format!==1||!object(file.entries))fail();
    const results=new Map();
    for(const [id,row] of Object.entries(file.entries)){
      if(!Object.hasOwn(digests,id)||!exact(row,['decision','note'])||!['','accept','edit','skip'].includes(row.decision)
          ||typeof row.note!=='string'||row.note.length>900)fail();
      results.set(id,{decision:row.decision,note:row.note});
    }
    return results;
  }
  function exportReview(map){
    const text=JSON.stringify({format:1,commit,entries:Object.fromEntries(map)},null,2);
    // Only produce files readable by both review interfaces.
    restore(text);
    return text;
  }
  // Render a checked card without changing the four signed-off fields. The
  // teacher's publication, withdrawal, import and progress use the original ID.
  function exam(card){
    if(!Object.hasOwn(edits,card.id))return card;
    const {source,front=card.front,back=card.back,suffix}=edits[card.id];
    return {id:card.id,topic:card.topic,front,back:suffix?back+'\n'+suffix:back,source};
  }
  // Credit this collection in both interfaces, outside the card and review data.
  const author='Zhao Jiachen';
  return Object.freeze({author,ids,commit,load,validate,restore,exportReview,exam});
})(/*PAPER_CARD_MANIFEST*/null);
