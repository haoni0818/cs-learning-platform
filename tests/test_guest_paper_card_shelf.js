'use strict';

const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const vm=require('node:vm');
const {createHash}=require('node:crypto');
const source=readFileSync(join(__dirname,'../deploy/vercel/paper-card-shelf.js'),'utf8');
const tick=()=>new Promise(resolve=>setImmediate(resolve));
const cards=[13,14,15,16,17].map(n=>({id:'p3-'+n+'-01',topic:'Topic '+n,front:'Prompt '+n,
  back:'Plain <strong>text</strong> '+n+'\n\nExam note: Compare the examples.'}));

// Use the host's small DOM contract, with synthetic accounts and no network.
function fixture(tab){
  const listeners=new Map();
  const document={hidden:false,addEventListener:(k,v)=>listeners.set(k,v),
    removeEventListener:k=>listeners.delete(k),querySelector:()=>null};
  const add=(parent,tag,cls='',text='')=>{
    const el={parent,children:[],tag,cls,text,setAttribute(){},removeAttribute(){},focus(){},
      closest(){return null;},get isConnected(){return !this.removed&&(!parent||parent.isConnected);},
      get lastChild(){return this.children.at(-1);},
      replaceChildren(){this.children.slice().forEach(child=>child.remove());},
      remove(){this.removed=true;if(parent)parent.children.splice(parent.children.indexOf(this),1);},
      showModal(){this.open=true;},close(){this.open=false;this.onclose?.();},getBoundingClientRect(){return {bottom:100};}};
    parent?.children.push(el);
    return el;
  };
  const button=(h,c,t,fn)=>Object.assign(add(h,'button',c,t),{onclick:fn});
  const host=add(null,'main');
  const all=e=>[e,...e.children.flatMap(all)];
  const find=id=>all(host).find(n=>n.text===id||n.textContent===id||n.cls===id);
  const click=id=>find(id).onclick();
  const state={chapter:3,days:[20],goalCards:{20:151}};
  const settings={day:30,clock:1000,saves:0,reads:0,cards,canSave:true};
  const cloud={g12:true,code:'fixture',async paperCards(){
    settings.reads++;
    if(!settings.cards)throw Error('offline');
    return {cards:settings.cards};
  }};
  const window={ClassCloud:cloud,PaperCardPack:{author:'Zhao Jiachen'},
    addEventListener:(k,v)=>listeners.set(k,v)};
  const crypto={subtle:{digest:async(_,bytes)=>createHash('sha256').update(bytes).digest()}};
  const sessionStorage=tab&&{getItem:k=>tab.get(k),setItem:(k,v)=>tab.set(k,v),removeItem:k=>tab.delete(k)};
  vm.runInNewContext(source,{window,document,Date:{now:()=>settings.clock},URL,TextEncoder,crypto,
    location:{href:'https://example.invalid/class/'},sessionStorage,
    MutationObserver:class{observe(){} disconnect(){}}});
  function mount(mistakes=false){
    window.PaperCardShelf.mount(host,{add,button,state,today:()=>settings.day,
      when:due=>due<=settings.day?'Due today':'Tomorrow',
      report:mistakes?(visible,n)=>{settings.report=[visible,n];}:undefined,
      save:()=>{settings.saves++;return settings.canSave;}});
  }
  function visible(hidden){
    document.hidden=hidden;
    listeners.get('visibilitychange')?.();
  }
  const recall=n=>all(host).filter(node=>node.text==='Recall')[n].onclick();
  const emit=(name,detail)=>listeners.get(name)?.({detail});
  return {mount,find,click,recall,visible,cloud,state,settings,emit,stop:window.PaperCardShelf.stop};
}

test('only a current G12 learner can open a non-empty publication',async()=>{
  const f=fixture();
  f.cloud.g12=false;f.mount();
  f.cloud.g12=true;f.state.chapter=2;f.mount();
  assert.equal(f.settings.reads,0);
  f.state.chapter=3;f.mount();f.cloud.code='another';await tick();
  assert.equal(f.find('paper-shelf-open'),undefined);
  f.settings.cards=[];f.mount();await tick();
  assert.equal(f.find('paper-shelf-open'),undefined);
  f.settings.cards=null;f.mount();await tick();
  f.settings.cards=cards;await f.click('paper-shelf-retry');
  f.click('paper-shelf-open');f.click('Show answer');
  f.cloud.code='switched';f.click('Got it');
  assert.equal(f.settings.saves,0);
  assert.equal(f.find('paper-shelf-dialog'),undefined);
});

