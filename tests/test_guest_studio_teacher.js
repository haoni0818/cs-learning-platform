'use strict';

const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const path=require('node:path');
const test=require('node:test');
const vm=require('node:vm');
const code=['bits','media','remix','codes','teacher'].map(name=>
  readFileSync(path.join(__dirname,'../deploy/vercel/studio-'+name+'.js'),'utf8')).join('\n');

function setup(rows){
  const elements={};
  const prompts=[];
  function node(tag){
    return {tag,textContent:'',children:[],isConnected:true,open:false,
      focus(){doc.activeElement=this;},scrollIntoView({block}){this.scrolled=block;},setAttribute(){},
      append(child){this.children.push(child);},
      replaceChildren(...children){this.children=children;},
      all(){return [this,...this.children.flatMap(c=>c.all())];},
      querySelectorAll(selector){return this.all().filter(n=>n.tag===selector);}};
  }
  const el=id=>elements[id]??=node('div');
  const doc={getElementById:el,createElement:node,createDocumentFragment:()=>node('fragment')};
  const cloud={reviewQueue:async()=>rows,decide:async(row,state)=>{row.state=state;}};
  const window={ClassCloud:cloud,confirm:text=>{prompts.push(text);return true;}};
  vm.runInNewContext(code,{window,document:doc,Reader:{time:t=>t}});
  const api=window.StudioTeacher;
  api.init([{skills:[{name:'Storage units',items:[{
    prompt:'How many more bytes are in 4 KiB than in 4 kB?',answer:'96',unit:'bytes',
    hint:'Compare sizes.',explanation:'Multiply the difference by four.'}]}]}]);
  const list=()=>el('review-items').all();
  const click=async caption=>{
    list().find(n=>n.tag==='button'&&n.textContent===caption).onclick();
    await new Promise(resolve=>setImmediate(resolve));
  };
  return {api,el,cloud,list,click,window,prompts,doc};
}

test('oldest pending questions first, no submitter fields and no approval for invalid recipes',async()=>{
  const submission={state:'pending',owner:'omit-this',ratings:[4,5]};
  const rows=[
    {...submission,id:1,recipe:'1/0/1/11/3359',received:'2026-12-24T01:00:00Z'},
    {...submission,id:2,recipe:'2/0/0/0',received:'2026-12-23T01:00:00Z',wording:'Give the extra bytes in 4 KiB over 4 kB.'},
    {...submission,id:3,recipe:'2/99/0/0',received:'2026-12-25T01:00:00Z'}
  ];
  const {api,el,list,click}=setup(rows);
  await api.refresh();
  const text=list().map(n=>n.textContent).join('\n');
  assert.equal(el('review-total').textContent,'3 pending');
  assert.ok(text.indexOf('Rewrite')<text.indexOf('New ·'));
  assert.match(text,/How many more bytes/);
  assert.match(text,/Give the extra bytes/);
  assert.match(text,/96 bytes/);
  assert.match(text,/2 students · 4 and 5 out of 5/);
  assert.doesNotMatch(text,/omit-this/);
  assert.equal(list().filter(n=>n.tag==='li').length,3);
  assert.equal(list().filter(n=>n.className==='qr-approved').length,2);
  for(const [caption,row,state] of [['Approve for class',1,'approved'],['Withdraw from class',1,'withdrawn'],['Decline',0,'declined']]){
    await click(caption);
    assert.equal(rows[row].state,state);
  }
  assert.equal(el('review-total').textContent,'1 pending');
});

const proposal=(id,state,ratings=[],wording='Question '+id)=>({
  id,state,ratings,wording,recipe:'2/0/0/0',received:'2026-12-'+id+'T01:00:00Z'
});
const section=(ui,key)=>ui.list().find(n=>n.className==='qr-archive qr-'+key);
const entries=(ui,key)=>section(ui,key).children.filter(n=>n.className==='qr-item');
const textOf=n=>n.all().map(e=>e.textContent).join(' ');

