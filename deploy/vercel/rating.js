'use strict';

// A round can be left without a rating. The host owns the submission and
// profile, and decides whether a classroom collection service is available.
window.RoundRating = (() => {
  let serial = 0;
  const add = (host,tag,cls,text) => {
    const node = document.createElement(tag);
    node.className = cls;
    if (text != null) node.textContent = text;
    host.append(node);
    return node;
  };
  function button(host,cls,label,action) {
    const b = add(host,'button',cls,label);
    b.type = 'button';
    b.onclick = action;
    return b;
  }
  function stars(host,caption,choose,selected = 0) {
    const row = add(host,'div','rating-stars');
    row.setAttribute('role','toolbar');
    row.setAttribute('aria-label',caption);
    const buttons = [];
    function paint(level) {
      for (const b of buttons) b.classList.toggle('rating-lit',Number(b.dataset.stars) <= level);
    }
    function select(level) {
      selected = level;
      for (const b of buttons) b.setAttribute('aria-pressed',String(Number(b.dataset.stars) === level));
      paint(level);
    }
    for (let n = 1; n <= 5; n++) {
      const b = button(row,'rating-star',null,() => choose(n));
      b.dataset.stars = String(n);
      b.tabIndex = n === (selected || 1) ? 0 : -1;
      const label = n + (n === 1 ? ' star' : ' stars');
      b.setAttribute('aria-label',label);
      if (n === 5) b.title = 'Submit 5 stars without a comment';
      else if (!selected) b.setAttribute('aria-haspopup','dialog');
      const ns = 'http://www.w3.org/2000/svg';
      const icon = document.createElementNS(ns,'svg');
      const star = document.createElementNS(ns,'path');
      icon.setAttribute('viewBox','0 0 24 24');
      icon.setAttribute('aria-hidden','true');
      star.setAttribute('d','M12 2.4 15 8.7 22 9.6 16.9 14.5 18.2 21.5 12 18.1 5.8 21.5 7.1 14.5 2 9.6 9 8.7Z');
      icon.append(star);
      b.append(icon);
      buttons.push(b);
      b.onpointerenter = e => { if (e.pointerType === 'mouse') paint(n); };
      // One Tab skips all five controls. Arrow keys only preview a rating.
      b.onfocus = () => {
        for (const other of buttons) other.tabIndex = other === b ? 0 : -1;
        paint(n);
      };
      b.onblur = () => paint(selected);
      b.onkeydown = e => {
        const to = {ArrowLeft:n-2,ArrowRight:n,Home:0,End:4}[e.key];
        if (!Number.isInteger(to)) return;
        e.preventDefault();
        buttons[Math.max(0,Math.min(4,to))].focus();
      };
    }
    row.onpointerleave = () => paint(selected);
    if (selected) select(selected);
    return {buttons,select,paint};
  }

  function mount(parent,{activity,submit,cloud}) {
    const root = add(parent,'section','round-rating');
    const title = activity === 'daily' ? 'How was the Daily three?' : 'How was this practice round?';
    const destination = cloud ? 'Shared with your teacher' : 'Saved on this device only';
    const id = 'round-rating-' + (++serial);
    root.setAttribute('aria-label','Optional feedback');
    add(root,'strong','rating-question',title);
    const choices = stars(root,title,n => {
      if (busy || done) return;
      notice.replaceChildren();
      if (n === 5) save(5,'');
      else comment(n);
    });
    const note = add(root,'small','rating-destination','Optional · ' + destination);
    note.id = id;
    for (const b of choices.buttons) b.setAttribute('aria-describedby',id);
    const notice = add(root,'div','rating-notice');
    notice.setAttribute('role','status');
    let busy = false, done = false;

    async function save(n,text,popup) {
      if (busy || done || !root.isConnected) return;
      busy = true;
      const working = cloud ? 'Sending…' : 'Saving…';
      const error = cloud ? 'Could not send your rating.' : 'Could not save your rating on this device.';
      choices.paint(n);
      for (const b of choices.buttons) b.disabled = true;
      notice.textContent = working;
      if (popup) popup.pending(working);
      try {
        await submit(n,n === 5 ? '' : text.trim());
        done = true;
      } catch {
        busy = false;
        if (!root.isConnected) return;
        for (const b of choices.buttons) b.disabled = false;
        notice.replaceChildren();
        if (popup?.dialog.open) {
          popup.failed(error);
        } else {
          add(notice,'span','rating-error',error);
          const retry = button(notice,'rating-retry','Try again',() => {
            if (n === 5) save(5,'');
            else comment(n,text);
          });
          retry.focus({preventScroll:true});
        }
        return;
      }
      if (!root.isConnected) return;
      if (popup?.dialog.open) popup.dialog.close();
      root.replaceChildren(notice);
      notice.replaceChildren();
      add(notice,'div','rating-receipt',cloud ? 'Thanks! Your rating was sent to your teacher.' :
        'Thanks! Your rating was saved on this device.');
    }

    function comment(n,draft = '') {
      if (busy || done || !root.isConnected) return;
      notice.replaceChildren();
      const dialog = add(root,'dialog','rating-dialog');
      const heading = add(dialog,'h2','rating-heading',title);
      heading.id = id + '-heading';
      dialog.setAttribute('aria-labelledby',heading.id);
      const levels = stars(dialog,'Change your rating',value => {
        if (busy) return;
        n = value;
        levels.select(n);
        error.textContent = '';
        send.textContent = action;
        if (n === 5) save(n,'',popup);
      },n);
      const label = add(dialog,'label','rating-label','Comment (optional)');
      const field = add(dialog,'textarea','rating-comment');
      field.id = label.htmlFor = id + '-comment';
      field.placeholder = 'What could we improve?';
      field.autocomplete = 'off';
      field.rows = 3;
      field.maxLength = 300;
      field.value = draft;
      const counter = add(label,'span','rating-counter');
      field.oninput = () => {
        counter.textContent = field.value.length + ' / 300';
        error.textContent = '';
      };
      const hint = add(dialog,'small','rating-hint',destination + '. Please leave out names and contact details.');
      hint.id = id + '-hint';
      field.setAttribute('aria-describedby',hint.id);
      const error = add(dialog,'div','rating-error');
      error.setAttribute('role','alert');
      const actions = add(dialog,'div','rating-actions');
      const cancel = button(actions,'rating-cancel','Cancel',() => dialog.close());
      const action = cloud ? 'Send rating' : 'Save rating';
      const send = button(actions,'primary rating-submit',action,() => {
        if (n < 5 && /CS-[A-Z0-9]{8}|[\w.+-]+@[\w.-]+\.[a-z]{2,}|(?:\d[\s-]*){10,}/i.test(field.value)) {
          error.textContent = 'Please remove account codes and contact details.';
          field.focus();
          return;
        }
        if (n < 5 && field.value.length > field.maxLength) {
          error.textContent = 'Keep your comment to 300 characters.';
          field.focus();
          return;
        }
        save(n,field.value,popup);
      });
      const popup = {
        dialog,
        pending(message) {
          error.textContent = '';
          send.textContent = message;
          cancel.textContent = 'Close';
          for (const b of [...levels.buttons,field,send]) b.disabled = true;
        },
        failed(message) {
          error.textContent = message;
          send.textContent = 'Try again';
          cancel.textContent = 'Cancel';
          for (const b of [...levels.buttons,field,send]) b.disabled = false;
          send.focus();
        }
      };
      dialog.onclose = () => {
        dialog.remove();
        if (!busy && !done) choices.paint(0);
      };
      field.oninput();
      levels.buttons[n-1].autofocus = true;
      dialog.showModal();
    }
    return root;
  }
  return Object.freeze({mount,stars});
})();
