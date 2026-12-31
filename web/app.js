const $=id=>document.getElementById(id), content=$('content');
const el=(tag,text,cls)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;return e;};
const add=(parent,...children)=>{parent.append(...children);return parent;};
const notice=s=>{$('notice').textContent=s;};
async function api(path,data){const r=await fetch(path,{...(data===undefined?{}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)}),signal:AbortSignal.timeout(120000)});const v=await r.json().catch(()=>null);if(!r.ok)throw Error(typeof v?.error==='string'&&v.error?v.error:'Request failed (HTTP '+r.status+')');if(v===null)throw Error('Request failed (HTTP '+r.status+')');return v;}
function action(text,fn,cls){const b=el('button',text,cls);b.type='button';b.onclick=async()=>{const hadFocus=document.activeElement===b;b.disabled=true;try{await fn();}catch(e){notice(typeof e?.message==='string'&&e.message?e.message:'Something went wrong. Please try again.');}finally{b.disabled=b.dataset.keepDisabled==='1';if(hadFocus&&b.isConnected&&document.activeElement===document.body&&!b.disabled)b.focus({preventScroll:true});}};return b;}
function field(name,type,value){const l=el('label',name), i=el(type);i.value=typeof value==='string'||Number.isFinite(value)?value:'';l.append(i);return [l,i];}
function heading(text){content.append(el('h2',text));}
const practiceStates={no_questions:'No questions assigned',not_assessed:'Not assessed',needs_practice:'Needs practice',awaiting_review:'Awaiting teacher review',verify_independence:'Independent evidence needed',independent_target_met:'Independent target met (provisional)'};
const preferenceOptions={explanation:[['no_preference','No preference'],['hint_first','Hint first'],['worked_example','Worked example'],['direct_explanation','Direct explanation']],pace:[['no_preference','No preference'],['slower','Slower'],['faster','Faster']],language:[['no_preference','No preference'],['english','English']]};
function choiceField(label,options,initial){const l=el('label',label),s=el('select');for(const [v,t] of options){const o=el('option',t);o.value=v;s.append(o);}s.value=initial;l.append(s);return [l,s];}
function learningPreferences(data){const p=el('section',undefined,'panel');p.append(el('h3','How would you like your tutor to teach?'));const fields={};for(const [k,options] of Object.entries(preferenceOptions)){const [l,s]=choiceField(({explanation:'Explanation style',pace:'Pace',language:'Language'})[k],options,(data?.preferences&&typeof data.preferences==='object'?data.preferences:{})[k]);fields[k]=s;p.append(l);}p.append(el('p','You can change these at any time. They do not affect your marks.','muted'),action('Save learning preferences',async()=>{await api('/api/learning-preferences',{preferences:Object.fromEntries(Object.entries(fields).map(([k,s])=>[k,s.value]))});notice('Preferences saved. New tutor requests will use them.');await refreshPlan();}));return p;}
function drawPlan(data){data=data&&typeof data==='object'?data:{};data={...data,types:(Array.isArray(data.types)?data.types:[]).filter(t=>t&&typeof t==='object')};const p=$('learning-plan');if(p){p.replaceChildren(el('h3','General recommendation and daily progress'));if(data.next&&typeof data.next==='object'){const q=data.next;add(p,el('strong',q.topic+' · '+q.title),el('p',q.reason+' Try this new variant independently first.'),action('Go to recommended question',()=>{openPracticeQuestion(q.question_id);}));}else p.append(el('p','No new eligible question is currently recommended. Check pending reviews or ask your teacher for more variants.'));const g=data.progress&&typeof data.progress==='object'&&Number.isFinite(data.progress.goal)&&data.progress.goal>0&&Number.isFinite(data.progress.verified_today)&&data.progress.verified_today>=0?data.progress:null;if(g){const bar=el('progress');bar.max=g.goal;bar.value=Math.min(g.verified_today,g.goal);bar.setAttribute('aria-label','Daily verified practice target');const daily=el('div',undefined,'daily-goal');add(daily,el('strong',`Daily goal · ${g.verified_today}/${g.goal} independent passes`),bar,el('small',`${Number.isFinite(g.goal_streak_days)?g.goal_streak_days:0} goal day(s) in a row · ${Number.isFinite(data.due_count)?data.due_count:0} spaced review(s) due`),el('p',g.note,'muted'));p.append(daily);}if(Number.isFinite(data.inventory_gaps)&&data.inventory_gaps>0)p.append(el('p',`${data.inventory_gaps} type(s) need additional unseen variants.`,'muted'));p.append(el('small','Independent target: two distinct teacher-confirmed candidates at 80% or above. A provisional target, not proof of exam readiness.','muted'));}
 updateStudentOverview(data);const byId=new Map(data.types.map(t=>[t.type_id,t]));for(const node of document.querySelectorAll('[data-learning-type]')){const t=byId.get(node.dataset.learningType);if(t){setTypeEvidence(node,t);node.textContent=`${t.reviewed_variants}/${t.available_variants} variants reviewed · ${t.independent_variants} independent variant(s) · ${t.unseen_variants} new variant(s)${t.retention?.due?' · REVIEW DUE':Number.isFinite(t.retention?.due_at)&&Math.abs(t.retention.due_at)<8.64e12?' · review '+new Date(t.retention.due_at*1000).toLocaleDateString('en-GB',{timeZone:'Asia/Shanghai'}):''}${t.inventory_gap?' · more questions needed':''}`;}}
 for(const node of document.querySelectorAll('[data-independent-types]')){const ids=node.dataset.independentTypes.split(',').filter(Boolean);const count=ids.filter(id=>byId.get(id)?.state==='independent_target_met').length;const progress=node.querySelector('progress');progress.value=count;node.querySelector('small').textContent=`${count}/${ids.length} types meeting independent target`;} $('pane-map')?.dispatchEvent(new Event('learning-updated'));}
