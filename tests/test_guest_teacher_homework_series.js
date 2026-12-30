'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const fixture=require('./weekly_fixture');

function setup(extra=[]){
  const db=fixture([{uid:'test',code:'CS-EEEEEEEE',course:'g11',role:'student'},...extra]);
  db.docs.get('members/test').fields.preview={booleanValue:true};
  const a=db.members[0].code,b=db.members[1].code,c=db.members[2].code,preview=db.members[4].code;
  const root='classWeeks/g11/sheets',base=n=>root+'/2026-w'+n;
  const str=stringValue=>({stringValue}),num=n=>({integerValue:String(n)});
  const numbers=values=>({arrayValue:{values:values.map(num)}});
  const put=(name,fields)=>db.docs.set(name,{name,fields});
  for(let n=2;n<=10;n++)put(base(n),{year:num(2026),week:num(n),title:str('Task '+n),
    due:str(''),open:{booleanValue:n===10},maxima:numbers([2,4]),questions:str('private question')});
  function submit(index,n,marks){
    const uid=db.members[index].uid,key='/'+uid+'_'+n;
    const data={uid:str(uid),version:num(n)};
    put(base(10)+'/versions'+key,{...data,answers:str('private work')});
    if(marks)put(base(10)+'/returns'+key,{...data,marks:numbers(marks),comment:str('private comment')});
  }
  submit(0,2);submit(0,1,[2,4]);submit(1,1,[0,0]);submit(4,1,[2,4]);
  const documents='projects/test/databases/(default)/documents';
  const requested=[];
  function check(index,n,stage,outcome,q=0){
    const uid=db.members[index].uid;
    put(base(10)+'/checks/'+uid+'_'+n+'_'+stage,{
      uid:str(uid),version:num(n),stage:str(stage),question:num(q),outcome:str(outcome),focus:str('private focus')
    });
  }
  const context=vm.createContext({
    documents,
    async classRequest(actor,route,method,body){
      assert.equal(actor.role,'teacher');
      assert.equal(route,':batchGet');assert.equal(method,'POST');
      assert.deepEqual(Object.keys(body).sort(),['documents','mask']);
      assert.deepEqual([...body.mask.fieldPaths],['uid','version','stage','outcome','question']);
      return Array.from(body.documents,name=>{
        const key=name.slice(documents.length+1);
        requested.push(key);
        const doc=db.docs.get(key);
        if(!doc)return {missing:name};
        const fields=Object.fromEntries(body.mask.fieldPaths.map(k=>[k,doc.fields[k]]));
        return {found:{name,fields}};
      }).reverse();
    },
    window:{},account:db.members[3],id:d=>d.name.split('/').at(-1),classMember:()=>context.account,
    async list(_,target,mask){
      const expected={members:['role','course','code','preview'],sheets:['title','week','year','open','due','maxima'],
        versions:['uid','version'],returns:['uid','version','marks']}[target.split('/').at(-1)];
      assert.deepEqual([...mask],expected);
      return db.list(target);
    }
  });
  const w=context.window;
  for(const module of ['weekly','weekly-cloud','teacher-homework-series']){
    vm.runInContext(fs.readFileSync(path.join(__dirname,'../deploy/vercel/'+module+'.js'),'utf8'),context);
  }
  w.ClassCloud={weekly:context.weekly,paperMaxima:{one:52},includesTest:true};
  w.PaperTeacher={trend:()=>[{code:a,version:1,marks:{one:39}},{code:b,version:0,marks:null},
    {code:preview,version:1,marks:{one:52}}]};
  w.G12Week={items:[{id:'oop',marks:5}]};
  w.G12Teacher={trend:()=>[{code:c,version:2,marks:{oop:3}}]};
  return {db,a,b,c,preview,base,context,w,check,requested,submit,...w.TeacherHomeworkSeries};
}

