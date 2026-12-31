'use strict';
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {test}=require('node:test');
const vm=require('node:vm');
const source=readFileSync(__dirname+'/../web/school-ui/today-task.js','utf8');
const daily={kind:'daily',title:'Daily three',id:'daily'};
const goal={kind:'cards',title:'One flashcard',id:'goal-card'};
const homework={kind:'homework',id:'week2',title:'Week 2'};
const check=i=>({kind:'verification',id:i,title:'Skill '+i});
const topic={kind:'explore',id:'topic1',title:'Review stacks'};

function screen(){
  const opened=[],doc={createElement:tag=>new Node(tag)},window={};
  class Node{
    constructor(tag){Object.assign(this,{tag,children:[],ownerDocument:doc,dataset:{},open:false});}
    append(el){this.children.push(el);el.parent=this;}
    setAttribute(){}
    matches(q){return q===this.tag||q==='.'+this.className||q===this.tag+'.'+this.className;}
    all(){return [this,...this.children.flatMap(c=>c.all())];}
    contains(el){return this.all().includes(el);}
    closest(q){return this.matches(q)?this:this.parent?.closest(q);}
    querySelectorAll(q){return this.all().filter(el=>el.matches(q));}
    querySelector(q){return this.querySelectorAll(q)[0];}
    focus(){doc.activeElement=this;}
  }
  vm.runInNewContext(source,{window});
  const {plan,render,restoreQueue}=window.TodayTask;
  return {doc,opened,restoreQueue,draw(candidates){
    const result=plan({candidates});
    const card=render(new Node('div'),result,item=>opened.push(item.id));
    return {result,card,preview:card.querySelector('ul').querySelectorAll('button'),
      more:card.querySelector('details'),buttons:card.querySelectorAll('button')};
  }};
}

test('long queues keep homework and the daily card visible while every planned task opens exactly once',()=>{
  const s=screen();
  const {result,preview,buttons,more}=s.draw([topic,check(1),daily,homework,goal,check(2),check(3),check(4),goal]);
  assert.equal(result.primary.id,'daily');
  assert.equal(result.deferred,1);
  assert.deepEqual(preview.map(b=>b.dataset.task),['week2','goal-card']);
  assert.equal(more.open,false);
  assert.equal(more.querySelector('strong').textContent,'More (4)');
  more.open=true;
  buttons.forEach(b=>b.onclick());
  assert.deepEqual(s.opened,['daily','week2','goal-card',1,2,3,'topic1']);
});

test('extra cards do not displace earlier checks and short lists have no disclosure',()=>{
  const s=screen();
  assert.equal(s.draw([daily,goal,homework]).more,undefined);
  const extra={...goal,id:'cards'};
  const {preview}=s.draw([homework,check(1),check(2),extra,topic]);
  assert.deepEqual(preview.map(b=>b.dataset.task),[1,2]);
});

test('a late assignment preserves focus on a moved task and never substitutes a different action',()=>{
  const {restoreQueue,draw,doc,opened}=screen();
  const first=draw([daily,check(1),goal,topic]);
  const second=draw([daily,homework,check(1),goal,topic]);
  restoreQueue(second.card,first.card,first.preview[0]);
  assert.equal(second.more.open,true);
  assert.equal(doc.activeElement.dataset.task,1);
  const next=draw([daily,homework,goal,topic]);
  restoreQueue(next.card,second.card,doc.activeElement);
  assert.equal(next.more.open,true);
  assert.equal(doc.activeElement.className,'tt-title');
  assert.deepEqual(opened,[]);
  next.more.open=false;
  const refresh=draw([daily,homework,goal,topic]);
  restoreQueue(refresh.card,next.card,next.more.querySelector('summary'));
  assert.equal(doc.activeElement,refresh.more.querySelector('summary'));
  assert.equal(refresh.more.open,false);
});