let planGen=0,planAuto=false;
async function refreshPlan(autoAdvance=false){planAuto=planAuto||autoAdvance;const gen=++planGen;const learning=await api('/api/learning-plan');if(gen!==planGen)return;const advance=planAuto;planAuto=false;drawPlan(learning);await refreshStudy(learning,advance);}
const studyGoals=[['balanced','Balanced revision'],['weaknesses','Fix weak question types'],['due_review','Spaced review first'],['coverage','Cover unassessed types first']];
const studyReasons={reviewed_weakness:'Review your previous teacher feedback first.',verify_after_weakness:'Try a different variant to check your understanding.',spaced_review_due:'A spaced review is due. Try a new variant.',independent_evidence_needed:'Collect more independent evidence on a new variant.',unassessed_type:'Start with a diagnostic question.'};
const studyOutcomes={review_acknowledged:'Reviewed feedback (not a mastery check)',student_skipped:'Skipped',submitted_awaiting_review:'Submitted — awaiting teacher review',reviewed_below_target:'Reviewed — below practice target',reviewed_independent_pass:'Teacher-confirmed independent pass',reviewed_pass_not_independent:'Reviewed pass — independent evidence not established',session_ended:'Session ended',unavailable:'Evidence unavailable'};
const studyStops={time_budget_reached:'Time budget reached.',task_budget_reached:'Task budget reached.',student_stopped:'You ended this session.',no_catalog_types:'No classified question types available.',awaiting_teacher_review:'Waiting for teacher review before further verification.',additional_variants_needed:'More unseen question variants are needed.',remaining_tasks_skipped:'Remaining tasks were skipped in this session.',no_practice_due:'No new practice is due for this goal.'};
function studyNavigate(task){if(task.kind==='review_feedback'){openReviewedAttempt(task.source_attempt);return;}openPracticeQuestion(task.question_id);}
function drawStudy(data,learning){data=data&&typeof data==='object'?data:{};data={...data,steps:(Array.isArray(data.steps)?data.steps:[]).filter(s=>s&&typeof s==='object')};learning=learning&&typeof learning==='object'?learning:{};learning={...learning,types:(Array.isArray(learning.types)?learning.types:[]).filter(t=>t&&typeof t==='object')};const p=$('study-session');if(!p)return;p.replaceChildren(el('h3','Adaptive revision plan · one task at a time'));
 const session=data.session&&typeof data.session==='object'?data.session:null,current=data.current&&typeof data.current==='object'?data.current:null;
 let advancing=false;
 const change=async command=>{if(advancing)throw Error('Already updating this task.');advancing=true;const was=[...p.querySelectorAll('button')].filter(b=>b.disabled);p.querySelectorAll('button').forEach(b=>{b.disabled=true;});try{const updated=await api('/api/study-session',{op:'advance',session_id:session.id,step_id:current.id,command});drawStudy(updated,learning);}catch(e){p.querySelectorAll('button').forEach(b=>{b.disabled=was.includes(b);});throw e;}finally{advancing=false;}};
 if(session){p.append(el('p',`${studyGoals.find(x=>x[0]===session.goal)?.[1]||session.goal} · ${session.minutes} min · ${data.steps.filter(x=>x.ended!==null).length}/${data.max_steps} task budget`,'muted'));
  if(data.state==='active'&&current){const task=el('div',undefined,'panel');add(task,el('small',`Task ${current.position} · ${current.topic}`),el('strong',current.title),el('p',Object.hasOwn(studyReasons,current.reason)?studyReasons[current.reason]:''),el('p',current.kind==='practice'?'Try without help first. Ask the tutor if needed; your marks will not be penalized, but independent verification requires a new variant.':'Look at the reviewed answer and discuss it with the tutor if needed.'),action(current.kind==='practice'?'Open question':'Open reviewed answer',()=>studyNavigate(current)));
   if(current.kind==='review_feedback')task.append(action('I have reviewed the feedback',()=>change('complete_review'),'secondary'));else task.append(action(data.ready_to_advance?'Continue to next task':'Check submission and replan',()=>change('check'),'secondary'));
   task.append(action('Skip this task',()=>change('skip'),'secondary'),action('End revision session',()=>change('stop'),'secondary'));p.append(task);
  }else p.append(el('p',data.state==='expired'?'Time budget reached. Start a new plan when ready.':(Object.hasOwn(studyStops,session.reason)?studyStops[session.reason]:'Session ended.')));
  if(data.steps.length){const trace=el('details');trace.append(el('summary','Task history and evidence'));for(const step of data.steps.slice(0,50)){const result=step.current_evidence_status||step.outcome;trace.append(el('p',`${step.position}. ${step.title} — ${Object.hasOwn(studyOutcomes,result)?studyOutcomes[result]:'Current task'}`));}p.append(trace);}}
 if(!session||data.state!=='active'){const [gl,g]=choiceField('Revision goal',studyGoals,'balanced');const [tl,t]=choiceField('Time budget',[5,10,15,20,30].map(n=>[String(n),`${n} minutes`]),'15');const [fl,f]=choiceField('Focus',[['','All question types'],...learning.types.slice(0,100).map(k=>[k.type_id,`${k.topic} · ${k.title}`])],'');add(p,gl,tl,fl,action('Start revision plan',async()=>{drawStudy(await api('/api/study-session',{op:'start',goal:g.value,minutes:Number(t.value),focus_type:f.value||null}),learning);}));}
 p.append(el('small',data.note||'A plan uses teacher-reviewed evidence, not inferred emotions. Task completion does not mean mastery.','muted plan-note'));
}
let studyGen=0;
async function refreshStudy(learning,autoAdvance=false){const panel=$('study-session');if(!panel)return;const gen=++studyGen;let data=await api('/api/study-session');if(gen!==studyGen||panel!==$('study-session'))return;if(autoAdvance&&data?.ready_to_advance&&data.current&&typeof data.current==='object'&&data.session&&typeof data.session==='object'){try{data=await api('/api/study-session',{op:'advance',session_id:data.session.id,step_id:data.current.id,command:'check'});}catch(e){data=await api('/api/study-session');notice('Revision plan refreshed: '+e.message);}}if(gen===studyGen&&panel===$('study-session'))drawStudy(data,learning);}
function studySummary(data){data=data&&typeof data==='object'?data:{};const sessions=data.sessions&&typeof data.sessions==='object'?data.sessions:{};const p=el('section',undefined,'panel');p.append(el('h2','Revision planner · class activity'),el('p',`Active: ${sessions.active||0} · Ended or expired: ${sessions.ended_or_expired||0}`));for(const [key,n] of Object.entries(data.task_outcomes&&typeof data.task_outcomes==='object'?data.task_outcomes:{}).slice(0,50))p.append(el('p',`${Object.hasOwn(studyOutcomes,key)?studyOutcomes[key]:key}: ${n}`));for(const [key,n] of Object.entries(data.stop_reasons&&typeof data.stop_reasons==='object'?data.stop_reasons:{}).slice(0,50))p.append(el('small',`${Object.hasOwn(studyStops,key)?studyStops[key]:key} (${n})`));p.append(el('small',data.note,'muted'));return p;}

