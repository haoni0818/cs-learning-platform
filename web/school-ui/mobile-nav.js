'use strict';

// Keep one set of route and session handlers. This mobile layout delegates to
// the existing controls, including the private preview's own account links.
(()=>{
  const $=id=>document.getElementById(id);
  const phone=matchMedia('(max-width:760px)');
  const revision=$('revision'),header=$('topbar'),links=$('study-nav');
  const tabs=[
    ['today','Today',[
      ['M4 13 16 3 28 13V26Q28 29 25 29H7Q4 29 4 26Z','mint'],
      ['M2 15 16 3 30 15'],['M12 29V20Q12 18 14 18H18Q20 18 20 20V29','white']
    ]],
    ['tasks','Homework',[
      ['M6 6H26V29H6Z','sand'],
      ['M12 4Q12 2 16 2Q20 2 20 4H22V9H10V4Z','white'],
      ['M10 18L14 22L22 14']
    ]],
    ['practice','Past papers',[
      ['M9 3H20L26 9V26Q26 29 23 29H9Q6 29 6 26V6Q6 3 9 3Z','sand'],
      ['M19 4V10H25M11 15H21M11 20H16'],['M18 24 21 27 29 18']
    ]],
    ['feed','Community',[
      ['M15 10H25Q30 10 30 15V20Q30 24 26 24V29L20 24H15Q11 24 11 20V15Q11 10 15 10Z','sand'],
      ['M7 4H18Q23 4 23 9V14Q23 18 18 18H12L5 23V18Q2 17 2 14V9Q2 4 7 4Z','mint'],
      ['M8 10H17M8 14H14']
    ]],
    ['more','More',[
      ['M5 16a2 2 0 1 0 4 0 2 2 0 1 0-4 0M14 16a2 2 0 1 0 4 0 2 2 0 1 0-4 0M23 16a2 2 0 1 0 4 0 2 2 0 1 0-4 0','ink']
    ]]
  ];
  const labels={cards:'Flashcards',progress:'Progress',tasks:'Homework',map:'Topic map',chapter1:'Lesson paths',recall:'Mistakes',
    library:'Paper index',records:'History',history:'My answers',materials:'Resources',
    timed:'Timed practice',feed:'Community',creator:'Studio',logout:'Sign out',paperfilter:'Past papers filter'};
  function node(parent,tag,style,text){
    const item=document.createElement(tag);
    item.className=style;
    if(text)item.textContent=text;
    parent.append(item);
    return item;
  }
  function symbol(parent,paths){
    const ns='http://www.w3.org/2000/svg';
    const svg=document.createElementNS(ns,'svg');
    svg.setAttribute('viewBox','0 0 32 32');svg.setAttribute('aria-hidden','true');
    for(const [d,tone] of paths){
      const path=document.createElementNS(ns,'path');
      path.setAttribute('d',d);
      if(tone)path.setAttribute('class','mn-'+tone);
      svg.append(path);
    }
    parent.append(svg);
  }
  function action(parent,style,key,click){
    const b=node(parent,'button',style);
    b.dataset.key=key;b.type='button';b.onclick=click;
    return b;
  }
  function mount(){
    const bar=node(document.body,'nav','mn-bar');
    bar.setAttribute('aria-label','Student navigation');
    const sheet=node(document.body,'dialog','mn-sheet');
    sheet.id='mn-sheet';sheet.setAttribute('aria-labelledby','mn-title');
    const buttons={},items={};
    function select(key){
      if(header.inert||$('navigator').inert||links.hidden||leaving)return;
      if(key==='more'){if(!sheet.open)sheet.showModal();sheet.scrollTop=0;return;}
      sheet.close();
      if(key==='cards'){window.StudyPlan.navigate('flashcards');return;}
      if(key==='timed'){window.TimedPaper.open();return;}
      const control={practice:'practice-link',history:'history-link',paperfilter:'paper-filter-link',
        materials:'materials-link',logout:'out',login:'student-login-link',switch:'switch-view'}[key];
      if(control){
        const dest=$(control);
        if(dest&&!dest.hidden&&!dest.disabled)dest.click();
      }else if(key==='feed'||key==='creator'){
        window.Community.open(null,null,key);
      }else if($('sp-'+key)){
        window.StudyPlan.navigate(key==='chapter1'?window.StudyPlan.lessonKey():key);
      }
    }
    for(const [key,label,paths] of tabs){
      if(key==='tasks'&&!$('sp-tasks'))continue;
      const b=buttons[key]=action(bar,'mn-tab',key,()=>select(key));
      const art=node(b,'span','mn-art');
      symbol(art,paths);
      node(b,'span','mn-caption',label);
      if(key==='tasks')node(art,'span','mn-dot').hidden=true;
    }
    buttons.more.setAttribute('aria-haspopup','dialog');
    buttons.more.setAttribute('aria-controls',sheet.id);
    const alert=node(buttons.more.querySelector('.mn-art'),'span','mn-dot');
    alert.hidden=true;alert.setAttribute('aria-hidden','true');
    const status=node(bar,'span','visually-hidden');
    status.setAttribute('role','status');
    const title=node(sheet,'header','mn-heading');
    node(title,'h2','', 'More').id='mn-title';
    const close=action(title,'mn-close','close',()=>sheet.close());
    close.setAttribute('aria-label','Close menu');close.autofocus=true;
    node(close,'i','ti ti-x').setAttribute('aria-hidden','true');
    function group(name,entries){
      const group=node(sheet,'section','mn-group');
      if(name)node(group,'h3','',name);
      const grid=node(group,'div','mn-grid');
      for(const [key,glyph,target] of entries){
        if(target&&(!$(target)||(!target.startsWith('sp-')&&$(target).hidden)))continue;
        const b=items[key]=action(grid,'mn-item',key,()=>select(key));
        node(b,'i','ti ti-'+glyph).setAttribute('aria-hidden','true');
        node(b,'span','',labels[key]||$(target).textContent.trim());
        if(key==='tasks'||key==='history')node(b,'b','mn-count').hidden=true;
      }
    }
    group('Study tools',[
      ['cards','stack-2'],['timed','clock'],['history','history','history-link'],
      ['recall','book-2'],['progress','report-analytics'],['records','list-details','sp-records'],
      ['chapter1','flag'],['map','layout-list'],['library','books','sp-library'],['materials','folder','materials-link'],
      ['paperfilter','adjustments-horizontal','paper-filter-link']
    ]);
    group('',[['login','user','student-login-link'],['switch','school','switch-view'],['logout','logout','out']]);
    sheet.addEventListener('click',event=>{
      if(event.target!==sheet)return;
      const r=sheet.getBoundingClientRect();
      if(event.clientY<r.top||event.clientY>r.bottom||event.clientX<r.left||event.clientX>r.right)sheet.close();
    });
    function current(){
      if(!revision.hidden){
        if($('sp-flashcards')&&!$('sp-flashcards').hidden)return 'cards';
        for(const key of ['today','progress','tasks','map','chapter1','chapter2','library','records','recall'])
          if($('sp-'+key)&&!$('sp-'+key).hidden)return key;
      }
      if(!$('study').hidden)return $('journal').hidden?(history.state?.csHomework?'tasks':'practice'):'history';
      if(!$('community').hidden){
        const selected=$('community').dataset.section||document.querySelector('.co-tabs [aria-current=page]')?.dataset.view;
        return selected==='cards'?'cards':['badges','checkpoint'].includes(selected)?'progress':'feed';
      }
      if(!$('materials').hidden)return 'materials';
    }
    let strandedFocus=null;
    function render(){
      const selected=current();
      const major=['chapter1','chapter2'].includes(selected)?'today':buttons[selected]?selected:'more';
      bar.inert=header.inert;
      for(const [key,b] of Object.entries({...items,...buttons})){
        const active=buttons[key]?major===key:selected===key;
        if(active)b.setAttribute('aria-current','page');
        else b.removeAttribute('aria-current');
        // Disabling the focused nav button (submission interlock) drops
        // focus to body; remember it and restore on re-enable below.
        if($('navigator').inert&&document.activeElement===b)
          strandedFocus={key,tab:!!buttons[key]&&b===buttons[key]};
        b.disabled=$('navigator').inert;
      }
      if(strandedFocus&&!$('navigator').inert){
        const target=strandedFocus.tab?
          buttons[strandedFocus.key]||items[strandedFocus.key]:
          items[strandedFocus.key]||buttons[strandedFocus.key];
        if(document.activeElement===document.body)target?.focus({preventScroll:true});
        strandedFocus=null;
      }
      const notices=[];
      if(buttons.tasks){
        const tab=document.querySelector('.sp-tab[data-tab=tasks]');
        const count=Number(tab?.querySelector('.sp-count')?.textContent||0);
        const updates=Number(tab?.dataset.feedback||0);
        const dot=buttons.tasks.querySelector('.mn-dot');
        dot.hidden=!count&&!updates;
        dot.classList.toggle('mn-feedback',!count&&!!updates);
        buttons.tasks.setAttribute('aria-label',tab?.getAttribute('aria-label')||'Homework');
      }
      for(const [key,tag] of [['history',$('new-feedback')]]){
        const count=items[key]?.querySelector('.mn-count');
        if(!count)continue;
        const n=tag&&!tag.hidden?Number(tag.textContent):0;
        count.hidden=!n;
        count.textContent=n>99?'99+':n||'';
        if(n)notices.push(n+(n===1?' feedback update':' feedback updates'));
      }
      alert.hidden=!notices.length;
      buttons.more.setAttribute('aria-label',['More',...notices].join(', '));
      const message=notices.join(', ');
      if(status.textContent!==message)status.textContent=message;
    }
    // Only observe pane selection, the two badges and the drawer/submission
    // interlock. Question content, keystrokes and scrolling do not redraw it.
    const observe=new MutationObserver(render);
    for(const pane of [revision,...revision.children,$('study'),$('journal'),$('materials'),$('community')]){
      observe.observe(pane,{attributes:true,attributeFilter:['hidden','data-section']});
    }
    for(const pane of [header,$('navigator')])observe.observe(pane,{attributes:true,attributeFilter:['inert']});
    for(const badge of [$('new-feedback'),document.querySelector('.sp-tab[data-tab=tasks]'),document.querySelector('.co-tabs')]){
      if(badge)observe.observe(badge,{attributes:true,attributeFilter:['hidden','aria-current','data-feedback','aria-label'],childList:true,subtree:true});
    }
    render();
    document.body.classList.add('mn-ready');
    return ()=>{
      const hadFocus=bar.contains(document.activeElement)||sheet.contains(document.activeElement);
      observe.disconnect();sheet.close();bar.remove();sheet.remove();
      if(hadFocus)document.querySelector('.top-links button,.top-links a,header button,header a')?.focus({preventScroll:true});
      document.body.classList.remove('mn-ready');
    };
  }

  let unmount;
  function update(){
    const ready=phone.matches&&!header.hidden&&!links.hidden&&!$('home-link').hidden&&$('sp-today')&&
      $('community-link')&&$('materials-link')&&window.StudyPlan&&typeof HTMLDialogElement!=='undefined'&&HTMLDialogElement.prototype.showModal;
    if(ready&&!unmount)unmount=mount();
    if(!ready&&unmount){unmount();unmount=null;}
  }
  const init=new MutationObserver(update);
  for(const target of [header,links,$('home-link')])init.observe(target,{attributes:true,attributeFilter:['hidden','data-section']});
  init.observe(revision,{childList:true});
  phone.addEventListener('change',update);
  update();
})();
