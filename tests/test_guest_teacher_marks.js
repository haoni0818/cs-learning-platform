'use strict';

// The real adapter and class are never loaded. These fixtures exercise the
// same private, inline scripts as the teacher build.
const test=require('node:test'),assert=require('node:assert/strict');
const vm=require('node:vm'),{readFileSync}=require('node:fs'),path=require('node:path');
const source=['paper-focus','teacher-insights','teacher-marking','teacher-group','teacher-papers'].map(name=>
  readFileSync(path.join(__dirname,'../deploy/vercel',name+'.js'),'utf8'));
const tick=()=>new Promise(r=>setImmediate(r));
const roster=['CS-AAAAAAAA','CS-BBBBBBBB'];
const iso=n=>'2027-01-01T00:00:0'+n+'.123456Z';
const ids=['s24_13_q1','w22_13_q9','w23_12_q3','s25_12_q2','s22_11_q1','s23_12_q4','s26_13_q6','w25_11_q1'];
const items=[9,4,6,7,5,6,8,7].map((marks,i)=>({
  id:'9618_'+ids[i],marks,images:['data:image/png;base64,iVBORw0KGgoAAA=']
}));
const pack={format:'cs-paper-pack-v1',items};
const version=n=>({version:n,submitted:iso(0),received:iso(0),answers:Object.fromEntries(items.map(q=>[q.id,'Answer']))});

async function mount(){
  const events={},nodes=new Map(),calls=[],confirmations=[];
  const data={roster,homework:roster.map(profile=>({profile,versions:[version(1),version(2)]}))};
  const cloud={
    paperMaxima:Object.fromEntries(items.map(q=>[q.id,q.marks])),
    readPapers:async()=>structuredClone(data),
    paperQuestions:async()=>pack,
    async savePaperMarks(code,n,items,options){
      calls.push({code,n,items,options});
      const v=data.homework.find(row=>row.profile===code).versions[n-1];
      const doc={items,version:n,stamp:iso(calls.length)};
      if(options.publish){v.feedback=doc;v.draft=null;}
      else v.draft=doc;
      return structuredClone({draft:v.draft||null,feedback:v.feedback||null});
    }
  };
  function createElement(tag){
    return {
      tag,textContent:'',children:[],classList:{toggle(){}},
      get firstChild(){return this.children[0];},
      set id(key){nodes.set(key,this);},
      get value(){return this.current ?? this.firstChild?.value ?? '';},
      set value(value){this.current=value;},
      append(n){this.children.push(n);},
      setAttribute(key,value){this[key]=value;},
      addEventListener(key,fn){this[key]=fn;},
      replaceChildren(){this.children=[];delete this.current;},
      focus(){},scrollIntoView(){}
    };
  }
  const get=id=>{
    if(!nodes.has(id))createElement('div').id=id;
    return nodes.get(id);
  };
  const window={ClassCloud:cloud,confirm:msg=>{confirmations.push(msg);return window.approve;},
    matchMedia:()=>({matches:true}),
    PaperAssist:{mount(host,context){window.assist=context;},mountGroup(host,group){window.group=group;}},
    PaperScheme:{mount(host,options){window.scheme={host,options};return {update(){}};}},
    addEventListener:(key,fn)=>events[key]=fn};
  const context=vm.createContext({Reader:{time:x=>x},window,document:{getElementById:get,createElement}});
  vm.runInContext(source.slice(0,-1).join('\n'),context);
  // Obtain the very same backing sheets as the individual receipt viewer.
  let marking,versionsFor;
  const create=context.createPaperMarking;
  context.createPaperMarking=options=>{
    versionsFor=options.versionsFor;
    marking=create(options);
    return marking;
  };
  vm.runInContext(source.at(-1),context);
  // teacher.js owns the class refresh and session teardown. Exercise the
  // paper controller through the same entry points as that dashboard.
  events.refresh=window.PaperTeacher.refresh;
  get('sign-out').click=window.PaperTeacher.reset;
  const change=(id,value)=>{const e=get('paper-'+id);e.value=value;(e.onchange||e.oninput)();};
  const click=id=>get('paper-'+id).onclick();
  const open=async index=>{get('paper-accounts').children[index].onclick();await tick();};
  const warned=()=>{let yes=false;events.beforeunload({preventDefault:()=>{yes=true;}});return yes;};
  await events.refresh();await open(0);
  const entry=(q=0,i=0)=>marking.groupEntry(roster[i],versionsFor(roster[i]).at(-1),items,items[q].id);
  return {cloud,get,open,change,click,events,data,calls,window,warned,confirmations,marking,versionsFor,entry};
}

