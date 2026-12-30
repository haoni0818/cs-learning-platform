'use strict';
window.ClassQuest=(()=>{
  const celebrated=new Set();
  let current;
  function add(parent,tag,cls,text){
    const n=document.createElement(tag);
    n.className=cls;
    if(text)n.textContent=text;
    parent.append(n);
    return n;
  }
  function lanterns(parent,count){
    function draw(p,tag,attr){
      const n=document.createElementNS('http://www.w3.org/2000/svg',tag);
      for(const [k,v] of Object.entries(attr))n.setAttribute(k,v);
      p.append(n);
      return n;
    }
    const sky=draw(parent,'svg',{viewBox:'0 0 106 68',class:'cq-sky','aria-hidden':true});
    draw(sky,'rect',{width:106,height:68,rx:17,fill:'#174d48'});
    draw(sky,'path',{d:'M1 55Q26 39 55 58Q81 43 105 55Q102 68 89 68H17Q4 68 1 55Z',fill:'#2e7764'});
    draw(sky,'path',{d:'M7 65Q34 49 74 63Q89 60 100 64Q96 68 89 68H17Q11 68 7 65Z',fill:'#1a6257'});
    draw(sky,'path',{d:'M1 11Q53 32 105 11',stroke:'#96c3ab','stroke-width':2,fill:'none'});
    for(const [x,y] of [[17,8],[36,14],[69,8],[96,46],[9,41],[41,53],[78,49]]){
      draw(sky,'circle',{cx:x,cy:y,r:1.1,fill:'#bde6d2'});
    }
    [22,53,84].forEach((x,i)=>{
      const y=i===1?44:34;
      const hook=draw(sky,'g',{transform:'translate('+x+' '+y+')'});
      const lamp=draw(hook,'g',{class:'cq-lamp'+(i<count?' cq-on':'')});
      draw(lamp,'path',{d:'M0 -5V'+(i===1?'-22':'-16'),stroke:'#c2dfc5','stroke-width':2});
      draw(lamp,'circle',{r:16,class:'cq-halo'});
      draw(lamp,'rect',{x:-5,y:-13,width:10,height:7,rx:3,fill:'#b6ded0'});
      draw(lamp,'circle',{r:10,class:'cq-glass'});
      draw(lamp,'path',{d:'M0 -6L2 -2L6 0L2 2L0 6L-2 2L-6 0L-2 -2Z',class:'cq-star'});
    });
  }

  function render(host,data){
    // A malformed tally must not render "5 / 3" with the lamps lit but the
    // quest never complete: validate the shape and clamp to the target.
    if(!data||typeof data!=='object'||!Number.isInteger(data.target)||data.target<1||
       !Number.isFinite(data.progress)){host.replaceChildren();return;}
    if(!data.has_posts){host.replaceChildren();return;}
    data={...data,progress:Math.min(data.target,Math.max(0,Math.trunc(data.progress)))};
    const full=data.progress===data.target;
    const card=document.createElement('section');
    card.className='cq-strip';
    card.setAttribute('aria-label','Weekly class quest');
    if(full){
      card.classList.add('cq-complete');
      if(!celebrated.has(data.week_start)){
        card.classList.add('cq-celebrate');
        celebrated.add(data.week_start);
      }
    }
    lanterns(card,data.progress);
    const copy=add(card,'div','cq-copy');
    const title=add(copy,'div','cq-title');
    title.setAttribute('role','status');
    add(title,'strong','',full?'All three lamps are lit!':'Light up the class');
    add(title,'span','cq-count',data.progress+' / '+data.target);
    add(copy,'p','cq-note',full?'Three classmates found a peer’s post helpful this week.':
      'Each person who marks a classmate’s post Helpful lights one lamp this week.');
    host.replaceChildren(card);
  }

  // Follow the feed's own refresh cycle. Coalesce simultaneous calls and
  // avoid replaying the lights on an unchanged poll.
  async function refresh(){
    const view=current;
    if(!view||!view.host.isConnected||view.host.closest('[hidden]'))return;
    if(view.busy){view.again=true;return;}
    view.busy=true;
    try{
      const data=await api('/v1/community/quest');
      if(view!==current||!view.host.isConnected||view.host.closest('[hidden]'))return;
      const signature=JSON.stringify(data);
      if(signature===view.last)return;
      // A malformed tally is a failed refresh, not an empty quest: keep
      // the lamps already shown instead of blanking the strip.
      if(view.last!=null&&(!data||typeof data!=='object'||
         !Number.isInteger(data.target)||data.target<1||!Number.isFinite(data.progress)))return;
      render(view.host,data);
      view.last=signature;
    }catch{
      // A transient poll failure keeps the quest already on screen;
      // only a first load with nothing rendered stays empty.
      if(view===current&&view.last==null)view.host.replaceChildren();
    }finally{
      view.busy=false;
      if(view===current&&view.again){view.again=false;refresh();}
    }
  }
  function mount(host){
    if(!host){current=null;return;}
    if(host!==current?.host)current={host};
    return refresh();
  }
  return {mount,refresh};
})();
