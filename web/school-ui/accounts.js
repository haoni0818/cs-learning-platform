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
    if (error.status===429) return '尝试次数较多，请稍后再试。';
    if (error.status===409) return '该账号已被使用，请换一个账号。';
    if (error.status===422) return registration ? '请核对账号、密码和邀请码的格式。' : '账号或密码有误，请重新输入。';
    if ([400,401,403,404,410].includes(error.status)) {
      if (legacy) return '令牌无效或已过期，请检查后重试。';
      return registration ? '邀请码无效、已使用或已过期，请联系教师。' : '账号或密码有误，请重新输入。';
    }
    return '暂时无法连接学习平台，请稍后重试。';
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
      submit.querySelector('span').textContent=busy ? '正在进入…' : registration.checked ? '注册并进入'
        : token.value.trim() ? '使用令牌进入' : '登录';
    }
    function mode() {
      const register=registration.checked;
      el('login-title').textContent=register ? '创建学生账号' : '学生登录';
      password.autocomplete=register ? 'new-password' : 'current-password';
      name.placeholder=register ? '设置登录账号' : '输入账号';
      password.placeholder=register ? '设置登录密码' : '输入密码';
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
    form.querySelector('.account-tabs').addEventListener('change',()=>{
      password.value='';
      mode();
    });
    token.addEventListener('input',caption);
    legacy.addEventListener('toggle',()=>{
      if (!legacy.open) { token.value=''; caption(); }
    });
    form.addEventListener('submit',async event=>{
      event.preventDefault();
      if (busy) return;
      const register=registration.checked;
      const access=register||accountOnly ? '' : token.value.trim();
      const username=name.value.trim(), secret=password.value;
      if (access && (username || secret)) return warn(token,'请选择一种方式，使用令牌时请先清空账号和密码。');
      if (!access) {
        if (register && !inviteRule.test(invite.value.trim())) return warn(invite,'请输入教师发放的 24 位邀请码。');
        if (!usernameRule.test(username)) return warn(name,'账号须为 3–32 位英文、数字或 . _ -，首位须为英文或数字。');
        if (!secret) return warn(password,'请输入密码。');
        if (register && (!secret.trim() || Array.from(secret).length<10 || Array.from(secret).length>128 ||
            username.toLowerCase()===secret.toLowerCase())) {
          return warn(password,'密码须为 10–128 个字符，且不能与账号相同。');
        }
      }
      lock(true);
      error.textContent='';
      let who;
      try {
        who=access ? await authenticateToken(access) : await api('/v1/auth/'+(register?'register':'login'),'POST',
          register ? {username,password:secret,invite:invite.value.trim()} : {username,password:secret});
      } catch (err) {
        lock(false);
        password.value='';
        warn(access ? token : password,authError(err,register,!!access));
        return;
      }
      if (!access) {
        password.value=invite.value='';
        announceChange();
        try {
          // A successful registration consumes the invitation. Check that the browser
          // retained its HttpOnly cookie before loading any account-specific data.
          who=await api('/v1/session');
          if (who.role!=='student') throw Error();
        } catch (err) {
          lock(false);
          el('login-tab').checked=true;
          mode();
          const reason=err.status===429 ? '当前在线席位已满，请稍后登录。'
            : err.status===401 ? '请允许本站使用 Cookie 后重新登录。' : '暂时无法进入课堂，请稍后登录。';
          warn(password,(register ? '注册成功。' : '')+reason);
          return;
        }
      }
      clear();
      await enterWorkspace(who);
    });
    mode();
    if (invited) {
      if (!inviteRule.test(invite.value)) warn(invite,'邀请链接不完整，请向教师核对邀请码。');
      else name.focus();
      return;
    }
    if (reason==='changed' || reason==='expired') {
      history.replaceState(null,'','/?login=1');
      clear();
      error.textContent=(reason==='expired' ? '登录已失效。' : '其他标签页已更换账号或退出。')+
        '为保护隐私，本页草稿已清除，请重新登录。';
      return;
    }
    // The browser holds the session cookie. Never save a password or a bearer in Web Storage.
    lock(true);
    let who;
    try { who=await api('/v1/session'); }
    catch (err) {
      if (![401,403].includes(err.status)) error.textContent=authError(err,false,false);
    }
    if (who) { clear(); await enterWorkspace(who); }
    else lock(false);
  }

  function invitation(container, result) {
    const url=new URL('/?login=1',location.origin);
    url.hash=new URLSearchParams({invite:result.invite}).toString();
    const panel=text(container,'div','');
    panel.className='account-invite';
    const meta=text(panel,'div','');
    meta.className='invite-meta';
    text(meta,'strong','仅发给对应学生');
    const expiry=new Date(result.expires_at);
    text(meta,'time',expiry.toLocaleString('zh-CN',{dateStyle:'short',timeStyle:'short'})+' 前有效');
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
      const copy=text(line,'button','复制'+title);
      copy.type='button';
      copy.className='btn btn-sm btn-outline-primary';
      copy.addEventListener('click',async()=>{
        try {
          await navigator.clipboard.writeText(value);
          status.textContent=title+'已复制。';
        } catch {
          input.focus();
          input.select();
          status.textContent='已选中'+title+'，请手动复制。';
        }
      });
    }
    share('邀请码',result.invite);
    if (['localhost','127.0.0.1','[::1]'].includes(url.hostname)) {
      share('注册链接',url.href);
      text(panel,'small','此链接仅适用于本机。其他设备请在学校提供的登录页输入邀请码。');
    } else {
      text(panel,'small','请单独发送邀请码，学生在学校指定的学生登录页注册。请勿转发教师端网址。');
    }
    const close=text(meta,'button','收起');
    close.type='button';
    close.addEventListener('click',()=>panel.remove());
  }

  function inviteControls(container,row) {
    const command=text(container,'button',row.registered ? '重置账号' : '生成邀请码');
    command.type='button';
    command.className='btn btn-sm btn-outline-primary invite-action';
    const notice=text(container,'p','');
    notice.className='invite-error';
    notice.setAttribute('role','status');
    let registered=!!row.registered, issued=false;
    command.addEventListener('click',async()=>{
      if (command.disabled) return;
      if (registered && !window.confirm('确认重置 '+row.name+' 的账号？原密码和所有已登录会话将立即失效，学生需要使用新邀请码重新注册。')) return;
      if (issued && !window.confirm('重新生成后，上一份邀请将失效。确定继续？')) return;
      command.disabled=true;
      notice.textContent='';
      try {
        const result=await api('/v1/teacher/invites','POST',{view:row.view,reset:registered});
        if (!inviteRule.test(result.invite)) throw Error();
        container.querySelector('.account-invite')?.remove();
        invitation(container,result);
        const nameBox=container.closest('.rv-person')?.querySelector('.roster-name');
        const status=nameBox?.querySelector('small');
        if (status) {
          status.textContent='已邀请 · 待注册';
          nameBox.querySelectorAll('small:not(:first-of-type)').forEach(x=>x.remove());
        }
        registered=false;
        issued=true;
        command.textContent='重新生成邀请码';
      } catch (err) {
        notice.textContent=err.status===409 ? '账号状态有变化，请重新打开班级列表。' : '未能生成邀请，请核对权限或稍后重试。';
      } finally {
        command.disabled=false;
      }
    });
  }
  return {mount,inviteControls,announceChange};
})();
