'use strict';

// Keep one set of route and session handlers. This mobile layout delegates to
// the existing controls, including the private preview's own account links.
(()=>{
  const $=id=>document.getElementById(id);
  const phone=matchMedia('(max-width:760px)');
  const revision=$('revision'),header=$('topbar'),links=$('study-nav');
  const tabs=[
    ['today','今天',[
      ['M4 13 16 3 28 13V26Q28 29 25 29H7Q4 29 4 26Z','mint'],
      ['M2 15 16 3 30 15'],['M12 29V20Q12 18 14 18H18Q20 18 20 20V29','white']
    ]],
    ['practice','真题',[
      ['M9 3H20L26 9V26Q26 29 23 29H9Q6 29 6 26V6Q6 3 9 3Z','sand'],
      ['M19 4V10H25M11 15H21M11 20H16'],['M18 24 21 27 29 18']
    ]],
    ['cards','闪卡',[
      ['M3 10Q2 7 5 6L17 3Q20 2 21 5L25 21Q26 24 23 25L11 28Q8 29 7 26Z','mint'],
      ['M12 9Q12 6 15 6H27Q30 6 30 9V26Q30 29 27 29H15Q12 29 12 26Z','lilac'],
      ['M21 11 23 16 26 17 23 19 21 24 19 19 16 17 19 16Z','white']
    ]],
    ['progress','成长',[
      ['M15 19Q2 20 2 8Q14 7 15 19Z','mint'],['M17 16Q16 2 30 3Q30 16 17 16Z','lime'],
      ['M16 23V18L23 10M16 20 10 15'],['M7 23H25L23 29H9Z','sand']
    ]],
    ['more','更多',[
      ['M5 16a2 2 0 1 0 4 0 2 2 0 1 0-4 0M14 16a2 2 0 1 0 4 0 2 2 0 1 0-4 0M23 16a2 2 0 1 0 4 0 2 2 0 1 0-4 0','ink']
    ]]
  ];
  const labels={tasks:'我的任务',map:'知识地图',chapter1:'第一章路线',recall:'我的错题本',
    library:'章节练习',records:'学习记录',history:'作答反馈',materials:'教学资料',
    feed:'同学分享',creator:'创作室',logout:'退出登录'};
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
    bar.setAttribute('aria-label','学生导航');
    const sheet=node(document.body,'dialog','mn-sheet');
    sheet.id='mn-sheet';sheet.setAttribute('aria-labelledby','mn-title');
    const buttons={},items={};
    function select(key){
      if(header.inert||$('navigator').inert||links.hidden||leaving)return;
      if(key==='more'){sheet.showModal();sheet.scrollTop=0;return;}
      sheet.close();
      const control={practice:'practice-link',cards:'community-link',history:'history-link',
        materials:'materials-link',logout:'out',login:'student-login-link',switch:'switch-view'}[key];
      if(control){
        const dest=$(control);
        if(dest&&!dest.hidden&&!dest.disabled)dest.click();
      }else if(key==='feed'||key==='creator'){
        window.Community.open(null,null,key);
      }else if($('sp-'+key)){
        window.StudyPlan.go(key);
      }
    }
    for(const [key,label,paths] of tabs){
      const b=buttons[key]=action(bar,'mn-tab',key,()=>select(key));
      const art=node(b,'span','mn-art');
      symbol(art,paths);
      node(b,'span','mn-caption',label);
    }
    buttons.more.setAttribute('aria-haspopup','dialog');
    buttons.more.setAttribute('aria-controls',sheet.id);
    const alert=node(buttons.more.querySelector('.mn-art'),'span','mn-dot');
    alert.hidden=true;alert.setAttribute('aria-hidden','true');
    const status=node(bar,'span','visually-hidden');
    status.setAttribute('role','status');
    const title=node(sheet,'header','mn-heading');
    node(title,'h2','', '更多').id='mn-title';
    const close=action(title,'mn-close','close',()=>sheet.close());
    close.setAttribute('aria-label','关闭更多');close.autofocus=true;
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
    group('学习工具',[
      ['tasks','clipboard-check','sp-tasks'],['history','history','history-link'],
      ['recall','book-2'],['records','list-details','sp-records'],
      ['chapter1','flag'],['map','layout-list'],['library','books','sp-library'],['materials','folder','materials-link']
    ]);
    group('班级共学',[['feed','messages'],['creator','pencil']]);
    group('',[['login','user','student-login-link'],['switch','school','switch-view'],['logout','logout','out']]);
    sheet.addEventListener('click',event=>{
      if(event.target!==sheet)return;
      const r=sheet.getBoundingClientRect();
      if(event.clientY<r.top||event.clientX<r.left||event.clientX>r.right)sheet.close();
    });
    function current(){
      if(!revision.hidden){
        for(const key of ['today','progress','tasks','map','chapter1','library','records','recall'])
          if($('sp-'+key)&&!$('sp-'+key).hidden)return key;
      }
      if(!$('study').hidden)return $('journal').hidden?'practice':'history';
      if(!$('community').hidden){
        const selected=document.querySelector('.co-tabs [aria-current=page]')?.dataset.view;
        return selected==='cards'?'cards':selected;
      }
      if(!$('materials').hidden)return 'materials';
    }
    function render(){
      const selected=current();
      const major=selected==='chapter1'?'today':buttons[selected]?selected:'more';
      bar.inert=header.inert;
      for(const [key,b] of Object.entries({...items,...buttons})){
        const active=buttons[key]?major===key:selected===key;
        if(active)b.setAttribute('aria-current','page');
        else b.removeAttribute('aria-current');
        b.disabled=$('navigator').inert;
      }
      const notices=[];
      for(const [key,tag] of [['history',$('new-feedback')],['tasks',document.querySelector('.sp-tabs .sp-count')]]){
        const count=items[key]?.querySelector('.mn-count');
        if(!count)continue;
        const n=tag&&!tag.hidden?Number(tag.textContent):0;
        count.hidden=!n;
        count.textContent=n>99?'99+':n||'';
        if(n)notices.push(n+(key==='tasks'?' 个未完成任务':' 条新反馈'));
      }
      alert.hidden=!notices.length;
      buttons.more.setAttribute('aria-label',['更多',...notices].join('，'));
      const message=notices.join('，');
      if(status.textContent!==message)status.textContent=message;
    }
    // Only observe pane selection, the two badges and the drawer/submission
    // interlock. Question content, keystrokes and scrolling do not redraw it.
    const observe=new MutationObserver(render);
    for(const pane of [revision,...revision.children,$('study'),$('journal'),$('materials'),$('community')]){
      observe.observe(pane,{attributes:true,attributeFilter:['hidden']});
    }
    for(const pane of [header,$('navigator')])observe.observe(pane,{attributes:true,attributeFilter:['inert']});
    for(const badge of [$('new-feedback'),document.querySelector('.sp-tab[data-tab=tasks]'),document.querySelector('.co-tabs')]){
      if(badge)observe.observe(badge,{attributes:true,attributeFilter:['hidden','aria-current'],childList:true,subtree:true});
    }
    render();
    document.body.classList.add('mn-ready');
    return ()=>{
      observe.disconnect();sheet.close();bar.remove();sheet.remove();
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
  for(const target of [header,links,$('home-link')])init.observe(target,{attributes:true,attributeFilter:['hidden']});
  init.observe(revision,{childList:true});
  phone.addEventListener('change',update);
  update();
})();
