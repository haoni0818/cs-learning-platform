'use strict';

window.StudioLibrary=(()=>{
  const topics=['Number systems','Signed integers','Character encoding','Images','Sound sampling','Compression'];
  const filtersByTopic=['Numbers','Signed values','Text codes','Images','Sound','Compression'];
  const labels={new:'New',retry:'To retry',correct:'Correct'};

  // Published questions are the only source of content. History supplies a
  // result for an exact recipe and approval, never a question on its own.
  function collect(state,posts,mine){
    const group=window.StudioClass;
    if(!Array.isArray(posts)||!Array.isArray(mine)||mine.some(p=>!group.validId(p?.id)))throw Error();
    const own=new Set(mine.map(p=>p.id)),published=new Map();
    for(const post of posts){
      if(!group.validId(post?.id)||own.has(post.id))continue;
      if(published.has(post.id)){published.set(post.id,null);continue;}
      const valid=(post.state===undefined||post.state==='approved')&&
        typeof post.published==='string'&&Number.isFinite(Date.parse(post.published));
      published.set(post.id,valid?post:null);
    }
    const active=[...published.values()].filter(Boolean);
    const fresh=group.priority(state,active,mine).map(row=>({row,status:'new'}));
    const tried=[];
    for(const attempt of window.StudioLog.list(state).plays){
      const post=published.get(attempt.id.split('@')[1]);
      if(!post)continue;
      const row=group.resolve(post);
      if(row?.id!==attempt.id)continue;
      tried.push({row,status:attempt.correct?'correct':'retry',corrected:attempt.correct&&attempt.missed});
    }
    return [...fresh,...tried.filter(q=>q.status==='retry'),...tried.filter(q=>q.status==='correct')];
  }

  function mount(panel,{cloud,state,add,button,back,play,view,remember}){
    const code=cloud?.code;
    let left=false,loading=false;
    panel.replaceChildren();
    const root=add(panel,'div','studio-library');
    const active=()=>!left&&root.isConnected&&panel.contains(root);
    const sameSession=()=>cloud?.code===code&&!cloud?.g12;
    const bar=add(root,'div','case-bar');
    button(bar,'exit','‹ Studio',()=>{
      if(!active())return;
      left=true;
      back();
    });
    const title=add(root,'h1','','Class practice');
    title.tabIndex=-1;
    title.focus({preventScroll:true});
    const notice=add(root,'p','studio-help');
    notice.setAttribute('role','status');
    const content=add(root,'div','library-content');
    function signIn(){
      content.replaceChildren();
      notice.textContent='Sign in with a G11 class account to practise approved questions.';
    }

    function show(questions){
      if(!questions.length){
        notice.textContent='Questions from your classmates will appear here after teacher approval.';
        return;
      }
      notice.textContent='';
      const total=questions.length;
      const done=questions.filter(q=>q.status!=='new').length;
      const retry=questions.filter(q=>q.status==='retry').length;
      const line=add(content,'div','library-progress');
      add(line,'span','',done+' of '+total+' practised'+(retry?' · '+retry+' to retry':''));
      const progress=add(line,'progress');
      progress.setAttribute('aria-label','Questions practised');
      progress.max=total;
      progress.value=done;

      const filters=add(content,'div','library-filters');
      const result=add(content,'div','library-list');
      const kinds=[...new Set(questions.map(q=>q.row.kind))].sort((a,b)=>a-b);
      const states=Object.keys(labels).filter(s=>questions.some(q=>q.status===s));
      function select(label,options,saved){
        if(total<5||options.length<3)return null;
        const input=add(filters,'select');
        input.setAttribute('aria-label',label);
        for(const [value,text] of options)add(input,'option','',text).value=String(value);
        input.value=String(options.some(([v])=>v===saved)?saved:options[0][0]);
        input.onchange=()=>render(false);
        return input;
      }
      const topic=select('Topic',[[-1,'All topics'],...kinds.map(k=>[k,filtersByTopic[k]])],view?.topic);
      const status=select('Practice status',[['all','Any status'],...states.map(s=>[s,labels[s]])],view?.status);
      function render(restore){
        if(!active())return;
        if(!sameSession())return signIn();
        const filter={topic:topic?Number(topic.value):-1,status:status?.value||'all'};
        const save=index=>remember({...filter,index,y:window.scrollY});
        const matches=questions.filter(q=>(filter.topic===-1||filter.topic===q.row.kind)&&
          (filter.status==='all'||filter.status===q.status));
        result.replaceChildren();
        if(!restore)save(-1);
        if(!matches.length){
          notice.textContent='No questions match these filters.';
          button(result,'library-reset','Show all questions',()=>{
            if(topic)topic.value='-1';
            if(status)status.value='all';
            render(false);
            (topic||status).focus({preventScroll:true});
          });
          return;
        }
        notice.textContent='';
        const controls=matches.map(({row,status,corrected},i)=>{
          const lead=i===0&&status!=='correct';
          const item=button(result,'library-item'+(lead?' library-next':''),'',()=>{
            if(!active()||!result.contains(item))return;
            if(!sameSession())return signIn();
            save(i);
            left=true;
            play(row.id);
          });
          const copy=add(item,'span','studio-question-copy');
          const meta=add(copy,'span','library-meta');
          add(meta,'strong','',topics[row.kind]);
          const badge=corrected?'Corrected':labels[status];
          add(meta,'small','library-'+status,badge+(row.skill!==undefined?' · Rewrite':''));
          const prompt=add(copy,'span','studio-question-prompt',row.item.prompt);
          window.ExamLayout?.preview(prompt);
          if(lead)add(item,'span','library-action',status==='retry'?'Retry':'Try');
          else add(item,'i','lab-chevron').setAttribute('aria-hidden','true');
          return item;
        });
        // Do not move focus if the learner used Back or Tab during the read.
        if(restore&&document.activeElement===title&&Number.isInteger(view?.index)&&view.index>=0){
          const target=controls[Math.min(view.index,controls.length-1)];
          if(Number.isFinite(view.y)&&view.y>=0)window.scrollTo(0,view.y);
          target.focus({preventScroll:true});
          target.scrollIntoView({block:'nearest',behavior:'instant'});
        }
      }
      render(true);
    }

    async function load(){
      if(!active()||loading)return;
      if(!cloud||!sameSession()||!code)return signIn();
      loading=true;
      content.replaceChildren();
      notice.textContent='Checking approved questions…';
      try{
        const [posts,mine]=await Promise.all([cloud.classQuestions(),cloud.myProposals()]);
        if(!active())return;
        if(!sameSession())return signIn();
        show(collect(state,posts,mine));
      }catch{
        if(!active())return;
        if(!sameSession())return signIn();
        notice.textContent='Could not load class questions. Check your connection and try again.';
        content.replaceChildren();
        const retry=button(content,'primary','Try again',()=>{
          if(!content.contains(retry))return;
          title.focus({preventScroll:true});
          return load();
        });
        if(document.activeElement===title)retry.focus({preventScroll:true});
      }finally{loading=false;}
    }
    return load();
  }
  return Object.freeze({mount});
})();
