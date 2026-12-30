'use strict';

const test=require('node:test'),assert=require('node:assert/strict');
const vm=require('node:vm'),{readFileSync}=require('node:fs');
const source=name=>readFileSync(__dirname+'/../deploy/vercel/'+name+'.js','utf8');

// Use the real recap, correction recorder and coach with two synthetic
// answers for the same prompt. A different variant is first in Mistakes.
function fixture(mode='daily',repair='mono_only',fixedCheck=false){
  let active,save=true;
  const all=(selector,root=body)=>root.children.flatMap(n=>[
    ...(n.tag===selector||n.className.split(' ').includes(selector.slice(1))?[n]:[]),...all(selector,n)]);
  const get=(selector,root)=>all(selector,root)[0];
  const node=tag=>({
    tag,children:[],className:'',dataset:{},setAttribute(){},showModal(){},close(){this.onclose();},
    append(n){this.children.push(n);n.parent=this;},
    after(n){n.remove();n.parent=this.parent;this.parent.children.splice(this.parent.children.indexOf(this)+1,0,n);},
    remove(){this.parent.children.splice(this.parent.children.indexOf(this),1);this.parent=null;},
    get isConnected(){return this===body||!!this.parent?.isConnected;},
    get classList(){return {add:cls=>{this.className+=' '+cls;}};},
    querySelector(s){return get(s,this);},querySelectorAll(s){return all(s,this);},
    focus(){active=this;},select(){},scrollIntoView(){},replaceChildren(){for(const n of [...this.children])n.remove();}
  });
  const body=node('body'),app=node('main');
  body.append(app);
  const document={createElement:node,body,querySelector:()=>app,querySelectorAll:()=>[],addEventListener(){}};
  const exercise=prompt=>({prompt,options:['A','B'],key:1,why:'Example',tip:prompt});
  const data={matches:{18:{12:{24:'mono_only',384:'audio_bits'},13:{6:'other'}}},
    guides:{mono_only:exercise('Channels'),audio_bits:exercise('Bytes'),other:exercise('Different variant')}};
  const window={addEventListener(){},LocalProfiles:{save:()=>save},WeekOne:{items:[]},
    GuestNetworks:{topics:[],links:[],inChapter:()=>true},PeerQuestion:{options:()=>[]},
    ChapterReview:{similar:()=>({})},SavedShelf:{controls:()=>({mount(){}})},
    RepairBits:Array(24).fill(exercise('General')),RepairMedia:[]};
  const profile={days:[42],sessions:{},logs:{42:[{id:0,index:0,correct:true,hintUsed:true},
    {id:18,index:12,correct:false},{id:1,index:0,correct:true}]},skillWins:{18:[1]},
    reviews:{18:{day:42,due:46,stage:0,lastItem:12,sourceItem:12}},
    skillMisses:{18:[{index:13,via:2,corrected:false,repair:'other'},{index:12,via:1,corrected:false,repair}]}};
  const item={prompt:'Clip size?',answer:'48',format:'denary',explanation:'Worked answer'};
  if(fixedCheck)item.check=exercise('Built in');
  const sandbox={window,document,profile,entryPoint:mode,item,history:{},location:{hash:'#today'}};
  for(const name of ['recall','repair','goal-recap']){
    vm.runInNewContext(source(name).replace('/*CHAPTER_ONE_COACHING*/null',JSON.stringify(data)),sandbox);
  }
  vm.runInNewContext(source('study').replace('  init();',`
    state=profile;
    terms=(host,text)=>{host.textContent=text;};
    topics=Array.from({length:6},()=>({skills:Array.from({length:4},()=>({name:'Example',items:Array(16).fill(item)}))}));
    if(entryPoint==='daily'||entryPoint==='answers'){
      window.openRecap=()=>openDay(42,entryPoint==='daily'?'fix':'daily',{fromResults:true});
    }
    else{
      slot='skills-4';
      session={ids:[18],variants:{18:12},day:42,results:[false],optional:entryPoint==='review'};
      topicResults(app,[18]);
      window.openRecap=()=>app.querySelector('.end-retry').onclick();
    }
  `),sandbox);
  const snapshot=()=>JSON.stringify({logs:profile.logs,days:profile.days,reviews:profile.reviews,wins:profile.skillWins});
  const before=snapshot();
  window.openRecap();
  return {get,all,profile,open:window.openRecap,active:()=>active,setSave:v=>{save=v;},
    submit(value){get('input').value=value;get('form').onsubmit({preventDefault(){}});},
    unchanged:()=>assert.equal(snapshot(),before)};
}

