'use strict';

// Separate from both generators. Use only the published text and check the
// sequence of intermediate answers as well as the final value.
const assert=require('node:assert/strict');
const list=a=>a.join(', ');
const numbers=s=>s.split(', ').map(Number);
function read(text){
  if(text.includes('two’s complement')){
    const bits=text.match(/\b[01]{8}\b/)[0];
    assert.equal(bits[0],'1');
    return [-128,parseInt(bits.slice(1),2),parseInt(bits,2)-256];
  }
  if(text.includes('bits per second')){
    const [,files,bytes,rate]=text.match(/(one|three|\d+) files? of (\d+) bytes.*?(\d+) bits per second/);
    const count=({one:1,three:3})[files]??Number(files);
    const total=count*Number(bytes);
    assert.equal(total%(rate/8),0);
    return [total*8,total/(rate/8)];
  }
  if(text.includes('FOR i ←')){
    const data=numbers(text.match(/contain ([\d, ]+) in order/)[1]);
    assert.equal(data.length,6);
    assert.match(text,/Total ← Total \+ A\[i\]/);
    const [,initial,first,last,stride]=text.match(/Total ← (\d+)[\s\S]*FOR i ← (\d+) TO (\d+) STEP (\d+)/).map(Number);
    const indices=[],values=[];
    let total=initial;
    for(let i=first;i<=last;i+=stride){
      assert.ok(i>=1&&i<=data.length);
      indices.push(i);values.push(data[i-1]);total+=data[i-1];
    }
    return [list(indices),list(values),total];
  }
  if(text.includes('bottom to top')){
    const stack=text.match(/contains (.+?) from bottom to top/)[1].split(', ').reverse();
    const popped=[];
    for(const [,op,x] of text.split('. List the three')[0].matchAll(/\b(PUSH|POP)\b(?:\((\w+)\))?/g)){
      if(op==='PUSH')stack.unshift(x);
      else{assert.ok(stack.length);popped.push(stack.shift());}
    }
    return [...popped,list(popped)];
  }
  if(text.includes('class Bonus(Base):')){
    const [,k,op,m,arg]=text.match(/return x \+ (\d+)[\s\S]*return super\(\)\.score\(x\) ([*+]) (\d+)[\s\S]*b = Bonus\(\)\nprint\(b\.score\((\d+)\)\)/);
    const base=Number(k)+Number(arg);
    return ['Bonus',base,op==='+'?base+Number(m):base*m];
  }
  if(text.includes('super().')){
    const [,parent,fn,baseOp,base,child]=text.match(/(\w+)\.(\w+)\([xn]\) returns [xn] ([×+]) (\d+)\. (\w+) inherits/);
    assert.ok(text.includes('inherits from '+parent));
    const [,op,bonus]=text.match(/super\(\)\.\w+\([xn]\) ([×+]) (\d+)/);
    const input=Number(text.match(/[pb]\.\w+\((\d+)\)/)[1]);
    const apply=(n,op,k)=>op==='+'?n+Number(k):n*Number(k);
    const value=apply(input,baseOp,base);
    assert.ok(text.includes('overrides '+fn));
    return [child,value,apply(value,op,bonus)];
  }
  if(text.includes('positive integers n')){
    const [,fn,base]=text.match(/(\w)\(0\) returns (\d+)/);
    const last=Number(text.match(/(?:Trace |What does )[FR]\((\d+)\)/)[1]);
    assert.ok(text.includes(fn+'(n − 1)'));
    const factor=text.includes('2 × n')?2:1;
    return Array.from({length:last+1},(_,n)=>Number(base)+n*(n+1)*factor/2);
  }
  if(text.includes('binary search')){
    const [,first,end,data]=text.match(/A\[(\d+)\] to A\[(\d+)\] contain ([\d, ]+) in order/);
    const target=Number(text.match(/for (\d+)/)[1]);
    let values=numbers(data),offset=Number(first);
    assert.equal(values.length,Number(end)-offset+1);
    assert.ok(values.every((x,i)=>!i||values[i-1]<x));
    const path=[];
    while(values.length){
      const mid=Math.ceil(values.length/2)-1;
      path.push(offset+mid);
      if(values[mid]===target)return [...path,list(path)];
      if(values[mid]>target)values=values.slice(0,mid);
      else{values=values.slice(mid+1);offset+=mid+1;}
    }
    assert.fail('Target missing');
  }
  if(text.includes('Next = [')){
    const [,data,next,start]=text.match(/Data = \[(.+?)\] and Next = \[(.+?)\]\. Start at index (\d+)/);
    const values=data.split(', '),links=numbers(next),path=[],out=[];
    assert.equal(values.length,links.length);
    for(let i=Number(start);i!==-1;i=links[i]){
      assert.ok(i>=0&&i<values.length&&!path.includes(i),'Invalid link or cycle');
      path.push(i);out.push(values[i]);
    }
    return [...path,list(out)];
  }
  return null;
}
function checks(text){
  const steps=read(text);
  return steps===null?null:String(steps.at(-1))+(text.includes('bits per second')?' seconds':'');
}
module.exports={read,checks};