test('the shelf and review dialog credit the writer without persisting a name',async()=>{
  const f=fixture();
  f.mount();await tick();
  assert.equal(f.find('paper-card-credit').text,'Cards by Zhao Jiachen');
  f.click('paper-shelf-open');
  const panel=f.find('paper-shelf-dialog');
  assert.equal(panel.children.filter(c=>c.text==='Cards by Zhao Jiachen').length,1);
  f.click('Show answer');f.click('Again');
  assert.doesNotMatch(JSON.stringify(f.state),/Zhao|Jiachen/);
  f.stop();f.mount(true);await tick();
  assert.equal(f.find('paper-card-credit').text,'Cards by Zhao Jiachen');
});

test('due cards come first, a paused round resumes, and ratings leave daily goals unchanged',async()=>{
  const f=fixture();
  f.state.paperCards={[cards[2].id]:{stage:1,day:27,due:28}};
  f.mount();await tick();f.click('paper-shelf-open');
  assert.ok(f.find('Prompt 15'));
  f.click('Show answer');
  assert.ok(f.find('Plain <strong>text</strong> 15'));
  assert.equal(f.settings.saves,0);
  f.click('Got it');
  assert.deepEqual({...f.state.paperCards[cards[2].id]},{stage:2,day:30,due:33});
  f.find('paper-shelf-dialog').close();f.click('paper-shelf-open');
  assert.ok(f.find('2 / 4'));
  assert.ok(f.find('Prompt 13'));
  f.click('Show answer');f.click('Again');
  assert.deepEqual({...f.state.paperCards[cards[0].id]},{stage:0,day:30,due:31});
  assert.deepEqual(f.state.goalCards,{20:151});
  assert.deepEqual(f.state.days,[20]);
  assert.doesNotMatch(JSON.stringify(f.state),/Plain|Prompt|Topic|fixture/);
});

test('declined writes leave the card open, and early practice keeps the due date',async()=>{
  const f=fixture();
  f.state.paperCards={[cards[4].id]:{stage:2,day:29,due:32}};
  f.mount();await tick();f.click('paper-shelf-open');
  const filter=f.find('paper-shelf-filter');
  filter.value='17';filter.onchange();
  f.click('Show answer');f.settings.canSave=false;f.click('Got it');
  assert.equal(f.state.paperCards[cards[4].id].day,29);
  assert.ok(f.find('Got it'));
  f.settings.canSave=true;f.click('Got it');
  assert.ok(f.find('Round complete'));
  assert.deepEqual({...f.state.paperCards[cards[4].id]},{stage:2,day:30,due:32});
});

test('idle and foreground reads respect withdrawal without interrupting an open card',async()=>{
  const f=fixture();f.mount();await tick();
  f.settings.clock+=61000;f.settings.cards=cards.slice(1);
  await f.click('paper-shelf-open');
  assert.ok(f.find('Prompt 14'));
  f.settings.cards=[];f.visible(true);f.visible(false);await tick();
  assert.ok(f.find('Prompt 14'));
  f.find('paper-shelf-dialog').close();await tick();
  assert.equal(f.find('paper-shelf-open'),undefined);
  f.settings.cards=cards;f.visible(true);f.visible(false);await tick();
  assert.ok(f.find('paper-shelf-open'));
  f.stop();f.visible(false);await tick();
  assert.equal(f.settings.reads,4);
  assert.equal(f.find('paper-shelf'),undefined);
});

