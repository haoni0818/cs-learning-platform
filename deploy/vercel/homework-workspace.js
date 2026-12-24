'use strict';

window.HomeworkWorkspace=(()=>{
  const parts=window.HomeworkParts;
  const marks=n=>n+(Number(n)===1?' mark':' marks');

  // Reuse the assignment's own navigation and save guards. No draft state
  // lives on the question buttons.
  function header({panel,items,index,progress,go,add,button}){
    const title=panel.querySelector('h1'),overline=title.previousElementSibling;
    const head=add(panel,'div','hw-question-head');
    panel.insertBefore(head,overline);
    const text=add(head,'div');
    text.append(overline,title);
    if(!go)return;
    const steps=add(head,'div','hw-steps');
    steps.setAttribute('role','group');
    steps.setAttribute('aria-label','Go to question');
    const buttons=items.map((q,i)=>{
      const b=button(steps,'',i+1,()=>{if(i!==index)go(i);});
      if(i===index)b.setAttribute('aria-current','step');
      return b;
    });
    function refresh(){
      buttons.forEach((b,i)=>{
        const q=items[i],state=progress(q);
        const text='Question '+(i+1)+(q.title?' · '+q.title:'')+' · '+marks(q.marks)+' · '+state;
        b.setAttribute('aria-label',text);
        b.title=text;
        b.dataset.state=state;
      });
    }
    refresh();
    return refresh;
  }

  function shortcuts({left,right,add,button}){
    const nav=add(left.parentNode,'div','hw-shortcuts');
    left.before(nav);
    for(const [target,text] of [[left,'Question'],[right,'Answer']]){
      target.tabIndex=-1;
      button(nav,'',text,()=>{
        target.focus({preventScroll:true});
        target.scrollIntoView({block:'start'});
      });
    }
  }

  // Writing cues for the published Chapter 1 items (see learning_links.py).
  // The scan remains authoritative for the complete list of parts and marks.
  const cues={
    '9618_s24_13_q1':'Include the unit with each storage value. Label each conversion.',
    '9618_w22_13_q9':'Show your conversion separately from your explanation of BCD.',
    '9618_w23_12_q3':'Give each storage value with its unit. Label the codes clearly.',
    '9618_s25_12_q2':'Keep the number of bits shown in the question. Label both ends of a range.',
    '9618_s22_11_q1':'Use a separate line for each step of your binary addition.',
    '9618_s23_12_q4':'Keep the full bit pattern for the signed value in part (b).',
    '9618_s26_13_q6':'Label the number system for each value and each minimum.',
    '9618_w25_11_q1':'For part (a)(iii), show each step of the twelve-bit conversion.'
  };
  function paper({panel,area,add,button,expandImage,id}){
    const grid=add(panel,'div','hw-paper-grid');
    const left=add(grid,'div','hw-paper-source'),right=panel.querySelector('.pp-response');
    const tools=panel.querySelector('.pp-tools'),frame=panel.querySelector('.pp-view');
    left.append(tools,frame);
    grid.append(right);
    const expand=button(tools.querySelector('.pp-zoom'),'hw-expand','Enlarge',()=>{
      const wide=grid.classList.toggle('hw-wide');
      expand.textContent=wide?'Back to answer':'Enlarge';
      expand.setAttribute('aria-expanded',String(wide));
      expandImage(wide);
      (wide?left:right).scrollIntoView({block:'start'});
    });
    expand.setAttribute('aria-expanded','false');
    // Insert only the requested label. Never replace a selection or add a
    // question-specific outline to an existing draft.
    const toolsRow=add(right,'div','hw-labels');
    area.before(toolsRow);
    add(toolsRow,'span','','Insert part');
    for(const label of ['(a)','(b)','(c)','(d)','(i)','(ii)','(iii)']){
      const insert=button(toolsRow,'',label,()=>{
        if(area.readOnly||area.disabled)return;
        const pos=area.selectionStart;
        const nested=label.startsWith('(i')&&/\([a-d]\) *$/.test(area.value.slice(0,pos));
        const prefix=!nested&&pos&&area.value[pos-1]!=='\n'?'\n':'';
        area.focus({preventScroll:true});
        area.setRangeText(prefix+label+' ',pos,pos,'end');
        area.dispatchEvent(new Event('input',{bubbles:true}));
      });
      insert.setAttribute('aria-label','Insert '+label);
    }
    area.placeholder='Use the part labels on the paper.\n\n'+(cues[id]||'Show your working where asked.');
    shortcuts({left,right,add,button});
  }

  function instruction(add,host,text){
    const match=text.match(/^\(([abc])\) (.*) \[(\d+)\]$/);
    if(!match)return add(host,'p','hw-text',text);
    const row=add(host,'div','hw-instruction');
    add(row,'strong','','('+match[1]+')');
    add(row,'span','',match[2]);
    add(row,'small','',marks(match[3]));
    return row;
  }
  function reading({q,left,right,add,button}){
    shortcuts({left,right,add,button});
    const [brief,...prompts]=q.prompt.split('\n\n');
    const multi=!!parts.decode(q.id,'');
    add(left,'h2','hw-caption',q.task?'Your task':q.id==='program'?'Loan terminal':'Reference');
    add(left,'p','hw-text',brief);
    const sample=(caption,text)=>{
      const block=add(left,'div','hw-sample');
      add(block,'div','hw-caption',caption);
      add(block,'pre','',text);
    };
    function bullets(text){
      const [intro,...lines]=text.replace(/ \[\d+\]$/,'').split(/• /);
      if(intro.trim())add(left,'p','hw-text',intro.trim());
      const list=add(left,'ol','hw-requirements');
      for(const line of lines)add(list,'li','',line.trim());
    }
    function reference(text,open=false){
      const details=add(left,'details','hw-reference');
      details.open=open;
      add(details,'summary','','Instruction set');
      const list=add(details,'dl');
      for(const line of text.split('\n')){
        const [op,meaning]=line.split(/\s{2,}/);
        add(list,'dt','',op);
        add(list,'dd','',meaning);
      }
    }
    if(q.task){
      bullets(prompts[0]);
      add(left,'p','hw-text',prompts[1]);
      sample('Example calls',q.code);
    }else if(q.id==='program'){
      bullets(prompts[0]);
      add(left,'p','hw-text',prompts[1]);
      reference(q.code,true);
    }else if(q.id==='trace'){
      const [data,program,ops]=q.code.split('\n\n');
      const table=add(left,'table','hw-memory');
      table.setAttribute('aria-label','Initial memory');
      for(const line of data.split('\n')){
        const row=add(table,'tr');
        const [name,...cells]=line.split(/\s{2,}/);
        add(row,'th','',name).scope='row';
        for(const cell of cells)add(row,'td','',cell);
      }
      sample('Program',program);
      reference(ops);
    }else sample(q.id==='clauses'?'Catalogue':'Facts',q.code);
    if(multi){
      const questions=add(left,'div','hw-text-questions');
      for(const text of prompts)instruction(add,questions,text);
    }
  }

  // The original textarea remains the single source for checks, backups and
  // submissions. Prefer text mode to guessing at an older answer's layout.
  function editor({q,input,label,right,add,button,onSwitch}){
    if(!parts.decode(q.id,''))return;
    const head=add(right,'div','hw-field-head');
    input.before(head);
    head.append(label);
    const box=add(right,'div','hw-parts');
    const note=add(right,'small','hw-parts-note');
    note.setAttribute('role','status');
    input.before(box,note);
    const prompts=q.prompt.split('\n\n').slice(1);
    const trace=q.id==='trace';
    let groups=[],rows=[],total,reason,raw=true;
    const values=()=>trace?[rows.map(row=>row.map(field=>field.value)),total.value,reason.value]:
      groups.map(field=>field.value);
    function mode(text){
      raw=text;
      input.hidden=!text;
      box.hidden=text;
      right.parentNode.classList.toggle('hw-split',!text);
      label.htmlFor=text?input.id:box.querySelector('input,textarea').id;
      toggle.textContent=text?(trace?'Use table':'By part'):'Plain text';
      toggle.hidden=text&&!parts.decode(q.id,input.value);
      note.textContent=toggle.hidden?'Keeping your original text layout.':'';
    }
    const toggle=button(head,'hw-toggle','',()=>{
      // A diagnostic can point at a field that is about to be removed.
      onSwitch();
      if(raw)build();
      else mode(true);
      (raw?input:box.querySelector('input,textarea')).focus({preventScroll:true});
    });
    input.addEventListener('input',()=>{if(raw)mode(true);});
    function write(event){
      const model=values(),next=parts.encode(q.id,model);
      if(next.length>input.maxLength||next.includes('\0')){
        const field=event.target;
        field.value=field.defaultValue;
        note.textContent='Edit was not saved. Use up to '+input.maxLength+' characters of plain text across all parts.';
        return;
      }
      if(event)event.target.defaultValue=event.target.value;
      note.textContent='';
      input.value=next;
      input.dispatchEvent(new Event('input',{bubbles:true}));
      if(!parts.decode(q.id,next)){
        mode(true);
        input.focus();
      }
    }
    box.oninput=write;
    box.onkeydown=e=>input.onkeydown?.(e);
    function field(host,tag,value,id,caption,hint=''){
      const node=add(host,tag);
      node.id=id;
      node.setAttribute('aria-label',caption);
      node.setAttribute('autocomplete','off');
      node.autocapitalize='off';node.spellcheck=false;
      node.defaultValue=node.value=value;
      node.placeholder=hint;
      if(tag==='textarea')node.rows=2;
      else node.inputMode='numeric';
      return node;
    }
    function traceFields([data,b,why]){
      instruction(add,box,prompts[0]);
      const table=add(box,'table','hw-loads');
      table.setAttribute('aria-label','Values after each LDX');
      const header=add(add(table,'thead'),'tr');
      const columns=['IX','Address','ACC'];
      for(const name of ['Load',...columns])add(header,'th','',name).scope='col';
      const body=add(table,'tbody');
      rows=[];
      const actions=add(box,'div','hw-row-actions');
      const plus=button(actions,'','+ Add row',()=>{append(['','','']);rows.at(-1)[0].focus();});
      const minus=button(actions,'','Remove last row',()=>{
        if(rows.at(-1).some(c=>c.value.trim())&&!window.confirm('Remove the last load and its values?'))return;
        rows.pop();body.lastElementChild.remove();
        size();write();
        plus.focus();
      });
      function size(){
        minus.disabled=rows.length===1;
        plus.disabled=rows.length>=100;
      }
      function append(row){
        const tr=add(body,'tr'),n=rows.length+1;
        add(tr,'th','',n).scope='row';
        rows.push(row.map((value,i)=>field(add(tr,'td'),'input',value,'load-'+n+'-'+i,'Load '+n+' '+columns[i])));
        size();
      }
      for(const row of data)append(row);
      instruction(add,box,prompts[1]);
      const value=add(box,'label','hw-total','Final M[210]');
      total=field(value,'input',b,'final-total','Final value of M[210]');
      reason=field(box,'textarea',why,'trace-reason','Reason for skipping address 203','Explain why address 203 is skipped.');
    }
    function build(){
      const model=parts.decode(q.id,input.value);
      if(!model)return mode(true);
      box.replaceChildren();
      if(trace)traceFields(model);
      else groups=prompts.map((text,i)=>{
        const prompt=instruction(add,box,text);
        prompt.id='part-label-'+i;
        const letter='abc'[i];
        const node=field(box,'textarea',model[i],'part-'+letter,'Part '+letter);
        node.setAttribute('aria-labelledby',prompt.id);
        return node;
      });
      mode(false);
    }
    build();
    // Link a checker diagnostic back to the corresponding visible control.
    return (host,n)=>{
      if(raw||!Number.isInteger(n)||n<1)return false;
      const lines=input.value.split('\n');
      let start=n-1;
      while(start>=0&&!/^\([abc]\) /.test(lines[start]))start--;
      if(start<0)return false;
      const part=lines[start][1],offset=n-1-start;
      let target=groups['abc'.indexOf(part)],line=offset;
      if(trace){
        target=part==='a'?rows.filter(row=>row.some(c=>c.value.trim()))[offset]?.[0]:offset?reason:total;
        line=Math.max(0,offset-1);
      }
      if(!target)return false;
      button(host,'coach-line','Go to ('+part+')',()=>{
        target.focus();
        const text=target.value.split('\n');
        const pos=text.slice(0,line).reduce((s,value)=>s+value.length+1,0);
        target.setSelectionRange(pos,pos+(text[line]?.length||0));
        target.scrollIntoView({block:'nearest'});
      });
      return true;
    };
  }
  function preview({panel,entries,add}){
    const details=add(panel,'details','hw-preview');
    add(details,'summary','','Preview my answers');
    for(const {title,text} of entries){
      add(details,'strong','',title);
      add(details,'pre','',text.trim()?text:'No answer');
    }
    return details;
  }

  return Object.freeze({header,paper,reading,editor,preview});
})();