function status(a){const labels={pending:'Queued',running:'Processing',complete:'Awaiting teacher review',failed:'Needs teacher review'};return a.score!==null?'Teacher reviewed':(Object.hasOwn(labels,a.state)?labels[a.state]:'Submitted');}
function classOverview(data){
 data=data&&typeof data==='object'?data:{};const p=el('section',undefined,'panel');p.append(el('h2','Class question-type map'),el('p',data.note,'muted'));
 const types=(Array.isArray(data?.types)?data.types:[]).filter(t=>t&&typeof t==='object'),roster=(Array.isArray(data?.roster)?data.roster:[]).filter(x=>typeof x==='string');
 const priorities=(Array.isArray(data?.reteach_priorities)?data.reteach_priorities:[]).map(id=>types.find(t=>t.type_id===id)).filter(Boolean);
 p.append(el('p',priorities.length?'Reteach first: '+priorities.map(t=>`${t.title} (${t.counts?.needs_practice??0}/${roster.length} need practice)`).join('; '):'No reviewed weakness identified yet. Collect more evidence where needed.'));
 const wrap=el('div',undefined,'matrix-scroll'),table=el('table',undefined,'class-matrix'),head=el('thead'),hr=el('tr');
 for(const name of ['Topic / question type','Reviewed',...roster]){const th=el('th',name);th.scope='col';hr.append(th);}head.append(hr);table.append(head);
 const body=el('tbody');for(const t of types){const row=el('tr'),name=el('th');name.scope='row';add(name,el('small',t.topic),el('div',t.title));row.append(name,el('td',`${t.assessed}/${roster.length}`));
  for(const cell of (Array.isArray(t.students)?t.students:[]).filter(c=>c&&typeof c==='object')){const td=el('td',undefined,'state-'+cell.state);add(td,el('strong',Object.hasOwn(practiceStates,cell.state)?practiceStates[cell.state]:'Not assessed'),el('small',`${cell.reviewed_variants} reviewed · ${cell.independent_variants} independent`));if(cell.review_due)td.append(el('small','Spaced review due'));if(cell.inventory_gap)td.append(el('small','More new variants needed'));row.append(td);}body.append(row);}
 table.append(body);wrap.append(table);p.append(wrap);
 const plan=data?.lesson_plan;if(plan){const section=el('section',undefined,'lesson-draft');section.append(el('h3',`${plan.minutes}-minute revision lesson · draft`));const focus=(Array.isArray(plan.focus)?plan.focus:[]).filter(f=>f&&typeof f==='object').map(f=>`${f.title} (${f.needs_practice}/${f.roster_size} need practice)`);section.append(el('p',focus.length?'Focus: '+focus.join('; '):'No reviewed weakness yet. Start with diagnostic evidence.'));if(plan.diagnostic_candidates?.length)section.append(el('small','Diagnostic candidates: '+plan.diagnostic_candidates.filter(f=>f&&typeof f==='object').map(f=>f.title).join('; ')));if(plan.spaced_review_candidates?.length)section.append(el('small','Spaced review: '+plan.spaced_review_candidates.filter(f=>f&&typeof f==='object').map(f=>f.title).join('; ')));for(const phase of (Array.isArray(plan.phases)?plan.phases:[]).filter(x=>x&&typeof x==='object'))section.append(add(el('div',undefined,'lesson-phase'),el('strong',`${phase.minutes} min · ${phase.title}`),el('p',phase.task)));section.append(el('small',plan.note));p.append(section);}return p;
}
let activityTimer;
const draftControllers=new Map();
let draftEdits=0;
const draftConflict=e=>/^Draft changed in another tab\b/.test(e?.message);
function bindDraft(q,ed,help,saved,activity,status){
 if(!saved||typeof saved!=='object'||Array.isArray(saved))saved=null;
 let revision=Number.isInteger(saved?.revision)&&saved.revision>=0?saved.revision:0, last='', timer, retryTimer, retries=0, chain=Promise.resolve(), disposed=false, clean=saved?'Saved on server':'No unsaved changes', failed='';
 if(saved){try{ed.restore(saved);}catch{}if(['unknown','none_reported','used_help'].includes(saved.help_report))help.value=saved.help_report;}
 const snapshot=()=>({answer:ed.payload()===null?ed.draft.value:'',structured:ed.payload(),help_report:help.value});
 last=JSON.stringify(snapshot());status.textContent=clean;
 function flush(){
  clearTimeout(timer);
  const run=async()=>{
   if(disposed)return;
   const raw=JSON.stringify(snapshot());
   if(raw===last){if(status.textContent==='Unsaved changes')status.textContent=failed||clean;return;}
   status.textContent='Saving…';
   try{
    const res=await api('/api/drafts/save',{question_id:q.id,activity_id:activity?.id??null,payload:JSON.parse(raw),revision});
    if(!res||!Number.isInteger(res.revision)||res.revision<0)throw Error('Save not confirmed');
    revision=res.revision;last=raw;failed='';retries=0;clean=status.textContent='Saved on server';
    if(JSON.stringify(snapshot())!==last)status.textContent='Unsaved changes';
   }catch(e){failed=status.textContent='Not saved: '+e.message;
    // A transient failure must not strand the draft until the next edit:
    // retry with backoff (a version conflict needs a reload, not retries).
    if(!disposed&&!draftConflict(e)){clearTimeout(retryTimer);
     retryTimer=setTimeout(()=>flush().catch(()=>{}),Math.min(30000,5000*2**retries++));}
    throw e;}
  };
  chain=chain.catch(()=>{}).then(run);
  return chain;
 }
 function changed(){if(disposed)return;draftEdits++;status.textContent='Unsaved changes';clearTimeout(timer);clearTimeout(retryTimer);retries=0;timer=setTimeout(()=>flush().catch(()=>{}),400);}
 const online=()=>{if(!disposed&&failed&&!draftConflict({message:failed.slice(11)}))flush().catch(()=>{});};
 window.addEventListener('online',online);
 ed.node.addEventListener('input',changed);ed.node.addEventListener('change',changed);ed.node.addEventListener('draftchange',changed);help.addEventListener('change',changed);
 const controller={flush,get revision(){return revision;},dirty:()=>!disposed&&JSON.stringify(snapshot())!==last,reset:r=>{clearTimeout(timer);clearTimeout(retryTimer);retries=0;ed.clear();ed.node.dispatchEvent(new Event('draftchange'));help.value='unknown';clearTimeout(timer);revision=r;failed='';last=JSON.stringify(snapshot());clean=status.textContent='Submitted';},dispose:()=>{disposed=true;clearTimeout(timer);clearTimeout(retryTimer);window.removeEventListener?.('online',online);}};draftControllers.set(q.id,controller);return controller;
}
async function flushDrafts(){
 const results=await Promise.allSettled([...draftControllers.values()].map(c=>c.flush()));
 const errors=results.filter(r=>r.status==='rejected');
 // A conflict can be resolved by reloading. A failed save on a different
 // question must keep the editors open, regardless of question order.
 const failed=errors.find(r=>!draftConflict(r.reason))||errors[0];
 if(failed)throw failed.reason;
}
function clearDrafts(){for(const d of draftControllers.values())d.dispose();draftControllers.clear();}
window.addEventListener('beforeunload',e=>{if([...draftControllers.values()].some(c=>c.dirty())){e.preventDefault();e.returnValue='';}});

