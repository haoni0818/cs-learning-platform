'use strict';

// Synthetic Firebase Rules evaluator fixtures. No reads of a class roster.
const db='/databases/(default)/documents/',tests=[];
const time='2026-12-24T16:00:00Z'; // First second of 25 December in Shanghai
const today=Math.floor((Date.parse(time)+28800000)/86400000);
const members={
  old:{role:'student'},junior:{role:'student',course:'g11'},senior:{role:'student',course:'g12'},
  other:{role:'student',course:'g10'},teacher:{role:'teacher'}
};
function test(label,ok,uid,method,path,data,old,when=time){
  const request={method,path:db+path,time:when,auth:uid?{uid,token:{}}:null};
  if(data)request.resource={data};
  const mock=(name,value)=>({function:name,args:[{exactValue:db+'members/'+uid}],result:{value}});
  const functionMocks=uid?[mock('exists',!!members[uid])]:[];
  if(members[uid])functionMocks.push(mock('get',{data:members[uid]}));
  const spec={request,expectation:ok?'ALLOW':'DENY',pathEncoding:'PLAIN',functionMocks};
  if(old)spec.resource={data:old};
  tests.push([label,spec]);
}
const path='topicShares/junior',first={day:today,result:'first'};
const corrected={day:today,result:'corrected'},retry={day:today,result:'retry'};
const prior={day:today-1,result:'first'};
for(const uid of ['old','junior','senior','other','teacher','unknown',null]){
  const own='topicShares/'+(uid||'guest');
  const eligible=['old','junior','senior'].includes(uid);
  const id=uid==='senior'?'gates':'array';
  test('new '+uid,eligible,uid,'create',own,{[id]:corrected});
  test('change '+uid,eligible,uid,'update',own,{[id]:first},{[id]:prior});
  test('read '+uid,uid==='teacher',uid,'get',path,null,{array:first});
  test('list '+uid,uid==='teacher',uid,'list',path,null,{array:first});
  test('delete '+uid,false,uid,'delete',own,null,{[id]:first});
}
test('no teacher profile read',false,'teacher','get','progress/junior');
test('no teacher profile list',false,'teacher','list','progress/junior');
test('wrong student',false,'junior','create','topicShares/old',{array:first});
test('wrong year',false,'junior','create',path,{processor:first});
test('wrong senior year',false,'senior','create','topicShares/senior',{array:first});
test('triple',true,'junior','create',path,{queue:retry,linked:first,testing:corrected});
test('named topic with explicit opt-in',true,'junior','create',path,{queue:{...retry,named:true}});
test('replace with class totals only',true,'junior','update',path,{queue:first},{queue:{...prior,named:true}});
test('reject text instead of consent',false,'junior','create',path,{queue:{...retry,named:'true'}});
test('reject supplied student code',false,'junior','create',path,{queue:{...retry,named:true,code:'CS-AAAAAAAA'}});
test('preserve earlier',true,'junior','update',path,{array:prior,trace:corrected},{array:prior});
test('repeated',true,'junior','update',path,{array:first},{array:first});
test('no dropped keys',false,'junior','update',path,{array:first},{array:prior,linked:first});
test('midnight',true,'junior','create',path,{trace:prior},null,'2026-12-24T15:59:59Z');
test('midnight next day',false,'junior','create',path,{trace:first},null,'2026-12-24T15:59:59Z');
test('bounded update',true,'senior','update','topicShares/senior',
  {gates:prior,processor:first,scheduling:prior,paging:prior,translation:prior,pathfinding:corrected,learning:prior,floating:retry},
  {gates:prior,processor:prior,scheduling:prior,paging:prior,translation:prior,learning:prior});
for(const [label,value] of Object.entries({
  empty:{},answer:{array:{...first,choice:1}},notes:{student:'unknown',array:retry},noDay:{queue:{result:'retry'}},
  mistyped:{stack:{day:String(today),result:'corrected'}},missing:{trace:{day:today}},blank:{testing:null},
  stale:{queue:prior},future:{parameters:{...retry,day:today+1}},invalid:{linked:{...first,result:'other'}},
  mixed:{stack:first,gates:first},many:{records:first,linked:first,queue:first,testing:first}
}))test('reject '+label,false,'junior','create',path,value);
module.exports=tests;