test('unavailable ratings are neither low scores nor unrated questions',async()=>{
  const rows=[proposal(10,'approved',null)];
  const ui=setup(rows);
  await ui.api.refresh();
  const published=()=>textOf(section(ui,'published'));
  assert.match(published(),/Ratings unavailable/);
  assert.doesNotMatch(published(),/unrated|No ratings yet|star ratings/);
  assert.equal(ui.el('review-total').textContent,'0 pending');
  rows.push(proposal(11,'approved',[]),proposal(12,'approved',[1]));
  await ui.api.refresh();
  assert.match(published(),/1 with 1–2 star ratings · 1 unrated · Some ratings unavailable/);
  assert.equal(ui.el('review-total').textContent,'0 pending · 1 to revisit');
  assert.match(textOf(entries(ui,'published')[2]),/Question 10.*Ratings unavailable/);
  await ui.click('Withdraw from class');
  assert.equal(rows[2].state,'withdrawn');
});

test('only decline can send optional feedback, with a trusted explanation in past decisions',async()=>{
  const rows=[proposal(10,'pending'),proposal(11,'pending'),proposal(12,'pending'),
    {...proposal(13,'declined'),reason:'untrusted comment'}];
  const {api,cloud,click,list}=setup(rows);
  const calls=[];
  cloud.studioReasons=Object.freeze({unit:'Check the units.',conditions:'Include the conditions.'});
  cloud.decide=async(row,...args)=>{calls.push(args);[row.state,row.reason]=args;};
  const select=()=>list().find(n=>n.tag==='select');
  const feedback=()=>list().find(n=>n.className==='qr-preview').textContent;
  await api.refresh();
  assert.deepEqual(select().children.map(n=>n.value),['','unit','conditions']);
  assert.equal(select().children[2].textContent,'Missing information');
  assert.equal(feedback(),'');
  select().value='conditions';select().onchange();
  assert.equal(feedback(),cloud.studioReasons.conditions);
  select().value='';select().onchange();
  assert.equal(feedback(),'');
  select().value='unit';
  await api.refresh();
  assert.equal(select().value,'unit');
  assert.equal(feedback(),cloud.studioReasons.unit);
  await click('Approve for class');
  await click('Withdraw from class');
  await click('Decline');
  select().value='conditions';
  await click('Decline');
  assert.deepEqual(calls,[['approved'],['withdrawn'],['declined'],['declined','conditions']]);
  assert.equal(select(),undefined);
  assert.equal(list().filter(n=>n.className==='qr-feedback').length,1);
  assert.match(list().find(n=>n.className==='qr-feedback').textContent,/Include the conditions/);
  assert.ok(!list().some(n=>n.textContent.includes('untrusted comment')));
});

test('declined status without the selected feedback stays unconfirmed',async()=>{
  const {api,cloud,click,el,list}=setup([proposal(10,'pending')]);
  cloud.studioReasons={unit:'Check the units.'};
  await api.refresh();
  const select=list().find(n=>n.tag==='select');
  select.value='unit';
  await click('Decline');
  assert.match(el('review-status').textContent,/unconfirmed/);
  assert.ok(select.disabled);
});

test('changing to G12 clears moderation and ignores late results until returning to G11',async()=>{
  const rows=[proposal(10,'pending')];
  const {api,cloud,list,el}=setup(rows);
  await api.refresh();
  const approve=list().find(n=>n.className==='qr-approved');
  let reads=0,finish;
  cloud.reviewQueue=()=>new Promise(done=>{reads++;finish=done;});
  const pending=api.refresh();
  api.setCourse('g12');
  finish(rows);
  await pending;
  await api.refresh();
  assert.equal(reads,1);
  assert.equal(el('review-total').textContent,'');
  assert.equal(el('review-items').children.length,0);
  cloud.reviewQueue=async()=>rows;
  await api.setCourse('g11');
  assert.equal(el('review-total').textContent,'1 pending');
  approve.disabled=false;
  approve.onclick();
  assert.equal(rows[0].state,'pending');
});

