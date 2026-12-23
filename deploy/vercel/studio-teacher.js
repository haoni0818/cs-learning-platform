'use strict';

// A separate, transient view. No names, submission IDs or account fields are
// rendered. Rebuild the question from the same trusted recipe as the learner.
window.StudioTeacher=(()=>{
  const el=id=>document.getElementById(id);
  const cloud=window.ClassCloud,codes=window.StudioCodes;
  const panel=el('question-review'),badge=el('review-total'),status=el('review-status');
  const host=el('review-items'),reload=el('review-refresh');
  const labels={pending:'Pending',approved:'Approved',declined:'Declined',withdrawn:'Withdrawn'};
  let topics,epoch=0,busy=false;
  function init(bank){
    topics=bank;
    codes.useBank(topics);
    reload.onclick=()=>refresh();
  }
  function reset(){
    epoch++;busy=false;reload.disabled=false;
    host.replaceChildren();panel.open=false;
    badge.textContent=status.textContent='';
  }
  function add(parent,tag,cls,text){
    const node=document.createElement(tag);
    node.className=cls;
    if(text!==undefined)node.textContent=text;
    parent.append(node);return node;
  }
  function stars(values){
    const valid=Array.isArray(values)?values.filter(n=>Number.isInteger(n)&&n>=1&&n<=5):[];
    const count=valid.length;
    if(!count)return 'No ratings yet';
    const avg=(valid.reduce((sum,n)=>sum+n,0)/count).toFixed(1);
    return avg+' / 5 · '+count+(count===1?' rating':' ratings');
  }
  function unpack(row){
    const source=codes.parse(row.recipe);
    if(!source||source.post)return null;
    const {item,kind,skill,index}=source;
    const unit=Number.isInteger(skill)?topics[Math.floor(skill/4)]?.skills[skill%4]:null;
    const original=unit?.items[index];
    const wording=row.wording??'';
    if(typeof wording!=='string'||Array.from(wording).length>360||wording&&!original)return null;
    const valid=!cloud.validProposal||cloud.validProposal(row.recipe,wording);
    return {title:unit?.name??codes.tools[kind].name,valid,original,item,prompt:wording||item.prompt,
      options:original?null:codes.options(source)};
  }
  function field(parent,label,value,cls=''){
    const box=add(parent,'div','qr-field '+cls);
    add(box,'strong','',label);
    add(box,'p','',value);
  }
  function preview(parent,{original,item,prompt,options}){
    const group=add(parent,'div',original?'qr-pair':'');
    if(original)field(group,'Original question',original.prompt);
    field(group,original?'Proposed question':'New question',prompt,'qr-proposal');
    const suffix=!item.unit||item.unit==='denary'?'':item.unit==='%'?'%':
      ['hex','binary','letter'].includes(item.format)?' · '+item.unit:' '+item.unit;
    if(options){
      const list=add(parent,'ol','qr-options');
      list.type='A';
      for(const value of options)add(list,'li','',value+suffix);
    }
    field(parent,'Answer',item.answer+suffix,'qr-answer');
    field(parent,'Explanation',item.explanation??item.why);
    if(item.hint)field(parent,'Hint',item.hint);
  }
  function render(rows){
    const ordered=rows.filter(row=>row&&Object.hasOwn(labels,row.state));
    ordered.sort((a,b)=>{
      const pending=Number(b.state==='pending')-Number(a.state==='pending');
      return pending||(a.state==='pending'?1:-1)*(Date.parse(a.received)-Date.parse(b.received));
    });
    const pending=ordered.filter(r=>r.state==='pending').length;
    const list=document.createDocumentFragment();
    let archive;
    if(!pending)add(list,'p','qr-empty','No questions waiting for review.');
    for(const row of ordered){
      const waiting=row.state==='pending';
      if(!waiting&&!archive){
        archive=add(list,'details','qr-archive');
        add(archive,'summary','','Reviewed · '+(ordered.length-pending));
      }
      const card=add(waiting?list:archive,'details','qr-item');
      const heading=add(card,'summary',''),info=add(heading,'span','qr-info');
      const entry=unpack(row);
      add(info,'strong','',entry?(entry.original?'Rewrite':'New')+' · '+entry.title:'Unavailable question');
      const date=Number.isFinite(Date.parse(row.received))?Reader.time(row.received).slice(0,16)+' Shanghai':'Time unavailable';
      add(info,'small','',date);
      add(info,'small','',stars(row.ratings));
      add(heading,'span','qr-state '+row.state,labels[row.state]);
      const body=add(card,'div','qr-body');
      if(entry)preview(body,entry);
      if(!entry?.valid)add(body,'p','wrong','This submission could not be verified. Approval is unavailable.');
      if(!waiting&&row.state!=='approved')continue;
      const controls=add(body,'div','qr-controls');
      const message=add(body,'p','qr-decision');message.setAttribute('role','status');
      const action=(text,state)=>{
        const b=add(controls,'button','qr-'+state,text);
        b.type='button';
        b.onclick=()=>{if(b.isConnected&&!b.disabled)refresh({row,state,message});};
      };
      if(waiting){
        if(entry?.valid)action('Approve for class','approved');
        action('Decline','declined');
      }else action('Withdraw from class','withdrawn');
    }
    host.replaceChildren(list);
    badge.textContent=pending+' pending';
  }
  function lock(value){
    busy=reload.disabled=value;
    for(const b of host.querySelectorAll('button'))b.disabled=value;
  }
  async function refresh(decision){
    if(busy||el('dashboard').hidden)return;
    const ticket=epoch;
    lock(true);
    status.className='';
    status.textContent=decision?'Saving decision…':'Checking questions…';
    try{
      if(decision){
        const result=await cloud.decide(decision.row,decision.state);
        if(ticket!==epoch)return;
        if(result===false)throw Error();
      }
      const rows=await cloud.reviewQueue();
      if(ticket!==epoch)return;
      if(!Array.isArray(rows))throw Error();
      if(decision&&!rows.some(r=>r.id===decision.row.id&&r.state===decision.state))throw Error();
      render(rows);
      status.textContent=decision?labels[decision.state]+'.':'';
      if(decision)reload.focus({preventScroll:true});
    }catch{
      if(ticket!==epoch)return;
      const note=decision?'Decision unconfirmed. Refresh questions to check its status.':
        'Question review is unavailable. Refresh questions to try again.';
      status.className='wrong';status.textContent=note;
      if(decision)decision.message.textContent=note;
      // After an ambiguous write the old actions are unsafe until a new read.
      if(host.childElementCount)badge.textContent='Refresh needed';
      else badge.textContent='Unavailable';
      reload.disabled=busy=false;
      return;
    }
    if(ticket===epoch)lock(false);
  }
  return Object.freeze({init,reset,refresh});
})();
