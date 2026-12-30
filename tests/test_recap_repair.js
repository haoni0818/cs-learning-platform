'use strict';

const test=require('node:test'),assert=require('node:assert/strict');
const vm=require('node:vm'),{readFileSync}=require('node:fs');
const source=name=>readFileSync(__dirname+'/../deploy/vercel/'+name+'.js','utf8');

// Use the real recap, correction recorder and coach with two synthetic
// answers for the same prompt. A different variant is first in Mistakes.
function fixture(mode='daily',repair='mono_only',fixedCheck=false){
  let active,save=true;
  const all=(selector,root=body)=>root.children.flatMap(n=>[
    ...(n.tag===selector||selector.startsWith('.')&&n.className.split(' ').includes(selector.slice(1))?[n]:[]),...all(selector,n)]);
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
  if(mode==='mixed-review'){
    profile.chapter=3;
    Object.assign(window.GuestNetworks,{topics:Array(18),isProgramming:()=>false,
      choices(form,item,add){add(form,'input');return form;},read:form=>get('input',form).value});
  }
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
    else if(entryPoint==='extra'||entryPoint==='mixed-review'){
      const g12=entryPoint==='mixed-review';
      slot=g12?'review':'extra';
      fromGoalReview=g12;
      const ids=g12?[60,69,84]:[0,18,6],index=g12?2:12;
      if(g12){
        topics[17]={skills:[null,{name:'Scheduling',items:[{}, {}, {prompt:'Which policy uses a time slice?',
          format:'choice',options:['FCFS','Round robin'],answer:'Round robin'}]}]};
      }else topics[4].skills[2].items[13]={...item,prompt:'Another clip'};
      recall.remember(state,ids[1],index,false,4,undefined,42);
      // Q3 has no reference in this older saved round. Never guess a variant.
      session={ids,day:42,variants:{[ids[0]]:0,[ids[1]]:index},results:[true,false,false],optional:true};
      window.round=session;
      roundActions(app,ids.slice(1));
      window.openRecap=()=>app.querySelector('.end-retry').onclick();
    }
    else{
      slot='skills-4';
      session={ids:[18],variants:{18:12},day:42,results:[false],optional:entryPoint==='review'};
      topicResults(app,[18]);
      window.openRecap=()=>app.querySelector('.end-retry').onclick();
    }
  `),sandbox);
  const snapshot=()=>JSON.stringify({logs:profile.logs,days:profile.days,reviews:profile.reviews,wins:profile.skillWins,round:window.round});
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

test('mixed practice and optional review can fix an exact miss in place across both grades',()=>{
  for(const mode of ['extra','mixed-review']){
    const g12=mode==='mixed-review';
    const {get,all,submit,open,unchanged,profile}=fixture(mode);
    assert.equal(all('.end-retry').length,1);
    assert.equal(get('h2').textContent,'Practice · Q2');
    assert.equal(get('.recap-prompt').textContent,g12?'Which policy uses a time slice?':'Clip size?');
    submit(g12?'Round robin':'48');
    get('.recap-next-fix').onclick();
    assert.equal(get('b',get('.end-retry')).textContent,'Corrected ✓');
    assert.equal(get('.primary').textContent,g12?'Back to today':'Back to practice');
    const miss=profile.skillMisses[g12?69:18].find(m=>m.index===(g12?2:12));
    assert.equal(miss.corrected,true);
    assert.equal(miss.via,g12?4:5);
    if(!g12)assert.equal(profile.skillMisses[18].find(m=>m.index===13).corrected,false);
    open();
    assert.equal(get('form'),undefined);
    unchanged();
  }
});

test('a practice correction cannot open a solution for a pending check',()=>{
  const {get,all,profile,open,unchanged}=fixture('extra');
  get('dialog').close();
  profile.sessions['skills-4']={day:42,ids:[18],pos:0,item:12,results:[]};
  open();
  assert.equal(get('form'),undefined);
  assert.equal(get('.recap-solution'),undefined);
  assert.ok(all('button').some(b=>b.textContent==='Continue practice'));
  unchanged();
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
