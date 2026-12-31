'use strict';
// Only active in the signed-in student's revision workspace. No progress is
// persisted in local storage, query strings or URL fragments.
window.StudyMap=(()=>{
  const status={task:'Assigned',retry:'To correct',pending:'Unmarked',scheduled:'Scheduled',learning:'Learning',due:'Due',
                history:'Review',new:'New',unavailable:'No questions'};
  const glyph={task:'clipboard-check',retry:'pencil',pending:'clock',scheduled:'check',learning:'book-2',due:'refresh',
               history:'bulb',new:'book-2',unavailable:'info-circle'};
  const order=['task','retry','due','history','pending','scheduled','learning','new','unavailable'];
  let root,bank,data,request=0,pending,chapter=1,key='',mode='map',scope='all',page=0,returnTopic;
  let composing=false,renderPending=false;
  const add=(p,tag,cls='',s)=>{
    const e=document.createElement(tag);e.className=cls;if(s!=null)e.textContent=window.CSEnglish.text(s);p.append(e);return e;
  };
  const box=(p,cls)=>add(p,'div',cls);
  const icon=(p,g)=>{const i=add(p,'i','ti ti-'+g);i.setAttribute('aria-hidden','true');return i;};
  function button(p,label,fn,cls='',glyph){
    const b=add(p,'button',cls,label);b.type='button';b.onclick=fn;
    if(glyph)icon(b,glyph);
    return b;
  }
  const title=t=>window.StudyPlan.topicName(t);
  const chapterName=n=>String(n).padStart(2,'0')+'  '+navigation.chapterTitle(n);
  const qname=id=>navigation.describe(bank.get(id)||{id}).label;
  const realDay=d=>{
    if(typeof d!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(d))return false;
    const parsed=new Date(d+'T00:00:00Z');
    return !Number.isNaN(parsed.getTime())&&parsed.toISOString().slice(0,10)===d;
  };
  const time=d=>Math.round((Date.parse(d)-Date.parse(data.day))/86400000);
  const date=d=>realDay(d)?d.slice(5).replace('-','/'):'—';
  const until=d=>{
    if(!realDay(d)||!realDay(data.day))return '—';
    const diff=time(d);
    return diff<0?'Overdue':diff===0?'Today':diff===1?'Tomorrow':date(d);
  };
  const visible=()=>root&&!root.hidden&&!el('revision').hidden&&!leaving&&role==='student';
  const rank=r=>{const i=order.indexOf(r.status);return i<0?order.length:i;};
  const chapters=()=>[...new Set(data.topics.map(x=>x.chapter))].sort((a,b)=>a-b);
  const entries=n=>data.topics.filter(t=>t.chapter===n);
  function mount(p){root=p;}
  function ready(catalog){bank=catalog;if(visible())refresh();}
  function open(){
    if(!visible())return;
    // Returning from a paper is a local navigation action. Resolve it before
    // fetching updates so a late response cannot undo the next selection.
    if(data&&returnTopic){
      const target=returnTopic;
      returnTopic=null;
      navigate(target);
    }
    if(!bank&&!root.firstChild)add(root,'p','sm-note','Loading questions…').setAttribute('role','status');
    refresh();
  }
  function refresh(){
    if(!visible()||!bank||document.hidden)return;
    if(pending){pending.again=true;return;}
    const id=++request;
    const run=pending={again:false};
    if(!data){root.replaceChildren();add(root,'p','sm-note','Loading practice records…').setAttribute('role','status');}
    api('/v1/study-map').then(result=>{
      if(id!==request||!visible())return;
      // Validate before assigning: a malformed payload must take the
      // refresh-failure path, not replace the good map data with junk
      // that crashes every later render/navigation.
      if(!result||typeof result!=='object'||!Array.isArray(result.topics))
        throw Error('Malformed study map');
      result={...result,topics:result.topics
        .filter(t=>t&&typeof t==='object'&&typeof t.topic==='string')
        .map(t=>{const review=t.review&&typeof t.review==='object'&&typeof t.review.due_on==='string'?t.review:null;
          return {...t,questions:(Array.isArray(t.questions)?t.questions:[])
            .filter(q=>q&&typeof q==='object'),review,
            status:t.status==='scheduled'&&!review?'learning':t.status};})};
      const changed=JSON.stringify(result)!==JSON.stringify(data);
      data=result;
      if(!data.topics.length){
        root.replaceChildren();add(root,'p','sm-note','No topics available yet.');return;
      }
      if(returnTopic){
        const focus=data.topics.find(t=>t.topic===returnTopic);
        returnTopic=null;
        if(focus){navigate(focus.topic);return;}
      }
      if(!data.topics.some(t=>t.topic===key)){
        const current=entries(chapter).filter(t=>t.questions.length);
        const first=current[0]||data.topics.find(t=>t.questions.length)||data.topics[0];
        key=first.topic;chapter=first.chapter;
      }
      root.querySelector('.sm-refresh-error')?.remove();
      if(changed||!root.querySelector('.sm-banner'))render(true);
    }).catch(()=>{
      if(id!==request||leaving)return;
      // A background refresh must not wipe a map the student is reading.
      if(data&&root.querySelector('.sm-banner')){
        if(!root.querySelector('.sm-refresh-error')){
          const err=box(root,'sm-note sm-refresh-error');err.setAttribute('role','status');
          add(err,'p','','Could not refresh your map. Showing your last loaded map.');
          button(err,'Reload',refresh,'sm-link','refresh');
        }
        return;
      }
      data=null;root.replaceChildren();
      const err=box(root,'sm-note');add(err,'p','','Could not load your map. Try again.');
      button(err,'Reload',refresh,'sm-link','refresh');
    }).finally(()=>{
      if(pending===run)pending=null;
      if(run.again&&visible())refresh();
    });
  }
  function navigate(topic,focus=false){
    const t=data.topics.find(t=>t.topic===topic);
    if(!t)return;
    key=t.topic;chapter=t.chapter;mode='map';page=0;
    render();
    const node=root.querySelector('.sm-stop[aria-pressed=true]');
    if(node){
      node.scrollIntoView({block:'nearest',inline:'center'});
      if(focus)node.focus({preventScroll:true});
    }
  }
  function selectChapter(n){
    const items=entries(n);
    const first=[...items].sort((a,b)=>rank(a)-rank(b))[0];
    if(first)navigate(first.topic);
    root.querySelector('.sm-chapter')?.focus({preventScroll:true});
  }
  function hero(){
    const wrap=box(root,'sm-banner');
    const art=add(wrap,'img','sm-beacon');art.alt='';art.src='/ui/meadow.svg';
    const text=box(wrap,'sm-intro');
    add(text,'small','','CAMBRIDGE 9618   /   AS');
    add(text,'h2','',mode==='calendar'?'Schedule':mode==='parts'?'Part review':'Topic map');
    add(text,'p','',mode==='calendar'?'Plan your next review by topic.':mode==='parts'?
      (data.part_count?'Reviewed '+data.part_count+' parts · '+data.improved_parts+' improved':'See feedback by part and retry the original question.'):
      (Number.isFinite(data.topic_count)?data.topic_count:data.topics.length)+' topics · '+(Number.isFinite(data.graded)?data.graded:0)+' / '+(Number.isFinite(data.mapped)?data.mapped:0)+' marked sets');
    const tabs=box(text,'sm-mode');
    for(const [value,label] of [['map','Topic path'],['parts','Part review'],['calendar','Schedule']]){
      const b=button(tabs,label,()=>{
        mode=value;scope=value==='parts'?'weak':'all';render();
        root.querySelector('.sm-mode [aria-pressed=true]').focus({preventScroll:true});
      });
      b.setAttribute('aria-pressed',String(mode===value));b.dataset.mode=value;
      if(value==='calendar'&&data.due)add(b,'b','',data.due);
      if(value==='parts'&&data.weak_parts)add(b,'b','',data.weak_parts);
    }
  }
  function toolbar(){
    const tools=box(root,'sm-tools');
    const strip=box(tools,'sm-strip');
    const prev=button(strip,'',()=>selectChapter(chapter-1),'sm-arrow','arrow-left');
    prev.disabled=!chapters().includes(chapter-1);prev.setAttribute('aria-label','Previous chapter');
    const select=add(strip,'select','sm-chapter');select.setAttribute('aria-label','Choose chapter');
    const groups=[1,2].map(p=>{const g=add(select,'optgroup');g.label='Paper '+p;return g;});
    for(const c of chapters()){
      const n=entries(c).filter(t=>['task','due','retry'].includes(t.status)).length;
      groups[c<=8?0:1].append(new Option(chapterName(c)+(n?' · '+n+' to practise':''),String(c)));
    }
    select.value=String(chapter);select.onchange=()=>selectChapter(Number(select.value));
    const next=button(strip,'',()=>selectChapter(chapter+1),'sm-arrow','arrow-right');
    next.disabled=!chapters().includes(chapter+1);next.setAttribute('aria-label','Next chapter');
    const search=box(tools,'sm-search');
    icon(search,'search');
    const find=add(search,'input','');find.type='search';find.placeholder='Find topics, e.g. SQL';find.autocomplete='off';find.spellcheck=false;find.autocapitalize='none';find.enterKeyHint='search';
    find.setAttribute('aria-label','Search topics');
    const results=box(search,'sm-results');results.hidden=true;
    find.oninput=e=>{
      if(e?.isComposing)return;
      const term=find.value.normalize('NFKC').trim().toLowerCase().replace(/\s+/g,' ')
        .replace(/\bch(?:apter)?\.?\s*0*(\d+)\b/g,'chapter $1');
      results.replaceChildren();results.hidden=!term;
      if(!term)return;
      const chapterNumbers=[];
      const keyword=term.replace(/\bchapter (\d+)\b/g,(_,n)=>{
        chapterNumbers.push(Number(n));
        return ' ';
      }).trim().replace(/\s+/g,' ');
      let shown=0;
      for(const row of data.topics){
        if(shown>=20)break;
        if(chapterNumbers.some(n=>n!==Number(row.chapter)))continue;
        if(!(title(row.topic)+' '+row.topic+' '+chapterName(row.chapter)+' chapter '+row.chapter+' ch'+row.chapter).normalize('NFKC').toLowerCase().replace(/\s+/g,' ').includes(keyword))continue;
        shown++;
        const b=button(results,'',()=>navigate(row.topic,true));
        add(b,'strong','',title(row.topic));add(b,'small','',chapterName(row.chapter));
      }
      if(!results.childElementCount)add(results,'p','','No matching topics');
    };
    search.onfocusout=e=>{if(!search.contains(e.relatedTarget))results.hidden=true;};
    find.addEventListener('compositionstart',()=>{composing=true;});
    find.addEventListener('compositionend',()=>{composing=false;find.oninput();
      if(renderPending){renderPending=false;render(true);}});
    find.onfocus=()=>{if(find.value)find.oninput();};
    search.onkeydown=e=>{
      if(e.isComposing||e.keyCode===229)return;
      if(e.key==='Escape'){find.focus();results.hidden=true;}
      if(e.key==='Enter'&&e.target===find&&!results.hidden)results.querySelector('button')?.click();
      if(e.key==='ArrowDown'&&!results.hidden){e.preventDefault();(e.target===find?results.querySelector('button'):e.target.nextElementSibling)?.focus();}
      if(e.key==='ArrowUp'&&!results.hidden){e.preventDefault();(e.target===find?find:e.target.previousElementSibling||find).focus();}
    };
  }
  function trail(host){
    const panel=box(host,'sm-trail');
    const list=entries(chapter);
    const top=box(panel,'sm-trackhead');
    add(top,'strong','','Paper '+(chapter<9?'1':'2'));
    add(top,'span','',list.length+' topics');
    const rail=box(panel,'sm-rail');
    list.forEach((t,index)=>{
      const current=t.topic===key;
      const b=button(rail,'',()=>navigate(t.topic,true),'sm-stop');
      b.dataset.state=t.status;b.setAttribute('aria-pressed',String(current));
      b.setAttribute('aria-controls','sm-detail');
      const stamp=box(b,'sm-orb');
      if(t.status==='new')add(stamp,'b','',index+1);else icon(stamp,Object.hasOwn(glyph,t.status)?glyph[t.status]:'info-circle');
      const desc=box(b,'sm-desc');
      add(desc,'strong','',title(t.topic));
      add(desc,'span','',t.status==='new'?t.questions.length+' exam questions':
        t.status==='scheduled'?until(t.review.due_on)+' · Review':Object.hasOwn(status,t.status)?status[t.status]:'');
      if(current)icon(b,'chevron-right');
    });
    rail.onkeydown=e=>{
      if(!['ArrowLeft','ArrowUp','ArrowRight','ArrowDown'].includes(e.key))return;
      const i=list.findIndex(t=>t.topic===key);
      const next=list[i+(['ArrowDown','ArrowRight'].includes(e.key)?1:-1)];
      if(next){e.preventDefault();navigate(next.topic,true);}
    };
  }
  function openQuestion(t,q){
    if(!visible()||!q||!bank.has(q.question_id))return;
    guide(t.topic,q);
    if(q.pending_id)return navigation.openAttempt(q.question_id,q.pending_id);
    if(t.kind==='set'&&q.question_id===t.target)return window.PracticeSets.launch(t.target);
    return navigation.openPractice(null,q.question_id);
  }
  function guide(topic,q,fromParts=false,fromProgress=false,fromMedals=false,onBack=null,backLabel='Daily focus'){
    if(!root||!q||!bank?.has(q.question_id))return;
    const strip=el('sm-context');
    strip.replaceChildren();
    const back=button(strip,onBack?backLabel:fromMedals?'Paper badges':fromProgress?'Progress':fromParts?'Part review':'Topic map',()=>{
      if(el('navigator').inert)return;
      if(onBack){onBack();return;}
      if(fromMedals){window.Community.achievements(topic);return;}
      if(fromProgress){window.SkillProgress.show(topic);return;}
      if(fromParts){mode='parts';returnTopic=null;}
      else returnTopic=topic;
      window.StudyPlan.go('map');
    },'sm-back');
    back.prepend(icon(document.createDocumentFragment(),'arrow-left'));
    add(strip,'span','',title(topic)+(q.focus?' · '+q.focus:''));
    strip.dataset.question=q.question_id;strip.hidden=false;
  }
  function note(t){
    const d=t.review;
    if(t.status==='task')return t.kind==='set'?'Required question in your set':'Your teacher has assigned a follow-up.';
    if(t.status==='retry')return t.questions.some(q=>q.attempt_id&&q.parts?.some(p=>p.weak))?
      'Some parts scored below 80%. Check the feedback before correcting them.':'An overall mark was below 80%. Read the feedback and try again.';
    if(t.status==='pending')return 'Review paused until the latest submission has a mark.';
    if(t.status==='history')return t.tracked?'Your previous records flagged this topic.':'You lost marks here before. Try the question again.';
    if(t.status==='unavailable')return 'No verified question yet. Choose another topic.';
    if(d)return date(d.anchor_on)+(d.basis==='parts'?' · All relevant parts reached ':' · Overall mark reached ')+'80%. '+(t.status==='due'?'You can practise again now.':'Review on '+until(d.due_on)+'.');
    return 'Choose an exam question. Check the part you want to focus on and submit the full answer.';
  }
  function actions(host,t,q,primary){
    const actions=box(host,'sm-actions');
    if(q.pending_id){
      button(actions,'See submission',()=>openQuestion(t,q),'sm-link','clock');
    }else{
      const label=t.kind==='set'&&q.question_id===t.target?'Open set':q.attempt_id?'Redo question':primary?'Start':'Practise';
      button(actions,label,()=>openQuestion(t,q),primary?'sm-cta':'sm-link','arrow-right');
    }
    if(q.attempt_id){
      button(actions,'Feedback',()=>{guide(t.topic,q);navigation.openAttempt(q.question_id,q.attempt_id);},'sm-link');
      if(q.discussion_count)button(actions,'Class tips '+q.discussion_count,()=>window.Community.open({id:q.attempt_id,question_id:q.question_id}),'sm-link','messages');
    }
  }
  function card(p,t,q,first){
    const r=box(p,first?'sm-feature':'sm-question');
    const line=box(r,'sm-caption');
    add(line,'strong','',qname(q.question_id)+(Number.isFinite(q.max_marks)?' · '+q.max_marks+' marks':''));
    if(q.pending_id)add(line,'span','sm-tag','Submitted');
    else if(q.attempt_id)add(line,'span','sm-tag',q.score+' / '+q.max_marks+' marks');
    else if(q.seen)add(line,'span','sm-tag','Related question attempted');
    else if(first)add(line,'span','sm-tag',t.kind==='transfer'?'Skill check':'Suggested');
    if(q.focus)add(r,'p','sm-focus',q.focus);
    window.PartPractice.badges(r,q.parts);
    if(q.sibling)add(r,'p','sm-micro','A similar version is on file. Use this question ID to review it.');
    if(q.attempt_id)add(r,'p','sm-micro',date(q.day)+' · '+(q.source==='teacher'?'Teacher':'AI')+' · Total '+q.score+' / '+q.max_marks+' marks');
    actions(r,t,q,first);
  }
  function detail(host,t){
    const panel=box(host,'sm-detail');panel.id='sm-detail';panel.dataset.state=t.status;
    const head=box(panel,'sm-head');
    add(head,'h3','',title(t.topic));
    add(head,'span','sm-state',Object.hasOwn(status,t.status)?status[t.status]:'');
    add(panel,'p','sm-blurb',note(t));
    const pick=t.questions.find(q=>q.question_id===t.target)||t.questions.find(q=>q.pending_id);
    if(pick)card(panel,t,pick,true);
    const tools=box(panel,'sm-actions sm-tools-topic');
    if(t.progress)button(tools,'See progress',()=>window.SkillProgress.show(t.topic),'sm-link','chevron-right');
    button(tools,'Cards',()=>window.Community.practiceTopic(t.topic),'sm-link sm-cards','stack-2');
    const write=button(tools,'Create card',()=>window.Community.shareCard(t.topic),'sm-link sm-write','pencil');
    write.setAttribute('aria-label','Create card · '+title(t.topic));
    if(t.related){
      const b=button(panel,'',()=>navigate(t.related.topic,true),'sm-related');
      icon(b,'bulb');
      const caption=box(b,'sm-desc');
      add(caption,'strong','','Related · '+title(t.related.topic));
      add(caption,'span','',t.related.why);
      icon(b,'chevron-right');
    }
    const others=t.questions.filter(q=>q!==pick).sort((a,b)=>Number(!!b.pending_id)-Number(!!a.pending_id)||Number(!!b.attempt_id)-Number(!!a.attempt_id));
    if(others.length){
      const summary=box(panel,'sm-subhead');
      add(summary,'h4','','More papers');
      add(summary,'span','',others.length+' questions');
      for(const q of others.slice(0,(page+1)*4))card(panel,t,q,false);
      if(others.length>(page+1)*4)button(panel,'Show more',()=>{
        const shown=(page+1)*4;page++;render();
        const more=[...root.querySelectorAll('.sm-detail .sm-link')].find(n=>n.textContent.includes('Show more'));
        const cards=root.querySelectorAll('.sm-detail .sm-question');
        (more||cards[shown]?.querySelector('button')||cards[cards.length-1]?.querySelector('button'))
          ?.focus({preventScroll:true});
      },'sm-link','chevron-down');
    }
    add(panel,'p','sm-disclaimer','Reviews use relevant part marks when available, otherwise the total. Related versions count once.');
  }
  function calendar(){
    const all=data.topics.filter(t=>t.review).sort((a,b)=>a.review.due_on.localeCompare(b.review.due_on));
    const wrap=box(root,'sm-calendar');
    const h=box(wrap,'sm-head');add(h,'h3','','Review schedule');
    const choose=value=>{scope=value;render();root.querySelector('.sm-calendar [aria-pressed=true]')?.focus({preventScroll:true});};
    const reset=button(h,'All '+all.length,()=>choose('all'),'sm-link');reset.setAttribute('aria-pressed',String(scope==='all'));
    const days=box(wrap,'sm-week');
    for(let i=0;i<7;i++){
      const base=Number.isFinite(Date.parse(data.day))?Date.parse(data.day):Math.floor(Date.now()/86400000)*86400000;
      const d=new Date(base+i*86400000);
      const amount=all.filter(t=>i===0?time(t.review.due_on)<=0:time(t.review.due_on)===i).length;
      const b=button(days,'',()=>choose(i),'sm-date');
      add(b,'span','',i?''+'SMTWTFS'[d.getUTCDay()]:'Today');
      add(b,'strong','',d.getUTCDate());
      add(b,'small','',amount?amount+' items':'—');
      b.setAttribute('aria-pressed',String(scope===i));
      b.setAttribute('aria-label',date(d.toISOString().slice(0,10))+', '+amount+' topics'+(i===0?', including overdue':''));
      if(amount)b.classList.add('sm-due');
    }
    const list=all.filter(t=>scope==='all'||(scope===0?time(t.review.due_on)<=0:time(t.review.due_on)===scope));
    if(!list.length){
      const empty=box(wrap,'sm-no');
      add(empty,'strong','',all.length?'Nothing scheduled':'No reviews yet');
      add(empty,'p','',all.length?'Try a different date or see all reviews.':'Score at least 80% on all relevant parts to schedule a review for the next day. A total is used if part marks are unavailable.');
      if(all.length)button(empty,'See all',()=>choose('all'),'sm-link','arrow-right');
      else button(empty,'Choose topic',()=>navigate(key),'sm-link','arrow-right');
    }
    for(const row of list){
      const b=button(wrap,'',()=>navigate(row.topic,true),'sm-review');
      const d=row.review;
      add(b,'span','sm-when',until(d.due_on));
      const desc=box(b,'sm-desc');
      add(desc,'strong','',title(row.topic));
      add(desc,'span','',chapterName(row.chapter)+' · '+d.interval+' days · '+(d.basis==='parts'?'Part':'Question'));
      add(b,'span','sm-original',qname(d.prior_question_id));
      icon(b,'chevron-right');
    }
    const explain=add(wrap,'details','sm-policy');
    add(explain,'summary','','How are reviews scheduled?');
    add(explain,'p','','Intervals in Shanghai time: '+data.intervals.join(', ')+' days. Get 80% on each relevant part at review to extend the interval. If part marks are missing, the total is used. Early practice does not delay a review. Below 80% resets it. Progress at most once per day.');
    add(explain,'p','','A question can cover several topics. Your home page combines duplicates. Pending answers pause reviews and mark changes update them.');
  }
  function render(keepSearch=false){
    if(!visible()||!data)return;
    // A background refresh must not recreate the search input mid-IME
    // composition; replay it once composition ends.
    if(keepSearch&&composing&&root.contains(document.activeElement)){renderPending=true;return;}
    const query=keepSearch&&root.querySelector('.sm-search:focus-within input');
    // A background refresh re-renders the whole map; remember which control
    // had focus so keyboard users are not dropped back to the document.
    const active=keepSearch&&root.contains(document.activeElement)?document.activeElement:null;
    const restoreFocus=()=>{
      if(!focusKey||document.activeElement!==document.body)return;
      const candidates=[...root.querySelectorAll('button,select,input,summary')];
      const same=candidates.filter(n=>n.tagName===focusKey.tag&&n.className===focusKey.cls&&!n.disabled);
      const target=same.find(n=>focusKey.pressed!=null&&n.getAttribute('aria-pressed')===focusKey.pressed&&
          (n.textContent||'').trim().slice(0,60)===focusKey.text)
        ||same.find(n=>focusKey.label&&n.getAttribute('aria-label')===focusKey.label)
        ||same.find(n=>(n.textContent||'').trim().slice(0,60)===focusKey.text)
        ||(same.length===1?same[0]:null);
      target?.focus({preventScroll:true});
    };
    const focusKey=active&&!query?{
      cls:active.className,tag:active.tagName,
      pressed:active.getAttribute?.('aria-pressed'),
      label:active.getAttribute?.('aria-label'),
      text:(active.textContent||'').trim().slice(0,60)}:null;
    root.replaceChildren();hero();
    if(mode==='calendar'){calendar();restoreFocus();return;}
    if(mode==='parts'){
      const launch=(p,feedback)=>{
        if(!visible()||!bank.has(p.question_id))return;
        const clue=(p.focus||'').split(' · ').slice(1).join(' · ');
        guide(p.topic||'Past paper',{...p,focus:p.part+(clue?' · '+clue:'')},true);
        if(feedback||p.pending_id)return navigation.openAttempt(p.question_id,feedback?p.attempt_id:p.pending_id);
        navigation.openPractice(null,p.question_id);
      };
      window.PartPractice.render(root,data,scope,{qname,title,launch,
        topic:t=>navigate(t||key,true),choose:value=>{scope=value;render();
          root.querySelector('.pm-filters [aria-pressed=true]')?.focus({preventScroll:true});}});
      restoreFocus();
      return;
    }
    toolbar();
    const split=box(root,'sm-split');
    trail(split);
    detail(split,data.topics.find(t=>t.topic===key));
    if(query){
      const find=root.querySelector('.sm-search input');
      find.value=query.value;find.focus({preventScroll:true});
      find.setSelectionRange(query.selectionStart,query.selectionEnd);
    }else restoreFocus();
    requestAnimationFrame(()=>{
      const active=root.querySelector('.sm-stop[aria-pressed=true]');
      if(!active||!visible())return;
      const parent=active.parentElement;
      if(parent.scrollWidth>parent.clientWidth)parent.scrollLeft=active.offsetLeft-parent.clientWidth/2+active.offsetWidth/2;
      if(parent.scrollHeight>parent.clientHeight)parent.scrollTop=active.offsetTop-parent.clientHeight/2+active.offsetHeight/2;
    });
  }
  function parts(){
    returnTopic=null;mode='parts';scope='weak';window.StudyPlan.go('map');render();
  }
  function toTopic(topic){returnTopic=topic;window.StudyPlan.go('map');}
  return {mount,ready,open,refresh,guide,parts,toTopic};
})();
