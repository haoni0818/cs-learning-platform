'use strict';

const test=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const source=require('node:fs').readFileSync(require('node:path').join(__dirname,'../deploy/vercel/past-papers.js'),'utf8');

async function catalogue(data){
  function node(tag){
    return {tag,children:[],isConnected:true,setAttribute(){},
      append(child){this.children.push(child);},
      replaceChildren(){this.children=[];}};
  }
  const host=node('main');
  const window={addEventListener(){},ClassCloud:{pastPapers:()=>({list:async()=>data})}};
  vm.runInNewContext(source,{window,document:{createElement:node}});
  await window.PastPapers.mount(host);
  function all(n){return [n,...n.children.flatMap(all)];}
  const input=all(host).find(n=>n.className==='past-search');
  assert.ok(input);
  return query=>{
    input.value=query;
    input.oninput();
    return all(host).filter(n=>n.className==='past-info').map(n=>n.children[0].textContent);
  };
}

const row=(id,chapter,tag,locked=false)=>({id,marks:4,topic:'Chapter '+chapter+' · Example',
  chapters:[chapter],tags:[tag],locked});

test('fullwidth section numbers select the same reviewed topics as ASCII, also with keywords',async()=>{
  const types='User-defined data types';
  const search=await catalogue([
    row('9618_s25_31_q1',13,types),
    row('9618_s25_31_q2',13,'File organisation and access'),
    row('9618_s25_31_q3',13,types,true),
    row('9618_s25_41_q1',13,types)
  ]);
  const expected=['9618/31 · May/June 2025 · Q1'];
  for(const query of ['13.1','13.01','１３．０１','１３.01','１３．０１ user 9618/31']){
    assert.deepEqual(search(query),expected,query);
  }
  assert.deepEqual(search('１３．０１ file'),[]);
  assert.deepEqual(search('１３．９９'),[]);
  assert.equal(search('').length,4);
});

test('zero-padded chapter, question and paper ID queries keep exact numeric boundaries',async()=>{
  const search=await catalogue([
    row('9618_s25_11_q1',1,'Binary'),
    row('9618_s25_11_q10',11,'Programming'),
    row('9618_s25_12_q1',11,'Programming')
  ]);
  const first='9618/11 · May/June 2025 · Q1';
  for(const query of ['ch01','Chapter 01','9618_s25_11_q01','ＣＨ０１ Ｑ０１','bin 9618/11']){
    assert.deepEqual(search(query),[first],query);
  }
  assert.deepEqual(search('q01'),[first,'9618/12 · May/June 2025 · Q1']);
  assert.deepEqual(search('q10'),['9618/11 · May/June 2025 · Q10']);
});