test('only published questions contribute to the revisit cue, using valid individual votes',async()=>{
  const rows=[
    proposal(10,'approved',[2,1]),proposal(11,'approved',[5,5,5,5,2]),
    proposal(12,'withdrawn',[1,1,1]),proposal(13,'declined',[2,2,2]),
    proposal(14,'approved',[4]),proposal(15,'approved',[1]),
    proposal(16,'pending'),proposal(17,'approved',[0,6,null,2.5,'1'])
  ];
  const ui=setup(rows);
  const before=JSON.stringify(rows);
  await ui.api.refresh();
  assert.equal(ui.el('review-total').textContent,'1 pending · 3 to revisit');
  assert.ok(section(ui,'queue').open);
  assert.equal(section(ui,'published').open,false);
  const [heading]=section(ui,'published').children;
  assert.match(textOf(heading),/Published · 5.*3 with 1–2 star ratings · 1 unrated/);
  const ranked=entries(ui,'published');
  assert.deepEqual(ranked.map(card=>card.all().find(n=>n.className==='qr-excerpt').textContent),
    [10,15,11,14,17].map(id=>'Question '+id));
  assert.match(textOf(ranked[0]),/2 students · 1 and 2 out of 5/);
  assert.match(textOf(ranked[1]),/1 student · 1 star\b/);
  assert.match(textOf(ranked[2]),/5 students · 4\.4 \/ 5 average · 1 gave 1 or 2 stars/);
  assert.match(textOf(ranked[3]),/1 student · 4 stars/);
  assert.match(textOf(ranked[4]),/No ratings yet/);
  assert.equal(ui.list().filter(n=>n.className==='qr-low').length,3);
  assert.equal(section(ui,'history').querySelectorAll('button').length,0);
  assert.equal(JSON.stringify(rows),before);
});

test('pending decisions focus the next oldest preview, then stop without opening published actions',async()=>{
  const ui=setup([proposal(12,'pending'),proposal(10,'pending'),proposal(11,'pending')]);
  await ui.api.refresh();
  ui.el('question-review').open=true;
  await ui.click('Approve for class');
  let next=entries(ui,'queue')[0];
  assert.ok(next.open);
  assert.match(textOf(next),/Question 11/);
  assert.equal(ui.doc.activeElement,next.children[0]);
  assert.equal(ui.doc.activeElement.scrolled,'start');
  assert.equal(entries(ui,'published')[0].open,false);
  await ui.click('Decline');
  next=entries(ui,'queue')[0];
  assert.match(textOf(next),/Question 12/);
  assert.equal(ui.doc.activeElement,next.children[0]);
  await ui.click('Approve for class');
  assert.equal(section(ui,'queue'),undefined);
  assert.equal(ui.doc.activeElement,ui.el('review-status'));
  assert.equal(section(ui,'published').open,false);
  assert.equal(ui.el('review-total').textContent,'0 pending');
});

test('refresh preserves the open question after reordering and withdrawal requires confirmation',async()=>{
  const rows=[proposal(10,'approved',[5]),proposal(11,'approved',[4])];
  const ui=setup(rows);
  await ui.api.refresh();
  ui.el('question-review').open=true;
  section(ui,'published').open=true;
  entries(ui,'published')[1].open=true;
  rows[0].ratings.push(1);
  await ui.api.refresh();
  assert.ok(section(ui,'published').open);
  assert.ok(entries(ui,'published')[0].open);
  const confirm=ui.window.confirm;
  ui.window.confirm=()=>false;
  await ui.click('Withdraw from class');
  assert.equal(rows[0].state,'approved');
  assert.equal(ui.el('review-total').textContent,'0 pending · 1 to revisit');
  ui.window.confirm=confirm;
  await ui.click('Withdraw from class');
  assert.match(ui.prompts[0],/cannot be undone/);
  assert.equal(rows[0].state,'withdrawn');
  assert.equal(ui.el('review-total').textContent,'0 pending');
  assert.equal(ui.doc.activeElement,section(ui,'published').children[0]);
  assert.equal(section(ui,'history').querySelectorAll('button').length,0);
});

test('a failed decision stays unconfirmed and a late response cannot undo sign-out',async()=>{
  const {api,el,list,cloud,click}=setup([{id:1,recipe:'1/0/1/11/3359',state:'pending'}]);
  await api.refresh();
  cloud.decide=async()=>{throw Error('internal detail');};
  await click('Approve for class');
  assert.match(el('review-status').textContent,/unconfirmed/);
  assert.ok(list().filter(n=>n.tag==='button').every(n=>n.disabled));
  let resolve;
  cloud.reviewQueue=()=>new Promise(done=>{resolve=done;});
  const pending=api.refresh();
  api.reset();
  resolve([]);
  await pending;
  assert.equal(el('review-status').textContent,'');
  assert.equal(el('review-total').textContent,'');
  assert.equal(el('review-items').children.length,0);
});
