'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const vm=require('node:vm'),{readFileSync}=require('node:fs');
const source=name=>readFileSync(__dirname+'/../web/school-ui/'+name+'.js','utf8');
const window={CSEnglish:{text:value=>value},CardStudio:{all:()=>[]}};
const document={createElement:tag=>({
  tag,ownerDocument:document,dataset:{},children:[],append(n){this.children.push(n);},
  setAttribute(){},before(){},contains:()=>false,querySelector:()=>null,replaceChildren(){this.children=[];}
})};
vm.runInNewContext(source('today-task'),{window});
const {plan,render}=window.TodayTask;
const reason=card=>card.children.find(n=>n.className==='tt-reason').textContent;
function completed(nextVerify){
  const result=plan({context:{allDone:true,nextVerify}});
  const card=render(document.createElement('main'),result,()=>{});
  assert.equal(result.primary,null);
  assert.equal(card.children.some(n=>n.tag==='button'),false);
  return reason(card);
}

test('the student card previews the first eligible future check after both goals',()=>{
  const guest=readFileSync(__dirname+'/../deploy/vercel/study.js','utf8');
  const fn=guest.match(/^  function nextReviewCheck\(today\)\{[\s\S]*?^  \}/m)[0];
  const day=Date.parse('2026-12-28T00:00:00Z')/86400000;
  const homework=[{id:'hw',due:day+10,status:'waiting'}];
  const rows=[{id:0,due:day,status:'waiting'},{id:1,due:day+2,status:'kept'},
    {id:2,due:day+1,status:'waiting'},{id:3,due:day+3,status:'waiting'},
    {id:4,due:day+7,status:'waiting'},{id:5,due:day-1,status:'due'}];
  const next=vm.runInNewContext(fn+'\nnextReviewCheck',{
    followRows:()=>homework,reviewRows:()=>rows,
    personalDue:(today,list)=>list.filter(row=>row.id!==2),
    skillFor:id=>({name:id==='hw'?'Homework Q1':'Conversion',items:id===3?[]:[{}]}),
    window:{PaperFocus:{variantLabel:(id,ref)=>id===4&&ref===0?'BCD':null}},
    state:{reviews:{4:{sourceItem:0}}}
  });
  assert.equal(completed(next(day)),'Next check on 4 Jan · BCD');
  rows.length=0;
  assert.equal(completed(next(day)),'Next check on 7 Jan · Homework Q1');
  homework.length=0;
  assert.equal(next(day),null);
  assert.match(guest,/nextVerify:daily\.allDone&&!list\.length\?nextReviewCheck\(today\):null/);
});

test('calendar dates and Shanghai day numbers agree across weeks and years',()=>{
  const epoch=iso=>Date.parse(iso+'T00:00:00Z')/86400000;
  for(const [day,due,when] of [
    ['2026-12-27','2026-12-28','tomorrow'],
    ['2026-12-28','2027-01-04','on 4 Jan'],
    ['2026-12-31','2027-01-01','tomorrow'],
    ['2028-02-28','2028-03-01','on 1 Mar']
  ]){
    const name='Binary conversion',expected='Next check '+when+' · '+name;
    assert.equal(completed({day,due,name}),expected);
    assert.equal(completed({day:epoch(day),due:epoch(due),name}),expected);
  }
});

test('missing, stale or malformed check data keeps the original state copy',()=>{
  const valid={name:'BCD',day:21000,due:21007};
  for(const nextVerify of [undefined,null,'BCD',{}, {...valid,name:'  '},{...valid,name:4},
    {...valid,day:-1},{...valid,day:null},{...valid,due:21000},{...valid,due:20999},
    {...valid,due:21007.5},{...valid,due:Infinity},{...valid,due:3000000},
    {...valid,due:'2027-02-01'},{...valid,day:'2027-02-28',due:'2027-02-29'},
    {...valid,day:'2027-02-30',due:'2027-03-12'},{...valid,day:'2027-02-01',due:'2027-2-4'},
    {...valid,day:'2026-12-30',due:'2027-01-02T00:00:00Z'}]){
    assert.equal(completed(nextVerify),'Check Homework for your submission status.');
  }
  const active=plan({context:{nextVerify:valid},candidates:[{kind:'daily',title:'Daily three',reason:'Continue'}]});
  assert.equal(reason(render(document.createElement('main'),active,()=>{})),'Continue');
  const old={state:'empty',nextVerify:'BCD'};
  assert.equal(reason(render(document.createElement('main'),old,()=>{})),'New work will appear here when it is scheduled.');
});

// Use the school's real focus label, day snapshot and candidate selection.
// Stop after rendering the main card, before mounting unrelated screens.
vm.runInNewContext(source('study-plan')
  .replace('    completedLinks(primary,gp);','    return todayPrimary;')
  .replace('  return {mount,activate,',`
    window.drawToday=(focus,day,dailyDay)=>{
      signature='';
      confirmedGoals=null;
      panel=view=queue=side=document.createElement('main');
      path={focus,items:[],waiting:[]};
      today={day:dailyDay||day,finished:true,completed:3};
      week={days:[{day,cards:1,daily:3}]};
      return drawBody();
    };
    return {mount,activate,`),{window,document,leaving:false});

test('school only announces a waiting question from the current snapshot',()=>{
  const focus={topic:'Stack',action:'wait',day:'2026-12-28',next_on:'2027-01-04',capacity:2,due:false};
  const school=(row,day=focus.day)=>window.drawToday(row,day);
  const pending=school(focus);
  assert.equal(pending.state,'done');
  assert.equal(reason(render(document.createElement('main'),pending,()=>{})),'Next check on 4 Jan · Stacks');
  assert.equal(school(focus,'2026-12-29').nextVerify,null);
  assert.equal(window.drawToday(focus,'2026-12-29',focus.day).nextVerify,null);
  assert.equal(school(null).nextVerify,null);
  for(const diff of [{action:'empty'},{action:'complete'},{action:'retry'},{action:'pending'},
    {action:'transfer'},{capacity:0},{available:0},{topic:null},{day:null},{due:true},
    {next_on:null},{next_on:'2026-12-28'},{next_on:'2026-12-26'},{next_on:'2027-02-30'}]){
    assert.equal(school({...focus,...diff}).nextVerify,null);
  }
});
