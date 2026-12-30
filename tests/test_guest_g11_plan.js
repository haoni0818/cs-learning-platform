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
  assert.equal(prompts.size,396);
  assert.equal(fronts.size,128);
});

test('Chapter 10 traces explain the actual removal and both distractors in the displayed order',()=>{
  const window=load('as-hardware-bank','as-processor-bank','g11-theory','g11-algorithms','g11-extension');
  const early=Array.from({length:18},()=>({skills:[{},{},{}]}));
  const src=readFileSync(__dirname+'/../deploy/vercel/networks.js','utf8');
  vm.runInNewContext(src.replace('/*NETWORK_TOPICS*/[]',JSON.stringify(early)),{window});
  const {G11Extension:bank,GuestNetworks:net}=window;
  const topic=bank[5].topics[2];
  assert.equal(topic.name,'Stack and queue operations');
  // Each letter or digit inserts an item. A minus sign pops or dequeues one item.
  // The selected output, including a removal before the final insertion,
  // is determined by the trace rather than by the author's answer field.
  const traces=[
    ['queue','ABC-','removed',{B:/second dequeue/,C:/rear/}],
    ['stack','ABC--','top',{B:/second/,C:/first item popped/}],
    ['queue','AB-C','removed',{B:/behind A/,C:/not joined/}],
    ['stack','AB--','removed',{B:/first pop/,C:/never pushed/}],
    ['stack','ABC-','top',{A:/below B/,C:/removed/}],
    ['queue','ABC-','front',{A:/already left/,C:/rear behind B/}],
    ['queue','AB-C-','removed',{A:/left before C/,C:/joined after B/}],
    ['stack','AB-C','removed',{A:/below B/,C:/after the pop/}],
    ['stack','ABC-','removed',{A:/bottom/,B:/underneath C/}],
    ['queue','ABC--','front',{A:/first dequeue/,B:/second dequeue/}],
    ['stack','AB-C','top',{A:/before C/,B:/popped before C/}],
    ['queue','AB-C','rear',{A:/left before C/,B:/front/}]
  ];
  const questions=topic.skills.flatMap(s=>s.items.slice(0,4));
  assert.equal(questions.map(q=>q.options.join('')).join(' '),'CAB CAB ABC ACB ABC ACB BAC ABC ACB BAC ABC ABC');
  const firstId=4*(36+bank.slice(0,5).reduce((n,c)=>n+c.topics.length,0)+2);
  assert.equal(firstId,232);
  for(const skill of topic.skills){
    assert.equal(skill.items.length,8);
    const added=skill.items.slice(4);
    assert.equal(new Set(added.map(q=>q.key)).size,3);
    assert.equal(new Set(added.map(q=>q.answer)).size,4);
    for(const [i,q] of added.entries()){
      assert.match(q.prompt,i<2?/empty stack/:/empty queue/);
      assert.ok(q.options.every(value=>/^[A-Z0-9]$/.test(value)));
      questions.push(q);
    }
  }
  traces.push(
    ['stack','835--','removed',{8:/bottom/,5:/first pop/}],
    ['stack','KM-R','top',{M:/popped before R/,K:/below R/}],
    ['queue','FGH-','removed',{G:/front after F/,H:/rear/}],
    ['queue','49-2','front',{2:/rear/,4:/first dequeue/}],
    ['stack','DEF-','top',{F:/before the pop/,D:/underneath E/}],
    ['stack','61-4-','removed',{1:/first pop/,6:/remains/}],
    ['queue','73-5-','removed',{5:/still waiting/,7:/first dequeue/}],
    ['queue','LNP-','rear',{L:/already left/,N:/front/}],
    ['stack','27-9','removed',{2:/underneath 7/,9:/after the pop/}],
    ['stack','HJK--','top',{J:/second pop/,K:/first pop/}],
    ['queue','528--','front',{5:/first dequeue/,2:/second dequeue/}],
    ['queue','XYZ--','removed',{X:/first dequeue/,Z:/remains/}]
  );
  assert.equal(questions.length,traces.length);
  for(const [i,[kind,steps,ask,reasons]] of traces.entries()){
    const q=questions[i],data=[];
    if(i>=12)assert.equal(q.prompt.match(/\b[A-Z0-9]\b/g).join(''),steps.replaceAll('-',''));
    const taken=[];
    for(const action of steps){
      if(action==='-')taken.push(kind==='queue'?data.shift():data.pop());
      else data.push(action);
    }
    const expected=ask==='removed'?taken.at(-1):ask==='front'?data[0]:data.at(-1);
    assert.equal(q.answer,expected,q.prompt);
    assert.equal(q.options[q.key],expected);
    assert.equal(q.tips[q.key],null);
    assert.match(q.explanation,new RegExp('\\b'+expected+'\\b'));
    const foreign=kind==='queue'?/stack|pop|push|LIFO/i:/queue|FIFO|rear|front/i;
    assert.doesNotMatch([q.hint,q.explanation,...q.tips].join(' '),foreign,q.prompt);
    for(const option of q.options){
      const rendered={},lines=[],highlight=[];
      net.explain({classList:{add(){}}},q,option,option===expected,false,{
        add:(_,tag,cls,text)=>{
          if(cls==='adt-trace-row')lines.push([]);
          if(cls.startsWith('adt-trace-cell'))lines.at(-1).push(text);
          if(cls.includes('is-answer'))highlight.push(text);
          return rendered[cls.split(' ')[0]]={text};
        },
        terms:(el,text)=>{el.text=text;}
      });
      assert.deepEqual(lines,[taken,kind==='stack'?[...data].reverse():data],q.prompt);
      assert.deepEqual(highlight,[expected]);
      assert.equal(rendered['network-why'].text,q.explanation);
      if(option===expected)assert.equal(rendered['network-tip'],undefined);
      else{
        const reason=rendered['network-tip'].text;
        assert.ok(reason.startsWith(option+' '),q.prompt+' / '+option);
        assert.match(reason,reasons[option],q.prompt+' / '+option);
      }
    }
  }
});
