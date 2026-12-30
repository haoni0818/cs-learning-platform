'use strict';

window.StudioRound=(()=>{
  // Only the completed round can identify the question seen. A recent item
  // or a freshly generated variant might belong to a different attempt.
  function items(topics,session){
    if(!Array.isArray(topics)||!session||session.cards||session.homework||session.custom)return [];
    const {ids,results,history,variants,slot}=session;
    if(slot!==undefined&&!/^(?:daily|extra|focus|scheduled|review|skills-[0-5])$/.test(slot))return [];
    if(!Array.isArray(ids)||!Array.isArray(results)||!ids.length||ids.length>5||
       ids.length!==results.length||session.pos!==undefined&&session.pos!==ids.length)return [];
    const rows=[];
    ids.forEach((skill,pos)=>{
      const correct=results[pos];
      if(!Number.isInteger(skill)||skill<0||skill>=24||typeof correct!=='boolean')return;
      const entry=Array.isArray(history)?history[pos]:undefined;
      const fixed=variants&&Object.hasOwn(variants,skill)?variants[skill]:undefined;
      if(entry!==undefined&&(!entry||entry.id!==skill||entry.correct!==correct||
         fixed!==undefined&&fixed!==entry.index))return;
      if(entry===undefined&&ids.indexOf(skill)!==ids.lastIndexOf(skill))return;
      const index=entry===undefined?fixed:entry.index;
      const unit=topics[Math.floor(skill/4)]?.skills?.[skill%4];
      if(!Number.isInteger(index)||index<0||!Array.isArray(unit?.items)||index>=unit.items.length)return;
      if(window.StudioRemix&&index>=window.StudioRemix.size(skill))return;
      const prompt=unit.items[index]?.prompt;
      if(typeof prompt!=='string'||!prompt.trim()||typeof unit.name!=='string'||!unit.name.trim())return;
      rows.push({skill,index,prompt,topic:unit.name,correct});
    });
    return rows;
  }
  function add(host,tag,name,text){
    const node=document.createElement(tag);
    if(name)node.className='studio-round-'+name;
    if(text!==undefined)node.textContent=text;
    host.append(node);
    return node;
  }
  function mount(host,rows,{edit,create}){
    const root=add(host,'details');
    root.className='studio-round';
    add(root,'summary','',rows.length?'Improve or create a question':'Create a question');
    const body=add(root,'div','body');
    let selected=rows.find(row=>!row.correct)||rows[0];
    if(selected){
      const prompt=document.createElement('p');
      prompt.className='studio-round-prompt';
      prompt.setAttribute('aria-live','polite');
      function showPrompt(text){
        if(window.ExamLayout)window.ExamLayout.render(prompt,text);
        else prompt.textContent=text;
      }
      showPrompt(selected.prompt);
      if(rows.length>1){
        const pick=add(body,'select','select');
        pick.setAttribute('aria-label','Question from this round');
        rows.forEach((row,i)=>{
          const option=add(pick,'option','',row.topic+(row.correct?'':' · Missed'));
          option.value=String(i);
          option.selected=row===selected;
        });
        pick.onchange=()=>{
          const row=rows[pick.selectedIndex];
          if(!row)return;
          selected=row;showPrompt(row.prompt);
        };
      }
      body.append(prompt);
    }
    const actions=add(body,'div','actions');
    if(selected){
      const improve=add(actions,'button','edit','Improve this question');
      improve.type='button';
      improve.onclick=()=>edit(selected);
    }
    const own=add(actions,'button','create','Create my own');
    own.type='button';
    own.onclick=()=>selected?create(selected):create();
    return root;
  }
  return Object.freeze({items,mount});
})();
