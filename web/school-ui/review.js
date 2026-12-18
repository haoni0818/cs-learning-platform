'use strict';

window.Reviews = (() => {
  let order = [], selected = null, cards;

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
    const paper = fold(parent,'原卷题目');
    const message = text(paper,'p','');
    message.className = 'eyebrow';
    message.setAttribute('role','status');
    const zoom = text(paper,'button','');
    zoom.type = 'button';
    zoom.className = 'review-image';
    zoom.hidden = true;
    zoom.setAttribute('aria-label','放大原题图');
    const image = text(zoom,'img','');
    image.alt = row.question_id+' 原卷题目';
    const transcript = fold(paper,'题干文字');
    text(transcript,'pre',row.prompt);
    let request, url;
    zoom.addEventListener('click',()=>openImage(url,row.question_id));
    paper.addEventListener('toggle',async () => {
      if (!paper.open || request || url) return;
      request = new AbortController();
      message.textContent = '正在载入原卷…';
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
        message.textContent = '暂时无法载入原图，已展开题干文字。';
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
    const state = view.submitted ? '已发布' : edited ? '有草稿' : view.state;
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
    text(label,'span','按小问评分');
    text(label,'small',limits.length+' 项');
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
      input.setAttribute('aria-label',part+' 得分，满分 '+cap);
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
        score.placeholder=complete?'':'填完小问后自动合计';
        button.disabled=!complete;
        summary.textContent=complete?'已填完，合计 '+total+' / '+row.max_marks+' 分':
          '已填 '+valid.length+' / '+fields.length+' 项，未得分请填 0。';
        for(const f of fields)f.setAttribute('aria-invalid',String(!f.validity.valid&&!f.validity.valueMissing));
      }else{
        summary.textContent=edited()?'分项草稿已保留。本次只发布整题分数。':'';
        score.placeholder='';
        button.disabled=false;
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
    if(view.submitted||button.disabled||selected!==row.id||view.card.hidden||!view.card.isConnected)return;
    if(view.parts&&!view.parts.valid()){
      status.textContent='请核对所有小问的得分与合计分数。';
      return;
    }
    const invalid = !score.checkValidity() ? score : !feedback.value.trim() ? feedback : null;
    if (invalid) {
      status.textContent = '请核对分数并填写反馈。';
      invalid.focus();
      return;
    }
    const payload={previous_revision:0,score:score.valueAsNumber,feedback:feedback.value};
    const parts=view.parts?.scores();
    if(parts)payload.part_scores=parts;
    button.disabled = score.disabled = feedback.disabled = true;
    view.parts?.lock(true);
    button.textContent = '正在发布…';
    status.textContent = '';
    try {
      await api('/v1/teacher/reviews/'+encodeURIComponent(row.id),'PUT',payload);
      view.submitted = true;
      updateLabel(view);
      button.textContent = '已发布';
      // The queue snapshot advances the selection. An earlier SSE may already have done so.
      syncRows();
    } catch (error) {
      if (error.status === 409) {
        inform('这份作答已有评分，已保留先发布的结果。');
        button.textContent = '已批改';
        syncRows();
        return;
      }
      status.textContent = error.status ? error.message : '暂未收到确认，已保留草稿，请重试。';
      button.disabled = score.disabled = feedback.disabled = false;
      view.parts?.lock(false);
      button.textContent = '发布评分与反馈';
    }
  }

  function build(row) {
    const choice = document.createElement('button');
    choice.type = 'button';
    choice.className = 'review-link';
    choice.title = row.question_id;
    const label = window.SchoolNavigation?.describe?.({id:row.question_id}).label || row.question_id;
    text(choice,'strong',label);
    const meta = text(choice,'small','');
    const indicator = icon(choice,'chevron-right');
    choice.addEventListener('click',()=>select(row.id));

    const card = document.createElement('article');
    card.hidden = true;
    const answer = text(card,'section','');
    answer.className = 'card review-answer';
    text(answer,'h2',row.display_name ? row.display_name+' · 学生作答' : '学生作答');
    text(answer,'pre',row.answer).className = 'review-response';
    const release = attachPaper(answer,row);
    const rubric = fold(answer,'评分标准',true);
    // The PDF extractor puts some bullet markers on a line of their own.
    text(rubric,'pre',row.rubric.replace(/^([ \t]*[•●])[ \t]*\r?\n[ \t]*/gm,'$1 '));

    const editor = text(card,'section','');
    editor.className = 'card review-editor';
    text(editor,'h2','教师批改');
    const draft = text(editor,'div','');
    draft.className = 'draft';
    draft.setAttribute('role','status');
    const score = text(text(editor,'label','评分（满分 '+row.max_marks+'）'),'input','');
    score.type = 'number';
    score.min = 0;
    score.max = row.max_marks;
    score.step = 1;
    score.inputMode = 'numeric';
    const feedback = text(text(editor,'label','反馈'),'textarea','');
    feedback.maxLength = 3000;
    feedback.placeholder = '写给学生的反馈';
    const button = text(editor,'button','发布评分与反馈');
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
    button.addEventListener('click',()=>publish(view,row));
    return view;
  }

  function update(view,row) {
    const version = JSON.stringify([row.state,row.result]);
    if (view.version === version) return;
    view.version = version;
    const {draft} = view, result = row.result;
    const expanded = draft.querySelector('details')?.open;
    draft.replaceChildren();
    const suggested = Number.isInteger(result?.suggested_score);
    view.state = !result ? '处理中' : suggested ? '已有 AI 评分' : '待教师批改';
    const tag = text(draft,'div','');
    tag.className = 'review-tag';
    icon(tag,!result ? 'clock' : suggested ? 'sparkles' : 'pencil-check');
    text(tag,'strong',!result ? '作答已收到，正在处理。' : suggested ?
      'AI 评分 · '+result.suggested_score+' / '+row.max_marks+' 分' : '请按评分标准批改');
    if (result?.evidence) {
      const evidence = fold(draft,'查看评分依据或人工复核原因',expanded);
      const reasons = {
        'Input requires private teacher review.':'作答可能包含个人信息，已交由教师私下复核。',
        'External assessment not authorized or already reviewed.':'这份作答由教师直接批改。',
        'Grading model unavailable. Teacher review required.':'评分模型暂不可用，请根据评分标准批改。'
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
    el('review-position').textContent = (index+1)+' / '+order.length;
    const current = cards.get(id);
    el('teacher-heading').textContent = current?.label || '批改队列';
    if (!changed) return;
    el('teacher-main').scrollTop = el('reviews').scrollTop = 0;
    current?.choice.scrollIntoView({block:'nearest'});
    current?.lastField?.focus();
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
      view.ordinal = rows[i].display_name || '第 '+(i+1)+' 份';
      updateLabel(view);
      if (view.choice !== choices.children[i]) choices.insertBefore(view.choice,choices.children[i] || null);
    }
    el('queue-count').textContent = total || order.length;
    el('review-list').querySelector('h2').textContent=total>order.length ? '待批改 · 前 '+order.length+' 份' : '待批改';
    // Advance in the old slot on removal. New submissions and grading events must not steal focus.
    const slot = Math.max(0,Math.min(previousIndex,order.length-1));
    select(cards.has(selected) ? selected : order[slot] ?? null);
  }

  return {build,update,render,attachPaper};
})();
