'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const {readFileSync}=require('node:fs');
const load=(context,n)=>vm.runInNewContext(readFileSync(__dirname+'/../deploy/vercel/'+n+'.js','utf8'),context);
const plain=x=>JSON.parse(JSON.stringify(x));
const str=stringValue=>({stringValue}),num=n=>({integerValue:String(n)});
const now=Date.parse('2026-12-24T16:01:00Z'),today=Math.floor((now+28800000)/86400000);
const result=(n,value)=>({mapValue:{fields:{day:num(n),result:str(value)}}});
function fixture(){
  const calls=[],reply=[],window={};
  const context={window,URL,location:new URL('https://test.invalid/'),Date:class extends Date{static now(){return now;}},
    AbortController,setTimeout,clearTimeout,sessionStorage:{removeItem(){}},
    fetch:async(url,o)=>{
      let data;
      if(url.includes('signInWithPassword'))data={localId:'synthetic',idToken:'session'};
      else{
        assert.equal(o.headers.Authorization,'Bearer session');
        calls.push({url:new URL(url),body:o.body&&JSON.parse(o.body)});
        assert(reply.length);
        data=await reply.shift();
      }
      return {ok:true,status:200,json:async()=>data};
    }};
  for(const name of ['topic-catalog','recap-g11','recap-g12','review-sets','cloud'])load(context,name);
  const api=window.ClassCloud;
  async function login(role,course){
    const code='CS-'+'C'.repeat(8);
    reply.push({fields:{code:str(code),role:str(role),course:str(course)}});
    await api[role+'Login'](code,'synthetic');
    calls.length=0;
  }
  return {api,calls,reply,window,login};
}
test('The board labels and review IDs agree. The follow-up uses the current course, next day and one week.',()=>{
  const {window:w}=fixture(),e=w.ReviewSets;
  for(const [course,bank] of [['g11',w.RecapG11],['g12',w.RecapG12]]){
    assert.deepEqual(plain(w.TopicCatalog[course]),plain(bank.map(({id,name})=>({id,name}))));
  }
  const a={day:today,index:0,result:'first',step:1,missed:false};
  const s={topicRounds:{stack:a,array:{...a,step:2},learning:{...a,step:2},testing:{...a,result:'retry',missed:true,step:0}}};
  assert.equal(e.ready(s,today,'g11'),null);
  assert.deepEqual(plain(e.ready(s,today+1,'g11').item.topics),['testing','stack']);
  assert.equal(e.ready(s,today+6,'g12'),null);
  const due=e.ready(s,today+7,'g12');
  assert.deepEqual(plain(due.item.topics),['learning']);
  assert.equal(due.due,today+7);
  assert.match(due.name,/Paper 3.*Week/);
  assert.equal(e.status(s.topicRounds.array,today+7),'Week check');
  const items=e.questions([w.RecapG12[6]],s.topicRounds);
  const before=e.clean(s);
  assert(e.record(s,items,[{id:'learning',index:1,first:true,correct:true}],today+7,()=>true));
  assert.match(e.outcome(before,e.clean(s),items,today+7),/week later/);
  assert.equal(e.ready(s,today+8,'g12'),null);
});
test('Only the signed-in course, current-day topic and outcome fields can be sent',async()=>{
  const {api,calls,reply,login}=fixture();
  const row={id:'stack',result:'corrected',raw:'discarded',name:'discarded'};
  await assert.rejects(api.shareTopics(today,[row]));
  await login('student','g11');
  await assert.rejects(api.readTopicShares());
  for(const rows of [[],[row,row],[{...row,result:'bad'}],[{...row,id:'gates'}],[{...row,id:'__proto__'}],
    ['array','linked','stack','trace'].map(id=>({...row,id}))])await assert.rejects(api.shareTopics(today,rows));
  await assert.rejects(api.shareTopics(today-1,[row]));
  assert.equal(calls.length,0);
  reply.push({writeResults:[{updateTime:'OK'}]});
  await api.shareTopics(today,[row]);
  assert.deepEqual(calls[0].body,{writes:[{
    update:{name:'projects/__PUBLIC_PROJECT__/databases/(default)/documents/topicShares/synthetic',
      fields:{stack:result(today,'corrected')}},
    updateMask:{fieldPaths:['stack']}}]});
  reply.push({writeResults:[]});
  await assert.rejects(api.shareTopics(today,[row]));
});
test('a named share flags only the chosen topic and never sends an account code',async()=>{
  const {api,calls,reply,login}=fixture();
  await login('student','g11');
  for(const named of [true,false]){
    reply.push({writeResults:[{updateTime:'OK'}]});
    await api.shareTopics(today,[{id:'stack',result:'retry',code:'CS-AAAAAAAA'}],{named});
    const fields=calls.at(-1).body.writes[0].update.fields.stack.mapValue.fields;
    assert.deepEqual(Object.keys(fields).sort(),named?['day','named','result']:['day','result']);
    if(named)assert.deepEqual(fields.named,{booleanValue:true});
  }
});
test('named list excludes unflagged topics on the same account, stale dates and preview profiles',async()=>{
  const {api,reply,login}=fixture();
  await login('teacher','g11');
  const member=(uid,preview)=>({name:'members/'+uid,fields:{role:str('student'),code:str('CS-AAAAAAAA'),preview:{booleanValue:preview}}});
  const named=day=>({mapValue:{fields:{day:num(day),result:str('retry'),named:{booleanValue:true}}}});
  reply.push({documents:[member('one',false),member('demo',true)]},{documents:[
    {name:'topicShares/one',fields:{array:named(today),stack:result(today,'corrected'),queue:named(today-7)}},
    {name:'topicShares/demo',fields:{array:named(today)}}
  ]});
  const data=plain(await api.readTopicShares({classOnly:true,includeNamed:true}));
  assert.deepEqual(data.named,[{course:'g11',code:'CS-AAAAAAAA',id:'array',day:today,result:'retry'}]);
  assert.deepEqual(data.shares,[{course:'g11',topics:{array:{day:today,result:'retry'},stack:{day:today,result:'corrected'}}}]);
});

test('The teacher gets anonymous counts from recent valid shares, never a student profile',async()=>{
  const {api,calls,reply,login}=fixture();
  await login('teacher','g11');
  await assert.rejects(api.shareTopics(today,[{id:'array',result:'retry'}]));
  const member=(name,course)=>({name,fields:{role:str('student'),code:str('discarded'),...(course?{course:str(course)}:{})}});
  const old=result(today-7,'first'),ok=result(today-6,'first'),retry=result(today,'retry');
  reply.push({documents:[member('members/one'),member('members/two','g12'),member('members/other','g10')]},
    {documents:[{name:'topicShares/one',fields:{array:ok,gates:retry,queue:old,trace:result(today+1,'first')}},
      {name:'topicShares/one',fields:{array:retry}},{name:'topicShares/two',fields:{processor:retry,testing:ok,paging:result(today,'not-real')}},
      {name:'topicShares/not-enrolled',fields:{array:ok}},{name:'topicShares/other',fields:{array:ok}}]});
  assert.deepEqual(plain(await api.readTopicShares()),[
    {course:'g11',topics:{array:{day:today-6,result:'first'}}},
    {course:'g12',topics:{processor:{day:today,result:'retry'}}}
  ]);
  assert.deepEqual(calls.map(c=>c.url.pathname.split('/').pop()),['members','topicShares']);
  assert.deepEqual(calls[0].url.searchParams.getAll('mask.fieldPaths'),['role','course','preview']);
});
