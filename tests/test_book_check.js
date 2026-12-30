'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm');
const read=name=>require('node:fs').readFileSync(__dirname+'/../deploy/vercel/'+name+'.js','utf8');
const study=read('study');
function block(start,end){
  const i=study.indexOf(start),j=study.indexOf(end,i);
  assert.ok(i>=0&&j>i,start);
  return study.slice(i,j);
}
const launcher=block('  function bookCheck(','  function showMistakes(');
const resolveItem=block('    const bookPractice=','    const index=session.item;');
const show=study.slice(study.indexOf('  function show(){'));
const evaluate=block('    const bookRun=','    // Only today')+
  show.slice(show.indexOf('form.onsubmit=e=>{'),show.indexOf('if(!choice&&matchMedia'));
const id=4,today=20816;
function fixture(){
  const window={WeekOne:{items:[]}};
  for(const name of ['recall','chapter-review','clean-profile'])vm.runInNewContext(read(name),{window});
  const state={days:[],recent:{4:1},tries:{4:1},sessions:{},passed:{},
    skillMisses:{4:[{index:1,via:4,quickCheck:true,corrected:true,quickDay:20806}]}};
  const skill={items:[{prompt:'Fresh example'},{prompt:'Original question'}]};
  const topics=[{skills:[]},{skills:[skill]}];
  const context={window,topics,id,state,skill,recall:window.GuestRecall,currentSkill:()=>true,day:()=>today,
    slot:'single',pos:0,assessed:true,scheduled:false,topicRun:false,topicCheck:false,fromCheck:false,
    follow:false,peer:false,mixedPractice:false,code:undefined,save(){},today,
    start:key=>key,home:()=>false,returnToBook:()=>false,
    rebuildSession:(key,ids,title,scheduled,cards,optional,variants)=>{
      state.sessions[key]={day:context.day(),ids,pos:0,results:[],title,scheduled,cards,optional,variants};
    }};
  return {state,context,offer:()=>vm.runInNewContext(launcher+'\nbookCheck(id)',context),
    resolve:session=>vm.runInNewContext(resolveItem+'\nsession.item',{...context,session}),
    check:correct=>{
      const session=state.sessions.single,form={isConnected:true,remove(){}};
      let confirmed;
      vm.runInNewContext(evaluate,{...context,session,ids:session.ids,results:session.results,form,
        index:session.item,item:skill.items[session.item],choice:true,hint:{},networks:{read:()=>''},
        matches:()=>correct,coach:{match(){}},clearDraft:null,progress:{},sceneProgress(){},
        rememberScenes(){},feedback:(_,code,ok)=>{confirmed=ok;}});
      form.onsubmit({preventDefault(){}});
      return confirmed;
    }};
}

test('the corrected row checks one new example without a Daily mark or a new schedule',()=>{
  for(const [right,hint,passed] of [[true,false,true],[true,true,false],[false,false,false]]){
    const {context,state,offer,resolve,check}=fixture();
    const link=offer();
    assert.equal(link.label,'Check now');
    link.go();
    const round=state.sessions.single;
    assert.equal(resolve(round),0);
    round.hintUsed=hint;
    state.sessions.single=context.window.CleanProfile.copy(state).sessions.single;
    assert.equal(offer().label,'Continue check');
    assert.equal(offer().go(),'single');
    assert.equal(check(right),passed);
    assert.equal(state.skillMisses[id].find(m=>m.index===1).quickPassed,passed?today:undefined);
    assert.deepEqual(state.days,[]);
    assert.deepEqual(state.passed,{});
    assert.equal(state.reviews,undefined);
  }
});

test('early practice saves the last fresh question, even with a preselected example',()=>{
  const {context,offer,resolve,state}=fixture();
  context.day=()=>20806;
  assert.equal(offer(),undefined);
  for(const variants of [undefined,{4:0}]){
    assert.equal(resolve({optional:true,title:'Extra practice',variants}),1);
  }
  context.day=()=>today;
  const link=offer();
  state.sessions.daily={day:today,ids:[4],results:[],pos:0,item:0};
  assert.equal(offer(),undefined);
  assert.equal(link.go(),false);
  delete state.sessions.daily;
  context.currentSkill=()=>false;
  assert.equal(offer(),undefined);
  assert.equal(link.go(),false);
  assert.deepEqual(state.sessions,{});
});
