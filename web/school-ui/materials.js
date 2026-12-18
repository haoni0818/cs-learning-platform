'use strict';

window.Materials = (() => {
  const chapters = ['信息表示','通信','硬件','处理器基础','系统软件','安全、隐私与数据完整性','伦理与所有权','数据库'];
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
        !file.size || file.size>6*1024*1024) throw Error('请选择不超过 6 MiB 的 PDF 文件。');
    return new Promise((resolve,reject)=>{
      const reader=new FileReader();
      reader.onerror=()=>reject(Error('无法读取所选文件。'));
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
  }
  function mount(staff) {
    if (page) return;
    const root=staff?'/v1/teacher/materials':'/v1/materials';
    const nav=$(staff?'staff-nav':'study-nav');
    let chapter=1, offset=0, selected=null, lastList='', editor=null, editing=false;
    link=button(nav,'资料',open,'');
    link.id='materials-link';
    link.setAttribute('aria-label','教学资料');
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
    add(heading,'h1','教学资料');
    const notice=add(wrap,'p','','mat-message');
    notice.id='material-status';
    notice.setAttribute('role','status');
    const grid=add(wrap,'div','','mat-grid');
    const side=add(grid,'aside','','card mat-side');
    const label=add(side,'label','按章节阅读','mat-label');
    label.htmlFor='material-filter';
    const selector=add(side,'select','','form-select');
    selector.id='material-filter';
    options(selector);
    selector.onchange=()=>{
      chapter=Number(selector.value);
      offset=0; selected=null;
      load();
    };
    const list=add(side,'div','','mat-list');
    list.id='material-list';
    const pager=add(side,'div','','mat-actions');
    const prev=button(pager,'上一页',()=>{offset-=30;selected=null;load();},'btn btn-sm');
    const next=button(pager,'下一页',()=>{offset+=30;selected=null;load();},'btn btn-sm');
    const reader=add(grid,'article','','card mat-reader');
    reader.id='material-reader';
    if (staff) {
      editor=compose();
      button(bar,'新建资料',()=>{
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
      page.scrollTop=0;
      if (!editing) load();
      clearInterval(timer);
      timer=setInterval(()=>{if (!page.hidden&&!document.hidden&&!editing) load(true);},15000);
    }

    function error(err) {
      notice.textContent=err.status===404?'资料已撤回或不存在。':
        err.status===413?'文件过大，请选择不超过 6 MiB 的 PDF。':
        err.status===429?'操作较频繁，请稍后重试。':
        err.status===422 && err.message!=='Invalid request fields'?err.message:
        err.status===401?'登录已过期，请重新进入工作台。':'暂时无法完成操作，请稍后重试。';
    }

    async function load(background=false) {
      const seq=background ? version : ++version;
      if (!background) {
        notice.textContent='正在读取资料…';
        list.replaceChildren();
        reader.replaceChildren();
        pager.hidden=true;
      }
      try {
        const data=await api(root+'?chapter='+chapter+'&offset='+offset);
        if (seq!==version) return;
        const state=JSON.stringify(data);
        if (background && state===lastList) return;
        lastList=state;
        notice.textContent='';
        for (const option of selector.options) {
          option.textContent=option.value+' · '+chapters[option.value-1]+'（'+(data.counts[option.value]||0)+'）';
        }
        if (!data.items.length && offset) {
          offset=Math.max(0,offset-30);
          return load();
        }
        pager.hidden=!offset && !data.more;
        prev.disabled=!offset;
        next.disabled=!data.more;
        list.replaceChildren();
        if (!data.items.length) {
          selected=null;
          reader.replaceChildren();
          add(reader,'p','CHAPTER '+chapter,'mat-kicker');
          add(reader,'h2',chapters[chapter-1]);
          add(reader,'p',staff?'这一章还没有资料。点击“新建资料”即可开始编写。':'这一章还没有已发布的资料。','mat-meta');
          return;
        }
        if (!data.items.some(row=>row.id===selected)) selected=data.items[0].id;
        for (const row of data.items) {
          const b=button(list,'',()=>show(row.id),'mat-row');
          b.dataset.material=row.id;
          add(b,'strong',row.title);
          add(b,'small',(staff?(row.published?'已发布':'未发布')+' · '+row.readers+' 人已读':
              row.is_read?'已读':'未读')+(row.pdf_bytes?' · PDF':''),'mat-meta');
        }
        await show(selected,background);
      } catch (err) {
        if (seq===version) {lastList='';error(err);}
      }
    }

    async function show(id,background=false) {
      selected=id;
      const seq=++version;
      for (const b of list.children) b.setAttribute('aria-current',b.dataset.material===id?'true':'false');
      if (!background) {
        reader.replaceChildren();
        notice.textContent='';
      }
      try {
        const row=await api(root+'/'+id);
        if (seq!==version) return;
        reader.replaceChildren();
        add(reader,'p','CHAPTER '+row.chapter+'   /   '+chapters[row.chapter-1],'mat-kicker');
        add(reader,'h2',row.title);
        const info=staff?(row.published?'已发布':'未发布')+' · '+row.readers+' 人已读':row.is_read?'已读':'未读';
        add(reader,'p',info+'  ·  '+new Date(row.changed_at).toLocaleDateString('zh-CN'),'mat-meta');
        add(reader,'div',row.body,'mat-text');
        const actions=add(reader,'div','','mat-actions');
        if (row.pdf_bytes) {
          const size=Math.max(1,Math.ceil(row.pdf_bytes/1024));
          button(actions,'下载 PDF · '+size+' KiB',event=>download(row,event.currentTarget)).id='material-download';
        }
        const action=staff?(row.published?'撤回发布':'发布资料'):(row.is_read?'已标为已读':'标记已读');
        const change=button(actions,action,async()=>{
          change.disabled=true;
          try {
            await api(root+'/'+id+(staff?'/publication':'/read'),'PUT',staff?{published:!row.published}:undefined);
            if (seq===version) await load();
          } catch (err) {
            if (seq===version) { error(err); change.disabled=false; }
          }
        },staff&&row.published?'btn btn-outline-primary':'btn btn-primary');
        change.id=staff?'material-toggle':'material-read';
        change.disabled=!staff && row.is_read;
      } catch (err) {
        if (seq===version) {lastList='';reader.replaceChildren();error(err);}
      }
    }

    async function download(row,b) {
      b.disabled=true;
      try {
        const response=await fetch(root+'/'+row.id+'/pdf',{headers:authHeaders(),cache:'no-store',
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
      finally {b.disabled=false;}
    }

    function compose() {
      const form=add(wrap,'form','','card mat-compose');
      form.id='material-form';
      form.hidden=true;
      let pending;
      form.addEventListener('input',()=>{pending=null;});
      const fields=add(form,'fieldset');
      add(fields,'h2','新建资料');
      function field(name,id,type='input') {
        const caption=add(fields,'label',name,'mat-label');
        caption.htmlFor='material-'+id;
        const input=add(fields,type,'',type==='select'?'form-select':'form-control');
        input.id=caption.htmlFor;
        return input;
      }
      const section=field('Paper 1 章节','chapter','select');
      options(section);
      const title=field('标题','title');
      title.required=true; title.maxLength=120;
      const body=field('正文','body','textarea');
      body.rows=9; body.required=true; body.maxLength=12000;
      body.placeholder='写下知识点、示例或阅读任务。';
      const file=field('本地 PDF 附件（选填，最多 6 MiB）','pdf');
      file.type='file';file.accept='.pdf,application/pdf';
      add(fields,'small','附件仅供下载。请移除密码、外部链接、脚本和嵌入文件。','mat-meta');
      const actions=add(fields,'div','','mat-actions');
      for (const [caption,mode] of [['发布资料','publish'],['保存草稿','draft']]) {
        const b=add(actions,'button',caption,mode==='publish'?'btn btn-primary':'btn btn-outline-primary');
        b.type='submit'; b.value=mode; b.id='material-'+mode;
      }
      button(actions,'取消',()=>{
        editing=false;form.hidden=true;grid.hidden=false;load();
      },'btn btn-sm');
      form.onsubmit=async event=>{
        event.preventDefault();
        if (fields.disabled) return;
        if (!title.value.trim() || !body.value.trim()) {notice.textContent='请填写标题和正文。';return;}
        const published=event.submitter?.value==='publish';
        if (!pending || pending.published!==published) pending={request_id:crypto.randomUUID(),published};
        fields.disabled=true;
        notice.textContent='正在保存…';
        try {
          const payload={...pending,chapter:Number(section.value),title:title.value.trim(),body:body.value.trim()};
          try {payload.pdf=await fileData(file.files[0]);}
          catch (err) {notice.textContent=err.message;return;}
          const result=await api(root,'POST',payload);
          chapter=payload.chapter; offset=0;selected=result.id;
          selector.value=chapter;
          pending=null; form.reset();editing=false;form.hidden=true;grid.hidden=false;
          if (!page.hidden) await load();
        } catch (err) {error(err);}
        finally {fields.disabled=false;}
      };
      return form;
    }
  }
  return {mount,hide};
})();
