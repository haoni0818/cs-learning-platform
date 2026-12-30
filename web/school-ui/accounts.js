'use strict';

window.Accounts = (() => {
  const usernameRule = /^[A-Za-z0-9][A-Za-z0-9._-]{2,31}$/;
  const inviteRule = /^[A-Za-z0-9_-]{24}$/;
  let sessionChannel;
  function announceChange() {
    // Notify other tabs without sending any identifying data or credentials.
    sessionChannel?.postMessage('changed');
  }

  function authError(error, registration, legacy) {
    if (error.status===429) return 'Too many attempts. Try again later.';
    if (error.status===409) return 'Username taken. Try another.';
    if (error.status===422) return registration ? 'Check your username, password and invite code.' : 'Incorrect username or password.';
    if ([400,401,403,404,410].includes(error.status)) {
      if (legacy) return 'Invalid or expired token.';
      return registration ? 'Invite code invalid, used or expired. Contact your teacher.' : 'Incorrect username or password.';
    }
    return 'Unable to connect. Try again later.';
  }

  async function mount(enterWorkspace, authenticateToken, changed) {
    const form=el('student-login'), submit=el('account-submit'), error=el('login-error');
    const name=el('username'), password=el('password'), invite=el('invite'), token=el('credential');
    const registration=el('register-tab'), legacy=el('legacy-access');
    const hash=new URLSearchParams(location.hash.slice(1));
    const invited=hash.has('invite');
    const reason=new URLSearchParams(location.search).get('session');
    if ('BroadcastChannel' in window) {
      sessionChannel=new BroadcastChannel('cs-schools-login');
      sessionChannel.onmessage=event=>{ if (event.data==='changed') changed(); };
    }
    window.addEventListener('pageshow',event=>{ if (event.persisted) changed(); });
    if (invited) {
      history.replaceState(null,'',location.pathname+location.search);
      invite.value=hash.get('invite');
      registration.checked=true;
    }
    const accountOnly=new URLSearchParams(location.search).get('login')==='1';
    legacy.open=!accountOnly;
    let busy=false;
    function caption() {
      submit.querySelector('span').textContent=busy ? 'Signing in…' : registration.checked ? 'Create account'
        : token.value.trim() ? 'Use token' : 'Sign in';
    }
    function mode() {
      const register=registration.checked;
      el('login-title').textContent=register ? 'Create student account' : 'Student sign-in';
      password.autocomplete=register ? 'new-password' : 'current-password';
      name.placeholder=register ? 'Choose a username' : 'Enter your username';
      password.placeholder=register ? 'Choose a password' : 'Enter your password';
      el('invite-field').hidden=invite.disabled=!register;
      el('username-help').hidden=el('password-help').hidden=!register;
      legacy.hidden=token.disabled=register||accountOnly;
      if (register) token.value='';
      error.textContent='';
      caption();
    }
    function warn(target,message) {
      error.textContent=message;
      target.focus();
    }
    function lock(active) {
      busy=active;
      form.inert=submit.disabled=active;
      form.setAttribute('aria-busy',String(active));
      caption();
    }
    function clear() {
      password.value=invite.value=token.value=name.value='';
    }
    async function openWorkspace(who) {
      clear();
      try { await enterWorkspace(who); }
      catch {
        if (!form.hidden) {
          lock(false);
          error.textContent='Signed in, but the workspace did not load. Please try again.';
          return;
        }
        // Workspace setup already hid the form and may have registered
        // account-specific listeners. Start fresh instead of mounting twice.
        if (document.body.hidden) return;
        const dialog=document.createElement('dialog');
        dialog.id='workspace-retry';
        dialog.setAttribute('aria-labelledby','workspace-retry-title');
        const title=document.createElement('h2');
        title.id='workspace-retry-title';
        title.textContent='Your workspace didn’t open';
        const note=document.createElement('p');
        note.textContent='Sign-in succeeded. Check your connection and reload to try again.';
        const dismiss=document.createElement('button');
        dismiss.type='button';
        dismiss.className='btn btn-light';
        dismiss.textContent='Close';
        dismiss.onclick=()=>dialog.close();
        const retry=document.createElement('button');
        retry.type='button';
        retry.className='btn btn-primary';
        retry.textContent='Reload';
        retry.onclick=()=>location.reload();
        dialog.append(title,note,retry,dismiss);
        document.body.append(dialog);
        dialog.showModal();
      }
    }
    form.querySelector('.account-tabs').addEventListener('change',()=>{
      password.value='';
      mode();
    });
    token.addEventListener('input',caption);
    legacy.addEventListener('toggle',()=>{
      if (!legacy.open) { token.value=''; caption(); }
    });
    form.addEventListener('keydown',e=>{if(e.key==='Enter'&&(e.isComposing||e.keyCode===229))e.preventDefault();});
    form.addEventListener('submit',async event=>{
      event.preventDefault();
      if (busy) return;
      const register=registration.checked;
      const access=register||accountOnly ? '' : token.value.normalize('NFKC').trim();
      const username=name.value.normalize('NFKC').trim(), secret=password.value;
      const inviteCode=invite.value.normalize('NFKC').trim();
      if (access && (username || secret)) return warn(token,'Clear your username and password to use a token.');
      if (!access) {
        if (register && !inviteRule.test(inviteCode)) return warn(invite,'Enter the 24-character code from your teacher.');
        if (!usernameRule.test(username)) return warn(name,'Use 3–32 characters, starting with a letter or digit. Dots, underscores and hyphens are allowed.');
        if (!secret) return warn(password,'Enter your password.');
        if (register && (!secret.trim() || Array.from(secret).length<10 || Array.from(secret).length>128 ||
            username.toLowerCase()===secret.toLowerCase())) {
          return warn(password,'Use 10–128 characters and a password different from your username.');
        }
      }
      lock(true);
      error.textContent='';
      let who;
      try {
        who=access ? await authenticateToken(access) : await api('/v1/auth/'+(register?'register':'login'),'POST',
          register ? {username,password:secret,invite:inviteCode} : {username,password:secret});
      } catch (err) {
        lock(false);
        password.value='';
        warn(access ? token : password,authError(err,register,!!access));
        return;
      }
      if (!access) {
        const issuedTag=who&&typeof who==='object'?who.session_tag:undefined;
        password.value=invite.value='';
        announceChange();
        try {
          // A successful registration consumes the invitation. Check that the browser
          // retained its HttpOnly cookie before loading any account-specific data.
          who=await api('/v1/session');
          if (who.role!=='student'||!issuedTag||issuedTag!==who.session_tag) {
            throw Object.assign(new Error(),{sessionChanged:true});
          }
        } catch (err) {
          lock(false);
          el('login-tab').checked=true;
          mode();
          const reason=err.sessionChanged ? 'The account changed in another tab. Sign in again.'
            : err.status===429 ? 'Too many requests. Please wait a moment and try again.'
            : err.status===401 ? 'Allow cookies and sign in again.' : 'Class unavailable. Try again later.';
          warn(password,(register ? 'Account created. ' : '')+reason);
          return;
        }
      }
      await openWorkspace(who);
    });
    mode();
    if (invited) {
      if (!inviteRule.test(invite.value)) warn(invite,'Incomplete invitation link. Check the code with your teacher.');
      else name.focus();
      return;
    }
    if (reason==='changed' || reason==='expired') {
      history.replaceState(null,'','/?login=1');
      clear();
      error.textContent=(reason==='expired' ? 'Session expired. ' : 'Signed out or switched accounts in another tab. ')+
        'Drafts cleared for privacy. Sign in again.';
      return;
    }
    // The browser holds the session cookie. Never save a password or a bearer in Web Storage.
    lock(true);
    let who;
    try { who=await api('/v1/session'); }
    catch (err) {
      if (![401,403].includes(err.status)) error.textContent=authError(err,false,false);
    }
    if (who) await openWorkspace(who);
    else lock(false);
  }

  function invitation(container, result, trigger) {
    const url=new URL('/?login=1',location.origin);
    url.hash=new URLSearchParams({invite:result.invite}).toString();
    const panel=text(container,'div','');
    panel.className='account-invite';
    const meta=text(panel,'div','');
    meta.className='invite-meta';
    text(meta,'strong','Share only with this student');
    const expiry=new Date(result.expires_at);
    const expiryTime=text(meta,'time',Number.isNaN(expiry.getTime())?'Expiry unavailable':
      'Expires '+expiry.toLocaleString('en-GB',{dateStyle:'short',timeStyle:'short',timeZone:'Asia/Shanghai'})+' (Shanghai)');
    if(!Number.isNaN(expiry.getTime()))expiryTime.dateTime=expiry.toISOString();
    const status=text(panel,'p','');
    status.setAttribute('role','status');
    function share(title,value) {
      const line=document.createElement('div');
      line.className='invite-share';
      panel.insertBefore(line,status);
      const input=text(line,'input','');
      input.className='form-control';
      input.readOnly=true;
      input.value=value;
      input.setAttribute('aria-label',title);
      input.addEventListener('focus',()=>input.select());
      const copy=text(line,'button','Copy '+title.toLowerCase());
      copy.type='button';
      copy.className='btn btn-sm btn-outline-primary';
      copy.addEventListener('click',async()=>{
        try {
          await navigator.clipboard.writeText(value);
          status.textContent=title+' copied.';
        } catch {
          input.focus();
          input.select();
          status.textContent=title+' selected. Copy it manually.';
        }
      });
    }
    share('Invite code',result.invite);
    if (['localhost','127.0.0.1','[::1]'].includes(url.hostname)) {
      share('Sign-up link',url.href);
      text(panel,'small','This link works on this device only. On another device enter the code on the school login page.');
    } else {
      text(panel,'small','Send the code privately. Students must use the school student URL. Keep the teacher URL private.');
    }
    const close=text(meta,'button','Close');
    close.type='button';
    close.addEventListener('click',()=>{panel.remove();trigger?.focus({preventScroll:true});});
  }

  function inviteControls(container,row) {
    const command=text(container,'button',row.registered ? 'Reset account' : 'Create invite');
    command.type='button';
    command.className='btn btn-sm btn-outline-primary invite-action';
    const notice=text(container,'p','');
    notice.className='invite-error';
    notice.setAttribute('role','status');
    let registered=!!row.registered, issued=false;
    command.addEventListener('click',async()=>{
      if (command.disabled) return;
      if (registered && !window.confirm('Reset the account for '+row.name+'? This revokes all sessions and the old password. The student will need a new invite.')) return;
      if (issued && !window.confirm('Generating another invite will invalidate the previous one. Continue?')) return;
      command.disabled=true;
      notice.textContent='';
      try {
        const result=await api('/v1/teacher/invites','POST',{view:row.view,reset:registered});
        if (!inviteRule.test(result.invite)) throw Error();
        container.querySelector('.account-invite')?.remove();
        invitation(container,result,command);
        const nameBox=container.closest('.rv-person')?.querySelector('.roster-name');
        const status=nameBox?.querySelector('small');
        if (status) {
          status.textContent='Invited · Not registered';
          nameBox.querySelectorAll('small:not(:first-of-type)').forEach(x=>x.remove());
        }
        registered=false;
        issued=true;
        command.textContent='Renew invite';
      } catch (err) {
        notice.textContent=err.status===409 ? 'Account status changed. Reopen the class list.' : 'Could not create invite. Check permissions or try again.';
      } finally {
        command.disabled=false;
        if (document.activeElement===document.body&&command.isConnected)
          command.focus({preventScroll:true});
      }
    });
  }
  return {mount,inviteControls,announceChange};
})();
