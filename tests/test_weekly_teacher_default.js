'use strict';

const test=require('node:test'),assert=require('node:assert/strict');
const vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const read=name=>fs.readFileSync(path.join(__dirname,'../deploy/vercel/'+name+'.js'),'utf8');

// Exercise the real teacher form, validation and confirmation with an in-memory catalogue.
async function compose(weeks={},plan=null){
  const all=Object.entries(weeks).flatMap(([year,entries])=>entries.map(week=>({
    year:Number(year),week,title:'Example',questions:['Question'],maxima:[2],policy:'hints'
  })));
  const confirmations=[],published=[];
  function element(tag){
    return {tag,children:[],dataset:{},value:'',textContent:'',isConnected:true,
      append(child){this.children.push(child);},
      replaceChildren(){this.children=[];},
      setAttribute(key,value){this[key]=value;},
      querySelectorAll(tags){
        return this.children.flatMap(child=>[
          ...(tags.split(',').includes(child.tag)?[child]:[]),...child.querySelectorAll(tags)
        ]);
      }};
  }
  const host=element('div'),panel={open:true};
  const document={createElement:element,getElementById:id=>({'weekly-teacher':panel,'weekly-tools':host})[id]};
  const window={addEventListener(){},confirm(text){confirmations.push(text);return true;},
    WeeklyVariants:{examples:{units:'Convert bytes',image:'Count pixels'}},
    WeeklyBank:{topics:()=>[]},WeeklyCodeBank:{list:()=>[],get:()=>({prompt:'FIFO'})},
    G11Plan:{draft:()=>plan,source:()=>null},
    ClassCloud:{weekly:()=>({sheets:async()=>all,publish:async s=>published.push([s.year,s.week])})}};
  class Clock extends Date{static now(){return Date.UTC(2026,9,1);}}
  const ctx=vm.createContext({window,document,Date:Clock});
  for(const name of ['weekly','weekly-teacher'])vm.runInContext(read(name),ctx);
  window.WeeklyTeacher.start('g11',plan?{revision:'example',key:window.Weekly.key(plan)}:undefined);
  await new Promise(resolve=>setImmediate(resolve));
  const button=title=>host.querySelectorAll('button').find(n=>n.textContent===title);
  if(!plan)button('New assignment').onclick();
  const [year,week]=host.querySelectorAll('input');
  const change=(node,value)=>{node.value=String(value);node.oninput?.();node.onchange?.();};
  return {week,year,change,publish:button('Publish to G11'),confirmations,published,
    notice:()=>host.querySelectorAll('p').find(n=>n.role==='status').textContent};
}

test('defaults advance after the latest week, then use the first available gap if 53 is taken',async()=>{
  const {week,year,change,publish}=await compose({2026:[2,6],2027:[52],2028:[53,2,4]});
  assert.equal(week.value,'7');
  change(year,2027);assert.equal(week.value,'53');
  change(year,2028);assert.equal(week.value,'3');
  assert.equal(publish.disabled,false);
  change(year,2029);assert.equal(week.value,'2');
});

test('year changes keep explicit weeks and only publish the confirmed choice',async()=>{
  const {week,year,change,publish,notice,confirmations,published}=await compose({2026:[6],2027:[7],2028:[3]});
  change(week,7); // Explicitly choose even the same number as the automatic suggestion.
  change(year,2027);
  assert.equal(week.value,'7');
  assert.match(notice(),/already exists/);
  assert.equal(publish.disabled,true);
  assert.deepEqual(confirmations,[]);
  change(year,2028);
  assert.equal(week.value,'7');
  assert.equal(notice(),'');
  assert.equal(publish.disabled,false);
  publish.onclick();
  assert.match(confirmations[0],/Week 7 .*2028/);
  assert.deepEqual(published,[[2028,7]]);
});

test('a full year explains why publishing is unavailable and recovers when the year changes',async()=>{
  const {week,year,change,publish,notice}=await compose({2026:Array.from({length:52},(_,i)=>i+2),2027:[53]});
  assert.equal(week.value,'');
  assert.equal(publish.disabled,true);
  assert.match(notice(),/Choose another school year/);
  change(year,2027);
  assert.equal(week.value,'2');
  assert.equal(notice(),'');
  assert.equal(publish.disabled,false);
});

test('a revision plan keeps its specified week across year edits',async()=>{
  const plan={year:2027,week:12,title:'Plan',questions:['Review'],cards:['One\nTwo\nThree'],maxima:[2],due:''};
  const {week,year,change}=await compose({2027:[3]},plan);
  assert.equal(year.value,'2027');
  assert.equal(week.value,'12');
  change(year,2028);assert.equal(week.value,'12');
});
