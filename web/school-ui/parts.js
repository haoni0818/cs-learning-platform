(()=>{'use strict';
const names={teacher:'教师评分',ai:'AI 初评',history:'历史批改',memory:'教师确认'};
function el(tag,cls,label){
  const node=document.createElement(tag);
  node.className=cls;
  if(label!=null) node.textContent=label;
  return node;
}
function badges(host,parts){
  if(!parts?.length)return;
  const list=el('div','part-awards');
  list.setAttribute('aria-label','考点相关小问');
  for(const p of parts){
    const label=names[p.source]+' '+p.part+'  '+p.score+'/'+p.max_marks;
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
  const rows=data.parts||[];
  const weak=p=>p.weak&&!p.pending_id&&!p.revisited;
  const improved=p=>p.previous!=null&&p.score>p.previous;
  const filters=[['weak','需巩固',rows.filter(weak)],['improved','有进步',rows.filter(improved)],['all','全部',rows]];
  const header=el('section','pm-controls');
  const tabs=el('div','pm-filters');
  for(const [key,label,list] of filters){
    const b=btn(label+' '+list.length,'',()=>choose(key));
    b.setAttribute('aria-pressed',String(scope===key));b.dataset.filter=key;tabs.append(b);
  }
  header.append(tabs,el('span','pm-hint','小问低于 80% 时建议回练，提交时请完成整题。'));
  root.append(header);
  const items=filters.find(f=>f[0]===scope)[2].slice();
  if(scope==='weak')items.sort((a,b)=>a.score/a.max_marks-b.score/b.max_marks);
  if(scope==='improved')items.sort((a,b)=>b.score-b.previous-(a.score-a.previous));
  if(scope==='improved'){
    const pick=items.find(p=>!p.pending_id&&!p.weak&&p.attempt_id);
    if(pick){
      const share=el('aside','pm-share');
      const copy=el('div','');
      copy.append(el('strong','',qname(pick.question_id)+' '+pick.part+' · 这次是怎么做对的？'),
        el('p','','用自己的话写一个解题提示。只带入题号，不附上你的分数或作答。'));
      share.append(copy);
      window.Community.improved(share,pick);
      if(share.querySelector('button'))root.append(share);
    }
  }
  if(!items.length){
    const empty=el('section','sm-no pm-empty');
    empty.append(el('strong','',!rows.length?'先完成一道真题':scope==='weak'?'当前没有待巩固的小问':'还没有可以对比的提分记录'),
      el('p','',!rows.length?'有明确分值和分项评分后，这里会显示每个小问的结果。':scope==='weak'?'可以看看每道题拿到了哪些分。':'重做同一道题，比较两次分项得分。'));
    empty.append(rows.length?btn('查看全部记录','sm-link',()=>choose('all'),'arrow-right'):
      btn('去选考点','sm-link',()=>topic(null),'arrow-right'));
    root.append(empty);return;
  }
  const grid=el('div','pm-grid');
  root.append(grid);
  function card(p){
    const a=el('article','pm-card');
    a.dataset.state=p.pending_id?'pending':p.revisited?'revisited':p.weak?'weak':'ok';
    a.dataset.question=p.question_id;a.dataset.part=p.part;
    const cap=el('div','pm-caption');
    cap.append(el('span','',qname(p.question_id)),el('small','',names[p.source]));
    a.append(cap);
    const main=el('div','pm-main');
    main.append(el('b','pm-label',p.part),el('h3','',p.topic?title(p.topic):'原卷练习'));
    const score=el('div','pm-score');
    score.append(el('strong','',p.score),el('span','',' / '+p.max_marks));
    main.append(score);a.append(main);
    const clue=p.focus.split(' · ').slice(1).join(' · ');
    if(clue)a.append(el('p','pm-clue',clue));
    const meter=el('div','pm-meter');
    const n=Math.min(p.max_marks,16);
    for(let j=0;j<n;j++)meter.append(el('span',j<Math.round(n*p.score/p.max_marks)?'pm-filled':''));
    meter.setAttribute('aria-hidden','true');a.append(meter);
    const msg=el('div','pm-insight');
    if(p.pending_id)msg.textContent='新作答待评，暂时保留上次得分';
    else if(p.revisited)msg.textContent='已回顾历史批改';
    else if(p.previous!=null){
      const gain=p.score-p.previous;
      msg.append(el('span','','上次 '+p.previous+'/'+p.max_marks+' → 本次 '+p.score+'/'+p.max_marks),
        el('b',gain>0?'pm-up':'',gain===0?'得分持平':gain>0?'+'+gain+' 分':gain+' 分'));
    }else msg.textContent=p.weak?'再争取 '+(p.max_marks-p.score)+' 分':p.score===p.max_marks?'这一问拿到了满分':'这一问已达到 80%';
    a.append(msg);
    const actions=el('div','pm-actions');
    actions.append(btn(p.pending_id?'查看已交作答':p.attempt_id?'重做原题':'练习原题','pm-start',()=>launch(p,false),'arrow-right'));
    if(p.attempt_id)actions.append(btn('查看反馈','pm-open',()=>launch(p,true)));
    if(p.topic&&!p.pending_id){
      const practice=btn('练闪卡','pm-practice',()=>window.Community.practiceTopic(p.topic),'stack-2');
      practice.setAttribute('aria-label','练闪卡 · '+title(p.topic)+' · '+p.part);
      actions.append(practice);
      const write=btn('写闪卡','pm-write',()=>window.Community.shareCard(p.topic),'pencil');
      write.setAttribute('aria-label','写闪卡 · '+title(p.topic)+' · '+p.part);
      actions.append(write);
    }
    if(p.topic)actions.append(btn('考点','pm-topic',()=>topic(p.topic),'chevron-right'));
    a.append(actions);return a;
  }
  let cursor=0;
  const more=btn('再看 12 项','sm-link pm-more',()=>draw(true),'chevron-down');
  function draw(focus){
    const start=cursor;
    for(const p of items.slice(cursor,cursor+12)){grid.append(card(p));cursor++;}
    if(cursor<items.length)root.append(more);else more.remove();
    if(focus)grid.children[start].querySelector('button').focus();
  }
  draw(false);
  root.append(el('p','sm-disclaimer','每道题的同一小问只计一次。历史分数只用于复习和对照。教师重新发布总分后，以最新批改为准。'));
}
window.PartPractice={badges,render};
})();
