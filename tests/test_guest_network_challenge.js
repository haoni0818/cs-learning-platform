'use strict';

const assert = require('node:assert/strict');
const {execFileSync} = require('node:child_process');
const {readFileSync} = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');
const root = path.join(__dirname,'..');
const source = name => readFileSync(path.join(root,'deploy/vercel',name+'.js'),'utf8');
const [first,second] = JSON.parse(execFileSync(process.platform==='win32'?'python':'python3',[
  '-B','-c','import json; from scripts.build_vercel import bank; from scripts.guest_networks import network_topics; print(json.dumps([bank()["topics"],network_topics()]))'
],{cwd:root,encoding:'utf8'}));
const window = {};
vm.runInNewContext(source('networks').replace('/*NETWORK_TOPICS*/[]',()=>JSON.stringify(second)),{window});
vm.runInNewContext(source('challenge'),{window});
const topics = first.concat(window.GuestNetworks.topics);
const {get,options,url,parse} = window.PeerQuestion;
const base = 'https://haoni0818.github.io/cs-learning-platform/';

test('all 108 network questions and both hint styles survive a link without any sender fields',()=>{
  const hints = new Set();
  let links = 0;
  for(const skill of window.GuestNetworks.skills){
    const unit = topics[Math.floor(skill/4)].skills[skill%4];
    for(const [index,item] of unit.items.entries()){
      assert.deepEqual([...options(topics,skill,index)],[0,1,2,3].filter(i=>i!==index));
      for(const style of [0,1]){
        const q = get(topics,skill,index,style);
        assert.equal(q.item,item);
        assert.equal(q.name,unit.name);
        if(!style)assert.equal(q.hint,item.hint);
        else{
          assert.ok(q.hint.trim() && q.hint!==item.hint);
          assert.ok(item.options.every(o=>!q.hint.toLowerCase().includes(o.toLowerCase())),q.hint);
          hints.add(q.hint);
        }
        const hash = '#challenge/2/'+skill+'/'+index+'/'+style;
        assert.equal(url({...q,profile:'private',answer:'private',score:1}),base+hash);
        assert.deepEqual(parse(topics,hash),q);
        links++;
      }
    }
  }
  assert.equal(links,216);
  assert.equal(hints.size,27);
});

test('each bank keeps its own links and rejects reserved slots or malformed choices',()=>{
  const old = '#challenge/1/23/15/0';
  assert.equal(url(parse(topics,old)),base+old);
  for(const suffix of ['1/24/0/0','2/23/0/0','2/24/4/1','2/60/0/0','2/24/00/0','2/24/0/3',
    '2/24/0/0?score=3','2/24/0/0/','2/24/0/1\n','2/24/%30/0','3/24/0/0']){
    assert.equal(parse(topics,'#challenge/'+suffix),null);
  }
  for(let skill=27;skill<60;skill+=4){
    assert.equal(url({skill,index:0,style:0}),null);
    assert.equal(parse(topics,'#challenge/2/'+skill+'/0/0'),null);
  }
  assert.equal(parse(first,'#challenge/2/24/0/0'),null);
  const changed = structuredClone(topics);
  const rows = changed[6].skills[0].items;
  const item = rows[1];
  for(const patch of [{key:3},{key:'1'},{answer:'unrelated'},{options:['A','B']},
    {options:[item.answer,item.answer,item.answer]},{format:'binary'},{hint:' '}]){
    rows[1]={...item,...patch};
    assert.equal(get(changed,24,1,0),null);
    assert.deepEqual([...options(changed,24,0)],[2,3]);
  }
});

class Node {
  constructor(tag){this.tag=tag;this.children=[];}
  append(child){this.children.push(child);}
  prepend(child){this.children.unshift(child);}
  replaceChildren(){this.children=[];}
  setAttribute(name,value){this[name]=value;}
  hasAttribute(name){return Object.hasOwn(this,name);}
  removeAttribute(name){delete this[name];}
  showModal(){this.open=true;}
  all(){return [this,...this.children.flatMap(node=>node.all())];}
  find(cls){return this.all().find(n=>n.className?.split(' ').includes(cls));}
}

test('the preview shows unmarked options in the recipient’s order after every swap', async()=>{
  const document = {body:new Node('body'),createElement:t=>new Node(t),createElementNS:(_,t)=>new Node(t)};
  let copied;
  const navigator = {clipboard:{writeText:async text=>{copied=text;}}};
  vm.runInNewContext(source('challenge-picker'),{window,document,navigator});
  const terms = (node,text)=>{node.textContent=text;};
  const dialog = window.ChallengePicker.open({topics,skill:44,exclude:0,terms});
  const list = dialog.find('pick-options');
  const hint = dialog.all().find(n=>n.type==='radio' && n.value==='1');
  hint.checked=true;
  hint.onchange();
  const seen = new Set();
  for(let i=0;i<3;i++){
    await dialog.find('pick-copy').onclick();
    const q = parse(topics,new URL(copied).hash);
    assert.equal(q.style,1);
    assert.equal(dialog.find('pick-line').children[0].textContent,topics[11].name);
    assert.equal(dialog.find('pick-preview').children[1].textContent,q.item.prompt);
    assert.equal(list.hidden,false);
    assert.deepEqual(list.children.map(li=>li.textContent),[...q.item.options]);
    assert.ok(list.children.every(li=>li.tag==='li' && !li.className));
    seen.add(q.index);
    dialog.find('pick-swap').onclick();
  }
  assert.deepEqual(seen,new Set([1,2,3]));
  const legacy = window.ChallengePicker.open({topics,skill:0,exclude:0,terms});
  assert.equal(legacy.find('pick-options').hidden,true);
});

test('AS challenges with one hint remain usable after swapping and omit the sender',async()=>{
  const window={},document={body:new Node('body'),createElement:t=>new Node(t),createElementNS:(_,t)=>new Node(t)};
  let copied;
  const navigator={clipboard:{writeText:async link=>{copied=link;}}};
  for(const script of ['as-hardware-bank','as-processor-bank','challenge','challenge-picker']){
    vm.runInNewContext(source(script),{window,document,navigator});
  }
  vm.runInNewContext(source('networks').replace('/*NETWORK_TOPICS*/[]','Array.from({length:18},()=>({skills:[{},{},{}]}))'),{window});
  const topics=first.concat(window.GuestNetworks.topics);
  for(const skill of [96,118,120,142]){
    const dialog=window.ChallengePicker.open({topics,skill,exclude:0,terms:(node,text)=>{node.textContent=text;}});
    assert.equal(dialog.find('pick-hints').hidden,true);
    assert.equal(window.PeerQuestion.url({skill,index:1,style:1}),null);
    const seen=new Set();
    for(let i=0;i<3;i++){
      await dialog.find('pick-copy').onclick();
      const q=window.PeerQuestion.parse(topics,new URL(copied).hash);
      assert.equal(copied,base+'#challenge/'+(skill<120?3:4)+'/'+skill+'/'+q.index+'/0');
      assert.ok(dialog.find('pick-fixed-hint').textContent.endsWith(q.item.hint));
      seen.add(q.index);
      dialog.find('pick-swap').onclick();
    }
    assert.equal(seen.size,3);
  }
});
