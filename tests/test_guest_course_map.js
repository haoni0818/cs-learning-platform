'use strict';

const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const test=require('node:test');
const vm=require('node:vm');

const read=file=>readFileSync(join(__dirname,'..',file+'.js'),'utf8');
const window={};
// Keep the published topic IDs and a sparse AS registry ending at Ch 3.
const unit=(_,i)=>({name:'Topic '+i,skills:[{name:'Skill'}]});
vm.runInNewContext(read('web/school-ui/mastery-map'),{window});
vm.runInNewContext(read('deploy/vercel/as-hardware-bank'),{window});
vm.runInNewContext(read('deploy/vercel/networks').replace('/*NETWORK_TOPICS*/[]',
  'Array.from({length:18},unit)'),{window,unit});
const networks=window.GuestNetworks,topics=[...Array.from({length:6},unit),...networks.topics];
const source=read('deploy/vercel/study').match(/^  function studyMap\(resume\)\{[\s\S]*?^  \}/m)[0];

function mapFor(chapter,{mastered=()=>false,resume,lesson}={}){
  const state={chapter,sessions:{},days:[],skillWins:{}};
  topics.forEach((topic,i)=>{
    if(mastered(networks.notesChapter(null,i)))
      topic.skills.forEach((_,j)=>{state.skillWins[4*i+j]=[0,1,2];});
  });
  const planned=lesson?{scope:{...state,chapter:lesson}}:null;
  const before=structuredClone({state,planned});
  const result=vm.runInNewContext(source+'\nstudyMap(resume)',{
    state,window,topics,networks,recall:null,resume,day:()=>21000,
    currentTopic:i=>networks.inChapter(state,i),plannedDay:()=>planned
  });
  assert.deepEqual({state,planned},before);
  return result;
}

function view(model,render){
  const elements=[];
  const add=(_,tag,cls,text)=>{
    const el={cls,text,style:{},setAttribute(key,value){this[key]=value;}};
    elements.push(el);
    return el;
  };
  const button=(host,cls,text)=>add(host,'button',cls,text);
  render({},model,{add,button});
  return cls=>elements.find(el=>el.cls===cls);
}

test('G12 starts at Ch 13, advances to Ch 14 and keeps a valid continuation in this course',()=>{
  assert.equal(mapFor(3).current.chapter,13);
  assert.equal(mapFor(3,{mastered:c=>c===13}).current.chapter,14);
  assert.equal(mapFor(3,{resume:{topic:22,chapter:20}}).current.topicIndex,22);
  assert.equal(mapFor(3,{resume:{topic:0,chapter:1}}).current.chapter,13);
});

test('an imported title carries its chapter once without changing the practice bank',()=>{
  const bank=['13 · Data representation','Chapter 19 · Data structures','19.1 · Lists','3 · Numbered case']
    .map(name=>({name,skills:[{name:'Test'}]}));
  const m=window.MasteryMap.buildGuest({},bank,i=>i===0?13:19,null);
  assert.deepEqual(Array.from(m.nodes,n=>n.name),['Data representation','Data structures','19.1 · Lists','3 · Numbered case']);
  assert.equal(bank[0].name,'13 · Data representation');
  assert.equal(view(m,window.MasteryMap.render)('mm-summary').text,'Now: Ch 13 Data representation');
  assert.equal(view(m,window.MasteryMap.thumbnail)('mm-thumb-note').text,'View all chapters');
});

test('a finished Ch 2 advances to Ch 3 before returning to gaps in Ch 1',()=>{
  const model=mapFor(2,{mastered:c=>c===2});
  assert.equal(model.current.chapter,3);
  assert.equal(model.nodes[0].state,'unseen');
  assert.match(view(model,window.MasteryMap.thumbnail)('mm-row-label').text,/^Ch 3\b/);
  assert.equal(mapFor(2,{mastered:c=>c===2||c===3}).current.chapter,1);
});

test('the planned AS lesson guides AS without displacing a continuation or the selected G12 course',()=>{
  assert.equal(mapFor(1,{lesson:2}).current.chapter,2);
  assert.equal(mapFor(1,{lesson:2,mastered:c=>c===2}).current.chapter,3);
  assert.equal(mapFor(1,{lesson:2,resume:{topic:0,chapter:1}}).current.topicIndex,0);
  assert.equal(mapFor(3,{lesson:2}).current.chapter,13);
  assert.equal(mapFor(3,{lesson:2,resume:{topic:0,chapter:1}}).current.chapter,13);
});

for(const [key,course,last,mastered,other] of [
  [3,'A Level',20,c=>c>=13,1],
  [2,'AS',3,c=>c<=12,13]
]){
  test(course+' completion keeps the other course browsable without recommending it',()=>{
    const model=mapFor(key,{mastered});
    assert.equal(model.current,null);
    assert.equal(model.nodes.find(n=>n.chapter===other).state,'unseen');
    assert.equal(model.completionChapter,last);
    assert.ok(model.completionLabel.includes(course));
    assert.match(model.completionLabel,/mastered/i);
    const map=view(model,window.MasteryMap.render);
    assert.equal(map('mm-summary').text,model.completionLabel);
    const thumb=view(model,window.MasteryMap.thumbnail);
    assert.match(thumb('mm-row-label').text,new RegExp('^Ch '+last+'\\b'));
    assert.ok(thumb('mm-thumb-note').text.includes(model.completionLabel));
    assert.ok(thumb('mm-thumb')['aria-label'].includes(model.completionLabel));
    assert.doesNotMatch(thumb('mm-thumb')['aria-label'],/Now:/);
  });
}