test('Daily updates the exact quick check only for a saved change of mistake',()=>{
  const {get,all,profile,submit,active,setSave,unchanged}=fixture();
  const solution=get('.recap-solution'),first=get('.repair-step');
  assert.equal(solution.open,false);
  assert.equal(get('.repair-prompt',solution).textContent,'Channels');
  solution.open=first.open=true;
  get('.repair-option').onclick();
  submit('24');
  assert.equal(get('.repair-step'),first);
  assert.equal(get('summary',first).textContent,'Quick check complete');
  setSave(false);
  submit('384');
  assert.equal(get('.repair-step'),first);
  assert.equal(profile.skillMisses[18].find(m=>m.index===12).repair,'mono_only');
  setSave(true);
  submit('384');
  assert.equal(get('.repair-prompt').textContent,'Bytes');
  assert.equal(get('.repair-step').open,true);
  assert.equal(active(),get('input'));
  submit('17');
  assert.equal(get('.repair-prompt').textContent,'General');
  submit('384');
  submit('48');
  assert.equal(all('.repair-step').length,1);
  assert.equal(get('.repair-prompt').textContent,'Bytes');
  assert.equal(active(),get('.recap-next-fix'));
  assert.equal(get('.recap-caption').children[1].textContent,'Original score · 2 / 3');
  assert.deepEqual(JSON.parse(JSON.stringify(profile.skillMisses[18].find(m=>m.index===12))),
    {index:12,corrected:true,via:1,repair:'audio_bits'});
  unchanged();
});

test('the full Daily recap keeps coaching inside the missed solution, including after correction',()=>{
  const {get,all,submit,active,open,unchanged}=fixture('answers');
  const rows=all('.recap-row');
  assert.equal(rows.length,3);
  assert.equal(get('.was-right',rows[0]).textContent,'With hint');
  assert.equal(all('.repair-step').length,1);
  assert.equal(get('.recap-solution',rows[1]).open,false);
  assert.equal(get('.repair-prompt',rows[1]).textContent,'Channels');
  submit('384');
  submit('48');
  assert.equal(active(),get('.recap-result'));
  get('dialog').close();
  open();
  assert.equal(get('form'),undefined);
  assert.equal(all('.repair-step').length,1);
  assert.equal(get('.repair-prompt').textContent,'Bytes');
  unchanged();
});

test('practice and optional review retain the last saved guide on a corrected original',()=>{
  for(const mode of ['practice','review']){
    const {get,all,submit,open,unchanged}=fixture(mode);
    assert.equal(get('.repair-prompt').textContent,'Channels');
    submit('384');
    submit('48');
    get('.recap-next-fix').onclick();
    open();
    assert.equal(get('form'),undefined);
    assert.equal(get('.recap-caption'),undefined);
    assert.equal(all('.repair-step').length,1);
    assert.equal(get('.repair-prompt').textContent,'Bytes');
    unchanged();
  }
});

test('foreign codes fall back safely and item-specific checks retain precedence',()=>{
  const fallback=fixture('daily','other');
  assert.equal(fallback.get('.repair-prompt').textContent,'General');
  const builtIn=fixture('practice','mono_only',true);
  const previous=builtIn.get('.repair-step');
  builtIn.submit('384');
  assert.equal(builtIn.get('.repair-step'),previous);
  assert.equal(builtIn.get('.repair-prompt').textContent,'Built in');
});
