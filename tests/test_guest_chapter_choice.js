'use strict';

// Exercise the chapter picker with the real sync adapter and no remote data.
const test=require('node:test'),assert=require('node:assert/strict');
const vm=require('node:vm'),path=require('node:path'),fs=require('node:fs');
const read=name=>fs.readFileSync(path.join(__dirname,'../deploy/vercel',name+'.js'),'utf8');
const source=read('study');
const w={};
for(const name of ['as-hardware-bank','as-processor-bank'])vm.runInNewContext(read(name),{window:w});
vm.runInNewContext(read('networks').replace('/*NETWORK_TOPICS*/[]','Array.from({length:18},()=>({skills:[{},{},{}]}))'),{window:w});
const networks=w.GuestNetworks;
const openTab=source.match(/^  function openTab\(id\)\{[\s\S]*?^  \}/m)[0];
const choose=source.match(/^  function chooseChapter\(number\)\{[\s\S]*?^  \}/m)[0];
const route=source.match(/^  function route\(\)\{[\s\S]*?^  \}/m)[0];
const copy=state=>JSON.parse(JSON.stringify(state));
const fresh=()=>({days:[],cards:{},sessions:{},tries:{},passed:{}});

function picker(profiles,state,mode='skills',entry={}){
  const location={hash:entry.hash};
  const context=vm.createContext({profiles,state,mode,networks,persistent:true,
    save:()=>profiles.save(state),home(){},app:{querySelector(){}},
    topics:true,previewOnly:false,skillPath:()=>false,boardPath:()=>false,cases:{parse(){}},window:{},location,
    document:{querySelector(){},body:{classList:{toggle(){}}}},
    history:{state:entry.state,replaceState(data,title,hash){this.state=data;location.hash=hash;}}});
  vm.runInContext(choose+'\n'+route+'\n'+openTab,context);
  return context;
}
function reload(tab,profiles,state){
  const next=picker(profiles,state,'skills',{hash:tab.location.hash,state:tab.history.state});
  next.route();
  return next;
}
async function account(server,signedIn=true){
  const session=new Map(),login={};
  const window={
    ClassCloud:{
      code:'fixture',resume:()=>signedIn?'fixture':null,studentLogin:async()=>{},
      snapshot:async()=>copy(server.head),persist(){},logout(){},
      async commit(prior,payload){
        assert.equal(prior?.revision,server.head?.revision);
        server.writes++;
        return server.head={version:0,revision:server.writes,payload};
      }
    },
    CleanProfile:{copy},addEventListener(){},
    StudentLogin:{mount:opts=>Object.assign(login,opts),status(){}},
    ProfileImport:{choose:async({candidates})=>{login.offers=candidates;return candidates[0].id;}}
  };
  vm.runInNewContext(read('cloud-progress'),{window,URL,
    document:{addEventListener(){},querySelector:()=>({open:true})},
    location:{href:'https://example.invalid/',reload(){}},
    sessionStorage:{setItem:(k,v)=>session.set(k,v),getItem:k=>session.get(k)??null,removeItem:k=>session.delete(k)},
    setTimeout(){},clearTimeout(){}});
  const profiles=await window.CloudProgress.open({
    candidates:()=>[{id:'local',state:{...fresh(),cards:{2:true}},unchanged:()=>true}]
  },fresh);
  return {profiles,session,login};
}

test('chapter browsing on an empty account keeps first sign-in import available on another device',async()=>{
  const server={head:null,writes:0};
  const {profiles,session}=await account(server);
  const tab=picker(profiles,fresh());
  for(const [n,hash] of [[2,'#chapter-2'],[4,'#chapter-3'],[5,'#chapter-4'],[3,'#g12'],[1,'#chapter-1']]){
    tab.chooseChapter(n);
    assert.equal(tab.location.hash,hash);
    assert.equal(tab.state.chapter||1,n);
    assert.equal(reload(tab,profiles,fresh()).state.chapter||1,n);
    const cards=picker(profiles,tab.state);
    cards.openTab('cards');
    assert.equal(cards.location.hash,'#flashcards');
    assert.equal(reload(cards,profiles,fresh()).state.chapter||1,n);
    cards.openTab('skills');
    assert.equal(cards.location.hash,'#practice');
    assert.equal(reload(cards,profiles,fresh()).state.chapter||1,n);
    await profiles.flush();
    assert.equal(profiles.peek(),null);
    assert.equal(session.size,0);
    assert.equal(server.writes,0);
  }
  const second=await account(server,false);
  await second.login.login('fixture','synthetic');
  assert.equal(second.login.offers[0].id,'local');
});

test('extra rounds stay in the selected course and identify paused work from another course',()=>{
  for(const [chapter,label,first,last] of [[2,'Chapter 2',24,60],[3,'G12',60,96],[4,'Chapter 3',96,120],[5,'Chapter 4',120,144]]){
    const ids=networks.cycle({chapter},123,true);
    assert.equal(new Set(ids).size,(last-first)*3/4);
    assert.ok(ids.every(id=>id>=first&&id<last&&id%4!==3));
    assert.equal(networks.roundLabel(ids),label);
  }
  assert.equal(networks.roundLabel([2,3]),'Chapter 1');
  assert.equal(networks.roundLabel([86,96]),'Mixed topics');
});

test('a flashcard chapter survives reload and travels with the first real rating',async()=>{
  const server={head:null,writes:0};
  const {profiles}=await account(server);
  const first=picker(profiles,fresh(),'cards');
  first.chooseChapter(2);
  assert.equal(first.location.hash,'#flashcards');
  const tab=reload(first,profiles,fresh());
  assert.equal(tab.mode,'cards');
  assert.equal(tab.state.chapter,2);
  assert.equal(profiles.peek(),null);
  tab.state.cards[60]=false;
  tab.save();
  await profiles.flush();
  assert.equal(server.writes,1);
  const resumed=await account(server);
  const state=JSON.parse(resumed.profiles.read());
  assert.equal(state.chapter,2);
  const next=picker(resumed.profiles,state,'cards');
  next.chooseChapter(3);
  await resumed.profiles.flush();
  assert.equal(next.location.hash,'#flashcards');
  assert.deepEqual(JSON.parse(server.head.payload).cards,{60:false});
  assert.equal(JSON.parse(server.head.payload).chapter,3);
  assert.equal(reload(first,resumed.profiles,JSON.parse(server.head.payload)).state.chapter,3);
});

test('local chapter choices stay local and never inspect cloud progress',()=>{
  let saved;
  const tab=picker({save:s=>{saved=copy(s);},peek(){throw Error('Not a cloud account');}},fresh());
  tab.chooseChapter(2);
  assert.equal(saved.chapter,2);
  assert.equal(tab.location.hash,'#today');
});
