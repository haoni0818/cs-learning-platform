'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm');
const source=require('node:fs').readFileSync(require('node:path').join(__dirname,'../web/school-ui/daily.js'),'utf8');

async function fixture(){
  class Element {
    children=[];
    append(node){this.children.push(node);}
    prepend(node){this.children.unshift(node);}
    all(){return [this,...this.children.flatMap(child=>child.all())];}
    replaceChildren(){
      if(this.all().includes(document.activeElement))document.activeElement=null;
      this.children=[];
    }
    focus(){document.activeElement=this;}
    contains(node){return this.all().includes(node);}
    querySelector(){return null;}
    setAttribute(){}
  }
  const document={createElement:()=>new Element(),addEventListener(){}};
  const host=new Element(),reports=[],requests=[];
  const window={StudyPlan:{topicName:t=>t,daily:data=>reports.push(data?.completed??null)}};
  const api=async()=>requests.length?requests.shift()():{
    day:'2026-12-31',completed:3,finished:true,
    steps:['Arrays','Files','Records'].map(topic=>({topic,status:'passed'}))
  };
  vm.runInNewContext(source,{window,document,api,role:'student',leaving:false,setTimeout(){},clearTimeout(){}});
  window.Daily.mount(host);
  await new Promise(resolve=>setImmediate(resolve));
  const find=cls=>host.all().find(node=>node.className===cls);
  assert.equal(find('dy-go').textContent,'See results');
  return {document,find,reports,requests,refresh:window.Daily.refresh};
}

test('a brief outage keeps the completed card and study plan',async()=>{
  const {find,reports,requests,refresh}=await fixture();
  requests.push(()=>{throw Error('offline');});
  await refresh();
  // Patrol 2026-12-31 04:55: a transient background failure no longer
  // blanks the rendered card or reports null to the study plan.
  assert.equal(find('dy-ghost'),undefined);
  assert.deepEqual(reports,[3]);
  assert.equal(find('dy-xp').textContent,'3 / 3');
  assert.equal(find('dy-go').textContent,'See results');
  await refresh();
  assert.deepEqual(reports,[3]);
  assert.equal(find('dy-go').textContent,'See results');
});

test('unchanged Daily refreshes retain focus even after an older request fails late',async()=>{
  const {document,find,reports,requests,refresh}=await fixture();
  const results=find('dy-go');
  results.focus();
  let reject;
  requests.push(()=>new Promise((_,fail)=>{reject=fail;}));
  const stale=refresh();
  await refresh();
  assert.equal(document.activeElement,results);
  reject(Error('late failure'));
  await stale;
  await refresh();
  assert.deepEqual(reports,[3]);
  assert.equal(find('dy-go'),results);
  assert.equal(document.activeElement,results);
});
