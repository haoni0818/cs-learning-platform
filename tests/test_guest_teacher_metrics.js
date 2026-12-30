'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const {readFileSync}=require('node:fs');
const js=name=>readFileSync(__dirname+'/../deploy/vercel/'+name+'.js','utf8');
const plain=value=>JSON.parse(JSON.stringify(value));
const now=Date.parse('2027-01-02T16:00:00Z');
const today=Date.parse('2027-01-03T00:00:00Z')/86400000;
class Clock extends Date { static now(){return now;} }
const window={};
for(const name of ['topic-catalog','teacher-metrics'])vm.runInNewContext(js(name),{window,Date:Clock});
const {summary}=window.TeacherMetrics;
const goals=[
  {code:'CS-CCCCCCCC',course:'g12',daily:true,card:true,dailyDay:today,cardDay:today},
  {code:'CS-BBBBBBBB',course:'g11',daily:false,card:false,dailyDay:today-4,cardDay:today-2},
  {code:'CS-AAAAAAAA',course:'g11',daily:true,card:false,dailyDay:today,cardDay:null},
  {code:'CS-DDDDDDDD',course:'g12',daily:false,card:false}
];
const shares=[
  {course:'g12',topics:{processor:{day:today-6,result:'first'}}},
  {course:'g11',topics:{queue:{day:today,result:'corrected'},array:{day:today-1,result:'first'}}},
  {course:'g11',topics:{queue:{day:today,result:'retry'},array:{day:today-7,result:'first'},
    stack:{day:today+1,result:'first'},gates:{day:today,result:'retry'},trace:{day:today,result:'unknown'}}}
];
test('steps appear only for an unfinished daily round today and never earn attendance',()=>{
  const steps={day:today,answered:2,total:3};
  const partial=summary({goals:[{...goals[3],steps}]});
  assert.equal(partial.rows[0].progress,'2 / 3');
  assert.equal(partial.daily,0);
  assert.equal(partial.any,0);
  for(const row of [{...goals[0],steps},{...goals[3],steps:{...steps,day:today-1}},
                    {...goals[3],steps:{...steps,answered:3}}])
    assert.equal(summary({goals:[row]}).rows[0].progress,undefined);
});
test('check-in counts are per learner and dates remain latest-only after Shanghai midnight',()=>{
  assert.equal(window.TeacherMetrics.today(),today);
  const all=summary({goals});
  assert.deepEqual([all.size,all.daily,all.card,all.both,all.any],[4,2,1,1,2]);
  assert.equal(all.rows[1].lastDay,today-2);
  assert.equal(all.rows[3].lastDay,null);
  const next=summary({goals,today:today+1,course:'g11'});
  assert.deepEqual([next.size,next.daily,next.any],[2,0,0]);
  assert.equal(next.rows[0].lastDay,today);
  assert.equal(next.trend,null);
  assert.throws(()=>summary({goals:[...goals,goals[0]]}));
  assert.throws(()=>summary({goals,course:'unknown'}));
});

test('anonymous shares count latest topic outcomes, preserving gaps and real zeros',()=>{
  const before=JSON.stringify([goals,shares]);
  const all=summary({goals,shares});
  assert.deepEqual([all.shared,all.topics.length,all.trend.length],[3,3,7]);
  assert.deepEqual(plain(all.trend[0]),{day:today-6,first:1,corrected:0,retry:0,total:1});
  const m=summary({goals,shares,course:'g11'});
  assert.deepEqual([m.shared,m.topics.length,m.trend.length],[2,2,7]);
  assert.deepEqual(plain(m.trend[0]),{day:today-6,first:null,corrected:null,retry:null,total:null});
  assert.deepEqual(plain(m.trend[6]),{day:today,first:0,corrected:1,retry:1,total:2});
  assert.deepEqual(plain(m.topics[0]),{course:'g11',id:'queue',name:'Queues',first:0,corrected:1,retry:1,total:2});
  assert.equal(JSON.stringify([goals,shares]),before);
  const empty=summary({goals,shares:[]});
  assert.equal(empty.shared,0);
  assert.ok(empty.trend.every(row=>row.total===null));
});

test('the student filter never tries to attribute anonymous outcomes to a code',()=>{
  const anonymous=[{get course(){throw Error('anonymous report inspected');}}];
  const code=goals[1].code;
  const view=summary({goals,shares:anonymous,course:'g11',code});
  assert.deepEqual([view.size,view.roster.length,view.rows[0].code],[1,2,code]);
  assert.deepEqual([view.shared,view.topics,view.trend],[null,null,null]);
  assert.equal(summary({goals,shares:anonymous,course:'g12',code}).size,0);
  assert.throws(()=>summary({goals,code:'other'}));
});

