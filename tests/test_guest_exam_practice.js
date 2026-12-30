'use strict';

const assert=require('node:assert/strict');
const test=require('node:test');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const {execFileSync}=require('node:child_process');
const vm=require('node:vm');

const window={GuestNetworks:{topics:Array.from({length:18},()=>({name:'Test'}))}};
const root=join(__dirname,'..');
for(const name of ['week-one','warmup','transfer','recall','recap-g11','recap-g12',
                    'review-sets','clean-profile','week-insight','exam-layout']){
  vm.runInNewContext(readFileSync(join(root,'deploy/vercel',name+'.js'),'utf8'),{window});
}
const plain=x=>JSON.parse(JSON.stringify(x));
const {GuestRecall:r,ReviewSets:sets,ExamLayout:exam,CleanProfile:profiles}=window;
const correct=(state,id,i)=>r.assess(state,id,i,true,false);

test('three different, independently solved variants retire only their own operation',()=>{
  const state={passed:{2:true},tries:{2:90},cards:{2:true}};
  assert(!r.mastered(state,2));
  for(const i of [0,0,1,1])correct(state,2,i);
  r.assess(state,2,2,true,true);
  r.assess(state,2,3,true);
  assert.deepEqual(plain(r.wins(state,2)),[0,1]);
  assert(!r.mastered(state,2));
  assert(r.pick(state,2,100,16)>1);
  correct(state,2,4);
  assert(r.mastered(state,2));
  assert(!r.mastered(state,1));
  assert.deepEqual(plain(r.mix(state,[2,1,3],20)),[1,3]);
  const restored=profiles.copy(state);
  assert(r.mastered(restored,2));
  r.assess(restored,2,5,false,false);
  assert(!r.mastered(restored,2));
  assert.deepEqual(plain(r.mix(restored,[2],21)),[2]);
  assert.equal(restored.passed[2],true);
});

test('short and exhausted rounds never add a duplicate or spill into reserved chapter slots',()=>{
  const state={tries:{1:10},logs:{10:[{id:5}]}};
  assert.deepEqual(plain(r.mix(state,[0,0,1,2,4,5,8],11)),[0,4,8]);
  assert.deepEqual(plain(r.mix(state,[4,8,9,27,95],11,[0],4)),[0,8,9]);
  for(const id of [24,25,26,60,61,62,84,85,86,94]){
    for(let i=0;i<3;i++)correct(state,id,i);
  }
  assert.deepEqual(plain(r.mix(state,[24,25,26,27,84,85,86,94],11)),[]);
  const copy=profiles.copy(state);
  assert(r.mastered(copy,94));
  assert.deepEqual(plain(r.mix(copy,[60,61,62,65,68],12)),[65,68]);
  assert.deepEqual(plain(r.mix(copy,[60,61,62,65,68],12,['homework'],65)),['homework',68]);
});

test('existing verified review evidence counts, summary counters and assisted rotations do not',()=>{
  const s={};
  r.record(s,5,0,10,false,false,false);
  for(const [day,i] of [[11,1],[18,2],[25,3]])r.record(s,5,i,day,true,true,false);
  assert(r.mastered(s,5));
  const history=plain(s.reviews);
  r.assess(s,5,4,false,false);
  assert(!r.mastered(profiles.copy(s),5));
  assert.deepEqual(plain(s.reviews),history);
  delete history[5].independent;
  assert(!r.mastered({reviews:history},5));
  history[5].independent=3;
  history[5].used=[1,2,4,3];
  // A mixed-operation bank can retain the exact three passes after a
  // fourth, assisted attempt. The legacy record has only the rotation.
  if(history[5].passes){
    assert.deepEqual(history[5].passes,[1,2,3]);
    assert(r.mastered({reviews:history},5));
    delete history[5].passes;
  }
  assert(!r.mastered({reviews:history},5));
});

test('only small known sets of public variant numbers cross profile sync',()=>{
  const bad={skillWins:{0:[0,1,17],1:[0,1,1],2:[0,1,2,3],3:[0,'note'],4:[0,1,2],
    5:[-1],6:[],7:{answer:'text'},24:[0,1,4],27:[1,2,3],94:[1,2,3],95:[0]}};
  const clean=profiles.copy(bad);
  assert.deepEqual(plain(clean.skillWins),{4:[0,1,2],6:[],94:[1,2,3]});
  assert(!JSON.stringify(clean).includes('text'));
  assert(!r.mastered(bad,27));
});

