'use strict';
// Keep authentication, database access and verified authorship in the host.
// The frame receives only the display fields for the currently signed-in class.
window.ClassGarden=(()=>{
  let api,course,student,view,modal,frame,reading,launch,pending=false;
  const preview=()=>window.ClassCloud?.previewStudent;
  const me=()=>view?.profiles.find(p=>p.id===api?.uid);
  const avatar=(id,size)=>window.ClassProfile.avatar(id||'fern',size);
  function render(){
    const own=me();
    if(!launch||!api)return;
    const name=own?.nickname||'My profile';
    const heading=document.querySelector('#student-account .student-nickname');
    if(heading)heading.textContent=name;
    const label=document.createElement('span');
    label.textContent=name;
    launch.classList.add('class-badge');
    launch.replaceChildren(avatar(own?.avatar,28),label);
    launch.setAttribute('aria-label','Student account · '+name);
  }
  function refresh(){
    if(!reading)reading=api.read().then(data=>{
      view=data;render();return data;
    }).finally(()=>{reading=null;});
    return reading;
  }
  async function edit(){
    if(!api||pending||document.querySelector('.class-profile[open]'))return;
    pending=true;
    try{
      await refresh();
      if(!document.querySelector('#student-account')?.isConnected)return;
      const profile=me()||{};
      const panel=window.ClassProfile.open({course:course.toUpperCase(),profile,async save(data){
        try{
          view=await api.save(data);
          render();
        }catch(e){
          if(e.code==='conflict')throw Error('Your profile changed on another device. Close and reopen it to see the latest version.');
          throw Error('Profile not saved. Check your connection and try again.');
        }
      }});
      panel.addEventListener('close',()=>launch?.focus(),{once:true});
    }catch{
      window.alert('Could not open your profile. Check your connection and try again.');
    }finally{pending=false;}
  }
  function open(){
    if(modal?.open)return;
    modal=document.createElement('dialog');
    modal.className='park-screen';
    modal.setAttribute('aria-label','Class park');
    frame=document.createElement('iframe');
    frame.title='Class park';
    frame.src='./park-sample.html?example=1&room=1';
    const quit=document.createElement('button');
    quit.type='button';quit.className='park-exit';quit.textContent='Back to learning';
    quit.onclick=()=>modal.close();
    modal.append(quit,frame);document.body.append(modal);
    const close=()=>modal.close();
    window.addEventListener('hashchange',close);
    modal.onclose=()=>{
      window.removeEventListener('hashchange',close);
      modal.remove();frame=modal=null;
    };
    modal.showModal();
  }
  function connect(source){
    if(!modal?.open||source!==frame?.contentWindow)return null;
    const current=()=>modal?.open&&source===frame?.contentWindow;
    const people=data=>{
      if(!current())throw Error('Closed');
      const rows=data.profiles.map(({id,nickname,avatar,object,verified})=>({
        self:id===api.uid,nickname,avatar,object,verified
      }));
      if(!rows.some(p=>p.self))rows.unshift({self:true,nickname:'',avatar:'fern',object:''});
      return rows;
    };
    return {
      course,preview:!api,avatar,
      close(){if(current())modal.close();},
      async read(){return people(await refresh());},
      async place(object){
        if(!api||!current())throw Error('Closed');
        view=await api.place(object);
        return people(view);
      }
    };
  }
  function mount(){
    const link=document.querySelector('nav a[href*="park-sample.html"]');
    student=!!window.ClassCloud?.code;
    course=window.ClassCloud?.g12?'g12':'g11';
    if(student){
      launch=document.getElementById('profile');
      if(!preview()&&typeof window.ClassCloud.garden==='function'){
        api=window.ClassCloud.garden();
        render();refresh().catch(()=>{});
      }
      if(!link)return;
      link.href='./#class-park';
      link.onclick=e=>{if(!e.ctrlKey&&!e.metaKey&&!e.shiftKey){e.preventDefault();open();}};
    }
    if(link&&location.hash==='#class-park'){
      history.replaceState(history.state,'',location.pathname+location.search+'#today');
      if(student)open();
      else location.replace(link.href);
    }
  }
  function credit(handle){
    if(!api||!handle)return null;
    const entries=view?.profiles.filter(p=>p.verified&&p.verified.toLowerCase()===handle.toLowerCase())||[];
    return entries.length===1?entries[0]:null;
  }
  return {mount,edit,connect,credit};
})();