test('optional report dates use only the existing masked requests and keep test accounts out',async()=>{
  const target={},calls=[];
  let stepsAvailable=false;
  const str=stringValue=>({stringValue}),num=n=>({integerValue:String(n)});
  const member=(name,code,preview=false)=>({name:'members/'+name,fields:{
    code:str(code),role:str('student'),preview:{booleanValue:preview}}});
  const fetch=async(url,options)=>{
    const response=data=>({ok:true,json:async()=>data});
    if(url.includes('signInWithPassword'))return response({localId:'fixture',idToken:'session'});
    if(url.split('?')[0].endsWith('/members/fixture'))return response({fields:{role:str('teacher'),code:str('CS-FFFFFFFF')}});
    const path=new URL(url);
    assert.equal(options.method,'GET');
    calls.push(path.pathname.split('/').at(-1));
    const fields=path.searchParams.getAll('mask.fieldPaths');
    if(calls.at(-1)==='members'){
      assert.deepEqual(fields,['role','course','code','preview']);
      return response({documents:[member('one',goals[2].code),member('two',goals[1].code),
        member('demo',goals[3].code,true)]});
    }
    if(calls.at(-1)==='dailySteps'){
      assert.deepEqual(fields,['day','answered','total']);
      if(!stepsAvailable)throw Error('Step feed unavailable');
      return response({documents:['one','two','demo'].map(id=>({name:'dailySteps/'+id,
        fields:{day:num(today),answered:num(2),total:num(3)}}))});
    }
    assert.equal(calls.at(-1),'dailyStatus');
    assert.deepEqual(fields,['daily','card']);
    return response({documents:[
      {name:'dailyStatus/one',fields:{daily:num(today),card:num(today-8)}},
      {name:'dailyStatus/two',fields:{daily:num(today+1)}},
      {name:'dailyStatus/demo',fields:{daily:num(today),card:num(today)}}]});
  };
  vm.runInNewContext(js('cloud'),{window:target,fetch,Date:Clock,URL,location:new URL('https://test.invalid/'),
    AbortController,setTimeout,clearTimeout,sessionStorage:{removeItem(){}}});
  const api=target.ClassCloud;
  await assert.rejects(api.readGoals({dates:true}));
  await api.teacherLogin('CS-FFFFFFFF','fixture');
  const old=plain(await api.readGoals());
  assert.deepEqual(old,[{code:goals[2].code,course:'g11',daily:true,card:false},
    {code:goals[1].code,course:'g11',daily:false,card:false}]);
  assert.deepEqual(plain(await api.readGoals({dates:true})),[
    {...old[0],dailyDay:today,cardDay:today-8},{...old[1],dailyDay:null,cardDay:null}]);
  assert.deepEqual(calls,['members','dailyStatus','members','dailyStatus']);
  const current=async()=>summary({goals:await api.readGoals({classOnly:true,dates:true,steps:true})});
  const outage=await current();
  assert.equal(outage.size,2);
  assert.equal(outage.daily,1);
  assert.equal(outage.rows[0].daily,true);
  assert.equal(outage.rows[0].progressUnavailable,undefined);
  assert.equal(outage.rows[1].progressUnavailable,true);
  stepsAvailable=true;
  const recovered=await current();
  assert.equal(recovered.rows[0].progress,undefined);
  assert.equal(recovered.rows[1].progress,'2 / 3');
  assert.equal(recovered.rows[1].progressUnavailable,undefined);
  assert.equal(recovered.daily,1);
});

test('class charts exclude test accounts even when the teacher has enabled test submissions',async()=>{
  const target={TopicCatalog:window.TopicCatalog};
  let rosterReads=0;
  const str=stringValue=>({stringValue}),num=n=>({integerValue:String(n)});
  const fetch=async url=>{
    if(new URL(url).pathname.endsWith('/members'))rosterReads++;
    const paths={
      members:{documents:['one','demo'].map((id,i)=>({name:'members/'+id,fields:{
        code:str(goals[i].code),role:str('student'),preview:{booleanValue:i===1}}}))},
      dailyStatus:{documents:[{name:'dailyStatus/demo',fields:{card:num(today)}}]},
      topicShares:{documents:[{name:'topicShares/demo',fields:{
        stack:{mapValue:{fields:{day:num(today),result:str('first')}}}}}]},
      handins:{documents:[{name:'handins/demo_1',fields:{uid:str('demo'),version:num(1)}}]},
      versions:{documents:[]},p3RoundChecks:{documents:[]},
      fixture:{fields:{role:str('teacher'),code:str('CS-FFFFFFFF')}}
    };
    const data=url.includes('signInWithPassword')?{localId:'fixture',idToken:'session'}:
      paths[new URL(url).pathname.split('/').at(-1)];
    assert.ok(data);
    return {ok:true,json:async()=>data};
  };
  vm.runInNewContext(js('cloud'),{window:target,fetch,Date:Clock,URL,location:new URL('https://test.invalid/?includeTest=1'),
    AbortController,setTimeout,clearTimeout,sessionStorage:{removeItem(){}}});
  const api=target.ClassCloud;
  await api.teacherLogin('CS-FFFFFFFF','fixture');
  assert.equal((await api.readGoals()).length,2);
  assert.equal((await api.readTopicShares()).length,1);
  assert.equal(rosterReads,2);
  const [regular,shares,all]=await Promise.all([api.readGoals({dates:true,classOnly:true}),
    api.readTopicShares({classOnly:true}),api.readGoals()]);
  assert.equal(rosterReads,4); // One enrolled roster plus the separately authorised preview-inclusive read.
  assert.equal(all.length,2);
  const m=summary({goals:regular,shares});
  assert.deepEqual([m.size,m.any,m.shared],[1,0,0]);
  const analytics=await api.readP3Insights();
  assert.deepEqual(plain(analytics.week),[{size:1,submitted:0},{size:0,submitted:0}]);
  assert.equal(rosterReads,5);
  assert.equal(api.includesTest,true);
});
