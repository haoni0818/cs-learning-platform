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
const both={daily:today,card:today},only={card:today},path='dailyStatus/junior';
for(const uid of ['old','junior','senior','teacher','other','unknown',null]){
  const own='dailyStatus/'+(uid||'guest');
  const eligible=['old','junior','senior'].includes(uid);
  test('create '+uid,eligible,uid,'create',own,only);
  test('change '+uid,eligible,uid,'update',own,both,only);
  test('read '+uid,uid==='teacher'||uid==='junior',uid,'get',path,null,both);
  test('list '+uid,uid==='teacher',uid,'list',path,null,both);
  test('delete '+uid,false,uid,'delete',path,null,both);
}
test('teacher cannot read practice',false,'teacher','get','progress/junior');
test('teacher cannot enumerate profiles',false,'teacher','list','progress/junior');
test('other student create',false,'senior','create',path,only);
test('other student edit',false,'senior','update',path,both,only);
test('report both at once',true,'junior','create',path,both);
test('daily first',true,'junior','create',path,{daily:today});
test('different goal days',true,'junior','update',path,{daily:today,card:today-4},{card:today-4});
test('preserve both',true,'junior','update',path,both,both);
test('drop other field',false,'junior','update',path,only,both);
test('backdate other goal',false,'junior','update',path,{daily:today-1,card:today},both);
test('before Shanghai midnight',true,'junior','create',path,{daily:today-1},null,'2026-12-24T15:59:59Z');
test('future local day',false,'junior','create',path,only,null,'2026-12-24T15:59:59Z');
for(const [key,data] of Object.entries({empty:{},zero:{...only,daily:0},old:{daily:today-1},
  mixed:{...only,daily:today-1},future:{card:today+1},fraction:{daily:today+0.25},nan:{daily:'wrong'},
  text:{daily:String(today)},boolean:{...only,daily:true},payload:{...only,answer:'anything'},
  stamp:{...both,received:time},profile:{...both,code:'sample'}})){
  test('reject '+key,false,'junior','create',path,data);
}
module.exports=tests;
