'use strict';
(async()=>{
 const form=document.getElementById('login-form'),panel=document.getElementById('login-panel'),logout=document.getElementById('logout');
 try{
  const session=await api('/api/session');panel.hidden=session.authenticated;logout.hidden=!session.authenticated;
  if(session.authenticated)document.getElementById('account-status').textContent=`${session.account.username} · ${session.account.class_id}`;
  else document.getElementById('heading').textContent='Sign in';
 }catch(e){panel.hidden=false;notice(e.message);}
 let loginBusy=false;
 form.addEventListener('keydown',e=>{if(e.key==='Enter'&&(e.isComposing||e.keyCode===229))e.preventDefault();});
 form.addEventListener('submit',async e=>{e.preventDefault();if(loginBusy)return;loginBusy=true;const button=form.querySelector('button');const hadFocus=form.contains(document.activeElement);button.disabled=true;try{await api('/api/login',{username:form.elements.username.value,password:form.elements.password.value});location.reload();}catch(e){notice(e.message);form.elements.password.value='';loginBusy=false;button.disabled=false;if(hadFocus&&document.activeElement===document.body)form.elements.password.focus({preventScroll:true});}});
 logout.addEventListener('click',async()=>{logout.disabled=true;try{await flushDrafts();}catch(e){if(!window.confirm('Some drafts may be unsaved. Sign out anyway?')){logout.disabled=false;if(document.activeElement===document.body)logout.focus({preventScroll:true});return;}}try{await api('/api/logout',{});resetVoice();location.reload();}catch(e){notice(e.message);logout.disabled=false;if(document.activeElement===document.body)logout.focus({preventScroll:true});}});
})();
