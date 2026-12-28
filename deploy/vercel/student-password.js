'use strict';

// The offer follows a successful password login. A later change always asks
// for the current password again, even if this tab still has a valid session.
window.StudentPassword=(()=>{
  const cloud=window.ClassCloud;
  function add(host,tag,cls,text){
    const el=document.createElement(tag);el.className=cls;
    if(text)el.textContent=text;
    host.append(el);return el;
  }
  function edit(samePassword){
    const first=typeof samePassword==='function';
    if(document.querySelector('.student-password-panel[open]'))return;
    return new Promise(resolve=>{
      const panel=add(document.body,'dialog','student-password-panel');
      panel.setAttribute('aria-labelledby','student-password-heading');
      const content=add(panel,'div','password-content');
      const title=add(content,'h2','',first?'Set your password':'Change password');
      title.id='student-password-heading';
      const intro=add(content,'p','',first?'Keep your student code. Choose a password with at least 8 characters.':
        'Use at least 8 characters for your new password.');
      intro.id='password-requirements';
      const form=add(content,'form','password-form');
      form.method='dialog';form.noValidate=true;
      const username=add(form,'input','');username.autocomplete='username';
      username.value=cloud.code;username.readOnly=true;username.hidden=true;
      function field(label,id,auto){
        const box=add(form,'label','student-label',label);
        const el=add(box,'input','student-input');
        el.id=id;el.type='password';el.autocomplete=auto;
        el.required=true;el.spellcheck=false;el.autocapitalize='off';el.maxLength=auto==='new-password'?128:4096;
        return el;
      }
      const current=first?null:field('Current password','password-now','current-password');
      const next=field('New password','password-next','new-password');
      next.setAttribute('aria-describedby',intro.id);
      const again=field('Confirm new password','password-repeat','new-password');
      const status=add(form,'div','student-login-error');status.setAttribute('role','alert');
      const submit=add(form,'button','primary',first?'Set password':'Save changes');submit.type='submit';
      const cancel=add(form,'button','exit password-later',first?'Not now':'Cancel');cancel.type='button';
      const fields=[current,next,again].filter(Boolean);
      let pending=false;
      function clear(){for(const f of fields)f.value='';}
      function finish(saved){
        clear();panel.close();panel.remove();resolve(saved);
      }
      function error(el,message){
        status.textContent=message;el.focus();el.select();
      }
      cancel.onclick=()=>{if(!pending)finish(false);};
      panel.oncancel=e=>{e.preventDefault();if(!pending)finish(false);};
      form.onsubmit=async e=>{
        e.preventDefault();if(pending)return;
        if(current&&!current.value)return error(current,'Enter your current password.');
        if(Array.from(next.value).length<8||!next.value.trim())return error(next,'Choose at least 8 characters.');
        if(first?samePassword(next.value):current.value===next.value)return error(next,'Choose a different password.');
        if(next.value!==again.value)return error(again,'The new passwords do not match.');
        status.textContent='';pending=true;
        for(const el of [...fields,submit,cancel])el.disabled=true;
        const caption=submit.textContent;submit.textContent='Saving…';
        try{
          await cloud.changePassword(current?current.value:null,next.value);
        }catch(e){
          pending=false;
          for(const el of [...fields,submit,cancel])el.disabled=false;
          submit.textContent=caption;
          clear();
          error(current||next,e?.message||'Could not update your password. Sign in again and retry.');
          return;
        }
        clear();form.remove();
        title.textContent='Password changed';
        intro.textContent='Use your new password the next time you sign in.';
        const close=add(content,'button','primary',first?'Continue':'Done');
        close.type='button';close.onclick=()=>finish(true);
        panel.oncancel=e=>{e.preventDefault();finish(true);};close.focus();
      };
      panel.showModal();title.tabIndex=-1;title.focus({preventScroll:true});
    });
  }
  async function needed(){
    // An unavailable preference cannot lock students out of existing work.
    try{return await cloud.passwordPromptNeeded();}catch{return false;}
  }
  async function offer(samePassword,show){
    if(!(show??await needed())||!document.getElementById('profiles')?.open)return;
    await edit(samePassword);
    try{await cloud.dismissPasswordPrompt();}catch{}
  }
  return Object.freeze({needed,offer,change:()=>edit(null)});
})();
