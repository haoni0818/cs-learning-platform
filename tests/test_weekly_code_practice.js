'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const ctx=vm.createContext({window:{}});
for(const name of ['weekly','oop-tasks','p4-algorithms','weekly-python','weekly-examples','weekly-code-practice','weekly-practice']){
  const file=path.join(__dirname,'../deploy/vercel',name+'.js');
  vm.runInContext(fs.readFileSync(file,'utf8'),ctx,{filename:name+'.js'});
}
const {WeeklyPython:python,WeeklyCodePractice:practice,WeeklyPractice:engine}=ctx.window;
const ids=['constructor','collection','aggregation','inheritance','queue','stack'];
const prompt=id=>python.tasks.find(task=>task.id===id).prompt;

test('only the six exact five-mark G12 prompts select private code practice',()=>{
  for(const task of python.tasks){
    const found=practice.find('g12',task.prompt,5);
    if(!ids.includes(task.id)){assert.equal(found,null,task.id);continue;}
    assert.ok(found.title&&typeof found.lesson==='function');
    assert.equal(practice.find('g11',task.prompt,5),null);
    for(const marks of [4,6,'5',null])assert.equal(practice.find('g12',task.prompt,marks),null);
    for(const text of [task.prompt+' ',task.prompt+' Extra rule.',task.id,task.title,null,{}])
      assert.equal(practice.find('g12',text,5),null);
  }
  assert.equal(ctx.window.WeeklyBank,undefined);
  assert.equal(ctx.window.ClassCloud,undefined);
});

// Reconstruct the answers from the displayed data alone, including the final
// question which is shown without any preceding answers in independent mode.
const numbers=s=>s.split(', ').map(Number);
function solve(id,text){
  const lines=text.split('\n');
  if(id==='constructor'||id==='inheritance'){
    const objects={};
    for(const line of lines.slice(1,-1)){
      const [,name,args]=line.match(/^([ab]) = (?:Badge|Group)\((.*)\)$/);
      objects[name]=numbers(args);
    }
    const [first,second]=Array.from(lines.at(-1).matchAll(/([ab])\./g),m=>objects[m[1]]);
    const left=first[0],right=second[1];
    if(id==='constructor')return [left,right,left+', '+right];
    const ask=Number(lines.at(-1).match(/allows\((\d+)\)/)[1]);
    return [left,right,left+', '+(ask>right?'False':'True')];
  }
  if(id==='collection'){
    const entries=lines[1].split(', ').map(s=>s.split('='));
    const threshold=Number(lines[2].match(/\d+/)[0]);
    const qualifiers=entries.filter(([,score])=>Number(score)>=threshold);
    const [winner,score]=qualifiers.sort((a,b)=>b[1]-a[1])[0];
    assert.equal(qualifiers.filter(e=>e[1]===score).length,2);
    return [qualifiers.length,Number(score),qualifiers.length+', '+winner];
  }
  if(id==='aggregation'){
    const [a,b]=lines[0].match(/\d+/g).map(Number);
    const tracks={A:{seconds:a},B:{seconds:b}};
    const [p,q]=lines.slice(1,3).map(line=>line.match(/[AB]/g).map(id=>tracks[id]));
    const [,name,time]=lines[3].match(/Track ([AB]) changes to (\d+)/);
    tracks[name].seconds=Number(time);
    const sum=list=>list.reduce((total,item)=>total+item.seconds,0);
    return [p.concat(q).filter(item=>item===tracks[name]).length,sum(p),sum(p)+', '+sum(q)];
  }
  if(id==='queue'){
    const [capacity,,front]=lines[0].match(/\d+/g).map(Number);
    const jobs=lines[1].match(/\d+/g).map(Number);
    const slots=Array.from({length:capacity},(_,i)=>(front+i)%capacity);
    let head,slot,removed;
    for(const call of lines.at(-1).split(', ')){
      if(call==='take()'){
        removed=jobs.shift();slots.push(slots.shift());
      }else{
        head=slots[0];slot=slots[jobs.length];jobs.push(Number(call.match(/\d+/)[0]));
      }
    }
    return [head,slot,slot+', '+removed];
  }
  assert.equal(id,'stack');
  const [capacity,...stack]=lines[0].match(/\d+/g).map(Number);
  const peek=stack.at(-1),item=Number(lines.at(-1).match(/push\((\d+)\)/)[1]);
  const accepted=stack.length<capacity;
  if(accepted)stack.push(item);
  return [peek,accepted?'True':'False',stack.pop()+', '+stack.at(-1)];
}

test('solve all steps and check 1,440 guided and independent traces with the live answer checker',()=>{
  for(const id of ids){
    const {lesson}=practice.find('g12',prompt(id),5);
    const guided=new Set(),solo=new Set();
    for(const independent of [false,true]){
      let last;
      for(let n=0;n<120;n++){
        const {prompt:text,steps}=lesson(n,independent);
        (independent?solo:guided).add(text);
        assert.notEqual(text,prompt(id));
        assert.ok(text.length<=260,text);
        const answers=solve(id,text);
        assert.deepEqual(Array.from(steps,part=>part.value),answers,text);
        if(!independent)assert.notEqual(lesson(n+1,true).steps.at(-1).value,answers.at(-1),id);
        for(const [i,part] of steps.entries()){
          assert.ok(part.question&&part.method&&part.hint&&part.zh);
          assert.doesNotMatch([text,part.question,part.method,part.hint].join(''),/\p{Script=Han}/u);
          assert.match(part.zh,/\p{Script=Han}/u);
          assert.equal(part.unit,'');assert.ok(Array.isArray(part.traps));
          assert.ok(engine.check(part,String(answers[i])).ok);
          for(const bad of ['','wrong','answer = '+answers[i]])assert.ok(!engine.check(part,bad).ok);
        }
        const pair=answers.at(-1).split(', ');
        assert.equal(pair.length,2);
        assert.ok(engine.check(steps.at(-1),pair.join('，')).ok);
        assert.ok(!engine.check(steps.at(-1),pair.toReversed().join(', ')).ok);
        assert.notEqual(answers.at(-1),last,'Repeated consecutive answer for '+id);
        last=answers.at(-1);
      }
    }
    assert.ok(guided.size>=10&&solo.size>=10,id);
    for(const text of guided)assert.ok(!solo.has(text),id);
  }
});
