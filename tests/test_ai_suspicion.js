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
  const fetch=(url,opts)=>{sent.push({url,headers:opts.headers,body:JSON.parse(opts.body)});return Promise.resolve();};
  vm.runInNewContext(readFileSync(
    path.join(__dirname,'../web/school-ui/ai-suspicion.js'),'utf8'),{window,fetch});
  return {collector:window.CSAISuspicion,sent,window};
}
function fakeField(){
  const listeners={};
  return {listeners,addEventListener:(type,fn)=>{listeners[type]=fn;},
    removeEventListener:(type)=>{delete listeners[type];}};
}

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

test('when enabled, only feature counts are sent -- never the text',()=>{
  const {collector,sent}=loadCollector({CS_AI_SUSPICION_ENABLED:true});
  const field=fakeField();
  const session=collector.attach(field,'Arrays · Trace');
  assert.deepEqual(Object.keys(field.listeners).sort(),['input','paste']);
  field.listeners.paste({clipboardData:{getData:()=>'x'.repeat(320)}});
  field.listeners.input();field.listeners.input();
  const answer='## Answer\n**Step** one\n1. first\n2. second\n3. third\n4. fourth\nIn conclusion, furthermore it is crucial.';
  const features=session.finish(answer,{first_try_full_marks:true});
  assert.equal(features.paste_chars,320);
  assert.equal(features.answer_chars,answer.length);
  assert.equal(sent.length,1);
  assert.equal(sent[0].url,'/v1/ai-suspicion/features');
  const body=JSON.stringify(sent[0].body);
  assert.ok(!body.includes('Answer')&&!body.includes('conclusion'));
  assert.deepEqual(Object.keys(sent[0].body).sort(),[
    'ai_phrase_hits','answer_chars','duration_s','edit_events',
    'first_try_full_marks','hint_events','idle_before_input_s','label',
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
