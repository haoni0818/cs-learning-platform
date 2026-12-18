'use strict';
window.CardTrail=(()=>{
  const params={chapter:1,term:''};
  let redraw;
  const chapter=n=>'第 '+n+' 章 · '+navigation.chapterTitle(n);
  const label=t=>window.CardStudio.label(t);
  function add(p,tag,c='',text){
    const el=document.createElement(tag);
    if(text!=null)el.textContent=text;
    el.className=c;p.append(el);return el;
  }
  const box=(p,c)=>add(p,'div',c);
  function icon(p,k){add(p,'i','ti ti-'+k).setAttribute('aria-hidden','true');}
  function button(p,c,handler){
    const el=add(p,'button',c);el.type='button';el.onclick=handler;return el;
  }
  function hero(p,g,start){
    const wrap=box(p,'co-hero cp-hero');
    redraw=()=>{
    wrap.replaceChildren();
    const n=g.tracks?.[params.chapter]||g.next;
    const copy=box(wrap,'co-copy');
    const topic=g.topics.find(r=>r.topic===n.topic);
    const tags={learn:'下一组',review:n.count+' 张到期',resume:'接着练',shared:'同学分享',done:'今日已完成'};
    const verbs={learn:'开始练习',resume:'继续练习',review:'先复习',shared:'练同学卡'};
    add(copy,'span','co-label','AS  /  '+tags[n.kind]+'  ·  第 '+params.chapter+' 章');
    add(copy,'h2','',n.topic?label(n.topic):n.count?'混合复习':'今天练完啦');
    add(copy,'p','',n.reason);
    if(n.count){
      const b=button(copy,'co-dark',()=>start('next',null,null,null,params.chapter));
      icon(b,'bolt');b.append(verbs[n.kind]+' · '+n.count+' 张');
    }
    const img=add(wrap,'img');img.src='/ui/trek.svg';img.alt='';
    };redraw();
  }
  function shared(p,g,start){
    if(!g.shared.length)return;
    const cap=box(p,'co-line');
    add(cap,'h2','','同学闪卡');
    add(cap,'span','co-sub','已审核 · 每组最多 8 张');
    const row=box(p,'co-topics cp-shared');
    for(const t of g.shared){
      const b=button(row,'co-topic',()=>start('shared',t.topic));b.dataset.topic=t.topic;
      icon(b,'stack-2');
      const copy=box(b,'co-topic-copy');
      add(copy,'strong','',window.CardStudio.label(t.topic,true));
      add(copy,'span',t.due?'co-due':'co-sub',t.due?t.due+' 张到期':t.total+' 张 · 已自测 '+t.seen+' 张');
      icon(b,'chevron-right');
    }
  }
  function draw(p,g,start){
    shared(p,g,start);
    const s=g.summary;
    const bar=box(p,'co-line cp-bar'),intro=box(bar,'');
    add(intro,'h2','','AS 闪卡路线');
    add(intro,'span','co-sub',g.topics.length+' 个考点 · '+s.total+' 张卡 · 自评记住 '+s.known+' 张 · 跨日记住 '+s.retained+' 张');
    const search=add(bar,'label','cp-search');icon(search,'search');
    const input=add(search,'input');input.type='search';input.maxLength=60;input.value=params.term;
    input.placeholder='搜索考点，如 FIFO、SQL';input.setAttribute('aria-label','在全部章节搜索闪卡');
    const layout=box(p,'cp-layout');
    const nav=add(layout,'nav','cp-nav');nav.setAttribute('aria-label','闪卡章节');
    const select=add(layout,'select','cp-select');select.setAttribute('aria-label','选择闪卡章节');
    const lane=box(layout,'cp-lane');
    const counter=add(lane,'div','cp-counter');counter.setAttribute('aria-live','polite');
    const strip=box(lane,'cp-strip');
    const list=box(lane,'cp-list');
    const footer=add(lane,'small','cp-help','跨日记住表示到期后再次自评记住。闪卡自评不计入真题成绩。');
    function go(n){
      params.chapter=n;params.term=input.value='';redraw?.();render();
      if(counter.getBoundingClientRect().top<0)counter.scrollIntoView({block:'start'});
    }
    for(let i=1;i<=12;i++){
      const rows=g.topics.filter(t=>t.chapter===i);
      const completed=rows.filter(r=>r.known===r.total).length;
      const due=rows.reduce((n,r)=>n+r.due,0);
      const b=button(nav,'cp-chapter',()=>go(i));b.dataset.chapter=i;
      add(b,'b','',String(i).padStart(2,'0'));
      add(b,'span','',navigation.chapterTitle(i));
      const mark=add(b,'small',due?'cp-badge':'',due?due+' 到期':completed+'/'+rows.length);
      if(!due)mark.title='已全部自评记住的考点';
      select.add(new Option(chapter(i)+(due?' · '+due+' 张到期':''),String(i)));
    }
    function render(){
      const term=window.CardStudio.normalize(params.term);
      const rows=g.topics.filter(t=>{
        const meta=window.CardStudio.get(t.topic);
        return !term?t.chapter===params.chapter:meta?window.CardStudio.matches(meta,term):
          window.CardStudio.normalize(label(t.topic)+t.topic).includes(term);
      });
      if(term&&!select.querySelector('option[value=""]')){
        const option=new Option('正在搜索全部章节','');option.disabled=true;select.add(option,0);
      }
      if(!term)select.querySelector('option[value=""]')?.remove();
      select.value=term?'':String(params.chapter);
      for(const b of nav.children)b.setAttribute('aria-pressed',!term&&Number(b.dataset.chapter)===params.chapter);
      const seen=rows.reduce((n,t)=>n+t.seen,0),total=rows.reduce((n,t)=>n+t.total,0);
      counter.replaceChildren();
      add(counter,'h3','',term?'全部章节 · '+rows.length+' 个结果':chapter(params.chapter));
      if(rows.length)add(counter,'span','','已自测 '+seen+' / '+total+' 张');
      strip.replaceChildren();list.replaceChildren();
      footer.hidden=strip.hidden=!rows.length;
      if(!rows.length){
        add(list,'p','cp-empty','没有匹配的考点，试试缩写或换个关键词。');
        const b=button(list,'co-link',()=>go(params.chapter));b.append('返回本章');return;
      }
      const progress=add(strip,'progress','co-meter');progress.max=total;progress.value=seen;
      progress.setAttribute('aria-label','已自测 '+seen+' / '+total);
      rows.forEach((r,i)=>{
        const row=box(list,'cp-row');
        const preferred=g.tracks?.[params.chapter]||g.next;
        const next=r.topic===preferred.topic&&preferred.kind==='learn';
        const b=button(row,'co-topic cp-node',()=>start('topic',r.topic,null,null,r.chapter));
        b.dataset.topic=r.topic;
        b.dataset.state=r.due?'due':r.retained===r.total?'gold':r.known===r.total?'ok':next?'next':r.seen?'partial':'new';
        const coin=add(b,'span','cp-coin');
        if(['new','partial'].includes(b.dataset.state))coin.textContent=String(i+1);
        else icon(coin,{due:'refresh',gold:'sparkles',ok:'check',next:'bolt'}[b.dataset.state]);
        const copy=box(b,'cp-body');
        const line=box(copy,'cp-title');add(line,'strong','',(term?'第 '+r.chapter+' 章 · ':'')+label(r.topic));
        if(r.due)add(line,'span','co-due',r.due+' 张到期');
        else if(next)add(line,'span','cp-pick','推荐');
        const meta=box(copy,'cp-meta');
        const ticks=add(meta,'span','cp-ticks');ticks.setAttribute('aria-hidden','true');
        for(let j=0;j<r.total;j++)add(ticks,'span',j<r.retained?'gold':j<r.known?'ok':j<r.seen?'miss':'');
        add(meta,'span','',r.retained===r.total?'跨日记住 '+r.total+' 张':r.seen?'自评记住 '+r.known+' / '+r.total+' 张':r.total+' 张 · 未开始');
        icon(b,'chevron-right');
      });
    }
    input.oninput=()=>{params.term=input.value;render();};
    select.onchange=()=>go(Number(select.value));
    render();
  }
  return {hero,draw};
})();
