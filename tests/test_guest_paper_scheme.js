'use strict';

// Synthetic examples. No account, real paper or network required.
const assert=require('node:assert/strict');
const test=require('node:test');
const vm=require('node:vm');
const source=require('node:fs').readFileSync(require('node:path').join(__dirname,'../deploy/vercel/paper-scheme.js'),'utf8');
const focus=require('node:fs').readFileSync(require('node:path').join(__dirname,'../deploy/vercel/paper-focus.js'),'utf8');
const id='9618_w22_13_q9';
const png='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
const webp='data:image/webp;base64,UklGRhoAAABXRUJQVlA4TA0AAAAvAAAAEAcQERGIiP4HAA==';
const parts=[{part:'Q9(a)(i)',max:1,answer:'Example <tag>',criteria:'One point.'},
  {part:'Q9(a)(ii)',max:1,answer:'Second example',criteria:'One point.'},
  {part:'Q9(b)',max:2,answer:'Third example',criteria:'Two points.'}];
const example='Q9(b) 1/2 — Give the units.\nQ9(a)(i) 1/1 — Good justification.';
const returned={version:2,items:{[id]:{mark:3,comment:example}}};
const all=n=>[n,...n.children.flatMap(all)];
function node(tag){
  const classes=new Set();
  return {tag,children:[],isConnected:true,textContent:'',className:'',attributes:{},scrollTop:0,scrollHeight:300,
    classList:{toggle(cls){if(classes.delete(cls))return false;classes.add(cls);return true;},contains:cls=>classes.has(cls)},
    append(child){child.parent=this;this.children.push(child);},
    remove(){for(const item of all(this))item.isConnected=false;this.parent.children=this.parent.children.filter(n=>n!==this);},
    replaceChildren(){for(const child of this.children)child.remove();},
    setAttribute(name,value){this.attributes[name]=value;}};
}
const settled=()=>new Promise(resolve=>setImmediate(resolve));
function mount(options={},read=async()=>({parts,images:[png,webp]})){
  const root=node('div'),calls=[];
  const window={ClassCloud:{
    paperScheme(...args){calls.push(args);return read();},
    schemeImage(url){if(url!==webp&&url!==png)throw Error();return true;}
  }};
  vm.runInNewContext(focus,{window});
  vm.runInNewContext(source,{window,document:{createElement:node},atob,btoa});
  const view=window.PaperScheme.mount(root,{id,version:2,max:4,returned,active:()=>true,...options});
  const find=cls=>all(root).find(n=>n.className.split(' ').includes(cls));
  const images=()=>all(root).filter(e=>e.tag==='img');
  return {calls,root,view,find,images,text:()=>all(root).map(n=>n.textContent).join(' ')};
}

test('a learner needs active feedback for this exact question and version before any scheme request',()=>{
  for(const override of [{returned:null},{version:1},{version:0},{version:11},{active:()=>false},
    {id:'9618_s25_12_q2'},{returned:{version:2,items:{}}},{teacher:'true',returned:null}]){
    const ui=mount(override);
    assert.equal(ui.view,undefined);
    assert.deepEqual(ui.calls,[]);
  }
});

test('teacher and returned student see ordered original pages immediately with one accessible zoom toggle',async()=>{
  for(const options of [{teacher:true,returned:null},{}]){
    const ui=mount(options);
    await settled();
    assert.deepEqual(ui.calls,[[id,2]]);
    assert.equal(ui.find('ps-guide').tag,'section');
    assert.match(ui.text(),/Original mark scheme · Q9 · 2 pages/);
    assert.doesNotMatch(ui.text(),/Answer guide|Marking criteria|Example <tag>|Two points/);
    assert.deepEqual(ui.images().map(n=>n.src),[png,webp]);
    assert.deepEqual(ui.images().map(n=>n.alt),['Original mark scheme · Q9 · Page 1 of 2','Original mark scheme · Q9 · Page 2 of 2']);
    const zoom=ui.find('ps-button'),frame=ui.find('ps-pages');
    assert.equal(frame.tabIndex,0);
    assert.equal(zoom.attributes['aria-pressed'],'false');
    zoom.onclick();
    assert.equal(zoom.attributes['aria-pressed'],'true');
    assert.ok(frame.classList.contains('ps-wide'));
    assert.equal(zoom.textContent,'Fit width');
    zoom.onclick();
    assert.ok(!frame.classList.contains('ps-wide'));
    if(options.teacher){
      ui.view.update(example);
      assert.equal(ui.find('ps-preview').tag,'details');
      assert.ok(!ui.find('ps-preview').open);
      assert.equal(ui.find('ps-pages'),frame);
    }else assert.match(ui.text(),/Teacher feedback.*Q9\(b\).*1 mark lost.*Give the units.*Full marks/);
    assert.deepEqual(ui.calls,[[id,2]]);
  }
  assert.equal(returned.items[id].mark,3);
  assert.equal(returned.items[id].comment,example);
});

