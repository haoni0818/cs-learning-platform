'use strict';
// Pure fixtures for the Firebase Rules evaluator. No authentication,
// Firestore requests, live member IDs or student work are used here.
const suite=[];
const A='sample-A', B='sample-B', T='sample-T', L='sample-L', G='sample-G', N='sample-N';
const members={
  [A]:{role:'student',course:'g12'},[B]:{role:'student',course:'g12'},
  [T]:{role:'teacher'},[L]:{role:'student'},[G]:{role:'student',course:'g11'},
};
const when='2026-12-25T10:00:00Z';
const db='/databases/(default)/documents/', root='g12Weeks/library/';
const draft=(u=A)=>root+'drafts/'+u;
const vers=(n=1,u=A)=>root+'versions/'+u+'_'+n;
const ret=(n=1,u=A)=>root+'feedback/'+u+'_'+n;
const answers={book:'class Example:\n    pass',log:'test',clauses:'3',rules:'example',trace:'1 2',program:'END'};
const marks={book:1,log:2,clauses:3,rules:4,trace:0,program:5};
const copy=(version=1,uid=A)=>({uid,version,received:when,answers});
const grade=(version=1,uid=A)=>({uid,version,received:when,marks,comment:'Check the last line.'});
const mock=(name,ref,value)=>({function:name,args:[{exactValue:db+ref}],result:{value}});
const get=(ref,data)=>mock('get',ref,{data});
const exists=(ref,bool)=>mock('exists',ref,bool);
const after=(ref,bool)=>mock('existsAfter',ref,bool);
function check(label,ok,uid,method,ref,{data,old,mocks=[]}={}) {
  const request={method,path:db+ref,time:when};
  request.auth=uid?{uid,token:{}}:null;
  if(data) request.resource={data};
  const spec={request,expectation:ok?'ALLOW':'DENY',pathEncoding:'PLAIN',functionMocks:[...mocks]};
  if(uid){
    spec.functionMocks.push(exists('members/'+uid,!!members[uid]));
    if(members[uid])spec.functionMocks.push(get('members/'+uid,members[uid]));
  }
  if(old)spec.resource={data:old};
  suite.push([label,spec]);
}

const draftMarks=root+'markingDrafts/'+A+'_1';
const part={...grade(),marks:{book:0,log:5},notes:{rules:'Look at the goal.'}};
const newest=[get(vers(),copy()),after(vers(2),false)];
const privateChecks=[...newest,after(ret(),false)];
const publication=[...newest,after(draftMarks,false)];
for(const [u,key] of [[A,'owner'],[B,'peer'],[G,'G11'],[L,'legacy'],[T,'teacher'],[N,'none'],[null,'guest']]){
  check(key+' reads learner draft',u===A,u,'get',draft(),{old:copy()});
  check(key+' reads saved marks',u===T,u,'get',draftMarks,{old:part});
  check(key+' lists saved marks',u===T,u,'list',draftMarks,{old:part});
  check(key+' creates private draft',u===T,u,'create',draftMarks,{data:part,mocks:privateChecks});
  check(key+' edits private draft',u===T,u,'update',draftMarks,{old:part,data:part,mocks:privateChecks});
  check(key+' deletes in final commit',u===T,u,'delete',draftMarks,{old:part,mocks:[after(ret(),true)]});
  check(key+' submits full feedback',u===T,u,'create',ret(),{data:grade(),mocks:publication});
  check(key+' reads published mark',u===T||u===A,u,'get',ret(),{old:grade()});
}
check('only comments OK',true,T,'update',draftMarks,{old:part,data:{...part,marks:{}},mocks:privateChecks});
check('all marks private until send',true,T,'update',draftMarks,{old:part,data:grade(),mocks:privateChecks});
check('feedback updates OK',true,T,'update',ret(),{old:grade(),data:grade(),mocks:publication});
check('incomplete return rejected',false,T,'create',ret(),{data:part,mocks:publication});
check('draft not consumed',false,T,'create',ret(),{data:grade(),mocks:[...newest,after(draftMarks,true)]});
check('draft deletion without return',false,T,'delete',draftMarks,{old:part,mocks:[after(ret(),false)]});
check('draft after return',false,T,'create',draftMarks,{data:part,mocks:[...newest,after(ret(),true)]});
for(const [label,bad] of Object.entries({wrongUid:{uid:B},wrongVersion:{version:2},futureTime:{received:'later'},unrelated:{code:'extra'},
  overflow:{marks:{trace:6}},decimal:{marks:{log:0.5}},negative:{marks:{log:-1}},string:{marks:{program:'2'}},
  badNote:{notes:{clauses:'x'.repeat(301)}},extraNote:{notes:{answer:'a'}},comment:{comment:'a'.repeat(1001)},extra:{marks:{other:4}}})){
  check('invalid '+label,false,T,'create',draftMarks,{data:{...part,...bad},mocks:privateChecks});
}
for(const [p,other] of [[draftMarks,ret()],[ret(),draftMarks]]){
  check('newer submission blocks '+p,false,T,'update',p,{data:grade(),old:grade(),mocks:[get(vers(),copy()),after(vers(2),true),after(other,false)]});
}

module.exports=suite;
if(require.main===module)process.stdout.write(JSON.stringify({testCases:suite.map(([,spec])=>spec)}));
