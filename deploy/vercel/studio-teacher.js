'use strict';

// A separate, transient view. No names, submission IDs or account fields are
// rendered. Rebuild the question from the same trusted recipe as the learner.
window.StudioTeacher=(()=>{
  const el=id=>document.getElementById(id);
  const cloud=window.ClassCloud,codes=window.StudioCodes;
  const panel=el('question-review'),badge=el('review-total'),status=el('review-status');
  const host=el('review-items'),reload=el('review-refresh');
  const labels={pending:'Pending',approved:'Approved',declined:'Declined',withdrawn:'Withdrawn'};
  let topics,epoch=0,busy=false,groups=new Map(),cards=new Map();
  function init(bank){
    topics=bank;
    codes.useBank(topics);
    reload.onclick=()=>refresh();
  }
  function reset(){
    epoch++;busy=false;reload.disabled=false;
    groups.clear();cards.clear();
    host.replaceChildren();panel.open=false;
    badge.textContent=status.textContent='';
  }
  function add(parent,tag,cls,text){
    const node=document.createElement(tag);
    node.className=cls;
    if(text!==undefined)node.textContent=text;
    parent.append(node);return node;
  }
  // A vote replaces that student's previous vote for the same question.
  // Show individual values for one or two votes instead of implying a trend.
  function ratings(values){
    const valid=Array.isArray(values)?values.filter(n=>Number.isInteger(n)&&n>=1&&n<=5).sort((a,b)=>a-b):[];
    const count=valid.length;
    const low=valid.filter(n=>n<=2).length;
    let text='No ratings yet';
    if(count===1)text='1 student · '+valid[0]+(valid[0]===1?' star':' stars');
    if(count===2)text='2 students · '+valid.join(' and ')+' out of 5';
    if(count>2){
      const mean=(valid.reduce((sum,n)=>sum+n,0)/count).toFixed(1);
      text=count+' students · '+mean+' / 5 average';
      if(low)text+=' · '+low+' gave 1 or 2 stars';
    }
    return {count,low,text};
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
    return add(box,'p','',value);
  }
  function preview(parent,{original,item,prompt,options}){
    const group=add(parent,'div',original?'qr-pair':'');
    if(original){
      const source=field(group,'Original question',original.prompt);
      window.ExamLayout?.preview(source);
    }
    const proposal=field(group,original?'Proposed question':'New question',prompt,'qr-proposal');
    if(prompt===item.prompt)window.ExamLayout?.preview(proposal);
    else window.ExamLayout?.decorate(proposal);
    const suffix=!item.unit||item.unit==='denary'?'':item.unit==='%'?'%':
      ['hex','binary','letter'].includes(item.format)?' · '+item.unit:' '+item.unit;
    if(options){
      const list=add(parent,'ol','qr-options');
      list.type='A';
      for(const value of options)add(list,'li','',value+suffix);
    }
    const answer=field(parent,'Answer',item.answer+suffix,'qr-answer');
    window.ExamLayout?.answer(answer,item);
    field(parent,'Explanation',item.explanation??item.why);
    if(item.hint)field(parent,'Hint',item.hint);
  }
  function render(rows,decision){
    const queue=[],published=[],past=[];
    for(const row of rows){
      if(!row||!Object.hasOwn(labels,row.state))continue;
      const bucket=row.state==='pending'?queue:row.state==='approved'?published:past;
      bucket.push({row,score:ratings(row.ratings),time:Date.parse(row.received)||0});
    }
    queue.sort((a,b)=>a.time-b.time);
    published.sort((a,b)=>b.score.low-a.score.low||
      Number(!a.score.count)-Number(!b.score.count)||b.time-a.time);
    past.sort((a,b)=>b.time-a.time);
    const flagged=published.filter(x=>x.score.low).length;
    const unrated=published.filter(x=>!x.score.count).length;
    const list=document.createDocumentFragment();
    const nextGroups=new Map(),nextCards=new Map();
    let target=status;
    const next=decision&&decision.state!=='withdrawn'?queue[0]?.row:null;
    function group(key,title,items,detail){
      if(!items.length)return;
      const section=add(list,'details','qr-archive qr-'+key);
      const heading=add(section,'summary','');
      const info=add(heading,'span','qr-info');
      add(info,'strong','',title+' · '+items.length);
      if(detail)add(info,'small','',detail);
      section.open=groups.get(key)?.open??(key==='queue');
      nextGroups.set(key,section);
      if(key==='published'&&decision?.state==='withdrawn')target=heading;
      for(const {row,score} of items)question(section,row,score);
    }
    function question(section,row,score){
      const waiting=row.state==='pending';
      const card=add(section,'details','qr-item');
      const heading=add(card,'summary',''),info=add(heading,'span','qr-info');
      // Keep open previews across a manual refresh. Moving to a different
      // group never exposes a new set of controls on the same open card.
      const old=cards.get(row.id);
      card.open=old?.state===row.state&&old.card.open;
      nextCards.set(row.id,{card,state:row.state});
      if(row===next&&section.open){
        card.open=true;
        target=heading;
      }
      const entry=unpack(row);
      add(info,'strong','',entry?(entry.original?'Rewrite':'New')+' · '+entry.title:'Unavailable question');
      if(entry){
        const excerpt=add(info,'span','qr-excerpt',entry.prompt);
        window.ExamLayout?.decorate(excerpt);
      }
      const date=Number.isFinite(Date.parse(row.received))?Reader.time(row.received).slice(0,16)+' Shanghai':'Time unavailable';
      add(info,'small','',date);
      if(!waiting||score.count)add(info,'small',row.state==='approved'&&score.low?'qr-low':'',score.text);
      add(heading,'span','qr-state '+row.state,labels[row.state]);
      const body=add(card,'div','qr-body');
      if(entry)preview(body,entry);
      if(!entry?.valid)add(body,'p','wrong','This submission could not be verified. Approval is unavailable.');
      if(!waiting&&row.state!=='approved')return;
      const controls=add(body,'div','qr-controls');
      const message=add(body,'p','qr-decision');message.setAttribute('role','status');
      const action=(text,state)=>{
        const b=add(controls,'button','qr-'+state,text);
        b.type='button';
        b.onclick=()=>{
          if(!b.isConnected||b.disabled||busy)return;
          if(state==='withdrawn'&&!window.confirm('Withdraw this question from the class? Students will no longer be offered it. This cannot be undone.'))return;
          refresh({row,state,message});
        };
      };
      if(waiting){
        if(entry?.valid)action('Approve for class','approved');
        action('Decline','declined');
      }else action('Withdraw from class','withdrawn');
    }
    if(!queue.length)add(list,'p','qr-empty','No questions waiting for review.');
    group('queue','Pending',queue,queue.length>1?'Oldest first':'');
    group('published','Published',published,flagged+' with 1–2 star ratings · '+unrated+' unrated');
    group('history','Past decisions',past);
    groups=nextGroups;cards=nextCards;
    host.replaceChildren(list);
    badge.textContent=queue.length+' pending'+(flagged?' · '+flagged+' to revisit':'');
    return target;
  }
  function lock(value){
    busy=reload.disabled=value;
    for(const b of host.querySelectorAll('button'))b.disabled=value;
  }
  async function refresh(decision){
    if(busy||el('dashboard').hidden)return;
    const ticket=epoch,before=document.activeElement;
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
      // Disabling a clicked button may leave focus on the document body.
      // Never take it back if the teacher has moved to a different control.
      const focus=decision&&panel.open&&(document.activeElement===before||document.activeElement===document.body);
      const target=render(rows,focus?decision:null);
      status.textContent=decision?labels[decision.state]+'.':'';
      if(focus){
        if(target===status)status.tabIndex=-1;
        target.focus({preventScroll:true});
        target.scrollIntoView({block:target===status?'nearest':'start'});
      }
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