test('teacher edits never reload a scheme and stale responses are ignored after a question change',async()=>{
  let live=true,resolve;
  const ui=mount({teacher:true,returned:null,active:()=>live},()=>new Promise(r=>{resolve=r;}));
  ui.view.update(example);
  ui.view.update('Q9(b) 0/2 — Show both steps.');
  assert.match(ui.text(),/2 marks lost.*Show both steps/);
  ui.view.update('Q1(b) 0/2 — Wrong question.');
  assert.equal(ui.find('ps-preview'),undefined);
  live=false;
  resolve({parts,images:[png]});
  await settled();
  assert.doesNotMatch(ui.text(),/Example <tag>/);
  assert.equal(ui.images().length,0);
  assert.deepEqual(ui.calls,[[id,2]]);
});

test('a mark-only change rechecks the preview, including zero, without reloading the guide',async()=>{
  const ui=mount({teacher:true,returned:null});
  const preview=mark=>ui.view.update(example,mark);
  preview(null);
  assert.ok(ui.find('ps-preview'));
  preview(0);
  assert.match(ui.find('ps-warning').textContent,/Q9 \(0\/4\)/);
  assert.equal(ui.find('ps-preview'),undefined);
  preview(3);
  assert.ok(ui.find('ps-lost'));
  assert.equal(ui.find('ps-warning'),undefined);
  preview(4);
  assert.match(ui.find('ps-warning').textContent,/Q9 \(4\/4\)/);
  preview(null);
  assert.ok(ui.find('ps-preview'));
  assert.equal(ui.find('ps-warning'),undefined);
  assert.deepEqual(ui.calls,[[id,2]]);
});

test('legacy feedback is literal and a retry handles both offline and incomplete guides',async()=>{
  let tries=0;
  const comment='<img onerror=x>\nCheck your units.';
  const ui=mount({returned:{version:2,items:{[id]:{mark:2,comment}}}},async()=>{
    if(!tries++)throw Error('private details');
    return {parts:tries===2?parts.slice(0,1):parts};
  });
  await settled();
  assert.doesNotMatch(ui.text(),/private details/);
  await ui.find('ps-button').onclick();
  assert.doesNotMatch(ui.text(),/alternative|Example <tag>/);
  await ui.find('ps-button').onclick();
  assert.match(ui.text(),/View text alternative.*Example <tag>/);
  assert.ok(!ui.find('ps-alternative').open);
  assert.ok(ui.text().includes(comment));
  assert.equal(ui.find('ps-original'),undefined);
  assert.equal(all(ui.root).some(e=>e.tag==='img'),false);
});

test('invalid or remote images never get a source and cannot suppress valid text feedback',async()=>{
  for(const url of ['https://example.invalid/scan',png+'AAAA','data:image/svg+xml;base64,PHN2Zy8+',webp+'AA']){
    const ui=mount({},async()=>({parts,images:[url]}));
    await settled();
    assert.match(ui.text(),/Give the units.*could not be displayed.*View text alternative/);
    assert.equal(all(ui.root).some(e=>e.tag==='img'),false);
  }
});

test('a failed decode preserves readable pages and reauthorises on retry, never on an expired view',async()=>{
  let live=true;
  const ui=mount({active:()=>live});
  await settled();
  const [first,second]=ui.images();
  first.onerror();
  assert.equal(ui.images().length,1);
  assert.equal(ui.images()[0],second);
  const retry=ui.find('ps-notice').children.find(n=>n.tag==='button');
  await retry.onclick();
  assert.deepEqual(ui.calls,[[id,2],[id,2]]);
  second.onerror();
  assert.equal(ui.images().length,2);
  assert.equal(ui.find('ps-alternative'),undefined);
  for(const img of ui.images())img.onerror();
  assert.equal(ui.find('ps-pages'),undefined);
  assert.equal(ui.find('ps-button').textContent,'Retry');
  live=false;
  await ui.find('ps-button').onclick();
  assert.equal(ui.calls.length,2);
});
