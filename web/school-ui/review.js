'use strict';

window.Reviews = (() => {
  let order = [], selected = null, cards;
  const paperLabel = id => window.SchoolNavigation?.describe?.({id}).label || 'Past paper question';

  function icon(parent,name) {
    const glyph = text(parent,'i','');
    glyph.className = 'ti ti-'+name;
    glyph.setAttribute('aria-hidden','true');
    return glyph;
  }

  function fold(parent,title,open = false) {
    const box = text(parent,'details','');
    text(box,'summary',title);
    box.open = open;
    return box;
  }

  // Only an opened question needs its original paper. Never place a bearer in an image URL.
  function attachPaper(parent,row) {
    const paper = fold(parent,'Original question');
    const message = text(paper,'p','');
    message.className = 'eyebrow';
    message.setAttribute('role','status');
    const zoom = text(paper,'button','');
    zoom.type = 'button';
    zoom.className = 'review-image';
    zoom.hidden = true;
    zoom.setAttribute('aria-label','Enlarge image');
    const image = text(zoom,'img','');
    const caption = 'Original question · '+paperLabel(row.question_id);
    image.alt = caption;
    const transcript = fold(paper,'Question text');
    text(transcript,'pre',row.prompt);
    let request, url;
    zoom.addEventListener('click',()=>openImage(url,caption));
    paper.addEventListener('toggle',async () => {
      if (!paper.open || request || url) return;
      request = new AbortController();
      message.textContent = 'Loading original…';
      try {
        const response = await fetch('/v1/teacher/catalog/'+encodeURIComponent(row.question_id)+'/image',{
          headers:authHeaders(),cache:'no-store',
          signal:AbortSignal.any([request.signal,AbortSignal.timeout(15000)])
        });
        if (!response.ok) throw Error();
        const blob = await response.blob();
        if (request.signal.aborted) return;
        url = URL.createObjectURL(blob);
        image.src = url;
        await image.decode();
        if (request.signal.aborted) return;
        message.textContent = '';
        zoom.hidden = false;
      } catch {
        if (request.signal.aborted) return;
        if (url) URL.revokeObjectURL(url);
        url = request = null;
        image.removeAttribute('src');
        message.textContent = 'Showing text while the original is unavailable.';
        transcript.open = true;
      }
    });
    return () => {
      request?.abort();
      if (url) {
        if (el('large-image').src === url) {
          el('viewer').close();
          el('large-image').removeAttribute('src');
        }
        URL.revokeObjectURL(url);
      }
    };
  }

  function updateLabel(view) {
    const edited = view.feedback.value || view.score.value || view.parts?.edited();
    const state = view.submitted ? 'Published' : view.changed ? 'Updated' : edited ? 'Draft' : view.state;
    view.meta.textContent = view.ordinal+' · '+state;
    view.indicator.className = 'ti ti-'+(edited ? 'pencil' : 'chevron-right');
  }

  // Keep independent drafts in this attempt's card. No AI marks or other
  // student's values are copied into the teacher's controls.
  function partEditor(view,row) {
    const limits=Object.entries(row.part_limits||{});
    if(!limits.length||limits.some(([,cap])=>!Number.isInteger(cap)||cap<1)||
       limits.reduce((n,[,cap])=>n+cap,0)!==row.max_marks)return;
    const {score,button,status}=view;
    const whole=score.parentElement;
    const shell=document.createElement('div');
    shell.className='rq-parts';
    whole.before(shell);
    const label=text(shell,'label','');
    label.className='rq-mode';
    const toggle=text(label,'input','');
    toggle.className='rq-part-toggle';
    toggle.type='checkbox';
    toggle.autocomplete='off';
    text(label,'span','Marks by part');
    text(label,'small',limits.length+' parts');
    const summary=text(shell,'div','');
    summary.className='rq-summary';
    summary.setAttribute('role','status');
    const grid=document.createElement('div');
    grid.className='rq-part-grid';
    let manual='';
    const fields=limits.map(([part,cap])=>{
      const cell=text(grid,'label','');
      text(cell,'span',part);
      const input=text(cell,'input','');
      input.type='number';
      input.className='form-control rq-part-score';
      input.dataset.part=part;
      input.min=0;
      input.max=cap;
      input.step=1;
      input.required=true;
      input.inputMode='numeric';
      input.autocomplete='off';
      input.setAttribute('aria-label',part+' mark out of '+cap);
      text(cell,'small','/ '+cap);
      input.onfocus=()=>{view.lastField=input;};
      input.oninput=()=>{status.textContent='';refresh();};
      return input;
    });
    const edited=()=>fields.some(f=>f.value!=='');
    function refresh(){
      if(toggle.checked){
        const valid=fields.filter(f=>f.validity.valid);
        const total=valid.reduce((sum,f)=>sum+f.valueAsNumber,0);
        const complete=valid.length===fields.length;
        score.value=complete?String(total):'';
        score.placeholder=complete?'':'Complete all parts';
        button.disabled=!!view.changed||!complete;
        summary.textContent=complete?'Total · '+total+' / '+row.max_marks+' marks':
          'Completed '+valid.length+' / '+fields.length+' parts. Enter 0 for no credit.';
        for(const f of fields)f.setAttribute('aria-invalid',String(!f.validity.valid&&!f.validity.valueMissing));
      }else{
        summary.textContent=edited()?'Part marks retained as a draft. Only the total will be published.':'';
        score.placeholder='';
        button.disabled=!!view.changed;
      }
      updateLabel(view);
    }
    toggle.onchange=()=>{
      status.textContent='';
      score.readOnly=toggle.checked;
      if(toggle.checked){
        manual=score.value;
        shell.append(grid);
      }else{
        grid.remove();
        score.value=manual;
      }
      view.lastField=toggle;
      refresh();
    };
    view.parts={edited,
      scores(){
        if(!toggle.checked)return null;
        return Object.fromEntries(fields.map(f=>[f.dataset.part,f.valueAsNumber]));
      },
      lock(busy){
        toggle.disabled=busy;
        for(const f of fields)f.disabled=busy;
        if(!busy)refresh();
      },
      valid(){
        if(!toggle.checked)return true;
        const invalid=fields.find(f=>!f.checkValidity());
        if(invalid){invalid.focus();return false;}
        return fields.reduce((sum,f)=>sum+f.valueAsNumber,0)===score.valueAsNumber;
      }
    };
  }

  async function publish(view,row) {
    const {score,feedback,status,button} = view;
    if(view.submitted||view.changed||button.disabled||selected!==row.id||view.card.hidden||!view.card.isConnected)return;
    if(view.parts&&!view.parts.valid()){
      status.textContent='Check the marks and total.';
      return;
    }
    const invalid = !score.checkValidity() ? score : !feedback.value.trim() ? feedback : null;
    if (invalid) {
      status.textContent = 'Check the mark and enter feedback.';
      invalid.focus();
      return;
    }
    const payload={previous_revision:0,score:score.valueAsNumber,feedback:feedback.value};
    if(view.answerRevision)payload.answer_revision=view.answerRevision;
    const parts=view.parts?.scores();
    if(parts)payload.part_scores=parts;
    button.disabled = score.disabled = feedback.disabled = true;
    view.parts?.lock(true);
    button.textContent = 'Publishing…';
    status.textContent = '';
    try {
      const published=await api('/v1/teacher/reviews/'+encodeURIComponent(row.id),'PUT',payload);
      if(!published||typeof published!=='object'||Array.isArray(published)||
         !Number.isInteger(published.revision)||published.revision<1)
        throw Error('Publish not confirmed. Please retry.');
      view.submitted = true;
      updateLabel(view);
      button.textContent = 'Published';
      // The queue snapshot advances the selection. An earlier SSE may already have done so.
      syncRows();
    } catch (error) {
      if (error.status === 409) {
        status.textContent = 'This submission has changed. Check the latest answer before publishing.';
        score.disabled=feedback.disabled=false;
        view.parts?.lock(false);
        button.disabled=true;
        button.textContent = 'Publish mark and feedback';
        syncRows();
        if(document.activeElement===document.body&&view.card.isConnected&&!view.card.hidden)
          score.focus({preventScroll:true});
        return;
      }
      status.textContent = error.status ? error.message : 'No confirmation. Your draft is safe. Try again.';
      button.disabled = score.disabled = feedback.disabled = false;
      view.parts?.lock(false);
      if(view.changed)button.disabled=true;
      button.textContent = 'Publish mark and feedback';
      // The button was disabled while focused, so focus fell to the
      // document; put it back so retrying does not need a mouse hunt.
      if(document.activeElement===document.body&&view.card.isConnected&&!view.card.hidden)
        (button.disabled?score:button).focus({preventScroll:true});
    }
  }

  function build(row) {
    const choice = document.createElement('button');
    choice.type = 'button';
    choice.className = 'review-link';
    const label = paperLabel(row.question_id);
    choice.title = label;
    text(choice,'strong',label);
    const meta = text(choice,'small','');
    const indicator = icon(choice,'chevron-right');
    choice.addEventListener('click',()=>select(row.id));

    const card = document.createElement('article');
    card.hidden = true;
    const answer = text(card,'section','');
    answer.className = 'card review-answer';
    text(answer,'h2',row.display_name ? row.display_name+' · Student answer' : 'Student answer');
    const versionLabel=text(answer,'small','');
    versionLabel.className='hw-edit-note';
    const response=text(answer,'pre',row.answer);
    response.className = 'review-response';
    const release = attachPaper(answer,row);
    const rubric = fold(answer,'Mark scheme',true);
    // The PDF extractor puts some bullet markers on a line of their own.
    text(rubric,'pre',typeof row.rubric==='string'&&row.rubric
      ?row.rubric.replace(/^([ \t]*[•●])[ \t]*\r?\n[ \t]*/gm,'$1 ')
      :'Mark scheme unavailable');

    const editor = text(card,'section','');
    editor.className = 'card review-editor';
    text(editor,'h2','Teacher review');
    const notice = text(editor,'div','');
    notice.className='hw-edit-warning';notice.hidden=true;
    text(notice,'p','The student updated their answer. Check the latest version before publishing. Your draft is still here.').setAttribute('role','status');
    const confirm=text(notice,'button','I’ve reviewed the update');
    confirm.type='button';
    const draft = text(editor,'div','');
    draft.className = 'draft';
    draft.setAttribute('role','status');
    const score = text(text(editor,'label','Mark (out of '+row.max_marks+')'),'input','');
    score.type = 'number';
    score.min = 0;
    score.max = row.max_marks;
    score.step = 1;
    score.inputMode = 'numeric';
    const feedback = text(text(editor,'label','Feedback'),'textarea','');
    feedback.maxLength = 3000;
    feedback.placeholder = 'Feedback for the student';
    const button = text(editor,'button','Publish mark and feedback');
    button.className = 'btn btn-primary';
    button.type = 'button';
    const status = text(editor,'p','');
    status.setAttribute('role','status');
    status.className = 'form-error';
    const view = {card,draft,choice,label,meta,indicator,score,feedback,button,status,
      dispose() { release(); choice.remove(); }};
    for (const control of [score,feedback]) {
      control.className = 'form-control';
      control.required = true;
      control.autocomplete = 'off';
      control.addEventListener('focus',()=>{ view.lastField = control; });
      control.addEventListener('input',()=>{ status.textContent = ''; updateLabel(view); });
    }
    score.classList.add('rq-total');
    partEditor(view,row);
    view.answerRevision=row.answer_revision||0;
    view.readAnswer=incoming=>{
      const next=incoming.answer_revision||0;
      if(next<view.answerRevision)return;
      if(next>view.answerRevision){
        response.textContent=incoming.answer;
        if(!card.hidden||feedback.value||score.value||view.parts?.edited()){
          view.changed=true;
          notice.hidden=false;
          button.disabled=true;
          updateLabel(view);
        }
        view.answerRevision=next;
      }
      versionLabel.hidden=!next;
      versionLabel.textContent=next?'Updated · Version '+(next+1):'';
    };
    confirm.onclick=()=>{
      if(score.disabled||view.submitted)return;
      view.changed=false;
      const hadFocus=notice.contains(document.activeElement);
      notice.hidden=true;
      button.disabled=false;
      if(hadFocus&&(document.activeElement===document.body||notice.contains(document.activeElement)))button.focus({preventScroll:true});
      status.textContent='';
      view.parts?.lock(false);
      updateLabel(view);
    };
    button.addEventListener('click',()=>publish(view,row));
    return view;
  }

  function update(view,row) {
    view.readAnswer(row);
    const version = JSON.stringify([row.state,row.result]);
    if (view.version === version) return;
    view.version = version;
    const {draft} = view, result = row.result;
    const expanded = draft.querySelector('details')?.open;
    draft.replaceChildren();
    const suggested = Number.isInteger(result?.suggested_score);
    const processing=!result&&!row.teacher_marking;
    view.state = processing ? 'Processing' : suggested ? 'AI marked' : 'Ready to mark';
    const tag = text(draft,'div','');
    tag.className = 'review-tag';
    icon(tag,processing ? 'clock' : suggested ? 'sparkles' : 'pencil-check');
    text(tag,'strong',processing ? 'Answer received. Processing…' : suggested ?
      'AI mark · '+result.suggested_score+' / '+row.max_marks+' marks' : 'Mark using the mark scheme');
    if (result?.evidence) {
      const evidence = fold(draft,'Marking evidence and referral details',expanded);
      const reasons = {
        'Input requires private teacher review.':'The answer may include personal information. Review it privately.',
        'External assessment not authorized or already reviewed.':'Teacher assessment requested.',
        'Grading model unavailable. Teacher review required.':'AI unavailable. Mark using the mark scheme.'
      };
      text(evidence,'pre',Object.hasOwn(reasons,result.evidence) ? reasons[result.evidence] : result.evidence);
    }
  }

  function select(id) {
    const index = order.indexOf(id);
    const changed = selected !== id;
    selected = id;
    for (const [key,view] of cards) {
      view.card.hidden = key !== selected;
      view.choice.setAttribute('aria-current',String(key === selected));
    }
    el('previous-review').disabled = index <= 0;
    el('next-review').disabled = index < 0 || index === order.length-1;
    el('review-position').textContent = order.length ? (index+1)+' / '+order.length : '';
    const current = cards.get(id);
    el('teacher-heading').textContent = current?.label || 'Marking queue';
    if (!changed) return;
    el('teacher-main').scrollTop = el('reviews').scrollTop = 0;
    if(!el('staff').hidden&&!el('teacher-workspace').hidden&&!document.querySelector('dialog[open]')){
      current?.choice.scrollIntoView({block:'nearest'});
      current?.lastField?.focus({preventScroll:true});
    }
  }

  function render(rows,views,total) {
    if (!cards) {
      el('previous-review').addEventListener('click',()=>select(order[order.indexOf(selected)-1]));
      el('next-review').addEventListener('click',()=>select(order[order.indexOf(selected)+1]));
    }
    cards = views;
    const previousIndex = order.indexOf(selected);
    order = rows.map(row=>row.id);
    const choices = el('review-choices');
    for (const [i,id] of order.entries()) {
      const view = cards.get(id);
      view.ordinal = rows[i].display_name || 'Answer '+(i+1)+'';
      updateLabel(view);
      if (view.choice !== choices.children[i]) choices.insertBefore(view.choice,choices.children[i] || null);
    }
    el('queue-count').textContent = total || order.length;
    el('review-list').querySelector('h2').textContent=total>order.length ? 'Pending · first '+order.length+'' : 'To mark';
    // Advance in the old slot on removal. New submissions and grading events must not steal focus.
    const slot = Math.max(0,Math.min(previousIndex,order.length-1));
    select(cards.has(selected) ? selected : order[slot] ?? null);
  }

  return {build,update,render,attachPaper};
})();