let renderGen=0;
async function render(){const gen=++renderGen;planGen++;planAuto=false;
 const before=draftEdits;
 let conflict=false;
 try{await flushDrafts();}catch(e){
  if(gen!==renderGen)return;
  if(!draftConflict(e))throw e;
  conflict=true;
 }
 if(gen!==renderGen)return;
 const data=await api('/api/view');if(gen!==renderGen)return;
 // A pending request must never remove a newer edit from a visible editor.
 if(before!==draftEdits)return notice('You edited an answer during refresh. Your work is still here. Refresh again when ready.');
 if(!data||typeof data!=='object'||Array.isArray(data))throw Error('Could not load your workspace. Please refresh.');
 const rows=v=>(Array.isArray(v)?v:[]).filter(x=>x&&typeof x==='object');
 data.attempts=rows(data.attempts);data.questions=rows(data.questions);
 data.topics=rows(data.topics).map(t=>({...t,types:rows(t.types)}));
 if(!data.drafts||typeof data.drafts!=='object'||Array.isArray(data.drafts))data.drafts={};
 if(!data.activity||typeof data.activity!=='object'||Array.isArray(data.activity))data.activity=null;
 // Fetch the learning plan before clearing the screen: a failed request
 // must leave the current workspace (and any visible work) in place
 // instead of replacing it with a blank page.
 let learning=null;
 if(data.role&&data.role!=='teacher'&&!data.activity){learning=await api('/api/learning-plan');if(gen!==renderGen)return;
  if(before!==draftEdits)return notice('You edited an answer during refresh. Your work is still here. Refresh again when ready.');}
 if(conflict){
  if(!window.confirm('Another tab saved a different version. Load the saved answers and discard conflicting edits in this tab? Choose Cancel to keep your edits here.'))
   return notice('Your edits are still here. Copy any unsaved answers before refreshing again.');
  notice('The latest saved version is shown.');
 }
 clearDrafts();clearInterval(activityTimer);resetVoice();tutorInstances.clear();content.replaceChildren();resetWorkspace(data.role);document.body.dataset.role=data.role==='teacher'?'teacher':data.role?'student':'guest';if(!data.role)return;
 if(data.role==='teacher'){
  $('heading').textContent='Teacher review';$('subtitle').textContent='Review submissions and publish marks. Agent suggestions are not grades.';
  const pending=data.attempts.filter(a=>a.score===null).length;
  const summary=el('div',undefined,'panel row');add(summary,el('strong',`${data.attempts.length} submissions · ${pending} not reviewed`),action('Refresh',render,'secondary'));content.append(summary);
  const ws=mountWorkspace(data.role,[['queue','Review queue'],['class','Class progress'],['activities','Assignments'],['agent','Agent metrics'],['knowledge','Teaching knowledge']]);const queue=ws.pane('queue'),classPane=ws.pane('class'),activitiesPane=ws.pane('activities'),agentPane=ws.pane('agent');
  try{classPane.append(classOverview(await api('/api/class-overview')));}catch(e){classPane.append(el('p','Class progress unavailable.','muted'));}
  if(data.authenticated_pilot){try{agentPane.append(evalPanel(await api('/api/eval-summary')));}catch(e){agentPane.append(el('p','Evaluation summary unavailable.','muted'));}}
  try{agentPane.append(runtimePanel(await api('/api/runtime-summary')));}catch(e){agentPane.append(el('p','Runtime summary unavailable.','muted'));}
  try{agentPane.append(strategyPanel(await api('/api/teaching-strategies')));}catch(e){agentPane.append(el('p','Strategy review unavailable.','muted'));}
  try{agentPane.append(studySummary(await api('/api/study-summary')));}catch(e){agentPane.append(el('p','Revision planner summary unavailable.','muted'));}
  activitiesPane.append(teacherActivities(data));
  try{ws.pane('knowledge').append(knowledgePanel(await api('/api/teacher-knowledge'),data.attempts));}catch(e){ws.pane('knowledge').append(el('p','Teaching knowledge unavailable.','muted'));}
  queue.append(sectionTitle('Review submissions','Teacher marks and feedback are the only published assessment.'));const reviewRecords=[];
  for(const a of [...data.attempts].sort((a,b)=>Number(a.score!==null)-Number(b.score!==null))){const p=el('article',undefined,'panel');add(p,el('div',`${a.learner} · ${a.topic} · ${status(a)}`,'label'),el('h3',a.prompt),el('div','Student answer','meta'),el('pre',a.answer),el('p',`Rubric (${a.max_marks} marks): ${a.rubric}`));
   const audit=a.last_review_audit&&typeof a.last_review_audit==='object'?a.last_review_audit:null;
   if(audit&&typeof audit.reviewer==='string'&&Number.isFinite(audit.created)&&Math.abs(audit.created)<8.64e9)p.append(el('small',`Last reviewed by ${audit.reviewer} · ${new Date(audit.created*1000).toLocaleString()}`,'muted'));
   if(a.imported_history)p.append(el('p',`Imported historical AI suggestion (unverified): ${a.imported_history.old_ai_score??'No mark'} · ${a.imported_history.old_ai_feedback}`,'muted'));
   if(a.activity)p.append(el('p',`${a.activity.mode} · ${a.activity.title}`,'meta'));
   if(a.structured?.kind==='diagram')p.append(diagramPreview(a.structured,a.answer_format?.directed===true));
   if(a.result){let v=null;try{v=JSON.parse(a.result);}catch{}if(v&&typeof v==='object'&&!Array.isArray(v))p.append(el('p',`Agent suggestion: ${v.suggested_score==null?'Abstained':v.suggested_score+'/'+a.max_marks}. ${v.evidence||''}`));else p.append(el('p',a.error||'Agent suggestion unavailable.','muted'));}
   else p.append(el('p',a.error||'No agent suggestion yet. You can still review.','muted'));
   const [ml,m]=field('Mark','input',a.score);m.type='number';m.min=0;m.max=a.max_marks;m.step=1;const [fl,f]=field('Feedback for student','textarea',a.feedback);const eligible=a.help_report==='none_reported'&&!a.prior_variant_seen&&!a.prior_tutor_contact;const confirm=el('input');confirm.type='checkbox';confirm.checked=a.teacher_confirmed===1;confirm.disabled=!eligible;const confirmation=el('label','Confirm this as an independent-assessment candidate (not proof of exam conditions)','speech-option');confirmation.prepend(confirm);const provenance=el('p',eligible?'Student reports no help; no earlier submission or tutor contact for this variant is recorded.':`Independent confirmation unavailable: help report ${a.help_report||'not recorded'}${a.prior_variant_seen?', previously attempted variant':''}${a.prior_tutor_contact?', prior tutor contact':''}.`,'muted');add(p,ml,fl,provenance,confirmation,action('Publish teacher review',async()=>{if(m.value===''||!Number.isInteger(Number(m.value))||Number(m.value)<0||Number(m.value)>a.max_marks)throw Error('Enter a valid integer mark.');await api('/api/review',{id:a.id,score:Number(m.value),feedback:f.value,independent:confirm.checked});teacherReviewDrafts.delete(a.id);notice('Teacher review published.');await render();}));preserveReviewEdits(a,m,f,confirm);reviewRecords.push({node:p,a});queue.append(p);
  }teacherQueueControls(queue,reviewRecords);return;
 }
 $('heading').textContent='Your revision journey';$('subtitle').textContent=`${data.role} · Practise, submit, and collect verified evidence.`;
 if(data.activity){renderActivity(data);return;}
 const ws=mountWorkspace(data.role,[['today','Today'],['map','Learning map'],['practice','Practice'],['history','My answers'],['preferences','Tutor settings']]);const today=ws.pane('today'),map=ws.pane('map'),practice=ws.pane('practice'),historyPane=ws.pane('history');
 const planPanel=el('section',undefined,'panel');planPanel.id='learning-plan';const studyPanel=el('section',undefined,'panel');studyPanel.id='study-session';today.append(studentOverview(learning),studyPanel,planPanel);ws.pane('preferences').append(learningPreferences(learning));
 map.append(sectionTitle('Your learning map','Every exam question type matters. Coverage and independent evidence are different.'));const filters=mapControls(map);map.append(filters.node);
 for(const t of data.topics){const p=el('article',undefined,'panel topic');p.dataset.title=t.title;const covered=el('progress');covered.max=t.total_types||1;covered.value=t.covered_types;covered.setAttribute('aria-label','Question types covered');const mastery=el('progress');mastery.max=t.total_types||1;mastery.value=t.target_met_types;mastery.setAttribute('aria-label','Question types meeting target');
  const metrics=el('div',undefined,'topic-metrics');add(metrics,add(el('div'),el('small',`${t.covered_types}/${t.total_types} types covered`),covered),add(el('div'),el('small',`${t.target_met_types}/${t.total_types} practice targets (help may have been used)`),mastery));
  const independentBox=el('div');independentBox.dataset.independentTypes=t.types.map(k=>k.id).join(',');const independentBar=el('progress');independentBar.max=t.total_types||1;independentBar.value=0;independentBar.setAttribute('aria-label','Types meeting independent target');add(independentBox,el('small','Independent evidence'),independentBar);metrics.append(independentBox);add(p,el('h3',t.title),metrics);
  for(const k of t.types){const r=el('div',undefined,'type-row');r.dataset.title=k.title;const desc=el('div');add(desc,el('strong',k.title),el('br'));const tag=el('span','Not assessed','type-state');const evidence=el('small','','type-detail');evidence.dataset.learningType=k.id;desc.append(tag,evidence);r.append(desc);if(k.question_count)r.append(action('Practise',()=>openPracticeType(k.id),'secondary'));p.append(r);}map.append(p);}
 if(data.untagged_count)map.append(el('p',`${data.untagged_count} unclassified question(s). They do not count toward the map.`,'muted'));
 practice.append(sectionTitle('Practice one question at a time','Choose a question type, work independently, and ask your tutor whenever you need help.'));practiceView=buildPractice(data,practice);
 historyPane.append(sectionTitle('My answers','Revisit teacher feedback, or ask the tutor about a previous answer.'));const history=el('section');history.id='history';historyPane.append(history);drawHistory(data);mountVoice(data.questions,data.live_available);if(ws.selected==='practice')practiceView.activate();drawPlan(learning);await refreshStudy(learning,true);
}
function questionCard(q,data,activity=null){
 const p=el('article',undefined,'panel question-card');const ed=answerEditor(q);const a=ed.draft;const last=(Array.isArray(data.attempts)?data.attempts:[]).find(a=>a&&a.question_id===q.id);const [helpLabel,help]=choiceField('Help used for this answer',[['unknown','Not specified'],['none_reported','I answered without help'],['used_help','I used help or a worked example']],'unknown');
 const prompt=el('h3',q.prompt);prompt.tabIndex=-1;add(p,el('div',`${q.topic} · ${q.max_marks} mark(s)`,'label'),prompt);
 if((Array.isArray(activity?.questions)?activity.questions:[]).find(x=>x&&x.question_id===q.id)?.attempt_id){p.append(el('p','Submitted. Feedback is available after finishing the activity.','success'));return p;}
 const saveStatus=el('small','','muted');saveStatus.setAttribute('role','status');const controller=bindDraft(q,ed,help,data.drafts?.[q.id],activity,saveStatus);
 add(p,ed.node,helpLabel,saveStatus,action('Save draft now',()=>controller.flush(),'secondary'));
 if(!activity)p.append(action('Submit answer',async()=>{if(!ed.valid())throw Error('Complete the answer first.');ed.node.inert=true;help.disabled=true;try{await controller.flush();const result=await api('/api/submit',{question_id:q.id,answer:a.value,structured:ed.payload(),help_report:help.value,activity_id:null,draft_revision:controller.revision});notice('Submitted.');if(Number.isInteger(result?.draft_revision)&&result.draft_revision>=0)controller.reset(result.draft_revision);await refreshHistory();}finally{ed.node.inert=false;help.disabled=false;}}));

 if(last)p.append(el('small',`Most recent: ${status(last)}`));
 if(!activity||activity.tutor_allowed){p.append(questionTutorPanel(q,ed,data.live_available));p.addEventListener('focusin',()=>selectQuestion(q.id));p.addEventListener('pointerdown',()=>selectQuestion(q.id));}return p;
}
function runtimePanel(r){r=r&&typeof r==='object'?r:{};const p=el('section',undefined,'panel');p.append(el('h2','Agent runtime · process-local metrics'));if(r.scope==='disabled'){p.append(el('p','External models disabled. No model usage measured.','muted'));return p;}const ms=v=>Number.isFinite(v)?`${Math.round(v)} ms`:'Not measured';for(const [kind,m] of Object.entries(r.lanes&&typeof r.lanes==='object'?r.lanes:{})){if(!m||typeof m!=='object')continue;const b=el('div',undefined,'panel');add(b,el('h3',kind==='live'?'Voice session establishment':'Text tutor'),el('p',`Active ${m.active}/${m.max_concurrent} · Waiting ${m.waiting}/${m.max_waiting} · Peak ${m.peak_active}`),el('p',`Completed ${m.completed_since_start} · Failed ${m.failed_since_start} · Rejected ${Object.values(m.rejected&&typeof m.rejected==='object'?m.rejected:{}).reduce((a,b)=>a+(Number.isFinite(b)?b:0),0)}`),el('p',`Queue p95 ${ms(m.queue_p95_ms)} · Service p50 ${ms(m.service_p50_ms)} · p95 ${ms(m.service_p95_ms)}`),el('p',`Usage reported for ${m.usage_reported_count}/${m.trace_count} retained calls · Estimated cost ${Number.isFinite(m.estimated_cost_usd)?'$'+m.estimated_cost_usd.toFixed(4):'Unknown'}`));p.append(b);}if(r.tool_calling_enabled){const t=r.tool_activity||{};const b=el('div',undefined,'panel');add(b,el('h3','Tutor tool calling · text only'),el('p',`Tutor turns started ${t.turns_started||0} · completed ${t.turns_completed||0} · failed ${t.turns_failed||0}`),el('p',`Tool success ${t.tool_success||0} · rejected ${t.tool_rejected||0}`),el('small','Provider request counts above include individual tool rounds, not just student turns. Tool success does not measure teaching quality.','muted'));for(const [name,n] of Object.entries(t))if(name.startsWith('tool_')&&!['tool_success','tool_rejected'].includes(name))b.append(el('p',`${name.slice(5)}: ${n}`));p.append(b);}for(const note of (Array.isArray(r.notes)?r.notes:[]).slice(0,50))p.append(el('small',note,'muted'));return p;}
function evalPanel(r){r=r&&typeof r==='object'?r:{};r.memory=r.memory&&typeof r.memory==='object'?r.memory:{};r.tutor=r.tutor&&typeof r.tutor==='object'?r.tutor:{};r.grading=r.grading&&typeof r.grading==='object'?r.grading:{};const p=el('section',undefined,'panel');add(p,el('h2','Agent evaluation · reference baseline'),el('p',`${r.label} · ${r.evidence_scope} · ${r.release}`,'muted'),el('p',`Memory and recommendation checks: ${r.memory.passed}/${r.memory.total}`),el('p',`Tutor cases: ${r.tutor.n}; human review still required: ${r.tutor.human_review_required}`),el('p',`Grading: ${r.grading.scored}/${r.grading.n} scored; ${r.grading.abstained} abstained; ${r.grading.errors} errors.`),el('p',`Exact on all cases: ${Number.isFinite(r.grading.exact_all_cases)?(100*r.grading.exact_all_cases).toFixed(1)+'%':'not measured'}; provider cost: not measured.`));const table=el('table'),header=el('tr');for(const t of ['Case group','Scored / total','Abstained']){const th=el('th',t);th.scope='col';header.append(th);}table.append(header);for(const [k,v] of Object.entries(r.grading_groups&&typeof r.grading_groups==='object'?r.grading_groups:{}).slice(0,50)){if(!v||typeof v!=='object')continue;const row=el('tr');add(row,el('td',k),el('td',`${v.scored}/${v.n}`),el('td',String(v.abstained)));table.append(row);}p.append(table);for(const note of (Array.isArray(r.notes)?r.notes:[]).slice(0,50))p.append(el('small',note,'muted'));return p;}
function teacherActivities(data){data=data&&typeof data==='object'?data:{};data={...data,activities:(Array.isArray(data.activities)?data.activities:[]).filter(a=>a&&typeof a==='object'),roster:(Array.isArray(data.roster)?data.roster:[]).filter(x=>typeof x==='string'),questions:(Array.isArray(data.questions)?data.questions:[]).filter(q=>q&&typeof q==='object')};const p=el('section',undefined,'panel');p.append(el('h2','Assign homework or a mock exam'));
 for(const a of data.activities)p.append(el('p',`${a.title} · ${a.learner} · ${a.mode} · ${a.submitted}/${a.total} submitted · ${a.ended!==null?'Finished':a.started!==null?'In progress':'Not started'}`));
 if(!data.roster?.length){p.append(el('p','No enrolled learners.','muted'));return p;}
 if(!data.activities_available){p.append(el('p','Assigned activities require local-only mode in this prototype.','muted'));return p;}
 const [tl,title]=field('Activity title','input','Paper 1 practice'),[ll,learner]=choiceField('Learner',data.roster.map(x=>[x,x]),data.roster[0]),[ml,mode]=choiceField('Mode',[['homework','Homework'],['exam','Timed mock exam']],'homework'),[dl,duration]=field('Exam minutes','input','20');duration.type='number';duration.min=1;duration.max=180;const check=el('input');check.type='checkbox';check.checked=true;const hl=el('label','Allow question tutor during homework','speech-option');hl.prepend(check);const fields=[];const options=el('fieldset');options.append(el('legend','Questions'));for(const q of data.questions){const c=el('input');c.type='checkbox';const l=el('label',q.prompt,'speech-option');l.prepend(c);options.append(l);fields.push([q.id,c]);}
 const sync=()=>{dl.hidden=mode.value!=='exam';check.disabled=mode.value==='exam';};mode.onchange=sync;sync();add(p,tl,ll,ml,hl,dl,options,action('Assign activity',async()=>{if(p.dataset.assigned)throw Error('This activity was already assigned. Refresh to see it before assigning another.');await api('/api/activities/create',{title:title.value,learner:learner.value,mode:mode.value,tutor_allowed:mode.value==='homework'&&check.checked,duration_seconds:mode.value==='exam'?Number(duration.value)*60:null,questions:fields.filter(([,c])=>c.checked).map(([id])=>id)});p.dataset.assigned='1';notice('Activity assigned.');await render();}));return p;
}
function renderActivity(data){const a=data.activity;a.questions=(Array.isArray(a.questions)?a.questions:[]).filter(q=>q&&typeof q==='object');const p=el('section',undefined,'panel');$('heading').textContent=a.title;$('subtitle').textContent=`${a.mode==='exam'?'Timed mock exam':'Homework'} · ${a.tutor_allowed?'Tutor allowed':'Tutor disabled'} · Local demo`;
 const done=a.questions.filter(q=>q.attempt_id).length;const count=el('p',`${a.questions.length} questions · ${done} previously submitted`);count.id='activity-count';add(p,count);content.append(p);
 if(a.started===null){p.append(el('p',a.mode==='exam'?`Time limit: ${a.duration_seconds/60} minutes. Your draft is saved to the server while you work. Submit the whole paper when done.`:'Drafts are saved while you work. Tutor access follows your teacher’s setting.'),action('Begin',async()=>{await api('/api/activities/start',{id:a.id});await render();}));return;}
 const clock=el('p','','activity-clock');p.append(clock);const section=el('section');content.append(section);
 let expired=false,finishing=false;const start=performance.now();
 function tick(){if(!Number.isFinite(a.deadline)||!Number.isFinite(a.server_time))return;const secs=Math.max(0,Math.ceil(a.deadline-a.server_time-(performance.now()-start)/1000));clock.textContent=`Time remaining: ${Math.floor(secs/60)}:${String(secs%60).padStart(2,'0')}`;if(secs<=0&&!expired){expired=true;clearInterval(activityTimer);section.inert=true;resetVoice();for(const d of draftControllers.values())d.dispose();clock.textContent='Time expired. Only drafts accepted by the server before the deadline can be submitted.';}}
 const finishButton=action('Submit whole paper',async()=>{if(finishing)return;if(!window.confirm(expired?'Submit saved drafts from before the deadline?':'Submit the whole paper? Blank questions will remain unanswered.'))return;finishing=true;section.inert=true;try{if(!expired)await flushDrafts();const result=await api('/api/activities/finish',{id:a.id});clearDrafts();notice(`Paper submitted: ${result.submitted} answered, ${result.blank} blank.`);await render();}finally{finishing=false;if(!expired)section.inert=false;}},'secondary');
 p.append(finishButton);const qmap=new Map(data.questions.map(q=>[q.id,q]));for(const aq of a.questions){const q=qmap.get(aq.question_id);if(q)section.append(questionCard(q,data,a));}tick();if(Number.isFinite(a.deadline)&&Number.isFinite(a.server_time)&&!expired)activityTimer=setInterval(tick,250);if(a.tutor_allowed&&!expired)mountVoice(data.questions.filter(q=>tutorInstances.has(q.id)),false);
}

