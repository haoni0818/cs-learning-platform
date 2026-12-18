'use strict';
// No localStorage and no background saves. Text stays in this editor until
// the learner explicitly saves it privately or consents to moderation.
window.CardDrafts=(()=>{
  const base='/v1/community/drafts';
  function node(p,tag,c='',v){
    const e=document.createElement(tag);e.className=c;
    if(v!=null)e.textContent=v;p.append(e);return e;
  }
  const box=(p,c)=>node(p,'div',c);
  function icon(p,k){node(p,'i','ti ti-'+k).setAttribute('aria-hidden','true');}
  function button(p,c,text,fn,glyph){
    const b=node(p,'button',c);b.type='button';b.onclick=fn;
    if(glyph)icon(b,glyph);b.append(text);return b;
  }
  const fmt=new Intl.DateTimeFormat('zh-CN',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit',timeZone:'Asia/Shanghai'});
  function shelf(parent,data,actions){
    const root=parent.querySelector('.cs-root');
    const area=node(root,'section','df-shelf');
    root.querySelector('.cs-top').after(area);
    const head=box(area,'df-head');
    icon(head,'folder');node(head,'h2','','我的草稿');
    if(!data){
      node(head,'span','df-fine','暂时无法读取，稍后自动重试。');
      return;
    }
    node(head,'b','df-total',data.items.length+' / '+data.limit);
    const privacy=node(head,'span','df-fine');icon(privacy,'lock');
    privacy.append(data.items.length?'仅自己可见':'写到一半也能保存，仅自己可见');
    if(!data.items.length)return;
    const list=box(area,'df-list');
    for(const d of data.items){
      const slot=node(list,'article','df-item');
      const info=box(slot,'df-info');
      node(info,'strong','',d.title.trim()||'还没写题面');
      node(info,'small','',(d.parent_id?'修改稿 · ':'')+window.CardStudio.label(d.topic)+' · '+fmt.format(new Date(d.updated_at)));
      const row=box(slot,'df-row');
      const url=base+'/'+d.id;
      async function run(fn){
        if(!actions.active()||slot.getAttribute('aria-busy')==='true')return;
        slot.setAttribute('aria-busy','true');
        try{await fn();}
        catch(e){
          if(!slot.isConnected||!actions.active())return;
          actions.message(e.message);normal();
        }finally{
          slot.removeAttribute('aria-busy');
          if(slot.isConnected&&actions.active())actions.refresh();
        }
      }
      function normal(){
        row.replaceChildren();
        button(row,'df-resume','继续写',()=>run(async()=>{
          const latest=await api(url);
          if(slot.isConnected&&actions.active())actions.resume(latest);
        }),'pencil');
        const remove=button(row,'df-delete','删除',()=>{
          if(slot.getAttribute('aria-busy')==='true')return;
          row.replaceChildren();
          const back=button(row,'df-back','取消',()=>{normal();row.querySelector('.df-delete').focus();});
          button(row,'df-confirm','确认删除',()=>run(async()=>{
            await api(url+'?revision='+d.revision,'DELETE');
            if(!slot.isConnected||!actions.active())return;
            normal();actions.message('草稿已删除');
          }));
          back.focus();
        });
        remove.setAttribute('aria-label','删除这份草稿');
      }
      normal();
    }
  }

  function guide(target,topic){
    const help=node(target,'details','df-guide');
    const summary=node(help,'summary');icon(summary,'bulb');summary.append('看看同考点的例子');
    const read=box(help,'df-example');
    let items,index=0,loading=false;
    function paint(){
      read.replaceChildren();
      const data=items[index];
      node(read,'small','','平台示范 · '+(index+1)+' / '+items.length);
      node(read,'strong','df-front',data.front);
      node(read,'p','df-backtext',data.back);
      const actions=box(read,'df-sample-actions');
      node(actions,'small','','换一个条件，再解释理由。');
      button(actions,'co-link','换一张',()=>{
        index=(index+1)%items.length;paint();read.querySelector('button').focus({preventScroll:true});
      },'refresh');
    }
    help.ontoggle=async()=>{
      if(!help.open||loading||items)return;
      loading=true;read.textContent='正在读取例卡…';
      try{
        const set=await api(base+'/examples?'+new URLSearchParams({topic}));
        if(!help.isConnected||set.topic!==topic)return;
        items=set.items;paint();
      }catch{read.textContent='暂时无法读取示范。收起后可重新打开。';}
      finally{loading=false;}
    };
  }
  const normalize=s=>s.normalize('NFKC').toLowerCase().replace(/\s/g,'');
  function editor({dialog,form,title,body,agree,submit,preview,draft,current,warn,origin,coach}){
    let id=draft?.id||crypto.randomUUID(),revision=draft?.revision||0,topic;
    let original=null,dirty=false,busy=false,active=false,conflict=false,copyId;
    const checks=box(preview,'df-checks');
    const head=box(checks,'df-check-head');
    node(head,'strong','','出题自查');
    const count=node(head,'small','');
    const steps=box(checks,'df-steps');
    const tips=node(checks,'p','df-tips');
    const status=node(form,'small','df-status');status.setAttribute('role','status');
    const actions=box(form,'df-actions');
    const save=button(actions,'df-save','保存草稿',()=>persist(false),'device-floppy');
    actions.append(submit);
    const copy=button(form,'df-copy','另存一份',()=>persist(true),'copy');copy.hidden=true;
    const exit=box(dialog,'df-exit');exit.hidden=true;
    dialog.querySelector('.co-line').after(exit);
    node(exit,'strong','','有未保存的闪卡内容');
    node(exit,'p','','关闭会丢掉本次修改。已保存的版本不受影响。');
    const choices=box(exit,'df-row');
    const back=button(choices,'df-back','继续编辑',()=>{exit.hidden=true;title.focus();});
    button(choices,'df-discard','放弃更改并关闭',()=>dialog.close());
    const value=()=>({topic,title:title.value,body:body.value});
    const key=()=>JSON.stringify(value());
    function feedback(text,error=false){
      status.classList.toggle('df-error',error);status.textContent=text;
    }
    function complete(){
      const f=normalize(title.value),b=normalize(body.value);
      return !!(f&&b&&f!==b);
    }
    function gate(){
      if(active)submit.disabled=busy||conflict||!complete()||!agree.checked||!!coach&&!coach.changed();
    }
    agree.addEventListener('change',gate);
    function assess(){
      const front=title.value.trim(),answer=body.value.trim();
      const different=complete();
      // These are prompts for self-review, never a grading decision.
      const reason=different&&/(因为|所以|由于|因此|例如|比如|通过|导致|为了|原因|举例|这样|从而|先.+再|[=⇒→]|[0-9]\s*[×÷+*/-]\s*[0-9]|\b(because|since|therefore|so that|for example|hence|means|allows|prevents|ensures|e\.g\.)\b)/i.test(answer);
      const one=!!front&&(front.match(/[?？]/g)||[]).length<=1;
      steps.replaceChildren();
      const parts=[[one,'一个问题'],[different,'独立答案'],[reason,'理由或示例']];
      for(const [ok,label] of parts){
        const item=node(steps,'span',ok?'df-done':'');icon(item,ok?'circle-check':'circle-dashed');item.append(label);
      }
      count.textContent=parts.filter(v=>v[0]).length+' / 3';
      tips.textContent=!front?'先写清已知条件，让同学知道要求什么。':
        !one?'可以拆成两张卡，每张只问一件事。':
        !answer?'写下答案，再补一步推导或一个例子。':
        !different?'两面内容相同，请用自己的话解释答案。':
        !reason?'试着补一句“为什么”，也可以给出算式。':
        '翻到正面试答一次，核对条件、单位和结果。';
    }
    function update(){
      if(!active)return;
      if(original===null)original=key();
      dirty=key()!==original&&!!(revision||title.value.trim()||body.value.trim());
      const empty=!title.value.trim()&&!body.value.trim();
      save.disabled=busy||empty||conflict||!!(revision&&!dirty);
      copy.hidden=!conflict;copy.disabled=busy||empty;
      status.hidden=actions.hidden=false;
      if(!conflict)feedback(dirty?'尚未保存 · 只有你能看到草稿':revision?'已保存 · 仅自己可见':'可先写一面，保存后在创作室继续。');
      assess();gate();
    }
    function input(){
      if(!active)return;
      agree.checked=false;warn.textContent='';exit.hidden=true;update();
    }
    title.addEventListener('input',input);body.addEventListener('input',input);
    function interrupted(e){
      if((e.status===409&&e.message.includes('另存'))||e.status===404){
        conflict=true;copy.hidden=false;copy.disabled=false;save.disabled=true;gate();
      }
      feedback(e.message||'保存未确认，请重试。',true);
    }
    async function persist(newCopy){
      if(!active||busy||!current())return;
      // A lost response must not create a second copy on retry.
      if(newCopy&&!copyId)copyId=crypto.randomUUID();
      const next=newCopy?copyId:id;
      const payload={...value(),revision:newCopy?0:revision};
      if(origin)payload.parent_id=origin.id;
      const enabled=[...form.elements].filter(n=>!n.disabled);
      enabled.forEach(n=>n.disabled=true);busy=true;exit.hidden=true;
      warn.textContent='';feedback('正在保存…');
      let failure;
      try{
        const result=await api(base+'/'+next,'PUT',payload);
        if(!form.isConnected||!dialog.open)return;
        id=result.id;revision=result.revision;copyId=null;
        original=key();conflict=false;agree.checked=false;
      }catch(e){failure=e;if(newCopy&&e.status===409)copyId=null;}
      finally{
        busy=false;
        if(form.isConnected&&dialog.open){
          enabled.forEach(n=>n.disabled=false);update();
          if(failure)interrupted(failure);
        }
      }
    }
    function close(e){
      if(!form.isConnected)return;
      e?.preventDefault();
      if(busy||form.dataset.sending)return;
      if(!dirty){dialog.close();return;}
      exit.hidden=false;dialog.scrollTop=0;back.focus({preventScroll:true});
    }
    dialog.querySelector('.co-close').onclick=close;
    dialog.oncancel=close;
    return {
      select(t,target){
        topic=t.topic;
        target.querySelector('.df-guide')?.remove();
        guide(target,topic);
        input();
      },
      toggle(ready){
        active=ready;
        status.hidden=!ready;save.hidden=!ready;
        copy.hidden=!ready||!conflict;
        if(ready)update();
      },
      pause(){active=false;exit.hidden=true;},
      canSubmit(){
        if(busy||!active)return false;
        if(!complete()){warn.textContent='请分别写出问题和答案，两面内容应有区别。';return false;}
        if(conflict){warn.textContent='这份草稿已变化，请先另存一份。';return false;}
        return true;
      },
      saved:()=>revision?{id,revision}:null,
      failed(e){if(active){update();interrupted(e);}}
    };
  }
  return {shelf,editor};
})();
