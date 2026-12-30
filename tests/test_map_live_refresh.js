'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const window={};
for(const path of ['deploy/vercel/recall.js','deploy/vercel/chapter-round.js','web/school-ui/mastery-map.js'])
  vm.runInNewContext(fs.readFileSync(path,'utf8'),{window});
const {MasteryMap:map,ChapterRound:round,GuestRecall:recall}=window;

function mount(model){
  const checks=new Map(),focus=[];
  function add(parent,tag,cls='',textContent=''){
    const classes=new Set(cls.split(' '));
    const el={tag,classes,textContent,children:[],style:{},isConnected:true,
      classList:{toggle(name,on){if(on)classes.add(name);else classes.delete(name);}},
      setAttribute(key,value){this[key]=value;},
      replaceChildren(){this.children=[];},
      focus(options){focus.push({el,preventScroll:options.preventScroll});},
      querySelector(selector){
        const [tag,name]=selector.split('.');
        for(const child of this.children){
          if((!tag||child.tag===tag)&&child.classes.has(name))return child;
          const nested=child.querySelector(selector);
          if(nested)return nested;
        }
      }};
    parent.children.push(el);
    return el;
  }
  function button(parent,cls,text,click){
    const el=add(parent,'button',cls,text);
    el.click=click;
    return el;
  }
  const root=map.render({children:[]},model,{add,button,openChapter:1,onPickTopic:()=>true,
    onChapterCheck(host,chapter,refresh){
      checks.set(chapter,refresh);
      button(host,'cc-start','Check');
    }});
  const chapters=root.querySelector('.mm-list').children;
  return {chapters,checks,focus,header:root.querySelector('.mm-summary'),
    active:()=>chapters.flatMap((block,i)=>block.querySelector('.mm-row-current')?[i+1]:[])};
}

test('missing a quick check moves the live path back without closing another chapter',()=>{
  const state={},topics=['Binary','Networks'].map(name=>({name,skills:[{name}]}));
  const build=()=>map.buildGuest(state,topics,i=>i+1,recall);
  for(let i=0;i<3;i++)recall.assess(state,0,i,true,false);
  const {chapters:[first,second],checks,focus,header,active}=mount(build());
  second.querySelector('.mm-row-label').click();
  const other=second.querySelector('.mm-topics');
  assert.ok(other);
  assert.equal(header.textContent,'Now: Ch 2 Networks');
  assert.deepEqual(active(),[2]);
  assert.equal(first.querySelector('.mm-row-count').textContent,'1/1 mastered');

  round.record(state,{skill:0,variant:3},false,undefined,100);
  checks.get(1)(build());
  assert.equal(header.textContent,'Now: Ch 1 Binary');
  assert.deepEqual(active(),[1]);
  assert.equal(first.querySelector('.mm-row-count').textContent,'0/1 mastered');
  assert.equal(first.querySelector('.mm-topic-state').textContent,'Learning');
  assert.equal(first.querySelector('.mm-row-label')['aria-expanded'],'true');
  assert.equal(second.querySelector('.mm-topics'),other);
  assert.equal(focus.length,1);
  assert.equal(focus[0].el,first.querySelector('.cc-start'));
  assert.equal(focus[0].preventScroll,true);
});

test('refresh respects course completion and clears or restores the current row',()=>{
  const model=map.buildGuest({},[{name:'Binary',skills:[{name:'Convert'}]}],()=>1,recall);
  const complete={...model,current:null,completionLabel:'AS mastered'};
  const {checks,header,active}=mount(complete);
  assert.equal(header.textContent,'AS mastered');
  assert.deepEqual(active(),[]);
  checks.get(1)(model);
  assert.equal(header.textContent,'Now: Ch 1 Binary');
  assert.deepEqual(active(),[1]);
  checks.get(1)(complete);
  assert.equal(header.textContent,'AS mastered');
  assert.deepEqual(active(),[]);
  checks.get(1)({...complete,completionLabel:undefined});
  assert.equal(header.textContent,'All mastered');
});
