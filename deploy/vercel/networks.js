'use strict';

// Chapters share the old four-slot skill numbering. Each network topic
// leaves its fourth position unused. Card IDs use a separate base of ten.
window.GuestNetworks=((topics)=>{
  const titles=['Information representation','Communication','G12 review'];
  const sketches=[
    'M12 4h8v7h-8zM4 21h8v7H4zM20 21h8v7h-8zM16 11v5M8 21v-5h16v5',
    'M4 5h24v8H4zM4 19h24v8H4zM8 9h1M8 23h1M20 9h4M20 23h4',
    'M12 12h8v8h-8zM4 4h5v5H4zM23 4h5v5h-5zM4 23h5v5H4zM23 23h5v5h-5zM9 9l3 3M23 9l-3 3M23 23l-3-3M9 23l3-3',
    'M5 15h22v11H5zM9 15V7M23 15V7M10 21h1M15 21h1M20 21h2',
    'M4 12q12-11 24 0M8 17q8-8 16 0M12 22q4-4 8 0M15 26h2',
    'M3 10h8l-3-3M11 10l-3 3M29 22h-8l3-3M21 22l3 3M18 5l-6 12h8l-6 10',
    'M4 6h24v20H4zM4 12h24M8 9h1M13 9h1M8 19h3M15 19h3M22 19h2',
    'M9 25a6 6 0 1 1 0-12 8 8 0 0 1 15 2 5 5 0 0 1 0 10z',
    'M16 3a13 13 0 1 0 0 26 13 13 0 1 0 0-26M16 3q-12 13 0 26M16 3q12 13 0 26M4 16h24',
    'M5 6h22v20H5zM5 13h22M5 19h22M13 13v13',
    'M4 10h23l-5-5M28 22H5l5 5M5 15v2M13 15v2M21 15v2',
    'M7 7h18v18H7zM12 12h8v8h-8zM12 3v4M20 3v4M3 12h4M3 20h4M25 12h4M25 20h4M12 25v4M20 25v4',
    'M4 5h24v20H4zM4 11h24M9 16l3 3-3 3M16 22h6',
    'M6 13h20v14H6zM10 13V9a6 6 0 0 1 12 0v4M16 19v3',
    'M4 5h6v6H4zM4 21h6v6H4zM22 13h6v6h-6zM10 8l12 8-12 8',
    'M16 3 4 9v14l12 6 12-6V9zM4 9l12 6 12-6M16 15v14M10 6l12 6',
    'M11 4h10v7H11zM16 11v5M7 21v-5h18v5M3 21h8v7H3zM21 21h8v7h-8z',
    'M5 4h22v24H5zM10 10h4M18 10h4M10 16h4M18 16h4M10 22h4M18 22h4'
  ];
  // Link cards to skills only when they practise the same distinction.
  const transfer=[
    [0,0,0,0],[1,0,2,2],[0,1,2,1],[0,1,2,0],[0,0,2,2],
    [0,1,2,1],[0,1,2,2],[0,1,1,2],[0,1,1,1],
    ...topics.slice(9,15).map(()=>[0,1,2,0]),
    [0,1,2,0], [0,1,2,1], [0,1,2,0] // Python, declarative, assembly
  ].slice(0,topics.length);
  const links=new Map();
  transfer.forEach((row,i)=>row.forEach((skill,j)=>links.set(60+10*i+j,24+4*i+skill)));
  const skills=topics.flatMap((t,i)=>t.skills.map((_,j)=>24+4*i+j));
  const inChapter=(state,i)=>state.chapter===3?i>=15&&i<6+topics.length:state.chapter===2?i>=6&&i<15:i<6;

  function cycle(state,day,extra){
    const pool=skills.filter(id=>inChapter(state,Math.floor(id/4)));
    const tries=id=>state.tries?.[id]||0;
    const shuffled=ids=>ids.map((_,i)=>ids[(day*5+i*7)%ids.length]);
    if(state.chapter!==3)return extra?shuffled(pool):pool.sort((a,b)=>tries(a)-tries(b)||a-b);
    // Rank the two strands independently so earlier Paper 3 attempts never
    // crowd out programming (or vice versa). Scheduled reviews take priority
    // over this rotation in the host's daily planner.
    function rank(ids,first,units){
      if(extra)return shuffled(ids);
      const order=id=>(id%4)*units+((Math.floor(id/4)-first+day)%units);
      return ids.sort((a,b)=>tries(a)-tries(b)||order(a)-order(b));
    }
    const paper=rank(pool.filter(id=>id<84),15,6);
    const code=rank(pool.filter(id=>id>=84),21,3);
    if(!code.length)return paper;
    return code.flatMap((id,i)=>[paper[2*i],id,paper[2*i+1]]);
  }
  function heading(host,state,{add,button,count,choose,lineIcon}){
    const current=state.chapter||1;
    const line=add(host,'div','course-line');
    add(line,'span','eyebrow','9618 Computer Science');
    const label=current===3?'G12':'Chapter '+current;
    const change=button(line,'chapter-select',label,open);
    change.setAttribute('aria-haspopup','dialog');
    change.setAttribute('aria-label','Choose course, currently '+label);
    add(host,'h1','',titles[current-1]);
    function open(){
      const dlg=add(document.body,'dialog','chapter-dialog');
      const top=add(dlg,'div','chapter-header');
      const title=add(top,'h2','','Choose course');
      title.id='chapter-heading';
      dlg.setAttribute('aria-labelledby',title.id);
      button(top,'exit','Cancel',()=>dlg.close());
      const completed=[0,0,0];
      for(let i=0;i<topics.length+6;i++)completed[i>=15?2:i>=6?1:0]+=count('passed',i);
      titles.forEach((name,index)=>{
        const n=index+1;
        const b=button(dlg,'chapter-row','',()=>{
          dlg.close();
          if(current!==n)choose(n);
        });
        b.dataset.chapter=n;
        const copy=add(b,'span','');
        add(copy,'small','',n===3?'G12 · A Level':'G11 · Chapter '+n);
        add(copy,'strong','',n===3?'Paper 3 & programming':name);
        add(copy,'span','chapter-score',completed[index]+' / '+[24,27,skills.length-27][index]+' skills passed');
        if(n===current){
          b.setAttribute('aria-current','true');b.autofocus=true;
          lineIcon(add(b,'span','chapter-tick'),'check');
        }
      });
      add(dlg,'p','','Daily goals are shared. You can finish a round you’ve already started.');
      dlg.onclose=()=>dlg.remove();
      dlg.showModal();
    }
  }
  function choices(form,item,add){
    form.classList.add('network-form');
    const set=add(form,'fieldset','network-options');
    add(set,'legend','network-legend','Tick (✓) one box.');
    item.options.forEach((text,i)=>{
      const label=add(set,'label','network-choice');
      const input=add(label,'input');
      input.type='radio';input.name='network';input.value=String(i);
      const tag=add(label,'span','network-letter exam-tick');
      tag.setAttribute('aria-hidden','true');
      const option=add(label,'span','network-text',text);
      window.ExamLayout?.option(option,item.prompt);
    });
    return set;
  }
  function read(form,item){
    const selected=form.querySelector('input[name="network"]:checked');
    if(!selected||!item.options[selected.value])throw Error('Choose one answer.');
    return item.options[selected.value];
  }
  function explain(host,item,answer,right,used,{add,button,terms}){
    host.classList.add('network-feedback');
    if(right)add(host,'strong','',used?'Correct with a hint':'Correct');
    else{
      if(item.check)host.classList.add('repair-feedback');
      if(answer!==undefined){
        add(host,'small','network-picked','Your answer');
        const picked=add(host,'p','network-miss',answer);
        window.ExamLayout?.option(picked,item.prompt);
        const reason=item.tips?.[item.options.indexOf(answer)];
        if(reason)terms(add(host,'p','network-tip'),reason);
      }
      add(host,'small','network-key','Correct answer');
      const correct=add(host,'strong','network-answer',item.answer);
      window.ExamLayout?.option(correct,item.prompt);
    }
    terms(add(host,'p','network-why'),item.explanation);
    if(!right&&item.check)window.RepairCoach.step(host,item.check,{add,button,terms});
  }
  return Object.freeze({topics,sketches,links,skills,inChapter,cycle,heading,choices,read,explain});
})(/*NETWORK_TOPICS*/[]);
