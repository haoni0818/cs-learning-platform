'use strict';

// A selection only updates this dialog. The caller gets a profile code solely
// through the explicit confirmation button and owns all data access.
window.ProfileImport = (() => {
  const add = (parent,tag,cls,text) => {
    const el = document.createElement(tag);
    el.className = cls;
    if (text != null) el.textContent = text;
    parent.append(el);
    return el;
  };
  const count = (n,unit) => n+' '+unit+(n === 1 ? '' : 's');

  function choose({candidates,code}) {
    return new Promise((resolve,reject) => {
      const dialog = add(document.body,'dialog','profile-import');
      dialog.setAttribute('aria-label','Copy local progress');
      const heading = add(dialog,'h2','import-heading','Bring your progress?');
      heading.tabIndex = -1;
      heading.autofocus = true;
      const intro = add(dialog,'p','import-intro','Choose only your own local profile for ');
      add(intro,'strong','',code);
      intro.append('.');
      const list = add(dialog,'div','import-list');
      list.setAttribute('role','radiogroup');
      list.setAttribute('aria-label','Profiles saved on this device');
      const selection = add(dialog,'div','import-selection');
      selection.setAttribute('role','status');
      const line = add(selection,'strong','import-target','No profile selected');
      const detail = add(selection,'p','import-detail');
      add(dialog,'p','import-note',
        'The original stays on this device. Comments stay here too.');
      const actions = add(dialog,'div','import-actions');
      let selected = null, settled = false;
      function finish(value) {
        if (settled) return;
        settled = true;
        if (dialog.open) dialog.close();
        dialog.remove();
        if (value === undefined) reject(new Error('Cancelled'));
        else resolve(value);
      }
      function action(cls,title,handler) {
        const b = add(actions,'button',cls,title);
        b.type = 'button';
        b.onclick = handler;
        return b;
      }
      const confirm = action('primary import-confirm','Copy my progress',() => {
        if (selected?.radio.checked && !confirm.disabled) finish(selected.id);
      });
      confirm.disabled = true;
      action('import-fresh','Start fresh',() => finish(null));
      action('import-cancel','Cancel',() => finish());
      detail.textContent = 'Start fresh to sign in without copying anything.';
      for (const item of candidates) {
        const option = add(list,'label','import-option');
        option.dataset.id = item.id;
        const radio = add(option,'input','import-radio');
        radio.type = 'radio';
        radio.name = 'local-profile';
        radio.value = item.id;
        radio.autocomplete = 'off';
        const body = add(option,'span','import-body');
        const header = add(body,'span','import-code');
        add(header,'strong','',item.id);
        if (item.current) add(header,'small','import-current','Current');
        add(body,'span','import-stats',[
          count(item.days,'check-in'), count(item.attempts,'answer'), count(item.cards,'card')
        ].join(' · '));
        const homework = item.version ? 'Homework V'+item.version : 'No submission';
        add(body,'span','import-stats',homework+(item.draft?' · Draft saved':'')+
          (item.marks?' · '+count(item.marks,'marked item'):''));
        if (item.warmups) add(body,'span','import-stats',count(item.warmups,'warm-up')+' in Mistakes');
        if (item.cases) add(body,'span','import-stats',count(item.cases,'reasoning case')+' tried');
        if (item.unfinished) add(body,'span','import-stats',count(item.unfinished,'unfinished case'));
        if (item.labs) add(body,'span','import-stats',count(item.labs,'lab')+' tried');
        if (item.examples) add(body,'span','import-stats',count(item.examples,'short example')+' tried');
        if (item.studioCreated) add(body,'span','import-stats',count(item.studioCreated,'Studio question')+' created');
        if (item.studioPlayed) add(body,'span','import-stats',count(item.studioPlayed,'Studio question')+' tried');
        if (item.topics) add(body,'span','import-stats',count(item.topics,'review topic')+' practised');
        radio.onchange = () => {
          if (!radio.checked || settled) return;
          selected = {radio,id:item.id};
          line.textContent = item.id+' → '+code;
          detail.textContent = item.version
            ? 'Copy practice and homework to your account. Your teacher will receive submitted homework.'
            : 'Copy your progress to your account. Your teacher will receive homework when you submit it.';
          confirm.disabled = false;
        };
      }
      dialog.oncancel = event => {
        event.preventDefault();
        finish();
      };
      dialog.onclose = () => finish();
      try { dialog.showModal(); }
      catch (error) { dialog.remove(); reject(error); }
    });
  }
  return Object.freeze({choose});
})();
