'use strict';

const test=require('node:test'),assert=require('node:assert/strict');
const {readFileSync}=require('node:fs'),vm=require('node:vm');
function load(...files){
  const window={};
  for(const name of files)
    vm.runInNewContext(readFileSync(__dirname+'/../deploy/vercel/'+name+'.js','utf8'),{window});
  return window;
}

test('the existing week, the 16 optional drafts and the two protected weeks do not overlap',()=>{
  const {G11Plan:P,Weekly:W}=load('weekly','g11-teacher-checks','g11-plan');
  const [first,...rest]=P.weeks;
  assert.equal(P.iso(first.start),'2026-12-28');
  assert.equal(first.due,'2026-12-30');
  assert.equal(first.questions.length,8);
  assert.equal(first.marks,52);
  assert.equal(P.draft(1),null);
  assert.equal(P.iso(P.weeks[16].end),'2027-04-25');
  assert.equal(P.iso(P.weeks[18].end),'2027-05-09');
  assert.equal(P.current(first.start-1),undefined);
  const questions=new Set(first.questions.map(q=>q.id)),checks=new Set();
  let marks=0;
  for(const w of rest){
    assert.equal(P.current(w.start-1).week,w.week-1);
    assert.equal(P.current(w.end),w);
    const d=P.draft(w.week);
    if(w.week>=18){
      assert.equal(d,null);
      assert.equal(w.due,'');
      assert.equal(w.chapter,0);
      continue;
    }
    assert.equal(W.key(d),'2026-w'+w.week);
    assert.ok(W.valid(d)&&W.validPrompts(d,d.cards));
    assert.equal(W.total(d),w.marks);marks+=W.total(d);
    for(const [i,text] of d.questions.entries()){
      const q=P.source(text);
      assert.equal(q.id,w.questions[i].id);
      assert.equal(q.marks,d.maxima[i]);
      assert.equal(questions.has(q.id),false);
      questions.add(q.id);
      for(const line of d.cards[i].split('\n'))checks.add(line);
    }
  }
  assert.equal(questions.size,43);
  assert.equal(checks.size,105);
  assert.equal(marks,231);
});

test('the student has only the references and one optional practice matched to recent evidence',()=>{
  const {G11Plan:P,G11Revision:R}=load('g11-plan','g11-revision');
  assert.equal(P.draft(2),null);
  const day=P.weeks[0].start;
  const state={logs:{[day]:[{id:21,correct:true,hintUsed:true},{id:17,correct:false}]}};
  const reserved=new Set(P.weeks.flatMap(w=>w.questions.map(q=>q.id)));
  const focus=R.recommendation(state,day);
  assert.equal(focus[0],'Sampling and file size');
  assert.ok(!reserved.has(focus[1]));
  state.pastScores={[focus[1]]:[focus[2],focus[2]]};
  assert.equal(R.recommendation(state,day)[0],'Compression');
  state.logs[day+1]=[{id:21,correct:true}];
  assert.equal(R.recommendation(state,day+1),undefined);
  assert.equal(R.recommendation(state,day+8),undefined);
});

test('the weekly detail opens only an actual round and previews the next focus after both tasks',()=>{
  const window={};
  const make=tag=>({tag,children:[],append(item){this.children.push(item);},setAttribute(){}});
  for(const name of ['g11-plan','g11-revision']){
    vm.runInNewContext(readFileSync(__dirname+'/../deploy/vercel/'+name+'.js','utf8'),{window,document:{createElement:make}});
  }
  const {G11Plan:P,G11Revision:R}=window,day=P.weeks[1].start+2;
  let opened;
  const state={days:[day-1,day],logs:{[day-1]:[{id:1,index:0,total:2,correct:false},{id:17,index:1,correct:false}]}};
  const mount=()=>{
    const host=make('main');
    R.student(host,state,day,()=>{},{recapRows:d=>state.logs[d],review:d=>{opened=d;}});
    return host.children[0].children[1].children;
  };
  const rows=mount();
  assert.equal(rows.find(n=>n.className==='rev-lesson').children[1].textContent,'One flashcard');
  assert.ok(rows.some(n=>n.textContent?.includes('Sampling and file size')));
  const link=rows.find(n=>n.className?.includes('rev-recap'));
  assert.match(link.textContent,/5 Jan · 0 \/ 2/);
  link.onclick();
  assert.equal(opened,day-1);
  state.goalCards={[day]:0};
  window.G11Daily={current:(s,d)=>d===day+1?{label:'Ch. 1 · Audio file size',ids:[18]}:null};
  assert.equal(mount().find(n=>n.className==='rev-lesson').children[1].textContent,'Ch. 1 · Audio file size');
  state.logs={};
  assert.ok(mount().every(n=>n.tag!=='button'));
});

test('AS 5–12 each add complete original rounds and flashcards with unambiguous answers',()=>{
  const {G11Extension:bank}=load('g11-theory','g11-algorithms','g11-extension');
  const prompts=new Set(),fronts=new Set();
  assert.equal(bank.length,8);
  for(const [index,chapter] of bank.entries()){
    assert.equal(chapter.key,6+index);
    for(const topic of chapter.topics){
      for(const c of topic.cards)fronts.add(c.front);
      for(const s of topic.skills)for(const q of s.items){
        assert.equal(new Set(q.options).size,3);
        assert.equal(q.options[q.key],q.answer);
        assert.ok(q.hint&&q.explanation);
        prompts.add(q.prompt);
      }
    }
  }
  assert.equal(prompts.size,384);
  assert.equal(fronts.size,128);
});