test('Mistakes retries the selected published prompt, tracking Again and clearing Got it without touching goals',async()=>{
  const f=fixture();
  f.mount();await tick();f.click('paper-shelf-open');
  for(let i=0;i<2;i++){f.click('Show answer');f.click('Again');}
  f.find('paper-shelf-dialog').close();
  // Mistakes is account-wide, even outside the G12 chapter. Reordering
  // the teacher's publication between display and click must not swap cards.
  f.state.chapter=2;
  f.mount(true);await tick();
  assert.deepEqual(f.settings.report,[true,2]);
  assert.equal(f.find('Prompt 15'),undefined);
  f.settings.cards=cards.slice().reverse();
  await f.recall(1);
  assert.ok(f.find('From Mistakes'));
  assert.equal(f.find('paper-shelf-filter'),undefined);
  assert.ok(f.find('1 / 1'));
  f.click('Show answer');
  assert.ok(f.find('Plain <strong>text</strong> 14'));
  f.click('Again');f.click('Back to mistakes');
  assert.deepEqual(f.settings.report,[true,2]);
  f.mount(true);await tick();await f.recall(0);f.click('Show answer');
  assert.ok(f.find('Plain <strong>text</strong> 14'));
  f.settings.canSave=false;f.click('Got it');
  assert.equal(f.state.paperCards[cards[1].id].stage,0);
  f.settings.canSave=true;f.click('Got it');f.click('Back to mistakes');
  assert.deepEqual(f.settings.report,[true,1]);
  assert.equal(f.find('Prompt 14'),undefined);
  assert.deepEqual({...f.state.paperCards[cards[1].id]},{day:30,stage:1,due:31});
  f.settings.day=31;
  await f.recall(0);f.click('Show answer');f.click('Got it');f.click('Back to mistakes');
  assert.deepEqual(f.settings.report,[false,0]);
  assert.deepEqual({...f.state.paperCards[cards[0].id]},{day:31,stage:1,due:32});
  assert.deepEqual(f.state.days,[20]);assert.deepEqual(f.state.goalCards,{20:151});
  const reads=f.settings.reads;
  f.mount(true);
  assert.equal(f.settings.reads,reads);
  assert.doesNotMatch(JSON.stringify(f.state),/Prompt|Topic|fixture/);
});

test('Mistakes never reveals withdrawn or unassigned cards and can recover after an unavailable read',async()=>{
  const f=fixture();
  f.state.paperCards={[cards[0].id]:{stage:0,day:28,due:29}};
  f.cloud.g12=false;f.mount(true);
  assert.equal(f.settings.reads,0);
  assert.deepEqual(f.settings.report,[false,0]);
  f.cloud.g12=true;f.settings.cards=null;f.mount(true);await tick();
  assert.deepEqual(f.settings.report,[true,0]);
  f.settings.cards=cards;await f.click('paper-shelf-retry');
  assert.deepEqual(f.settings.report,[true,1]);
  f.settings.cards=cards.slice(1);await f.recall(0);
  assert.equal(f.find('paper-shelf-dialog'),undefined);
  assert.equal(f.find('Prompt 13'),undefined);
  assert.deepEqual(f.settings.report,[false,0]);
  assert.equal(f.settings.saves,0);
  f.settings.cards=cards;f.visible(true);f.visible(false);await tick();
  assert.ok(f.find('Prompt 13'));
  const pending=f.recall(0);f.cloud.code='other';await pending;
  assert.equal(f.find('Prompt 13'),undefined);
  assert.equal(f.find('paper-shelf-dialog'),undefined);
});

test('topic choices follow only published cards, preserve a paused round and reset after withdrawal',async()=>{
  const f=fixture();
  const extra=[2,3].map(n=>({...cards[0],id:'p3-13-0'+n,topic:'13.2 · Files',front:'Files '+n}));
  f.settings.cards=[...cards,...extra];
  f.mount();await tick();f.click('paper-shelf-open');
  const chapter=f.find('paper-shelf-filter'),topics=f.find('paper-shelf-topics');
  assert.equal(topics.hidden,true);
  chapter.value='13';chapter.onchange();
  assert.equal(topics.hidden,false);
  assert.deepEqual(topics.children.map(o=>o.value),['','Topic 13','13.2 · Files']);
  topics.value=extra[0].topic;topics.onchange();
  assert.ok(f.find('Files 2'));
  assert.equal(f.settings.saves,0);
  f.click('Show answer');f.click('Again');
  f.find('paper-shelf-dialog').close();f.click('paper-shelf-open');
  assert.equal(f.find('paper-shelf-topics').value,extra[0].topic);
  assert.ok(f.find('Files 3'));
  f.find('paper-shelf-dialog').close();
  f.settings.cards=cards;f.visible(true);f.visible(false);await tick();
  f.click('paper-shelf-open');
  const next=f.find('paper-shelf-filter');
  next.value='13';next.onchange();
  assert.equal(f.find('paper-shelf-topics').hidden,true);
  assert.equal(f.find('13.2 · Files'),undefined);
  assert.ok(f.find('Prompt 13'));
  assert.deepEqual({...f.state.paperCards[extra[0].id]},{day:30,stage:0,due:31});
  assert.equal(f.settings.saves,1);
});

