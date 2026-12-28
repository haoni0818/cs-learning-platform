'use strict';

// Synthetic tests for the Firebase Rules evaluator. Membership is a server
// read, never a value supplied by the student's client or a query parameter.
const root='/databases/(default)/documents/',time='2026-12-27T10:00:00Z';
const key='d'.repeat(32),tests=[];
const members={
  old:{role:'student'},junior:{role:'student',course:'g11',preview:false},
  senior:{role:'student',course:'g12'},teacher:{role:'teacher'},
  test11:{role:'student',course:'g11',preview:true},
  test12:{role:'student',course:'g12',preview:true}
};
const published='studioPublished/'+key,submission='studioSubmissions/'+key;
const mock=(name,path,value)=>({function:name,args:[{exactValue:root+path}],result:{value}});
const vote={question:key,stars:4,received:time};
const post={recipe:'2/0/1/0',wording:'Calculate the difference in bytes.',state:'pending',received:time};
const rating={activity:'daily',stars:4,comment:'Try a shorter example.',received:time};
function check(label,ok,uid,method,path,data,old,provider='password'){
  const auth=uid?{uid,token:{firebase:{sign_in_provider:provider}}}:null;
  const request={method,path:root+path,time,auth};
  if(data)request.resource={data};
  const mocks=[];
  if(uid){
    mocks.push(mock('exists','members/'+uid,!!members[uid]));
    if(members[uid])mocks.push(mock('get','members/'+uid,{data:members[uid]}));
  }
  if(path.startsWith('studioVotes/')&&data){
    mocks.push(mock('exists',published,true),mock('get',submission,{data:{owner:'author'}}));
  }
  const spec={request,expectation:ok?'ALLOW':'DENY',pathEncoding:'PLAIN',functionMocks:mocks};
  if(old)spec.resource={data:old};
  tests.push([label+' '+uid,spec]);
}
for(const uid of [...Object.keys(members),'unknown',null]){
  const realG11=uid==='old'||uid==='junior';
  const mayRead=realG11||uid==='test11'||uid==='teacher';
  const own={...post,owner:uid||'guest'};
  const votePath='studioVotes/'+(uid||'guest')+'_'+key;
  check('daily rating',realG11||uid==='senior',uid,'create','ratings/'+key,rating);
  check('rewrite',realG11,uid,'create',submission,own);
  check('new design',realG11,uid,'create',submission,{...own,recipe:'1/0/0/0/0',wording:''});
  check('vote',realG11,uid,'create',votePath,vote);
  check('revise vote',realG11,uid,'update',votePath,vote,{...vote,stars:3});
  check('read published question',mayRead,uid,'get',published,null,{recipe:post.recipe});
  check('read own submission',mayRead,uid,'get',submission,null,own);
  check('teacher ratings',uid==='teacher',uid,'get','ratings/'+key,null,rating);
}
check('guest rating',true,'guest','create','ratings/'+key,rating,null,'anonymous');
check('guest cannot spoof membership',false,'guest','create',submission,{...post,owner:'guest'},null,'anonymous');
check('a marked account stays excluded',false,'test11','create','ratings/'+key,rating,null,'anonymous');
check('student cannot change preview flag',false,'test11','update','members/test11',members.junior,members.test11);
check('teacher moderation',true,'teacher','list',submission,null,{...post,owner:'junior'});
module.exports=tests;
