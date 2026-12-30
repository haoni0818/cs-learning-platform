'use strict';
(async()=>{
 const form=document.getElementById('login-form'),panel=document.getElementById('login-panel'),logout=document.getElementById('logout');
 try{
  const session=await api('/api/session');panel.hidden=session.authenticated;logout.hidden=!session.authenticated;
  if(session.authenticated)document.getElementById('account-status').textContent=`${session.account.username} · ${session.account.class_id}`;
  else document.getElementById('heading').textContent='Sign in';
 }catch(e){panel.hidden=false;notice(e.message);}
 form.addEventListener('submit',async e=>{e.preventDefault();const button=form.querySelector('button');button.disabled=true;try{await api('/api/login',{username:form.elements.username.value,password:form.elements.password.value});location.reload();}catch(e){notice(e.message);form.elements.password.value='';}finally{button.disabled=false;}});
 logout.addEventListener('click',async()=>{logout.disabled=true;try{await flushDrafts();}catch(e){if(!window.confirm('Some drafts may be unsaved. Sign out anyway?')){logout.disabled=false;return;}}try{await api('/api/logout',{});resetVoice();location.reload();}catch(e){notice(e.message);logout.disabled=false;}});
})();
