'use strict';

// A teacher can mark one show-of-hands choice on the shared screen.
// Nothing survives a change of question, including the optional vote.
window.TopicBoard=(()=>{
  const letters='ABC';
  function menu(root,add){
    const shelf=add(root,'div','topic-board-menu');
    add(shelf,'small','','CAMBRIDGE 9618');
    const heading=add(shelf,'h1','','Topic warm-ups');
    heading.tabIndex=-1;
    add(shelf,'p','','Choose a topic to project. This screen keeps no scores or names.');
    const groups=add(shelf,'div','topic-board-lists');
    for(const [title,bank] of [['G11 · Paper 2',window.RecapG11],['G12 · Paper 3',window.RecapG12]]){
      const list=add(groups,'section','');
      add(list,'h2','',title);
      for(const t of bank.slice().sort((a,b)=>a.chapter-b.chapter)){
        const link=add(list,'a','');
        link.href='#topic/'+t.id;
        add(link,'span','','Ch. '+t.chapter);
        add(link,'strong','',t.name);
        add(link,'i','lab-chevron').setAttribute('aria-hidden','true');
      }
    }
    add(shelf,'p','topic-board-keys','Press A, B or C to mark a class vote. Use the right arrow to reveal the answer or move on.');
    heading.focus({preventScroll:true});
    root.scrollIntoView({block:'start',behavior:'instant'});
  }
  function mount(host,{id,add,button,showList=false}){
    host.replaceChildren();
    const root=add(host,'section','topic-board');
    if(showList)return menu(root,add);
    const junior=window.RecapG11?.find(topic=>topic.id===id);
    const topic=junior||window.RecapG12?.find(topic=>topic.id===id);
    if(!topic?.items?.length){
      const note=add(root,'div','topic-board-empty');
      const heading=add(note,'h1','','Topic unavailable');
      add(note,'p','','Check the topic link and try again.');
      add(note,'a','topic-board-back','Choose a topic').href='#topic';
      heading.tabIndex=-1;
      heading.focus();
      return;
    }
    const {items}=topic;
    function show(index){
      root.replaceChildren();
      const item=items[index];
      const top=add(root,'div','topic-board-top');
      const title=add(top,'div','topic-board-topic');
      add(title,'a','topic-board-back','‹ Topics').href='#topic';
      add(title,'span','',(junior?'G11':'G12')+' · Ch. '+topic.chapter);
      add(title,'strong','',topic.name);
      add(top,'span','topic-board-count',(index+1)+' of '+items.length);
      const track=add(top,'div','topic-board-track');
      track.setAttribute('aria-hidden','true');
      items.forEach((_,i)=>add(track,'i',i<=index?'lit':''));

      const stage=add(root,'div','topic-board-stage');
      const task=add(stage,'div','topic-board-task');
      const question=add(task,'h1','topic-board-prompt',item.prompt);
      window.ExamLayout?.preview(question);
      question.tabIndex=-1;
      if(item.code&&window.ExamLayout)window.ExamLayout.example(task,item.code,add,'topic-board-code');
      else if(item.code)add(task,'pre','topic-board-code',item.code);
      const choices=add(stage,'div','topic-board-choices');
      choices.setAttribute('role','group');
      choices.setAttribute('aria-label','Optional class vote');
      const controls=add(root,'div','topic-board-controls');
      const details=add(controls,'div','topic-board-details');
      details.setAttribute('role','status');
      details.setAttribute('aria-atomic','true');
      const label=add(details,'strong','','Class vote · Optional');
      const prompt='Select A, B or C to vote.';
      const note=add(details,'p','',prompt);
      let vote=-1,revealed=false;
      const active=()=>root.isConnected&&host.contains(root)&&root.contains(stage);
      const options=item.choices.map((value,i)=>{
        const option=button(choices,'topic-board-option','',()=>select(i));
        option.setAttribute('aria-pressed','false');
        option.setAttribute('aria-keyshortcuts',letters[i]);
        add(option,'span','topic-board-letter',letters[i]);
        const text=add(option,'span','topic-board-value',value);
        window.ExamLayout?.option(text,item.prompt);
        return option;
      });
      function select(i){
        if(!active()||revealed)return;
        vote=vote===i?-1:i;
        options.forEach((option,n)=>option.setAttribute('aria-pressed',String(n===vote)));
        label.textContent=vote<0?'Class vote · Optional':'Class vote · '+letters[vote];
        note.textContent=vote<0?prompt:'Select again to clear.';
      }
      const reveal=button(controls,'topic-board-action','Reveal answer',()=>{
        if(!active()||revealed)return;
        revealed=true;
        for(const option of options)option.disabled=true;
        const letter=letters[item.answer];
        options[item.answer].className+=' topic-board-key';
        controls.className+=' topic-board-solved';
        label.textContent='Answer '+letter+(vote<0?'':' · Class vote '+letters[vote]);
        note.textContent=item.why;
        reveal.remove();
        const next=index+1<items.length?index+1:0;
        action=button(controls,'topic-board-action',next?'Next question':'Start again',()=>{
          if(active())show(next);
        });
        action.setAttribute('aria-keyshortcuts','ArrowRight PageDown');
        action.focus({preventScroll:true});
        controls.scrollIntoView({block:'nearest',behavior:'instant'});
      });
      let action=reveal;
      action.setAttribute('aria-keyshortcuts','ArrowRight PageDown');
      // Keep presenter keys local to the board. Preserve normal page scrolling
      // on a short display when the content extends below the viewport.
      root.onkeydown=event=>{
        if(!active()||event.defaultPrevented||event.isComposing||event.ctrlKey||event.altKey||event.metaKey)return;
        const letter=letters.indexOf(event.key.toUpperCase());
        if(letter>=0&&!revealed){
          event.preventDefault();
          if(!event.repeat)select(letter);
        }else if(event.key==='ArrowRight'||(event.key==='PageDown'&&root.offsetHeight<=window.innerHeight)){
          event.preventDefault();
          if(!event.repeat)action.click();
        }
      };
      question.focus({preventScroll:true});
      root.scrollIntoView({block:'start',behavior:'instant'});
    }
    show(0);
  }
  return Object.freeze({mount});
})();
