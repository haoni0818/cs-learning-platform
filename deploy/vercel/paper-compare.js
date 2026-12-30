'use strict';

// Both drafts must be based on the same submission. The caller owns the
// archive, version checks and all persistence, including the local write.
window.PaperCompare=(()=>{
  let serial=0;
  const when=new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Shanghai',
    day:'numeric',month:'short',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
  function add(parent,tag,cls,text){
    const node=document.createElement(tag);
    if(cls)node.className=cls;
    if(text!=null)node.textContent=text;
    parent.append(node);
    return node;
  }
  function render(host,{pack,local,remote,baseline={},reset=false,onApply}){
    const group='pp-compare-'+(++serial)+'-';
    const box=add(host,'div','pp-compare');
    const choices=new Map();
    const required=[],suggested=[];
    pack.items.forEach(({id},index)=>{
      const left=local.answers[id],right=remote.answers[id];
      if(left===right)return;
      const before=baseline[id]??'';
      const change={id,number:index+1,before};
      // Erasing a previously submitted answer is also an edit.
      if(reset||left!==before&&right!==before)required.push(change);
      else{
        choices.set(id,left===before?'remote':'local');
        suggested.push(change);
      }
    });
    const saved=Date.parse(remote.stamp);
    if(Number.isFinite(saved))add(box,'p','pp-note','Account copy saved '+when.format(saved)+' Shanghai');
    const remaining=required.length?add(box,'p','pp-compare-count'):null;
    remaining?.setAttribute('role','status');

    function row(parent,{id,number,before}){
      const pair=add(parent,'fieldset','pp-conflict');
      add(pair,'legend','','Question '+number);
      for(const [source,title,answer] of [['local','This device',local.answers[id]],['remote','Account',remote.answers[id]]]){
        const label=add(pair,'label');
        const radio=add(label,'input');
        radio.type='radio';
        radio.name=group+number;
        radio.value=source;
        radio.checked=choices.get(id)===source;
        add(label,'strong','',title);
        const empty=before.trim()?'Answer cleared':'No answer';
        add(label,'span','pp-submitted-answer'+(answer.trim()?'':' pp-blank'),answer.trim()?answer:empty);
        radio.onchange=()=>{
          if(radio.checked){
            choices.set(id,source);
            update();
          }
        };
      }
    }
    required.forEach(item=>row(box,item));
    if(suggested.length){
      const detail=add(box,'details','pp-compare-defaults');
      detail.open=!required.length||suggested.some(({id,before})=>before.trim()&&
        (!local.answers[id].trim()||!remote.answers[id].trim()));
      add(detail,'summary','',suggested.length===1?'Review 1 suggested answer':
        'Review '+suggested.length+' suggested answers');
      add(detail,'p','pp-note','Each edit is selected for you. You can change any selection.');
      suggested.forEach(item=>row(detail,item));
    }
    add(box,'p','pp-note','This updates your draft here. Your account copy stays the same until you save to your account or submit.');
    const apply=add(box,'button','primary pp-compare-apply','Use answers on this device');
    apply.type='button';
    function update(){
      const count=required.filter(({id})=>!choices.has(id)).length;
      apply.disabled=count>0;
      if(remaining)remaining.textContent=count>1?count+' questions need a choice.':
        count?'Choose which answer to keep.':'All choices made.';
    }
    update();
    apply.onclick=()=>{
      if(apply.disabled||!box.isConnected)return;
      const answers=Object.fromEntries(pack.items.map(({id})=>
        [id,choices.get(id)==='remote'?remote.answers[id]:local.answers[id]]));
      onApply({current:local.current,answers});
    };
  }
  return {render};
})();
