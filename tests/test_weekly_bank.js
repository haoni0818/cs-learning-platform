'use strict';

const test=require('node:test'),assert=require('node:assert/strict');
const vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const {checks}=require('./weekly_solutions');
const ctx=vm.createContext({window:{}});
for(const module of ['weekly','weekly-bank','weekly-variants','weekly-examples','weekly-practice','weekly-review'])
  vm.runInContext(fs.readFileSync(path.join(__dirname,'../deploy/vercel/'+module+'.js'),'utf8'),ctx);
const {Weekly:W,WeeklyBank:B,WeeklyVariants:V,WeeklyPractice:P,WeeklyReview:R}=ctx.window;
const receipt={version:1,received:'2026-12-22T11:00:00.000Z',checks:{}};

test('sixteen topics each have an editable starter, a teaching question and three distinct private checks',()=>{
  const rules=fs.readFileSync(path.join(__dirname,'../deploy/firebase/firestore.rules'),'utf8');
  const allowed=rules.split('function weeklySkill(course, x) {')[1].split('}')[0];
  const all=new Set();
  for(const course of ['g11','g12']){
    const keys=Array.from(B.topics(course)),other=course==='g11'?'g12':'g11';
    assert.equal(keys.length,8);
    const rule=allowed.split("course == '"+course+"' && x in [")[1].split(']')[0];
    assert.deepEqual(new Set(keys),new Set(rule.replaceAll("'",'').split(',')));
    for(const key of keys){
      const item=B.get(course,key),{prompt,cards,marks}=item;
      assert.ok(item.why&&R.questions[key]&&!all.has(prompt));all.add(prompt);
      const s={course,year:2026,week:3,due:'',open:true,title:'New',policy:'hints',questions:[prompt],maxima:[marks]};
      assert.ok(W.valid(s)&&W.validPrompts(s,[cards]),key);
      assert.equal(B.match(s,0),key);
      assert.ok(Object.keys(V.options(s,0)).includes(key));
      assert.equal(V.suggest(s,{answers:['I am not sure']},0).focus,key);
      const altered={...s,questions:[prompt+' (edited)']};
      assert.equal(B.match(altered,0),undefined);
      assert.equal(V.suggest(altered,{answers:['42']},0).focus,'');
      assert.equal(B.match({...s,course:other},0),undefined);
      assert.throws(()=>B.get(other,key));
      const distinct=new Set([prompt]);
      for(const stage of ['now','day2','day7']){
        const retest=V.prompt(s,receipt,0,stage,[cards]);
        assert.ok(retest.why&&!retest.prompt.includes('|'));
        distinct.add(retest.prompt);
        if(item.answer)assert.ok(retest.why.startsWith(checks(retest.prompt)+'. '),retest.prompt);
      }
      assert.equal(distinct.size,4,key);
      if(!item.answer)continue;
      assert.equal(checks(prompt),item.answer);
      const reason=answer=>V.suggest(s,{answers:[answer]},0).reason;
      const wrong=String(item.patterns[0].value);
      assert.ok(reason(wrong).endsWith('?'),key);
      for(const answer of [item.answer,wrong+' because I guessed',wrong+' or '+item.answer,''])assert.equal(reason(answer),'');
      for(let i=0;i<120;i++)for(const stage of ['day2','day7']){
        const generated=V.generate(key,s,{...receipt,received:new Date(Date.parse(receipt.received)+i*9344).toISOString()},0,stage);
        assert.ok(!distinct.has(generated.prompt));
        assert.ok(W.validTask({...generated,sheet:W.key(s),stage,question:0,version:1}));
        assert.ok(W.validSolution(generated.answer+'\n'+generated.why));
      }
    }
  }
  assert.equal(all.size,16);
  for(const key of ['__proto__','constructor','unknown'])assert.throws(()=>B.get('g11',key));
});
test('negative answers, units and trace order stay unambiguous on the new exercises',()=>{
  const negative=P.lesson('signed1',0).steps.at(-1);
  assert.ok(P.check(negative,String(negative.value).replace('-','−')).ok);
  assert.ok(!P.check(negative,negative.value+' s').ok);
  const t=P.lesson('transfer1',4).steps.at(-1);
  for(const suffix of ['s',' second',' seconds',''])assert.ok(P.check(t,t.value+suffix).ok);
  for(const suffix of [' bytes',' ms',' bits',' sec + 1','/s'])assert.ok(!P.check(t,t.value+suffix).ok);
  const transfer=B.get('g11','transfer1');
  const number=transfer.patterns[0].value;
  const clue=s=>V.clue({...transfer,variant:'transfer1'},number+s);
  assert.equal(clue(' s').skill,'transfer1');
  for(const s of [' bits',' bytes',' seconds?'])assert.equal(clue(s),null);
  for(const key of ['links1','search1','stack1']){
    const last=P.lesson(key,0,true).steps.at(-1);
    const answer=last.value.split(', ');
    assert.ok(P.check(last,answer.join('，')).ok);
    assert.ok(!P.check(last,answer[0]).ok);
    assert.ok(!P.check(last,answer.reverse().join(' ')).ok);
  }
});
test('late binary search tests integer division, including a target at the upper bound',()=>{
  const s={course:'g12',year:2026,week:5};
  const trials=Array.from({length:32},(_,i)=>{
    const v={...receipt,received:new Date(Date.parse(receipt.received)+i*1001).toISOString()};
    const early=V.generate('search1',s,v,0,'day2'),late=V.generate('search1',s,v,0,'day7');
    assert.notEqual(early.answer.startsWith('3, 1,'),late.answer.startsWith('4, 2,'));
    return late;
  });
  assert.ok(trials.every(t=>t.prompt.includes('A[1] to A[8]')&&t.answer.startsWith('4, ')));
  assert.ok(trials.some(t=>t.answer==='4, 6, 7, 8'));
});