test('individual marking keeps the original scheme in its own column for the selected question',async()=>{
  const {get,change,window,open,cloud}=await mount();
  const compare=get('paper-view').children.at(-1);
  assert.match(compare.className,/paper-mark-workspace/);
  assert.equal(compare.children[0].children[0],get('paper-scheme-reference'));
  assert.equal(compare.children[1].children[1],get('paper-answer'));
  assert.equal(window.scheme.host,get('paper-scheme-reference').firstChild);
  const previous=window.scheme.options;
  change('question',items[1].id);
  assert.equal(previous.active(),false);
  assert.equal(window.scheme.options.id,items[1].id);
  let finishImages;
  cloud.paperQuestions=()=>new Promise(resolve=>{finishImages=resolve;});
  await open(1);
  const early=window.scheme.options;
  assert.equal(early.id,items[0].id);
  assert.equal(early.active(),true);
  assert.match(get('paper-image').textContent,/Loading original question/);
  finishImages(pack);
  await tick();
  assert.equal(window.scheme.options,early);
  assert.equal(early.active(),true);
});

test('batch return confirms only complete saved latest drafts and leaves failures retryable',async()=>{
  const {data,get,window,cloud,calls,events,confirmations}=await mount();
  const complete=Object.fromEntries(items.map(q=>[q.id,{mark:q.marks,comment:''}]));
  for(const row of data.homework)row.versions.at(-1).draft={version:2,items:complete,stamp:iso(1)};
  data.homework[0].versions[0].draft={version:1,items:complete,stamp:iso(1)};
  await events.refresh();
  const batch=get('paper-return-ready');
  assert.equal(batch.textContent,'Return ready marks (2)');
  await batch.onclick();
  assert.equal(calls.length,0);
  assert.match(confirmations.at(-1),/Return marks for 2 saved submissions/);
  const save=cloud.savePaperMarks;
  cloud.savePaperMarks=(...args)=>args[0]===roster[1]?Promise.reject(Object.assign(Error(),{code:'conflict'})):save(...args);
  window.approve=true;
  await batch.onclick();
  assert.equal(calls.length,1);
  assert.equal(calls[0].n,2);
  assert.equal(calls[0].options.latestOnly,true);
  assert.ok(data.homework[0].versions[0].draft);
  assert.ok(data.homework[0].versions[1].feedback);
  assert.ok(data.homework[1].versions[1].draft);
  assert.match(get('paper-status').textContent,/Returned 1 of 2/);
  cloud.savePaperMarks=save;
  await batch.onclick();
  assert.equal(calls.length,2);
  assert.equal(calls[1].code,roster[1]);
  assert.equal(batch.hidden,true);
});

test('question view keeps draft identities, flags exact disagreements and retries only failed saves',async()=>{
  const {get,click,cloud,window,calls,change,events,entry}=await mount();
  click('by-question');await tick();
  assert.equal(get('paper-accounts').hidden,true);
  const {entries,active}=window.group;
  assert.equal(entries.length,2);
  assert.equal(entries[0].edit(4,'Show working.'),true);
  assert.equal(entries[1].edit(5,'Second.'),true);
  assert.match(get('paper-group-consistency').textContent,/A and B/);
  entries[1].edit(4,'Second.');
  assert.equal(get('paper-group-consistency').textContent,'');
  await click('group-save');assert.equal(calls.length,0);
  const save=cloud.savePaperMarks;
  let fail=true;
  cloud.savePaperMarks=async(...args)=>{
    if(fail){fail=false;throw Error();}
    return save(...args);
  };
  window.approve=true;
  await click('group-save');
  assert.equal(calls.length,1);
  assert.match(get('paper-group-notice').textContent,/Saved 1 of 2/);
  assert.equal(get('paper-group-save').textContent,'Save 1 draft');
  await click('group-save');
  assert.equal(calls.length,2);
  assert.equal(new Set(calls.map(x=>x.code)).size,2);
  for(const call of calls){
    const target=entry(0,roster.indexOf(call.code));
    assert.equal(call.options.publish,false);
    assert.equal(call.items[items[0].id].comment,target.items[items[0].id].comment);
  }
  change('question',items[1].id);
  assert.equal(active(),false);
  assert.equal(window.group.entries[0].items,entries[0].items);
  click('by-student');
  assert.equal(get('paper-accounts').hidden,false);
  events.pagehide();
  assert.equal(entries[0].ownsSheet(),false);
});

