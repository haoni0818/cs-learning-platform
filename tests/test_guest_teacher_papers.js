'use strict';

const test=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const source=readFileSync(path.join(__dirname,'../deploy/vercel/teacher-papers.js'),'utf8');
const tick=()=>new Promise(resolve=>setImmediate(resolve));
const roster=['1','2','3'].map(n=>'CS-'+n.repeat(8));
const stamp='2027-01-19T05:04:03.000Z';
const [one,two]=['9618_s24_13_q1','9618_w23_12_q2'];
const png='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=';
const pack={format:'cs-paper-pack-v1',title:'Week 1',items:[one,two].map(id=>({id,marks:2,images:[png]}))};
const version=n=>({version:n,submitted:stamp,received:stamp,answers:{[one]:'<em>v'+n+'</em>',[two]:n===1?'':'second'}});
const records={roster,homework:[{profile:roster[0],versions:[version(1),version(2)]}]};

function mount(cloud){
  const nodes=new Map(),controls={};
  function node(tag){
    return {
      children:[],textContent:'',tag,
      get value(){return this.current ?? this.children[0]?.value ?? '';},
      set value(v){this.current=v;},
      set id(key){nodes.set(key,this);},setAttribute(key,value){this[key]=value;},
      addEventListener(key,fn){this[key]=fn;},
      append(child){this.children.push(child);},
      replaceChildren(){this.children=[];this.textContent='';delete this.current;},
      scrollIntoView(){},focus(){},
    };
  }
  const get=id=>{
    if(!nodes.has(id))node('div').id=id;
    return nodes.get(id);
  };
  const window={ClassCloud:cloud,addEventListener:(key,fn)=>controls[key]=fn};
  const document={getElementById:get,createElement:node};
  vm.runInNewContext(source,{window,document,Reader:{time:value=>value}});
  controls.check=window.PaperTeacher.refresh;
  get('sign-out').click=window.PaperTeacher.reset;
  const change=(id,value)=>{const e=get(id);e.value=value;e.onchange();};
  const inspect=()=>get('paper-accounts').children[0].onclick();
  return {get,inspect,change,...controls};
}

test('original receipts load separately from images and a fresh receipt leaves an earlier selection alone',async()=>{
  const snapshot=structuredClone(records);
  let reads=0;
  const ui=mount({readPapers:async()=>snapshot,paperQuestions:async()=>{reads++;return pack;}});
  ui.check();await tick();
  assert.equal(ui.get('paper-count').textContent,'1 of 3 submitted · 1 to mark');
  assert.match(ui.get('paper-waiting').textContent,/22222222/);
  assert.equal(reads,0);
  ui.inspect();await tick();
  assert.equal(ui.get('paper-answer').textContent,'<em>v2</em>');
  assert.equal(ui.get('paper-image').children[1].children[0].src,png);
  ui.change('paper-version','0');
  ui.change('paper-question',two);
  assert.equal(ui.get('paper-answer').textContent,'No answer submitted.');
  snapshot.homework[0].versions.push(version(3));
  ui.check();await tick();
  assert.equal(ui.get('paper-version').children.length,3);
  assert.equal(ui.get('paper-version').value,'0');
  assert.equal(ui.get('paper-question').value,two);
  ui.change('paper-version','2');
  assert.equal(ui.get('paper-answer').textContent,'second');
  assert.equal(reads,1);
});

test('a mixed class pack uses the strict cloud decoder and keeps marking available if it fails',async()=>{
  const mixed=structuredClone(pack);
  const webp='data:image/webp;base64,UklGRhoAAABXRUJQVlA4TA0AAAAvAAAAEAcQERGIiP4HAA==';
  mixed.items[0].images=[webp];
  const cloud={readPapers:async()=>records,paperQuestions:async()=>mixed,losslessImage(url){
    if(url!==webp)throw Error('Invalid VP8L');
    return {width:1,height:1,blob:{type:'image/webp'}};
  }};
  const ui=mount(cloud);
  await ui.check();ui.inspect();await tick();
  assert.equal(ui.get('paper-image').children[1].children[0].src,webp);
  ui.change('paper-question',two);
  assert.equal(ui.get('paper-image').children[1].children[0].src,png);
  mixed.items[0].images=[webp+'x'];
  const bad=mount(cloud);
  await bad.check();bad.inspect();await tick();
  assert.equal(bad.get('paper-image').children[0].textContent,'Retry images');
  assert.equal(bad.get('paper-answer').textContent,'<em>v2</em>');
});

