'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm');
const source=require('node:fs').readFileSync(require('node:path').join(__dirname,'../web/school-ui/community.js'),'utf8');
const tick=()=>new Promise(resolve=>setImmediate(resolve));

async function fixture(role='student'){
  class Element {
    constructor(tag){this.tag=tag;}
    dataset={};children=[];className='';scrollTop=0;value='';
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
    addEventListener(type,fn,{once}={}){
      if(type==='close')(this.listeners??=[]).push({fn,once});
    }
    showModal(){this.open=true;}
    close(){this.open=false;setImmediate(()=>{
      const listeners=this.listeners||[];
      this.listeners=listeners.filter(entry=>!entry.once);
      for(const entry of listeners)entry.fn();
    });}
    focus(){document.activeElement=this;}
  }
  const body=new Element('body'),document={body,activeElement:body,createElement:t=>new Element(t),
    querySelector:()=>null,querySelectorAll:()=>[],
    addEventListener(type,fn){if(type==='visibilitychange')state.visibility=fn;}};
  const window={addEventListener(){},WriterImpact:{stop(){}},Resubmit:{presets(){}},
    Reviews:{attachPaper(target){target.append(new Element('details'));return ()=>{state.disposed=true;};}},
    CardStudio:{all:()=>[],catalog:async()=>[],label:()=>''}};
  const el=id=>id==='sp-flashcards'?null:body;
  const item={id:'example',status:'published',kind:'solution',title:'Example',body:'A sample post.',
    mine:role==='author',question_id:'9618_s24_13_q1'};
  const data={items:[item,{...item,id:'reply',reply_to:item.id,reply_title:item.title}],total:2};
  const state={data,writes:[],reads:[],rating:{mine:0,count:0}};
  async function api(url,method,params){
    if(method==='PUT'){state.writes.push(params.action);return state.write||{};}
    state.reads.push(url);
    if(state.nextRead){const pending=state.nextRead;state.nextRead=null;return pending;}
    if(state.outage)throw Object.assign(Error('Read failed'),{status:state.outage});
    return url.includes('question_id=')?{...data,rating:state.rating}:data;
  }
  vm.runInNewContext(source,{window,document,el,api,leaving:false,URLSearchParams,
    location:{hash:'#community'},Option:class{},navigation:{describe:()=>({label:'Example question'})},
    setTimeout(){},clearTimeout(){},setInterval(fn){state.poll=fn;},clearInterval(){}});
  window.Community.mount(role==='teacher');
  window.Community.open();
  await tick();
  const pane=body.querySelector('.co-content'),posts=()=>pane.querySelectorAll('.co-post');
  assert.equal(posts().length,2);
  const click=(label,scope=body)=>{
    const btn=scope.querySelectorAll('button').find(n=>n.textContent===label);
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

for(const [role,label] of [['student','Report'],['author','Withdraw'],['teacher','Remove'],['teacher','Question and mark scheme']]){
  test(label+' rechecks on visible polls and closes on lost access after a tab switch',async()=>{
    const {state,document,posts,click}=await fixture(role);
    await click(label);
    const dialog=document.body.querySelector('.co-modal'),btn=dialog.querySelector('button');
    const count=state.reads.length;
    btn.focus();
    state.poll();await tick();
    state.outage=503;
    state.poll();await tick();
    assert.equal(document.activeElement,btn);
    assert.equal(posts().length,2);
    state.outage=403;
    document.hidden=true;state.visibility();state.poll();await tick();
    assert.equal(state.reads.length,count+2);
    assert.ok(dialog.open);
    document.hidden=false;state.visibility();await tick();await tick();
    assert.equal(state.reads.length,count+3);
    assert.equal(dialog.open,false);
    assert.equal(posts().length,0);
    if(label==='Question and mark scheme')assert.equal(state.disposed,true);
    assert.deepEqual(state.writes,[]);
  });
}

test('a teacher can still copy their draft when the reviewed post leaves the list',async()=>{
  const {state,document,posts,click}=await fixture('teacher');
  await click('Remove');
  const dialog=document.body.querySelector('.co-confirm'),reason=dialog.querySelector('textarea');
  reason.value='Please provide an example.';reason.focus();
  state.poll();await tick();
  assert.ok(dialog.querySelector('.co-main'));
  state.data.items=[];state.data.total=0;
  state.poll();await tick();
  assert.ok(dialog.open);
  assert.equal(document.activeElement,reason);
  assert.equal(reason.value,'Please provide an example.');
  assert.ok(!dialog.querySelector('.co-main'));
  assert.doesNotMatch(dialog.querySelector('.co-excerpt').textContent,/Example/);
  assert.equal(posts().length,0);
  assert.deepEqual(state.writes,[]);
});

for(const loss of ['403','rating','removed']){
  test('discussion report closes after loss of '+loss+' with the feed behind it',async()=>{
    const {state,document,posts,click}=await fixture();
    await click('Discuss');await tick();
    const thread=document.body.querySelector('.co-discussion');
    await click('Report',thread);
    const dialog=document.body.querySelector('.co-confirm'),btn=dialog.querySelector('button');
    btn.focus();
    state.poll();await tick();
    assert.equal(document.activeElement,btn);
    assert.ok(dialog.open);
    assert.match(state.reads.at(-1),/question_id=/);
    if(loss==='403')state.outage=403;
    if(loss==='rating')state.rating=null;
    if(loss==='removed'){state.data.items=[];state.data.total=0;}
    state.visibility();await tick();
    assert.equal(dialog.open,false);
    assert.ok(thread.open);
    assert.equal(thread.querySelectorAll('.co-post').length,0);
    assert.equal(thread.querySelector('.co-discussion-tools').hidden,loss!=='removed');
    assert.equal(posts().length,0);
    assert.deepEqual(state.writes,[]);
  });
}

test('a late denied poll cannot close a replacement dialog or disturb a reply draft',async()=>{
  const {state,document,click,posts}=await fixture();
  await click('Discuss');await tick();
  const thread=document.body.querySelector('.co-discussion');
  await click('Report',thread);
  let deny;
  state.nextRead=new Promise((_,reject)=>{deny=reject;});
  state.poll();state.visibility();
  const reads=state.reads.length;
  assert.equal(reads,3);
  await click('Cancel');await tick();
  await click('Reply',thread);
  const reply=document.body.querySelector('.co-comment').querySelector('textarea');
  reply.value='My draft';
  deny(Object.assign(Error('Stale'),{status:401}));await tick();
  state.poll();state.visibility();await tick();
  assert.equal(state.reads.length,reads);
  assert.equal(document.activeElement,reply);
  assert.equal(reply.value,'My draft');
  assert.equal(posts().length,2);
});

test('starting a write invalidates the active poll and suppresses checks until it settles',async()=>{
  const {state,document,click,posts}=await fixture();
  await click('Report');
  let deny,finish;
  state.nextRead=new Promise((_,reject)=>{deny=reject;});
  state.poll();
  state.write=new Promise(resolve=>{finish=resolve;});
  const writing=click('Confirm · Report');
  state.poll();state.visibility();
  deny(Object.assign(Error('Stale'),{status:403}));await tick();
  assert.equal(state.reads.length,2);
  assert.ok(document.body.querySelector('.co-confirm').open);
  assert.equal(posts().length,2);
  state.data.items=[];state.data.total=0;
  finish({});await writing;await tick();
  assert.deepEqual(state.writes,['report']);
  assert.equal(state.reads.length,3,'one refresh after the confirmed mutation');
  assert.equal(posts().length,0);
});

for(const [role,label] of [['student','Report'],['author','Withdraw'],['teacher','Remove']]){
  test(label+' clears the post and replies even when the refresh fails',async()=>{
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