test('Mistakes and remounting keep the focused round and skip corrected Again retries without storage',async()=>{
  const f=fixture();
  const extra=[2,3,4,5].map(n=>({...cards[2],id:'p3-15-0'+n,topic:'15.2 Logic',front:'Logic '+n}));
  f.settings.cards=[...cards,...extra];
  f.mount();await tick();f.click('paper-shelf-open');
  const chapter=f.find('paper-shelf-filter'),topic=f.find('paper-shelf-topics');
  chapter.value='15';chapter.onchange();topic.value='15.2 Logic';topic.onchange();
  f.click('Show answer');f.click('Again');f.find('paper-shelf-dialog').close();
  f.stop();f.mount(true);await tick();await f.recall(0);
  f.click('Show answer');f.click('Got it');f.click('Back to mistakes');
  f.stop();f.mount();await tick();
  assert.ok(f.find('Paper 3 · 9 cards · Resume · 3 cards left'));
  f.click('paper-shelf-open');
  assert.equal(f.find('paper-shelf-filter').value,'15');
  assert.equal(f.find('paper-shelf-topics').value,'15.2 Logic');
  for(let i=3;i<=5;i++){
    assert.ok(f.find('Logic '+i));
    f.click('Show answer');f.click('Got it');
  }
  assert.ok(f.find('Round complete'));
  assert.equal(f.find('Retry 1 card'),undefined);
  assert.equal(f.state.paperCards[extra[0].id].stage,1);
  assert.equal(f.settings.saves,5);
});

test('same-tab reload resolves the next card by published ID and never saves study text or changes the profile',async()=>{
  const tab=new Map(),f=fixture(tab);
  f.mount();await tick();f.click('paper-shelf-open');
  f.click('Show answer');f.click('Again');f.click('Show answer');f.emit('pagehide');
  assert.equal(tab.size,1);
  assert.doesNotMatch(JSON.stringify([...tab]),/fixture|Prompt|Topic|Plain|Jiachen|stage|Again/);
  const next=fixture(tab);
  Object.assign(next.state,JSON.parse(JSON.stringify(f.state)));
  next.settings.cards=cards.slice().reverse();
  next.mount();await tick();next.click('paper-shelf-open');
  assert.ok(next.find('Prompt 14')&&next.find('2 / 4'));
  assert.ok(next.find('Show answer'));
  assert.equal(next.settings.saves,0);
  for(let n=14;n<=16;n++){
    assert.ok(next.find('Prompt '+n));
    next.click('Show answer');next.click('Got it');
  }
  assert.ok(next.find('Retry 1 card'));
  assert.equal(tab.size,0);
  assert.equal(next.state.paperCards[cards[0].id].stage,0);
});

test('another account, a new day, withdrawn cards and unconfirmed progress never revive a cursor',async()=>{
  const tab=new Map(),f=fixture(tab);
  f.mount();await tick();f.click('paper-shelf-open');f.click('Show answer');f.click('Again');
  for(const kind of ['other','tomorrow','withdrawn','missing','malformed']){
    const copy=new Map(tab),fresh=fixture(copy);
    if(kind!=='missing')Object.assign(fresh.state,JSON.parse(JSON.stringify(f.state)));
    if(kind==='other')fresh.cloud.code='someone-else';
    if(kind==='tomorrow')fresh.settings.day++;
    if(kind==='withdrawn')fresh.settings.cards=cards.slice(2);
    if(kind==='malformed')copy.set([...copy.keys()][0],'{');
    fresh.mount();await tick();
    assert.equal(copy.size,0,kind);
    fresh.click('paper-shelf-open');
    assert.equal(fresh.find('2 / 4'),undefined,kind);
    if(kind==='withdrawn')assert.ok(fresh.find('Prompt 15'));
    assert.equal(fresh.settings.saves,0);
  }
});

test('a late publication cannot change another mount, and sign-out or lost access clears the cursor',async()=>{
  for(const event of ['cs-session-ended','pagehide','lost-role']){
    const tab=new Map(),f=fixture(tab);
    let finish;
    const original=f.cloud.paperCards;
    f.cloud.paperCards=()=>new Promise(resolve=>{finish=resolve;});
    f.mount();f.cloud.code='replacement';f.cloud.paperCards=original;f.mount();
    await tick();f.click('paper-shelf-open');
    f.click('Show answer');f.click('Again');
    const snapshot=[...tab];
    finish({cards:[]});await tick();
    assert.deepEqual([...tab],snapshot);
    assert.ok(f.find('2 / 4'));
    if(event==='lost-role'){
      f.cloud.g12=false;f.click('Show answer');
    }else{
      f.cloud.code=null;
      f.emit(event,{role:'student'});
    }
    assert.equal(tab.size,0);
    assert.equal(f.find('paper-shelf-dialog'),undefined);
    assert.equal(f.settings.saves,1);
  }
});