function drawHistory(data){const history=$('history');if(!history)return;data=data&&typeof data==='object'?data:{};data={...data,attempts:(Array.isArray(data.attempts)?data.attempts:[]).filter(a=>a&&typeof a==='object'),questions:(Array.isArray(data.questions)?data.questions:[]).filter(q=>q&&typeof q==='object')};history.replaceChildren(action('Refresh history and progress',render,'secondary'));if(data.attempts.length>100)history.append(el('p','Showing the latest 100 answers.','muted'));for(const a of data.attempts.slice(0,100)){const q=data.questions.find(q=>q.id===a.question_id);const p=el('div',undefined,'panel');p.id='attempt-'+a.id;add(p,el('h3',q?.prompt||a.question_id),el('p',status(a),'meta'),el('pre',a.answer));if(a.score!=null)add(p,el('strong',q?`${a.score}/${q.max_marks} marks`:`${a.score} marks`),el('p',a.feedback||'No written feedback.'));p.append(action('Discuss with question tutor',()=>{openPracticeQuestion(a.question_id,{tutor:true});},'secondary'));p.append(tutorPanel(a));history.append(p);}}
async function refreshHistory(){const gen=renderGen;const data=await api('/api/view');if(gen!==renderGen)return;drawHistory(data);await refreshPlan(true);}