test('a genuine short daily is resumable and counted using the assigned denominator',()=>{
  const row={id:2,index:0,correct:true,hintUsed:false,total:1};
  const original={days:[12,13],logs:{12:[{...row,total:undefined}],13:[row]},
    sessions:{daily:{day:14,ids:[2,3],target:2,pos:1,results:[true],history:[row],item:1}}};
  const clean=profiles.copy(original);
  assert.equal(clean.logs[12],undefined);
  assert.equal(clean.logs[13][0].total,1);
  assert.equal(clean.sessions.daily.target,2);
  const topics=[{skills:Array.from({length:4},()=>({name:'A',items:[{}]}))}];
  const stats=window.WeekInsight.summary({state:clean,topics,today:14});
  assert.equal(stats.attempts,1);
  assert.equal(stats.correct,1);
  assert.equal(stats.missing,1);
  delete original.sessions.daily.target;
  assert.equal(profiles.copy(original).sessions.daily,undefined);
});

test('a topic with three different first tries leaves suggestions and can be selected manually',()=>{
  for(const bank of [window.RecapG11,window.RecapG12]){
    const state={},topic=bank[0],id=topic.id;
    for(const day of [1,2,9]){
      const questions=sets.questions([topic],sets.clean(state));
      const index=questions[0].index;
      assert(sets.record(state,questions,[{id,index,first:true,correct:true}],day,()=>true));
    }
    const rows=sets.clean(profiles.copy(state));
    assert.equal(sets.status(rows[id],60),'Mastered');
    assert.equal(sets.select([topic],rows,60).length,0);
    assert.equal(sets.ready(state,60,bank===window.RecapG11?'g11':'g12'),null);
    const q=sets.questions([topic],rows);
    assert(sets.record(state,q,[{id,index:q[0].index,first:false,correct:true}],61,()=>true));
    assert.equal(sets.select([topic],sets.clean(state),62).length,1);
  }
});

test('the authored bank, warm-ups and follow-ups preserve all operands, source placement and widths',()=>{
  const bank=JSON.parse(execFileSync(process.platform==='win32'?'python':'python3',
    ['-B','-c','from scripts.build_vercel import bank; import json; print(json.dumps(bank()))'],
    {cwd:root,encoding:'utf8'})).topics;
  const items=bank.flatMap(t=>t.skills.flatMap(s=>s.items));
  for(const q of items){
    const stem=exam.stem(q.prompt);
    assert.match(stem,/\b(?:Give|Calculate|Convert|Identify|State)\b/,q.prompt);
    const numbers=s=>(s.replace(/\b8421\b/g,'').replace(/\b([01]{4}) ([01]{4}) ([01]{4})\b/g,'$1$2$3')
      .match(/\d+/g)||[]).sort();
    assert.deepEqual(numbers(stem),numbers(q.prompt),q.prompt);
  }
  const extra=[...window.WeekOne.items,...window.Warmup.items.flat(),...Object.values(window.GuestTransfer.items).flat()];
  const words=t=>t.replace(/(?<=[01]{4}) (?=[01]{4})/g,'').match(/\b[01]{7,16}\b/g)||[];
  for(const q of [...items,...extra]){
    const result=exam.stem(q.prompt);
    assert.equal(exam.stem(result),result);
    assert.deepEqual(words(result),words(q.prompt),q.prompt);
    if(q.format==='binary')assert.equal(q.answer.length,parseInt(q.unit,10));
    if(q.format==='hex'||/binary to hex|binary-coded decimal/i.test(q.topic)){
      assert.match(result,/\n[01]{8}(?:[01]{4})?$/);
    }
  }
  const signed=bank[1].skills[2].items;
  assert.equal(signed.length,32);
  for(const q of signed.slice(0,16))assert.match(exam.stem(q.prompt),/register.*\n[01]{8}\nConvert/);
  for(const q of signed.slice(16))assert.match(exam.stem(q.prompt),/12-bit two’s complement integer into denary\.\n[01]{12}$/);
  for(const q of bank[1].skills[1].items.slice(16))assert.match(exam.stem(q.prompt),/12-bit two’s complement.*−\d+\.$/);
  for(const q of bank[0].skills[2].items.slice(16))assert.match(exam.stem(q.prompt),/12-bit.*three digits\.\n[01]{12}$/);
  const bcd=bank[0].skills[3].items;
  for(const q of bcd.slice(16))assert.match(exam.stem(q.prompt),q.format==='denary'?
    /BCD.*into denary\.\n[01]{12}$/:/denary number \d{3} into 12-bit Binary Coded Decimal/);
  for(const q of bank[2].skills[0].items)assert.match(q.answer,/^[01]{7}$/);
  const week=window.WeekOne.items.map(q=>exam.stem(q.prompt));
  assert.match(week[2],/\n100001100101$/);
  assert.match(week[6],/ 011010110001 into denary/);
  assert.match(week[7],/\n111110111100$/);
  for(const text of ['1 kB = 1000 bytes.','OUTPUT B01010101','B00000111','0.125 × 10000'])
    assert.equal(exam.stem(text),text);
});
