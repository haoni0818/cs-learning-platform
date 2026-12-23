'use strict';

const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const vm=require('node:vm');
const source=readFileSync(join(__dirname,'../deploy/vercel/paper-card-shelf.js'),'utf8');
const tick=()=>new Promise(resolve=>setImmediate(resolve));
const cards=[13,14,15,16,17].map(n=>({id:'p3-'+n+'-01',topic:'Topic '+n,front:'Prompt '+n,
  back:'Plain <strong>text</strong> '+n+'\n\nExam note: Compare the examples.'}));

// Use the host's small DOM contract, with synthetic accounts and no network.
function fixture(){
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
  const window={ClassCloud:cloud};
  vm.runInNewContext(source,{window,document,Date:{now:()=>settings.clock},
    MutationObserver:class{observe(){} disconnect(){}}});
  function mount(){
    window.PaperCardShelf.mount(host,{add,button,state,today:()=>settings.day,
      save:()=>{settings.saves++;return settings.canSave;}});
  }
  function visible(hidden){
    document.hidden=hidden;
    listeners.get('visibilitychange')?.();
  }
  return {mount,find,click,visible,cloud,state,settings,stop:window.PaperCardShelf.stop};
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
