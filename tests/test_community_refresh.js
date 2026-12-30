'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm');
const source=require('node:fs').readFileSync(require('node:path').join(__dirname,'../web/school-ui/community.js'),'utf8');
const tick=()=>new Promise(resolve=>setImmediate(resolve));

async function fixture(role='student'){
  class Element {
    constructor(tag){this.tag=tag;}
    dataset={};children=[];className='';scrollTop=0;
    classList={toggle(){},add(){},contains:name=>this.className.split(' ').includes(name)};
    append(n){n.parentElement=this;this.children.push(n);}
    prepend(n){n.parentElement=this;this.children.unshift(n);}
    after(n){this.parentElement.append(n);}
    insertBefore(n){this.append(n);}
    remove(){this.parentElement.children=this.parentElement.children.filter(n=>n!==this);}
    all(){return this.children.flatMap(n=>[n,...n.all()]);}
    contains(n){return this.all().includes(n);}
    replaceChildren(){
      if(this.contains(document.activeElement))body.focus();
      this.children=[];
    }
    querySelectorAll(s){
      if(s.startsWith('.'))return this.all().filter(n=>n.classList.contains(s.slice(1)));
      if(s.startsWith('#'))return this.all().filter(n=>n.id===s.slice(1));
      return this.all().filter(n=>n.tag===s);
    }
    querySelector(s){
      if(s==='.co-head h1')return this.querySelector('h1');
      if(s==='.co-head > button')return this.querySelector('.co-head').querySelector('button');
      if(s.startsWith('[data-view='))return this.all().find(n=>n.dataset.view===s.split('"')[1]);
      return this.querySelectorAll(s)[0];
    }
    getBoundingClientRect(){return {top:0,bottom:20};}
    closest(s){return this.parentElement?.closest(s)||null;}
    setAttribute(){} removeAttribute(){} add(){}
    addEventListener(type,fn){if(type==='close')this.closed=fn;}
    showModal(){this.open=true;}
    close(){this.open=false;setImmediate(()=>this.closed?.());}
    focus(){document.activeElement=this;}
  }
  const body=new Element('body'),document={body,activeElement:body,createElement:t=>new Element(t),
    querySelector:()=>null,querySelectorAll:()=>[],addEventListener(){}};
  const window={addEventListener(){},WriterImpact:{stop(){}},Resubmit:{presets(){}},
    CardStudio:{all:()=>[],catalog:async()=>[],label:()=>''}};
  const el=id=>id==='sp-flashcards'?null:body;
  const item={id:'example',status:'published',kind:'solution',title:'Example',body:'A sample post.',
    mine:role==='author',question_id:'9618_s24_13_q1'};
  const data={items:[item,{...item,id:'reply',reply_to:item.id,reply_title:item.title}],total:2};
  const state={data,writes:[]};
  async function api(url,method,params){
    if(method==='PUT'){state.writes.push(params.action);return {};}
    if(state.outage)throw Object.assign(Error('Read failed'),{status:state.outage});
    return data;
  }
  vm.runInNewContext(source,{window,document,el,api,leaving:false,URLSearchParams,
    location:{hash:'#community'},Option:class{},navigation:{describe:()=>({label:'Example question'})},
    setTimeout(){},clearTimeout(){},setInterval(){},clearInterval(){}});
  window.Community.mount(role==='teacher');
  window.Community.open();
  await tick();
  const pane=body.querySelector('.co-content'),posts=()=>pane.querySelectorAll('.co-post');
  assert.equal(posts().length,2);
  const click=label=>{
    const btn=body.querySelectorAll('button').find(n=>n.textContent===label);
    assert.ok(btn,label);
    return btn.onclick({currentTarget:btn});
  };
  return {state,document,pane,posts,click,refresh:window.Community.refresh};
}

test('the feed filter keeps focus after an update and a transient polling failure',async()=>{
  const {state,document,pane,posts,refresh}=await fixture();
  const filter=()=>pane.querySelector('#co-stream-filter');
  const old=filter();old.focus();
  state.data.items[0].helpful_count=1;
  await refresh();
  assert.notEqual(old,filter());
  assert.equal(document.activeElement,filter());
  state.outage=503;
  await refresh();
  assert.equal(posts().length,2);
  assert.equal(document.activeElement,filter());
  state.outage=403;
  await refresh();
  assert.equal(posts().length,0);
  assert.ok(pane.querySelector('.co-warn'));
  state.outage=null;
  await refresh();
  assert.equal(posts().length,2);
});

test('lost access also closes the confirmation showing the post title',async()=>{
  const {state,document,posts,click,refresh}=await fixture();
  await click('Report');
  const dialog=document.body.querySelector('.co-confirm');
  assert.ok(dialog.open);
  state.outage=401;
  await refresh();await tick();
  assert.equal(dialog.open,false);
  assert.equal(posts().length,0);
  assert.deepEqual(state.writes,[]);
});

for(const [role,label] of [['student','Report'],['author','Withdraw'],['teacher','Remove']]){
  test(label+' clears the post and replies even when both refresh requests fail',async()=>{
    const {state,pane,posts,click}=await fixture(role);
    await click(label);
    state.outage=503;
    await click('Confirm · '+label);
    await tick();await tick();
    assert.deepEqual(state.writes,[label.toLowerCase()]);
    assert.equal(posts().length,0);
    assert.ok(pane.querySelector('.co-warn'));
  });
}
