(()=>{'use strict';
const names={teacher:'Teacher',ai:'AI',history:'Archive',memory:'Confirmed'};
function el(tag,cls,label){
  const node=document.createElement(tag);
  node.className=cls;
  if(label!=null) node.textContent=label;
  return node;
}
const validPart=p=>p&&typeof p==='object'&&typeof p.part==='string'&&
  Number.isFinite(p.score)&&Number.isFinite(p.max_marks)&&
  p.max_marks>=1&&p.score>=0&&p.score<=p.max_marks;
const sourceName=(source,fallback)=>Object.hasOwn(names,source)?names[source]:fallback;
function badges(host,parts){
  if(!Array.isArray(parts))return;
  parts=parts.filter(validPart);
  if(!parts.length)return;
  const list=el('div','part-awards');
  list.setAttribute('aria-label','Relevant parts');
  for(const p of parts){
    const label=sourceName(p.source,'Marked')+' '+p.part+'  '+p.score+'/'+p.max_marks;
    list.append(el('span',p.weak?'part-mark':p.score===p.max_marks?'part-full':'part-strong',label));
  }
  host.append(list);
}
function btn(label,cls,fn,icon){
  const b=el('button',cls,label);b.type='button';b.onclick=fn;
  if(icon){
    const i=el('i','ti ti-'+icon);i.setAttribute('aria-hidden','true');b.append(i);
  }
  return b;
}
function render(root,data,scope,{qname,title,launch,topic,choose}){
  const rows=(Array.isArray(data?.parts)?data.parts:[]).filter(validPart);
  if(!['weak','improved','all'].includes(scope))scope='all';
  const weak=p=>p.weak&&!p.pending_id&&!p.revisited;
  const improved=p=>Number.isFinite(p.previous)&&p.score>p.previous;
  const filters=[['weak','To practise',rows.filter(weak)],['improved','Improved',rows.filter(improved)],['all','All',rows]];
  const header=el('section','pm-controls');
  const tabs=el('div','pm-filters');
  for(const [key,label,list] of filters){
    const b=btn(label+' '+list.length,'',()=>choose(key));
    b.setAttribute('aria-pressed',String(scope===key));b.dataset.filter=key;tabs.append(b);
  }
  header.append(tabs,el('span','pm-hint','Revisit parts below 80%. Submit the full question.'));
  root.append(header);
  const items=filters.find(f=>f[0]===scope)[2].slice();
  if(scope==='weak')items.sort((a,b)=>a.score/Math.max(1,a.max_marks)-b.score/Math.max(1,b.max_marks));
  if(scope==='improved')items.sort((a,b)=>b.score-b.previous-(a.score-a.previous));
  if(scope==='improved'){
    const pick=items.find(p=>!p.pending_id&&!p.weak&&p.attempt_id);
    if(pick){
      const share=el('aside','pm-share');
      const copy=el('div','');
      copy.append(el('strong','',qname(pick.question_id)+' '+pick.part+' · What worked this time?'),
        el('p','','Share a hint in your own words. Only the question ID will be included.'));
      share.append(copy);
      window.Community.improved(share,pick);
      if(share.querySelector('button'))root.append(share);
    }
  }
  if(!items.length){
    const empty=el('section','sm-no pm-empty');
    empty.append(el('strong','',!rows.length?'Complete an exam question':scope==='weak'?'No parts to review':'No improvement data yet'),
      el('p','',!rows.length?'Results appear once each part has a mark.':scope==='weak'?'Review the marks for each part.':'Redo a question to compare your part marks.'));
    empty.append(rows.length?btn('All records','sm-link',()=>choose('all'),'arrow-right'):
      btn('Choose topic','sm-link',()=>topic(null),'arrow-right'));
    root.append(empty);return;
  }
  const grid=el('div','pm-grid');
  root.append(grid);
  function card(p){
    const a=el('article','pm-card');
    a.dataset.state=p.pending_id?'pending':p.revisited?'revisited':p.weak?'weak':'ok';
    a.dataset.question=p.question_id;a.dataset.part=p.part;
    const cap=el('div','pm-caption');
    cap.append(el('span','',qname(p.question_id)),el('small','',sourceName(p.source,'')));
    a.append(cap);
    const main=el('div','pm-main');
    main.append(el('b','pm-label',p.part),el('h3','',p.topic?title(p.topic):'Past papers'));
    const score=el('div','pm-score');
    score.append(el('strong','',p.score),el('span','',' / '+p.max_marks));
    main.append(score);a.append(main);
    const clue=(typeof p.focus==='string'?p.focus:'').split(' · ').slice(1).join(' · ');
    if(clue)a.append(el('p','pm-clue',clue));
    const meter=el('div','pm-meter');
    const n=Math.min(Math.max(0,p.max_marks||0),16);
    for(let j=0;j<n;j++)meter.append(el('span',j<Math.round(n*p.score/Math.max(1,p.max_marks))?'pm-filled':''));
    meter.setAttribute('aria-hidden','true');a.append(meter);
    const msg=el('div','pm-insight');
    if(p.pending_id)msg.textContent='Latest answer pending. Showing the previous mark.';
    else if(p.revisited)msg.textContent='Previous feedback reviewed';
    else if(Number.isFinite(p.previous)){
      const gain=p.score-p.previous;
      msg.append(el('span','','Previous '+p.previous+'/'+p.max_marks+' → Now '+p.score+'/'+p.max_marks),
        el('b',gain>0?'pm-up':'',gain===0?'No change':gain>0?'+'+gain+' marks':gain+' marks'));
    }else msg.textContent=p.weak?'Aim for '+(p.max_marks-p.score)+' marks':p.score===p.max_marks?'Full marks':'80% achieved';
    a.append(msg);
    const actions=el('div','pm-actions');
    actions.append(btn(p.pending_id?'View submission':p.attempt_id?'Redo question':'Try question','pm-start',()=>launch(p,false),'arrow-right'));
    if(p.attempt_id)actions.append(btn('See feedback','pm-open',()=>launch(p,true)));
    if(p.topic&&!p.pending_id){
      const practice=btn('Cards','pm-practice',()=>window.Community.practiceTopic(p.topic),'stack-2');
      practice.setAttribute('aria-label','Cards · '+title(p.topic)+' · '+p.part);
      actions.append(practice);
      const write=btn('Create card','pm-write',()=>window.Community.shareCard(p.topic),'pencil');
      write.setAttribute('aria-label','Create card · '+title(p.topic)+' · '+p.part);
      actions.append(write);
    }
    if(p.topic)actions.append(btn('Topic','pm-topic',()=>topic(p.topic),'chevron-right'));
    a.append(actions);return a;
  }
  let cursor=0;
  const more=btn('12 more','sm-link pm-more',()=>draw(true),'chevron-down');
  function draw(focus){
    const start=cursor;
    for(const p of items.slice(cursor,cursor+12)){grid.append(card(p));cursor++;}
    if(cursor<items.length){
      more.firstChild.textContent=Math.min(12,items.length-cursor)+' more';
      root.append(more);
    }else more.remove();
    if(focus)grid.children[start]?.querySelector('button')?.focus();
  }
  draw(false);
  root.append(el('p','sm-disclaimer','Each part counts once. Archived marks are for comparison only. The latest teacher mark takes precedence.'));
}
window.PartPractice={badges,render};
})();