function tutorPanel(a){
 const details=el('details',undefined,'tutor');const summary=el('summary','Discuss this answer · Tutor demo');const body=el('div');const messages=el('div');const [label,input]=field('Ask a question about your submitted answer','textarea','');input.maxLength=2000;
 add(body,el('p','Scripted local demo: hints are not AI feedback or marks. Do not enter personal information.','muted'),messages,label,action('Send',async()=>{const message=input.value;if(!message.trim())throw Error('Write a question first.');await api('/api/tutor',{attempt_id:a.id,message});if(input.value===message)input.value='';await load();}));
 let version=0;
 async function load(){
  const token=++version;
  let data;
  try{data=await api('/api/tutor?attempt_id='+encodeURIComponent(a.id));}
  catch(error){if(token===version)throw error;return;}
  if(token!==version)return;
  messages.replaceChildren();
  for(const t of (Array.isArray(data?.turns)?data.turns:[]).filter(t=>t&&typeof t==='object').slice(-100))messages.append(el('p','You: '+(typeof t.question==='string'?t.question:''),'chat-user'),el('p','Tutor: '+(typeof t.reply==='string'?t.reply:''),'chat-tutor'));
 }
 details.ontoggle=()=>{if(details.open)load().catch(e=>notice(e.message));};add(details,summary,body);return details;
}

// One floating voice control, one active question context, one persistent thread per student/question.
const tutorInstances=new Map();
let currentQuestion=null, voiceController=null, speechOwner=null, voiceMount=null, speechTimer=null;
const synth=window.speechSynthesis, Recognition=window.SpeechRecognition||window.webkitSpeechRecognition;
function stopSpeech(){clearTimeout(speechTimer);speechTimer=null;if(speechOwner&&synth)synth.cancel();speechOwner=null;}
function resetVoice(){voiceController?.destroy();voiceController=null;voiceMount=null;stopSpeech();currentQuestion=null;}
function selectQuestion(id){if(!tutorInstances.has(id)||voiceController?.running)return;currentQuestion=id;voiceController?.setQuestion(id);updateVoiceContext();}
function renderTurns(node,turns){node.replaceChildren();for(const t of (Array.isArray(turns)?turns:[]).filter(t=>t&&typeof t==='object').slice(-100)){if(t.source==='voice_unverified'){node.append(el('p',typeof t.question==='string'?t.question:'','chat-user'));}else{node.append(el('p','You: '+(typeof t.question==='string'?t.question:''),'chat-user'),el('p','Tutor: '+(typeof t.reply==='string'?t.reply:''),'chat-tutor'));}}node.scrollTop=node.scrollHeight;}
function speak(text,lang,owner,done){if(!synth||typeof text!=='string'||!text.trim()){done();return;}stopSpeech();speechOwner=owner;const u=new SpeechSynthesisUtterance(text);u.lang=lang;
 // Watchdog: some browsers never fire end/error for long utterances,
 // which would stall the voice turn on "Tutor speaking…" forever.
 const finish=()=>{if(speechOwner!==owner)return;clearTimeout(speechTimer);speechTimer=null;speechOwner=null;done();};
 u.onend=u.onerror=finish;
 speechTimer=setTimeout(()=>{if(speechOwner!==owner)return;synth.cancel();finish();},Math.min(180000,10000+text.length*120));
 synth.speak(u);}
