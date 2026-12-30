'use strict';
// AI-assistance possibility hints: collector is inert while off (no
// listeners, no sends, text never in a payload), style counts mirror the
// Python engine, and the teacher grouping never ranks students.
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const path=require('node:path');
const test=require('node:test');
const vm=require('node:vm');

function loadCollector(extra={}){
  const window={...extra};
  const sent=[];
  const fetch=(url,opts)=>{sent.push({url,...opts,body:JSON.parse(opts.body)});return Promise.resolve();};
  vm.runInNewContext(readFileSync(
    path.join(__dirname,'../web/school-ui/ai-suspicion.js'),'utf8'),{window,fetch});
  return {collector:window.CSAISuspicion,sent,window};
}
function fakeField(){
  const listeners={};
  return {listeners,addEventListener:(type,fn)=>{listeners[type]=fn;},
    removeEventListener:(type)=>{delete listeners[type];}};
}
const signed = () => ({CS_AI_SUSPICION_ENABLED:true,
  SchoolSession:{headers:()=>({'X-CS-Session-Tag':'fixture-A'})}});

test('off by default: no listeners, finish is a no-op, nothing sent',()=>{
  const {collector,sent}=loadCollector();
  assert.equal(collector.enabled(),false);
  const field=fakeField();
  const session=collector.attach(field,'Arrays · Trace');
  assert.deepEqual(Object.keys(field.listeners),[]);
  assert.equal(session.finish('a long pasted answer '.repeat(20)),null);
  assert.deepEqual(sent,[]);
});

test('student page does not load the collector at all in v1',()=>{
  const school=readFileSync(path.join(__dirname,'../web/school.html'),'utf8');
  assert.ok(!school.includes('ai-suspicion'));
  assert.ok(!school.includes('CS_AI_SUSPICION'));
});

test('disabled, preview or unbound attachments stay inert after login or opt-in',()=>{
  for(const overrides of [{CS_AI_SUSPICION_ENABLED:false},{CS_AI_SUSPICION_ENABLED:'true'},
    {SchoolSession:null},{SchoolSession:{headers:()=>({})}},
    {SchoolSession:{headers:()=>({'X-CS-Workspace':'student'})}}]){
    const {collector,sent,window}=loadCollector({...signed(),...overrides});
    const field=fakeField(),session=collector.attach(field,'Homework');
    assert.deepEqual(Object.keys(field.listeners),[]);
    Object.assign(window,signed());
    assert.equal(session.finish('fixture text'),null);
    assert.equal(sent.length,0);
  }
});

test('withdrawal drops counters, removes every listener and cannot revive an old attempt',()=>{
  const {collector,sent,window}=loadCollector(signed());
  const fields=[fakeField(),fakeField()];
  const sessions=fields.map(field=>collector.attach(field,'Homework'));
  const stalePaste=fields[0].listeners.paste;
  stalePaste({clipboardData:{getData:()=>'fixture'}});
  assert.equal(sessions[0]._counts().paste_chars,7);
  window.CS_AI_SUSPICION_ENABLED=false;
  for(const f of fields)assert.deepEqual(Object.keys(f.listeners),[]);
  stalePaste({clipboardData:{getData:()=>assert.fail('read after withdrawal')}});
  window.CS_AI_SUSPICION_ENABLED=true;
  for(const s of sessions){
    assert.equal(s._counts().paste_chars,0);
    assert.equal(s.finish('fixture text'),null);
  }
  assert.equal(sent.length,0);
  assert.ok(collector.attach(fakeField(),'Programming').finish('new attempt'));
  assert.equal(sent.length,1);
});

