'use strict';

// All actions work on references to the bundled material. A bookmark never
// contains an answer, a question body, an account code or a grade.
window.SavedShelf = (() => {
  function add(host,tag,cls,text) {
    const el=document.createElement(tag);
    el.className=cls;
    if(text!=null)el.textContent=text;
    host.append(el);
    return el;
  }
  function icon(host) {
    const ns='http://www.w3.org/2000/svg';
    const svg=document.createElementNS(ns,'svg');
    svg.setAttribute('viewBox','0 0 24 24');
    svg.setAttribute('aria-hidden','true');
    const path=document.createElementNS(ns,'path');
    path.setAttribute('d','M5 21V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16l-7-4.6Z');
    svg.append(path);
    host.append(svg);
  }
  function controls(state,save,alert) {
    const model=window.StudyMarks;
    const has=ref=>model.has(state,ref);
    function change(ref){
      const before=state.marks;
      if(!model.toggle(state,ref,limit=>alert('You have saved '+limit+' Studio questions. Remove one from Saved to add another.')))return false;
      try{if(save())return true;}catch{}
      if(before===undefined)delete state.marks;
      else state.marks=before;
      alert('Could not save this change. Check your profile and try again.');
      return false;
    }
    function mount(host,ref,{compact=false,label='',after}={}){
      const b=add(host,'button','save-mark'+(compact?' compact':''));
      b.type='button';
      icon(b);
      const text=compact?null:add(b,'span','');
      function update(){
        const saved=has(ref);
        const action=saved?'Remove from Saved':'Save for later';
        b.title=action;
        b.setAttribute('aria-label',action+(label?' · '+label:''));
        b.setAttribute('aria-pressed',String(saved));
        if(text)text.textContent=saved?'Saved':'Save';
      }
      update();
      b.onclick=()=>{
        if(!b.isConnected||!change(ref))return;
        update();
        // One overlay at a time: a repeat toggle replaces the last toast
        // instead of stacking fixed copies on top of each other.
        document.querySelectorAll('.save-toast').forEach(el=>el.remove());
        const toast=add(host,'span','save-toast',
          has(ref)?'Saved — find it under the Saved tab':'Removed from Saved');
        toast.setAttribute('role','status');
        setTimeout(()=>toast.remove(),4000);
        after?.(ref);
      };
      return b;
    }
    return {mount,has,change};
  }

  function render(host,{items,marks,open,update,filter='all',select}){
    const section=add(host,'section','saved-shelf');
    section.setAttribute('aria-label','Saved for later');
    const lead=add(section,'div','shelf-lead');
    const title=add(lead,'h2','','Saved for later');
    title.tabIndex=-1;
    const fields={all:'All',questions:'Questions',card:'Flashcards',homework:'Homework',lab:'Labs'};
    const group=r=>['practice','follow','warmup','beat','exam','studio'].includes(r.kind)?'questions':r.kind;
    const groups=new Set(items.map(group));
    let kind=groups.has(filter)&&groups.size>1?filter:'all';
    const picker=add(lead,'select','shelf-filter');
    picker.setAttribute('aria-label','Filter saved items');
    for(const [value,name] of Object.entries(fields)){
      if(value!=='all'&&!groups.has(value))continue;
      const option=add(picker,'option','',name);
      option.value=value;
    }
    picker.value=kind;
    picker.hidden=groups.size<2;
    const message=add(section,'div','shelf-change');
    message.setAttribute('role','status');
    const list=add(section,'div','shelf-list');
    function draw(){
      list.replaceChildren();
      const visible=items.filter(r=>marks.has(r.ref)&&(kind==='all'||group(r)===kind));
      if(!visible.length){
        const empty=add(list,'div','shelf-empty');
        icon(empty);
        add(empty,'strong','',kind==='all'?'No bookmarks yet':'No saved '+fields[kind].toLowerCase());
        add(empty,'p','','Use the bookmark on a question, flashcard or lab to keep it here.');
      }
      for(const item of visible){
        const row=add(list,'article','shelf-item');
        const content=add(row,'button','shelf-open');
        content.type='button';
        content.onclick=()=>open(item.ref);
        const tag=add(content,'span','shelf-meta',item.type+' · '+item.topic);
        tag.title=item.topic;
        const preview=add(content,'span','shelf-preview',item.prompt);
        window.ExamLayout?.preview(preview);
        const label=add(content,'span','shelf-go',item.action);
        label.setAttribute('aria-hidden','true');
        content.setAttribute('aria-label',item.action+' · '+tag.textContent+' · '+item.prompt);
        marks.mount(row,item.ref,{compact:true,label:item.topic,after:()=>{
          message.replaceChildren();
          add(message,'span','','Removed from Saved');
          const undo=add(message,'button','','Undo');
          undo.type='button';
          undo.onclick=()=>{
            if(!undo.isConnected||!marks.change(item.ref))return;
            message.replaceChildren();
            draw();
            update();
            title.focus({preventScroll:true});
          };
          draw();
          update();
          undo.focus({preventScroll:true});
        }});
      }
    }
    picker.onchange=()=>{
      kind=picker.value;
      select(kind);
      draw();
    };
    draw();
  }
  return Object.freeze({controls,render});
})();
