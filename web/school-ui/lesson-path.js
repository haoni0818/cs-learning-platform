'use strict';
// Lesson state arrives with the home snapshot. No local progress or student ID.
window.LessonPath=(()=>{
  const add=(p,tag,cls='',text)=>{
    const n=document.createElement(tag);n.className=cls;
    if(text!=null)n.textContent=text;
    p.append(n);return n;
  };
  function icon(p,name){
    const i=add(p,'i','ti ti-'+name);i.setAttribute('aria-hidden','true');
  }
  function btn(p,style,name,fn){
    const b=add(p,'button',style,name);b.type='button';b.onclick=fn;return b;
  }
  function reviewCard(el,item,open){
    const correction=item.kind==='paper';
    el.dataset.kind=correction?'correction':'warmup';
    const front=add(el,'div','lp-front');
    const art=add(front,'img','lp-art');art.alt='';
    art.src=correction?'/ui/trek.svg':'/ui/cards.svg';
    const text=add(front,'div','lp-content');
    const tag=add(text,'div','lp-tag');
    icon(tag,correction?'pencil':'sun');
    add(tag,'span','',correction?'原卷小练 · 上次未完成':'今日热身 · 1 题');
    add(text,'h2','',item.title);
    const step=add(text,'p','lp-next');
    if(correction){
      add(step,'strong','',item.pending+' 道小问待订正');
    }else{
      add(step,'span','','第 '+(item.stage+1)+' 轮');
      if(item.label!==item.title)add(step,'strong','',item.label);
    }
    const tip=correction?'回到原卷，接着上次的提示做。':
      item.source==='paper'?'上次订正过这道真题，今天换一道试试。':'换一道同类题，看看还记不记得。';
    add(text,'p','lp-tip',tip);
    const main=btn(text,'sp-primary lp-play',correction?'继续订正':'开始热身',()=>open(item,main));
    icon(main,'arrow-right');
  }
  function hero(p,j,play,overview,review,open){
    const el=add(p,'article','lp-hero');
    el.id='sp-hero';el.dataset.kind='lesson';el.dataset.unit=j.unit;
    const total=j.progress.reduce((a,b)=>a+b,0);
    if(review)reviewCard(el,review,open);
    else{
      const front=add(el,'div','lp-front');
      const art=add(front,'img','lp-art');art.alt='';art.src='/ui/summit.svg';
      const text=add(front,'div','lp-content');
      const tag=add(text,'div','lp-tag');
      icon(tag,j.completed_today?'circle-check':'book-2');
      add(tag,'span','','第 1 章 · 数据表示');
      const final=j.unit===7;
      add(text,'h2','',j.topic);
      const step=add(text,'p','lp-next');
      add(step,'span','','第 '+(j.step+1)+' 题');
      add(step,'strong','',j.skill);
      const reason=j.completed_today&&!j.resumed?'今天已完成 '+j.completed_today+' 组，准备好就继续。':
        final&&!j.resumed?'每个考点一道新题，检验第一章。':
        j.resumed?'进度已保存，从这里接着练。':
        j.source==='weak'?'从上次丢分的考点开始。':
        j.source==='due'?'今天该复习这个考点了。':'可以先看例题，再自己动手。';
      add(text,'p','lp-tip',reason);
      const action=btn(text,'sp-primary lp-play',
        j.resumed?'继续练习':final?'开始挑战':total?'开始下一组':'开始学习',()=>play(j.unit));
      icon(action,'arrow-right');
    }
    const route=btn(el,'lp-overview','',overview);
    route.setAttribute('aria-label','查看第一章路线，已通过 '+total+' / 30 题，当前第 '+j.unit+' 组');
    const heading=add(route,'span','lp-route-head');
    add(heading,'strong','',review&&!j.finished?'第一章路线 · '+j.topic:'第一章路线');
    const caption=add(heading,'span','',total+' / 30 题');icon(caption,'chevron-right');
    const track=add(route,'span','lp-track');
    track.setAttribute('aria-hidden','true');
    j.progress.forEach((n,i)=>{
      const max=i===6?6:4, state=n===max?'done':i===j.unit-1?'now':n?'partial':'later';
      const tray=add(track,'span','lp-station');
      tray.dataset.state=state;
      const point=add(tray,'span','lp-point');
      point.style.setProperty('--part',(n/max*100)+'%');
      const circle=add(point,'span','lp-center');
      if(n===max)icon(circle,'check');
      else if(i===6)icon(circle,'flag');
      else circle.textContent=i+1;
    });
  }
  function mixed(p,today){
    const b=btn(p,'lp-mixed','',()=>window.Daily.open());
    const mark=add(b,'span','lp-mix-icon');icon(mark,today?.finished?'check':'bolt');
    const copy=add(b,'span','lp-mix-label');
    add(copy,'strong','','综合三题');
    add(copy,'small','',today?.finished?'已通过 · 回顾解法':
        today?.completed||today?.tries?'接着练 · 已过 '+today.completed+' / 3 关':'跨章节 · 每天更新');
    icon(b,'chevron-right');
  }
  return {hero,mixed};
})();