test('shared gaps count only the latest graded versions, excluding test accounts and pending revisions',async()=>{
  const {db,a,b,c,preview,w,load,filter,submit}=setup();
  submit(4,1,[0,0]); // A preview account cannot turn a single miss into a shared gap.
  submit(2,1,[0,0]); // Another course must never affect this class.
  const read=async()=>load({course:'g11'});
  const initial=await read();
  assert.equal(initial.at(-1).gaps,undefined);
  const reads=db.log.length;
  submit(0,2,[2,1]);
  const complete=await read(),latest=complete.at(-1);
  assert.equal(db.log.length,2*reads);
  assert.equal(latest.graded,2);
  assert.deepEqual(JSON.parse(JSON.stringify(latest.gaps)),[{question:2,below:2,max:4}]);
  assert.doesNotMatch(JSON.stringify(latest.gaps),/CS-|private|marks|version|answers/);
  assert.ok(!JSON.stringify(latest).includes(c)&&!JSON.stringify(latest).includes(preview));
  for(const code of [a,b])assert.equal(filter(complete,code).at(-1).gaps,undefined);
  assert.equal((await load({course:'g12'}))[0].gaps,undefined);
  submit(1,2);
  const pending=(await read()).at(-1);
  assert.equal(pending.gaps,undefined);
  assert.equal(pending.graded,1);
  submit(1,2,[2,4]);
  assert.equal((await read()).at(-1).gaps.length,0);
  submit(1,3,[1,8]);
  const invalid=(await read()).at(-1);
  assert.equal(invalid.unavailable,true);
  assert.equal(invalid.gaps,undefined);
});

test('Week 1 follows question order, caps ties at two and uses the same non-preview roster',async()=>{
  const {a,b,preview,w,load}=setup();
  w.ClassCloud.paperMaxima={first:2,second:3,third:5,fourth:1};
  const marks={third:2,fourth:0,second:1,first:2};
  w.PaperTeacher.trend=()=>[{code:a,version:2,marks},
    {code:b,version:1,marks:{...marks,first:0}},
    {code:preview,version:1,marks:{...marks,first:0}}];
  const first=(await load({course:'g11'}))[0];
  assert.deepEqual(JSON.parse(JSON.stringify(first.gaps)),[{question:2,below:2,max:3},{question:3,below:2,max:5}]);
  assert.equal(first.graded,2);
});

test('shared gaps are ordered by distinct learners below full marks, with no blank mark treated as zero',async()=>{
  const {submit,load}=setup([{uid:'third',code:'CS-FFFFFFFF',course:'g11',role:'student'}]);
  submit(0,2,[0,3]);submit(5,1,[2,3]);
  const latest=async()=>(await load({course:'g11'})).at(-1);
  assert.deepEqual(JSON.parse(JSON.stringify((await latest()).gaps)),[{question:2,below:3,max:4},{question:1,below:2,max:2}]);
  submit(5,2,['',2]);
  const malformed=await latest();
  assert.equal(malformed.unavailable,true);
  assert.equal(malformed.gaps,undefined);
});

test('summary reads only the last eight weeks, excludes test accounts and counts the latest receipt once',async()=>{
  const {load,filter,db,a,b,c,preview,base}=setup();
  const rows=await load({course:'g11'});
  assert.deepEqual(Array.from(rows,r=>r.week),[1,3,4,5,6,7,8,9,10]);
  assert.ok(!db.log.some(p=>p.includes(base(2)+'/')));
  assert.ok(!JSON.stringify(rows).includes(preview));
  assert.doesNotMatch(JSON.stringify(rows),/private|example-g11/);
  const first=rows[0],last=rows.at(-1);
  assert.equal(first.participation,50);assert.equal(first.rate,75);
  assert.equal(last.participation,100);assert.equal(last.graded,1);
  assert.equal(last.rate,0);assert.equal(last.max,6);
  assert.equal(rows[1].participation,0);assert.equal(rows[1].rate,null);
  const reads=db.log.length;
  assert.equal(filter(rows,a).at(-1).rate,null);
  assert.equal(filter(rows,b).at(-1).rate,0);
  assert.equal(filter(rows,c).length,0);
  assert.equal(filter(rows,preview).length,0);
  assert.equal(db.log.length,reads);
  const senior=await load({course:'g12'});
  assert.equal(senior[0].rate,60);assert.equal(senior[0].expected,1);
});

