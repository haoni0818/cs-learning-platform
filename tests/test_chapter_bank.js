'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {execFileSync}=require('node:child_process');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.join(__dirname,'..');
const read=file=>fs.readFileSync(path.join(root,file),'utf8');
// Use the same original questions and append order as build_vercel.py.
const [first,advanced]=JSON.parse(execFileSync(process.env.PYTHON||
  (process.platform==='win32'?'python':'python3'),['-B','-X','utf8','-c',
  'import json;from scripts.build_vercel import bank,public_topics;print(json.dumps([bank()["topics"],public_topics()]))'
],{cwd:root,encoding:'utf8',maxBuffer:8*1024*1024}));
const window={};
for(const name of ['as-hardware-bank','as-processor-bank','g11-theory','g11-algorithms','g11-extension',
  'exam-points','networks','recall','paper-focus','chapter-bank','chapter-round','week-one','clean-profile']){
  const source=read('deploy/vercel/'+name+'.js')
    .replace('/*NETWORK_TOPICS*/[]',()=>JSON.stringify(advanced))
    .replace('/*EXAM_BANK*/null',()=>read('bank_data/exam_points_v1.json'));
  vm.runInNewContext(source,{window},{filename:name+'.js'});
}
vm.runInNewContext(read('web/school-ui/chapter-check.js'),{window});
const {GuestNetworks:net,GuestRecall:recall,ChapterBank:{build},ChapterCheck:{plan}}=window;
const topics=first.concat(net.topics),day=21000;
const item=(id,i)=>topics[Math.floor(id/4)].skills[id%4].items[i];
const plain=value=>JSON.parse(JSON.stringify(value));

test('a quick check feeds Mistakes across courses, only an exact retry repairs the original',()=>{
  for(const chapter of [1,2,19]){
    const first=build({topics,chapter,day}).items[0];
    const id=first.skill,record=window.ChapterRound.record;
    const state={days:[],sessions:{},recent:{},tries:{},cards:{},passed:{}};
    record(state,first,false,undefined,day);
    const stored=window.CleanProfile.copy(state);
    assert.deepEqual(plain(stored.skillMisses[id]),[{index:0,via:4,quickCheck:true,quickDay:day,corrected:false}]);
    assert.equal(stored.recent[id],0);
    assert.equal(recall.book(stored,day).find(r=>r.id===id).status,'extra');
    assert.ok(build({topics,state:stored,chapter,day}).weak.includes(id));
    record(stored,{skill:id,variant:1},true,undefined,day);
    assert.equal(stored.skillMisses[id][0].corrected,false);
    record(stored,first,true,undefined,day);
    assert.equal(stored.skillMisses[id][0].corrected,true);
    assert.equal(stored.skillMisses[id][0].quickCheck,true);
    assert.equal(stored.skillMisses[id][0].quickDay,day);
    assert.equal(recall.queue(stored,day).length,0);
    assert.deepEqual(plain(stored.days),[]);
    assert.deepEqual(plain(stored.tries),{});
    assert.deepEqual(plain(stored.passed),{});
    assert.equal(recall.wins(stored,id).length,0);
  }
});

test('a chapter miss keeps an in-flight daily variant and the existing error source',()=>{
  const daily={day,ids:[0,1,2],item:5,pos:0,results:[]};
  const state={sessions:{daily},recent:{0:3}};
  recall.remember(state,0,0,false,1);
  window.ChapterRound.record(state,{skill:0,variant:0},false,undefined,day);
  assert.equal(state.skillMisses[0].length,1);
  assert.equal(state.skillMisses[0][0].via,5);
  assert.equal(state.recent[0],3);
  assert.deepEqual(state.sessions.daily,{day,ids:[0,1,2],item:5,pos:0,results:[]});
});

test('all real chapter prompts map back to the same skill and variant, with no solution data',()=>{
  const totals=[370,120,84,84,60,60,45,84,42,69,45,54,21,21,21,21,21,27,9,45];
  const keys=new Set();
  for(const [i,total] of totals.entries()){
    const chapter=i+1,bank=build({topics,chapter,day});
    assert.equal(bank.items.length,total,'Ch '+chapter);
    for(const ref of bank.items){
      assert.deepEqual(Object.keys(ref).sort(),['chapter','key','skill','topic','variant']);
      assert.equal(net.notesChapter(null,Math.floor(ref.skill/4)),chapter);
      assert.equal(ref.key,item(ref.skill,ref.variant).prompt.normalize('NFKC').trim().replace(/\s+/gu,' ').toLowerCase());
      keys.add(ref.key);
    }
    const picked=plan({...bank,chapter});
    assert.equal(picked.length,chapter===19?3:5);
    assert.equal(new Set(picked.map(row=>row.skill)).size,picked.length);
  }
  assert.equal(keys.size,1303);
  assert.equal(build({topics:topics.slice(0,6),chapter:20,day}).items.length,0);
});

test('normalise full prompts, keep all skill edges, and reserve identical wording across variants',()=>{
  const q=prompt=>({prompt,get answer(){throw Error('read answer');}});
  const common='An unusually long common opening. '.repeat(7);
  const local=[{name:'Topic',skills:[
    {items:[q('  ONE\n TWO '),q(common+'A')]},{items:[q('one two'),q(common+'B')]}]}];
  const state={sessions:{daily:{day,ids:[0],pos:0,item:0}}};
  const bank=build({topics:local,state,day,chapter:1});
  assert.equal(bank.items.length,4);
  assert.deepEqual(plain(bank.exclude),['one two']);
  assert.equal(bank.items[2].key,bank.items[0].key);
  const picked=plan({...bank,chapter:1});
  assert.equal(picked.length,2);
  assert.ok(picked.every(row=>row.variant===1));
});

test('daily preview, active sessions, teacher recommendations and scheduled checks are reserved without writes',()=>{
  const state={logs:{},tries:{},sessions:{
    practice:{day,ids:[1,2,3],pos:1,item:2,variants:{1:3,2:5,3:4}},
    flashcards:{day,cards:true,ids:[4],item:1},
    old:{day:day-1,ids:[5],item:2}
  },skillWins:{6:[3]},recent:{7:4},skillMisses:{8:[{index:2,corrected:false}],9:[{index:1,corrected:true}]}};
  recall.record(state,10,3,day-8,false);
  const first=recall.pick(state,0,day,9);
  state.logs[day-1]=[0,11,12].map(id=>({id,index:id===0?first:0,correct:true,scheduled:false}));
  state.logs[day]=[{id:13,index:1,correct:false}];
  const before=JSON.stringify(state),daily={ids:[0,14,'follow-up'],pick:0};
  const bank=build({topics,state,day,chapter:1,daily});
  const key=(id,i)=>bank.items.find(row=>row.skill===id&&row.variant===i).key;
  const teacher=window.PaperFocus.example(state,0,day,9);
  assert.notEqual(teacher,first);
  const expected=[[0,teacher],[1,3],[2,2],[3,4],[10,recall.pick(state,10,day,16)],
    [13,1],[14,recall.pick(state,14,day,16)]];
  assert.deepEqual([...bank.exclude].sort(),expected.map(pair=>key(...pair)).sort());
  for(const entry of [[0,first],[6,3],[7,4],[8,2],[9,1],[10,3],[13,1]])
    assert.ok(bank.seen.includes(key(...entry)));
  assert.deepEqual([...bank.weak].sort((a,b)=>a-b),[8,10]);
  assert.equal(JSON.stringify(state),before);
});