test('invalid histories do not count as waiting and a bad image source leaves answers available',async()=>{
  const data=structuredClone(records);
  data.homework.push({profile:roster[1],versions:[version(2)]});
  const bad=structuredClone(pack);
  bad.items[0].images=['https://example.invalid/no-image'];
  const ui=mount({readPapers:async()=>data,paperQuestions:async()=>bad});
  ui.check();await tick();
  assert.equal(ui.get('paper-count').textContent,'1 of 3 submitted · 1 to mark');
  assert.match(ui.get('paper-status').textContent,/22222222/);
  assert.equal(ui.get('paper-waiting').textContent,'Waiting · '+roster[2]);
  ui.inspect();await tick();
  assert.equal(ui.get('paper-image').children[0].textContent,'Retry images');
  assert.equal(ui.get('paper-answer').textContent,'<em>v2</em>');
});

test('latest versions drive the count and an interrupted refresh cannot repaint the roster',async()=>{
  const snapshot=structuredClone(records);
  const versions=snapshot.homework[0].versions;
  versions[0].feedback={};
  versions[1].draft={};
  snapshot.homework.push({profile:roster[1],versions:[{...version(1),feedback:{}}]});
  const ui=mount({readPapers:async()=>structuredClone(snapshot),paperQuestions:async()=>pack});
  await ui.check();
  assert.equal(ui.get('paper-count').textContent,'2 of 3 submitted · 1 to mark');
  versions[1].feedback={};
  await ui.check(()=>false);
  assert.equal(ui.get('paper-count').textContent,'2 of 3 submitted · 1 to mark');
  await ui.check();
  assert.equal(ui.get('paper-count').textContent,'2 of 3 submitted · 0 to mark');
});

test('a sign-out clears private work and invalidates pending receipt and image reads',async()=>{
  let receipts,images;
  const ui=mount({
    readPapers:()=>new Promise(resolve=>{receipts=resolve;}),
    paperQuestions:()=>new Promise(resolve=>{images=resolve;}),
  });
  ui.check();receipts(records);await tick();
  ui.inspect();ui.check();
  ui.get('sign-out').click();
  receipts(records);images(pack);await tick();
  assert.equal(ui.get('teacher-papers').hidden,true);
  assert.equal(ui.get('paper-accounts').children.length,0);
  assert.equal(ui.get('paper-view').children.length,0);
  assert.equal(ui.get('paper-waiting').textContent,'');
  assert.equal(ui.get('paper-count').textContent,'');
  assert.equal(ui.get('paper-image').children.length,0);
});

test('the teacher previews the eight originals with no submissions and no answer controls',async()=>{
  const items=Array.from({length:8},(_,n)=>({id:'9618_s24_13_q'+(n+1),marks:3,images:[png]}));
  let reads=0;
  const ui=mount({readPapers:async()=>({roster,homework:[]}),paperQuestions:async()=>{reads++;return {...pack,items};}});
  ui.check();await tick();
  assert.equal(ui.get('paper-count').textContent,'0 of 3 submitted');
  assert.equal(reads,0);
  ui.get('paper-preview').onclick();await tick();
  assert.equal(ui.get('paper-question').children.length,8);
  ui.change('paper-question',items[7].id);
  assert.match(ui.get('paper-image').children[1].children[0].alt,/q8/);
  assert.equal(ui.get('paper-view').children[0].children.length,1);
  assert.equal(ui.get('paper-view').children[1].children.length,1);
  assert.equal(reads,1);
  ui.check();await tick();
  assert.equal(ui.get('paper-question').value,items[7].id);
  ui.get('sign-out').click();
  assert.equal(ui.get('paper-view').children.length,0);
});
