'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const source=require('node:fs').readFileSync(require('node:path').join(
  __dirname,'../deploy/vercel/paper-card-teacher.js'),'utf8');

function fixture(){
  const element=tag=>({
    tag,children:[],classList:{toggle(){}},dataset:{},isConnected:true,
    setAttribute(key,value){this[key]=value;},
    append(el){el.parent=this;this.children.push(el);},
    remove(){this.parent.children=this.parent.children.filter(el=>el!==this);},
    replaceChildren(){this.children=[];},
    addEventListener(k,fn){this[k]=fn;},removeEventListener(k){delete this[k];},
    get options(){return this.children;},
    get selectedIndex(){return this.children.findIndex(c=>c.value===this.value);},
    get value(){return this._value??(tag==='select'?this.children[0]?.value:'');},
    set value(v){this._value=String(v);}
  });
  const host=element('details');
  const all=el=>el.children.flatMap(child=>[child,...all(child)]);
  const get=id=>all(host).find(n=>n.id==='pct-'+id);
  const cards=['13-01','13-02','13-03','13-04','14-01'].map(id=>({
    id:'p3-'+id,topic:'Sample',front:'Question '+id,back:'Example '+id
  }));
  const db={cards:cards.slice(0,1),stamp:'initial',calls:[],accept:true,conflict:false};
  const cloud={
    paperCards:async()=>db,
    async publishPaperCards(cards,stamp){
      if(db.conflict)throw Object.assign(Error(),{code:'conflict'});
      db.calls.push({cards,stamp});db.stamp='next';db.cards=cards;
      return db;
    }
  };
  const pack={
    async load(){return {cards};},
    restore(){return new Map([
      [cards[0].id,{decision:'skip',note:'Keep published until withdrawn'}],
      [cards[1].id,{decision:'accept',note:'Private note'}],
      [cards[2].id,{decision:'edit',note:'Needs work'}]
    ]);}
  };
  const window={ClassCloud:cloud,PaperCardPack:pack,confirm:()=>db.accept,
    addEventListener(){},removeEventListener(){}};
  const document={getElementById:()=>host,createElement:element};
  vm.runInNewContext(source,{window,document});
  const api=window.PaperCardTeacher;
  api.start();
  const wait=()=>new Promise(resolve=>setImmediate(resolve));
  const open=async()=>{host.open=true;host.toggle();await wait();};
  const load=async id=>{
    const input=get(id);
    input.files=[{size:2,text:async()=>'{}'}];
    await input.onchange();
  };
  return {get,open,load,cards,db,cloud,api,wait};
}

test('opening the pack, restoring review and accepting a filtered batch never publish by themselves',async()=>{
  const {get,open,load,cards,db}=fixture();
  await open();await load('pack');
  assert.equal(get('publish').parent.hidden,true);
  await load('review');
  assert.equal(get('diff').textContent,'Add 1 · Withdraw 0');
  get('chapter').value='13';get('chapter').oninput();
  assert.equal(get('batch').textContent,'Accept 1 pending');
  get('batch').onclick();
  assert.equal(get('diff').textContent,'Add 2 · Withdraw 0');
  db.accept=false;await get('publish').onclick();
  assert.equal(db.calls.length,0);
  db.accept=true;await get('publish').onclick();
  assert.deepEqual(JSON.parse(JSON.stringify(db.calls)),[
    {cards:[cards[0],cards[1],cards[3]],stamp:'initial'}
  ]);
  get('remove').onclick();await get('publish').onclick();
  assert.deepEqual(Array.from(db.cards,c=>c.id),[cards[1].id,cards[3].id]);
  get('remove-all').onclick();await get('publish').onclick();
  assert.equal(db.cards.length,0);
  assert.equal(get('publish').parent.hidden,true);
});

test('a stale publication cannot overwrite another session or re-add a withdrawn card',async()=>{
  const {get,open,load,cards,db}=fixture();
  await open();await load('pack');await load('review');
  await get('publish').onclick();
  db.conflict=true;
  db.cards=[cards[0],cards[4]];db.stamp='other';
  get('remove-all').onclick();await get('publish').onclick();
  assert.equal(get('publish').disabled,true);
  assert.match(get('status').textContent,/changed elsewhere/);
  await get('publish').onclick();
  assert.equal(db.calls.length,1);
  db.conflict=false;await get('reload').onclick();
  assert.equal(get('diff').textContent,'Add 0 · Withdraw 0');
  assert.equal(get('publish').parent.hidden,true);
});

test('signing out while reading leaves no cards, notes or late dashboard update',async()=>{
  const {get,open,cloud,api,wait}=fixture();
  let resolve;
  cloud.paperCards=()=>new Promise(done=>{resolve=done;});
  await open();
  api.stop();
  resolve({cards:[],stamp:null});await wait();
  assert.equal(get('status'),undefined);
  assert.equal(get('note'),undefined);
});

test('topic review narrows the chapter batch and does not publish other draft cards',async()=>{
  const {get,open,load,cards,db}=fixture();
  cards[1].topic=cards[2].topic='13.1 · Arrays';
  cards[3].topic='13.2 · Files';
  cards[4].topic='14.1 · Networks';
  await open();await load('pack');
  const chapter=get('chapter'),topic=get('topic');
  chapter.value='13';chapter.oninput();
  assert.deepEqual(topic.options.map(o=>o.value),['all','Sample','13.1 · Arrays','13.2 · Files']);
  topic.value='13.1 · Arrays';topic.oninput();
  assert.equal(get('batch').textContent,'Accept 2 pending');
  get('batch').onclick();
  assert.equal(db.calls.length,0);
  assert.equal(get('diff').textContent,'Add 2 · Withdraw 0');
  chapter.value='14';chapter.oninput();
  assert.equal(topic.value,'all');
  assert.deepEqual(topic.options.map(o=>o.value),['all','14.1 · Networks']);
  assert.equal(get('batch').textContent,'Accept 1 pending');
  await get('publish').onclick();
  assert.deepEqual(Array.from(db.cards,c=>c.id),cards.slice(0,3).map(c=>c.id));
});
