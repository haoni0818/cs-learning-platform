'use strict';

// The board only knows the current public question and the student link.
// Replacing it always starts a fresh reveal, even when returning to a topic.
window.ClassBoard = (() => {
  function add(host,tag,cls,text) {
    const node=document.createElement(tag);
    if (cls) node.className=cls;
    if (text!==undefined) node.textContent=text;
    if (tag==='button') node.type='button';
    host.append(node);
    return node;
  }

  function icon(host,d) {
    const ns='http://www.w3.org/2000/svg';
    const svg=document.createElementNS(ns,'svg');
    svg.setAttribute('viewBox','0 0 24 24');
    svg.setAttribute('aria-hidden','true');
    const path=document.createElementNS(ns,'path');
    path.setAttribute('d',d);
    svg.append(path);
    host.prepend(svg);
  }

  // Keep each register on one line and preserve leading zeros in every group.
  function notation(host,text) {
    const bits=/\b[01]{4}(?: ?[01]{4}){1,2}\b/g;
    let pos=0;
    for (const match of text.matchAll(bits)) {
      host.append(text.slice(pos,match.index));
      const code=add(host,'span','board-bits');
      const groups=match[0].replaceAll(' ','').match(/.{4}/g);
      groups.forEach((group,i)=>{
        if (i) code.append(' ');
        add(code,'span','',group);
      });
      pos=match.index+match[0].length;
    }
    host.append(text.slice(pos));
  }

  function share(host,link,qr) {
    const panel=add(host,'aside','board-share');
    panel.setAttribute('aria-label','Student link');
    const holder=add(panel,'div','board-qr');
    try { qr?.(holder,link); } catch { holder.replaceChildren(); }
    holder.hidden=!holder.firstElementChild;
    holder.setAttribute('role','img');
    holder.setAttribute('aria-label','Scan to open this question on your device');
    const actions=add(panel,'div','board-share-actions');
    add(actions,'strong','',holder.hidden?'Try this question':'Scan to try');
    const copy=add(actions,'button','board-copy');
    const label=add(copy,'span','','Copy link');
    copy.setAttribute('aria-label','Copy link for students');
    icon(copy,'M10 13a4.8 4.8 0 0 0 7 .4l3-3a4.8 4.8 0 0 0-6.8-6.8L11 5.8M14 11a4.8 4.8 0 0 0-7-.4l-3 3a4.8 4.8 0 0 0 6.8 6.8l2.2-2.2');
    const notice=add(actions,'div','board-copy-note');
    notice.setAttribute('role','status');
    const manual=add(actions,'input','board-fallback');
    manual.readOnly=true;
    manual.hidden=true;
    manual.setAttribute('aria-label','Student link to copy');
    manual.onclick=()=>manual.select();
    copy.onclick=async()=>{
      if (copy.hasAttribute('aria-disabled')) return;
      copy.setAttribute('aria-disabled','true');
      try {
        await navigator.clipboard.writeText(link);
        label.textContent='Link copied';
        notice.textContent='Student link copied.';
      } catch {
        if (!host.isConnected) return;
        copy.hidden=true;
        notice.textContent='Copy this link manually.';
        manual.value=link;
        manual.hidden=false;
        manual.focus();
        manual.select();
      } finally {
        copy.removeAttribute('aria-disabled');
      }
    };
    return !holder.hidden;
  }

  function render(host,{q,variant,item,link,topic,change,qr}) {
    host.replaceChildren();
    const page=add(host,'div','class-board');
    const header=add(page,'header','board-top');
    const brand=add(header,'strong','board-brand','Class warm-up');
    icon(brand,'M5 7l5 5-5 5M12 17h7');
    const choose=add(header,'a','board-topics','Choose topic');
    choose.href='#topics';

    const main=add(page,'div','board-main');
    const question=add(main,'section','board-question');
    const meta=add(question,'div','board-meta');
    add(meta,'span','board-number','Q'+(q+1));
    add(meta,'span','',topic);
    const title=add(question,'h1');
    title.tabIndex=-1;
    notation(title,item.prompt);
    if (!share(main,link,qr)) main.classList.add('board-no-qr');

    const solution=add(page,'section','board-solution');
    solution.setAttribute('aria-live','polite');
    solution.setAttribute('aria-atomic','true');
    solution.id='board-work';
    const controls=add(page,'footer','board-controls');
    const changeButton=add(controls,'button','board-change','New example');
    icon(changeButton,'M4 10a8 8 0 0 1 13-4l3 3M20 4v5h-5M20 14a8 8 0 0 1-13 4l-3-3M4 20v-5h5');
    changeButton.onclick=()=>change((variant+1)%4);
    const nav=add(controls,'div','board-navigation');
    const back=add(nav,'button','board-previous');
    back.setAttribute('aria-label','Go back one step');
    back.setAttribute('aria-controls',solution.id);
    back.setAttribute('aria-keyshortcuts','ArrowLeft PageUp');
    back.title='Go back one step';
    icon(back,'M15 5l-7 7 7 7');
    const next=add(nav,'button','board-next');
    next.setAttribute('aria-controls',solution.id);
    next.setAttribute('aria-keyshortcuts','ArrowRight PageDown');
    const steps=item.steps;
    let position=0;

    function show(n) {
      position=n;
      solution.replaceChildren();
      back.hidden=n===0;
      const done=n===steps.length+1;
      solution.classList.toggle('solved',done);
      if (done) {
        add(solution,'span','board-label','Answer');
        const answer=add(solution,'strong','board-answer');
        const unit=item.format==='denary' && item.unit && item.unit!=='denary'?' '+item.unit:'';
        notation(answer,String(item.answer).replace(/^-/,'−')+unit);
        notation(add(solution,'p'),item.explanation);
      } else if (n) {
        add(solution,'span','board-label','Step '+n+' of '+steps.length);
        notation(add(solution,'p'),steps[n-1]);
      } else {
        add(solution,'span','board-label','Example '+(variant+1)+' of 4');
        add(solution,'p','','Try it first. Be ready to explain your method.');
      }
      next.textContent=done?'Start over':n===steps.length?'Reveal answer':n?'Next step':'Show first step';
      if (done) icon(next,'M4 9a8 8 0 1 1 0 6M4 3v6h6');
      else icon(next,'M5 12h14M12 5l7 7-7 7');
      next.classList.toggle('restart',done);
    }
    next.onclick=()=>show(position>steps.length?0:position+1);
    back.onclick=()=>{
      if (!position) return;
      show(position-1);
      if (!position) next.focus({preventScroll:true});
    };
    // Support presenter remotes without taking over the topic picker or
    // keyboard selection in the manual link field.
    page.onkeydown=event=>{
      if (event.altKey || event.metaKey || event.ctrlKey || event.shiftKey ||
          event.target.closest('input') || !['ArrowRight','PageDown','ArrowLeft','PageUp'].includes(event.key)) return;
      event.preventDefault();
      if (event.repeat) return;
      if (event.key==='ArrowLeft'||event.key==='PageUp') back.click();
      else if (position<=steps.length) next.click();
    };
    show(0);
    title.focus({preventScroll:true});
  }

  return Object.freeze({render});
})();