test('question view masks account references on screen and keeps returned papers out of the batch',async()=>{
  const {get,click,events,data,window}=await mount();
  const answer='3 KiB · '+roster[0]+' · example@example.invalid';
  data.homework[0].versions[1].answers[items[0].id]=answer;
  const last=data.homework[1].versions[1];last.feedback=returned(last,1);
  await events.refresh();
  click('by-question');await tick();
  assert.equal(window.group.entries.length,1);
  assert.equal(window.group.entries[0].answer,answer);
  const displayed=get('paper-group-list').firstChild.children.find(n=>n.className==='pg-answer');
  assert.equal(displayed.textContent,'3 KiB · [code hidden] · [email hidden]');
  assert.equal(get('paper-group-save').hidden,true);
});

test('drafts stay separate across questions, versions and accounts, including preview and refresh',async()=>{
  const {get,open,change,click,events,calls,warned}=await mount();
  assert.equal(get('paper-mark').children.length,11);
  assert.equal(get('paper-return-marks').hidden,true);
  change('mark','0');change('comment','A'.repeat(410));
  assert.equal(get('paper-comment').value.length,400);
  assert.equal(warned(),true);
  click('next-mark');
  assert.equal(get('paper-question').value,items[1].id);
  assert.equal(get('paper-mark').value,'');
  change('mark','3');change('comment','Try again.');
  change('version','0');
  assert.equal(get('paper-comment').value,'');
  change('mark','1');
  await open(1);
  assert.equal(get('paper-mark').value,'');
  await open(0);
  assert.equal(get('paper-mark').value,'0');
  change('question',items[1].id);
  click('preview');await tick();
  assert.equal(get('paper-view').children.at(-1).children.length,1);
  await events.refresh();
  get('paper-review').open=false;get('paper-review').ontoggle();await tick();
  assert.equal(get('paper-comment').value,'Try again.');
  assert.equal(calls.length,0);
  await click('save-marks');
  assert.equal(calls[0].options.publish,false);
  assert.equal(calls[0].n,2);
  assert.equal(Object.keys(calls[0].items).length,8);
  assert.equal(calls[0].items[items[2].id].mark,null);
  assert.equal(warned(),true);
  change('version','0');
  assert.equal(get('paper-mark').value,'1');
  await click('save-marks');
  assert.equal(warned(),false);
});

test('only eight valid marks and explicit confirmation return a version, including corrections',async()=>{
  const {get,change,click,calls,confirmations,window,warned}=await mount();
  change('mark','0');await click('save-marks');
  change('mark','10');await click('return-marks');
  assert.equal(confirmations.length,0);
  for(const [i,q] of items.entries()){
    change('mark',String(q.marks));
    if(i<7)click('next-mark');
  }
  assert.equal(get('paper-return-marks').hidden,false);
  assert.equal(get('paper-grade-check').hidden,false);
  assert.equal(get('paper-grade-check').children.length,9);
  assert.equal(get('paper-accounts').firstChild.children[3].textContent,'Ready for review · 52/52');
  await click('return-marks');
  assert.equal(calls.length,1);
  assert.match(confirmations[0],/CS-AAAAAAAA.*Version 2.*52\/52/);
  assert.match(confirmations[0],/Q1 9\/9.*Q8 7\/7/);
  window.approve=true;
  await click('return-marks');
  assert.equal(calls[1].options.publish,true);
  assert.equal(calls[1].options.draftStamp,iso(1));
  assert.equal(warned(),false);
  assert.equal(get('paper-return-marks').disabled,true);
  change('comment','Corrected');change('mark','6');
  await click('return-marks');
  assert.match(confirmations.at(-1),/Replace.*51\/52/);
  assert.equal(calls[2].options.feedbackStamp,iso(2));
  assert.equal(calls[2].options.draftStamp,null);
});

