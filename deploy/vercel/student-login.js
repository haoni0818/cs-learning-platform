'use strict';

// Presentation only. The host handles authentication, sync and sign-out.
window.StudentLogin = (() => {
  let cloud, sync = {message:'Checking sync…', error:false};

  function add(host, tag, cls, text) {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text) node.textContent = text;
    host.append(node);
    return node;
  }
  function button(host, cls, label, click) {
    const b = add(host, 'button', cls, label);
    b.type = 'button';
    b.onclick = click;
    return b;
  }
  function icon(host, path) {
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('focusable', 'false');
    svg.setAttribute('class', 'student-icon');
    const line = document.createElementNS(ns, 'path');
    line.setAttribute('d', path);
    svg.append(line);
    host.append(svg);
    return line;
  }
  function input(form, id, title, type, autocomplete) {
    const label = add(form, 'label', 'student-label', title);
    const field = add(form, 'input', 'student-input');
    label.htmlFor = field.id = id;
    field.type = type;
    field.autocomplete = autocomplete;
    field.autocapitalize = 'off';
    field.spellcheck = false;
    field.required = true;
    return field;
  }

  function guest(launch, ctx) {
    const panel = document.querySelector('#profiles');
    const existing = [...panel.children].filter(n => !n.classList.contains('profile-title'));
    launch.textContent = 'Sign in';
    launch.setAttribute('aria-label', 'Sign in or switch local profile');
    launch.setAttribute('aria-controls', panel.id);
    panel.classList.add('student-dialog');
    const heading = panel.querySelector('#profile-heading');
    heading.textContent = 'Student sign in';
    heading.tabIndex = -1;
    heading.autofocus = true;
    const bar = panel.querySelector('.profile-title');
    const back = button(bar, 'student-back', '', () => switchView(false));
    back.hidden = true;
    back.setAttribute('aria-label', 'Back to sign in');
    icon(back, 'M15 5 8 12 15 19');
    bar.prepend(back);
    const main = add(panel, 'section', 'student-body student-main');
    const form = add(main, 'form', 'student-login');
    form.method = 'dialog';
    form.noValidate = true;
    const code = input(form, 'student-code', 'Student code', 'text', 'username');
    code.placeholder = 'CS-XXXXXXXX';
    const password = input(form, 'student-password', 'Password', 'password', 'current-password');
    const field = add(form, 'div', 'student-password-field');
    field.append(password);
    const show = button(field, 'student-eye', '', () => reveal(password.type === 'password'));
    show.setAttribute('aria-controls', password.id);
    icon(show, 'M2 12Q6 5 12 5T22 12Q18 19 12 19T2 12ZM15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0');
    const slash = document.createElementNS('http://www.w3.org/2000/svg','path');
    slash.setAttribute('d', 'M4 4 20 20');
    show.firstElementChild.append(slash);
    function reveal(visible) {
      password.type = visible ? 'text' : 'password';
      slash.setAttribute('visibility', visible ? 'visible' : 'hidden');
      const label = visible ? 'Hide password' : 'Show password';
      show.setAttribute('aria-label', label);
      show.title = label;
    }
    reveal(false);
    let remember;
    if(ctx.canRemember){
      const label = add(form, 'label', 'student-remember');
      remember = add(label, 'input');
      remember.id = 'student-remember';
      remember.type = 'checkbox';
      remember.autocomplete = 'off';
      remember.checked = false;
      const copy = add(label, 'span', '', 'Keep me signed in for 30 days');
      add(copy, 'small', '', 'Only on your personal device.');
    }
    const warning = add(form, 'div', 'student-login-error');
    warning.setAttribute('role', 'alert');
    const submit = add(form, 'button', 'primary', 'Sign in');
    submit.type = 'submit';
    add(main, 'p', 'student-note', 'Your teacher sees completed goals. Copying local progress is optional.');
    const openLocal = button(main, 'student-open-local', 'Local profiles', () => switchView(true));
    icon(openLocal, 'M9 5 16 12 9 19');
    let transfer;
    if (location.origin === 'https://haoni0818.github.io' && /^https:\/\/[a-z0-9-]+\.web\.app\/$/.test(ctx.classSite)) {
      transfer = add(main, 'p', 'student-transfer');
      const link = add(transfer, 'a', '', 'Use the class site for 30-day sign-in.');
      link.href = ctx.classSite;
      link.rel = 'noreferrer';
      link.referrerPolicy = 'no-referrer';
      add(transfer, 'span', '', 'Guest progress stays here.');
    }

    // Keep the existing switcher, active code, create button and click handlers.
    const local = add(panel, 'section', 'student-body student-local');
    local.hidden = true;
    local.append(...existing);
    function switchView(profiles) {
      hidePassword();
      if (remember) remember.checked = false;
      warning.textContent = '';
      heading.textContent = profiles ? 'Local profiles' : 'Student sign in';
      main.hidden = profiles;
      local.hidden = back.hidden = !profiles;
      const current = profiles ? local : main;
      current.scrollTop = 0;
      if (panel.open) (profiles ? back : heading).focus({preventScroll:true});
    }
    function hidePassword() {
      password.value = '';
      reveal(false);
    }
    function busy(pending) {
      openLocal.disabled = pending;
      if (transfer) transfer.inert = pending;
      if (remember) remember.disabled = pending;
      code.disabled = password.disabled = show.disabled = submit.disabled = pending;
      submit.textContent = pending ? 'Signing in…' : 'Sign in';
      form.setAttribute('aria-busy', String(pending));
    }
    panel.addEventListener('close', () => {
      form.reset();
      switchView(false);
    });
    form.oninput = () => { warning.textContent = ''; };
    form.onsubmit = async event => {
      event.preventDefault();
      if (submit.disabled) return;
      code.value = code.value.trim().toUpperCase();
      if (!/^CS-[A-Z0-9]{8}$/.test(code.value)) {
        warning.textContent = 'Enter CS- followed by eight letters or digits.';
        code.focus();
        return;
      }
      if (!password.value) {
        warning.textContent = 'Enter your password.';
        password.focus();
        return;
      }
      warning.textContent = '';
      busy(true);
      try {
        const result = ctx.login(code.value, password.value, remember?.checked === true);
        hidePassword();
        await result;
      } catch (error) {
        hidePassword();
        busy(false);
        if (!panel.open) return;
        warning.textContent = error?.message || 'Could not sign in. Try again.';
        password.focus();
      }
    };
  }

  // Keep the local profile switcher inactive until the account check finishes.
  function checking() {
    const launch = document.querySelector('#profile');
    const {disabled, textContent} = launch;
    launch.disabled = true;
    launch.textContent = 'Checking…';
    return () => {
      launch.disabled = disabled;
      launch.textContent = textContent;
    };
  }

  // Wait for a connection without opening a guest profile or displaying any
  // cached work. During an initial login the student may instead cancel it.
  function retryConnection(signOut) {
    return new Promise(resolve => {
      const panel = add(document.body, 'dialog', 'student-account student-reconnect');
      const body = add(panel, 'div', 'student-body');
      add(body, 'h2', '', 'Check your connection').id = 'student-reconnect-heading';
      panel.setAttribute('aria-labelledby', 'student-reconnect-heading');
      add(body, 'p', 'student-note', 'We couldn’t reach your account. Keep this tab open to retry automatically when you’re online.');
      const retry = button(body, 'primary', 'Retry', reconnect);
      retry.autofocus = true;
      button(body, 'student-signout', signOut ? 'Sign out' : 'Cancel', signOut || (() => finish(false)));
      function reconnect() { finish(true); }
      function finish(retry) {
        window.removeEventListener('online', reconnect);
        panel.close();
        panel.remove();
        resolve(retry);
      }
      panel.oncancel = event => {
        event.preventDefault();
        if (!signOut) finish(false);
      };
      panel.showModal();
      window.addEventListener('online', reconnect);
    });
  }

  function status(message, isError = false) {
    sync = {message, error:!!isError};
    if (!cloud) return;
    cloud.text.textContent = message;
    cloud.panel.classList.toggle('sync-error', sync.error);
    cloud.retry.hidden = cloud.banner.hidden = !sync.error;
    cloud.alert.textContent = sync.error ? message : '';
  }

  function account(launch, ctx) {
    const panel = add(document.body, 'dialog', 'student-account');
    panel.id = 'student-account';
    const title = add(panel, 'div', 'profile-title');
    add(title, 'h2', '', 'Student account').id = 'student-account-heading';
    panel.setAttribute('aria-labelledby', 'student-account-heading');
    button(title, 'student-close', '', () => panel.close()).setAttribute('aria-label', 'Close');
    const body = add(panel, 'div', 'student-body');
    const profile = add(body, 'section', 'student-sync');
    const editable = window.ClassGarden && typeof window.ClassCloud?.garden === 'function' && !window.ClassCloud.previewStudent;
    if (editable) {
      add(profile, 'strong', 'student-nickname', 'My profile');
      add(profile, 'span', '', 'Sign-in code · ' + ctx.code);
    } else add(profile, 'strong', '', ctx.code);
    add(profile, 'span', '', ctx.remembered ? 'Remembered on this device' : 'Signed in for this tab only');
    const text = add(profile, 'span');
    text.setAttribute('role', 'status');
    const retry = button(profile, 'student-retry', 'Retry', retrySync);
    add(body, 'p', 'student-note', 'Your teacher can see which daily goals you complete while signed in. Sign out before leaving a shared device.');
    if(editable){
      button(body, 'primary edit-class-profile', 'Edit nickname and class profile', () => {
        panel.close();
        window.ClassGarden.edit();
      });
      add(body, 'p', 'student-note', 'Classmates can see your nickname. Your sign-in code stays the same.');
    }
    button(body, 'secondary student-change-password', 'Change password', () => {
      panel.close();
      window.StudentPassword.change();
    });
    button(body, 'student-signout', 'Sign out', () => ctx.logout());
    launch.textContent = ctx.code;
    launch.setAttribute('aria-label', 'Student account ' + ctx.code);
    launch.setAttribute('aria-controls', panel.id);
    launch.disabled = false;
    launch.onclick = () => { if (!panel.open) panel.showModal(); };

    const banner = document.createElement('div');
    banner.className = 'student-sync-warning';
    document.querySelector('header').after(banner);
    const alert = add(banner, 'span');
    alert.setAttribute('role', 'alert');
    const retryOutside = button(banner, 'student-retry', 'Retry', retrySync);
    async function retrySync() {
      const previous = sync;
      retry.disabled = retryOutside.disabled = true;
      try {
        await ctx.retry();
      } catch {
        if (previous === sync) status('Sync failed. Check your connection and try again.', true);
      } finally {
        retry.disabled = retryOutside.disabled = false;
      }
    }
    cloud = {panel, text, retry, banner, alert};
    status(sync.message, sync.error);
  }

  function mount(ctx) {
    const launch = document.querySelector('#profile');
    if (launch.dataset.studentLogin) return;
    launch.dataset.studentLogin = ctx.code ? 'account' : 'guest';
    if (ctx.code) account(launch, ctx);
    else guest(launch, ctx);
  }

  return Object.freeze({mount, status, checking, retryConnection});
})();
