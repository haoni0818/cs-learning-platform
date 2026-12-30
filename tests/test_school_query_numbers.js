'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');

// Mount just the search controls in each module's closure. Input, result
// rendering and keyboard selection all use the browser code.
function mount(name,items){
  const nodes=[],opened=[];
  function createElement(tag){
    const node={tag,children:[],setAttribute(){},close(){},
      append(...children){this.children.push(...children);},
      prepend(child){this.children.unshift(child);},
      replaceChildren(){this.children=[];},
      addEventListener(type,fn){this['on'+type]=fn;},
      get childElementCount(){return this.children.length;},
      get firstElementChild(){return this.children[0];},
      click(){this.onclick();}};
    nodes.push(node);
    return node;
  }
  const document={body:createElement('body'),createElement,addEventListener(){}};
  const context={
    document,items,Option:class {},
    window:{CSEnglish:{text:s=>s},StudyPlan:{topicName:s=>s}},
    navigation:{chapterTitle:n=>'Topic '+n,describe:q=>({label:q.id,topic:q.topic}),
      openPractice:(_,id)=>opened.push(id)},
    text(parent,tag,value){
      const node=createElement(tag);node.textContent=value;parent.append(node);return node;
    }
  };
  const source=readFileSync(path.join(__dirname,'../web/school-ui',name+'.js'),'utf8');
  const setup=name==='revision'?'bank=items;quickFind(document.body);':
    'data={topics:items};root=document.body;toolbar();';
  vm.runInNewContext(source.slice(0,source.lastIndexOf('  return {'))+setup+'})();',context);
  const input=nodes.find(n=>n.tag==='input'),dialog=nodes.find(n=>n.tag==='dialog');
  const results=nodes.find(n=>['quick-list','sm-results'].includes(n.className));
  return {
    search(value){
      input.value=value;input.oninput();
      return results.children.filter(n=>n.tag==='button').map(n=>n.firstElementChild.textContent);
    },
    enter(){dialog.onkeydown({key:'Enter',target:input,preventDefault(){}});return opened;}
  };
}

test('Ctrl-K keeps padded question and paper IDs distinct from longer numbers',()=>{
  const first='9618_s25_11_q1',ten='9618_s25_11_q10',other='9618_w24_12_q1';
  const box=mount('revision',[
    {id:ten,topic:'Chapter 11 · Arrays',paper:2},
    {id:other,topic:'Chapter 10 · Binary trees',paper:2},
    {id:first,topic:'Chapter 1 · Binary numbers',paper:1}
  ]);
  assert.deepEqual(box.search('Ｑ０１'),[other,first]);
  assert.deepEqual(box.search('Q010'),[ten]);
  assert.deepEqual(box.search('9618_s25_11_q01'),[first]);
  assert.deepEqual(box.search('s25_11_q001'),[first]);
  assert.deepEqual(box.search('9618_w24_12_q010'),[]);
  assert.deepEqual(box.search('binary'),[other,first]);
  assert.deepEqual(box.search('s25   binary'),[first]);
  assert.deepEqual(box.search('chapter 10 q1'),[other]);
  assert.deepEqual(box.search('chapter 11 q1'),[]);
  for(const query of ['chapter 1','ch01','Ch. 001','第０１章','ＣＨ０１  binary  q01']){
    assert.deepEqual(box.search(query),[first],query);
  }
  assert.deepEqual(box.enter(),[first]);
});

test('Study map scopes keywords to the exact chapter and preserves ordinary searches',()=>{
  const box=mount('study-map',[
    {chapter:11,topic:'Binary trees'},
    {chapter:10,topic:'SQL queries'},
    {chapter:1,topic:'Binary numbers'},
    {chapter:1,topic:'Sound'}
  ]);
  for(const query of ['ch1','chapter 01','CH.  001','ＣＨ０１']){
    assert.deepEqual(box.search(query),['Binary numbers','Sound'],query);
  }
  assert.deepEqual(box.search('ch01 binary'),['Binary numbers']);
  assert.deepEqual(box.search('ch01 SQL'),[]);
  assert.deepEqual(box.search('ch011'),['Binary trees']);
  assert.deepEqual(box.search('ＳＱＬ  queries'),['SQL queries']);
  assert.deepEqual(box.search('binary'),['Binary trees','Binary numbers']);
  assert.deepEqual(box.search(''),[]);
});
