'use strict';

// The teacher build encloses this factory and the receipt viewer in one scope.
// Keep each private copy tied to an immutable submission, never to a menu index.
function createPaperMarking({cloud,add,load,expired,changed,committed,versionsFor}){
  const sheets=new Map();
  const key=(code,v)=>code+'/'+v.version;
  const latest=v=>v.draft || v.feedback;
  const stamp=doc=>doc?.stamp ?? null;
  const groups=window.PaperFocus?.groups || [];
  const skills=groups.flatMap(group=>group.skills);
  const same=(a,b)=>a.mark===b.mark && a.comment===b.comment && a.skill===b.skill;
  const partial=(score,max)=>Number.isInteger(score) && score>=0 && score<max;
  const known=i=>Number.isInteger(i) && i>=0 && i<24 && !!skills[i];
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
            (!Object.hasOwn(row,'skill') || partial(row.mark,marks) && known(row.skill)) &&
            (kind==='draft' && row.mark===null || Number.isInteger(row.mark) && row.mark>=0 && row.mark<=marks);
        });
    });
  }
  function itemsFor(questions,source){
    return Object.fromEntries(questions.map(({id})=>{
      const {mark,comment,skill}=source?.[id] || blank;
      return [id,skill===undefined?{mark,comment}:{mark,comment,skill}];
    }));
  }
  function compareVersion(code,v,questions){
    const versions=versionsFor(code);
    for(let i=v.version-2;i>=0;i--){
      const earlier=versions?.[i],doc=earlier?.feedback;
      if(!doc || earlier.version!==i+1 || !valid({version:i+1,feedback:doc},questions))continue;
      // Use only returned feedback, even if the teacher has since started
      // correcting it in a newer, private draft of the same version.
      const changedIds=questions.filter(({id})=>earlier.answers[id]!==v.answers[id]).map(q=>q.id);
      return {answers:earlier.answers,doc,changedIds};
    }
    return null;
  }
  function firstChange(code,v,pack){
    if(v.feedback || !valid(v,pack))return;
    const delta=compareVersion(code,v,pack);
    const marked=sheets.get(key(code,v))?.items || v.draft?.items;
    return delta?.changedIds.find(id=>marked?.[id]?.mark==null);
  }
  function staleCopy(s,delta){
    return s.copied && (s.copied.version!==delta?.doc.version || s.copied.stamp!==delta?.doc.stamp);
  }
  function copy(s,v,retain=false){
    // Provenance is session-only. A pre-existing draft might have been
    // marked manually, even when all its contents match an earlier return.
    if(!retain)s.copied=null;
    s.base=v;
    s.items=Object.assign(s.items||{},itemsFor(s.questions,latest(v)?.items));
    s.dirty=s.busy=s.conflict=s.error=false;
    s.incoming=null;
  }
  function differs(s,doc){
    return s.questions.some(({id})=>!same(s.items[id],doc?.items[id] || blank));
  }
  function withFocus({id,marks},{mark,comment}){
    const skill=window.PaperFocus?.recommend?.(id,mark,marks,comment);
    return known(skill)&&partial(mark,marks)?{mark,comment,skill}:{mark,comment};
  }
  function replaceRow(s,id,row){
    const saved=latest(s.base)?.items[id];
    // Respect legacy choices on unchanged/restored marks. A correction,
    // including one to the comment alone, must shed any stale skill.
    row=saved&&saved.mark===row.mark&&saved.comment===row.comment?
      {...saved}:withFocus(s.questions.find(q=>q.id===id),row);
    if(s.copied && !same(s.items[id],row)){
      s.copied.ids.delete(id);
      if(!s.copied.ids.size)s.copied=null;
    }
    s.items[id]=row;
    s.dirty=differs(s,latest(s.base));s.error=false;
  }
  function reuseRows(s,delta,ids){
    if(!delta || !ids.length || s.base.feedback || staleCopy(s,delta) ||
        ids.some(id=>delta.changedIds.includes(id) || !same(s.items[id],blank)))return false;
    s.copied??={version:delta.doc.version,stamp:delta.doc.stamp,ids:new Set()};
    for(const id of ids){
      s.items[id]={...delta.doc.items[id]};
      s.copied.ids.add(id);
    }
    s.dirty=differs(s,latest(s.base));s.error=false;
    update(s);
    return true;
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
        const current=stamp(v.draft)===stamp(s.base.draft) && stamp(v.feedback)===stamp(s.base.feedback);
        if((!s.dirty && !s.conflict) || !differs(s,latest(v)))copy(s,v,current);
        else if(current && staleCopy(s,compareVersion(s.code,v,s.questions))){
          s.conflict=false;s.incoming=null;
        }else if(s.conflict || !current){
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
  function completion(code,v){
    const s=sheets.get(key(code,v));
    if(v.feedback||s?.invalid||s?.busy||s?.conflict||s?.error)return null;
    if(s&&staleCopy(s,compareVersion(code,v,s.questions)))return null;
    const values=s?.items||v.draft?.items;
    const maxima=Object.entries(cloud.paperMaxima||{});
    if(!values||maxima.length!==8||!maxima.every(([id,max])=>values[id]&&
       (values[id].mark===null||Number.isInteger(values[id].mark)&&values[id].mark>=0&&values[id].mark<=max)))return null;
    const marks=maxima.map(([id])=>values[id].mark).filter(n=>n!==null);
    return {count:marks.length,total:marks.reduce((a,b)=>a+b,0)};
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
  async function save(s,publish,batch=false){
    const {score,count}=total(s);
    const k=key(s.code,s);
    const v=versionsFor(s.code)?.[s.version-1];
    if(sheets.get(k)!==s || s.busy || s.invalid || s.conflict ||
       !v || staleCopy(s,compareVersion(s.code,v,s.questions)) ||
       (publish?count!==8 || !canReturn(s):!s.dirty))return;
    const outgoing=itemsFor(s.questions,s.items);
    // An older draft can predate automatic matching. Derive missing links
    // only on the copy being returned, never by opening or syncing it.
    if(publish)for(const q of s.questions){
      if(outgoing[q.id].skill===undefined)outgoing[q.id]=withFocus(q,outgoing[q.id]);
    }
    const suggested=new Set(Object.values(outgoing).map(row=>row.skill).filter(known)).size;
    if(publish && !batch && !window.confirm((s.base.feedback?'Replace the returned marks for ':'Return all 8 marks and comments to ')+
        s.code+' · Version '+s.version+' · '+score+'/52?'+
        '\n'+s.questions.map((q,i)=>'Q'+(i+1)+' '+s.items[q.id].mark+'/'+q.marks).join(' · ')+
        (s.copied?'\nCopied from version '+s.copied.version+' for '+s.copied.ids.size+
          ' unchanged '+(s.copied.ids.size===1?'answer.':'answers.')+' Check the marks and comments.':'')+
        (suggested?'\nIncludes '+suggested+' practice '+(suggested===1?'skill.':'skills.'):'')))return;
    s.busy=publish?'Returning marks…':'Saving private draft…';
    update(s);
    try{
      const result=await cloud.savePaperMarks(s.code,s.version,outgoing,{
        publish,draftStamp:stamp(s.base.draft),feedbackStamp:stamp(s.base.feedback),
        ...(batch?{latestOnly:true}:{}),
        ...(!publish&&s.base.feedback?{feedbackSnapshot:s.base.feedback}:{}),
        ...(s.copied?{previous:{version:s.copied.version,stamp:s.copied.stamp}}:{})
      });
      if(sheets.get(k)!==s)return;
      const saved={version:s.version,draft:result.draft,feedback:result.feedback};
      if(!valid(saved,s.questions) || !(publish?saved.feedback && !saved.draft:saved.draft) ||
         s.questions.some(({id})=>!same(outgoing[id],latest(saved).items[id])))throw Error();
      copy(s,saved,!publish);
      committed(s.code,saved);
    }catch(err){
      if(sheets.get(k)!==s || expired(err))return;
      s.busy=false;
      if(err?.code==='conflict')s.conflict=true;
      else s.error=true;
    }
    update(s);
    return !s.error && !s.conflict;
  }
  function readyToReturn(code){
    const v=versionsFor(code)?.at(-1);
    if(!v?.draft||v.feedback||completion(code,v)?.count!==8||pending(code,v))return null;
    const maxima=Object.entries(cloud.paperMaxima||{}).map(([id,marks])=>({id,marks}));
    const sheet=sheetFor(code,v,maxima,maxima[0]?.id)?.s;
    if(!sheet||sheet.copied||sheet.base.draft?.stamp!==v.draft.stamp||
       differs(sheet,v.draft))return null;
    return {code,version:v.version,stamp:v.draft.stamp,total:total(sheet).score,sheet};
  }
  async function returnReady(receipt){
    const ready=readyToReturn(receipt.code);
    if(!ready||ready.version!==receipt.version||ready.stamp!==receipt.stamp)return false;
    return save(ready.sheet,true,true);
  }
  // Both views must operate on the same private draft, including pending
  // edits, assistant results and the provenance of copied marks.
  function sheetFor(code,v,pack,id){
    if(!v || !Number.isInteger(v.version) || v.version<1 || v.version>10 ||
        !Array.isArray(pack) || pack.length!==8 || ![...pack].every(q=>q &&
          typeof q.id==='string' && typeof v.answers?.[q.id]==='string' &&
          Number.isInteger(q.marks) && q.marks>0 &&
          (!cloud.paperMaxima || cloud.paperMaxima[q.id]===q.marks)))return null;
    const questions=pack.map(({id,marks})=>({id,marks}));
    const q=questions.find(x=>x.id===id);
    if(!q || new Set(questions.map(x=>x.id)).size!==8 || questions.reduce((sum,x)=>sum+x.marks,0)!==52 ||
        !valid(v,questions))return null;
    const k=key(code,v);
    if(!sheets.has(k)){
      const sheet={code,version:v.version,questions};
      copy(sheet,v);
      sheets.set(k,sheet);
    }
    return {s:sheets.get(k),k,q,questions};
  }
  function groupEntry(code,v,pack,id){
    const versions=versionsFor(code);
    if(!v || !Array.isArray(versions) || v!==versions.at(-1) || v.version!==versions.length)return null;
    const sheet=sheetFor(code,v,pack,id);
    if(!sheet)return null;
    const {s,k,q,questions}=sheet;
    const {version,received}=v,answer=v.answers[id];
    const delta=compareVersion(code,v,questions);
    const priorStamp=stamp(delta?.doc),changed=delta?.changedIds.includes(id)??true;
    const current=()=>versionsFor(code)?.at(-1);
    function ownsSheet(){
      const live=current();
      return sheets.get(k)===s && live?.version===version && live.received===received && live.answers?.[id]===answer;
    }
    function checkRequired(){
      if(!ownsSheet() || s.invalid || s.conflict)return true;
      const prior=compareVersion(code,current(),questions);
      return stamp(prior?.doc)!==priorStamp || prior?.doc.version!==delta?.doc.version ||
        !!staleCopy(s,prior);
    }
    // Corrections to returned grades and conflict resolution belong in
    // the individual review, where the teacher can see the full paper.
    const editable=()=>!checkRequired() && !s.busy && !s.base.feedback && !current().feedback;
    function edit(mark,comment){
      if(arguments.length!==2 || !editable() || (mark!==null && (!Number.isInteger(mark) || mark<0 || mark>q.marks)) ||
          typeof comment!=='string' || clean(comment)!==comment)return false;
      replaceRow(s,id,{mark,comment});
      update(s);
      return true;
    }
    return {
      items:s.items,answer,version,changed,ownsSheet,editable,edit,
      previousMark:changed?null:delta.doc.items[id].mark,
      reuse:()=>editable() && !changed && reuseRows(s,delta,[id]),
      apply:(mark,comment)=>!!answer.trim() && Number.isInteger(mark) && same(s.items[id],blank) && edit(mark,comment),
      dirty:()=>ownsSheet() && s.dirty,
      async save(){
        if(!editable() || !s.dirty)return false;
        return await save(s,false)===true && ownsSheet();
      },
      status(){
        if(checkRequired())return 'Check marks';
        if(s.busy)return 'Saving…';
        if(s.base.feedback || current().feedback)return 'Returned';
        if(s.error)return 'Save failed';
        return s.dirty?'Unsaved':s.base.draft?'Draft saved':'';
      }
    };
  }
  function open(host,code,v,pack,id,next,referenceHost){
    host.replaceChildren();
    const sheet=sheetFor(code,v,pack,id);
    if(!sheet){
      add(host,'p','Could not verify marks. Refresh class to retry.').className='wrong';
      return;
    }
    const {s,k,q,questions}=sheet;
    const delta=compareVersion(code,v,questions);
    const changedIds=delta?.changedIds ?? null;
    const comparedVersion=delta?.doc.version ?? null;
    const button=(parent,text,fn)=>{
      const b=add(parent,'button',text);
      b.type='button';b.onclick=fn;
      return b;
    };
    const revision=add(host,'div');revision.id='paper-revision';
    const summary=add(revision,'strong');summary.id='paper-change-summary';
    const previous=add(revision,'details');previous.id='paper-previous';
    if(delta){
      const earlier=delta.doc.items[id];
      summary.textContent=changedIds.length+' of '+questions.length+' answers changed since v'+comparedVersion;
      add(previous,'summary',(changedIds.includes(id)?'Changed':'Unchanged')+
        ' · View v'+comparedVersion+' ('+earlier.mark+'/'+q.marks+')');
      const prior=delta.answers[id];
      add(previous,'p',prior.trim()?prior:'No answer submitted.').id='paper-previous-answer';
      if(earlier.comment)add(previous,'p','Comment · '+earlier.comment);
      if(known(earlier.skill))add(previous,'p','Practice · '+skills[earlier.skill]);
    }
    const available=()=>!delta || s.base.feedback?[]:questions.map(q=>q.id)
      .filter(qid=>!changedIds.includes(qid) && same(s.items[qid],blank));
    const reuse=button(revision,'',()=>{
      if(!editable() || !reuseRows(s,delta,available()))return;
      const target=changedIds.find(qid=>s.items[qid].mark===null);
      if(target && target!==id)next(target);
      else select.focus({preventScroll:true});
    });
    reuse.id='paper-copy-marks';
    const hint=add(revision,'p');hint.id='paper-copy-note';hint.setAttribute('role','status');
    const remove=button(revision,'Remove old copies',()=>{
      if(active?.draw!==draw || s.busy || s.conflict || !staleCopy(s,delta))return;
      for(const qid of s.copied.ids)s.items[qid]={...blank};
      s.copied=null;s.error=false;s.dirty=differs(s,latest(s.base));
      update(s);select.focus({preventScroll:true});
    });
    remove.id='paper-remove-copies';
    const reference=window.PaperScheme&&add(referenceHost||host,'div');
    if(reference)reference.className='ps-reference';
    let scheme;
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
    note.id='paper-comment';note.maxLength=400;note.rows=3;note.autocomplete='off';note.spellcheck=false;
    note.placeholder=id.split('_').at(-1).toUpperCase()+'(a) 0/1 — Explain the missing point and show a correction. One part per line. Leave out names.';
    const stats=add(host,'div');stats.className='mark-stats';
    const progress=add(stats,'span'),score=add(stats,'strong');
    const checklist=add(host,'details');checklist.id='paper-grade-check';
    add(checklist,'summary','Review all 8 marks and comments');
    const checklistRows=questions.map((item,i)=>{
      const line=add(checklist,'button');line.type='button';
      const title=add(line,'strong'),feedback=add(line,'span'),focus=add(line,'small');
      line.onclick=()=>{if(active?.draw===draw&&!s.busy)next(item.id);};
      return ()=>{
        const value=s.items[item.id];
        title.textContent='Q'+(i+1)+' · '+value.mark+'/'+item.marks;
        feedback.textContent=value.comment||'No comment';
        focus.textContent=known(value.skill)?'Practice · '+skills[value.skill]:'';
      };
    });
    const actions=add(host,'div');actions.className='mark-row';
    const draft=button(actions,'Save draft',()=>save(s,false));draft.id='paper-save-marks';
    const publish=button(actions,'',()=>save(s,true));publish.id='paper-return-marks';
    const status=add(host,'p');status.id='paper-mark-status';status.setAttribute('role','status');
    const assist=add(host,'div');assist.id='paper-ai';
    const compare=add(host,'div');
    let refreshAI;

    function edit(){
      if(active?.draw!==draw || s.busy || s.invalid)return;
      const mark=select.value===''?null:Number(select.value);
      if(mark!==null && (!Number.isInteger(mark) || mark<0 || mark>q.marks))return;
      const dirty=s.dirty,priorMark=s.items[id].mark;
      replaceRow(s,id,{mark,comment:clean(note.value)});
      draw();
      if(dirty!==s.dirty||priorMark!==mark)changed();
    }
    select.onchange=note.oninput=edit;
    function draw(){
      const live=versionsFor(code)?.[v.version-1];
      if(!live)return;
      const current=compareVersion(code,live,questions);
      if(stamp(current?.doc)!==stamp(delta?.doc) || (current?.doc.version??null)!==comparedVersion){
        // A refresh or a correction in another open version invalidates
        // this comparison and any assistant tied to the previous view.
        open(host,code,live,pack,id,next);
        return;
      }
      const stale=staleCopy(s,delta);
      revision.hidden=!delta && !stale;
      summary.hidden=previous.hidden=!delta;
      const n=available().length;
      reuse.hidden=!n || !!stale;
      reuse.disabled=!!(s.busy || s.invalid || s.conflict);
      reuse.textContent='Use '+n+' unchanged '+(n===1?'mark':'marks');
      remove.hidden=!stale;
      remove.disabled=reuse.disabled;
      hint.className=stale?'wrong':'';
      hint.textContent=stale?'Earlier feedback changed. Remove the old copies before saving. Your edits will stay.':
        s.copied?'Copied '+s.copied.ids.size+' from v'+s.copied.version+'. Check the marks and comments.':
        n?'Includes previous feedback. Fills empty fields only.':'';
      hint.hidden=!hint.textContent;
      const {count,score:points}=total(s);
      const row=s.items[id];
      select.value=String(row.mark ?? '');
      if(note.value!==row.comment)note.value=row.comment;
      try{scheme?.update(row.comment);}catch{scheme=null;reference.replaceChildren();}
      progress.textContent=count+' of 8 marked';
      score.textContent=points+' / 52';
      checklist.hidden=count!==8;
      if(!checklist.hidden)for(const drawRow of checklistRows)drawRow();
      jump.hidden=count===8 || count===7 && row.mark===null;
      select.disabled=note.disabled=Boolean(s.invalid || s.busy);
      draft.disabled=select.disabled || s.conflict || !!stale || !s.dirty;
      publish.hidden=count<8;
      publish.disabled=select.disabled || s.conflict || !!stale || !canReturn(s);
      publish.textContent=s.base.feedback?'Update marks':'Return marks';
      refreshAI?.();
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
          const practice=known(remote.skill)?skills[remote.skill]:'';
          add(compare,'p',series.toUpperCase()+'/'+paper+' · '+no.toUpperCase()+' · '+(remote.mark===null?'Unmarked':remote.mark+'/'+marks)+
            (remote.comment?' · '+remote.comment:'')+(practice?' · '+practice:''));
        }
      }
      const choices=add(compare,'div');choices.className='mark-row';
      button(choices,s.dirty?'Apply my edits':'Keep my copy',()=>{
        // Preserve newer scores or notes on fields the teacher never edited.
        if(s.dirty){
          for(const question of questions){
            const {id}=question;
            const before=latest(s.base)?.items[id] || blank,remote=saved?.items[id] || blank;
            for(const field of ['mark','comment']){
              if(s.items[id][field]===before[field])s.items[id][field]=remote[field];
            }
            const merged=s.items[id];
            s.items[id]=merged.mark===remote.mark&&merged.comment===remote.comment?
              {...remote}:withFocus(question,merged);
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
    if(reference){
      try{
        scheme=window.PaperScheme.mount(reference,{id,version:v.version,max:q.marks,teacher:true,
          active:()=>active?.draw===draw&&!s.invalid&&sheets.get(k)===s});
      }catch{reference.replaceChildren();}
    }
    draw();
    const editable=()=>active?.draw===draw && !s.busy && !s.invalid && !s.conflict && !staleCopy(s,delta);
    refreshAI=window.PaperAssist?.mount(assist,{
      version:s.version,id,answers:v.answers,questions:s.questions,items:s.items,active:editable,
      ownsSheet:()=>sheets.get(k)===s,
      changedIds,comparedVersion,
      apply(qid,mark,comment){
        const question=s.questions.find(x=>x.id===qid);
        if(!editable() || !question || !Number.isInteger(mark) || mark<0 || mark>question.marks ||
            typeof comment!=='string' || clean(comment)!==comment || !same(s.items[qid],blank))return false;
        replaceRow(s,qid,{mark,comment});
        update(s);
        return true;
      }
    });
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
  return {open,groupEntry,sync,detach,pending,unsaved,label,firstChange,completion,readyToReturn,returnReady,
    reset(){detach();sheets.clear();}};
}
