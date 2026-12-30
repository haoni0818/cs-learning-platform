'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const vm=require('node:vm');

function trace(tokens){
  const createElement=tag=>({
    tag,children:[],setAttribute(){},
    append(node){this.children.push(node);},
    replaceChildren(){this.children=[];}
  });
  const window={},body=createElement('main'),results=[];
  const source=readFileSync(join(__dirname,'../deploy/vercel/p3-practice.js'),'utf8');
  vm.runInNewContext(source,{window,document:{createElement}});
  window.P3Practice.exercise(body,{title:'Stack',q:'Evaluate',visual:'rpn',plot:[tokens],inputs:[]},
    ()=>{},status=>results.push(status),false);
  const nodes=el=>[el,...el.children.flatMap(nodes)];
  const button=label=>nodes(body).find(n=>n.tag==='button'&&n.textContent===label);
  const input=()=>nodes(body).find(n=>n.tag==='input');
  for(let i=0;i<2;i++)button('Push  →').onclick();
  return {button,input,results};
}

test('a full-width stack value advances once after composition ends',()=>{
  for(const [tokens,value] of [[['5','2','/'],'２．５'],[['1','4','-'],'－３'],
    [['2','7','-'],'−５'],[['3','3','+'],'＋６']]){
    const {input,button,results}=trace(tokens);
    const field=input();
    field.value=value;
    field.oninput();
    field.onkeydown({key:'Enter',isComposing:true});
    assert.equal(input(),field);
    field.onkeydown({key:'Enter',isComposing:false});
    assert.ok(button('Finish trace'));
    assert.deepEqual(results,[]);
  }
});

test('width folding never combines separated digits or accepts a different numeric notation',()=>{
  const {input,button,results}=trace(['6','6','+']);
  for(const value of ['１ ２','１　２','1.2e1','1²','１２x','１２．１']){
    input().value=value;
    button('Check & push').onclick();
    assert.equal(button('Finish trace'),undefined);
  }
  assert.deepEqual(results,['miss']);
  input().value='１２';
  button('Check & push').onclick();
  assert.ok(button('Finish trace'));
});