test('an incomplete week is a gap, a sign-out or wrong role stops the read',async()=>{
  const {w,context,db,base,load}=setup();
  w.PaperTeacher.trend=()=>null;
  db.docs.get(base(9)).fields.maxima.arrayValue.values[0].integerValue='0';
  const rows=await load({course:'g11'});
  for(const i of [0,7]){
    assert.equal(rows[i].unavailable,true);assert.equal(rows[i].participation,null);
  }
  assert.equal(rows.at(-1).rate,0);
  const prior=context.list;
  context.list=(a,path,mask)=>{if(path.endsWith('/sheets'))throw Error();return prior(a,path,mask);};
  assert.equal((await load({course:'g12'})).at(-1).unavailable,true);
  const pending=load({course:'g11'});
  context.account=db.members[0];
  await assert.rejects(pending,/Signed out/);
  await assert.rejects(load({course:'g11'}),/Signed out/);
});

test('only the latest submission and its initial in-class check count towards an independent explanation',async()=>{
  const {load,filter,a,b,base,check,requested}=setup();
  check(0,1,'now','support');
  check(0,2,'now','shown',1);
  check(1,1,'now','support');
  check(1,1,'day2','shown');
  check(1,1,'day7','shown');
  check(4,1,'now','shown');
  const rows=await load({course:'g11'}),last=rows.at(-1);
  assert.deepEqual(requested.sort(),[base(10)+'/checks/example-g11_2_now',base(10)+'/checks/example-peer_1_now']);
  assert.deepEqual([last.checked,last.demonstrated,last.mastery],[2,1,50]);
  assert.deepEqual([last.byCode[a].demonstrated,last.byCode[b].demonstrated],[true,false]);
  assert.equal(last.graded,1);
  assert.equal(last.rate,0);
  const good=filter(rows,a).at(-1),support=filter(rows,b).at(-1);
  assert.deepEqual([good.checked,good.demonstrated,good.mastery,good.rate],[1,1,100,null]);
  assert.deepEqual([support.checked,support.demonstrated,support.mastery],[1,0,0]);
  assert.deepEqual([rows[0].checked,rows[0].mastery,rows[0].byCode[a].demonstrated],[0,null,null]);
  assert.doesNotMatch(JSON.stringify(rows),/private|example-g11|example-peer/);
  assert.equal(requested.length,2);
});

test('missing or unchecked observations leave no percentage. Invalid and failed checks preserve marks',async()=>{
  const {load,filter,a,b,check,context}=setup();
  check(0,1,'now','shown');
  check(1,1,'now','unchecked');
  const current=async()=>(await load({course:'g11'})).at(-1);
  const noChecks=await current();
  assert.deepEqual([noChecks.checked,noChecks.demonstrated,noChecks.mastery,noChecks.checksUnavailable],[0,0,null,false]);
  assert.equal(noChecks.byCode[a].demonstrated,null);
  assert.equal(noChecks.byCode[b].demonstrated,null);
  check(0,2,'now','shown');
  const observed=await current();
  assert.deepEqual([observed.checked,observed.mastery],[1,100]);
  assert.equal(filter([observed],b)[0].mastery,null);
  check(1,1,'now','support',2);
  const invalid=await current();
  assert.deepEqual([invalid.checksUnavailable,invalid.mastery,invalid.participation,invalid.rate],[true,null,100,0]);
  context.classRequest=async()=>{throw Error('offline');};
  const failed=await current();
  assert.deepEqual([failed.checksUnavailable,failed.mastery,failed.participation,failed.rate],[true,null,100,0]);
  assert.equal(failed.byCode[a].demonstrated,null);
  context.classRequest=async()=>[];
  assert.equal((await current()).checksUnavailable,true);
});
