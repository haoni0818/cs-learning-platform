'use strict';

const test=require('node:test'),assert=require('node:assert/strict');
const vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const fixture=require('./weekly_fixture');
const read=name=>fs.readFileSync(path.join(__dirname,'../deploy/vercel/'+name+'.js'),'utf8');
const source=read('cloud').replace('/*CLASS_WEEKS*/null',()=>read('weekly-cloud')).replace('__PUBLIC_PROJECT__','weekly-test');
const root='https://firestore.googleapis.com/v1/projects/weekly-test/databases/(default)/documents';
const copy=x=>JSON.parse(JSON.stringify(x));
const sample=(course='g11',week=2)=>({course,year:2026,week,title:'Example',questions:['Convert bytes','Pixel data'],
  maxima:[2,4],due:'2027-01-03',policy:'hints',open:true});
const cards=['One\nTwo\nThree','Four\nFive\nSix'],answers=['7 KiB','1600 bytes'],help=['none','hint'];
async function client(db,who=0,overrides={}){
  const user=db.members[who],student=user.role==='student';
  const ctx={window:{},URL,location:new URL('https://fixture.invalid/#weekly'),
    sessionStorage:{removeItem(){}},AbortController,setTimeout,clearTimeout,...overrides};
  ctx.fetch=async(url,params)=>{
    const reply=(data,status=200)=>({ok:status===200,status,json:async()=>data});
    if(url.includes('accounts:signInWithPassword?'))return reply({localId:user.uid,idToken:'synthetic'});
    assert.ok(url.startsWith(root));assert.equal(params.headers.Authorization,'Bearer synthetic');
    try{
      if(params.method==='POST'){
        const body=JSON.parse(params.body);
        if(url.endsWith(':runQuery'))return reply(db.query(url.slice(root.length+1),body,user));
        assert.equal(url,root+':commit');
        return reply(db.commit(body.writes,user));
      }
      const key=url.slice(root.length+1).split('?')[0];
      if(!url.includes('?pageSize='))return reply(db.read(key));
      const documents=db.list(key),mask=new URL(url).searchParams.getAll('mask.fieldPaths');
      if(mask.length)for(const d of documents){
        for(const k of Object.keys(d.fields))if(!mask.includes(k))delete d.fields[k];
      }
      return reply({documents});
    }catch(e){if(!e.status)throw e;return reply({error:{status:e.status===409?'ALREADY_EXISTS':'DENIED'}},e.status);}
  };
  vm.createContext(ctx);
  vm.runInContext(read('weekly'),ctx);
  vm.runInContext(read('weekly-process'),ctx);
  vm.runInContext(source,ctx);
  const cloud=ctx.window.ClassCloud;
  await cloud[student?'studentLogin':'teacherLogin'](user.code,'test');
  return {ctx,cloud,W:ctx.window.Weekly,api:cloud.weekly(user.course)};
}
async function lesson(db){
  const teacher=await client(db,3),pupil=await client(db);
  await teacher.api.publish(sample(),cards);
  const [s]=await pupil.api.sheets();
  return {teacher,pupil,s};
}
test('both grades can use the same school year and week without touching Week 1 or each other',async()=>{
  const db=fixture(),{pupil,teacher,s}=await lesson(db);
  const twelfth=teacher.cloud.weekly('g12');
  await twelfth.publish({...sample('g12'),title:'Methods'},cards);
  await teacher.api.publish(sample('g11',3),cards);
  assert.deepEqual(copy((await pupil.api.sheets()).map(a=>a.week)),[3,2]);
  const g12=await client(db,2);
  const [book]=await g12.api.sheets();
  assert.equal(book.title,'Methods');
  assert.throws(()=>pupil.cloud.weekly('g12'));
  await assert.rejects(pupil.api.work(book));
  await assert.rejects(pupil.api.roster(s));
  await assert.rejects(pupil.api.publish(sample(),cards));
  await assert.rejects(teacher.api.publish(sample(),cards),{code:'conflict'});
  assert.equal(db.log.some(path=>/g12Weeks|paperPacks|\/progress\//.test(path)),false);
  const save=await pupil.api.save(s,1,answers,null);
  const peer=await client(db,1);
  assert.equal((await peer.api.work(s)).draft,null);
  assert.equal((await g12.api.work(book)).draft,null);
  const r=await teacher.api.roster(s);
  assert.equal(r.students.length,2);
  assert(!JSON.stringify(r.students).includes(answers[0]));
  assert.equal(save.answers[0],answers[0]);
  pupil.cloud.logout();
  await assert.rejects(pupil.api.sheets(),/Signed out/);
});
test('a private draft is consumed once with the exact declaration. Lost receipts never trigger a second commit',async()=>{
  const db=fixture(),{teacher,pupil,s}=await lesson(db),api=pupil.api;
  db.loseNext();const draft=await api.save(s,1,answers,null);
  assert.equal((await api.work(s)).draft.stamp,draft.stamp);
  await assert.rejects(api.submit(s,1,answers,draft.stamp,['none','']),{code:'invalid'});
  await assert.rejects(api.submit(s,1,['wrong','copy'],draft.stamp,help));
  db.loseNext();const row=await api.submit(s,1,answers,draft.stamp,help);
  assert.deepEqual(copy(row.help),help);
  assert.equal(db.log.filter(x=>x.includes('WRITE ')&&x.includes('/versions/')).length,2);
  const saved=await api.work(s);
  assert.equal(saved.draft,null);assert.equal(saved.versions.length,1);
  assert.equal(saved.versions[0].received,row.received);
  await assert.rejects(api.submit(s,1,answers,draft.stamp,['debug','none']),{code:'conflict'});
  const r=await teacher.api.roster(s);
  assert.deepEqual(copy(r.students[0].versions[0].help),help);
  assert(!JSON.stringify(r).includes('example-g11'));
});
test('concurrent tabs cannot replace a changed draft or a receipt and stale publish controls fail closed',async()=>{
  const db=fixture(),{teacher,pupil,s}=await lesson(db),api=pupil.api;
  const second=(await client(db)).api;
  const previous=await api.save(s,1,['a','b'],null);
  const latest=await second.save(s,1,answers,previous.stamp);
  await assert.rejects(api.save(s,1,['c','d'],previous.stamp),{code:'conflict'});
  await assert.rejects(api.submit(s,1,['a','b'],previous.stamp,help));
  assert.equal((await api.work(s)).draft.stamp,latest.stamp);
  await teacher.api.collect(s,false);
  await assert.rejects(teacher.api.collect(s,false),{code:'conflict'});
  await assert.rejects(second.submit(s,1,answers,latest.stamp,help));
  const [closed]=await api.sheets();assert.equal(closed.open,false);
  assert.deepEqual(copy((await api.work(closed)).draft.answers),answers);
  await teacher.api.collect(closed,true);
  await second.submit(s,1,answers,latest.stamp,help);
  assert.equal((await api.work(s)).versions.length,1);
});
test('marks, receipt history and private classroom checks stay scoped to a single version',async()=>{
  const db=fixture(),{teacher,pupil,s}=await lesson(db),code=db.members[0].code;
  const {api}=pupil,t=teacher.api;
  const d=await api.save(s,1,answers,null);await api.submit(s,1,answers,d.stamp,help);
  await t.roster(s);
  const grade={marks:[1,4],comment:'Show the divisor.'};
  const check={stage:'now',question:0,outcome:'support'};
  await assert.rejects(t.returnWork(s,code,1,{...grade,marks:[3,3]}),{code:'invalid'});
  await assert.rejects(t.assess(s,code,1,{...check,outcome:'ai'}),{code:'invalid'});
  await assert.rejects(t.assess(s,code,1,{...check,stage:'day2'}));
  await t.assess(s,code,1,check);
  await t.returnWork(s,code,1,grade);
  await assert.rejects(t.returnWork(s,code,1,grade),{code:'conflict'});
  db.log.length=0;
  const received=(await api.work(s)).versions[0];
  assert.deepEqual(copy(received.feedback.marks),grade.marks);
  assert(!db.log.some(k=>/private|checks|members/.test(k)));
  assert(!JSON.stringify(received).includes('support'));
  const revision=['7168 / 1024 = 7 KiB',answers[1]];
  const next=await api.save(s,2,revision,null);
  await api.submit(s,2,revision,next.stamp,['none','none']);
  const views=(await t.roster(s)).students[0].versions;
  assert.equal(views[0].checks.now.outcome,'support');
  assert.equal(views[0].feedback.comment,grade.comment);
  assert.deepEqual(copy(views[1].checks),{});assert.equal(views[1].feedback,null);
  assert.equal((await api.work(s)).versions[1].feedback,null);
  await assert.rejects(t.assess(s,'CS-CCCCCCCC',1,check));
});
test('the schema rejects incomplete and malformed sheets before writing and keeps the deadline in Shanghai',async()=>{
  const db=fixture(),{api,W}=await client(db,3);
  for(const invalid of [{week:1},{questions:['']},{year:1900},{maxima:[3,-1]},{maxima:[2]},
    {questions:Array(9).fill('a'),maxima:Array(9).fill(2)},{policy:'deny'},{due:'2027-02-29'}]){
    await assert.rejects(api.publish({...sample(),...invalid},cards),{code:'invalid'});
  }
  await assert.rejects(api.publish(sample(),['missing lines','a\nb\nc']));
  await assert.rejects(api.publish(sample(),['','']));
  assert.equal(W.validPrompts(sample(),['','New one\nNew two\nNew three']),true);
  assert(!db.log.some(x=>x.startsWith('WRITE')));
  assert.match(W.receipt(sample(),{version:1,received:'2027-01-03T16:00:00.000Z'}),/Late/);
  assert.doesNotMatch(W.receipt(sample(),{version:1,received:'2027-01-03T15:59:59.999Z'}),/Late/);
  assert.equal(W.score(sample(),{marks:[1,4]}),'5 / 6');
  const large={...sample(),questions:Array(8).fill('Full question'),maxima:[9,4,6,7,5,6,8,7]};
  await api.publish(large,Array(8).fill(cards[0]));
  assert.equal(W.total((await api.sheets())[0]),52);
});

const settle=()=>new Promise(resolve=>setImmediate(resolve));
function mockDOM(){
  const all=node=>node.children.flatMap(child=>[child,...all(child)]);
  function create(tag){
    return {tag,children:[],dataset:{},value:'',textContent:'',className:'',disabled:false,
      append(node){this.children.push(node);node.parent=this;},
      replaceChildren(){for(const n of this.children)n.parent=null;this.children=[];this.textContent='';},
      remove(){if(this.parent)this.parent.children=this.parent.children.filter(n=>n!==this);this.parent=null;},
      get isConnected(){return this===root||!!this.parent?.isConnected;},
      showModal(){this.open=true;},close(){this.open=false;this.onclose?.();},
      setAttribute(k,v){this[k]=v;},click(){return this.onclick();},addEventListener(){},focus(){this.focused=true;},scrollIntoView(){},
      querySelectorAll(tags){return all(this).filter(n=>tags.split(',').includes(n.tag));}};
  }
  const root=create('main'),tools=create('div'),panel=create('details'),signout=create('button');
  root.append(panel);panel.append(tools);root.append(signout);
  const ids={'weekly-teacher':panel,'weekly-tools':tools,'sign-out':signout};
  const document={createElement:create,getElementById:id=>ids[id]};
  const nodes=tag=>root.querySelectorAll(tag);
  const contains=part=>all(root).some(n=>n.textContent.includes(part));
  async function click(title){
    const btn=nodes('button').find(n=>n.textContent===title);
    assert.ok(btn&&!btn.disabled,'No active button '+title+'. Found '+nodes('button').map(n=>n.textContent));
    await btn.onclick();await settle();
  }
  const change=(tag,i,value)=>{
    const node=nodes(tag)[i];assert.ok(node&&!node.disabled);
    node.value=value;node.oninput?.();node.onchange?.();
  };
  return {root,document,panel,tools,contains,nodes,click,change};
}
async function ui(db,who,DateType=Date,options={}){
  const dom=mockDOM(),user=await client(db,who,{document:dom.document,Date:DateType});
  const {window}=user.ctx;
  Object.assign(window,{confirm:()=>true,addEventListener(){},removeEventListener(){}});
  vm.runInContext(read('weekly-examples'),user.ctx);
  for(const module of ['oop-tasks','weekly-python','weekly-paper4',...(who===3?['weekly-bank','weekly-code-bank']:['code-coach','weekly-editor'])])
    vm.runInContext(read(module),user.ctx);
  vm.runInContext(read(who===3?'weekly-variants':'weekly-practice'),user.ctx);
  if(who===3)vm.runInContext(read('verification-priority'),user.ctx);
  if(who===3)vm.runInContext(read('weekly-review'),user.ctx);
  if(who===3)vm.runInContext(read('weekly-report'),user.ctx);
  if(who===3)vm.runInContext(read('weekly-brief'),user.ctx);
  vm.runInContext(read(who===3?'weekly-teacher':'weekly-student'),user.ctx);
  if(who===3){dom.panel.open=true;window.WeeklyTeacher.start();}
  else window.WeeklyStudent.mount(dom.root,()=>{},undefined,undefined,undefined,options);
  await settle();
  return {...user,...dom,window};
}
test('the teacher overview opens the assigned prompt without selecting any learner',async()=>{
  const db=fixture(),teacher=await ui(db,3);
  await teacher.api.publish(sample(),cards);
  const pupil=await client(db),draft=await pupil.api.save(sample(),1,answers,null);
  await pupil.api.submit(sample(),1,answers,draft.stamp,help);
  const api=teacher.window.WeeklyTeacher;
  api.reset();teacher.panel.open=true;
  api.start('g11',{key:'2026-w2',reviewItem:2});
  await settle();
  const target=teacher.nodes('p').find(n=>n.focused);
  assert.equal(target?.textContent,'Q2 · Pixel data');
  assert.equal(target.parent.open,true);
  assert.equal(teacher.contains('1600 bytes'),false);
});

test('a released loss shows a later Daily first attempt without changing the mark or reading new documents',async()=>{
  const {db,release}=await reviewClass(0);
  const teacher=await ui(db,3);
  const preset=teacher.window.WeeklyBank.get('g11','signed1');
  await release(2,4,true,preset);
  let pupil;
  const state={days:[dailyDay],logs:{[dailyDay]:[{id:6,index:6,total:1,correct:true,hintUsed:false}]}};
  const calls=[];
  pupil=await ui(db,0,Date,{dailyEvidence(course,key,after){
    calls.push([course,key,after]);
    return pupil.window.WeeklyDaily.evidence(course,key,state,after,dailyDay);
  }});
  const pending=[];
  pupil.ctx.TextEncoder=TextEncoder;
  pupil.ctx.crypto={subtle:{digest(...args){
    const task=require('node:crypto').webcrypto.subtle.digest(...args);
    pending.push(task);return task;
  }}};
  for(const name of ['recall','paper-focus','weekly-targets','weekly-daily'])vm.runInContext(read(name),pupil.ctx);
  async function open(){
    await pupil.click('Open assignment →');
    const reads=db.log.length;
    for(let i=0;i<pending.length;i++)await pending[i];
    await settle();
    assert.equal(db.log.length,reads);
    assert.ok(pupil.contains('Q1 · 0 / 2'));
  }
  await open();
  assert.deepEqual(calls,[['g11','signed1',dailyDay-4]]);
  assert.ok(pupil.contains('Daily follow-up ·'));
  assert.ok(pupil.contains('Correct without a hint'));
  await pupil.click('‹ All weeks');
  state.logs[dailyDay][0].hintUsed=true;
  await open();
  assert.ok(pupil.contains('Correct with a hint'));
  await pupil.click('‹ All weeks');
  state.days=[];
  await open();
  assert.ok(!pupil.contains('Daily follow-up ·'));
  assert.ok(pupil.contains('Practise this skill'));
});
test('a closed Python receipt offers each matching trace without recording a Daily attempt',async()=>{
  const teacher=await ui(fixture(),3);
  const items=teacher.window.WeeklyCodeBank.list('g12');
  assert.equal(items.length,13);
  for(let start=0;start<items.length;start+=7){
    const db=fixture(),{course,code}=db.members[2],{api}=await client(db,2);
    const t=(await client(db,3)).cloud.weekly(course),rows=items.slice(start,start+7);
    const s={...sample(course),questions:rows.map(r=>r.prompt),maxima:rows.map(r=>r.marks)};
    const work=rows.map(()=>'def todo(): pass');
    await t.publish(s,rows.map(()=>cards[0]));
    const draft=await api.save(s,1,work,null);
    await api.submit(s,1,work,draft.stamp,rows.map(()=>'none'));
    await t.roster(s);
    await t.returnWork(s,code,1,{marks:rows.map(()=>1),comment:''});
    await t.collect((await t.sheets())[0],false);
    const calls=[],pupil=await ui(db,2,Date,{dailyEvidence:(_,key)=>{calls.push(key);}});
    const pending=[];
    pupil.ctx.TextEncoder=TextEncoder;
    pupil.ctx.crypto={subtle:{digest(...args){
      const task=require('node:crypto').webcrypto.subtle.digest(...args);
      pending.push(task);return task;
    }}};
    for(const name of ['weekly-targets','weekly-code-practice'])vm.runInContext(read(name),pupil.ctx);
    await pupil.click('View previous work');
    for(let i=0;i<pending.length;i++)await pending[i];
    await settle();
    const actions=pupil.nodes('button').filter(b=>b.textContent==='Practise this skill');
    assert.equal(actions.length,rows.length);
    const reads=db.log.length;
    for(const [i,{focus,prompt,marks}] of rows.entries()){
      const title=focus?pupil.W.focuses.g12[focus]:pupil.window.WeeklyCodePractice.find(course,prompt,marks).title;
      actions[i].click();
      assert.ok(pupil.nodes('h1').some(h=>h.textContent===title),title);
      await pupil.click('I need a hint');
      await pupil.click('Show this step');
      await pupil.click('‹ Back to Q'+(i+1));
      assert.ok(actions[i].focused&&actions[i].isConnected);
    }
    const daily=['keep1','objects1','py-constructor','py-setter','py-aggregation'];
    assert.deepEqual(calls.sort(),Array.from(rows,r=>r.legacy?r.focus:r.key).filter(k=>daily.includes(k)).sort());
    assert.equal(db.log.length,reads);
  }
});
test('only verified misses on the latest receipt offer private practice and return to the same question',async()=>{
  for(const [who,offset] of [[0,0],[0,4],[2,0],[2,4]]){
    const db=fixture(),teacher=await ui(db,3),{course,code}=db.members[who];
    const t=teacher.cloud.weekly(course),{api}=await client(db,who);
    const keys=teacher.window.WeeklyBank.topics(course).slice(offset,offset+4);
    const items=keys.map(key=>teacher.window.WeeklyBank.get(course,key)),[first]=items;
    // Four verified misses, then full marks, a changed maximum and an edited prompt.
    const rows=[...items,first,{...first,marks:first.marks+1},{...first,prompt:first.prompt+' Edited.'}];
    const s={...sample(course),questions:rows.map(r=>r.prompt),maxima:rows.map(r=>r.marks)};
    const work=rows.map(()=>'My attempt');
    await t.publish(s,rows.map(()=>cards[0]));
    for(const version of [1,2]){
      const draft=await api.save(s,version,work,null);
      await api.submit(s,version,work,draft.stamp,rows.map(()=>'none'));
      await t.roster(s);
      const marks=rows.map(()=>0);
      marks[1]=1;
      if(version===2)marks[4]=first.marks;
      await t.returnWork(s,code,version,{marks,comment:''});
    }
    const pupil=await ui(db,who),pending=[];
    pupil.ctx.TextEncoder=TextEncoder;
    pupil.ctx.crypto={subtle:{digest(...args){
      const task=require('node:crypto').webcrypto.subtle.digest(...args);
      pending.push(task);return task;
    }}};
    vm.runInContext(read('weekly-targets'),pupil.ctx);
    const practice=()=>pupil.nodes('button').filter(b=>b.textContent==='Practise this skill');
    async function open(label){await pupil.click(label);await Promise.all(pending);await settle();}
    await open('Open assignment →');
    const buttons=practice();assert.equal(buttons.length,keys.length);
    const reads=db.log.length;
    for(const [i,button] of buttons.entries()){
      button.click();
      assert.ok(pupil.nodes('h1').some(h=>h.textContent===pupil.W.focuses[course][keys[i]]));
      await pupil.click('‹ Back to Q'+(i+1));
      assert.ok(button.focused&&button.isConnected);
    }
    assert.equal(db.log.length,reads);
    await open('Revise for V3');assert.equal(practice().length,0);
    await pupil.click('‹ All weeks');
    pupil.window.StudyDesk={notes(){},recovery:()=>({read:()=>({answers:work})})};
    await open('Open assignment →');assert.equal(practice().length,0);
    await pupil.click('‹ All weeks');delete pupil.window.StudyDesk;
    await api.save(s,3,work,null);
    await t.collect((await t.sheets())[0],false);
    await pupil.click('Refresh weeks');await open('View previous work');
    assert.ok(pupil.contains('Private draft'));assert.equal(practice().length,0);
  }
});

test('confirmed marks refresh an automatic check only until the teacher chooses a question or focus',async()=>{
  const db=fixture(),{pupil,s}=await lesson(db);
  const code=db.members[0].code;
  const draft=await pupil.api.save(s,1,answers,null);
  await pupil.api.submit(s,1,answers,draft.stamp,help);
  const t=await ui(db,3);
  await t.click('Submissions & checks');
  await t.click(code+' · V1 · To mark');
  const selected=()=>t.nodes('button').find(b=>/^Q[12]$/.test(b.textContent)&&b['aria-pressed']==='true').textContent;
  const prompt=()=>t.nodes('p').find(p=>p.className==='wk-text wk-prompt').textContent;
  const markLow=q=>s.maxima.forEach((max,i)=>t.change('select',i,'Q'+(i+1)===q?'0':String(max)));
  const first=selected(),other=first==='Q1'?'Q2':'Q1';
  markLow(other);
  const commit=db.commit;
  db.commit=()=>{throw Object.assign(Error('Conflict'),{status:409});};
  await t.click('Return feedback');
  assert.equal(selected(),first);
  db.commit=commit;
  await t.click('Return feedback');
  assert.equal(selected(),other);
  assert.ok(prompt().startsWith(other+' · '));
  markLow(first);
  await t.click('Update feedback');
  assert.equal(selected(),first);
  await t.click(first); // affirm the current choice explicitly
  markLow(other);
  await t.click('Update feedback');
  assert.equal(selected(),first);
  await t.click(code+' · V1 · Returned');
  assert.equal(selected(),other);
  await t.click('Bytes to KiB');
  markLow(first);
  await t.click('Update feedback');
  assert.equal(selected(),other);
  assert.equal(t.nodes('button').find(b=>b.textContent==='Bytes to KiB')['aria-pressed'],'true');
  await t.click('Needs practice');
  await t.click(code+' · V1 · Returned');
  await t.click('Update feedback');
  assert.ok(prompt().startsWith(other+' · '));
});

test('private practice resumes the same guided step or independent attempt by receipt and question',async()=>{
  for(const who of [0,2]){
    const db=fixture(),teacher=await ui(db,3),{course,code}=db.members[who];
    const t=teacher.cloud.weekly(course),{api}=await client(db,who),key=who?'keep1':'bits1';
    const row=teacher.window.WeeklyBank.get(course,key);
    const s={...sample(course),questions:[row.prompt,row.prompt],maxima:[row.marks,row.marks]};
    await t.publish(s,cards);
    async function release(version){
      const draft=await api.save(s,version,answers,null);
      await api.submit(s,version,answers,draft.stamp,help);
      await t.roster(s);
      await t.returnWork(s,code,version,{marks:[0,0],comment:''});
    }
    await release(1);
    const p=await ui(db,who),pending=[];
    p.ctx.TextEncoder=TextEncoder;
    p.ctx.crypto={subtle:{digest(...args){
      const task=require('node:crypto').webcrypto.subtle.digest(...args);
      pending.push(task);return task;
    }}};
    vm.runInContext(read('weekly-targets')+'\nMath.random=()=>0;',p.ctx);
    const open=async()=>{await p.click('Open assignment →');await Promise.all(pending);await settle();};
    const stem=()=>p.nodes('p').find(n=>n.className.includes('wk-stem')).textContent;
    const input=()=>p.nodes('input')[0];
    const guide=p.window.WeeklyPractice.lesson(key,0,false),fresh=p.window.WeeklyPractice.lesson(key,1,true);
    await open();
    const reads=db.log.length;
    await p.click('Practise this skill');
    await p.click('I need a hint');await p.click('Show this step');await p.click('Next step');
    p.change('input',0,'unfinished');
    const stale=input();
    await p.click('‹ Back to Q1');
    stale.value='old event';stale.oninput();
    await p.click('Practise this skill'); // Q2 has the very same preset.
    assert.ok(p.contains('STEP 1 OF'));assert.equal(input().value,'');
    await p.click('‹ Back to Q2');
    assert.equal(db.log.length,reads);
    vm.runInContext('Math.random=()=>0.73;',p.ctx);
    await p.click('‹ All weeks');await open();
    await p.click('Resume practice');
    assert.equal(stem(),guide.prompt);assert.ok(p.contains('STEP 2 OF'));
    assert.ok(p.contains(guide.steps[0].method));assert.equal(input().value,'unfinished');
    for(let i=1;i<guide.steps.length;i++){
      p.change('input',0,String(guide.steps[i].value));await p.click('Check step');
      await p.click(i===guide.steps.length-1?'Try a fresh question →':'Next step');
    }
    p.change('input',0,'-42');await p.click('Check answer');
    const retryReads=db.log.length;
    await p.click('‹ Back to Q1');await p.click('Resume practice');
    assert.equal(stem(),fresh.prompt);assert.equal(input().value,'-42');assert.ok(p.contains('Show method'));
    p.change('input',0,String(fresh.steps.at(-1).value));await p.click('Check answer');
    assert.ok(p.contains('You corrected your answer.'));
    await p.click('‹ Back to Q1');await p.click('Resume practice');
    assert.ok(input().disabled&&p.contains('You corrected your answer.'));
    assert.ok(!p.contains('Correct on your first try.'));
    p.window.confirm=()=>false;await p.click('Start over');assert.equal(stem(),fresh.prompt);
    p.window.confirm=()=>true;await p.click('Start over');assert.ok(p.contains('STEP 1 OF'));
    assert.equal(input().value,'');assert.equal(db.log.length,retryReads);
    await p.click('‹ Back to Q1');await p.click('‹ All weeks');
    await release(2);await open();
    assert.ok(p.contains('Practise this skill')&&!p.contains('Resume practice'));
    p.cloud.logout();await p.click('Practise this skill');assert.ok(!p.contains('PRIVATE PRACTICE'));
  }
});
test('the two screens publish, submit, return marks, and record a delayed classroom check without changing the mark',async()=>{
  const db=fixture();
  const teacher=await ui(db,3);
  await teacher.click('New assignment');
  assert.ok(teacher.contains('New G11 assignment'));
  await teacher.click('Publish to G11');
  assert.ok(teacher.contains('Storage units'));
  const pupil=await ui(db,0);
  await pupil.click('Open assignment →');
  assert.ok(pupil.contains('7168 bytes'));
  assert.ok(!pupil.contains('Private follow-ups'));
  pupil.change('textarea',0,'7168 / 1024 = 7 KiB');
  await pupil.click('Save private draft');
  assert.ok(pupil.contains('Answers saved privately'));
  const second=await ui(db,0);
  await second.click('Open assignment →');
  assert.equal(second.nodes('textarea')[0].value,'7168 / 1024 = 7 KiB');
  second.change('textarea',1,'80 * 40 * 4 / 8 = 1600 bytes');
  await second.click('Submit V1');
  assert.ok(second.contains('Choose the AI use option for Q1'));
  second.change('select',0,'none');second.change('select',1,'debug');
  await second.click('Submit V1');assert.ok(second.contains('Submitted to your teacher'));
  await teacher.click('Submissions & checks');
  await teacher.click('CS-AAAAAAAA · V1 · To mark');
  assert.ok(teacher.contains('Student reported · Debugging'));
  await teacher.click('Needs practice');
  assert.ok(teacher.contains('Check saved. Marks unchanged.'));
  assert.ok(teacher.contains('0 of 1 demonstrated'));
  assert.ok(teacher.contains('Revisit Q'));
  assert.equal(teacher.nodes('button').filter(b=>b.textContent==='Demonstrated').length,1);
  teacher.change('select',0,'2');teacher.change('select',1,'3');teacher.change('textarea',0,'Clear working.');
  await teacher.click('Return feedback');
  assert.ok(teacher.contains('Feedback returned · 5 / 5'));
  await second.click('‹ All weeks');await second.click('Open assignment →');
  assert.ok(second.contains('Clear working.'));
  assert.ok(!second.contains('Needs practice'));
  // Move both the mock server and the teacher clock beyond the 48 hour gate.
  for(const [path,doc] of db.docs)if(/\/(checks|versions)\//.test(path))
    doc.fields.received.timestampValue=new Date(Date.parse(doc.fields.received.timestampValue)-3*86400000).toISOString();
  await teacher.click('Refresh submissions');
  await teacher.click('CS-AAAAAAAA · V1 · Returned');
  const shown=teacher.nodes('button').filter(b=>b.textContent==='Demonstrated');
  assert.equal(shown.length,2);
  shown[1].onclick();await settle();
  assert.ok(teacher.contains('1 of 1 now demonstrated the same skill'));
  assert.ok(!teacher.contains('Revisit Q'));
  await second.click('Revise for V2');
  assert.equal(second.nodes('select')[0].value,'');
  assert.ok(second.contains('V1 is still submitted'));
  await teacher.click('All weeks');await teacher.click('Close collection');
  assert.ok(teacher.contains('CLOSED'));
  const closed=await ui(db,0);await closed.click('View previous work');
  assert.ok(closed.contains('Clear working.'));
  assert.equal(closed.nodes('textarea').length,0);
  teacher.window.WeeklyTeacher.reset();
  assert.equal(teacher.tools.children.length,0);
});
test('G12 publication has its own template and protects unsaved changes while switching class and signing out',async()=>{
  const db=fixture(),teacher=await ui(db,3);
  await teacher.click('G12');await teacher.click('New assignment');
  assert.match(teacher.nodes('textarea')[0].value,/ReadingLog/);
  teacher.change('select',0,'independent');
  teacher.window.confirm=()=>false;
  await teacher.click('G11');
  assert.ok(teacher.contains('New G12 assignment'));
  teacher.window.confirm=()=>true;
  await teacher.click('Publish to G12');
  const g11=await ui(db,0),g12=await ui(db,2);
  assert.ok(g11.contains('No new weeks'));
  await g12.click('Open assignment →');
  assert.ok(g12.contains('Work independently'));
  g12.change('textarea',0,'def set_page(self, page):');
  g12.window.confirm=()=>false;
  assert.equal(g12.window.WeeklyStudent.prepareLeave(),false);
  await g12.click('‹ All weeks');
  assert.equal(g12.nodes('textarea')[0].value,'def set_page(self, page):');
  await g12.click('Save private draft');
  assert.equal(g12.window.WeeklyStudent.prepareLeave(),true);
  g12.window.WeeklyStudent.stop();
});
test('a delayed teacher list cannot repaint a dashboard after sign-out',async()=>{
  const db=fixture(),teacher=await ui(db,3);
  let resolve;
  const original=teacher.ctx.fetch;
  teacher.ctx.fetch=(url,options)=>new Promise(ok=>{resolve=()=>ok(original(url,options));});
  teacher.nodes('button').find(b=>b.textContent==='G12').onclick();
  await settle();teacher.window.WeeklyTeacher.reset();teacher.cloud.logout();
  resolve();await settle();assert.equal(teacher.tools.children.length,0);
});

async function preview(t,review=false,bank=false){
  const {spawnSync}=require('node:child_process');
  const source=spawnSync(process.env.PYTHON||(process.platform==='win32'?'python':'python3'),['-B','-X','utf8','-c','from scripts.preview_weekly import page;print(page(class_review='+(review?'True':'False')+',question_bank='+(bank?'True':'False')+'))'],
    {cwd:path.join(__dirname,'..'),encoding:'utf8'});
  if(source.error?.code==='ENOENT')return t.skip('Needs Python to assemble the preview');
  assert.equal(source.status,0,source.stderr);
  // Browsers normalise CRLF before applying inline script and style hashes.
  const page=source.stdout.replaceAll('\r\n','\n');
  assert.match(page,/connect-src 'none'/);
  assert.doesNotMatch(page,/https?:\/\/|\bfetch\b|localStorage|sessionStorage|<script src|<iframe/);
  for(const tag of ['style','script']){
    const block=page.split('<'+tag+'>')[1].split('</'+tag+'>')[0];
    const hash=require('node:crypto').createHash('sha256').update(block).digest('base64');
    assert.ok(page.includes("'sha256-"+hash+"'"));
  }
  const dom=mockDOM(),doc=dom.document,lookup=doc.getElementById;
  const controls={};
  for(const id of ['student','teach','junior','senior','hint','clock','bitmap','bookmark','flow','phase','swap','coach11','coach12','class11','class12','bank11','bank12','individual']){
    const el=doc.createElement('div');dom.root.append(el);controls[id]=el;
  }
  doc.getElementById=id=>lookup(id)||controls[id];
  const window={confirm:()=>true,addEventListener(){},removeEventListener(){}};
  vm.runInNewContext(page.split('<script>')[1].split('</script>')[0],{window,document:doc});
  await settle();
  return {dom,controls,window};
}
test('standalone preview starts with fictional records, supports switching grades and unlocks both later checks',async t=>{
  const setup=await preview(t);if(!setup)return;
  const {dom,controls}=setup;
  assert.match(controls.hint.textContent,/Submissions/);
  await dom.click('Submissions & checks');
  assert.ok(dom.contains('Revisit Q2'));
  await dom.click('CS-BBBBBBBB · V1 · Returned');
  assert.ok(dom.contains('1 not due'));
  for(const day of [2,7]){
    controls.clock.value=String(day);controls.clock.onchange();await settle();
    await dom.click('Submissions & checks');
    await dom.click('CS-BBBBBBBB · V1 · Returned');
    const choices=dom.nodes('button').filter(b=>b.textContent==='Demonstrated');
    assert.equal(choices.length,day===2?2:3);choices.at(-1).onclick();await settle();
    assert.ok(dom.contains('1 of 1 now demonstrated the same skill'));
  }
  for(const [id,topic,early,late] of [
    ['bitmap','Bits to bytes','A camera','A game stores two icons'],
    ['bookmark','Keep state on rejection','A reading log','after each call']
  ]){
    controls[id].onclick();await settle();
    assert.equal(controls.clock.value,'2');
    assert.ok(dom.contains('Individual check · '+topic));
    for(const [day,text] of [[2,early],[7,late]]){
      if(day===7){controls.clock.value='7';controls.clock.onchange();await settle();}
      const active=dom.nodes('details').find(n=>n.className==='wk-check'&&n.open);
      assert.ok(active.querySelectorAll('p').some(p=>p.textContent.includes(text)));
      active.querySelectorAll('button').find(b=>b.textContent==='Show question only').click();
      const [dialog]=dom.nodes('dialog');
      assert.ok(dialog.open);
      const displayed=dialog.querySelectorAll('strong,p,small,button').map(n=>n.textContent).join(' ');
      assert.ok(displayed.includes(text));
      assert.doesNotMatch(displayed,/CS-|V1|teacher note|AI |mark [0-9]|×|Divide by|False, [0-9]/i);
      await dom.click('Back to teacher');
      assert.equal(dom.nodes('dialog').length,0);
    }
  }
  controls.senior.onclick();await settle();await dom.click('Open assignment →');
  assert.ok(dom.contains('ReadingLog'));
  controls.teach.onclick();await settle();assert.ok(dom.contains('G12 · Weekly assignments'));
  controls.junior.onclick();await settle();await dom.click('Open assignment →');
  assert.ok(dom.contains('7168 bytes'));
});

test('a teacher can change the next skill without rewriting earlier prompts or disclosing classroom notes',async()=>{
  const db=fixture(),teacher=await ui(db,3);
  await teacher.click('New assignment');await teacher.click('Publish to G11');
  const {api}=await client(db,0),[s]=await api.sheets();
  const work=['7 KiB','3200 bytes'],draft=await api.save(s,1,work,null);
  await api.submit(s,1,work,draft.stamp,['generated','none']);
  const backdate=pattern=>{
    for(const [path,doc] of db.docs)if(pattern.test(path)){
      const older=new Date(Date.parse(doc.fields.received.timestampValue)-8*86400000).toISOString();
      doc.fields.received.timestampValue=doc.createTime=older;
    }
  };
  backdate(/\/versions\//);
  const open=async who=>{
    await who.click('Submissions & checks');
    await who.click('CS-AAAAAAAA · V1 · To mark');
  };
  const stage=(who,index)=>who.nodes('details').filter(n=>n.className==='wk-check')[index];
  const prompt=(who,index)=>stage(who,index).querySelectorAll('p').find(p=>p.className.includes('wk-prompt')).textContent;
  async function press(who,index,label){
    const b=stage(who,index).querySelectorAll('button').find(x=>x.textContent===label);
    assert.ok(b&&!b.disabled,label);b.click();await settle();
  }
  await open(teacher);
  assert.ok(teacher.contains('Possible pattern'));
  assert.ok(teacher.contains('colour depth of each pixel'));
  assert.equal(teacher.nodes('button').find(b=>b.textContent==='Q2')['aria-pressed'],'true');
  await press(teacher,0,'Needs practice');
  assert.ok(teacher.contains('For a matching interval, wait until'));
  assert.match(prompt(teacher,1),/in bits\./);
  backdate(/\/checks\/.*_now$/);
  const t=await ui(db,3);await open(t);
  const first=prompt(t,1);
  await press(t,1,'Bits to bytes');await press(t,1,'Needs practice');
  assert.equal(prompt(t,1),first);
  assert.match(prompt(t,2),/in bytes\./);
  await press(t,2,'Demonstrated');
  assert.ok(t.contains('0 of 1 now demonstrated the same skill'));
  assert.ok(t.contains('Different focus or too early · 1'));
  assert.ok(!t.contains('1 of 1 now demonstrated the same skill'));
  const review=(await t.api.roster(s)).students[0].versions[0];
  assert.equal(review.checks.now.focus,'pixels1');
  assert.equal(review.checks.day2.variant,'pixels1');
  assert.equal(review.checks.day2.focus,'bits1');
  assert.equal(review.checks.day7.variant,'bits1');
  assert.equal(review.feedback,null);
  const reloaded=await ui(db,3);await open(reloaded);
  assert.equal(prompt(reloaded,1),first);
  assert.equal(prompt(reloaded,2),prompt(t,2));
  await press(reloaded,0,'Bits to bytes');await press(reloaded,0,'Needs practice');
  assert.equal(prompt(reloaded,1),first);
  assert.ok(!reloaded.contains('1 of 1 now demonstrated the same skill'));
  db.log.length=0;
  const result=await api.work(s);
  assert.deepEqual(copy(result.versions[0].answers),work);
  assert.deepEqual(copy(result.versions[0].help),['generated','none']);
  assert.doesNotMatch(JSON.stringify(result),/pixels1|bits1|variant|support|checks/);
  assert.ok(!db.log.some(x=>/private|checks/.test(x)));
  await press(reloaded,1,'Show question only');
  assert.equal(reloaded.nodes('dialog').length,1);
  reloaded.window.WeeklyTeacher.reset();
  assert.equal(reloaded.nodes('dialog').length,0);
});
test('the FIFO example can be added without replacing the other assignment questions',async()=>{
  const db=fixture(),teacher=await ui(db,3);
  await teacher.click('New assignment');await teacher.click('Add FIFO example');
  await teacher.click('Publish to G11');
  const [s]=await teacher.api.sheets(),{cards}=await teacher.api.roster(s);
  assert.equal(s.questions.length,3);
  assert.match(s.questions[0],/7168 bytes/);
  assert.match(s.questions[2],/final queue/);
  assert.equal(cards[2].split('\n').length,3);
  assert.equal(teacher.window.WeeklyVariants.suggest(s,{answers:['','','A, B']},2).focus,'fifo1');
});

async function prepared(db){
  const {teacher,pupil,s}=await lesson(db),code=db.members[0].code;
  vm.runInContext(read('weekly-bank'),teacher.ctx);
  vm.runInContext(read('weekly-variants'),teacher.ctx);
  const V=teacher.ctx.window.WeeklyVariants;
  const original=await pupil.api.save(s,1,answers,null);
  await pupil.api.submit(s,1,answers,original.stamp,help);
  const getVersion=async()=>(await teacher.api.roster(s)).students[0].versions[0];
  await getVersion();
  await teacher.api.assess(s,code,1,{question:1,stage:'now',outcome:'support',focus:'bits1'});
  const age=days=>{
    for(const [path,d] of db.docs)if(/\/versions\/|_now$/.test(path)){
      d.createTime=d.fields.received.timestampValue=new Date(Date.now()-days*86400000).toISOString();
    }
  };
  const question=(v,stage)=>V.prompt(s,v,1,stage,cards);
  return {s,code,read:getVersion,age,question,teacher:teacher.api,learner:pupil.api};
}
const oneReply={answer:'123 bytes',working:'Divide bits by 8.',help:'none',stuck:false};

async function checkTab(db){
  const dom=mockDOM(),location=new URL('https://weekly-test.web.app/#weekly');
  function storage(){
    const data=new Map();
    return {data,getItem:key=>data.get(key)??null,setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)};
  }
  const sessionStorage=storage(),localStorage=storage();
  const user=await client(db,0,{location,sessionStorage,localStorage,crypto:require('node:crypto').webcrypto,document:dom.document});
  user.cloud.persist(false);
  const history={state:{homeworkChapter:2},replaceState(state){this.state=state;}};
  Object.assign(user.ctx.window,{history,location,confirm:()=>true,addEventListener(){},removeEventListener(){}});
  for(const part of ['weekly-python','weekly-student'])vm.runInContext(read(part),user.ctx);
  const view=user.ctx.window.WeeklyStudent;
  async function reload(){
    view.stop();dom.root.replaceChildren();
    await user.cloud.restore('student');
    view.mount(dom.root,()=>{});
    await settle();
  }
  const cached=()=>[...sessionStorage.data].find(([key])=>key.endsWith(':check-drafts'))?.[1];
  return {...dom,...user,reload,view,history,cached,sessionStorage};
}

test('a signed tab resumes the exact pending check, asks for disclosure again and clears it on receipt',async()=>{
  const db=fixture(),{teacher,s,read,age,code,question}=await prepared(db);
  age(3);
  const v=await read();
  await teacher.issue(s,code,v,'day2',question(v,'day2'));
  const tab=await checkTab(db);
  await tab.reload();await tab.click('Open check →');
  const count=db.log.length;
  tab.change('textarea',0,' 123 bytes ');
  tab.change('textarea',1,'step 1\nstep 2');
  tab.change('select',0,'none');
  assert.equal(db.log.length,count);
  assert.equal(tab.view.prepareLeave(),true);
  assert.ok(tab.cached());
  assert.doesNotMatch(tab.cached(),/example-g11|synthetic|help|prompt/);
  assert.doesNotMatch(JSON.stringify(tab.history.state),/bytes|step/);
  await tab.reload();
  assert.deepEqual(tab.nodes('textarea').map(x=>x.value),[' 123 bytes ','step 1\nstep 2']);
  assert.equal(tab.nodes('select')[0].value,'');
  await tab.click('Submit check');
  assert.ok(tab.contains('Choose the AI use'));
  await tab.click('‹ All weeks');
  assert.deepEqual(copy(tab.history.state),{homeworkChapter:2});
  await tab.reload();await tab.click('Resume check →');
  tab.change('select',0,'none');
  await tab.click('Submit check');
  assert.ok(tab.contains('Check sent to your teacher'));
  assert.equal(tab.cached(),undefined);
  assert.equal((await read()).tasks.day2.reply.working,'step 1\nstep 2');
});

test('withdrawals, replaced prompts, different versions and sign-out cannot revive an earlier reply',async()=>{
  const db=fixture(),tab=await checkTab(db),notes=tab.cloud.checkDrafts();
  const t={sheet:'2026-w2',question:0,version:1,stage:'day2',prompt:'First prompt',stamp:'initial',state:'sent'};
  notes.save(t,oneReply);
  for(const patch of [{stage:'day7'},{sheet:'2026-w3'},{question:1},{version:2},{state:'answered'},
    {state:'closed'},{stamp:'replaced',prompt:'Replacement'}])assert.equal(notes.get({...t,...patch}),undefined);
  notes.reconcile([]);
  assert.equal(tab.cached(),undefined);
  notes.save(t,oneReply);
  const write=tab.sessionStorage.setItem;
  tab.sessionStorage.setItem=()=>{throw Error('Quota');};
  assert.throws(()=>notes.save(t,{...oneReply,working:'A later change'}));
  assert.equal(notes.get(t),undefined);
  tab.sessionStorage.setItem=write;
  notes.save(t,oneReply);
  await tab.cloud.logout('student');
  assert.equal(tab.cached(),undefined);
  assert.throws(()=>notes.save(t,oneReply));
  assert.equal((await client(db)).cloud.checkDrafts(),null);
});

test('a missing acknowledgement reopens the server receipt without resending or overwriting another answer',async()=>{
  for(const changed of [false,true]){
    const db=fixture(),{teacher,s,read,age,code,question,learner}=await prepared(db);
    age(3);
    const v=await read();
    await teacher.issue(s,code,v,'day2',question(v,'day2'));
    const tab=await checkTab(db);
    await tab.reload();await tab.click('Open check →');
    tab.change('textarea',0,changed?'Earlier local answer':oneReply.answer);
    tab.change('textarea',1,oneReply.working);
    // A response arrived at the server but the current tab never saw it.
    await learner.answerTask((await learner.inbox())[0],oneReply);
    db.log.length=0;
    await tab.reload();
    assert.ok(tab.contains('Check sent to your teacher')&&tab.contains(oneReply.answer));
    assert.equal(tab.contains('Different draft in this tab'),changed);
    assert.equal(tab.contains('Earlier local answer'),changed);
    assert.equal(tab.nodes('textarea').length,0);
    assert.equal(tab.cached(),undefined);
    assert.ok(!db.log.some(key=>key.startsWith('WRITE ')));
  }
});
test('Today requests only headers, rechecks after a draft or a submission and keeps answers out',async()=>{
  const db=fixture(),{s,pupil,teacher}=await lesson(db);
  const seen=[],fetch=pupil.ctx.fetch;
  pupil.ctx.fetch=(url,options)=>{seen.push([new URL(url),options.body]);return fetch(url,options);};
  const first=await pupil.api.agenda();
  assert.equal(first.count,1);
  assert.equal(first.sheets[0].status.version,0);
  assert.equal(first.sheets[0].status.draft,0);
  assert.ok(!JSON.stringify(first).includes('Convert bytes'));
  const n=seen.length;
  await pupil.cloud.weekly('g11').agenda();
  assert.equal(seen.length,n);
  for(const [url,body] of seen){
    if(body){
      const query=JSON.parse(body).structuredQuery;
      assert.deepEqual(query.select.fields.map(x=>x.fieldPath),['uid','sheet','state','stage','question','version','received']);
      assert.equal(query.where.fieldFilter.value.stringValue,db.members[0].uid);
    }else assert.deepEqual(url.searchParams.getAll('mask.fieldPaths'),url.pathname.endsWith('/sheets')?
      ['title','week','year','open','due']:['version','received']);
  }
  const saved=await pupil.api.save(s,1,answers,null);
  const next=await pupil.api.agenda();
  assert.equal(next.sheets[0].status.draft,1);
  assert.ok(!JSON.stringify(next).includes(answers[0]));
  await pupil.api.submit(s,1,answers,saved.stamp,help);
  assert.equal((await pupil.api.agenda()).sheets[0].status.version,1);
  await teacher.api.roster(s);
  await teacher.api.returnWork(s,db.members[0].code,1,{marks:[2,4],comment:'Private'});
  const graded=await pupil.api.agenda(true);
  assert.equal(graded.sheets[0].status.feedback,true);
  assert.ok(!JSON.stringify(graded).includes('Private'));
  await assert.rejects(teacher.api.agenda());
  pupil.cloud.logout();
  await assert.rejects(pupil.api.agenda());
});
const dailyDay=Math.floor((Date.now()+28800000)/86400000);
const dailyRoot=root.slice(root.indexOf('projects/'));
const dailyStamp=(ago,hour=1)=>new Date((dailyDay-ago)*86400000+(hour-8)*3600000).toISOString();
async function reviewClass(who=0){
  const db=fixture(),pupil=await client(db,who),teacher=await client(db,3);
  const {course,uid,code}=db.members[who],t=teacher.cloud.weekly(course),api=pupil.api;
  const key=course==='g11'?'signed1':'limits1';
  const rootPath='classWeeks/'+course+'/sheets/';
  const pathOf=week=>rootPath+'2026-w'+week;
  const engine=pupil.ctx.window.WeeklyDaily={
    async identify(grade,text){return grade===course&&text==='Exact prompt'?key:null;},
    supports:(grade,k)=>grade===course&&k===key,
    expectedMarks:(grade,k)=>grade===course&&k===key?2:null
  };
  async function release(week,ago=1,open=true,preset){
    const s={...sample(course,week),questions:['Exact prompt','Other prompt']};
    if(preset){s.questions[0]=preset.prompt;s.maxima[0]=preset.marks;}
    await t.publish(s,cards);
    const d=await api.save(s,1,answers,null);
    await api.submit(s,1,answers,d.stamp,help);
    await t.roster(s);
    await t.returnWork(s,code,1,{marks:[0,1],comment:'Do not fetch this comment'});
    const base=pathOf(week);
    db.docs.get(base+'/versions/'+uid+'_1').fields.received.timestampValue=dailyStamp(12);
    db.docs.get(base+'/returns/'+uid+'_1').fields.received.timestampValue=dailyStamp(ago);
    if(!open)await t.collect({...s,stamp:db.docs.get(base).updateTime},false);
    return s;
  }
  const requests=[],batches=[],fetch=pupil.ctx.fetch;
  pupil.ctx.fetch=async(url,params)=>{
    const path=url.slice(root.length+1).split('?')[0];
    if(url!==root+':batchGet'){
      if(params.method==='GET')requests.push({path,mask:new URL(url).searchParams.getAll('mask.fieldPaths')});
      return fetch(url,params);
    }
    const body=JSON.parse(params.body);batches.push(body);
    const rows=body.documents.map(name=>{
      const doc=db.docs.get(name.slice(dailyRoot.length+1));
      if(!doc)return {missing:name};
      const fields=Object.fromEntries(Object.entries(doc.fields).filter(([k])=>body.mask.fieldPaths.includes(k)));
      return {found:{name,fields:copy(fields)}};
    }).reverse();
    return {ok:true,status:200,json:async()=>batches.change?batches.change(rows):rows};
  };
  return {pupil,t,api,db,engine,requests,batches,release,course,uid,pathOf};
}
test('a released mark on a registered preset reaches its real Daily selector without importing a teacher bundle',async()=>{
  const teacher={window:{}};
  for(const name of ['weekly','weekly-examples','oop-tasks','weekly-python','weekly-bank','weekly-code-bank']){
    vm.runInNewContext(read(name),teacher);
  }
  for(const [user,key,skill] of [[0,'signed1',6],[2,'keep1',86]]){
    const {pupil,api,release,course}=await reviewClass(user);
    const {ctx}=pupil;
    ctx.crypto=require('node:crypto').webcrypto;
    ctx.TextEncoder=TextEncoder;
    for(const name of ['oop-tasks','weekly-python','weekly-targets','weekly-daily','recall','paper-focus','card-plan']){
      vm.runInContext(read(name),ctx);
    }
    const g12=course==='g12';
    ctx.window.GuestNetworks={skills:[84,85,86],variantCount:()=>4,
      inChapter:(_,i)=>g12?i===21:i===1,isProgramming:i=>i>=21&&i<24};
    const preset=teacher.window.WeeklyCodeBank.get(course,key);
    await release(3,1,true,preset);
    const rows=await api.dailyReview(dailyDay);
    assert.deepEqual(copy(rows),[{key,week:3,number:1,submittedDay:dailyDay-12,returnedDay:dailyDay-1}]);
    const state={days:[],sessions:{},chapter:g12?3:undefined};
    const plan={ids:g12?[60,92,337]:[5,7,4],due:[],pick:null};
    const topics=Array.from({length:90},()=>({skills:Array.from({length:4},()=>({
      items:Array(16).fill({prompt:'A different question'})
    }))}));
    const chosen=ctx.window.WeeklyDaily.choose({course,rows,state,today:dailyDay,plan,topics});
    assert.equal(chosen.id,skill);
    assert.equal(ctx.window.WeeklyBank,undefined);
    assert.equal(ctx.window.WeeklyCodeBank,undefined);
    assert.doesNotMatch(JSON.stringify(chosen),/answers|comment|marks|uid|code|received/);
  }
});
test('Daily reuses Today receipts, projects the last three weeks including closed work, and returns only registered links',async()=>{
  const {pupil,api,t,release,requests,batches,uid,pathOf,engine}=await reviewClass();
  for(const [week,ago] of [[2,1],[3,2],[4,7],[5,1]])await release(week,ago,week===4);
  requests.length=0;
  const matched=[],identify=engine.identify;
  engine.identify=async(...args)=>{matched.push(args);return identify(...args);};
  const [home,first,other]=await Promise.all([api.agenda(),api.dailyReview(dailyDay),
    pupil.cloud.weekly('g11').dailyReview(dailyDay)]);
  assert.deepEqual(copy(home.sheets.map(s=>s.week)),[4]);
  assert.deepEqual(copy(first),[[5,1],[3,2],[4,7]].map(([week,age])=>
    ({key:'signed1',week,number:1,submittedDay:dailyDay-12,returnedDay:dailyDay-age})));
  assert.deepEqual(other,first);
  assert.equal(matched.length,6);
  assert(matched.every(([c,text])=>c==='g11'&&['Exact prompt','Other prompt'].includes(text)));
  assert.equal(batches.length,1);
  assert.deepEqual(batches[0].mask.fieldPaths,['questions','maxima','uid','version','marks','received']);
  assert.deepEqual(batches[0].documents,[5,4,3].flatMap(n=>{
    const base=dailyRoot+'/'+pathOf(n);
    return [base,base+'/returns/'+uid+'_1',base+'/drafts/'+uid,base+'/versions/'+uid+'_2'];
  }));
  assert.equal(requests.filter(r=>r.path.endsWith('/sheets')).length,1);
  assert.equal(requests.filter(r=>r.path===pathOf(4)+'/versions/'+uid+'_1').length,1);
  assert(!requests.some(r=>r.path.includes('2026-w2')));
  for(const {path,mask} of requests)assert.deepEqual(mask,path.endsWith('/sheets')?
    ['title','week','year','open','due']:['version','received']);
  assert(!JSON.stringify(home).includes('Exact prompt'));
  first[0].key='tampered';
  assert.equal((await api.dailyReview(dailyDay))[0].key,'signed1');
  await assert.rejects(t.dailyReview(dailyDay));
});
test('Daily ignores drafts, a newer unmarked version and a return invalidated by a same-account write',async()=>{
  const {db,api,release,batches}=await reviewClass(),s=await release(2);
  const other=(await client(db)).api;
  await api.agenda();
  const draft=await other.save(s,2,answers,null);
  assert.deepEqual(copy(await api.dailyReview(dailyDay)),[]);
  await api.agenda(true);
  assert.deepEqual(copy(await api.dailyReview(dailyDay)),[]);
  assert.equal(batches.length,1,'An active draft must not trigger a mark read');
  await api.submit(s,2,answers,draft.stamp,help);
  assert.deepEqual(copy(await api.dailyReview(dailyDay)),[]);
  assert.equal(batches.length,1,'No grade for V2, no projection');
  const second=await release(3);
  assert.equal((await api.dailyReview(dailyDay))[0].week,3);
  await api.save(second,2,answers,null);
  assert.deepEqual(copy(await api.dailyReview(dailyDay)),[]);
});
test('Daily blocks superseded or ambiguous feedback and cannot finish after sign-out',async()=>{
  const {api,db,pupil,release,uid,batches,pathOf,engine}=await reviewClass(2);
  const s=await release(2);
  const result=await api.dailyReview(dailyDay);
  assert.deepEqual(copy(result),[{key:'limits1',week:2,number:1,submittedDay:dailyDay-12,returnedDay:dailyDay-1}]);
  const base=pathOf(2);
  for(const alter of [
    rows=>rows.slice(1),
    rows=>[...rows,rows[0]],
    rows=>[{missing:'foreign'},...rows.slice(1)],
    rows=>{rows.find(r=>r.found?.fields.marks).found.fields.uid.stringValue='example-peer';return rows;},
    rows=>{rows.find(r=>r.found?.fields.maxima).found.fields.maxima.arrayValue.values[0].integerValue='3';return rows;},
    rows=>{rows.find(r=>r.found?.fields.marks).found.fields.marks.arrayValue.values[0].integerValue='';return rows;}
  ]){
    batches.change=alter;await api.agenda(true);
    assert.deepEqual(copy(await api.dailyReview(dailyDay)),[]);
  }
  delete batches.change;
  const feedback=db.docs.get(base+'/returns/'+uid+'_1').fields;
  for(const age of [0,8,-1]){
    feedback.received.timestampValue=dailyStamp(age);
    await api.agenda(true);
    assert.deepEqual(copy(await api.dailyReview(dailyDay)),[]);
  }
  feedback.received.timestampValue=dailyStamp(1);
  await api.agenda(true);
  const other=(await client(db,2)).api;
  const draft=await other.save(s,2,answers,null);
  await other.submit(s,2,answers,draft.stamp,help);
  assert.deepEqual(copy(await api.dailyReview(dailyDay)),[]);
  await release(3);
  engine.identify=async()=>{pupil.cloud.logout();return 'limits1';};
  await assert.rejects(api.dailyReview(dailyDay),/Signed out/);
});
// Mimic unordered, explicitly missing rows from Firestore batchGet. Test
// against the production adapter without exposing assignment bodies to it.
function receiptBatches(db,pupil){
  const requests=[],fetch=pupil.ctx.fetch;
  pupil.ctx.fetch=async(url,params)=>{
    if(url!==root+':batchGet')return fetch(url,params);
    const {documents,mask}=JSON.parse(params.body);
    assert.equal(params.method,'POST');
    assert.equal(documents.length<=6,true);
    assert.deepEqual(mask.fieldPaths,['version','received']);
    requests.push(documents);
    const rows=documents.map(name=>{
      const base=root.slice(root.indexOf('projects/'))+'/';
      assert.ok(name.startsWith(base));
      const key=name.slice(base.length);
      const prefix='classWeeks/g11/sheets/';
      assert.ok(key.startsWith(prefix));
      const uid=db.members[0].uid;
      assert.ok(key.endsWith('/drafts/'+uid)||key.endsWith('/versions/'+uid+'_1'));
      const doc=db.docs.get(key);
      if(!doc)return {missing:name};
      const {version,received}=doc.fields;
      return {found:{name,fields:{version,received}}};
    }).reverse();
    return {ok:true,status:200,json:async()=>requests.change?requests.change(rows):rows};
  };
  return requests;
}
async function manyWeeks(){
  const db=fixture(),teacher=await client(db,3),pupil=await client(db);
  for(let w=2;w<=8;w++){
    await teacher.api.publish({...sample('g11',w),due:'2098-01-0'+w},cards);
  }
  const weeks=Object.fromEntries((await pupil.api.sheets()).map(s=>[s.week,s]));
  async function send(w){
    const s=weeks[w],saved=await pupil.api.save(s,1,answers,null);
    await pupil.api.submit(s,1,answers,saved.stamp,help);
  }
  return {db,pupil,weeks,send,batches:receiptBatches(db,pupil)};
}
test('Today finds the nearest unfinished week, including a resubmission draft outside the latest three',async()=>{
  const {pupil,weeks,send,batches}=await manyWeeks();
  await send(2);
  const first=await pupil.api.agenda();
  assert.deepEqual(Array.from(first.sheets,s=>s.week),[3,4]);
  assert.equal(first.sheets[0].status.version,0);
  assert.equal(batches.length,1);
  assert.ok(batches[0].every(name=>!/2026-w[5-8]/.test(name)));
  for(const w of [3,4,5,6,7,8])await send(w);
  const edited=await pupil.api.save(weeks[5],2,answers,null);
  const next=await pupil.api.agenda();
  assert.equal(next.count,7);
  assert.equal(next.sheets[0].week,5);
  assert.equal(next.sheets[0].status.version,1);
  assert.equal(next.sheets[0].status.draft,2);
  assert.equal(batches.length,3);
  assert.ok(!JSON.stringify(next).includes(answers[0]));
  assert.ok(!JSON.stringify(next).includes('example-g11'));
  await pupil.cloud.weekly('g11').agenda();
  assert.equal(batches.length,3);
  await pupil.api.submit(weeks[5],2,answers,edited.stamp,help);
  const done=await pupil.api.agenda();
  assert.ok(done.sheets.every(s=>s.status.version&&!s.status.draft));
  assert.equal(done.sheets[0].week,8);
});
test('a second V2 edit joins Today from the same batch without extra reads or a third action',async()=>{
  const {pupil,weeks,send,batches}=await manyWeeks();
  await send(3);
  await pupil.api.save(weeks[3],2,answers,null);
  const seen=[],fetch=pupil.ctx.fetch;
  pupil.ctx.fetch=(url,options)=>{seen.push(new URL(url).pathname.split('/').at(-1));return fetch(url,options);};
  const data=await pupil.api.agenda();
  assert.deepEqual(Array.from(data.sheets,s=>[s.week,s.status.version,s.status.draft]),[[2,0,0],[3,1,2]]);
  assert.equal(batches.length,1);
  assert.deepEqual(seen.sort(),['documents:batchGet','g11:runQuery','sheets']);
  assert.ok(!JSON.stringify(data).includes(answers[0]));
});
test('an incomplete or foreign receipt batch cannot turn into a false missing submission or a cached result',async()=>{
  const {pupil,batches}=await manyWeeks();
  for(const alter of [
    rows=>rows.slice(1),rows=>[rows[0],...rows],rows=>[{missing:'other'},...rows.slice(1)],
    rows=>[{found:{name:rows[0].missing,fields:{}}},...rows.slice(1)]
  ]){
    batches.change=alter;
    const unknown=await pupil.api.agenda();
    assert.ok(unknown.sheets.length&&unknown.sheets.every(s=>s.status===null));
  }
  delete batches.change;
  assert.equal((await pupil.api.agenda()).sheets[0].status.version,0);
  assert.equal(batches.length,5);
});
test('open late work follows undated and upcoming deadlines in Shanghai',async()=>{
  const {pupil}=await manyWeeks();
  const rows=['2026-12-28','','2026-12-31','2026-12-30','2026-12-29'].map((due,i)=>({...sample('g11',2+i),due}));
  assert.deepEqual(rows.sort((a,b)=>pupil.W.byDeadline(a,b,'2026-12-30')).map(s=>s.week),[5,4,3,6,2]);
});
test('the class site copies only the public URL, grade and week for the learner',async()=>{
  const db=fixture();
  await lesson(db);
  const teacher=await ui(db,3);
  assert.ok(!teacher.contains('Copy student link'));
  teacher.ctx.location=new URL('https://haoni0818.github.io/cs-learning-platform/teacher.html?includeTest=1#local');
  let copied;
  teacher.ctx.navigator={clipboard:{writeText:async value=>{copied=value;}}};
  await teacher.click('All weeks');
  await teacher.click('Copy student link');
  assert.equal(copied,'https://haoni0818.github.io/cs-learning-platform/#weekly/g11/2026-w2');
});
test('opening a weekly link looks up only the requested sheet in the signed-in course',async()=>{
  const db=fixture(),{s,pupil,teacher}=await lesson(db);
  const k=pupil.W.key(s);
  await teacher.cloud.weekly('g12').publish({...sample('g12'),title:'Other class'},cards);
  const start=db.log.length;
  assert.equal((await pupil.api.sheet(k)).title,'Example');
  await assert.rejects(pupil.api.sheet('../g12/sheets/'+k));
  assert.deepEqual(db.log.slice(start),['GET classWeeks/g11/sheets/'+k]);
  const view=await ui(db,0),calls=[];
  view.window.WeeklyStudent.today(view.root,(...args)=>calls.push(args));await settle();
  assert.ok(view.contains('Start assignment'));
  view.nodes('button').find(b=>b.className==='wk-next-lead').click();
  assert.deepEqual(calls,[[k]]);
});
test('Today opens a specific pending check, with no prompt or reply cached in the home screen data',async()=>{
  const db=fixture(),{s,code,read,age,question,teacher,learner}=await prepared(db);
  age(3);const v=await read(),item=question(v,'day2');
  await teacher.issue(s,code,v,'day2',item);
  const data=await learner.agenda();
  assert.equal(data.pending.length,1);
  assert.equal(data.pending[0].question,1);
  assert.equal(data.pending[0].prompt,undefined);
  const t=await learner.assigned(data.pending[0]);
  assert.equal(t.prompt,item.prompt);
  assert.equal((await (await client(db,1)).api.agenda()).pending.length,0);
  await learner.answerTask(t,oneReply);
  assert.equal((await learner.agenda()).pending.length,0);
  assert.equal((await learner.assigned(data.pending[0])).state,'answered');
});
test('a delayed check is private to its recipient, scoped to one version and answered exactly once',async()=>{
  const db=fixture(),{s,code,read,age,question,teacher,learner}=await prepared(db);
  const student2=(await client(db,1)).api,senior=(await client(db,2)).api;
  let v=await read();
  const issue=stage=>teacher.issue(s,code,v,stage,question(v,stage));
  await assert.rejects(issue('day2'),{code:'invalid'});
  age(3);v=await read();
  await assert.rejects(issue('day7'),{code:'invalid'});
  await assert.rejects(teacher.issue(s,code,v,'day2',{prompt:'question | private guidance'}),{code:'invalid'});
  await assert.rejects(learner.issue(s,code,v,'day2',question(v,'day2')));
  await assert.rejects(teacher.inbox());
  const item=question(v,'day2');
  const posted=await issue('day2');
  assert.equal(posted.check.outcome,'unchecked');
  assert.equal(posted.check.variant,'bits1');
  assert.equal(posted.task.prompt,item.prompt);
  await assert.rejects(issue('day2'),{code:'conflict'});
  assert.equal((await student2.inbox()).length,0);
  assert.equal((await senior.inbox()).length,0);
  const [t]=await learner.inbox();
  assert.equal(t.prompt,item.prompt);
  assert.doesNotMatch(JSON.stringify(t),/example-g11|CS-|bits1|variant|support|solution|feedback|1024|Divide by/);
  assert.ok(!JSON.stringify(t).includes(item.answer));
  assert.equal((await read()).tasks.day2.state,'sent');
  for(const invalid of [{answer:''},{working:'   '},{working:'x'.repeat(1201)},{help:''},{stuck:1},{answer:'x'.repeat(601)}]){
    await assert.rejects(learner.answerTask(t,{...oneReply,...invalid}),{code:'invalid'});
  }
  await assert.rejects(teacher.answerTask(t,oneReply));
  await assert.rejects(learner.closeTask(s,code,t));
  await assert.rejects(teacher.shareSolution(s,code,t,item.answer),{code:'invalid'});
  const second=(await client(db,0)).api,stale=(await second.inbox())[0];
  const next=await learner.save(s,2,['edit','again'],null);
  await learner.submit(s,2,['edit','again'],next.stamp,['hint','none']);
  await teacher.collect(s,false);
  db.loseNext();
  const saved=await learner.answerTask(t,oneReply);
  assert.deepEqual(copy(saved.reply),oneReply);
  assert.equal(db.log.filter(x=>x.startsWith('WRITE ')&&x.includes('/retests/')).length,2);
  for(const change of [{working:'Another answer'},{help:'hint'},{stuck:true}]){
    await assert.rejects(second.answerTask(stale,{...oneReply,...change}),{code:'conflict'});
  }
  await assert.rejects(teacher.closeTask(s,code,posted.task),{code:'conflict'});
  const versions=(await teacher.roster(s)).students[0].versions;
  assert.equal(versions.length,2);
  assert.deepEqual(copy(versions[1].tasks),{});
  assert.equal(versions[0].checks.day2.outcome,'unchecked');
  assert.deepEqual(copy(versions[0].tasks.day2.reply),oneReply);
  assert.equal(versions[0].feedback,null);
  assert.deepEqual(copy(versions[0].answers),answers);
  assert.equal((await learner.inbox())[0].solution,undefined);
  await teacher.assess(s,code,1,{stage:'day2',question:1,variant:'bits1',outcome:'shown'},posted.check.stamp);
  await assert.rejects(teacher.shareSolution(s,code,saved,item.answer,'keep1'),{code:'invalid'});
  await assert.rejects(teacher.shareSolution(s,code,saved,item.answer,'__proto__'),{code:'invalid'});
  await teacher.shareSolution(s,code,saved,item.answer+'\n'+item.why);
  const worked=(await learner.inbox())[0];
  assert.equal(worked.received,saved.received);
  assert.equal(worked.practice,undefined);
  assert.equal(worked.solution,item.answer+'\n'+item.why);
  assert.deepEqual(copy(worked.reply),oneReply);
  assert.equal((await student2.inbox()).length,0);
  await assert.rejects(teacher.shareSolution(s,code,saved,'Overwrite'),{code:'conflict'});
});
test('withdrawal wins a race with an old tab and the teacher can continue in person',async()=>{
  const db=fixture(),{s,code,read,age,question,teacher,learner}=await prepared(db);
  age(8);
  const v=await read();
  const posted=await teacher.issue(s,code,v,'day7',question(v,'day7'));
  const [t]=await learner.inbox();
  await teacher.closeTask(s,code,posted.task);
  await assert.rejects(learner.answerTask(t,oneReply),{code:'conflict'});
  const closed=(await learner.inbox())[0];
  assert.equal(closed.state,'closed');assert.equal(closed.reply,undefined);
  const screen=await ui(db,0);
  assert.ok(!screen.contains('Open check'));
  await teacher.assess(s,code,1,{stage:'day7',question:1,variant:'bits1',outcome:'support'},posted.check.stamp);
  assert.equal((await read()).checks.day7.outcome,'support');
});

for(const kind of ['bitmap','bookmark']){
  test('the offline '+kind+' case can send, answer, review and explicitly return a worked solution',async t=>{
    const setup=await preview(t);if(!setup)return;
    const {dom,controls,window}=setup;
    const flip=async()=>{controls.swap.onclick();await settle();};
    const stuck=kind==='bookmark';
    controls[kind].onclick();await settle();
    const current=()=>dom.nodes('details').find(n=>n.className==='wk-check'&&n.open);
    const act=async label=>{
      const b=current().querySelectorAll('button').find(n=>n.textContent===label);
      assert.ok(b&&!b.disabled,label);b.click();await settle();
    };
    const question=current().querySelectorAll('p').find(p=>p.className.includes('wk-prompt')).textContent.slice(5);
    const answer=current().querySelectorAll('strong').find(p=>p.className==='wk-text').textContent;
    await act('Send to student');
    assert.ok(dom.contains('Waiting for a reply'));
    assert.match(controls.phase.textContent,/题目已发出/);
    assert.ok(!current().querySelectorAll('button').some(b=>b.textContent==='Demonstrated'));
    await flip();await dom.click('Open check →');
    assert.ok(dom.contains(question));
    assert.ok(!dom.contains('Teacher note')&&!dom.contains('CS-')&&!dom.contains('Homework mark ·'));
    assert.ok(!dom.contains(answer));
    await dom.click('Submit check');assert.ok(dom.contains('Write your answer'));
    if(stuck){
      const [flag]=dom.nodes('input');
      flag.checked=true;flag.onchange();
    }else dom.change('textarea',0,answer);
    await dom.click('Submit check');assert.ok(dom.contains('Show one step or tell'));
    const reason=stuck?'越界后保存哪个页码？':'I divided the bit count by 8.';
    dom.change('textarea',1,reason);
    await dom.click('Submit check');assert.ok(dom.contains('Choose the AI use option'));
    dom.change('select',0,'none');
    window.confirm=()=>false;await flip();
    assert.equal(dom.nodes('textarea')[1].value,reason);
    window.confirm=()=>true;
    await dom.click('Submit check');
    assert.ok(dom.contains('Check sent to your teacher'));
    assert.match(controls.phase.textContent,/已提交/);
    assert.ok(!dom.contains('Worked answer from your teacher'));
    await flip();
    assert.ok(dom.contains('1 to review · 0 waiting'));
    assert.ok(dom.contains(stuck?'Help requested':'Review reply'));
    assert.ok(dom.contains(reason));
    assert.ok(dom.contains(stuck?'def set_page':'80 × 40 × 4 / 8'));
    assert.ok(!dom.nodes('button').some(b=>b.textContent==='Share worked answer'));
    assert.ok(!dom.contains('1 of 1 now demonstrated'));
    if(!stuck){
      window.confirm=()=>false;await act('Demonstrated');
      assert.ok(dom.contains('1 to review'));
      window.confirm=()=>true;
    }
    await act(stuck?'Needs practice':'Demonstrated');
    assert.ok(dom.contains(stuck?'0 of 1 now demonstrated':'1 of 1 now demonstrated'));
    assert.ok(!dom.contains('1 to review'));
    await act('Share worked answer');
    assert.ok(dom.contains('Worked answer shared'));
    assert.match(controls.phase.textContent,/解法已发回/);
    await flip();await dom.click('View worked answer');
    assert.ok(dom.contains('Worked answer from your teacher'));
    assert.ok(dom.contains(reason));
    assert.ok(dom.contains(answer));
    assert.ok(!dom.contains('Teacher note'));
    await flip();
    controls.clock.value='7';controls.clock.onchange();await settle();
    assert.ok(current().querySelectorAll('p').some(p=>p.textContent.includes(stuck?'after each call':'two icons')));
    await act('Send to student');await act('Close unanswered check');
    assert.ok(dom.contains('The unanswered check is closed'));
  });
}

for(const [button,topic,clue] of [
  ['coach11','bits1','This is the size in bits.'],
  ['coach12','keep1','bookmark moved to the rejected page']
]){
  test('teacher inspects a possible pattern and the student completes private practice · '+topic,async t=>{
    const setup=await preview(t);if(!setup)return;
    const {dom,controls,window}=setup;
    const flip=async()=>{controls.swap.onclick();await settle();};
    controls[button].onclick();await settle();
    assert.ok(dom.contains('POSSIBLE PATTERN'));
    assert.ok(dom.contains(clue));
    assert.equal(dom.nodes('select')[0].value,topic);
    await flip();
    assert.ok(!dom.contains('POSSIBLE PATTERN'));
    await dom.click('View receipt');
    assert.ok(!dom.contains('Start guided practice'));
    await flip();
    window.confirm=()=>false;await dom.click('Share worked answer');
    assert.ok(!dom.contains('Worked answer shared'));
    window.confirm=()=>true;await dom.click('Share worked answer');
    assert.ok(dom.contains('Worked answer shared'));
    await flip();await dom.click('View worked answer');
    assert.ok(!dom.contains(clue));
    await dom.click('Start guided practice');
    assert.ok(dom.contains('PRIVATE PRACTICE'));
    assert.ok(!dom.contains('Worked answer from your teacher'));
    const stem=()=>dom.nodes('p').find(p=>p.className.includes('wk-stem')).textContent;
    const readCard=solo=>{
      const cards=Array.from({length:120},(_,n)=>window.WeeklyPractice.lesson(topic,n,solo));
      const match=cards.find(c=>c.prompt===stem());
      assert.ok(match);return match;
    };
    const guide=readCard(false);
    await dom.click('Hint in Chinese');
    assert.ok(dom.contains(guide.steps[0].zh));
    dom.change('input',0,'partial');
    await dom.click('‹ Worked answer');await dom.click('‹ All weeks');
    await dom.click('View worked answer');await dom.click('Resume practice');
    assert.equal(stem(),guide.prompt);assert.ok(dom.contains(guide.steps[0].zh));
    assert.equal(dom.nodes('input')[0].value,'partial');
    for(const [i,step] of guide.steps.entries()){
      assert.ok(dom.contains(step.question));
      dom.change('input',0,'wrong');await dom.click('Check step');
      assert.ok(!dom.nodes('button').some(b=>b.textContent==='Next step'));
      if(i===0)await dom.click('Show this step');
      else{
        dom.change('input',0,String(step.value));await dom.click('Check step');
        assert.ok(dom.contains('Correct.'));
      }
      assert.ok(dom.contains(step.method));
      await dom.click(i===guide.steps.length-1?'Try a fresh question →':'Next step');
    }
    assert.ok(dom.contains('TRY A FRESH QUESTION'));
    const fresh=readCard(true);
    assert.notEqual(fresh.prompt,guide.prompt);
    assert.equal(dom.nodes('input')[0].value,'');
    assert.ok(!dom.contains('Show this step'));
    assert.ok(!dom.contains(fresh.steps[0].method));
    dom.change('input',0,String(fresh.steps.at(-1).value));await dom.click('Check answer');
    assert.ok(dom.contains('Correct on your first try.'));
    await dom.click('Try another question');
    assert.notEqual(stem(),fresh.prompt);
    dom.change('input',0,'???');await dom.click('Check answer');
    await dom.click('Show method');
    assert.ok(!dom.contains('Correct on your first try.'));
    await dom.click('‹ Worked answer');
    assert.ok(dom.contains('Worked answer from your teacher'));
    await flip();
    assert.ok(dom.contains('0 of 1 now demonstrated the same skill'));
    assert.ok(!dom.contains('1 of 1 now demonstrated the same skill'));
    // The ordinary unsent demonstration is still untouched.
    controls[topic==='bits1'?'bitmap':'bookmark'].onclick();await settle();
    assert.ok(dom.contains('Send to student'));
    assert.ok(!dom.contains('Worked answer shared'));
  });
}
test('the teacher can use a different practice topic or omit practice entirely',async t=>{
  for(const key of ['pixels1','']){
    const setup=await preview(t);if(!setup)return;
    const {dom,controls}=setup;
    controls.coach11.onclick();await settle();
    dom.change('select',0,key);
    await dom.click('Share worked answer');
    controls.swap.onclick();await settle();
    await dom.click('View worked answer');
    assert.equal(dom.contains('Start guided practice'),Boolean(key));
    if(key)assert.ok(dom.contains('NEXT · Pixels and colour depth'));
  }
});

test('both classroom dashboards project only fresh examples and never change an observation',async t=>{
  const setup=await preview(t,true);if(!setup)return;
  const {dom,controls,window}=setup;
  const room=()=>dom.nodes('div').find(n=>n.className==='wk-room');
  const content=node=>node.querySelectorAll('p,strong,span,small,h3,summary,button').map(n=>n.textContent).join('\n');
  for(const [id,skill,count] of [['class11','Bits to bytes',3],['class12','Keep state on rejection',2]]){
    if(id==='class12'){controls[id].onclick();await settle();}
    assert.ok(room()&&!room().hidden);
    assert.ok(controls.flow.hidden);
    const before=content(room());
    assert.match(before,/8 \/ 9\nSubmitted\n7 \/ 8\nChecked\n4\nNeed practice/);
    assert.ok(before.includes(skill+' · 2'));
    assert.match(before,/3 ready · 1 waiting for a reply · 1 not submitted/);
    assert.match(before,/1 of 3 demonstrated/);
    assert.match(before,/2 still need practice · 1 not checked · 1 not due · 1 different or early/);
    const board=()=>dom.nodes('dialog')[0];
    const boardText=()=>{
      assert.ok(board().open);
      const text=content(board());
      assert.doesNotMatch(text,/CS-|V1|Teacher note|AI use|homework|mark [0-9]|disclosure|classroom|waiting|practice group/i);
      assert.ok(!text.includes(skill));
      return text;
    };
    await dom.click('Project lesson');
    assert.match(boardText(),/WORK TOGETHER · 1/);
    const question=board().querySelectorAll('p').find(p=>p.className==='wk-text').textContent;
    assert.ok(!board().querySelectorAll('div').some(x=>x.className==='wk-board-work'));
    let cancelled=false;
    board().oncancel({preventDefault(){cancelled=true;}});
    assert.ok(cancelled&&board().open);
    await dom.click('Give a hint');
    assert.ok(board().querySelectorAll('p').some(n=>n.className==='wk-board-hint'));
    for(let i=0;i<count;i++){
      assert.ok(boardText().includes('WORK TOGETHER · '+(i+1)+' / '+count));
      await dom.click('Show step');
      const working=board().querySelectorAll('div').find(n=>n.className==='wk-board-work');
      assert.equal(working.querySelectorAll('p').length,i+1);
      await dom.click(i===count-1?'Try it on your own':'Next step');
    }
    assert.match(boardText(),/TRY IT ON YOUR OWN/);
    assert.ok(!boardText().includes(question));
    assert.ok(!boardText().includes('Answer · '));
    assert.equal(board().querySelectorAll('div').some(x=>x.className==='wk-board-work'),false);
    await dom.click('Show working');assert.match(boardText(),/Answer · /);
    const solo=board().querySelectorAll('p').find(p=>p.className==='wk-text').textContent;
    await dom.click('New question');assert.ok(!boardText().includes(solo));
    await dom.click('Back to teacher');assert.equal(dom.nodes('dialog').length,0);
    assert.equal(content(room()),before);
    await dom.click('Refresh submissions');
    assert.equal(content(room()),before);
  }
  await dom.click('Project lesson');await dom.click('Skip to a fresh question');
  window.WeeklyTeacher.reset();
  assert.equal(dom.nodes('dialog').length,0);
});
test('a changed focus in either class links privately to the original in-class question',async t=>{
  const setup=await preview(t,true);if(!setup)return;
  const {dom,controls}=setup;
  for(const [id,q,skill] of [['class11',2,'Pixels and colour depth'],['class12',1,'Inclusive limits']]){
    controls[id].onclick();await settle();
    const room=dom.nodes('div').find(n=>n.className==='wk-room');
    const details=room.querySelectorAll('details').find(d=>d.querySelectorAll('summary')
      .some(n=>n.textContent==='Original skill unconfirmed · 1'));
    assert.ok(details&&!details.open);
    details.open=true;
    const [link]=details.querySelectorAll('button');
    assert.ok(link.textContent.startsWith('Open Q'+q+' · '+skill+' · '));
    assert.equal(link.querySelectorAll('small')[0].textContent,'Day 7 checked a different skill');
    link.click();await settle();
    const selected=dom.nodes('details').find(n=>n.className==='wk-check'&&n.open);
    assert.ok(selected.querySelectorAll('summary')[0].textContent.startsWith('In class'));
    assert.ok(selected.querySelectorAll('p').some(n=>n.textContent.startsWith('Q'+q+' · ')));
    assert.ok(selected.querySelectorAll('small').some(n=>n.textContent==='Saved focus · '+skill));
    await dom.click('Back to class review');
  }
});
test('drill down to the right version and stage, review a reply, then return to updated groups',async t=>{
  const setup=await preview(t,true);if(!setup)return;
  const {dom,window}=setup;
  const room=()=>dom.nodes('div').find(n=>n.className==='wk-room');
  await dom.click('Pixels and colour depth · 1');
  assert.ok(room().querySelectorAll('p').some(p=>p.textContent.includes('How many bits does each pixel use?')));
  const requested=room().querySelectorAll('button').find(b=>b.textContent.startsWith('Asked for help'));
  assert.match(requested.textContent,/Day 7/);
  await dom.click(requested.textContent);
  assert.ok(room().hidden);
  const current=()=>dom.nodes('details').find(n=>n.className==='wk-check'&&n.open);
  assert.ok(current().querySelectorAll('p,pre').some(p=>p.textContent.includes('divide by 8 for each icon')));
  current().querySelectorAll('button').find(b=>b.textContent==='Demonstrated').click();await settle();
  await dom.click('Back to class review');
  assert.equal(room().hidden,false);
  assert.ok(room().querySelectorAll('strong').some(n=>n.textContent==='2 of 4 demonstrated'));
  assert.ok(room().querySelectorAll('button').some(b=>b.textContent==='Bits to bytes · 1'));
  assert.ok(!room().querySelectorAll('button').some(b=>b.textContent.startsWith('Asked for help')));
  assert.equal(room().querySelectorAll('button').find(b=>b.textContent==='Pixels and colour depth · 1')['aria-pressed'],'true');
  const first=room().querySelectorAll('button').find(b=>b.textContent.startsWith('First check'));
  await dom.click(first.textContent);
  assert.ok(current().querySelectorAll('summary')[0].textContent.startsWith('In class'));
  dom.change('textarea',0,'Unsaved comment.');
  window.confirm=()=>false;
  await dom.click('Back to class review');
  const due=room().querySelectorAll('button').find(b=>b.textContent.startsWith('Ready to check'));
  await dom.click(due.textContent);
  assert.equal(room().hidden,false);
  await dom.click('Submissions & checks');
  assert.equal(dom.nodes('textarea')[0].value,'Unsaved comment.');
  window.confirm=()=>true;
  await dom.click('Class review');await dom.click(due.textContent);
  assert.ok(current().querySelectorAll('summary')[0].textContent.startsWith('After 2 days'));
});

test('the question bank demo projects any lesson before a class submits work',async t=>{
  const setup=await preview(t,false,true);if(!setup)return;
  const {dom,window,controls}=setup;
  assert.ok(dom.contains('G11 · Question bank')&&controls.flow.hidden);
  for(const grade of ['g11','g12']){
    if(grade==='g12'){controls.bank12.onclick();await settle();}
    assert.ok(dom.contains(grade.toUpperCase()+' · Question bank'));
    const choices=dom.nodes('div').find(n=>n.className==='wk-choices');
    assert.equal(choices.querySelectorAll('button').length,8);
    for(const [key,name] of Object.entries(window.Weekly.focuses[grade])){
      const item=window.WeeklyBank.get(grade,key);
      await dom.click(name);
      assert.ok(dom.contains(item.prompt)&&dom.contains(item.why));
      assert.ok(dom.contains(window.WeeklyReview.questions[key]));
      await dom.click('Project lesson');
      const [dialog]=dom.nodes('dialog');
      const visible=()=>dialog.querySelectorAll('p,strong,span,button,small').map(x=>x.textContent).join('\n');
      assert.ok(dialog.open&&visible().includes('WORK TOGETHER'));
      assert.ok(!visible().includes(item.prompt)&&!visible().includes(item.why));
      assert.doesNotMatch(visible(),/CS-|Teacher guide|AI use|MARKS|ASSIGNMENT PREVIEW|Answer · /);
      await dom.click('Show step');await dom.click('Skip to a fresh question');
      assert.ok(visible().includes('TRY IT ON YOUR OWN')&&!visible().includes('Answer · '));
      await dom.click('Show working');assert.match(visible(),/Answer · /);
      await dom.click('Back to teacher');
      await dom.click('Try student practice');
      assert.ok(dom.contains('PRIVATE PRACTICE')&&dom.contains('STEP 1 OF '));
      await dom.click('Hint in Chinese');
      assert.ok(dom.nodes('p').some(x=>/[\u4e00-\u9fff]/.test(x.textContent)));
      await dom.click('‹ Question bank');
      assert.ok(dom.contains(item.prompt)&&!dom.contains('PRIVATE PRACTICE'));
    }
  }
  controls.bank11.onclick();await settle();
  await dom.click('FOR loop trace');await dom.click('Start assignment');
  await dom.click('Add from bank');
  window.confirm=()=>false;
  controls.bank12.onclick();await settle();
  assert.ok(dom.contains('New G11 assignment'));
  assert.equal(dom.nodes('textarea').length,4);
});
test('build a full bank assignment, keep the edits and protect private notes for both grades',async()=>{
  for(const [grade,index] of [['g11',0],['g12',2]]){
    const db=fixture(),teacher=await ui(db,3);
    await teacher.click('Question bank');
    assert.ok(!teacher.contains('Try student practice'));
    if(index===2)await teacher.click('G12');
    assert.ok(!db.log.some(p=>p.includes('/versions')||p.includes('/checks')));
    const B=teacher.window.WeeklyBank,keys=Array.from(B.topics(grade));
    await teacher.click('Start assignment');
    assert.equal(teacher.nodes('textarea').length,2);
    assert.equal(teacher.nodes('select')[1].value,keys[1]);
    for(let i=1;i<8;i++)await teacher.click('Add from bank');
    assert.equal(teacher.nodes('textarea').length,16);
    assert.equal(teacher.nodes('select')[1].disabled,true);
    await teacher.click('Remove last');
    assert.equal(teacher.nodes('select')[1].disabled,false);
    await teacher.click('Add from bank');
    teacher.change('textarea',0,'My edited question');
    teacher.window.confirm=()=>false;await teacher.click('Question bank');
    assert.ok(teacher.contains('New '+grade.toUpperCase()+' assignment'));
    teacher.window.confirm=()=>true;await teacher.click('Publish to '+grade.toUpperCase());
    const learner=await ui(db,index),[sheet]=await learner.api.sheets();
    const api=teacher.cloud.weekly(grade),{cards}=await api.roster(sheet);
    assert.equal(sheet.questions.length,8);assert.equal(sheet.questions[0],'My edited question');
    assert.equal(B.match(sheet,0),undefined);
    await learner.click('Open assignment →');
    assert.equal(learner.window.WeeklyBank,undefined);
    assert.ok(!learner.contains('Teacher guide'));
    for(const [i,key] of keys.entries()){
      const item=B.get(grade,key);
      if(i)assert.equal(sheet.questions[i],item.prompt);
      assert.equal(cards[i],item.cards);
      assert.equal(sheet.maxima[i],item.marks);
      assert.ok(!learner.contains(item.why));
      assert.ok(!learner.contains(item.cards.split('|')[0].trim()));
    }
  }
});

for(const [grade,index,keys] of [['g11',0,['signed1','transfer1','loop1','stack1']],['g12',2,['override1','recur1','search1','links1']]]){
  test(grade+' · send, review and release private practice for every new bank topic',async()=>{
    for(const key of keys){
      const db=fixture(),t=await ui(db,3);
      const {Weekly:W,WeeklyBank:B,WeeklyVariants:V}=t.window;
      const starter=B.get(grade,key),name=W.focuses[grade][key];
      if(index===2)await t.click('G12');
      await t.click('Question bank');await t.click(name);await t.click('Start assignment');
      await t.click('Publish to '+grade.toUpperCase());
      const learner=await ui(db,index),[s]=await learner.api.sheets();
      const api=t.cloud.weekly(grade);
      assert.equal(s.questions[0],starter.prompt);
      const work=[String(starter.patterns[0].value)],draft=await learner.api.save(s,1,work,null);
      await learner.api.submit(s,1,work,draft.stamp,['generated']);
      await t.click('Submissions & checks');
      const label=db.members[index].code+' · V1 · To mark';
      await t.click(label);
      assert.ok(t.contains('Teacher guide')&&t.contains(starter.why));
      assert.ok(t.contains('Possible pattern')&&t.contains(starter.patterns[0].ask));
      await t.click('Needs practice');
      assert.ok(t.contains('Saved focus · '+name));
      await t.click('Class review');
      assert.ok(t.contains(name+' · 1')&&t.contains(t.window.WeeklyReview.questions[key]));
      for(const [path,d] of db.docs)if(/\/versions\/|_now$/.test(path)){
        d.createTime=d.fields.received.timestampValue=new Date(Date.now()-3*86400000).toISOString();
      }
      const read=async()=>(await api.roster(s)).students[0].versions[0];
      const v=await read(),task=V.prompt(s,v,0,'day2',[starter.cards]);
      assert.equal(task.variant,key);
      await t.click('Refresh submissions');await t.click('Submissions & checks');await t.click(label);
      await t.click('Send to student');
      await learner.click('Refresh weeks');await learner.click('Open check →');
      assert.ok(learner.contains(task.prompt)&&!learner.contains(task.why));
      learner.change('textarea',0,String(task.patterns[0].value));
      learner.change('textarea',1,'My first step');learner.change('select',0,'none');
      await learner.click('Submit check');
      await t.click('Refresh submissions');await t.click(label);
      // Some loops have initial Total equal to the last selected value.
      // Omitting either produces the same number and must suppress a guess.
      const ambiguous=task.patterns.filter(p=>p.value===task.patterns[0].value).length>1;
      assert.equal(t.contains('POSSIBLE PATTERN'),!ambiguous,key+' · '+task.prompt);
      if(!ambiguous)assert.ok(t.contains(task.patterns[0].ask));
      const current=t.nodes('details').find(n=>n.open&&n.className==='wk-check');
      current.querySelectorAll('button').find(n=>n.textContent==='Needs practice').click();await settle();
      assert.equal(t.nodes('select')[0].value,key);
      await t.click('Share worked answer');
      await learner.click('Back to weekly assignments');await learner.click('View worked answer');
      assert.ok(learner.contains(task.why)&&!learner.contains('POSSIBLE PATTERN'));
      await learner.click('Start guided practice');
      assert.ok(learner.contains(name)&&learner.contains('STEP 1 OF '));
      await learner.click('Hint in Chinese');
      assert.ok(learner.nodes('p').some(x=>/[\u4e00-\u9fff]/.test(x.textContent)));
      const saved=await read();
      assert.equal(saved.checks.day2.variant,key);
      assert.equal(saved.feedback,null);
      assert.deepEqual(copy(saved.answers),work);
      assert.deepEqual(copy(saved.help),['generated']);
    }
  });
}

async function codingPreview(t,report=false){
  const {spawnSync}=require('node:child_process');
  const source=spawnSync(process.env.PYTHON||(process.platform==='win32'?'python':'python3'),['-B','-X','utf8','-c','from scripts.preview_weekly_python import page;print(page(report='+(report?'True':'False')+'))'],
    {cwd:path.join(__dirname,'..'),encoding:'utf8',maxBuffer:12*1024*1024});
  if(source.error?.code==='ENOENT')return t.skip('Needs Python to assemble the preview');
  assert.equal(source.status,0,source.stderr);
  const html=source.stdout.replaceAll('\r\n','\n');
  const hash=payload=>require('node:crypto').createHash('sha256').update(payload).digest('base64');
  const code=html.split('<script>')[1].split('</script>')[0];
  const runtime=Buffer.from(html.match(/id="python-data">([^<]+)/)[1],'base64');
  assert.equal(hash(runtime),hash(fs.readFileSync(path.join(__dirname,'../deploy/vercel/python-0295.bin'))));
  const frame=Buffer.from(code.match(/new TextDecoder\(\).decode\(Uint8Array.from\(atob\('([^']+)'/)[1],'base64').toString();
  const host=frame.split('<script>')[1].split('</script>')[0];
  assert.ok(frame.includes("'sha256-"+hash(host)+"'"));
  for(const block of [code,html.split('<style>')[1].split('</style>')[0],host])
    assert.ok(html.includes("'sha256-"+hash(block)+"'"));
  assert.match(code,/host\.setAttribute\('sandbox','allow-scripts'\)/);
  assert.doesNotMatch(code,/\bfetch\(|localStorage|sessionStorage|https?:\/\//);
  for(const page of [html,frame])assert.match(page,/connect-src 'none'/);
  const dom=mockDOM(),doc=dom.document,lookup=doc.getElementById;
  const controls={};
  for(const key of ['student','learner','teacher','bank','lab-task','clock','hint','report']){
    const el=doc.createElement('div');dom.root.append(el);controls[key]=el;
  }
  doc.getElementById=id=>lookup(id)||controls[id];
  const window={confirm:()=>true,addEventListener(){},removeEventListener(){}};
  vm.runInNewContext(code,{window,document:doc,AbortController});
  await settle();
  return {dom,controls,window};
}

test('the bundled G12 rehearsal opens the queue bug, keeps drafts private and switches between all tasks',async t=>{
  const setup=await codingPreview(t);if(!setup)return;
  const {dom,controls,window}=setup;
  const pick=controls['lab-task'];
  assert.equal(pick.children.length,13,controls.hint.textContent);
  assert.ok(dom.contains('Week 2 · Circular queue'));
  const buggy=dom.nodes('textarea')[0].value;
  assert.match(buggy,/if rear >= len\(self.jobs\)/);
  assert.ok(dom.contains('Check code'));
  const seen=new Set();
  for(const option of pick.children){
    pick.value=option.value;await pick.onchange();await settle();
    assert.ok(dom.contains(option.textContent));
    const question=dom.nodes('p').find(p=>p.className==='wk-text');
    const task=window.WeeklyPython.match('g12',question.textContent);
    assert.ok(task&&!seen.has(task.id));seen.add(task.id);
    assert.ok(dom.contains('Check code')&&dom.contains('Trace one case'));
  }
  pick.value=pick.children[0].value;await pick.onchange();await settle();
  assert.equal(dom.nodes('textarea')[0].value,buggy);
  await controls.teacher.onclick();await settle();
  assert.ok(dom.contains('0 of 2 submitted')&&!dom.contains('if rear >= len(self.jobs)'));
  await controls.learner.onclick();await settle();
  dom.change('select',0,'none');await dom.click('Submit V1');
  assert.ok(dom.contains('Submitted to your teacher'));
  await controls.teacher.onclick();await settle();await dom.click('CS-CCCCCCCC · V1 · To mark');
  assert.ok(dom.contains(buggy)&&dom.contains('Teacher guide'));
  assert.ok(!dom.contains('Check code'));
  await dom.click('Needs practice');
  controls.clock.value='2';await controls.clock.onchange();await settle();
  await dom.click('CS-CCCCCCCC · V1 · To mark');
  await dom.click('Send to student');
  await controls.learner.onclick();await settle();
  await dom.click('Open check →');
  assert.ok(dom.contains('Original programming task'));
  assert.ok(dom.contains('A queue of capacity 2 holds 4 then 8'));
  assert.ok(!dom.contains('A failed insertion changes nothing'));
  assert.ok(!dom.contains('Check code'));
  await controls.bank.onclick();await settle();
  assert.ok(dom.contains('G12 · Python tasks'));
  await dom.click('Start assignment');
  await dom.click('Publish to G12');
  await controls.learner.onclick();await settle();
  assert.ok(dom.contains('Week 15 · Circular queue'));
  assert.equal(dom.nodes('textarea')[0].value,'');
});

test('a submitted weekly program can open on a new device without replacing work or claiming a pass',async()=>{
  const db=fixture(),teacher=await ui(db,3),t=teacher.cloud.weekly('g12');
  const {api}=await client(db,2),bank=teacher.window.WeeklyCodeBank;
  const prompts=['constructor','counter','aggregation','setter'].map(id=>bank.get('g12','py-'+id).prompt);
  prompts[2]+=' Include one more method.';
  const s={...sample('g12'),questions:prompts,maxima:[5,4,5,5]};
  const starter=teacher.window.OOPTasks.find(task=>task.id==='setter').starter;
  const work=['print(2)','print(3)','print(4)',starter];
  await t.publish(s,work.map(()=>cards[0]));
  for(const version of [1,2]){
    const answers=['print('+version+')',...work.slice(1)];
    const draft=await api.save(s,version,answers,null);
    await api.submit(s,version,answers,draft.stamp,work.map(()=>'none'));
  }
  const p=await ui(db,2),cache=new Map(),opened=[];
  p.ctx.localStorage={getItem:k=>cache.get(k),setItem:(k,v)=>cache.set(k,v)};
  for(const name of ['g12-week','oop'])vm.runInContext(read(name),p.ctx);
  const task=p.window.OOPTasks.find(t=>t.id==='constructor');
  const progress=p.window.OOPPractice.library('learner',{saveProgress:()=>assert.fail('Unexpected profile write')});
  const buttons=()=>p.nodes('button').filter(b=>b.textContent==='Continue in Paper 4');
  async function show(){
    p.root.replaceChildren();
    p.window.WeeklyStudent.mount(p.root,()=>{},p.W.key(s),null,null,{pythonProgress:progress,openPython:id=>opened.push(id)});
    await settle();return buttons();
  }
  const first=await show();
  assert.equal(first.length,2);assert.equal(cache.size,0);
  const reads=db.log.length;
  first[0].click();
  assert.deepEqual(opened,['constructor']);
  await progress.restore(task);
  assert.equal(progress.read(task).source,work[0]);
  assert.equal(progress.read(task).checked,undefined);
  assert.equal(progress.read(task).best,0);
  assert.equal(db.log.length,reads);
  const counter=p.window.OOPTasks.find(t=>t.id==='counter');
  assert.ok(counter.weeklyOnly);
  const again=await show(),beforeOpen=db.log.length;
  again[1].click();
  assert.equal(db.log.length,beforeOpen);
  assert.deepEqual(opened,['constructor','counter']);
  assert.equal(progress.read(counter).source,work[1]);
  assert.equal(progress.read(counter).checked,undefined);
  assert.equal(progress.read(task).source,work[0]);
  // A different local copy takes precedence over a previously viewed answer.
  cache.set('learner:python:v1:counter',JSON.stringify({source:'print(45)'}));
  const key='learner:python:v1:constructor',stale=(await show())[0];
  cache.set(key,JSON.stringify({source:'print(99)'}));
  stale.click();assert.equal(opened.length,2);
  assert.equal(progress.read(counter).source,'print(45)');
  assert.equal(progress.read(task).source,'print(99)');
  for(const saved of [{source:''},{source:task.starter},{source:work[0],anchor:{key:'g12-week-1',source:work[0]}}]){
    cache.set(key,JSON.stringify(saved));assert.equal((await show()).length,0);
  }
  cache.clear();
  await api.save(s,3,work,null);
  await t.collect((await t.sheets())[0],false);
  assert.equal((await show()).length,0);assert.ok(p.contains('Private draft'));
});

test('teacher sees Paper 4 continuity only for the exact practice tasks',async()=>{
  const t=await ui(fixture(),3);
  await t.click('G12');await t.click('Python tasks');
  const linked=new Set(t.window.OOPTasks.map(task=>task.id));
  assert.equal(linked.size,13);
  for(const item of t.window.WeeklyCodeBank.list('g12')){
    t.change('select',0,item.key);
    assert.equal(t.contains('Matches Paper 4 practice'),linked.has(item.task.id),item.key);
  }
  t.change('select',0,'py-constructor');
  await t.click('Start assignment');
  const prompt=t.nodes('textarea')[0].value;
  assert.ok(t.contains('Students can resume their draft. Submission required.'));
  t.change('textarea',0,prompt+' Return an extra value.');
  assert.ok(t.contains('Custom Python'));
  assert.ok(!t.contains('Students can resume'));
  t.change('textarea',0,'  '+prompt+'\n');
  assert.ok(t.contains('Students can resume'));
  const alternate=t.window.WeeklyCodeBank.get('g12','py-bookmark').prompt;
  t.change('textarea',0,alternate);
  assert.ok(t.contains('local checks')&&t.contains('Students can resume'));
  t.change('textarea',0,alternate+' Include a new rule.');
  assert.ok(!t.contains('Students can resume'));
  const other=await ui(fixture(),3);
  await other.click('New assignment');
  other.change('textarea',0,prompt);other.change('textarea',2,prompt);
  assert.ok(!other.contains('Students can resume')&&!other.contains('Repeated Python tasks'));
});

test('pasting the same task warns once in the existing publish confirmation without rewriting the sheet',async()=>{
  const db=fixture(),t=await ui(db,3),messages=[];
  await t.click('G12');await t.click('Python tasks');t.change('select',0,'py-setter');
  await t.click('Start assignment');
  const prompt=t.nodes('textarea')[0].value;
  assert.ok(t.nodes('option').find(o=>o.value==='py-setter').disabled);
  await t.click('Add question');
  t.window.confirm=message=>{messages.push(message);return false;};
  t.change('textarea',2,' '+prompt+' ');
  const repeated='Repeated Python tasks (Q1 + Q2)';
  assert.ok(t.contains(repeated));
  assert.equal(messages.length,0);
  await t.click('Publish to G12');
  assert.equal(messages.length,1);
  assert.ok(messages[0].includes(repeated)&&messages[0].includes('Publish '));
  assert.ok(!db.log.some(x=>x.startsWith('WRITE')));
  t.change('textarea',2,prompt+' Extra requirement.');
  assert.ok(!t.contains(repeated));
  await t.click('Publish to G12');
  assert.equal(messages.length,2);
  assert.ok(!messages[1].includes('Repeated Python tasks'));
  // The final confirmation also checks a value set without an input event.
  t.nodes('textarea')[2].value=prompt;
  t.window.confirm=message=>{messages.push(message);return true;};
  await t.click('Publish to G12');
  assert.equal(messages.length,3);
  assert.ok(messages[2].includes(repeated));
  const [s]=await t.cloud.weekly('g12').sheets();
  assert.deepEqual(copy(s.questions),[prompt,prompt]);
  assert.deepEqual(copy(s.maxima),[5,2]);
});

async function programmingSheet(key='py-queue',edit){
  const db=fixture(),t=await ui(db,3);
  await t.click('G12');await t.click('Python tasks');
  t.change('select',0,key);
  const item=t.window.WeeklyCodeBank.get('g12',key);
  assert.ok(t.contains(item.prompt)&&t.contains(item.why));
  await t.click('Start assignment');
  if(edit)t.change('textarea',0,edit);
  await t.click('Publish to G12');
  const p=await ui(db,2);
  await p.click('Open assignment →');
  const [s]=await p.api.sheets();
  return {db,t,p,s,item};
}
test('weekly reverting before autosave preserves Paper 4 continuity only for a verified first draft',async()=>{
  for(const mode of ['clean','failure','conflict','revision']){
    const {p,s}=await programmingSheet('py-constructor');
    const base='print(1)',next='print(2)',cache=new Map();
    let draft=await p.api.save(s,1,[base],null);
    if(mode==='revision'){
      await p.api.submit(s,1,[base],draft.stamp,['none']);
      draft=await p.api.save(s,2,['print(3)'],null);
    }
    p.ctx.localStorage={getItem:k=>cache.get(k),setItem:(k,v)=>cache.set(k,v)};
    p.ctx.document.addEventListener=()=>{};
    p.ctx.MutationObserver=class{observe(){}};
    p.window.StudyDesk={notes(){},recovery:()=>null};
    let auto;
    p.ctx.setTimeout=(f,delay)=>delay===750?(auto=f):setTimeout(f,delay);
    vm.runInContext(read('oop'),p.ctx);
    const task=p.window.OOPTasks.find(t=>t.id==='constructor');
    const progress=p.window.OOPPractice.library('synthetic');
    async function open(){
      p.root.replaceChildren();
      p.window.WeeklyStudent.mount(p.root,()=>{},p.W.key(s),null,null,{pythonProgress:progress});
      await settle();return p.nodes('textarea')[0].value;
    }
    assert.equal(await open(),draft.answers[0]);
    p.change('textarea',0,next);
    assert.equal(progress.read(task).anchor.pending,true);
    const fetch=p.ctx.fetch;
    if(mode==='failure'||mode==='conflict'){
      if(mode==='failure')p.ctx.fetch=async()=>{throw Error('offline');};
      else await p.api.save(s,1,['print(99)'],draft.stamp);
      await auto();
      assert.ok(p.contains('Sync unconfirmed'));
    }
    p.change('textarea',0,draft.answers[0]);
    assert.equal(progress.read(task).anchor.pending,mode!=='clean',mode);
    if(mode==='failure'){
      p.ctx.fetch=fetch;
      await auto();
      assert.equal(progress.read(task).anchor.pending,false);
      assert.equal((await p.api.work(s)).draft.stamp,draft.stamp);
    }
    if(mode==='clean'){
      progress.edit(task,next);
      assert.equal(await open(),next);
      await auto();
      assert.equal((await p.api.work(s)).draft.answers[0],next);
      assert.equal(progress.read(task).anchor.pending,false);
    }
  }
});

async function weeklyAutosave(p,s){
  const cache=new Map(),events={};
  p.ctx.localStorage={getItem:k=>cache.get(k)??null,setItem:(k,v)=>cache.set(k,v),removeItem:k=>cache.delete(k)};
  p.ctx.document.addEventListener=p.window.addEventListener=(name,f)=>{events[name]=f;};
  p.ctx.MutationObserver=class{observe(){}};
  vm.runInContext(read('answer-editors'),p.ctx);
  vm.runInContext(read('desk'),p.ctx);
  Object.assign(p.window.StudyDesk,{notes(){},weekly(){},closed:()=>false,cutoff:()=>Infinity,watch(){}});
  p.ctx.setTimeout=(f,delay)=>[450,750].includes(delay)?(events.auto=f):setTimeout(f,delay);
  p.ctx.confirm=()=>true;
  async function open(){
    p.root.replaceChildren();
    p.window.WeeklyStudent.mount(p.root,()=>{},p.W.key(s));
    await settle();
    return p.nodes('textarea').map(x=>x.value);
  }
  await open();
  return {events,open,local:()=>cache.size?JSON.parse([...cache.values()][0]):null};
}

test('Undo after an unconfirmed weekly write keeps the local answer until Save or reconnect verifies it',async()=>{
  for(const grade of ['g11','g12']){
    const db=fixture(),t=await client(db,3);
    await t.cloud.weekly(grade).publish(sample(grade),cards);
    const p=await ui(db,grade==='g11'?0:2),[s]=await p.api.sheets();
    await p.api.save(s,1,answers,null);
    const {events,local,open}=await weeklyAutosave(p,s);
    const fetch=p.ctx.fetch;
    let offline=false,writes=0;
    p.ctx.fetch=async(url,params)=>{
      if(offline)throw Error('offline');
      const reply=await fetch(url,params);
      if(url.endsWith(':commit')&&++writes===1){offline=true;throw Error('lost reply');}
      return reply;
    };
    p.change('textarea',0,'1024 KiB');
    await events.auto();
    assert.ok(p.contains('Sync unconfirmed'));
    p.change('textarea',0,answers[0]);
    assert.deepEqual(local().answers,answers);
    assert.ok(!p.contains('No unsaved changes')&&!p.contains('Answers saved privately'));
    p.window.confirm=()=>false;
    assert.equal(p.window.WeeklyStudent.prepareLeave(),false);
    await p.click('Save private draft');
    assert.ok(!p.contains('Saved to your account'));
    assert.deepEqual(local().answers,answers);
    offline=false;
    if(grade==='g11')await p.click('Save private draft');
    else await events.online();
    assert.ok(p.contains('Answers saved privately'));
    assert.equal(p.window.WeeklyStudent.prepareLeave(),true);
    assert.equal(local(),null);
    assert.equal(writes,2);
    assert.deepEqual(await open(),answers);
    assert.equal((await p.api.work(s)).versions.length,0);
  }
});

test('returning to a weekly draft confirms an exact write once and protects another tab’s draft or submission',async()=>{
  for(const other of ['same','edit','submit']){
    const db=fixture(),{s,pupil}=await lesson(db),p=await ui(db,0);
    const {events,local}=await weeklyAutosave(p,s);
    const fetch=p.ctx.fetch;
    let offline=false;
    p.ctx.fetch=async(url,params)=>{
      if(offline)throw Error('offline');
      const reply=await fetch(url,params);
      if(url.endsWith(':commit')){offline=true;throw Error('lost reply');}
      return reply;
    };
    answers.forEach((a,i)=>p.change('textarea',i,a));
    await events.auto();
    const d=(await pupil.api.work(s)).draft;
    if(other==='edit')await pupil.api.save(s,1,['different',answers[1]],d.stamp);
    if(other==='submit')await pupil.api.submit(s,1,answers,d.stamp,help);
    const before=copy([...db.docs]);
    p.ctx.fetch=fetch;
    await events.visibilitychange();
    await events.online();
    assert.deepEqual(copy([...db.docs]),before);
    if(other==='same'){
      assert.ok(p.contains('Saved automatically'));
      assert.equal(local(),null);
    }else{
      assert.ok(p.contains(other==='edit'?'Account copy · Private draft V1':'Account copy · Submitted V1'));
      assert.deepEqual(local().answers,answers);
      assert.ok(!p.contains('Saved automatically'));
    }
  }
});

test('Undo after an offline revision leaves the receipt alone and a deliberate later submission still works',async()=>{
  const db=fixture(),{s,pupil}=await lesson(db);
  const d=await pupil.api.save(s,1,answers,null);
  const receipt=await pupil.api.submit(s,1,answers,d.stamp,help);
  const p=await ui(db,0),{events,local}=await weeklyAutosave(p,s);
  await p.click('Revise for V2');
  const fetch=p.ctx.fetch;
  p.ctx.fetch=async()=>{throw Error('offline');};
  p.change('textarea',0,'edited');
  await events.auto();
  p.change('textarea',0,answers[0]);
  p.ctx.fetch=fetch;
  await events.online();
  assert.equal(local(),null);
  assert.equal((await pupil.api.work(s)).draft,null);
  assert.ok(p.contains('No unsaved changes'));
  p.change('textarea',0,'revision');
  help.forEach((choice,i)=>p.change('select',i,choice));
  await p.click('Submit V2');
  const {versions}=await pupil.api.work(s);
  assert.deepEqual(copy(versions.map(v=>v.answers[0])),[answers[0],'revision']);
  assert.equal(versions[0].stamp,receipt.stamp);
});

test('the timed weekly preview reconciles declarations even when all answer text is unchanged',async()=>{
  const db=fixture(),{s}=await lesson(db),p=await ui(db,0);
  let draft={version:1,stamp:'a',answers,declarations:help};
  const api={...p.api,work:async()=>({versions:[],draft}),async save(sheet,n,text,stamp,declarations){
    assert.equal(stamp,draft.stamp);
    draft={version:n,stamp:stamp==='a'?'b':'c',answers:text,declarations};
    if(stamp==='a')throw Error('lost reply');
    return draft;
  }};
  p.window.ClassCloud={code:p.cloud.code,weekly:()=>api,previewDeadlines:true};
  vm.runInContext(read('weekly-student'),p.ctx);
  const {events,local}=await weeklyAutosave(p,s);
  p.change('select',0,'hint');await events.auto();
  p.change('select',0,help[0]);
  assert.deepEqual(local().declarations,help);
  assert.ok(!p.contains('Synced · Will submit'));
  await events.online();
  assert.equal(draft.stamp,'c');
  assert.deepEqual(copy(draft.declarations),help);
  assert.ok(p.contains('Synced · Will submit'));
  assert.equal(local(),null);
});

test('Python feedback follows the edited version, including corrected checks, and stays out of submissions',async()=>{
  const {db,p,t,s,item}=await programmingSheet();
  const original=copy([...db.docs]);
  assert.equal(p.window.WeeklyCodeBank,undefined);
  assert.ok(!p.contains(item.why));
  const source=p.nodes('textarea')[0];
  assert.equal(source.value,'');
  await p.click('Insert starter');
  assert.equal(source.value,item.task.starter);
  assert.ok(p.contains('Unsaved answer changes.'));
  p.change('select',0,'none');await p.click('Submit V1');
  assert.ok(p.contains('Complete the Python starter for Q1'));
  await p.click('Hint in Chinese');await p.click('Trace one case');
  p.change('input',0,'3');await p.click('Check prediction');
  assert.ok(p.contains('Trace each step again.'));
  p.change('input',0,'1');await p.click('Check prediction');
  assert.ok(p.contains('Indices 3 and 0 are in use'));
  const runs=[];
  p.window.PythonPractice={async run(code,checks,signal,notify){
    runs.push({code,checks});notify('Running');
    const rows=checks.map(()=>({ok:true}));
    if(code==='work in progress'&&checks.length)rows[3]={ok:false,line:1,message:'AssertionError',
      evidence:{call:'q.put(14)',expected:'True',actual:'False',setup:'q = PrintQueue(3)'}};
    return {rows,output:'private output'};
  }};
  p.change('textarea',0,'work in progress');
  await p.click('Check code');
  assert.ok(p.contains('4 / 5 checks passed')&&p.contains('Reuse the first slot'));
  assert.ok(p.contains('q.put(14)')&&p.contains('Line 1')&&p.contains('Your result'));
  assert.deepEqual(copy(runs[0].checks),copy(item.task.tests.map(test=>test.code)));
  p.change('textarea',0,'revised\n  source');
  assert.ok(!p.contains('4 / 5 checks passed'));
  await p.click('Run code');
  assert.equal(runs[1].checks.length,0);assert.ok(p.contains('private output'));
  await p.click('Check code');
  assert.ok(p.contains('5 / 5 checks passed')&&p.contains('1 fixed'));
  assert.equal(runs[2].code,source.value);
  assert.deepEqual(copy([...db.docs]),original);
  await p.click('Save private draft');await p.click('Submit V1');
  assert.ok(p.contains('Submitted to your teacher'));
  assert.ok(!p.contains('Check code')&&!p.contains('private output'));
  const roster=await t.cloud.weekly('g12').roster(s),v=roster.students[0].versions[0];
  assert.deepEqual(copy(v.answers),['revised\n  source']);assert.equal(v.feedback,null);
  assert.equal(v.process,undefined);
  assert.doesNotMatch(JSON.stringify(v),/output|checks passed|prediction|q\.put/);
  await p.click('Revise for V2');
  assert.equal(p.nodes('textarea')[0].value,'revised\n  source');
  assert.ok(!p.contains('5 / 5 checks passed'));
});
test('stop, edits, saves and navigation cancel the correct run and discard late callbacks',async()=>{
  const {p}=await programmingSheet('py-stack');
  const jobs=[];
  p.window.PythonPractice={run(code,checks,signal,notify){
    return new Promise(resolve=>jobs.push({resolve,signal,notify}));
  }};
  const start=async()=>{
    const check=p.nodes('button').find(b=>b.textContent==='Check code');
    assert.ok(!check.disabled);check.click();await settle();
    assert.ok(check.disabled);return jobs.at(-1);
  };
  p.change('textarea',0,'print(7)');
  const cancelled=await start();await p.click('Stop');
  assert.ok(cancelled.signal.aborted&&p.contains('Stopped.'));
  const edited=await start();
  p.change('textarea',0,'print(8)');
  assert.ok(edited.signal.aborted);
  const saved=await start();
  await p.click('Save private draft');
  assert.ok(saved.signal.aborted);
  const current=await start();
  for(const old of [cancelled,edited,saved]){
    old.notify('stale message');old.resolve({message:'stale error'});
  }
  await settle();
  assert.ok(!p.contains('stale')&&!current.signal.aborted);
  await p.click('‹ All weeks');
  assert.ok(current.signal.aborted);
  current.resolve({message:'late reply'});await settle();assert.ok(!p.contains('late reply'));
  await p.click('Open assignment →');
  assert.equal(p.nodes('textarea')[0].value,'print(8)');
  const leaving=await start();p.window.WeeklyStudent.stop();
  assert.ok(leaving.signal.aborted);
  leaving.resolve({message:'old user'});await settle();assert.ok(!p.contains('old user'));
});
test('custom questions cannot inherit tests and an unavailable runtime never blocks saving a genuine attempt',async()=>{
  const {p}=await programmingSheet('py-stack','Python · Change this function to print a number.');
  assert.ok(!p.contains('Check code')&&p.contains('Run code'));
  p.change('textarea',0,'print(3)');
  await p.click('Run code');assert.ok(p.contains('Python is unavailable'));
  await p.click('Save private draft');p.change('select',0,'none');await p.click('Submit V1');
  assert.ok(p.contains('Submitted to your teacher'));
  const other=await programmingSheet('py-stack','Explain the difference between two stacks.');
  assert.ok(!other.p.contains('Run code')&&!other.p.contains('Check code'));
  const g11=await ui(fixture(),3);assert.ok(!g11.contains('Python tasks'));
  await g11.click('Question bank');assert.ok(!g11.contains('Python tasks'));
});
test('each G12 coding task has its own valid prompts, a grade boundary and a valid optional oral follow-up',async()=>{
  const t=await ui(fixture(),3),{WeeklyPython:P,WeeklyCodeBank:C,WeeklyVariants:V}=t.window;
  assert.equal(C.list('g11').length,0);assert.equal(C.list('g12').length,13);
  for(const entry of C.list('g12')){
    const {prompt,marks,cards,task,focus}=entry;
    const s={...sample('g12'),questions:[prompt],maxima:[marks]};
    assert.ok(t.W.valid(s)&&t.W.validPrompts(s,[cards]));
    assert.equal(P.match('g12',prompt),task);
    assert.equal(P.match('g11',prompt),undefined);
    assert.equal(P.match('g12',prompt+' Extra'),undefined);
    assert.ok(task.zh&&task.starter&&task.example);
    assert.ok(P.unfinished(task,'# test\n'+task.starter));
    const v={version:1,received:'2026-12-23T02:00:00Z',checks:{},answers:['my code']};
    assert.equal(V.suggest(s,v,0).focus,focus);
    v.checks.now={outcome:'support',question:0,focus};
    for(const stage of ['day2','day7']){
      const question=V.prompt(s,v,0,stage,[cards]);
      assert.equal(question.variant,focus);
      assert.ok(question.why&&question.prompt&&!question.prompt.includes('|'));
    }
  }
});

test('the process report demo shows paired counts, updates after an opted-in submission, and combines two weeks',async t=>{
  const setup=await codingPreview(t,true);if(!setup)return;
  const {dom,controls,window}=setup;
  assert.ok(dom.contains('Learning and independent checks'),controls.hint.textContent);
  assert.ok(dom.contains('Received 10 / Expected 12'));
  await dom.click('Chinese');
  assert.ok(dom.contains('首轮检查未全过的 6 份编程答案中，5 份修改后复查了提交代码，其中 4 份通过全部五项测试'));
  assert.ok(dom.contains('教师当堂复核了同题的 5 份，其中 2 份仍需练习'));
  assert.ok(dom.contains('自报使用 AI 的 6 份答案中，教师复核了同题的 5 份，其中 2 份能独立讲清'));
  assert.ok(dom.contains('当堂需要练习的 5 人次中，4 人次在至少七天后完成了同技能配对复测，其中 3 人次能独立讲清'));
  assert.ok(dom.contains('Circular queue · Reuse the first slot'));

  await dom.click('English');
  assert.ok(dom.contains('SIMULATED DATA ONLY')&&dom.contains('4 of these passed all five'));
  await controls.learner.onclick();await settle();
  const buggy=dom.nodes('textarea')[0].value;
  window.PythonPractice={async run(code){
    return {rows:Array.from({length:5},(_,i)=>({ok:code!==buggy||i!==3}))};
  }};
  await dom.click('Check code');
  dom.change('textarea',0,buggy.replace('self.front + self.count','(self.front + self.count) % len(self.jobs)'));
  await dom.click('Check code');
  await dom.click('Share summary with teacher');
  assert.ok(dom.contains('First 4/5 · Submitted code 5/5'));
  dom.change('select',0,'none');await dom.click('Submit V1');
  await controls.report.onclick();await settle();
  assert.ok(dom.contains('Received 11 / Expected 12'));
  assert.ok(dom.contains('Of 7 programming answers that missed at least one initial check, 6 were edited and rechecked. 5 of these passed all five'));
  await dom.click('All weeks');await dom.click('Period report');
  for(const i of [2,3])await dom.click(dom.nodes('button').find(x=>x.textContent.endsWith(' · W'+i)).textContent);
  await dom.click('Generate report');
  assert.ok(dom.contains('Received 20 / Expected 24'));
  assert.ok(dom.contains('Compare weeks')&&dom.contains('SIMULATED DATA'));
  assert.ok(!dom.contains('CS-')&&!dom.contains('class PrintQueue'));
});

test('a shared Python summary contains bounded outcomes, never earlier answers, predictions or worker feedback',async()=>{
  const {db,p,t,s}=await programmingSheet();
  const P=p.window.WeeklyProcess;
  p.window.PythonPractice={async run(code){
    if(code==='syntax')return {message:'SyntaxError: hidden diagnostics'};
    return {output:'hidden output',rows:Array.from({length:5},(_,i)=>({ok:code==='new answer'||i!==3}))};
  }};
  await p.click('Insert starter');await p.click('Check code');
  p.change('textarea',0,'syntax');await p.click('Check code');
  p.change('textarea',0,'old contents');await p.click('Check code');
  p.change('textarea',0,'new answer');await p.click('Check code');
  await p.click('Trace one case');
  p.change('input',0,'private prediction');await p.click('Check prediction');
  await p.click('Show explanation');await p.click('Hint in Chinese');
  await p.click('Following the steps');await p.click('I can explain it');
  await p.click('Share summary with teacher');
  assert.ok(p.contains('First 4/5 · Submitted code 5/5'));
  await p.click('Save private draft');
  const saved=[...db.docs].find(([k])=>k.includes('/drafts/'))[1].fields;
  assert.ok(!saved.process&&!saved.help);
  p.change('select',0,'debug');db.loseNext();await p.click('Submit V1');
  assert.ok(p.contains('Shared summary · '));
  assert.doesNotMatch(JSON.stringify([...db.docs]),/old contents|private prediction|hidden output|hidden diagnostics/);
  const {versions}=await p.api.work(s),code=versions[0].process[0];
  const row=P.decode(code);
  for(const [k,v] of Object.entries({first:'11101',last:'11111',checks:2,retry:1,runs:4,errors:1,trace:3,hint:1,ready:1,hard:3}))
    assert.equal(row[k],v,k);
  await t.click('Submissions & checks');
  await t.click('Passed · revisit trace · CS-CCCCCCCC · Q1');
  assert.ok(t.contains('First misses · Reuse the first slot'));
  await t.click('Needs practice');
  assert.ok(!t.contains('Passed · revisit trace'));
  await t.click('Learning report');assert.ok(t.contains('1 had a same-question classroom check. 1 still needed practice'));
  await p.click('Revise for V2');
  p.change('select',0,'none');await p.click('Submit V2');
  assert.equal((await p.api.work(s)).versions[1].process,undefined);
  const latest=await t.cloud.weekly('g12').report(s);
  assert.equal(latest.out.shared,0);assert.equal(latest.out.observed,0);
});
test('written answers have a review checkpoint, an optional help request and a teacher link to the exact question',async()=>{
  const db=fixture(),t=await ui(db,3);
  await t.click('New assignment');await t.click('Publish to G11');
  const p=await ui(db,0);await p.click('Open assignment →');
  p.change('textarea',0,'my first answer');p.change('textarea',1,'my second answer');
  const details=p.nodes('details').filter(n=>n.className==='wk-code-info');
  details[1].open=true;details[1].ontoggle();
  p.change('textarea',1,'changed answer');
  p.nodes('button').filter(b=>b.textContent==='I need help')[1].click();
  p.nodes('button').filter(b=>b.textContent==='Reading the question')[1].click();
  p.change('select',0,'none');p.change('select',1,'none');
  await p.click('Share summary with teacher');await p.click('Submit V1');
  await t.click('Submissions & checks');
  await t.click('Class review');
  const title='First check · '+db.members[0].code+' · In class · Q2';
  assert.equal(t.nodes('button').filter(b=>b.textContent===title).length,1);
  assert.ok(t.contains('Help requested on the submission.'));
  assert.equal(p.window.VerificationPriority,undefined);
  await t.click(title);
  assert.equal(t.nodes('button').find(b=>b.textContent==='Q2')['aria-pressed'],'true');
  assert.ok(t.nodes('details').some(d=>d.open&&d.className==='wk-check'&&
    d.querySelectorAll('p').some(n=>n.textContent.startsWith('Q2 · '))));
  await t.click('Back to class review');
  await t.click('Submissions & checks');await t.click('Asked for help · CS-AAAAAAAA · Q2');
  assert.equal(t.nodes('button').find(b=>b.textContent==='Q2')['aria-pressed'],'true');
  t.change('select',0,'0');t.change('select',1,'3');
  await t.click('Return feedback');
  assert.equal(t.nodes('button').find(b=>b.textContent==='Q2')['aria-pressed'],'true');
  assert.ok(t.contains('Edited after opening review')&&t.contains('Reading the question'));
  await t.click('Learning report');
  assert.ok(t.contains('identified “Reading the question”')&&!t.contains('Did the revised code pass?'));
});
test('declining sharing after preview removes every process field. Counters are not saved across visits',async()=>{
  const {db,p,s}=await programmingSheet();
  p.change('textarea',0,'demo');await p.click('I need help');
  await p.click('Share summary with teacher');await p.click('Save private draft');
  await p.click('‹ All weeks');await p.click('Open assignment →');
  await p.click('Share summary with teacher');
  assert.ok(p.contains('No activity to summarise on this visit.'));
  await p.click('Remove summary from submission');
  p.change('select',0,'hint');await p.click('Submit V1');
  assert.equal((await p.api.work(s)).versions[0].process,undefined);
  assert.ok(![...db.docs.values()].some(d=>d.fields.process));
});
test('summary receipt recovery requires the same choices. Malformed optional data cannot hide a valid submission',async()=>{
  const db=fixture(),{pupil,s}=await lesson(db),a=pupil.api;
  const summary=pupil.ctx.window.WeeklyProcess.collector(2).snapshot(),draft=await a.save(s,1,answers,null);
  for(const value of [null,['raw text','raw text'],[],[summary[0]]])
    await assert.rejects(a.submit(s,1,answers,draft.stamp,help,value),{code:'invalid'});
  db.loseNext();
  const receipt=await a.submit(s,1,answers,draft.stamp,help,summary);
  assert.deepEqual(copy(receipt.process),copy(summary));
  await assert.rejects(a.submit(s,1,answers,draft.stamp,help),{code:'conflict'});
  const altered=summary.map(x=>x.replace('1:0:0:','1:0:1:'));
  await assert.rejects(a.submit(s,1,answers,draft.stamp,help,altered),{code:'conflict'});
  const teacher=await ui(db,3),teacherApi=teacher.api;
  await teacherApi.roster(s);
  await teacherApi.returnWork(s,'CS-AAAAAAAA',1,{marks:[2,4],comment:'private note'});
  await teacherApi.assess(s,'CS-AAAAAAAA',1,{stage:'now',outcome:'support',question:0});
  await assert.rejects(a.report(s));
  const before=db.log.length,out=await teacherApi.report(s);
  assert.ok(!db.log.slice(before).some(x=>/drafts|retests|private|WRITE/.test(x)));
  assert.doesNotMatch(JSON.stringify(out),/CS-AAAA|note|KiB|example-g11/);
  assert.equal(out.out.shared,1);assert.equal(out.out.fullGap,1);
  const d=db.docs.get('classWeeks/g11/sheets/2026-w2/versions/example-g11_1');
  d.fields.process.arrayValue.values[0]={stringValue:'unrecognised version'};
  const actual=(await a.work(s)).versions[0];
  assert.equal(actual.process,undefined);assert.deepEqual(copy(actual.answers),answers);
  assert.equal((await teacherApi.report(s)).out.shared,0);
});

test('period reports exclude preview receipts and checks even while the teacher marks test work',async()=>{
  const db=fixture(),{pupil,s}=await lesson(db);
  db.docs.get('members/example-g11').fields.preview={booleanValue:true};
  const draft=await pupil.api.save(s,1,answers,null);
  await pupil.api.submit(s,1,answers,draft.stamp,help);
  const {api,ctx}=await client(db,3,{location:new URL('https://fixture.invalid/?includeTest=1#weekly')});
  for(const name of ['weekly-python','weekly-bank','weekly-variants','weekly-report'])
    vm.runInContext(read(name),ctx);
  // A class report must not reuse the in-flight marking roster.
  const [marking,empty]=await Promise.all([api.roster(s),api.report(s)]);
  assert.equal(marking.students.length,2);
  assert.deepEqual([empty.out.places,empty.out.submitted],[1,0]);
  await api.returnWork(s,db.members[0].code,1,{marks:[2,4],comment:'Test'});
  await api.assess(s,db.members[0].code,1,{stage:'now',outcome:'shown',question:0});
  const enrolled=(await client(db,1)).api;
  const saved=await enrolled.save(s,1,answers,null);
  await enrolled.submit(s,1,answers,saved.stamp,help);
  const {out}=await api.report(s);
  assert.deepEqual([out.places,out.submitted,out.marked,out.observed,out.shown],[1,1,0,0,0]);
  const testRow=(await api.roster(s)).students.find(r=>r.code===db.members[0].code);
  assert.equal(testRow.versions[0].checks.now.outcome,'shown');
});

test('single-week review and both export inputs use the enrolled roster and open the right learner',async()=>{
  const db=fixture(),{pupil,s}=await lesson(db);
  db.docs.get('members/example-g11').fields.preview={booleanValue:true};
  for(const user of [pupil,await client(db,1)]){
    const draft=await user.api.save(s,1,answers,null);
    await user.api.submit(s,1,answers,draft.stamp,help);
  }
  const dom=mockDOM(),{api,ctx}=await client(db,3,{
    document:dom.document,location:new URL('https://fixture.invalid/?includeTest=1#weekly')});
  Object.assign(ctx.window,{confirm:()=>true,addEventListener(){}});
  for(const name of ['oop-tasks','weekly-python','weekly-bank','weekly-code-bank','weekly-variants',
    'weekly-report','weekly-brief','weekly-review'])
    vm.runInContext(read(name),ctx);
  const report=ctx.window.WeeklyReport;
  let exported;
  ctx.window.WeeklyReport={...report,render(host,rows){exported=rows;report.render(host,rows);}};
  vm.runInContext(read('weekly-teacher'),ctx);
  await api.roster(s);
  const [preview,learner]=db.members.map(row=>row.code);
  await api.returnWork(s,preview,1,{marks:[0,0],comment:''});
  await api.assess(s,preview,1,{stage:'now',outcome:'support',question:0,focus:'kib1'});
  const period=await api.report(s);
  dom.panel.open=true;
  ctx.window.WeeklyTeacher.start('g11',{key:'2026-w2',review:'report'});
  await settle();
  const reads=db.log.length;
  assert.deepEqual(copy(exported),[copy(period)]);
  assert.equal(report.csv(exported,false),report.csv([period],false));
  const {pdf}=ctx.window.WeeklyBrief;
  assert.equal(pdf(exported,false),pdf([period],false));
  assert.ok(dom.contains('Received 1 / Expected 1'));
  assert.ok(dom.contains('1 of 1 submitted · 1 to mark'));
  assert.ok(!dom.contains('Revisit Q1'));
  await dom.click('Class review');
  assert.ok(dom.contains('No current Needs practice observations'));
  await dom.click('First check · '+learner+' · In class');
  assert.ok(dom.nodes('h3').some(n=>n.textContent.startsWith(learner+' · V1')));
  assert.equal(db.log.length,reads,'switching reports or selecting a pupil reuses the loaded roster');
  await dom.click('Needs practice');
  await dom.click('Back to class review');
  const group=dom.nodes('button').find(b=>b.textContent.startsWith(learner+' · Q'));
  assert.ok(group);await group.click();
  assert.ok(dom.nodes('h3').some(n=>n.textContent.startsWith(learner+' · V1')));
  await dom.click(preview+' · V1 · Returned · Test account');
  assert.ok(dom.nodes('h3').some(n=>n.textContent.startsWith(preview+' · V1')));
  assert.ok(dom.contains('Update feedback'));
  await dom.click('Learning report');
  assert.deepEqual(copy(exported),[copy(await api.report(s))]);
});

test('a due date does not opt a private draft into submission or disclose AI choices',async()=>{
  const db=fixture(),{teacher,pupil,s}=await lesson(db);
  await pupil.api.save(s,1,['first',''],null,['hint','']);
  const key='classWeeks/g11/sheets/2026-w2/',id=db.members[0].uid;
  const doc=db.docs.get(key+'drafts/'+id);
  for(const name of ['atDeadline','help','declarations','process'])assert.equal(doc.fields[name],undefined);
  assert.deepEqual(copy((await pupil.api.work(s)).draft.answers),['first','']);
  assert.equal((await teacher.api.roster(s)).students.some(x=>x.versions.length),false);
});
