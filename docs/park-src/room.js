import {createTour} from './tour.js';
import {matchIdea} from './prompt.js';

// Login and Firestore stay in the learning page. The park has no network
// capability. Only a selected built-in object key goes back to the parent.
export async function classRoom(display,names,examples,room) {
  const el=id=>document.getElementById(id);
  const select=el('seat'), back=el('back'), edit=el('edit'), board=el('board');
  board.dataset.room='';
  back.hidden=false; back.textContent='← Back';
  back.href='./#today';
  if(!room){
    el('message').textContent='Open Class park from your signed-in learning page.';
    return;
  }
  back.onclick=event=>{event.preventDefault();room.close();};
  window.addEventListener('keydown',e=>{if(e.key==='Escape')room.close();});
  document.querySelector('.cap .sub').textContent=room.course.toUpperCase()+' / Computer science';
  el('mode').textContent='Class park';
  el('where').textContent='Your class only · ';
  el('next').hidden=el('undo').hidden=true;
  select.setAttribute('aria-label','View contributions');
  el('earned').textContent='Opening your class…';
  board.querySelector('.explain').textContent='Choose one addition. Your class can see your selection. Only the object is saved.';
  const originals=[{seat:'park',object:'bench'},{seat:'park',object:'flowers'}];
  let people=[],items=originals,seat='me',idea='',saving=false,loading=false;
  const keys=new WeakMap();
  const who=s=>people.find(p=>keys.get(p)===s);
  const label=s=>s==='park'?'Park collection':s==='me'?(who(s)?.nickname||'You'):who(s)?.nickname||'Classmate';
  const tour=createTour({names,focus:display.focus,label});
  const message=s=>{el('message').textContent=s;};
  const used=()=>items.map(row=>row.object);
  const badge=document.createElement('span');
  badge.id='park-avatar'; el('tour-author').before(badge);
  const tip=el('thanks').querySelector('div');
  const originalHint='The bench, wildflowers and brass orrery are original features of the park.';
  const switchBack=el('next');
  switchBack.textContent='My spot';
  switchBack.onclick=()=>choose('me');
  function render(){
    select.value=seat;
    const own=seat==='me', added=items.some(x=>x.seat===seat);
    const active=who(seat);
    const focus=tour.update(items,seat,idea);
    display({items},idea,focus);
    badge.replaceChildren();
    if(active)badge.append(room.avatar(active.avatar,34));
    el('count').textContent=(items.length-originals.length)+' class addition'+(items.length-originals.length===1?'':'s');
    el('earned').textContent=seat==='park'?'Park collection':own?'My spot':'Classmate';
    el('preview').hidden=!idea;
    edit.hidden=!own||added||!!idea;
    el('thanks').hidden=own&&!added;
    switchBack.hidden=own;
    if(!own&&!added){
      board.querySelector('h2').textContent='An open spot';
      board.querySelector('.explain').textContent='This classmate has not added anything yet.';
    }
    tip.querySelector('strong').textContent=seat==='park'?'Original features':own?'Saved to your class park':label(seat);
    tip.querySelector('small').textContent=seat==='park'?originalHint:active?.verified?'Verified on GitHub · @'+active.verified:
      own?'Visible to your classmates and teacher.':added?'Class contribution':'No additions yet.';
    el('what').textContent=idea?names[idea]:'';
    el('recent').textContent=originalHint;
    el('examples').replaceChildren();
    if(!edit.hidden)for(const [object,value] of Object.entries(examples)){
      if(used().includes(object))continue;
      const b=document.createElement('button');
      b.type='button';b.textContent=names[object];
      b.onclick=()=>{el('input').value=value;preview();};
      el('examples').append(b);
    }
  }
  function update(rows){
    const prior=who(seat);
    people=rows;
    items=originals.slice();
    const options=[];
    rows.forEach((person,i)=>{
      // Park objects are exclusive and cannot be transferred. Use these
      // as stable keys without exposing any login or roster identifiers.
      const key=person.self?'me':person.object||'empty-'+i;
      keys.set(person,key);
      if(person.object)items.push({seat:key,object:person.object});
      const name=person.self?'My spot':person.nickname||'Classmate';
      options.push(new Option(name+(person.object?' · '+names[person.object]:''),key));
    });
    options.push(new Option('Park collection','park'));
    if(seat!=='park'&&(!who(seat)||prior&&!prior.object&&!prior.self&&prior.nickname!==label(seat)))seat='me';
    if(used().includes(idea)||who('me')?.object)idea='';
    select.replaceChildren(...options);select.hidden=false;
    render();
  }
  function choose(value){
    if(saving)return;
    seat=value;idea='';el('input').value='';message('');render();
  }
  function preview(){
    if(seat!=='me'||saving||who('me')?.object)return;
    const result=matchIdea(el('input').value,used());
    if(result.error){message(result.error);return;}
    message('');idea=result.object;render();el('publish').focus({preventScroll:true});
  }
  async function refresh(){
    if(loading||saving||document.hidden)return;
    loading=true;
    try{
      const rows=await room.read();
      if(!saving){update(rows);retry.hidden=true;message('');}
    }catch{
      el('earned').textContent='Class update unavailable';
      message('Check your connection. Your saved additions are unchanged.');
      retry.hidden=false;
    }finally{loading=false;}
  }
  const retry=document.createElement('button');
  retry.textContent='Retry';retry.hidden=true;retry.onclick=refresh;el('message').after(retry);
  select.onchange=()=>choose(select.value);
  edit.onsubmit=e=>{e.preventDefault();preview();};
  el('cancel').onclick=()=>{if(!saving){idea='';render();el('input').focus();}};
  el('preview').querySelector('small').textContent='One permanent addition per student';
  el('publish').onclick=async()=>{
    if(!idea||saving||seat!=='me'||who('me')?.object)return;
    saving=select.disabled=el('publish').disabled=el('cancel').disabled=true;
    const key=idea;
    try{
      const rows=await room.place(key);
      idea='';el('input').value='';update(rows);message('Saved to your class park.');
    }catch{
      try{
        update(await room.read());
        message(who('me')?.object===key?'Saved to your class park.':
          used().includes(key)?'A classmate already added this item. Choose another one.':'The park changed. Check your spot and try again.');
      }catch{message('Could not confirm the addition. Retry to check your spot.');retry.hidden=false;}
    }finally{saving=select.disabled=el('publish').disabled=el('cancel').disabled=false;}
  };
  display({items},'');
  await refresh();
  document.addEventListener('visibilitychange',refresh);
  window.addEventListener('focus',()=>{if(!people.length)refresh();});
}
