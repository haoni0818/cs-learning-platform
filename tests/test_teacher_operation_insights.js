'use strict';
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const path=require('node:path');
const test=require('node:test');
const vm=require('node:vm');

const read='9618_w23_12_q3',write='9618_w25_11_q1';
const units='9618_s24_13_q1',otherUnits='9618_s22_11_q1',hex='9618_w22_13_q9';
const maxima={[read]:6,[write]:7,[units]:9,[otherUnits]:5,[hex]:4};
function submission(gaps,version=1){
  const items={},answers={};
  for(const [id,max] of Object.entries(maxima)){
    answers[id]='synthetic answer';
    items[id]=Object.hasOwn(gaps,id)?{mark:max-1,skill:gaps[id],comment:'private note'}:{mark:max};
  }
  return {version,answers,feedback:{version,items}};
}
function fixture(){
  const ctx=vm.createContext({window:{}});
  for(const name of ['recall','paper-focus','teacher-insights']){
    vm.runInContext(readFileSync(path.join(__dirname,'../deploy/vercel',name+'.js'),'utf8'),ctx);
  }
  const host={children:[],replaceChildren(){this.children=[];}};
  function add(parent,tag,textContent){
    const node={tag,textContent,children:[],setAttribute(k,v){this[k]=v;}};
    parent.children.push(node);
    return node;
  }
  const {render}=ctx.createPaperInsights({host,cloud:{paperMaxima:maxima},add});
  const summary=()=>host.children[0].children[1].textContent;
  const body=()=>host.children[1].children;
  const links=()=>body().find(node=>node.className==='paper-skills')?.children??[];
  const review=rows=>ctx.paperClassReview(rows,maxima);
  return {render,review,summary,body,links,window:ctx.window};
}

test('both BCD directions count separately, with one skill total and task-specific projection links',()=>{
  const {render,review,summary,body,links,window}=fixture();
  const rows=new Map([
    ['synthetic-A',[submission({[read]:3,[write]:3})]],
    ['synthetic-B',[submission({[read]:3})]]
  ]);
  const report=review(rows);
  assert.deepEqual(Array.from(report.skills,t=>[t.id,t.count]),[[3,2]]);
  assert.deepEqual(Array.from(report.operations,t=>[t.id,t.source,t.count]),[[3,16,2],[3,20,1]]);
  render(rows);
  assert.equal(summary(),'BCD · 2 learners');
  assert(body().some(n=>n.textContent?.includes('once per task')));
  assert.deepEqual(links().map(n=>[n.textContent,n.href,n.children[0].textContent]),[
    ['BCD to denary','./?v=99#skill/3/16','2 ↗'],
    ['Denary to 12-bit BCD','./?v=99#skill/3/20','1 ↗']
  ]);
  assert.doesNotMatch(JSON.stringify(links()),/synthetic|private note|9618_/);
  const bank={items:Array.from({length:window.GuestRecall.size(3)},(_,i)=>({i}))};
  for(const [i,link] of links().entries()){
    assert.equal(link.target,'_blank');
    assert.equal(link.rel,'noopener noreferrer');
    assert(link['aria-label'].includes(link.textContent));
    const source=Number(link.href.split('/').at(-1));
    const task=window.PaperFocus.projectedSkill(3,source,bank);
    assert.equal(task.name,link.textContent);
    assert(task.items.length>0);
    assert(task.items.every(item=>window.PaperFocus.matches(i?write:read,3,item.i)));
  }
});

test('repeat questions count once per task, with the three most common tasks above the fold',()=>{
  const {render,review,summary,body,links}=fixture();
  const rows=new Map([
    ['synthetic-A',[submission({[read]:3,[write]:3,[units]:0,[otherUnits]:0,[hex]:2})]],
    ['synthetic-B',[submission({[units]:0,[hex]:2,[read]:3})]],
    ['synthetic-C',[submission({[units]:0})]]
  ]);
  const report=review(rows);
  assert.deepEqual(Array.from(report.skills,t=>[t.id,t.count]),[[0,3],[2,2],[3,2]]);
  assert.deepEqual(Array.from(report.operations,t=>[t.id,t.source,t.count]),
    [[0,0,3],[2,0,2],[3,16,2],[3,20,1]]);
  render(rows);
  assert.equal(summary(),'Storage units · 3 learners');
  assert.deepEqual(links().map(n=>n.href),['./?v=99#skill/0','./?v=99#skill/2','./?v=99#skill/3/16']);
  const more=body().find(node=>node.tag==='details');
  assert(!more.open);
  assert.equal(more.children[0].textContent,'More tasks · 1');
  assert.deepEqual(more.children[1].children.map(n=>n.href),['./?v=99#skill/3/20']);
});

test('only the latest return contributes to practice, including pending or invalid replacements',()=>{
  const {render,review,links}=fixture();
  const versions=[submission({[read]:3})],rows=new Map([['synthetic-A',versions]]);
  render(rows);
  assert.equal(links()[0].href,'./?v=99#skill/3/16');
  const updated=submission({[write]:3},2);
  versions.push({version:2,answers:updated.answers});
  render(rows);
  assert.equal(review(rows).pending,1);
  assert.equal(links().length,0);
  versions[1].feedback=versions[0].feedback;
  render(rows);
  assert.equal(review(rows).invalid,1);
  assert.equal(links().length,0);
  versions[1]=updated;
  render(rows);
  assert.equal(review(rows).compared,1);
  assert.deepEqual(links().map(n=>n.href),['./?v=99#skill/3/20']);
  versions.push(submission({},3));
  render(rows);
  assert.equal(links().length,0);
});

test('a generic teacher choice keeps the original link and stays separate from a known task',()=>{
  const {render,review,links}=fixture();
  const rows=new Map([['synthetic-A',[submission({[units]:0,[hex]:0,[otherUnits]:3})]]]);
  const report=review(rows);
  assert.deepEqual(Array.from(report.operations,t=>[t.id,t.source,t.count]),
    [[0,0,1],[0,undefined,1],[3,undefined,1]]);
  render(rows);
  assert.deepEqual(links().map(n=>[n.textContent,n.href]),[
    ['Binary and decimal prefixes','./?v=99#skill/0'],
    ['Storage units','./?v=99#skill/0'],
    ['BCD','./?v=99#skill/3']
  ]);
});
