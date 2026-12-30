'use strict';

// Review locally. Only an explicit teacher confirmation writes a selection.
window.P3Teacher=(()=>{
  const {put,div,btn,picture,solution,flashArt}=window.P3Practice;
  const pins=window.P3Pack.ids;
  function selectionCode(selected) {
    const bytes=[];
    for(let i=0;i<pins.length;i+=8){
      let byte=0;
      for(let j=0;j<8;j++)if(selected.has(pins[i+j]))byte|=1<<j;
      bytes.push(byte);
    }
    return 'P3R1-'+btoa(String.fromCharCode(...bytes));
  }
  function selectionKeys(code) {
    if(typeof code!=='string'||!code.startsWith('P3R1-'))throw Error('Check the round selection code.');
    let raw; try{raw=atob(code.slice(5));}catch{throw Error('Check the round selection code.');}
    const keys=new Set(pins.filter((_,i)=>raw.charCodeAt(i>>3)&(1<<(i%8))));
    if(selectionCode(keys)!==code)throw Error('Check the round selection code.');
    return keys;
  }
  function editor(host,all,prior,onChange){
    host.replaceChildren();
    let selected=new Set(prior);
    const filter=div(host,'flex wrap selectrow');
    const unit=put(filter,'select');
    unit.setAttribute('aria-label','Unit');
    put(unit,'option','','All units').value='';
    for(const id of new Set(all.map(c=>c.unit)))put(unit,'option','',id).value=id;
    const type=put(filter,'select');
    type.setAttribute('aria-label','Kind');
    for(const [value,label] of [['','All items'],['f','Cards'],['d','Problems'],['selected','Selected']]){
      put(type,'option','',label).value=value;
    }
    const summary=div(host,'p3-choice');
    const line=div(host,'flex wrap');
    const picker=put(line,'select');
    picker.setAttribute('aria-label','Review item');
    let matches=[];
    const actions=div(host,'flex wrap subhead');
    const content=div(host,'p3-preview');
    const choice=btn(actions,'Include',()=>{
      const key=picker.value;
      if(selected.has(key))selected.delete(key);else selected.add(key);
      refresh(key,true);
    },'primary');
    btn(actions,'Next  →',()=>{
      const next=matches[(picker.selectedIndex+1)%matches.length];
      if(next){picker.value=next.key;show()}
    });
    btn(actions,'Include visible',()=>{for(const c of matches)selected.add(c.key);refresh(picker.value,true)});
    btn(actions,'Remove visible',()=>{for(const c of matches)selected.delete(c.key);refresh(picker.value,true)});
    function show(){
      content.replaceChildren();
      const c=matches[picker.selectedIndex];
      choice.disabled=!c;
      if(!c){div(content,'hint','No items in this filter.');return}
      choice.textContent=selected.has(c.key)?'Remove':'Include';
      div(content,'eyebrow',c.unit+'  /  '+c.key);
      put(content,'h2','',c.title||c.q);
      if(c.title){
        const prompt=put(content,'p','prompt',c.q);
        window.ExamLayout?.written(prompt);
        picture(content,c);
        solution(div(content,'solution'),c);
      }else{
        flashArt(content,c);
        div(content,'solution',c.a);
      }
    }
    function refresh(key='',edited=false){
      matches=all.filter(c=>(!unit.value||c.unit===unit.value)&&
        (!type.value||(type.value==='selected'?selected.has(c.key):c.key.startsWith(type.value))));
      picker.replaceChildren();
      for(const c of matches){
        put(picker,'option','',(selected.has(c.key)?'✓ ':'')+c.key+' · '+(c.title||c.q)).value=c.key;
      }
      if(matches.some(c=>c.key===key))picker.value=key;
      const list=all.filter(c=>selected.has(c.key)),cards=list.filter(c=>!c.title).length;
      summary.textContent=matches.length+' visible · '+cards+' cards + '+(list.length-cards)+' problems selected';
      show();
      onChange(list,selectionCode(selected),edited);
    }
    unit.onchange=type.onchange=()=>refresh(picker.value);
    picker.onchange=show;
    refresh();
    return code=>{
      const keys=selectionKeys(code);
      if([...keys].some(key=>!all.some(c=>c.key===key)))throw Error('Load the full pack before applying selections.');
      selected=keys;
      refresh('',true);
    };
  }
  let cleanup;
  function stop(){cleanup?.();cleanup=null}
  function start(){
    stop();
    const host=document.getElementById('p3-round-teacher');
    if(!host)return;
    const cloud=window.ClassCloud;
    const panel=div(host,'p3-round p3-editor');
    let active=true,loaded=false,reading=false,writing=false,stamp,current=[],draft=[],apply;
    const alive=()=>active&&panel.isConnected;
    div(panel,'hint','Source cards by Zhao Jiachen. This selection is separate from the original cards.');
    const status=div(panel,'p3-status');
    status.setAttribute('role','status');
    const controls=put(panel,'fieldset');
    const file=put(controls,'input');
    file.type='file';file.accept='.json,application/json';
    file.setAttribute('aria-label','Paper 3 round pack');
    const codeRow=div(controls,'flex wrap selectrow');
    const code=put(codeRow,'input');
    code.placeholder='Optional selection code';
    code.setAttribute('aria-label','Offline selection code');
    btn(codeRow,'Apply code',()=>{
      try{apply(code.value.trim());status.textContent='Selection staged. Check the changes below.'}
      catch(e){status.textContent=e.message}
    });
    const work=div(controls,'');
    const diff=div(controls,'p3-diff');
    const actions=div(controls,'flex wrap');
    const publish=btn(actions,'Publish selection to G12',async()=>{
      if(!loaded||writing||reading||publish.disabled)return;
      if(!confirm(diff.textContent+' Replace the G12 quick round selection?'))return;
      writing=true;controls.disabled=true;
      status.textContent='Publishing the confirmed selection…';
      try{
        const result=await cloud.publishRound(draft,stamp);
        if(!alive())return;
        current=result.items;stamp=result.stamp;
        changed(draft);
        status.textContent='G12 now has '+current.length+' quick round items.';
      }catch(e){
        if(alive()){status.textContent=e.message;loaded=false;publish.disabled=true}
      }finally{writing=false;controls.disabled=false}
    },'primary');
    const reload=btn(panel,'Reload published selection',()=>read(),'link');
    function changed(list){
      draft=list;
      const old=new Set(current.map(c=>c.key)),add=draft.filter(c=>!old.has(c.key)).length;
      const remove=old.size-draft.length+add;
      diff.textContent='Add '+add+' · Withdraw '+remove+' · Keep '+(old.size-remove)+'.';
      publish.disabled=!loaded||(!add&&!remove);
    }
    async function read(){
      if(!alive()||reading||writing)return;
      if(loaded&&!publish.disabled&&!confirm('Discard unpublished changes and reload?'))return;
      reading=true;controls.disabled=true;reload.disabled=true;status.textContent='Checking the selection…';
      try{
        const result=await cloud.paperRound();
        if(!alive())return;
        current=result.items;stamp=result.stamp;loaded=true;
        file.value='';
        apply=editor(work,current,current.map(c=>c.key),changed);
        status.textContent=current.length+' published. Load the complete JSON pack to add items.';
      }catch{
        loaded=false;status.textContent='Could not verify the published selection. Try reloading.';
      }finally{reading=false;controls.disabled=!loaded;reload.disabled=false}
    }
    file.onchange=async()=>{
      if(!loaded||reading||writing||!file.files[0])return;
      reading=true;controls.disabled=true;
      try{
        const all=await window.P3Pack.read(file.files[0]);
        if(!alive())return;
        apply=editor(work,all,draft.map(c=>c.key),changed);
        status.textContent=all.length+' verified. Nothing has been published by this import.';
      }catch(e){status.textContent=e.message}
      finally{file.value='';reading=false;controls.disabled=false}
    };
    controls.disabled=true;
    host.ontoggle=()=>{if(host.open&&!loaded)read()};
    cleanup=()=>{active=false;host.ontoggle=null;host.open=false;panel.remove()};
    if(location.hash==='#p3-round-teacher'){host.open=true;host.scrollIntoView({block:'start'})}
    if(host.open)read();
  }
  return {start,stop,editor,selectionCode,selectionKeys};
})();
