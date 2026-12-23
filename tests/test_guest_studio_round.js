'use strict';

const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const path=require('node:path');
const test=require('node:test');
const vm=require('node:vm');

class Node{
  constructor(tag){this.tag=tag;this.children=[];}
  append(node){this.children.push(node);}
  setAttribute(key,value){this[key]=value;}
  find(tag){return this.tag===tag?this:this.children.map(node=>node.find(tag)).find(Boolean);}
}
const window={};
vm.runInNewContext(readFileSync(path.join(__dirname,'../deploy/vercel/studio-round.js'),'utf8'),
  {window,document:{createElement:tag=>new Node(tag)}});
const {items,mount}=window.StudioRound;
const topics=Array.from({length:6},(_,group)=>({
  skills:Array.from({length:4},(_,i)=>({
    name:'Skill '+(4*group+i),
    items:[{prompt:'Initial '+(4*group+i)},{prompt:'<example> '+(4*group+i)}]
  }))
}));
const list=session=>JSON.parse(JSON.stringify(items(topics,session)));

test('daily history preserves position and excludes follow-ups and unexpected data',()=>{
  const data={slot:'daily',ids:[23,'follow',0],pos:3,results:[true,false,false],history:[
    {id:23,index:1,correct:true,prompt:'untrusted',comment:'discard'},
    {id:'follow',index:0,correct:false},{id:0,index:0,correct:false}]};
  assert.deepEqual(list(data),[
    {skill:23,index:1,prompt:'<example> 23',topic:'Skill 23',correct:true},
    {skill:0,index:0,prompt:'Initial 0',topic:'Skill 0',correct:false}]);
  data.history[0].id=0;
  data.history[2].correct=true;
  assert.deepEqual(list(data),[]);
});

test('practice uses recorded variants only and rejects incomplete, private and invalid rounds',()=>{
  const data={slot:'skills-1',ids:[7,4,5,6],results:[false,true,true,false],variants:{4:1,7:0,5:2},item:1};
  assert.deepEqual(list(data).map(row=>[row.skill,row.index]),[[7,0],[4,1]]);
  for(const change of [{cards:true},{variants:{}},{slot:'homework'},{slot:'custom'},{slot:'challenge'},
    {variants:{4:'1'}},{variants:Object.create({4:1})},{results:[true]},{pos:3},{ids:['7',24,-1,'follow']}]){
    assert.deepEqual(list({...data,...change}),[]);
  }
  assert.deepEqual(list({...data,history:[{id:7,index:1,correct:false}]})
    .map(row=>row.skill),[4]);
});

test('the chooser starts on the first miss and passes the selected row to either action',()=>{
  const rows=list({ids:[4,5],results:[true,false],variants:{4:0,5:1}});
  const calls=[];
  const actions={edit:row=>calls.push(['edit',row]),create:(...args)=>calls.push(['create',...args])};
  const ui=mount(new Node('section'),rows,actions);
  assert.equal(ui.tag,'details');
  const picker=ui.find('select');
  assert.equal(picker.children[1].selected,true);
  assert.equal(ui.find('p').textContent,'<example> 5');
  const [edit,create]=ui.children[1].children.at(-1).children;
  edit.onclick();
  picker.selectedIndex=0;picker.onchange();
  assert.equal(ui.find('p').textContent,'Initial 4');
  create.onclick();
  const fallback=mount(new Node('section'),[],actions);
  assert.equal(fallback.find('select'),undefined);
  fallback.find('button').onclick();
  assert.deepEqual(calls,[['edit',rows[1]],['create',rows[0]],['create']]);
});
