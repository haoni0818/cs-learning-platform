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
    panel.querySelector('#profile-heading').textContent = 'Student sign in';
    add(panel, 'p', 'student-intro', 'Use the code and password from your teacher.');
    const form = add(panel, 'form', 'student-login');
    form.method = 'dialog';
    form.noValidate = true;
    const code = input(form, 'student-code', 'Student code', 'text', 'username');
    code.placeholder = 'CS-XXXXXXXX';
    const password = input(form, 'student-password', 'Password', 'password', 'current-password');
    const toggle = add(form, 'label', 'student-show');
    const show = add(toggle, 'input');
    show.type = 'checkbox';
    toggle.append('Show password');
    show.onchange = () => { password.type = show.checked ? 'text' : 'password'; };
    const warning = add(form, 'div', 'student-login-error');
    warning.setAttribute('role', 'alert');
    const submit = add(form, 'button', 'primary', 'Sign in');
    submit.type = 'submit';
    add(panel, 'p', 'student-note', 'On your first sign-in, we’ll ask before copying any local progress to your account.');

    // Keep the existing switcher, active code, create button and click handlers.
    const local = add(panel, 'details', 'student-local');
    add(local, 'summary', '', 'Local profiles');
    local.append(...existing);
    function hidePassword() {
      password.value = '';
      password.type = 'password';
      show.checked = false;
    }
    function busy(pending) {
      local.inert = pending;
      code.disabled = password.disabled = show.disabled = submit.disabled = pending;
      submit.textContent = pending ? 'Signing in…' : 'Sign in';
      form.setAttribute('aria-busy', String(pending));
    }
    panel.addEventListener('close', () => {
      form.reset();
      hidePassword();
      warning.textContent = '';
      local.open = false;
      panel.scrollTop = 0;
    });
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
        const result = ctx.login(code.value, password.value);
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
    button(title, 'student-close', '×', () => panel.close()).setAttribute('aria-label', 'Close');
    const profile = add(panel, 'section', 'student-sync');
    add(profile, 'strong', '', ctx.code);
    const text = add(profile, 'span');
    text.setAttribute('role', 'status');
    const retry = button(profile, 'student-retry', 'Retry', retrySync);
    add(panel, 'p', 'student-note', 'On a shared device, sign out before you leave.');
    button(panel, 'secondary student-signout', 'Sign out', () => ctx.logout());
    launch.textContent = ctx.code;
    launch.setAttribute('aria-label', 'Student account ' + ctx.code);
    launch.setAttribute('aria-controls', panel.id);
    launch.disabled = false;
    launch.onclick = () => panel.showModal();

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

  return Object.freeze({mount, status});
})();
