'use strict';

// The teacher build encloses this factory and the receipt viewer in one scope.
// Keep each private copy tied to an immutable submission, never to a menu index.
function createPaperMarking({cloud,add,load,expired,changed,committed}){
  const sheets=new Map();
  const key=(code,v)=>code+'/'+v.version;
  const latest=v=>v.draft || v.feedback;
  const stamp=doc=>doc?.stamp ?? null;
  const same=(a,b)=>a.mark===b.mark && a.comment===b.comment;
  const blank={mark:null,comment:''};
  const clean=value=>value.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f]/g,'').slice(0,400);
  let active=null;

  function valid(v,questions){
    return ['draft','feedback'].every(kind=>{
      const doc=v[kind];
      if(doc==null)return true;
      return doc.version===v.version && typeof doc.stamp==='string' && Number.isFinite(Date.parse(doc.stamp))
        && doc.items && Object.keys(doc.items).length===questions.length && questions.every(({id,marks})=>{
          const row=doc.items[id];
          return row && typeof row.comment==='string' && clean(row.comment)===row.comment &&
            (kind==='draft' && row.mark===null || Number.isInteger(row.mark) && row.mark>=0 && row.mark<=marks);
        });
    });
  }
  function itemsFor(questions,source){
    return Object.fromEntries(questions.map(({id})=>{
      const {mark,comment}=source?.[id] || blank;
      return [id,{mark,comment}];
    }));
  }
  function copy(s,v){
    s.base=v;
    s.items=itemsFor(s.questions,latest(v)?.items);
    s.dirty=s.busy=s.conflict=s.error=false;
    s.incoming=null;
  }
  function differs(s,doc){
    return s.questions.some(({id})=>!same(s.items[id],doc?.items[id] || blank));
  }
  function sync(rows){
    for(const [k,s] of sheets){
      const v=rows.get(s.code)?.[s.version-1];
      if(!v){sheets.delete(k);continue;}
      if(s.busy)continue;
      if(!valid(v,s.questions)){
        s.invalid=true;
      }else{
        s.invalid=false;
        if((!s.dirty && !s.conflict) || !differs(s,latest(v)))copy(s,v);
        else if(s.conflict || stamp(v.draft)!==stamp(s.base.draft) || stamp(v.feedback)!==stamp(s.base.feedback)){
          s.incoming=v;
          s.conflict=true;
        }
      }
      if(active?.sheet===s)active.draw();
    }
  }
  function pending(code,v){
    const s=sheets.get(key(code,v));
    return Boolean(s && (s.busy || s.dirty || s.conflict));
  }
  function label(code,v){
    const s=sheets.get(key(code,v)),saved=s?.base || v;
    if(s?.invalid || s?.conflict)return ' · Check marks';
    if(s?.busy)return ' · Saving';
    if(s?.dirty)return ' · Unsaved';
    return saved.draft?' · Draft':saved.feedback?' · Returned':'';
  }
  function total(s){
    const marks=Object.values(s.items).map(x=>x.mark).filter(n=>n!==null);
    return {count:marks.length,score:marks.reduce((a,b)=>a+b,0)};
  }
  // A teacher can revert a saved correction to the previously returned marks.
  // Confirming that version still needs to clear the superseded private draft.
  const canReturn=s=>Boolean(s.base.draft || differs(s,s.base.feedback));
  function update(s){
    if(active?.sheet===s)active.draw();
    changed();
  }
  async function save(s,publish){
    const {score,count}=total(s);
    const k=key(s.code,s);
    if(sheets.get(k)!==s || s.busy || s.invalid || s.conflict ||
       (publish?count!==8 || !canReturn(s):!s.dirty))return;
    if(publish && !window.confirm((s.base.feedback?'Replace the returned marks for ':'Return all 8 marks and comments to ')+
        s.code+' · Version '+s.version+' · '+score+'/52?'))return;
    s.busy=publish?'Returning marks…':'Saving private draft…';
    update(s);
    try{
      const result=await cloud.savePaperMarks(s.code,s.version,itemsFor(s.questions,s.items),{
        publish,draftStamp:stamp(s.base.draft),feedbackStamp:stamp(s.base.feedback)
      });
      if(sheets.get(k)!==s)return;
      const saved={version:s.version,draft:result.draft,feedback:result.feedback};
      if(!valid(saved,s.questions) || !(publish?saved.feedback && !saved.draft:saved.draft) ||
         differs(s,latest(saved)))throw Error();
      copy(s,saved);
      committed();
    }catch(err){
      if(sheets.get(k)!==s || expired(err))return;
      s.busy=false;
      if(err?.code==='conflict')s.conflict=true;
      else s.error=true;
    }
    update(s);
  }
  function open(host,code,v,pack,id,next){
    host.replaceChildren();
    const questions=pack.map(({id,marks})=>({id,marks}));
    const q=questions.find(x=>x.id===id);
    if(!q || questions.length!==8 || questions.reduce((sum,x)=>sum+x.marks,0)!==52 ||
        !valid(v,questions)){
      add(host,'p','Could not verify marks. Refresh class to retry.').className='wrong';
      return;
    }
    const k=key(code,v);
    if(!sheets.has(k)){
      const sheet={code,version:v.version,questions};
      copy(sheet,v);
      sheets.set(k,sheet);
    }
    const s=sheets.get(k);
    const button=(parent,text,fn)=>{
      const b=add(parent,'button',text);
      b.type='button';b.onclick=fn;
      return b;
    };
    const bar=add(host,'div');bar.className='mark-row';
    const select=add(add(bar,'label','Mark out of '+q.marks),'select');select.id='paper-mark';
    add(select,'option','Unmarked').value='';
    for(let n=0;n<=q.marks;n++)add(select,'option',String(n)).value=String(n);
    const jump=button(bar,'Next unmarked',()=>{
      const i=questions.indexOf(q);
      const target=questions.slice(i+1).concat(questions.slice(0,i)).find(x=>s.items[x.id].mark===null);
      if(target)next(target.id);
    });
    jump.id='paper-next-mark';
    const note=add(add(host,'label','Comment for student (optional)'),'textarea');
    note.id='paper-comment';note.maxLength=400;note.rows=2;note.autocomplete='off';note.spellcheck=false;
    note.placeholder='Give one next step. Leave out names.';
    const stats=add(host,'div');stats.className='mark-stats';
    const progress=add(stats,'span'),score=add(stats,'strong');
    const actions=add(host,'div');actions.className='mark-row';
    const draft=button(actions,'Save draft',()=>save(s,false));draft.id='paper-save-marks';
    const publish=button(actions,'',()=>save(s,true));publish.id='paper-return-marks';
    const status=add(host,'p');status.id='paper-mark-status';status.setAttribute('role','status');
    const compare=add(host,'div');

    function edit(){
      if(active?.draw!==draw || s.busy || s.invalid)return;
      const mark=select.value===''?null:Number(select.value);
      if(mark!==null && (!Number.isInteger(mark) || mark<0 || mark>q.marks))return;
      const dirty=s.dirty;
      s.items[id]={mark,comment:clean(note.value)};
      s.dirty=differs(s,latest(s.base));
      s.error=false;
      draw();
      if(dirty!==s.dirty)changed();
    }
    select.onchange=note.oninput=edit;
    function draw(){
      const {count,score:points}=total(s);
      const row=s.items[id];
      select.value=String(row.mark ?? '');
      if(note.value!==row.comment)note.value=row.comment;
      progress.textContent=count+' of 8 marked';
      score.textContent=points+' / 52';
      jump.hidden=count===8 || count===7 && row.mark===null;
      select.disabled=note.disabled=Boolean(s.invalid || s.busy);
      draft.disabled=select.disabled || s.conflict || !s.dirty;
      publish.hidden=count<8;
      publish.disabled=select.disabled || s.conflict || !canReturn(s);
      publish.textContent=s.base.feedback?'Update marks':'Return marks';
      status.className=s.invalid || s.error || s.conflict?'wrong':'';
      status.textContent=s.invalid?'Could not verify marks. Refresh class to retry.':
        s.busy || (s.conflict?'Marks changed elsewhere. Your edits are still here.':
        s.error?'Save unconfirmed. Refresh class before trying again.':
        s.dirty?'Unsaved · Save a private draft before leaving.':
        s.base.draft?(s.base.feedback?'Draft saved. The student still sees the previous marks.':'Private draft saved.'):
        s.base.feedback?'Returned to student.':'Drafts are visible only to teachers.');
      compare.replaceChildren();
      if(!s.conflict || s.invalid)return;
      if(!s.incoming){
        button(compare,'Refresh marks',load);
        return;
      }
      const saved=latest(s.incoming);
      add(compare,'strong',s.incoming.draft?'Latest private draft':saved?'Latest returned marks':'No saved marks');
      for(const {id,marks} of questions){
        const remote=saved?.items[id] || blank;
        if(!same(remote,s.items[id])){
          const [,series,paper,no]=id.split('_');
          add(compare,'p',series.toUpperCase()+'/'+paper+' · '+no.toUpperCase()+' · '+(remote.mark===null?'Unmarked':remote.mark+'/'+marks)+
            (remote.comment?' · '+remote.comment:''));
        }
      }
      const choices=add(compare,'div');choices.className='mark-row';
      button(choices,s.dirty?'Apply my edits':'Keep my copy',()=>{
        // Preserve newer scores or notes on fields the teacher never edited.
        if(s.dirty){
          for(const {id} of questions){
            const before=latest(s.base)?.items[id] || blank,remote=saved?.items[id] || blank;
            for(const field of ['mark','comment']){
              if(s.items[id][field]===before[field])s.items[id][field]=remote[field];
            }
          }
        }
        s.base=s.incoming;s.incoming=null;s.conflict=s.error=false;
        s.dirty=differs(s,latest(s.base));update(s);
      });
      button(choices,'Use saved copy',()=>{
        if(window.confirm('Discard your unsaved changes to '+code+' · Version '+s.version+'?')){
          copy(s,s.incoming);update(s);
        }
      });
    }
    active={sheet:s,host,draw};
    draw();
  }
  function detach(){
    active?.host.replaceChildren();
    active=null;
  }
  const unsaved=()=>[...sheets.values()].some(s=>pending(s.code,s));
  window.addEventListener('beforeunload',e=>{
    if(unsaved()){
      e.preventDefault();e.returnValue=true;
    }
  });
  return {open,sync,detach,pending,unsaved,label,reset(){detach();sheets.clear();}};
}