test('a conflict never retries automatically or discards local edits when the class is refreshed',async()=>{
  const {cloud,get,change,click,events,calls,data}=await mount();
  change('mark','1');await click('save-marks');
  change('mark','2');change('comment','Keep this edit');
  const save=cloud.savePaperMarks;
  cloud.savePaperMarks=async()=>{throw Object.assign(Error('private'),{code:'conflict'});};
  await click('save-marks');
  assert.equal(get('paper-save-marks').disabled,true);
  const remote=data.homework[0].versions[1].draft;
  remote.stamp=iso(7);remote.items[items[0].id].mark=3;
  remote.items[items[0].id].skill=0;
  remote.items[items[1].id].comment='Another teacher edit';
  await events.refresh();
  assert.equal(get('paper-comment').value,'Keep this edit');
  assert.equal(get('paper-mark').value,'2');
  const compare=get('paper-marking').children.at(-1);
  assert.match(compare.children[1].textContent,/3\/9/);
  assert.match(compare.children[1].textContent,/Storage units/);
  compare.children.at(-1).children[0].onclick();
  assert.equal(calls.length,1);
  cloud.savePaperMarks=save;
  await click('save-marks');
  assert.equal(calls[1].options.draftStamp,iso(7));
  assert.equal(calls[1].items[items[0].id].mark,2);
  assert.equal(calls[1].items[items[0].id].skill,0);
  assert.equal(calls[1].items[items[1].id].comment,'Another teacher edit');
});

test('a slow class refresh cannot undo a newer save and a failed write leaves the draft available',async()=>{
  const {get,change,click,events,cloud,warned,data}=await mount();
  let resolve;
  const read=cloud.readPapers,stale=structuredClone(data);
  cloud.readPapers=()=>new Promise(done=>{resolve=done;});
  events.refresh();
  change('mark','7');await click('save-marks');
  cloud.readPapers=read;
  resolve(stale);await tick();
  assert.equal(get('paper-mark').value,'7');
  cloud.savePaperMarks=async()=>{throw Error('Private network details');};
  change('mark','8');await click('save-marks');
  assert.match(get('paper-mark-status').textContent,/unconfirmed/);
  assert.equal(warned(),true);
  await events.refresh();
  assert.equal(get('paper-mark').value,'8');
  assert.equal(get('paper-save-marks').disabled,false);
});

test('sign-out and role loss wipe edits and ignore a delayed write',async()=>{
  const {get,change,click,events,cloud,open,warned}=await mount();
  let finish;
  cloud.savePaperMarks=()=>new Promise(resolve=>{finish=resolve;});
  change('mark','1');change('comment','Private note');
  const saving=click('save-marks');
  assert.equal(get('paper-mark').disabled,true);
  get('sign-out').click();
  finish(null);await saving;
  assert.equal(warned(),false);
  assert.equal(get('paper-view').children.length,0);
  await events.refresh();await open(0);
  assert.equal(get('paper-comment').value,'');
  cloud.savePaperMarks=async()=>{throw Object.assign(Error(),{status:403});};
  change('mark','0');await click('save-marks');
  assert.equal(warned(),false);
  assert.equal(get('paper-view').children.length,0);
});