function questionTutorPanel(q,ed,external=false){
 const draft=ed.draft;
 const panel=el('section',undefined,'tutor question-tutor'),details=el('details'),summary=el('summary','Text tutor · hints and explanations'),messages=el('div',undefined,'chat-messages');messages.setAttribute('aria-live','polite');
 const [label,input]=field('Ask about this question','textarea','');input.maxLength=2000;
 const read=el('input');read.type='checkbox';read.checked=false;read.disabled=!synth;const readLabel=el('label','Read new replies aloud','speech-option');readLabel.prepend(read);
 const lang=el('select');lang.setAttribute('aria-label','Reading language');for(const [v,t] of [['en-GB','English']]){const o=el('option',t);o.value=v;lang.append(o);}
 const consent=el('input');consent.type='checkbox';const consentLabel=el('label','Adult synthetic demo only: I agree to send this question and conversation context to OpenAI.','speech-option');consentLabel.prepend(consent);
 const transfer=el('div',undefined,'panel');transfer.hidden=true;
 const annotations=el('div',undefined,'editor-feedback');annotations.hidden=true;annotations.setAttribute('aria-live','polite');
 const snapshot=()=>JSON.stringify({draft:draft.value,structured:ed.payload()});
 function clearAnnotations(){annotations.hidden=true;annotations.replaceChildren();clearTutorFocus(ed);}
 for(const event of ['input','change','draftchange'])ed.node.addEventListener(event,clearAnnotations);
 function showAnnotations(observations,sent,example){
  clearAnnotations();if(!Array.isArray(observations))return;
  if(snapshot()!==sent){annotations.hidden=false;annotations.append(el('p','Your draft changed. Ask again for hints on the current answer.','muted'));return;}
  if(!observations.length&&!example)return;
  annotations.hidden=false;if(observations.length)annotations.append(el('strong','Check these places in your draft'),el('p','Local editor hints, not a score or a complete correctness check.','muted'));
  for(const item of observations){const b=action(item.text,()=>{if(snapshot()!==sent){clearAnnotations();return;}focusTutorTarget(ed,item.target);},'editor-hint');annotations.append(b);}
  if(example)annotations.append(workedExamplePanel(example));
 }
 let busy=false,version=0;
 async function load(){const token=++version;const result=await api('/api/question-tutor?question_id='+encodeURIComponent(q.id));const turns=Array.isArray(result?.turns)?result.turns:[];if(token===version)renderTurns(messages,turns);return turns;}
 async function send(message){if(external&&!consent.checked)throw Error('Confirm synthetic demo consent first.');if(busy)throw Error('Tutor is already replying.');if(!message.trim())throw Error('Write or say a question first.');busy=true;const sent=snapshot(),data=JSON.parse(sent);clearAnnotations();transfer.hidden=true;transfer.replaceChildren();try{const result=await api('/api/question-tutor',{question_id:q.id,message,...data,synthetic_demo_consent:external&&consent.checked});await load();showAnnotations(result.observations,sent,result.worked_example);if(result.transfer_practice&&tutorInstances.has(result.transfer_practice.question_id)){transfer.hidden=false;add(transfer,el('p','Ready to check your understanding? Try a different question of this type without tutor help.'),action('Try a new independent question',()=>{if(voiceController?.running)throw Error('End the voice session first.');openPracticeQuestion(result.transfer_practice.question_id);},'secondary'));}refreshPlan().catch(()=>{});return result;}finally{busy=false;}}
 const sendButton=action('Send text',async()=>{if(voiceController?.running)throw Error('Stop voice before sending text.');const message=input.value;const result=await send(message);if(input.value===message)input.value='';if(read.checked)speak(result.reply,lang.value,`text:${q.id}`,()=>{});});
 details.addEventListener('toggle',()=>{if(details.open){selectQuestion(q.id);load().catch(e=>notice(e.message));}});
 add(details,summary,el('p',(external?'External AI synthetic demo. ':'Local scripted demo. ')+'The tutor sees the current draft, reviewed learning evidence and latest submitted answer, not the hidden rubric. Do not enter personal information. Selected tutor replies may be reviewed by the teacher for teaching-quality evaluation.','muted'),messages,annotations,transfer,label,...(external?[consentLabel]:[]),add(el('div',undefined,'row'),sendButton,readLabel,lang,action('Stop audio',stopSpeech,'secondary')));panel.append(details);
 tutorInstances.set(q.id,{q,panel,details,load,send,draft,ed});return panel;
}
function mountVoice(questions,liveAvailable){
 questions=(Array.isArray(questions)?questions:[]).filter(q=>q&&typeof q==='object');
 voiceMount=[questions,liveAvailable];
 if(liveAvailable)return mountLiveVoice(questions);
 const button=el('button','🎙 Voice tutor','global-voice');button.type='button';button.setAttribute('aria-haspopup','dialog');
 const dialog=el('dialog',undefined,'voice-dialog');dialog.setAttribute('aria-label','Voice tutor');const title=el('h2','Voice tutor');const description=el('p','Choose a question. Speech is transcribed, sent to the same question tutor, and read back aloud. This is a turn-based local demo, not a live AI model.','muted');
 const select=el('select');select.setAttribute('aria-label','Current question');const placeholder=el('option','Choose a question');placeholder.value='';select.append(placeholder);for(const q of questions){const o=el('option',q.prompt);o.value=q.id;select.append(o);}
 const lang=el('select');lang.setAttribute('aria-label','Voice language');for(const [v,t] of [['en-GB','English']]){const o=el('option',t);o.value=v;lang.append(o);}
 const consent=el('label','I understand browser recognition may send audio to its provider. Synthetic demo data only.','speech-option');const check=el('input');check.type='checkbox';consent.prepend(check);
 const state=el('p','Voice off','voice-state');state.setAttribute('role','status');const transcript=el('div',undefined,'chat-messages');transcript.setAttribute('aria-live','polite');
 const start=el('button','Start voice'),stop=el('button','Stop voice','secondary'),close=el('button','Close','secondary');[start,stop,close].forEach(b=>b.type='button');
 let running=false,rec=null,generation=0,loadVersion=0;
 function controls(){const stranded=dialog.contains(document.activeElement)&&document.activeElement!==document.body;select.disabled=running;lang.disabled=running;check.disabled=running;start.disabled=running||!select.value||!check.checked||!Recognition||!synth;stop.disabled=!running;if(stranded&&(document.activeElement===document.body||document.activeElement.disabled))(running?stop:start).focus({preventScroll:true});}
 function finish(message='Voice off'){generation++;running=false;if(rec){const old=rec;rec=null;try{old.abort();}catch{}}if(speechOwner==='global')stopSpeech();state.textContent=message;controls();}
 async function showHistory(){const token=++loadVersion,id=select.value;transcript.replaceChildren();if(!id)return;try{const turns=await tutorInstances.get(id).load();if(token===loadVersion&&id===select.value)renderTurns(transcript,turns);}catch(e){if(token===loadVersion)state.textContent=e.message;}}
 function setQuestion(id){if(running||!tutorInstances.has(id))return;select.value=id;controls();if(dialog.open)showHistory();}
 function listen(token){if(!running||token!==generation)return;const r=new Recognition();rec=r;r.lang=lang.value;r.continuous=false;r.interimResults=false;let heard=false;
  r.onresult=e=>{if(!running||token!==generation||heard)return;const message=e.results?.[0]?.[0]?.transcript;if(typeof message!=='string'||!message.trim())return;heard=true;state.textContent='Thinking…';const id=select.value;
   (async()=>{try{const result=await tutorInstances.get(id).send(message);if(token!==generation||!running)return;await showHistory();if(token!==generation||!running)return;state.textContent='Tutor speaking…';speak(result.reply,lang.value,'global',()=>listen(token));}catch(err){if(token===generation)finish(err.message);}})();};
  r.onerror=e=>{if(token===generation)finish('Recognition unavailable: '+e.error);};r.onend=()=>{if(token!==generation)return;if(rec===r)rec=null;if(!heard&&running)finish('No speech received. Start voice to retry.');};
  try{r.start();state.textContent='Listening…';}catch(e){finish('Unable to start microphone.');}}
 start.onclick=()=>{if(start.disabled)return;stopSpeech();running=true;const token=++generation;controls();listen(token);};stop.onclick=()=>finish();close.onclick=()=>{finish();dialog.close();};dialog.addEventListener('cancel',()=>finish());dialog.addEventListener('close',()=>finish());
 select.onchange=()=>{chooseVoiceQuestion(select.value);controls();showHistory();};check.onchange=controls;
 button.onclick=()=>{if(dialog.open)return;if(currentQuestion)setQuestion(currentQuestion);dialog.showModal();controls();showHistory();};
 add(dialog,title,description,el('p','Question context','label'),select,lang,consent,state,transcript,add(el('div',undefined,'row'),start,stop,close));if(!Recognition||!synth)dialog.append(el('p','This browser does not support the speech demo. The question text tutor remains available.','muted'));decorateVoiceButton(button);document.body.append(button,dialog);controls();updateVoiceContext();
 voiceController={get running(){return running;},setQuestion,destroy(){finish();dialog.remove();button.remove();}};
}
function mountLiveVoice(questions){
 const button=el('button','🎙 Live AI tutor','global-voice'),dialog=el('dialog',undefined,'voice-dialog');dialog.setAttribute('aria-label','Live AI tutor');
 const select=el('select');select.setAttribute('aria-label','Current question');const opt=el('option','Choose a question');opt.value='';select.append(opt);for(const q of questions){const o=el('option',q.prompt);o.value=q.id;select.append(o);}
 const consent=el('label','Adult developer test only: I agree to send synthetic question context and my voice to OpenAI. Do not use real student data.','speech-option');const check=el('input');check.type='checkbox';consent.prepend(check);
 const preview=el('section',undefined,'voice-draft-preview');const state=el('p','Voice off','voice-state');state.setAttribute('role','status');const text=el('pre','','chat-messages');const audio=el('audio');audio.controls=true;audio.autoplay=true;
 const start=el('button','Start Live'),stop=el('button','End voice','secondary'),close=el('button','Close','secondary');for(const b of [start,stop,close])b.type='button';let transport=null, running=false;
 function controls(){const stranded=dialog.contains(document.activeElement)&&document.activeElement!==document.body;start.disabled=running||!check.checked||!select.value||!navigator.mediaDevices||!window.RTCPeerConnection;stop.disabled=!running;select.disabled=check.disabled=running;close.disabled=running;if(stranded&&(document.activeElement===document.body||document.activeElement.disabled))(running?stop:start).focus({preventScroll:true});}
 function showPreview(){const t=tutorInstances.get(select.value);preview.replaceChildren();preview.hidden=!t;if(t)add(preview,el('strong','Current answer snapshot'),editorReadOnlyPreview(t.q,t.ed.payload(),t.draft.value));}
 function setQuestion(id){if(!running&&tutorInstances.has(id)){select.value=id;showPreview();controls();}}
 select.onchange=()=>{chooseVoiceQuestion(select.value);showPreview();controls();};check.onchange=controls;
 button.onclick=()=>{if(currentQuestion)setQuestion(currentQuestion);if(!dialog.open)dialog.showModal();controls();};
 start.onclick=()=>{if(start.disabled)return;const t0=tutorInstances.get(select.value);if(!t0){state.textContent='Choose a question first.';controls();return;}showPreview();running=true;stopSpeech();controls();text.textContent='';state.textContent='Connecting…';const id=select.value;const session=new LiveTutorTransport({request:api,onState:s=>{if(transport===session)state.textContent=s;},onCaption:s=>{if(transport!==session)return;text.textContent=s;text.scrollTop=text.scrollHeight;},onFinish:s=>{if(transport!==session)return;running=false;state.textContent=s;controls();tutorInstances.get(id)?.load().catch(()=>{});refreshPlan().catch(()=>{});}});transport=session;transport.connect(id,t0.draft.value,audio,JSON.parse(JSON.stringify(t0.ed.payload())));};
 stop.onclick=()=>transport?.stop();close.onclick=()=>dialog.close();dialog.addEventListener('cancel',e=>{if(running){e.preventDefault();transport?.stop();}});
 add(dialog,el('h2','Live AI tutor'),el('p','AI voice, not your human teacher. This is a synthetic-data prototype. The tutor sees a snapshot of the answer when you start; end the call before changing your draft.','muted'),select,preview,consent,state,audio,text,add(el('div',undefined,'row'),start,stop,close));decorateVoiceButton(button);document.body.append(button,dialog);controls();updateVoiceContext();
 voiceController={get running(){return running;},setQuestion,destroy(){transport?.stop();dialog.remove();button.remove();}};
}
window.addEventListener('pagehide',()=>{const mount=voiceMount,question=currentQuestion;resetVoice();voiceMount=mount;currentQuestion=question;});
window.addEventListener('pageshow',e=>{if(e.persisted&&voiceMount&&!voiceController){mountVoice(...voiceMount);if(currentQuestion)selectQuestion(currentQuestion);}});
render().catch(e=>notice(e.message));

