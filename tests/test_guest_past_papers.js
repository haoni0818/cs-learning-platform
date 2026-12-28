'use strict';

const test=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const source=require('node:fs').readFileSync(require('node:path').join(__dirname,'../deploy/vercel/past-papers.js'),'utf8');
const first='9618_w23_11_q1',second='9618_s24_42_q2',locked='9618_w22_13_q9';
const image='data:image/webp;base64,UklGRhoAAABXRUJQVlA4TA0AAAAvAAAAEAcQERGIiP4HAA==';
const items=[first,second,locked].map((id,i)=>({id,marks:4,topic:'Chapter '+(i===1?19:1)+' · Example',
  chapters:[i===1?19:1],tags:i===1?['Python']:[],locked:false}));
const flush=()=>new Promise(resolve=>setImmediate(resolve));

async function mount(options={},adapter={}){
  const events={},calls=[],route=[];
  let focused;
  function node(tag){
    return {tag,children:[],className:'',isConnected:true,attributes:{},
      setAttribute(k,v){this.attributes[k]=v;},
      append(n){this.children.push(n);n.parent=this;},
      remove(){this.isConnected=false;this.replaceChildren();this.parent.children=this.parent.children.filter(c=>c!==this);},
      replaceChildren(){for(const child of [...this.children])child.remove();},
      focus(){focused=this;},scrollIntoView(){},getBoundingClientRect(){return {top:0};},
      classList:{contains:()=>false},querySelector:q=>q===':focus'&&focused?.isConnected?focused:null};
  }
  const host=node('main');
  const api={
    list:async()=>items,
    async question(...args){calls.push(['question',...args]);return {images:[image],files:[]};},
    async attempt(...args){calls.push(['attempt',...args]);},
    async scheme(...args){calls.push(['scheme',...args]);return {images:[image,image]};},
    ...adapter,
  };
  const window={addEventListener(key,fn){events[key]=fn;},ClassCloud:{paperMaxima:{[locked]:4},
    pastPapers:()=>api,losslessImage(src){if(src!==image)throw Error();return {width:1,height:1,blob:{type:'image/webp'}};}}};
  vm.runInNewContext(source,{window,document:{createElement:node},atob,btoa});
  await window.PastPapers.mount(host,{onQuestion:id=>route.push(id),save(...args){calls.push(['save',...args]);return true;},...options});
  await flush();
  function all(n=host){return [n,...n.children.flatMap(all)];}
  const get=cls=>all().find(n=>n.className.split(' ').includes(cls)||n.tag===cls);
  const click=async text=>{
    const b=all().find(n=>n.tag==='button'&&n.textContent===text&&!n.hidden&&!n.disabled);
    assert.ok(b,'missing button '+text);await b.onclick();await flush();
  };
  return {calls,route,events,all,get,click,api};
}

test('cross-course search, chapter and source filters retain the answer and the return position',async()=>{
  const ui=await mount();
  const search=ui.get('past-search');
  search.value='python 9618/42';search.oninput();
  const series=ui.get('past-series');series.value='s24';series.onchange();
  const chapter=ui.get('past-chapter');chapter.value='1';chapter.onchange();
  assert.equal(ui.get('past-count').textContent,'0 questions');
  chapter.value='19';chapter.onchange();
  assert.equal(ui.get('past-count').textContent,'1 question');
  await ui.get('past-row').onclick();
  const answer=ui.get('textarea');
  answer.value='Private sample';answer.oninput();
  await ui.click('‹ All questions');
  assert.equal(ui.get('past-search').value,search.value);
  await ui.get('past-row').onclick();
  assert.equal(ui.get('textarea').value,answer.value);
  assert.deepEqual(ui.route,[second,null,second]);
  assert.deepEqual(ui.calls,[['question',second],['question',second]]);
});

test('only a successful receipt opens the scheme and the self-mark can be zero',async()=>{
  const ui=await mount({focusId:second});
  const answer=ui.get('textarea');
  assert.equal(ui.get('past-action').disabled,true);
  answer.value='Do not transmit this answer';answer.oninput();
  const original=ui.api.attempt;
  ui.api.attempt=async()=>{throw Error('private failure');};
  await ui.click('Check against mark scheme');
  assert.ok(!answer.readOnly);
  assert.deepEqual(ui.calls,[['question',second]]);
  ui.api.attempt=original;
  await ui.click('Retry');
  const field=ui.get('past-self').children[0];
  field.value='0';field.onchange();
  await ui.click('Save mark');
  assert.deepEqual(ui.calls,[['question',second],['attempt',second],['scheme',second],['save',second,0,4]]);
  await ui.click('‹ All questions');
  const status=ui.get('past-status');
  status.value='retry';status.onchange();
  assert.equal(ui.get('past-count').textContent,'1 question');
  assert.equal(ui.get('past-score').textContent,'0 / 4');
});

test('homework keeps its protection even if the catalogue flag is missing, teachers can see the scheme',async()=>{
  const g11=await mount({focusId:locked,homework:id=>g11.calls.push(['homework',id])});
  assert.equal(g11.get('textarea'),undefined);
  await g11.click('Open homework');
  assert.deepEqual(g11.calls,[['question',locked],['homework',locked]]);
  const g12=await mount({focusId:locked,course:'g12'});
  assert.equal(g12.get('past-action'),undefined);
  assert.ok(g12.all().some(n=>/reserved for returned G11 homework/.test(n.textContent)));
  const teacher=await mount({teacher:true,focusId:locked});
  await teacher.click('View mark scheme');
  assert.deepEqual(teacher.calls,[['question',locked],['scheme',locked]]);
  assert.equal(teacher.get('past-self'),undefined);
});

test('invalid sources never render and a late receipt cannot reveal the mark scheme after sign-out',async()=>{
  const invalid=await mount({focusId:first},{question:async()=>({images:['https://example.invalid/scan']})});
  assert.equal(invalid.get('img'),undefined);
  assert.ok(invalid.get('past-error'));
  let finish;
  const ui=await mount({history:{[first]:[1,4],[second]:[4,4]},retryOnly:true},
    {attempt:()=>new Promise(resolve=>{finish=resolve;})});
  assert.equal(ui.get('past-count').textContent,'1 question');
  await ui.get('past-row').onclick();
  const answer=ui.get('textarea');answer.value='Example';answer.oninput();
  const pending=ui.get('past-action').onclick();
  ui.events['cs-session-ended']({detail:{role:'student'}});
  finish();await pending;
  assert.deepEqual(ui.calls,[['question',first]]);
  assert.equal(ui.get('past-bank'),undefined);
});
