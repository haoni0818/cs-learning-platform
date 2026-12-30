'use strict';
const assert=require('node:assert/strict'),test=require('node:test'),vm=require('node:vm');
const source=require('node:fs').readFileSync(require('node:path').join(__dirname,'../web/school-ui/daily-history.js'),'utf8');
const today='2026-12-30';
const done={day:today,attempted:3,completed:3,finished:true};
const item={step_index:1,round:2,attempts:1,status:'passed',topic:'Arrays',label:'Arrays',prompt:'Read a value.',locked:true};

// Exercise the dialog with local receipts and no browser or network dependencies.
async function open(data){
  class Element {
    children=[];dataset={};
    append(...nodes){this.children.push(...nodes);}
    replaceChildren(){this.children=[];}
    get firstElementChild(){return this.children[0];}
    setAttribute(name,value){this[name]=value;}
    contains(){return false;}
    showModal(){this.open=true;}
    querySelector(selector){
      for(const child of this.children){
        if('.'+child.className===selector||selector==='[aria-pressed=true]'&&child['aria-pressed']==='true')return child;
        const nested=child.querySelector(selector);
        if(nested)return nested;
      }
    }
  }
  const body=new Element(),window={StudyPlan:{topicName:t=>t}};
  vm.runInNewContext(source,{window,role:'student',leaving:false,document:{body,createElement:()=>new Element()},
    ResizeObserver:class{observe(){}},api:async()=>({today,selected:today,days:[done],items:[],...data})});
  window.DailyHistory.open(today);
  await new Promise(resolve=>setImmediate(resolve));
  const find=cls=>body.querySelector('.dh-'+cls);
  assert.equal(find('body').querySelector('.dh-empty')?.role==='alert',false);
  return find;
}

test('a completed archived day shows the original result with no unreachable actions',async()=>{
  const find=await open({});
  assert.match(find('day')['aria-label'],/3 of 3 passed/);
  assert.equal(find('count').children[1].textContent,'3 of 3 passed');
  assert.match(find('empty').textContent,/no longer available/i);
  for(const cls of ['main','step','earlier'])assert.ok(!find(cls));
});

test('a mixed day preserves the available step, original numbering and earlier versions',async()=>{
  const find=await open({items:[item],earlier:[{step_index:1,before_round:2,remaining:1}]});
  assert.match(find('locked').textContent,/some questions.*no longer available/i);
  assert.equal(find('step').open,true);
  assert.equal(find('number').textContent,2);
  assert.equal(find('earlier').textContent,'Earlier versions · 1');
  assert.equal(find('count').children[1].textContent,'3 of 3 passed');
});

test('a date without answers, a first visit and a live day keep their original actions',async()=>{
  const missing=await open({selected:'2026-12-29'});
  assert.match(missing('empty').textContent,/No answers on this date/);
  assert.ok(!missing('main'));
  const fresh=await open({days:[]});
  assert.equal(fresh('main').textContent,'Start daily three');
  const active=await open({days:[{day:today,attempted:1,completed:0,finished:false}],
    items:[{...item,status:'open',step_index:0,round:1}]});
  assert.match(active('locked').textContent,/Try this question again/);
  assert.equal(active('main').textContent,'Continue daily three');
});