test('a changed or expired account cannot collect or submit an earlier attempt',()=>{
  for(const next of [null,{'X-CS-Session-Tag':'fixture-B'},{Authorization:'Bearer fixture-B'}]){
    const {collector,sent,window}=loadCollector(signed());
    const first=fakeField(),second=fakeField();
    const a=collector.attach(first,'Homework'),b=collector.attach(second,'Loops');
    window.SchoolSession.headers=()=>next;
    first.listeners.paste({clipboardData:{getData:()=>assert.fail('stale clipboard read')}});
    assert.equal(b.finish('fixture'),null);
    assert.deepEqual(Object.keys(first.listeners),[]);
    assert.deepEqual(Object.keys(second.listeners),[]);
    window.SchoolSession=signed().SchoolSession;
    assert.equal(a.finish('fixture'),null);
    assert.equal(sent.length,0);
  }
});

test('page exit, cancellation and detached fields abandon unfinished attempts',()=>{
  const listeners=new Set();
  const {collector,sent}=loadCollector({...signed(),
    addEventListener:(type,fn)=>{if(type==='pagehide')listeners.add(fn);},
    removeEventListener:(type,fn)=>listeners.delete(fn)});
  for(const action of ['pagehide','cancel','detach']){
    const field=fakeField(),session=collector.attach(field,'Loops');
    if(action==='pagehide')listeners.forEach(fn=>fn());
    else if(action==='cancel')session.cancel();
    else field.isConnected=false;
    assert.equal(session.finish('fixture'),null);
    assert.deepEqual(Object.keys(field.listeners),[]);
    assert.equal(listeners.size,0);
  }
  assert.equal(sent.length,0);
});

test('only approved labels and the fixed same-origin URL are eligible',()=>{
  const {collector,sent}=loadCollector({...signed(),
    CS_AI_SUSPICION_ENDPOINT:'https://fixture.invalid/override',
    SchoolSession:{headers:()=>({Authorization:'Bearer fixture','X-Other':'not needed'})}});
  for(const label of ['arbitrary text','Arrays ',null,undefined,{},['Homework']]){
    const field=fakeField();
    assert.equal(collector.attach(field,label).finish('fixture'),null);
    assert.deepEqual(Object.keys(field.listeners),[]);
  }
  assert.equal(sent.length,0);
  const labels=['Arrays · Trace','Arrays','Loops','Daily practice','Chapter practice',
    'Homework','Paper practice','Programming'];
  for(const label of labels)collector.attach(fakeField(),label).finish('fixture');
  assert.deepEqual(sent.map(row=>row.body.label),labels);
  for(const row of sent){
    assert.equal(row.url,'/v1/ai-suspicion/features');
    assert.equal(row.mode,'same-origin');
    assert.equal(row.credentials,'same-origin');
    assert.equal(row.redirect,'error');
    assert.equal(row.referrerPolicy,'no-referrer');
    assert.deepEqual({...row.headers},{'Content-Type':'application/json',Authorization:'Bearer fixture'});
  }
});

test('when enabled, only feature counts are sent -- never the text',()=>{
  const {collector,sent}=loadCollector(signed());
  const field=fakeField();
  const session=collector.attach(field,'Arrays · Trace');
  assert.deepEqual(Object.keys(field.listeners).sort(),['input','paste']);
  field.listeners.paste({clipboardData:{getData:()=>'x'.repeat(320)}});
  field.listeners.input();field.listeners.input();
  const answer='## Answer\n**Step** one\n1. first\n2. second\n3. third\n4. fourth\nIn conclusion, furthermore it is crucial.';
  const features=session.finish(answer,{first_try_full_marks:true});
  assert.ok(!Object.hasOwn(features,'first_try_full_marks'));
  assert.equal(features.paste_chars,320);
  assert.equal(features.answer_chars,answer.length);
  assert.equal(sent.length,1);
  assert.equal(sent[0].url,'/v1/ai-suspicion/features');
  const body=JSON.stringify(sent[0].body);
  assert.ok(!body.includes('Answer')&&!body.includes('conclusion'));
  assert.deepEqual(Object.keys(sent[0].body).sort(),[
    'ai_phrase_hits','answer_chars','duration_s','edit_events',
    'hint_events','idle_before_input_s','label',
    'markdown_markers','paste_chars','paste_events','run_events',
    'structured_lines']);
});

