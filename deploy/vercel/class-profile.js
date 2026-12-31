'use strict';

// Only local artwork and form state. The signed-in host owns persistence.
window.ClassProfile = (() => {
  const colours = {
    fern:'#d5f2d4', daisy:'#fee2a1', acorn:'#ffded0', berry:'#ebe0ff',
    sun:'#ffedc6', moon:'#343f72', kite:'#c4edef', boat:'#bce2ff'
  };
  function avatar(id, size = 40) {
    if (!Object.hasOwn(colours, id)) id = 'fern';
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 64 64');
    svg.setAttribute('width', size);
    svg.setAttribute('height', size);
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('focusable', 'false');
    svg.setAttribute('class', 'class-avatar');
    function draw(tag, attrs) {
      const el = document.createElementNS(ns, tag);
      for (const [key, value] of Object.entries(attrs)) el.setAttribute(key, value);
      svg.append(el);
    }
    const dot = (cx, cy, r, fill) => draw('circle', {cx, cy, r, fill});
    const path = (fill, d) => draw('path', {fill, d});
    const line = (stroke, d, width = 3) => draw('path', {stroke,d,fill:'none',
      'stroke-linecap':'round','stroke-width':width});
    const cream = '#fffdf0';
    dot(32,32,32,colours[id]);
    switch (id) {
      case 'fern':
        path('#31996a','M23 46Q3 40 13 24Q30 29 23 46M29 32Q14 25 23 13Q37 19 29 32');
        path('#167759','M24 46Q35 26 51 35Q44 51 24 46M32 33Q31 12 50 11Q51 28 32 33');
        line('#165846','M17 52Q28 43 39 23M24 44L18 35M29 37L27 24M24 44L39 40',2.7);
        break;
      case 'daisy':
        for (let i=0; i<8; i++) draw('ellipse', {cx:32,cy:19,rx:6.5,ry:11,
          fill:cream,transform:'rotate('+(45*i)+' 32 32)'});
        dot(32,32,10,'#ec8429');
        dot(32,30,8,'#ffbb36');
        dot(29,27,2,cream);
        break;
      case 'acorn':
        path('#bd6335','M13 31Q18 55 37 53Q53 43 46 20Z');
        path('#e58e43','M16 30Q20 48 35 51Q43 43 38 21Z');
        line('#ffe7ae','M23 35Q24 39 28 41');
        line('#633d30','M27 21Q28 12 23 10',4);
        path('#704331','M11 30C9 16 32 7 45 18Q54 28 17 35Q10 36 11 30');
        path('#52935e','M29 14Q37 3 49 14Q40 20 29 14');
        break;
      case 'berry':
        line('#326d50','M24 38Q34 34 31 17M42 36Q39 25 31 17');
        path('#429267','M32 19Q12 28 12 13Q27 7 32 19');
        dot(42,37,11,'#bc345c'); dot(23,42,12,'#eb5672');
        dot(19,38,3,cream); dot(39,33,2.5,cream);
        break;
      case 'sun':
        for (let i=0; i<10; i++) draw('rect', {x:30,y:6,width:4,height:8,rx:2,
          fill:'#ec8032',transform:'rotate('+(36*i)+' 32 32)'});
        dot(32,32,15,'#ffb632');
        line('#fff2be','M23 28Q26 22 32 22');
        path('#fffdf4','M25 47Q25 40 33 40C35 29 52 31 51 42Q58 42 55 49H26Z');
        break;
      case 'moon':
        path('#ffe5a4','M33 10A21 21 0 1 0 53 39A19 19 0 0 1 33 10');
        path(cream,'M43 12Q43 21 51 22Q43 23 43 32Q42 23 35 22Q42 21 43 12');
        dot(52,30,2,cream); dot(33,28,1.5,cream); dot(16,16,1.5,cream);
        break;
      case 'kite':
        line('#296174','M32 33C37 48 14 37 17 53',2);
        path('#ef7356','M14 17 39 7 53 27 26 41Z');
        path('#ffcb43','M14 17 39 7 33 22ZM33 22 53 27 26 41Z');
        line(cream,'M39 8 26 40M15 17 52 27',1.7);
        path('#cd434a','M15 39 24 49 25 40 15 48Z');
        break;
      case 'boat':
        dot(18,19,7,'#ffe389');
        path(cream,'M30 8V37H10Q23 29 30 8');
        path('#ef6547','M34 14 51 37 34 37Z');
        path('#305171','M8 40H56L45 50H17Z');
        line('#258fa7','M13 50Q18 46 23 50T33 50T43 50T51 50');
        break;
    }
    return svg;
  }

  function add(host, tag, cls, text) {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text) node.textContent = text;
    host.append(node);
    return node;
  }

  function open({profile = {}, course, save}) {
    const current = document.querySelector('dialog.class-profile[open]');
    if (current) return current;
    const dialog = add(document.body, 'dialog', 'class-profile');
    dialog.setAttribute('aria-labelledby', 'class-profile-title');
    const top = add(dialog, 'div', 'cp-heading');
    let selected = Object.hasOwn(colours,profile.avatar) ? profile.avatar : 'fern';
    const portrait = add(top,'div','cp-portrait');
    portrait.append(avatar(selected,52));
    const heading = add(top,'div');
    const title = add(heading,'h2','', 'Class profile');
    title.id = 'class-profile-title';
    title.tabIndex = -1;
    title.autofocus = true;
    add(heading,'small','', [course, 'Your sign-in code stays the same.'].filter(Boolean).join(' · '));
    const close = add(top,'button','cp-close');
    close.type = 'button';
    close.setAttribute('aria-label', 'Close');
    close.onclick = () => dialog.close();

    const form = add(dialog,'form');
    form.method = 'dialog';
    form.onkeydown = e => { if (e.key === 'Enter' && (e.isComposing || e.keyCode === 229)) e.preventDefault(); };
    form.noValidate = true;
    const body = add(add(form,'div','cp-fields'),'fieldset','cp-grid');
    function field(key, heading, help, value) {
      const group = add(body,'div');
      const label = add(group,'label','cp-label',heading);
      const input = add(group,'input','cp-input');
      label.htmlFor = input.id = 'class-profile-' + key;
      input.type = 'text';
      input.autocomplete = 'off';
      input.autocapitalize = 'off';
      input.spellcheck = false;
      input.value = value || '';
      const note = add(group,'small','',help);
      note.id = input.id + '-note';
      input.setAttribute('aria-describedby', note.id);
      return input;
    }
    const nickname = field('nickname','Nickname',
      'Classmates can see this name. Avoid using your full name.',profile.nickname);
    nickname.required = true;
    nickname.placeholder = 'Choose a nickname';
    const choices = add(body,'fieldset','cp-choices');
    add(choices,'legend','cp-label','Avatar');
    const options = add(choices,'div','cp-options');
    for (const id of Object.keys(colours)) {
      const option = add(options,'label');
      const radio = add(option,'input');
      radio.type = 'radio';
      radio.name = 'avatar';
      radio.value = id;
      radio.checked = selected === id;
      radio.setAttribute('aria-label',id[0].toUpperCase()+id.slice(1));
      radio.onchange = () => {
        selected = id;
        portrait.replaceChildren(avatar(id,52));
      };
      option.append(avatar(id,38));
    }
    const github = field('github',profile.verified ? 'GitHub username' : 'GitHub username (optional)',
      profile.verified ? 'Your verified username is read-only.' :
      'A self-reported link for classmates. It does not verify contributions.',profile.github);
    github.readOnly = !!profile.verified;
    github.placeholder = 'username';
    const actions = add(form,'div','cp-actions');
    const alert = add(actions,'div','cp-error');
    alert.setAttribute('role','alert');
    const submit = add(actions,'button','cp-save','Save profile');
    submit.type = 'submit';
    function warn(input, text) {
      alert.textContent = text;
      input.setAttribute('aria-invalid','true');
      input.focus();
    }
    form.oninput = event => {
      event.target.removeAttribute('aria-invalid');
      alert.textContent = '';
    };
    form.onsubmit = async event => {
      event.preventDefault();
      if (submit.disabled) return;
      const name = nickname.value.trim();
      const handle = github.value.trim().replace(/^@/, '');
      if (!name || !/^[a-zA-Z0-9\u4e00-\u9fff _-]{1,24}$/u.test(name) || /cs-[a-z0-9]{8}/i.test(name)) {
        return warn(nickname, 'Use 1–24 English letters, Chinese characters, numbers, spaces, hyphens or underscores. Keep your sign-in code private.');
      }
      if (handle && (!/^[A-Za-z0-9](?:[A-Za-z0-9]|-(?=[A-Za-z0-9])){0,38}$/.test(handle)||/cs-[a-z0-9]{8}/i.test(handle))) {
        return warn(github, 'Enter a GitHub username, without a URL, or leave it blank.');
      }
      alert.textContent = '';
      submit.disabled = body.disabled = close.disabled = true;
      submit.textContent = 'Saving…';
      try {
        await save({nickname:name,avatar:selected,github:handle});
        dialog.close();
      } catch (error) {
        alert.textContent = error?.message || 'Could not save your profile. Try again.';
      } finally {
        submit.disabled = body.disabled = close.disabled = false;
        submit.textContent = 'Save profile';
      }
    };
    dialog.oncancel = event => { if (submit.disabled) event.preventDefault(); };
    dialog.onclose = () => dialog.remove();
    dialog.showModal();
    return dialog;
  }

  return {open, avatar};
})();
