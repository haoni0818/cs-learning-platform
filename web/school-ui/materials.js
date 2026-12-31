'use strict';

window.Materials = (() => {
  const chapters = ['Information representation','Communication','Hardware','Processor fundamentals','System software','Security, privacy and data integrity','Ethics and ownership','Databases'];
  const $ = id => document.getElementById(id);
  function add(parent, tag, value='', style='') {
    const node=document.createElement(tag);
    node.className=style;
    node.textContent=value;
    parent.append(node);
    return node;
  }
  function button(parent, label, action, style='btn btn-outline-primary') {
    const node=add(parent,'button',label,style);
    node.type='button';
    node.addEventListener('click',action);
    return node;
  }
  function options(select) {
    chapters.forEach((title,i)=>select.add(new Option((i+1)+' · '+title,i+1)));
  }
  function fileData(file) {
    if (!file) return Promise.resolve(null);
    if (!/\.pdf$/i.test(file.name) || (file.type && file.type!=='application/pdf') ||
        !file.size || file.size>6*1024*1024) throw Error('Choose a PDF up to 6 MiB.');
    return new Promise((resolve,reject)=>{
      const reader=new FileReader();
      reader.onerror=reader.onabort=()=>reject(Error('Could not read this file.'));
      reader.onload=()=>resolve(reader.result);
      reader.readAsDataURL(file.slice(0,file.size,'application/pdf'));
    });
  }

  let page, link, timer, version=0;
  function hide() {
    if (!page || page.hidden) return;
    version++;
    clearInterval(timer);
    page.hidden=true;
    link.removeAttribute('aria-current');
    window.RouteTitles?.apply();
  }
  function mount(staff) {
    if (page) return;
    const root=staff?'/v1/teacher/materials':'/v1/materials';
    const nav=$(staff?'staff-nav':'study-nav');
    let chapter=1, offset=0, selected=null, lastList='', editor=null, editing=false;
    link=button(nav,'Resources',open,'');
    link.id='materials-link';
    link.setAttribute('aria-label','Resources');
    const icon=add(link,'i','','ti ti-books');
    icon.setAttribute('aria-hidden','true');
    link.prepend(icon);
    nav.addEventListener('click',event=>{
      const target=event.target.closest('button');
      if (target && target!==link) hide();
    },true);
    page=add($('application'),'section');
    page.id='materials';
    page.hidden=true;
    const wrap=add(page,'div','','mat-wrap');
    const bar=add(wrap,'header','','mat-top');
    const heading=add(bar,'div');
    add(heading,'div','CAMBRIDGE 9618   /   PAPER 1','mat-kicker');
    add(heading,'h1','Resources');
    const notice=add(wrap,'p','','mat-message');
    notice.id='material-status';
    notice.setAttribute('role','status');
    const grid=add(wrap,'div','','mat-grid');
    const side=add(grid,'aside','','card mat-side');
    const label=add(side,'label','Browse by chapter','mat-label');
    label.htmlFor='material-filter';
    const selector=add(side,'select','','form-select');
    selector.id='material-filter';
    options(selector);
    selector.onchange=()=>{
      chapter=Number(selector.value);
      offset=0; selected=null; pagerFocus=null;
      load();
    };
    const list=add(side,'div','','mat-list');
    list.id='material-list';
    const pager=add(side,'div','','mat-actions');
    let pagerFocus=null;
    const prev=button(pager,'Previous',()=>{offset-=30;selected=null;pagerFocus='prev';load();},'btn btn-sm');
    const next=button(pager,'Next',()=>{offset+=30;selected=null;pagerFocus='next';load();},'btn btn-sm');
    const reader=add(grid,'article','','card mat-reader');
    reader.id='material-reader';
    // A focus target belongs to one replacement of the reader. A poll
    // that returns early must never leave a target for the next poll.
    const captureReaderFocus=()=>reader.contains(document.activeElement)?document.activeElement.id||null:null;
    if (staff) {
      editor=compose();
      button(bar,'New resource',()=>{
        if (editing) return;
        version++;
        editing=true;
        notice.textContent='';
        grid.hidden=true;
        editor.hidden=false;
        $('material-chapter').value=chapter;
        $('material-title').focus();
      },'btn btn-primary').id='material-new';
    }

    function open() {
      if ($('navigator').inert) return;
      window.Insights?.hide();
      for (const id of ['revision','study','staff']) $(id).hidden=true;
      for (const b of nav.querySelectorAll('button')) b.removeAttribute('aria-current');
      page.hidden=false;
      link.setAttribute('aria-current','page');
      // Resources is shown without writing a hash; set its route title.
      window.RouteTitles?.apply('materials');
      page.scrollTop=0;
      if (!editing) load();
      clearInterval(timer);
      timer=setInterval(()=>{if (!page.hidden&&!document.hidden&&!editing) load(true);},15000);
    }

    function error(err) {
      notice.textContent=err.status===404?'Resource withdrawn or missing.':
        err.status===413?'Choose a PDF up to 6 MiB.':
        err.status===429?'Too many requests. Please wait.':
        err.status===422 && err.message!=='Invalid request fields'?err.message:
        err.status===401?'Session expired. Sign in again.':'Please try again.';
    }

    let backgroundBusy=false;
    async function load(background=false,readerFocus=null) {
      if(background&&backgroundBusy)return;
      if(background)backgroundBusy=true;
      const seq=background ? version : ++version;
      if (!background) {
        if (document.activeElement!==document.body) readerFocus=captureReaderFocus();
        notice.textContent='Loading resources…';
        list.replaceChildren();
        reader.replaceChildren();
        pager.hidden=true;
      }
      try {
        const data=await api(root+'?chapter='+chapter+'&offset='+offset);
        if (seq!==version) return;
        if (!data || typeof data !== 'object') throw Error('Resources unavailable');
        if (!Array.isArray(data.items)) data.items=[];
        // Drop malformed rows instead of crashing the whole list render.
        data.items=data.items.filter(row=>row&&typeof row==='object'&&row.id!=null);
        if (!data.counts || typeof data.counts !== 'object') data.counts={};
        const state=JSON.stringify(data);
        if (background && state===lastList) return;
        lastList=state;
        notice.textContent='';
        for (const option of selector.options) {
          option.textContent=option.value+' · '+chapters[option.value-1]+'（'+(Number.isFinite(data.counts[option.value])?data.counts[option.value]:0)+'）';
        }
        if (!data.items.length && offset) {
          offset=Math.max(0,offset-30);
          return load();
        }
        // A background refresh can disable/hide the pager under the
        // keyboard user; remember which direction held focus first.
        if(background&&!pagerFocus)
          pagerFocus=document.activeElement===prev?'prev':document.activeElement===next?'next':null;
        pager.hidden=!offset && !data.more;
        prev.disabled=!offset;
        next.disabled=!data.more;
        // Hiding the pager during load dropped focus: restore the same
        // direction, or the opposite one at the boundary.
        if(pagerFocus&&document.activeElement===document.body){
          const target=pagerFocus==='prev'?prev:next,other=pagerFocus==='prev'?next:prev;
          const landing=!pager.hidden&&!target.disabled?target:!pager.hidden&&!other.disabled?other:selector;
          landing.focus({preventScroll:true});
        }
        pagerFocus=null;
        const focusedId=background&&list.contains(document.activeElement)
          ?document.activeElement.dataset?.material:null;
        list.replaceChildren();
        if (!data.items.length) {
          selected=null;
          reader.replaceChildren();
          add(reader,'p','CHAPTER '+chapter,'mat-kicker');
          add(reader,'h2',chapters[chapter-1]);
          add(reader,'p',staff?'Select New resource to create the first item.':'Nothing published in this chapter yet.','mat-meta');
          return;
        }
        if (!data.items.some(row=>row.id===selected)) selected=data.items[0].id;
        for (const row of data.items) {
          const b=button(list,'',()=>show(row.id),'mat-row');
          b.dataset.material=row.id;
          add(b,'strong',row.title);
          add(b,'small',(staff?(row.published?'Published':'Draft')+' · '+row.readers+' readers':
              row.is_read?'Read':'Unread')+(row.pdf_bytes?' · PDF':''),'mat-meta');
        }
        if (focusedId) list.querySelector('[data-material="'+CSS.escape(focusedId)+'"]')
          ?.focus({preventScroll:true});
        await show(selected,background,readerFocus);
      } catch (err) {
        if (seq===version) {
          lastList='';error(err);
          if(!background){
            // The foreground load already cleared list/reader and hid the
            // pager: leave a way to retry this page instead of a blank pane.
            const retry=button(list,'Retry loading resources',()=>load(),'btn btn-sm');
            if(document.activeElement===document.body)retry.focus({preventScroll:true});
          }else if(pagerFocus&&document.activeElement===document.body)selector.focus({preventScroll:true});
          pagerFocus=null;
        }
      } finally {
        if (background) backgroundBusy=false;
      }
    }

    async function show(id,background=false,readerFocus=null) {
      selected=id;
      const seq=++version;
      for (const b of list.children) b.setAttribute('aria-current',b.dataset.material===id?'true':'false');
      if (!background) {
        reader.replaceChildren();
        notice.textContent='';
      }
      try {
        const row=await api(root+'/'+encodeURIComponent(id));
        if (seq!==version) return;
        // Validate before clearing the reader: a malformed background
        // poll keeps the resource being read (failure path below).
        if(!row||typeof row!=='object'||typeof row.title!=='string'||typeof row.body!=='string')
          throw Error('Resource unavailable. Please try again.');
        // Leave focus where the learner moved it during either request.
        if (background) readerFocus=captureReaderFocus();
        reader.replaceChildren();
        add(reader,'p','CHAPTER '+row.chapter+(chapters[row.chapter-1]?'   /   '+chapters[row.chapter-1]:''),'mat-kicker');
        const title=add(reader,'h2',row.title);title.tabIndex=-1;title.id='material-heading';
        const info=staff?(row.published?'Published':'Draft')+' · '+row.readers+' readers':row.is_read?'Read':'Unread';
        const changed=new Date(row.changed_at);
        add(reader,'p',info+'  ·  '+(Number.isNaN(changed.getTime())?'—':changed.toLocaleDateString('en-GB',{timeZone:'Asia/Shanghai'})),'mat-meta');
        add(reader,'div',row.body,'mat-text');
        const actions=add(reader,'div','','mat-actions');
        if (row.pdf_bytes) {
          const size=Math.max(1,Math.ceil(row.pdf_bytes/1024));
          button(actions,'Download PDF · '+size+' KiB',event=>download(row,event.currentTarget)).id='material-download';
        }
        const action=staff?(row.published?'Unpublish':'Publish'):(row.is_read?'Read':'Mark as read');
        const change=button(actions,action,async()=>{
          // Disabling a focused button can move focus to the document.
          const restore=captureReaderFocus();
          change.disabled=true;
          try {
            await api(root+'/'+encodeURIComponent(id)+(staff?'/publication':'/read'),'PUT',staff?{published:!row.published}:undefined);
            if (seq===version) await load(false,restore);
          } catch (err) {
            if (seq===version) {
              error(err); change.disabled=false;
              if (document.activeElement===document.body) change.focus({preventScroll:true});
            }
          }
        },staff&&row.published?'btn btn-outline-primary':'btn btn-primary');
        change.id=staff?'material-toggle':'material-read';
        change.disabled=!staff && row.is_read;
        if (readerFocus&&document.activeElement===document.body) {
          const target=reader.querySelector('#'+CSS.escape(readerFocus));
          readerFocus=null;
          (target&&!target.disabled?target:title).focus({preventScroll:true});
        }
      } catch (err) {
        if (seq===version) {
          lastList='';
          // Background poll: keep the resource being read on a transient
          // failure; a 404 means it was withdrawn, so clear then.
          if(!background||err.status===404||!reader.children.length)reader.replaceChildren();
          error(err);
        }
      }
    }

    async function download(row,b) {
      const wasFocused=document.activeElement===b;
      b.disabled=true;
      try {
        const response=await fetch(root+'/'+encodeURIComponent(row.id)+'/pdf',{headers:authHeaders(),cache:'no-store',
          signal:AbortSignal.timeout(30000),redirect:'error'});
        if (!response.ok || response.headers.get('content-type')!=='application/octet-stream') throw response;
        const blob=await response.blob();
        if (page.hidden || selected!==row.id) return;
        const url=URL.createObjectURL(blob);
        const a=add(document.body,'a');
        a.href=url;
        a.download='paper1-ch'+row.chapter+'-'+row.id+'.pdf';
        a.click();
        a.remove();
        setTimeout(()=>URL.revokeObjectURL(url),30000);
      } catch (err) {error(err);}
      finally {
        b.disabled=false;
        // Disabling the focused button dropped focus to the document.
        if (wasFocused&&b.isConnected&&document.activeElement===document.body)
          b.focus({preventScroll:true});
      }
    }

    function compose() {
      const form=add(wrap,'form','','card mat-compose');
      form.id='material-form';
      form.hidden=true;
      // IME composition Enter in the title must not implicitly Publish.
      form.addEventListener('keydown',e=>{if(e.key==='Enter'&&(e.isComposing||e.keyCode===229))e.preventDefault();});
      let pending;
      form.addEventListener('input',()=>{pending=null;});
      const fields=add(form,'fieldset');
      add(fields,'h2','New resource');
      function field(name,id,type='input') {
        const caption=add(fields,'label',name,'mat-label');
        caption.htmlFor='material-'+id;
        const input=add(fields,type,'',type==='select'?'form-select':'form-control');
        input.id=caption.htmlFor;
        return input;
      }
      const section=field('Paper 1 chapter','chapter','select');
      options(section);
      const title=field('Title','title');
      title.required=true; title.maxLength=120;
      const body=field('Content','body','textarea');
      body.rows=9; body.required=true; body.maxLength=12000;
      body.placeholder='Write a lesson, example or reading task.';
      const file=field('Optional PDF up to 6 MiB','pdf');
      file.type='file';file.accept='.pdf,application/pdf';
      add(fields,'small','Download only. Remove passwords, external links, scripts and embedded files.','mat-meta');
      const actions=add(fields,'div','','mat-actions');
      for (const [caption,mode] of [['Publish','publish'],['Save draft','draft']]) {
        const b=add(actions,'button',caption,mode==='publish'?'btn btn-primary':'btn btn-outline-primary');
        b.type='submit'; b.value=mode; b.id='material-'+mode;
      }
      button(actions,'Cancel',()=>{
        editing=false;form.hidden=true;grid.hidden=false;load();
      },'btn btn-sm');
      form.onsubmit=async event=>{
        event.preventDefault();
        if (fields.disabled) return;
        if (!title.value.trim() || !body.value.trim()) {notice.textContent='Enter a title and content.';return;}
        const published=event.submitter?.value==='publish';
        if (!pending || pending.published!==published) pending={request_id:crypto.randomUUID(),published};
        fields.disabled=true;
        notice.textContent='Saving…';
        try {
          const payload={...pending,chapter:Number(section.value),title:title.value.trim(),body:body.value.trim()};
          try {payload.pdf=await fileData(file.files[0]);}
          catch (err) {notice.textContent=err.message;return;}
          const result=await api(root,'POST',payload);
          // Without a confirmed id the save is unproven: keep the
          // teacher's text instead of resetting the form as success.
          if(!result||typeof result!=='object'||result.id==null)
            throw Error('Save not confirmed. Please retry.');
          chapter=payload.chapter; offset=0;selected=result.id;
          selector.value=chapter;
          pending=null; form.reset();editing=false;form.hidden=true;grid.hidden=false;
          if (!page.hidden) await load();
        } catch (err) {if (err.status===409) pending=null;error(err);}
        finally {fields.disabled=false;}
      };
      return form;
    }
  }
  return {mount,hide};
})();
