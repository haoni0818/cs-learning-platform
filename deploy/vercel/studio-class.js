'use strict';

// A class item is always resolved against the teacher's current published
// collection. A bookmark or a copied URL alone never authorises a question.
window.StudioClass=(()=>{
  const codes=window.StudioCodes,log=window.StudioLog;
  const play=id=>'#studio/try/'+id;
  const validId=id=>typeof id==='string'&&/^[0-9a-f]{32}$/.test(id)&&id.length===32;
  function resolve(post){
    if(!post||!validId(post.id)||typeof post.recipe!=='string'||post.recipe.includes('@'))return null;
    const row=codes.parse(post.recipe+'@'+post.id);
    if(!row||typeof post.wording!=='string'||post.wording.length>360)return null;
    if(post.wording){
      if(row.skill===undefined||post.wording.length<12)return null;
      row.item.prompt=post.wording;
      row.custom=post.wording;
    }
    row.published=Date.parse(post.published)||0;
    return row;
  }
  function priority(state,posts,mine,skills=[]){
    const seen=new Set(log.list(state).plays.map(p=>p.id));
    const own=new Set(mine.map(p=>p.id));
    const choices=posts.map(resolve).filter(row=>row&&!own.has(row.post)&&!seen.has(row.id));
    // Give new rewrites a first reading. Relevant topics take precedence
    // within a group. There is no incentive to submit an easier question.
    const weight=row=>Number(row.skill!==undefined)*4+
      (skills.includes(row.skill)?2:Number(skills.some(s=>Math.floor(s/4)===row.kind)));
    return choices.sort((a,b)=>weight(b)-weight(a)||b.published-a.published||a.id.localeCompare(b.id));
  }
  async function suggest(host,state,open,skills=[]){
    const cloud=window.ClassCloud;
    if(!cloud?.code||cloud.g12)return;
    const slot=document.createElement('div');slot.className='studio-recommend';host.append(slot);
    try{
      const [posts,mine]=await Promise.all([cloud.classQuestions(),cloud.myProposals()]);
      if(!slot.isConnected)return;
      const row=priority(state,posts,mine,skills)[0];
      if(!row){slot.remove();return;}
      const link=document.createElement('button');link.type='button';link.dataset.recommend=row.post;
      const copy=document.createElement('span');
      copy.textContent=row.skill===undefined?'New from your class':'Rewritten by a classmate';
      const title=document.createElement('strong');
      title.textContent=(row.skill===undefined?codes.tools[row.kind].name:'Try the new wording')+' →';
      link.append(copy,title);link.onclick=()=>open(play(row.id));slot.append(link);
    }catch{slot.remove();}
  }
  async function request(host,row,{add,button,cloud,open}){
    const message=add(host,'p','studio-help');
    message.setAttribute('role','status');
    if(!cloud){
      message.textContent='Sign in with a class account to send a question for teacher review.';return;
    }
    if(cloud.previewStudent){
      message.textContent='Saved in My questions. Test accounts cannot send questions for teacher review.';
      return;
    }
    message.textContent='Checking review status…';
    try{
      const own=await cloud.myProposals();
      if(!message.isConnected)return;
      const existing=own.find(p=>p.recipe===row.id&&!p.custom&&['pending','approved'].includes(p.state));
      if(existing){
        if(existing.state==='approved'){
          message.textContent='Approved by your teacher.';
          share(host,row.id+'@'+existing.id,{add,button});return;
        }
        message.textContent='Waiting for teacher review. Only approved questions reach classmates.';return;
      }
      message.textContent='Only approved questions will appear for classmates. Your name and results stay private.';
      const send=button(host,'primary studio-send','Send for teacher review',async()=>{
        if(send.disabled)return;
        send.disabled=true;send.textContent='Sending…';
        try{
          await cloud.propose(row.id);
          send.remove();message.textContent='Sent for teacher review.';
        }catch{
          message.textContent='Could not confirm delivery. Reopen this question to check its status.';
          send.textContent='Check status';
          send.disabled=false;send.onclick=()=>open('#studio/mine/'+row.id);
        }
      });
    }catch{message.textContent='Could not check review status. Reopen this question when connected.';}
  }
  function share(host,id,{add,button}){
    const buttonCopy=button(host,'primary','Copy class link',async()=>{
      // Only the opaque ID is shared. The recipient signs in to get the
      // current approved version, including any teacher-reviewed wording.
      const row=codes.parse(id);
      if(!row?.post)return;
      const url=(window.ClassCloud?.classSite||'https://haoni0818.github.io/cs-learning-platform/')+'#studio/class/'+row.post;
      try{await navigator.clipboard.writeText(url);buttonCopy.textContent='Link copied';}
      catch{
        field.value=url;field.hidden=false;field.focus();field.select();
      }
    });
    const field=add(host,'input','pick-link');
    field.hidden=true;field.readOnly=true;field.setAttribute('aria-label','Link for classmates');
  }
  function clarity(host,row,{add,state,save,day,cloud}){
    const record=log.list(state).plays.find(r=>r.id===row.id);
    if(!record)return;
    const box=add(host,'section','studio-rate');
    const question='How clear was the question?';
    add(box,'strong','',question);
    const levels=window.RoundRating.stars(box,question,rate,record.stars);
    for(const b of levels.buttons){b.removeAttribute('aria-haspopup');b.title=b.getAttribute('aria-label');}
    const privateRating=cloud?.previewStudent;
    const note=add(box,'small','',privateRating?'Ratings stay in your test profile.':
      row.post?'Your teacher sees the rating.':'Saved in your profile.');
    note.setAttribute('role','status');
    async function rate(n){
      if(!log.update(state,'rate',row.id,n,day(),save)){
        note.textContent='Could not save your rating. Please try again.';return;
      }
      levels.select(n);
      if(privateRating){
        note.textContent='Saved only in your test profile.';return;
      }
      note.textContent='Saved in your profile.';
      if(!row.post||!cloud)return;
      levels.buttons.forEach(b=>b.disabled=true);
      note.textContent='Sending your rating…';
      try{await cloud.vote(row.post,n);note.textContent='Rating sent to your teacher.';}
      catch{note.textContent='Saved in your profile. Tap a star to retry sending.';}
      finally{levels.buttons.forEach(b=>b.disabled=false);}
    }
  }
  return Object.freeze({resolve,priority,validId,suggest,request,clarity,share});
})();