/* Teacher-only observational strategy review; no learner emotion inference. */
function strategyPanel(data){
 data=data&&typeof data==='object'?data:{};
 data={...data,summaries:(Array.isArray(data.summaries)?data.summaries:[]).filter(g=>g&&typeof g==='object').slice(0,50),
  episodes:(Array.isArray(data.episodes)?data.episodes:[]).filter(e=>e&&typeof e==='object'&&e.outcome&&typeof e.outcome==='object').slice(0,100)};
 const p=el('section',undefined,'panel');
 add(p,el('h2','Adaptive teaching · reviewed strategy evidence'),el('p',data.note,'muted'),el('p',`${data.total} recorded candidate episodes · showing up to 100`));
 if(!data.episodes.length)p.append(el('p','No eligible baseline-and-tutor episodes yet. A weak, teacher-confirmed independent answer followed by text tutoring can create a review candidate.','muted'));
 for(const g of data.summaries){const b=el('div',undefined,'panel');b.append(el('h3',`${g.learner} · ${g.type_id}`));for(const s of (Array.isArray(g.strategies)?g.strategies:[]).filter(x=>x&&typeof x==='object').slice(0,20))b.append(el('p',`${String(s.strategy??'').replaceAll('_',' ')} · ${s.eligible}/${s.episodes} eligible follow-ups · Mean gain ${Number.isFinite(s.mean_gain)?(s.mean_gain*100).toFixed(1)+' percentage points':'Not measured'}`));p.append(b);}
 for(const e of data.episodes){const b=el('details',undefined,'panel');const status=String(e.outcome.status??'').replaceAll('_',' ');add(b,el('summary',`${e.learner} · ${String(e.strategy??'').replaceAll('_',' ')} · ${e.decision} · ${status}`),el('p',`Question ${e.question_id} · ${e.type_id} · ${Number.isFinite(e.started)&&Math.abs(e.started)<8.64e9?new Date(e.started*1000).toLocaleString():'Date unavailable'}`,'muted'),el('p','Selected tutor reply (not the student’s private message):','meta'),el('pre',e.reply),el('p',`Follow-up: ${status}${!Number.isFinite(e.outcome.gain)?'':` · Gain ${(e.outcome.gain*100).toFixed(1)} percentage points`}`));
 const check=el('input');check.type='checkbox';const label=el('label','I checked that this reply actually delivered the proposed teaching strategy.');label.prepend(check);
 const save=async(decision)=>{if(decision==='confirmed'&&!check.checked)throw Error('Review the actual teaching strategy first.');if(p.dataset.saving)throw Error('Another strategy review is still saving.');p.dataset.saving='1';const hadFocus=p.contains(document.activeElement);try{await api('/api/teaching-strategies',{episode_id:e.id,decision});notice('Strategy evidence review saved. No marks changed.');const next=strategyPanel(await api('/api/teaching-strategies'));p.replaceWith(next);if(hadFocus&&document.activeElement===document.body)next.querySelector('summary,button')?.focus({preventScroll:true});}finally{delete p.dataset.saving;}};
 add(b,label,add(el('div',undefined,'row'),action('Confirm delivered strategy',()=>save('confirmed')),action('Reject or revoke strategy evidence',()=>save('rejected'),'secondary')));p.append(b);}
 return p;
}
