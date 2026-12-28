'use strict';

// Synthetic examples. No account, real paper or network required.
const assert=require('node:assert/strict');
const test=require('node:test');
const vm=require('node:vm');
const source=require('node:fs').readFileSync(require('node:path').join(__dirname,'../deploy/vercel/paper-scheme.js'),'utf8');
const id='9618_w22_13_q9';
const png='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
const webp='data:image/webp;base64,UklGRhoAAABXRUJQVlA4TA0AAAAvAAAAEAcQERGIiP4HAA==';
const parts=[{part:'Q9(a)',max:2,answer:'Example <tag>',criteria:'Two points.'},
  {part:'Q9(b)(i)',max:2,answer:'Second example',criteria:'Two points.'}];
const example='Q9(a) 1/2 — Give the units.\nQ9(b)(i) 2/2 — Good justification.';
const returned={version:2,items:{[id]:{mark:3,comment:example}}};
const node=tag=>({tag,children:[],isConnected:true,textContent:'',className:'',
  append(child){this.children.push(child);},replaceChildren(){this.children=[];},setAttribute(){}});
const all=n=>[n,...n.children.flatMap(all)];
function mount(options={},read=async()=>({parts,images:[png,webp]})){
  const root=node('div'),calls=[];
  const window={ClassCloud:{
    paperScheme(...args){calls.push(args);return read();},
    schemeImage(url){if(url!==webp&&url!==png)throw Error();return true;}
  }};
  vm.runInNewContext(source,{window,document:{createElement:node},atob,btoa});
  const view=window.PaperScheme.mount(root,{id,version:2,max:4,returned,active:()=>true,...options});
  const find=cls=>all(root).find(n=>n.className.split(' ').includes(cls));
  const open=async(cls='ps-guide')=>{const el=find(cls);el.open=true;await el.ontoggle();};
  return {calls,root,view,find,open,text:()=>all(root).map(n=>n.textContent).join(' ')};
}

test('feedback and reference are separate, lazy and scoped to exactly the returned version',async()=>{
  for(const override of [{returned:null},{version:1},{version:0},{version:11},{active:()=>false}]){
    const ui=mount(override);
    assert.equal(ui.view,undefined);
    assert.deepEqual(ui.calls,[]);
  }
  const ui=mount();
  assert.match(ui.text(),/Teacher feedback.*Q9\(a\).*1 mark lost.*Give the units.*Full marks/);
  assert.deepEqual(ui.calls,[]);
  await ui.open();
  await ui.open();
  assert.deepEqual(ui.calls,[[id,2]]);
  assert.match(ui.text(),/Answer guide.*Example <tag>.*Marking criteria.*Two points/);
  assert.equal(all(ui.root).some(e=>e.tag==='img'),false);
  await ui.open('ps-original');
  assert.deepEqual(all(ui.root).filter(e=>e.tag==='img').map(n=>n.src),[png,webp]);
  assert.equal(returned.items[id].mark,3);
  assert.equal(returned.items[id].comment,example);
});

test('teacher edits update the preview, retaining the open guide and ignoring late data after moving on',async()=>{
  let live=true,resolve;
  const ui=mount({teacher:true,returned:null,active:()=>live},()=>new Promise(r=>{resolve=r;}));
  ui.view.update(example);
  const opening=ui.open();
  ui.view.update('Q9(a) 0/2 — Show both steps.');
  assert.match(ui.text(),/2 marks lost.*Show both steps/);
  assert.equal(ui.find('ps-guide').open,true);
  live=false;
  resolve({parts});
  await opening;
  assert.doesNotMatch(ui.text(),/Example <tag>/);
  await ui.open();
  assert.deepEqual(ui.calls,[[id,2]]);
});

test('legacy feedback is literal and a retry handles both offline and incomplete guides',async()=>{
  let tries=0;
  const comment='<img onerror=x>\nCheck your units.';
  const ui=mount({returned:{version:2,items:{[id]:{mark:2,comment}}}},async()=>{
    if(!tries++)throw Error('private details');
    return {parts:tries===2?parts.slice(0,1):parts};
  });
  await ui.open();
  assert.doesNotMatch(ui.text(),/private details/);
  await ui.find('ps-button').onclick();
  assert.doesNotMatch(ui.text(),/Answer guide/);
  await ui.find('ps-button').onclick();
  assert.match(ui.text(),/Answer guide/);
  assert.ok(ui.text().includes(comment));
  assert.equal(ui.find('ps-original'),undefined);
  assert.equal(all(ui.root).some(e=>e.tag==='img'),false);
});

test('invalid or remote images never get a source and cannot suppress valid text feedback',async()=>{
  for(const url of ['https://example.invalid/scan',png+'AAAA','data:image/svg+xml;base64,PHN2Zy8+',webp+'AA']){
    const ui=mount({},async()=>({parts,images:[url]}));
    await ui.open();
    assert.match(ui.text(),/Give the units.*Answer guide.*could not be displayed/);
    assert.equal(ui.find('ps-original'),undefined);
    assert.equal(all(ui.root).some(e=>e.tag==='img'),false);
  }
});
