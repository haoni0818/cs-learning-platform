'use strict';

// Fixtures for the Rules evaluator. All identities, answers and reads are synthetic.
const suite=[],db='/databases/(default)/documents/',time='2026-12-25T09:00:00Z';
const root='paperPacks/ch1-week-01-original/';
const draft=uid=>root+'studentDrafts/'+uid;
const receipt=(uid,v)=>root+'handins/'+uid+'_'+v;
const ids=['9618_s24_13_q1','9618_w22_13_q9','9618_w23_12_q3','9618_s25_12_q2',
  '9618_s22_11_q1','9618_s23_12_q4','9618_s26_13_q6','9618_w25_11_q1'];
const junior={role:'student',course:'g11'};
const members={owner:junior,peer:junior,legacy:{role:'student'},senior:{role:'student',course:'g12'},
  teacher:{role:'teacher'},later:junior};
const roles={owner:'student',peer:'student',legacy:'student',teacher:'teacher',revoked:'student',
  senior:'student'}; // A mistaken pack invite cannot grant a G12 account draft access.
const answers=Object.fromEntries(ids.map((id,i)=>[id,i===0?'A first attempt.':'']));
const copy={version:1,current:ids[2],answers,updated:time};
const revised={...copy,answers:{...answers,[ids[7]]:'One more answer.'}};
const sent={version:1,uid:'owner',answers,submitted:Date.parse(time)-1000,received:time};
const mock=(name,path,value)=>({function:name,args:[{exactValue:db+path}],result:{value}});
function check(label,allow,uid,method,path,{data,old,mocks=[]}={}){
  const request={method,path:db+path,time,auth:uid?{uid,token:{}}:null};
  if(data)request.resource={data};
  const functionMocks=[...mocks];
  if(uid){
    const member='members/'+uid;
    functionMocks.push(mock('exists',member,!!members[uid]));
    if(members[uid])functionMocks.push(mock('get',member,{data:members[uid]}));
    functionMocks.push(mock('get',root+'internal/access',{data:{roles}}));
  }
  const spec={request,expectation:allow?'ALLOW':'DENY',pathEncoding:'PLAIN',functionMocks};
  if(old)spec.resource={data:old};
  suite.push([label,spec]);
}
function history(uid='owner',v=1,{prior=true,submitted=false,after=submitted}={}){
  const key=receipt(uid,v);
  return [mock('exists',key,submitted),mock('existsAfter',key,after),
    ...(v>1?[mock('exists',receipt(uid,v-1),prior)]:[])];
}
const mine=draft('owner');
for(const uid of ['owner','peer','legacy','teacher','senior','later','revoked',null]){
  const own=draft(uid||'guest'),allow=['owner','peer','legacy'].includes(uid);
  const mocks=history(uid);
  check(uid+' gets own',allow,uid,'get',own,{old:copy});
  check(uid+' lists',false,uid,'list',own,{old:copy});
  check(uid+' creates own',allow,uid,'create',own,{data:copy,mocks});
  check(uid+' updates own',allow,uid,'update',own,{old:copy,data:revised,mocks});
  check(uid+' removes own',allow,uid,'delete',own,{old:copy});
  if(uid==='owner')continue;
  check(uid+' gets another',false,uid,'get',mine,{old:copy});
  check(uid+' creates another',false,uid,'create',mine,{data:copy,mocks});
  check(uid+' updates another',false,uid,'update',mine,{old:copy,data:revised,mocks});
  check(uid+' removes another',false,uid,'delete',mine,{old:copy});
}
check('missing draft readable',true,'owner','get',mine);
check('different pack',false,'owner','get','paperPacks/other/studentDrafts/owner',{old:copy});
for(const v of [1,2,10]){
  const data={...copy,version:v},old={...revised,version:v};
  const mocks=history('owner',v);
  check('new draft '+v,true,'owner','create',mine,{data,mocks});
  check('edit draft '+v,true,'owner','update',mine,{data,old,mocks});
  for(const [label,status] of [['already submitted',{submitted:true}],['concurrent submission',{after:true}]]){
    const frozen=history('owner',v,status);
    check(label+' blocks stale create '+v,false,'owner','create',mine,{data,mocks:frozen});
    check(label+' blocks stale edit '+v,false,'owner','update',mine,{data,old,mocks:frozen});
  }
  for(const remaining of [false,true]){
    const submitMocks=[...mocks,mock('existsAfter',mine,remaining)];
    check('submit '+v+' with remaining draft '+remaining,!remaining,'owner','create',receipt('owner',v),
      {data:{...sent,version:v},mocks:submitMocks});
  }
}
check('device cannot advance existing draft',false,'owner','update',mine,
  {data:{...copy,version:2},old:copy,mocks:history('owner',2)});
check('missing prior receipt',false,'owner','create',mine,
  {data:{...copy,version:2},mocks:history('owner',2,{prior:false})});
check('maximum answer',true,'owner','create',mine,
  {data:{...copy,answers:{...answers,[ids[7]]:'a\n'.repeat(2000)}},mocks:history()});
for(const key of Object.keys(copy)){
  const data={...copy};
  delete data[key];
  check('missing '+key,false,'owner','create',mine,{data,mocks:history()});
}
for(const [label,patch] of Object.entries({
  previous:{version:0},over:{version:11},fraction:{version:1.5},string:{version:'1'},
  wrongId:{current:'other'},index:{current:3},wrongTime:{updated:'2026-12-25T08:00:00Z'},
  extraField:{uid:'owner'},oversize:{answers:{...answers,[ids[0]]:'x'.repeat(4001)}},
  control:{answers:{...answers,[ids[2]]:'\x00'}},blank:{answers:{...answers,[ids[0]]:' \n\u3000'}},
  incomplete:{answers:{[ids[0]]:'test'}},extraKey:{answers:{...answers,unknown:''}},
  badType:{answers:{...answers,[ids[5]]:false}}
}))check('invalid '+label,false,'owner','create',mine,{data:{...copy,...patch},mocks:history()});

module.exports=suite;