test('style counts mirror the Python reference implementation',()=>{
  const {collector}=loadCollector();
  const styled=collector.styleFeatures(
    '## Answer\n**Binary search** halves the range.\n1. Check the middle\n'+
    '2. Discard half\n3. Repeat\n4. Stop when found\n'+
    'In conclusion, furthermore it is crucial.');
  assert.ok(styled.markdown_markers>=2);
  assert.equal(styled.structured_lines,4);
  assert.ok(styled.ai_phrase_hits>=3);
  assert.deepEqual({...collector.styleFeatures('The loop runs n times.')},
    {markdown_markers:0,structured_lines:0,ai_phrase_hits:0});
});

test('sanitise drops non-numeric values on-device',()=>{
  const {collector}=loadCollector();
  assert.deepEqual({...collector._sanitise(
    {answer_chars:'secret',paste_chars:{x:1},duration_s:42.6,
     first_try_full_marks:'yes',edit_events:-3})},
    {duration_s:43});
});

test('finish detaches listeners, sends once, and carries auth headers',()=>{
  const {collector,sent,window}=loadCollector({CS_AI_SUSPICION_ENABLED:true});
  window.SchoolSession={headers:()=>({'X-CS-Session-Tag':'tag-1'})};
  const field=fakeField();
  const session=collector.attach(field,'Loops');
  assert.ok(session.finish('typed answer'));
  assert.deepEqual(Object.keys(field.listeners),[]);
  assert.equal(session.finish('typed answer'),null);
  assert.equal(sent.length,1);
  assert.equal(sent[0].headers['X-CS-Session-Tag'],'tag-1');
});

test('sanitise drops anything outside the allowlist',()=>{
  const {collector}=loadCollector();
  assert.deepEqual({...collector._sanitise(
    {answer_chars:10,answer_text:'secret',name:'Ada',paste_chars:5})},
    {answer_chars:10,paste_chars:5});
});

// Teacher grouping (insights.js): by name, never ranked; junk dropped.
const window={};
vm.runInNewContext(readFileSync(
  path.join(__dirname,'../web/school-ui/insights.js'),'utf8'),{window});
const {chatGroups}=window.Insights;
const members=[{view:'a',name:'Ada'},{view:'b',name:'Bo'},{view:'c',name:'Cy'}];
const row=(view,level,day='2027-01-04',label='Arrays · Trace')=>
  ({view,level,day,label,reasons_en:['Pasted 320 characters'],action_en:'Worth a chat'});

test('chat groups sort by name, never by hint count or level',()=>{
  const groups=chatGroups([
    row('c','high'),row('c','high'),row('c','medium'),row('a','low')
  ],members);
  assert.deepEqual(Array.from(groups,g=>g.name),['Ada','Cy']);
  assert.equal(groups[1].items.length,3);
});

test('unknown levels, unknown views and malformed rows are dropped',()=>{
  const groups=chatGroups([row('a','certain'),row('zzz','high'),null,{},row('b','low')],members);
  assert.deepEqual(Array.from(groups,g=>g.name),['Bo']);
  assert.deepEqual(Array.from(chatGroups(null,null)),[]);
});

test('student filter and newest-first items',()=>{
  const groups=chatGroups([
    row('a','low','2027-01-04','Loops'),row('a','medium','2027-01-11','Arrays'),
    row('b','high')
  ],members,'a');
  assert.equal(groups.length,1);
  assert.deepEqual(Array.from(groups[0].items,i=>i.label),['Arrays','Loops']);
});

test('teacher wording never accuses',()=>{
  const source=readFileSync(path.join(__dirname,'../web/school-ui/insights.js'),'utf8');
  const chatSection=source.slice(source.indexOf("chat:'Possibility hints"),
    source.indexOf('function draw()'));
  assert.ok(!/cheat|作弊/i.test(chatSection));
  assert.ok(chatSection.includes('Worth a chat')||source.includes("chat:'Worth a chat'"));
});
