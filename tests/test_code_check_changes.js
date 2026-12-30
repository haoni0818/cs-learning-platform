'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const vm=require('node:vm');

function editor(homework=false){
  const window={},scores=[];
  vm.runInNewContext(readFileSync(join(__dirname,'../deploy/vercel/code-coach.js'),'utf8'),{window});
  function add(host,tag,cls='',text=''){
    const node={tag,cls,textContent:text,children:[],setAttribute(key,value){this[key]=value;},
      replaceChildren(){this.children.length=0;}};
    host?.children.push(node);
    return node;
  }
  const button=(host,cls,text,click)=>Object.assign(add(host,'button',cls,text),{click});
  const report=add(null,'section'),input={value:'one\ntwo\nthree',focus(){},setSelectionRange(a,b){
    input.selected=input.value.slice(a,b);
  },scrollIntoView(){}};
  const task={tests:['Normal','Minimum','Maximum','Negative','Unchanged'].map(name=>({name,hint:'Hint for '+name}))};
  const coach=window.CodeCoach.create({report,task,input,add,button,homework,onPassed:n=>scores.push(n)});
  const all=node=>node.hidden?[]:[node,...node.children.flatMap(all)];
  const find=cls=>all(report).find(n=>n.cls===cls);
  const contains=text=>all(report).some(n=>n.textContent===text);
  const run=flags=>coach.display({rows:Array.from(flags,(v,i)=>({ok:v==='1',line:i+1,
    evidence:{call:'input '+i,expected:'expected '+i,actual:'result '+i}}))});
  return {find,contains,run,coach,scores,input};
}

test('same total, different failing test focuses the new issue and keeps the other one reachable',()=>{
  const {find,contains,run,scores,input}=editor();
  run('00111');
  assert.ok(contains('Issue 1 of 2')&&contains('input 0'));
  assert.equal(find('coach-regression'),undefined);
  run('01011');
  assert.ok(contains('3 / 5 checks passed')&&contains('1 fixed · Minimum'));
  assert.ok(contains('New since last check'));
  assert.equal(find('coach-meter').children[2].className,'selected');
  assert.ok(contains('input 2')&&contains('expected 2')&&contains('result 2')&&contains('Hint for Maximum'));
  assert.ok(!contains('input 0'));
  find('coach-line').click();assert.equal(input.selected,'three');
  const next=find('coach-next');
  find('coach-explain').open=true;
  next.click();
  assert.ok(contains('Issue 2 of 2')&&contains('input 0')&&!contains('New since last check'));
  assert.equal(find('coach-meter').children[0].className,'selected');
  assert.equal(find('coach-meter').children[2].className,'');
  assert.ok(!contains('result 2')&&contains('Hint for Normal'));
  find('coach-line').click();assert.equal(input.selected,'one');
  next.click();assert.ok(contains('Issue 1 of 2')&&contains('result 2'));
  assert.ok(find('coach-explain').open);
  assert.deepEqual(scores,[3,3]);
  run('11111');
  assert.equal(find('coach-next'),undefined);
  assert.ok(contains('2 fixed · Normal · Maximum'));
});

test('only complete checks in the same editor set a baseline and homework never awards practice credit',()=>{
  const {run,coach,find,contains,scores}=editor(true);
  run('00000');
  coach.display({message:'SyntaxError'});
  coach.display({output:'print only'},false);
  coach.display({rows:new Array(5)});
  run('11110');
  assert.ok(contains('4 fixed')&&contains('Fixed · Minimum'));
  assert.equal(find('coach-next'),undefined);
  coach.reset();
  run('00001');
  assert.equal(find('coach-fixed'),undefined);
  assert.equal(find('coach-regression'),undefined);
  run('11111');
  assert.ok(contains('All checks passed. Your teacher awards the marks.'));
  assert.deepEqual(scores,[]);
});
