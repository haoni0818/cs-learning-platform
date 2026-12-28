'use strict';

// The picker only knows the public practice bank and the item to exclude.
// It never receives a profile, a result or the sender's answer.
window.ChallengePicker = (() => {
  function add(host,tag,cls,text) {
    const node=document.createElement(tag);
    if(cls)node.className=cls;
    if(text!==undefined)node.textContent=text;
    host.append(node);
    return node;
  }

  function action(host,cls,caption) {
    const button=add(host,'button',cls,caption);
    button.type='button';
    return button;
  }

  function icon(host,shape) {
    const ns='http://www.w3.org/2000/svg';
    const svg=document.createElementNS(ns,'svg');
    const path=document.createElementNS(ns,'path');
    svg.setAttribute('viewBox','0 0 24 24');
    svg.setAttribute('aria-hidden','true');
    path.setAttribute('d',shape);
    svg.append(path);
    host.prepend(svg);
  }

  function open({topics,skill,exclude,terms}) {
    const api=window.PeerQuestion;
    const choices=api.options(topics,skill,exclude);
    if(!choices.length)return null;
    const from=document.activeElement;
    const dialog=add(document.body,'dialog','challenge-picker');
    const top=add(dialog,'div','pick-heading');
    add(top,'h2','','Challenge a friend').id='pick-title';
    dialog.setAttribute('aria-labelledby','pick-title');
    const done=action(top,'small-btn','Done');
    done.autofocus=true;
    done.onclick=()=>dialog.close();

    const body=add(dialog,'div','pick-body');
    const card=add(body,'div','pick-preview');
    const line=add(card,'div','pick-line');
    const title=add(line,'strong');
    const swap=action(line,'pick-swap','Swap');
    swap.setAttribute('aria-label','Swap question');
    swap.hidden=choices.length===1;
    icon(swap,'M4 10a8 8 0 0 1 13-4l3 3M20 4v5h-5M20 14a8 8 0 0 1-13 4l-3-3M4 20v-5h5');
    const prompt=add(card,'p');
    prompt.setAttribute('aria-live','polite');
    const answers=add(card,'ol','pick-options');
    answers.type='A';
    answers.setAttribute('aria-label','Answer choices');
    const hints=add(body,'fieldset','pick-hints');
    add(hints,'legend','','Choose a hint');
    const fixedHint=add(body,'p','pick-fixed-hint');
    const radios=[];
    let pos=Math.floor(Math.random()*choices.length),style=0,revision=0;
    const texts=[0,1].map(n=>{
      const label=add(hints,'label');
      const radio=add(label,'input');
      radios.push(radio);
      radio.type='radio';
      radio.name='challenge-hint';
      radio.value=String(n);
      radio.checked=n===style;
      radio.onchange=()=>{
        if(!radio.checked)return;
        style=n;
        resetCopy();
      };
      return add(label,'span');
    });

    const bottom=add(dialog,'div','pick-bottom');
    const copy=action(bottom,'primary pick-copy');
    const caption=add(copy,'span','','Copy challenge link');
    icon(copy,'M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7L12 5M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7L12 19');
    const status=add(bottom,'div','pick-status');
    status.setAttribute('role','status');
    const link=add(bottom,'input','pick-link');
    link.type='text';
    link.readOnly=true;
    link.hidden=true;
    link.setAttribute('aria-label','Challenge link');
    link.onclick=()=>link.select();
    add(bottom,'p','pick-privacy','Anyone with the link can open it. No names or scores are included.');

    function resetCopy() {
      revision++;
      copy.hidden=false;
      copy.removeAttribute('aria-disabled');
      caption.textContent='Copy challenge link';
      status.textContent='';
      link.hidden=true;
      link.value='';
    }
    function question(n) {
      return api.get(topics,skill,choices[pos],n);
    }
    function preview() {
      const row=question(0);
      answers.hidden=row.item.format!=='choice';
      // A skill name can give away the concept the recipient must identify.
      title.textContent=answers.hidden?row.name:topics[Math.floor(skill/4)].name;
      prompt.replaceChildren();
      terms(prompt,row.item.prompt);
      answers.replaceChildren();
      if(!answers.hidden)for(const option of row.item.options)add(answers,'li','',option);
      const alternative=question(1);
      hints.hidden=!alternative;
      fixedHint.hidden=!!alternative;
      fixedHint.textContent=alternative?'':'Hint · '+row.hint;
      if(!alternative)style=0;
      texts[0].textContent=row.hint;
      texts[1].textContent=alternative?.hint||'';
      radios.forEach((radio,i)=>{radio.checked=i===style;radio.disabled=!alternative;});
      resetCopy();
    }
    swap.onclick=()=>{
      pos=(pos+1)%choices.length;
      preview();
    };
    copy.onclick=async()=>{
      if(copy.hasAttribute('aria-disabled'))return;
      const current=revision;
      const url=api.url(question(style));
      copy.setAttribute('aria-disabled','true');
      try{
        await navigator.clipboard.writeText(url);
        if(current!==revision||!dialog.open)return;
        caption.textContent='Link copied';
        status.textContent='Challenge link copied.';
      }catch{
        if(current!==revision||!dialog.open)return;
        copy.hidden=true;
        status.textContent='Copy the selected link to share it.';
        link.value=url;
        link.hidden=false;
        link.focus({preventScroll:true});
        link.select();
      }finally{
        if(current===revision)copy.removeAttribute('aria-disabled');
      }
    };
    dialog.onclose=()=>{
      dialog.remove();
      if(from?.isConnected)from.focus({preventScroll:true});
    };
    preview();
    dialog.showModal();
    return dialog;
  }

  return Object.freeze({open});
})();
