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
  const fmt=new Intl.DateTimeFormat('en-GB',{month:'short',day:'numeric',hour:'2-digit',minute:'2-digit',timeZone:'Asia/Shanghai'});
  function shelf(parent,data,actions){
    const root=parent.querySelector('.cs-root');
    const area=node(root,'section','df-shelf');
    root.querySelector('.cs-top').after(area);
    const head=box(area,'df-head');
    icon(head,'folder');node(head,'h2','','My drafts');
    if(!data||!Array.isArray(data.items)){
      node(head,'span','df-fine','Could not load drafts. Retrying soon.');
      return;
    }
    const items=data.items.filter(d=>d&&typeof d==='object');
    node(head,'b','df-total',items.length+' / '+(Number.isFinite(data.limit)?data.limit:items.length));
    const privacy=node(head,'span','df-fine');icon(privacy,'lock');
    privacy.append(items.length?'Private':'Save an unfinished card here. Only you can see it.');
    if(!items.length)return;
    const list=box(area,'df-list');
    for(const d of items){
      const slot=node(list,'article','df-item');slot.dataset.draft=d.id;
      const info=box(slot,'df-info');
      node(info,'strong','',(typeof d.title==='string'?d.title.trim():'')||'Untitled card');
      node(info,'small','',(d.parent_id?'Revision · ':'')+window.CardStudio.label(d.topic)+' · '+(Number.isNaN(Date.parse(d.updated_at))?'—':fmt.format(new Date(d.updated_at))));
      const row=box(slot,'df-row');
      const url=base+'/'+encodeURIComponent(d.id);
      async function run(fn){
        if(!actions.active()||slot.getAttribute('aria-busy')==='true')return;
        slot.setAttribute('aria-busy','true');
        try{await fn();}
        catch(e){
          if(!slot.isConnected||!actions.active())return;
          actions.message(!e.message||e.message.includes('object Object')?
            'Check your connection and try again.':e.message);normal();
        }finally{
          slot.removeAttribute('aria-busy');
          if(slot.isConnected&&actions.active())actions.refresh();
        }
      }
      function normal(){
        row.replaceChildren();
        button(row,'df-resume','Resume',()=>run(async()=>{
          const latest=await api(url);
          if(slot.isConnected&&actions.active())actions.resume(latest);
        }),'pencil');
        const remove=button(row,'df-delete','Delete',()=>{
          if(slot.getAttribute('aria-busy')==='true')return;
          row.replaceChildren();
          const back=button(row,'df-back','Cancel',()=>{normal();row.querySelector('.df-delete').focus();});
          button(row,'df-confirm','Delete draft',()=>run(async()=>{
            await api(url+'?'+new URLSearchParams({revision:d.revision}),'DELETE');
            if(!slot.isConnected||!actions.active())return;
            normal();actions.message('Draft deleted');
          }));
          back.focus();
        });
        remove.setAttribute('aria-label','Delete this draft');
      }
      normal();
    }
  }

  function guide(target,topic){
    const help=node(target,'details','df-guide');
    const summary=node(help,'summary');icon(summary,'bulb');summary.append('View examples on this topic');
    const read=box(help,'df-example');
    let items,index=0,loading=false;
    function paint(){
      read.replaceChildren();
      const data=items[index];
      node(read,'small','','Example · '+(index+1)+' / '+items.length);
      node(read,'strong','df-front',data.front);
      node(read,'p','df-backtext',data.back);
      const actions=box(read,'df-sample-actions');
      node(actions,'small','','Change one detail and explain why it matters.');
      button(actions,'co-link','Another',()=>{
        index=(index+1)%items.length;paint();read.querySelector('button').focus({preventScroll:true});
      },'refresh');
    }
    help.ontoggle=async()=>{
      if(!help.open||loading||items)return;
      loading=true;read.textContent='Loading example…';
      try{
        const set=await api(base+'/examples?'+new URLSearchParams({topic}));
        if(!help.isConnected||set?.topic!==topic)return;
        const usable=Array.isArray(set.items)?set.items.filter(
          item=>item&&typeof item.front==='string'&&typeof item.back==='string'):[];
        if(!usable.length){read.textContent='No example for this topic yet. Close and reopen to try again.';return;}
        items=usable;paint();
      }catch{read.textContent='Example unavailable. Close and reopen to try again.';}
      finally{loading=false;}
    };
  }
  const normalize=s=>s.normalize('NFKC').toLowerCase().replace(/\s/g,'');
  function editor({dialog,form,title,body,agree,submit,preview,draft,current,warn,origin,coach}){
    let id=draft?.id||crypto.randomUUID(),revision=draft?.revision||0,topic;
    let original=null,dirty=false,busy=false,active=false,conflict=false,copyId;
    const checks=box(preview,'df-checks');
    const head=box(checks,'df-check-head');
    node(head,'strong','','Check your card');
    const count=node(head,'small','');
    const steps=box(checks,'df-steps');
    const tips=node(checks,'p','df-tips');
    const status=node(form,'small','df-status');status.setAttribute('role','status');
    const actions=box(form,'df-actions');
    const save=button(actions,'df-save','Save draft',()=>persist(false),'device-floppy');
    actions.append(submit);
    const copy=button(form,'df-copy','Save a copy',()=>persist(true),'copy');copy.hidden=true;
    const exit=box(dialog,'df-exit');exit.hidden=true;
    dialog.querySelector('.co-line').after(exit);
    node(exit,'strong','','Unsaved changes');
    node(exit,'p','','Closing will discard these edits. Your last saved version will stay.');
    const choices=box(exit,'df-row');
    const back=button(choices,'df-back','Keep editing',()=>{exit.hidden=true;title.focus();});
    button(choices,'df-discard','Discard and close',()=>dialog.close());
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
      const parts=[[one,'One question'],[different,'Separate answer'],[reason,'Reason or example']];
      for(const [ok,label] of parts){
        const item=node(steps,'span',ok?'df-done':'');icon(item,ok?'circle-check':'circle-dashed');item.append(label);
      }
      count.textContent=parts.filter(v=>v[0]).length+' / 3';
      tips.textContent=!front?'Include the information needed to answer your question.':
        !one?'Try two cards with one question each.':
        !answer?'Give the answer, then show a step or an example.':
        !different?'Both sides are identical. Explain the answer in your own words.':
        !reason?'Add a reason or a calculation.':
        'Try the front alone. Check the details, units and answer.';
    }
    function update(){
      // Track unsaved text even while the editor is inactive (topics failed
      // to load): closing must still warn instead of silently discarding.
      if(original===null)original=key();
      dirty=key()!==original&&!!(revision||title.value.trim()||body.value.trim());
      if(!active)return;
      const empty=!title.value.trim()&&!body.value.trim();
      save.disabled=busy||empty||conflict||!!(revision&&!dirty);
      copy.hidden=!conflict;copy.disabled=busy||empty;
      status.hidden=actions.hidden=false;
      if(!conflict)feedback(dirty?'Unsaved · Private':revision?'Saved · Private':'Save either side now and finish in the studio.');
      assess();gate();
    }
    function input(){
      if(!active&&!current())return;
      agree.checked=false;warn.textContent='';exit.hidden=true;update();
    }
    title.addEventListener('input',input);body.addEventListener('input',input);
    function interrupted(e){
      if((e.status===409&&e.message.includes('Save copy'))||e.status===404){
        conflict=true;copy.hidden=false;copy.disabled=false;save.disabled=true;gate();
      }
      feedback(!e.message||e.message.includes('object Object')?
        'Save not confirmed. Please retry.':e.message,true);
    }
    async function persist(newCopy){
      if(!active||busy||!current())return;
      // A lost response must not create a second copy on retry.
      if(newCopy&&!copyId)copyId=crypto.randomUUID();
      const next=newCopy?copyId:id;
      const payload={...value(),revision:newCopy?0:revision};
      if(origin)payload.parent_id=origin.id;
      const enabled=[...form.elements].filter(n=>!n.disabled);
      const focusOrigin=form.contains(document.activeElement)?document.activeElement:null;
      enabled.forEach(n=>n.disabled=true);busy=true;exit.hidden=true;
      warn.textContent='';feedback('Saving…');
      let failure;
      try{
        const result=await api(base+'/'+encodeURIComponent(next),'PUT',payload);
        if(!form.isConnected||!dialog.open)return;
        if(!result||typeof result.id!=='string'||!result.id||!Number.isInteger(result.revision)||result.revision<0)
          throw new Error('Save not confirmed. Please retry.');
        id=result.id;revision=result.revision;copyId=null;
        original=key();conflict=false;agree.checked=false;
      }catch(e){failure=e;if(newCopy&&e.status===409)copyId=null;}
      finally{
        busy=false;
        if(form.isConnected&&dialog.open){
          enabled.forEach(n=>n.disabled=false);update();
          if(failure)interrupted(failure);
          // Saving disables the whole form, and a saved draft disables Save
          // itself: land back on the origin or the next usable control.
          if(focusOrigin&&document.activeElement===document.body){
            const target=[focusOrigin,copy,submit,title].find(n=>n.isConnected&&!n.disabled&&!n.hidden);
            target?.focus({preventScroll:true});
          }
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
        topic=t?.topic||null;
        target.querySelector('.df-guide')?.remove();
        if(topic)guide(target,topic);
        input();
      },
      toggle(ready){
        active=ready;
        if(original===null)original=key();
        status.hidden=!ready;save.hidden=!ready;
        copy.hidden=!ready||!conflict;
        if(ready)update();
      },
      pause(){active=false;exit.hidden=true;},
      canSubmit(){
        if(busy||!active||!topic)return false;
        if(!complete()){warn.textContent='Write a question and a different answer.';return false;}
        if(conflict){warn.textContent='This draft has changed. Save a copy first.';return false;}
        return true;
      },
      saved:()=>revision?{id,revision}:null,
      failed(e){if(active){update();interrupted(e);}}
    };
  }
  return {shelf,editor};
})();