test('automatic practice links require a lost mark and reach class review only after an explicit return',async()=>{
  const {window,get,click,change,calls,events}=await mount();
  const label=()=>get('paper-insights').firstChild.children;
  const links=()=>get('paper-insights').children[1].children.find(node=>node.className==='paper-skills');
  assert.doesNotMatch(source.join('\n'),/paper-skill['"]|pg-skill|No recommendation|Daily practice \(optional\)/);
  change('mark','8');change('comment','Q1(a) 3/4 — Check the units.');await click('save-marks');
  assert.equal(calls[0].items[items[0].id].skill,0);
  await events.refresh();
  assert.equal(window.assist.items[items[0].id].skill,0);
  assert.equal(links(),undefined);
  change('mark','9');
  assert.equal(window.assist.items[items[0].id].skill,undefined);
  for(const [i,q] of items.entries()){
    change('question',q.id);
    change('mark',String(i===2?0:i===3?q.marks-1:q.marks));
    if(i===2)change('comment','Q3(a) 0/1 — Check unit prefixes.');
  }
  window.approve=true;
  await click('return-marks');
  assert.equal(Object.hasOwn(calls[1].items[items[0].id],'skill'),false);
  assert.equal(links().children.length,1);
  assert.match(links().firstChild.href,/^\.\/\?v=\d+#skill\/0$/);
  assert.match(label()[1].textContent,/Storage units · 1 learner$/);
  const row=get('paper-insights').children[1].children.find(node=>node.className==='paper-result');
  row.onclick();await tick();
  assert.equal(get('paper-question').value,items[2].id);
  assert.equal(get('paper-view').className,'preview');
  get('sign-out').click();
  assert.equal(get('paper-insights').children.length,0);
});

test('only the newest submission counts and comparisons require two actual returns',async()=>{
  const {get,events,data}=await mount();
  function publish(v,mark){
    v.feedback={version:v.version,stamp:iso(1),items:Object.fromEntries(items.map((q,i)=>[q.id,
      i===0?{mark,comment:'Private note',skill:23}:{mark:q.marks,comment:''}]))};
  }
  for(const row of data.homework)publish(row.versions[0],1);
  publish(data.homework[0].versions[1],5);
  await events.refresh();
  const [summary,body]=get('paper-insights').children;
  assert.match(summary.firstChild.textContent,/1 of 2 returned/);
  assert.match(summary.children[1].textContent,/Space saved · 1 learner$/);
  assert.match(body.firstChild.textContent,/1 awaiting marks · 1 of 1 scored higher/);
  const scores=body.children.filter(node=>node.className==='paper-result');
  assert.equal(scores.length,8);
  assert.equal(scores[0].children[2].firstChild.textContent,'Mean 5.0 / 9');
  assert.doesNotMatch(JSON.stringify([summary,body]),/Private note|CS-AAAAAAAA|CS-BBBBBBBB|Answer/);
});

test('assistance can only populate empty answers in the active sheet without saving or returning',async()=>{
  const {window,change,click,calls,get,open}=await mount();
  const {apply,items:live,active}=window.assist;
  const [first,second,third]=items.map(q=>q.id);
  assert.equal(apply('other',1,''),false);
  assert.equal(apply(first,10,''),false);
  assert.equal(apply(first,2,'x'.repeat(401)),false);
  change('comment','Teacher wrote this');
  assert.equal(apply(first,2,'Other'),false);
  assert.equal(apply(second,0,'Try again'),true);
  assert.equal(apply(second,2,'Try again'),false);
  assert.equal(calls.length,0);
  await click('save-marks');
  assert.equal(apply(third,3,''),true);
  assert.equal(live[third].mark,3);
  assert.equal(get('paper-save-marks').disabled,false);
  await open(1);
  assert.equal(active(),false);
  assert.equal(apply(items[3].id,2,''),false);
  assert.equal(calls.length,1);
});

test('group and assisted edits change the practice target together, even after a corrected mark',async()=>{
  const {entry,change,calls,window}=await mount();
  const id=items[0].id;
  assert.equal(window.assist.apply(id,8,'Q1(c) 0/1 — Review.'),true);
  assert.equal(entry().items[id].skill,7);
  assert.equal(entry().edit(8,'Q1(a) 3/4 — Review.'),true);
  assert.equal(entry().items[id].skill,0);
  change('comment','Q1(d)(ii) 1/2 — Review.');
  assert.equal(entry().items[id].skill,undefined);
  change('mark','9');
  assert.equal(entry().items[id].skill,undefined);
  assert.equal(calls.length,0);
});

test('opening an older draft preserves it exactly and derives missing practice links only on explicit return',async()=>{
  const {data,events,open,window,calls,click,warned}=await mount();
  const v=data.homework[0].versions.at(-1),id=items[0].id;
  const rows=Object.fromEntries(items.map(q=>[q.id,{mark:q.marks,comment:''}]));
  rows[id]={mark:8,comment:'Q1(c) 0/1 — Review.'};
  rows[items[1].id]={mark:3,comment:'Earlier manual choice.',skill:3};
  v.draft={version:v.version,stamp:iso(7),items:rows};
  await events.refresh();await open(0);
  assert.equal(warned(),false);
  assert.equal(window.assist.items[id].skill,undefined);
  await click('return-marks');
  assert.equal(calls.length,0);
  assert.equal(window.assist.items[id].skill,undefined);
  window.approve=true;
  await click('return-marks');
  assert.deepEqual({...calls[0].items[id]},{...rows[id],skill:7});
  assert.deepEqual({...calls[0].items[items[1].id]},rows[items[1].id]);
  assert.equal(warned(),false);
});

function returned(v,n){
  const rows=Object.fromEntries(items.map((q,i)=>[q.id,i===0?
    {mark:0,skill:0,comment:'Check the units.'}:{mark:q.marks,comment:''}]));
  return {version:v.version,stamp:iso(n),items:rows};
}

test('question review shares the exact individual draft and saves no other learner or publication',async()=>{
  const {window,change,entry,calls,open,get,confirmations,warned}=await mount();
  const first=entry(),second=entry(1),other=entry(0,1);
  assert.equal(first.items,window.assist.items);
  assert.equal(first.items,second.items);
  assert.notEqual(first.items,other.items);
  assert.equal(first.changed,true);
  assert.equal(first.previousMark,null);
  assert.equal(first.status(),'');
  assert.equal(await first.save(),false);
  change('comment','Keep my note');
  assert.equal(first.apply(1,'Replace this'),false);
  assert.equal(first.edit(0,'Keep my note'),true);
  assert.equal(get('paper-mark').value,'0');
  assert.equal(first.items[items[0].id].skill,0);
  assert.equal(second.apply(3,'Add a step.'),true);
  assert.equal(second.apply(4,'Overwrite'),false);
  assert.equal(other.edit(8,'Separate'),true);
  assert.equal(second.status(),'Unsaved');
  assert.equal(calls.length,0);
  assert.equal(await second.save(),true);
  assert.equal(second.status(),'Draft saved');
  assert.equal(first.dirty(),false);
  assert.equal(other.dirty(),true);
  assert.equal(warned(),true);
  assert.equal(calls.length,1);
  assert.equal(calls[0].code,roster[0]);
  assert.equal(calls[0].options.publish,false);
  assert.deepEqual({...calls[0].items[items[0].id]},{mark:0,comment:'Keep my note',skill:0});
  assert.equal(calls[0].items[items[1].id].mark,3);
  await open(1);
  assert.equal(get('paper-comment').value,'Separate');
  assert.equal(window.assist.items,other.items);
  assert.deepEqual(confirmations,[]);
});

test('single-answer reuse checks provenance, leaves other rows untouched and respects teacher edits',async()=>{
  const {entry,data,events,calls,click}=await mount();
  const [prior,last]=data.homework[0].versions;
  prior.feedback=returned(prior,1);
  last.answers[items[2].id]='Revised answer';
  await events.refresh();
  const row=entry(),another=entry(1),revised=entry(2);
  assert.equal(row.changed,false);
  assert.equal(row.previousMark,0);
  assert.equal(row.reuse(),true);
  assert.equal(row.reuse(),false);
  assert.deepEqual({...row.items[items[0].id]},prior.feedback.items[items[0].id]);
  assert.equal(another.items[items[1].id].mark,null);
  assert.equal(revised.changed,true);
  assert.equal(revised.previousMark,null);
  assert.equal(revised.reuse(),false);
  assert.equal(another.reuse(),true);
  assert.equal(another.edit(2,'My edit'),true);
  assert.equal(await row.save(),true);
  assert.deepEqual({...calls[0].options.previous},{version:1,stamp:iso(1)});
  revised.edit(1,'Not yet saved');
  prior.feedback=returned(prior,6);
  await events.refresh();
  assert.equal(entry().status(),'Check marks');
  assert.equal(row.editable(),false);
  assert.equal(await revised.save(),false);
  click('remove-copies');
  assert.equal(entry().items[items[0].id].mark,null);
  assert.equal(entry(1).items[items[1].id].comment,'My edit');
  assert.equal(await entry().save(),true);
  assert.equal(calls[1].options.previous,undefined);
});

test('question controls reject invalid, superseded or returned submissions and stop at sign-out',async()=>{
  const {marking,versionsFor,entry,events,data,get,calls}=await mount();
  const [old,last]=versionsFor(roster[0]),id=items[0].id;
  assert.equal(marking.groupEntry(roster[0],old,items,id),null);
  assert.equal(marking.groupEntry(roster[1],last,items,id),null);
  assert.equal(marking.groupEntry(roster[0],last,items,'unrelated'),null);
  assert.equal(marking.groupEntry(roster[0],last,[...items.slice(1),items[1]],id),null);
  const row=entry();
  for(const fields of [[10,''],[-1,''],[1.1,''],[null,'',0],[9,'',0],[1,'',24],[1,'a'.repeat(401)],[1,'\x01']])
    assert.equal(row.edit(...fields),false);
  assert.equal(row.dirty(),false);
  data.homework[0].versions.push(version(3));
  data.homework[1].versions[1].feedback=returned(version(2),4);
  await events.refresh();
  assert.equal(row.ownsSheet(),false);
  assert.equal(row.apply(1,''),false);
  const published=entry(0,1);
  assert.equal(published.status(),'Returned');
  assert.equal(published.edit(1,'Change'),false);
  assert.equal(await published.save(),false);
  const latest=entry();
  assert.equal(latest.edit(null,'Comment only'),true);
  get('sign-out').click();
  assert.equal(latest.ownsSheet(),false);
  assert.equal(await latest.save(),false);
  assert.equal(calls.length,0);
});

test('question draft save rejects overlapping writes and preserves uncertain or conflicting work',async()=>{
  const {entry,cloud}=await mount();
  const row=entry();
  row.edit(4,'Keep');
  let reject;
  cloud.savePaperMarks=()=>new Promise((_,fail)=>{reject=fail;});
  const pending=row.save();
  assert.equal(row.status(),'Saving…');
  assert.equal(row.edit(2,'Changed'),false);
  assert.equal(await row.save(),false);
  reject(Error());
  assert.equal(await pending,false);
  assert.equal(row.status(),'Save failed');
  assert.equal(row.dirty(),true);
  cloud.savePaperMarks=async()=>{throw Object.assign(Error(),{code:'conflict'});};
  assert.equal(await row.save(),false);
  assert.equal(row.status(),'Check marks');
  assert.equal(row.editable(),false);
  assert.equal(row.items[items[0].id].comment,'Keep');
});

test('only identical answers can carry returned marks, comments and skill zero into empty draft fields',async()=>{
  const {data,get,change,open,events,click,calls,confirmations,window}=await mount();
  const [a,b]=data.homework[0].versions;
  a.feedback=returned(a,1);
  a.draft=returned(a,2);
  a.draft.items[items[0].id]={mark:5,comment:'Private draft'};
  b.answers[items[4].id]+=' ';
  b.answers[items[6].id]='Answer\nNew line';
  await events.refresh();await open(0);
  assert.equal(get('paper-question').value,items[4].id);
  assert.deepEqual([...window.assist.changedIds],[items[4].id,items[6].id]);
  assert.equal(window.assist.comparedVersion,1);
  assert.match(get('paper-change-summary').textContent,/2 of 8/);
  assert.equal(get('paper-previous-answer').textContent,'Answer');
  change('question',items[1].id);change('comment','Comment only');
  change('question',items[2].id);change('mark','0');
  assert.equal(get('paper-copy-marks').textContent,'Use 4 unchanged marks');
  click('copy-marks');
  assert.equal(get('paper-question').value,items[4].id);
  assert.equal(get('paper-copy-marks').hidden,true);
  assert.equal(calls.length,0);
  const live=window.assist.items;
  assert.deepEqual({...live[items[0].id]},a.feedback.items[items[0].id]);
  assert.equal(live[items[1].id].mark,null);
  assert.equal(live[items[1].id].comment,'Comment only');
  assert.equal(live[items[2].id].mark,0);
  assert.equal(live[items[4].id].mark,null);
  assert.equal(live[items[6].id].mark,null);
  await click('save-marks');
  assert.deepEqual({...calls[0].options.previous},{version:1,stamp:iso(1)});
  for(const i of [1,4,6]){change('question',items[i].id);change('mark','1');}
  await click('return-marks');
  assert.match(confirmations.at(-1),/Copied from version 1 for 4 unchanged answers/);
  assert.equal(calls.length,1);
  window.approve=true;await click('return-marks');
  assert.deepEqual({...calls[1].options.previous},{version:1,stamp:iso(1)});
  assert.equal(get('paper-copy-marks').hidden,true);
  assert.equal(b.feedback.items[items[1].id].comment,'Comment only');
});

test('compare with the nearest valid earlier return of this learner only',async()=>{
  const {data,get,change,open,events,window,calls}=await mount();
  const versions=data.homework[0].versions;
  versions.push(version(3),version(4));
  const [a,b,c,d]=versions;
  a.feedback=returned(a,1);
  b.feedback=returned(b,2);
  b.answers[items[1].id]='Earlier answer';
  c.feedback=returned(c,3);
  c.feedback.items[items[0].id].mark=99;
  c.draft=returned(c,4);
  await events.refresh();await open(0);
  assert.equal(window.assist.comparedVersion,2);
  assert.deepEqual([...window.assist.changedIds],[items[1].id]);
  assert.equal(get('paper-previous-answer').textContent,'Earlier answer');
  const old=get('paper-copy-marks');
  change('version','1');
  assert.equal(window.assist.comparedVersion,1);
  assert.equal(get('paper-copy-marks').hidden,true);
  change('version','0');
  assert.equal(window.assist.comparedVersion,null);
  assert.equal(get('paper-revision').hidden,true);
  await open(1);
  assert.equal(window.assist.changedIds,null);
  old.onclick();
  assert.equal(get('paper-mark').value,'');
  assert.equal(calls.length,0);
  d.draft=returned(d,5);
  await events.refresh();await open(0);
  change('mark','1');await get('paper-save-marks').onclick();
  assert.equal(calls[0].options.previous,undefined);
});

test('stale copies require review after a correction while manually entered marks survive',async()=>{
  const {data,get,change,click,events,cloud,calls}=await mount();
  const prior=data.homework[0].versions[0];
  prior.feedback=returned(prior,1);
  await events.refresh();
  click('copy-marks');
  change('mark','6');change('comment','My own assessment');
  const save=cloud.savePaperMarks;
  cloud.savePaperMarks=async()=>{throw Object.assign(Error(),{code:'conflict'});};
  await click('save-marks');
  prior.feedback=returned(prior,8);
  prior.feedback.items[items[2].id].mark=4;
  cloud.savePaperMarks=save;
  await events.refresh();
  assert.match(get('paper-copy-note').textContent,/feedback changed/);
  assert.equal(get('paper-return-marks').disabled,true);
  assert.equal(get('paper-save-marks').disabled,true);
  await click('save-marks');assert.equal(calls.length,0);
  click('remove-copies');
  assert.equal(get('paper-mark').value,'6');
  assert.equal(get('paper-comment').value,'My own assessment');
  assert.equal(get('paper-copy-marks').textContent,'Use 7 unchanged marks');
  click('copy-marks');
  await click('save-marks');
  assert.equal(calls[0].items[items[2].id].mark,4);
  assert.deepEqual({...calls[0].options.previous},{version:1,stamp:iso(8)});
});
