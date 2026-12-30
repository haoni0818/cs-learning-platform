'use strict';
const {readFileSync}=require('node:fs');
const vm=require('node:vm');
const assert=require('node:assert/strict');
const test=require('node:test');
const read=name=>readFileSync(__dirname+'/../deploy/vercel/'+name+'.js','utf8');
const window={};
for(const file of ['recall','paper-focus'])vm.runInNewContext(read(file),{window});
const {PaperFocus:plan,GuestRecall:recall}=window;
const study=read('study');
const route=study.slice(study.indexOf('  function openWarmup('),study.indexOf('  function openChallenge('));
const bank=id=>({name:'General',items:Array.from({length:id<24?recall.size(id):4},
  (_,index)=>({index,prompt:'Exercise '+index}))});

function open(hash){
  const context={window,location:{hash},document:{},app:{},reset:{},networks:{skills:[24,86]},
    skillFor:bank,clear(){},add(){return {};},button(){},
    warmup:(id,index,source,skill)=>({id,index,source,skill})};
  return vm.runInNewContext(route+'\nopenWarmup(true)',context);
}

test('projected questions and every alternate target the assigned direction and width',()=>{
  for(const [paper,id,source,label] of [
    ['9618_w23_12_q3',3,16,'BCD to denary'],
    ['9618_w25_11_q1',3,20,'Denary to 12-bit BCD'],
    ['9618_w23_12_q3',5,16,'Write 12-bit two’s complement'],
    ['9618_s26_13_q6',6,16,'Read positive 12-bit values'],
    ['9618_w25_11_q1',6,20,'Read negative 12-bit values'],
    ['9618_s25_12_q2',1,16,'Write unsigned 12-bit binary'],
    ['9618_w25_11_q1',2,16,'12-bit binary to hex'],
    ['9618_s24_13_q1',0,0,'Binary and decimal prefixes']
  ]){
    const task=plan.projection(paper,id);
    assert.deepEqual({...task},{id,source,label});
    const link='#skill/'+id+(source?'/'+source:'');
    const preview=open(link);
    assert.equal(preview.source,'link');
    assert.equal(preview.skill.name,label);
    assert.equal(preview.skill.items[preview.index].index,source);
    const expected=bank(id).items.filter(q=>plan.matches(paper,id,q.index));
    assert.equal(preview.skill.items.length,expected.length);
    assert.ok(expected.length>1);
    assert.ok(preview.skill.items.every(q=>plan.matches(paper,id,q.index)));
  }
});

test('old links still work, unknown suffixes and out-of-bank anchors fail closed',()=>{
  for(const id of [3,14,24,86])assert.deepEqual(open('#skill/'+id).skill,bank(id));
  for(const hash of ['#skill/3/17','#skill/3/33','#skill/4/16','#skill/86/16',
    '#skill/3/-1','#skill/3/016','#skill/3/16/name','#skill/3/16?private=1',
    '#skill/3/9618_w23_12_q3','#skill/99/16'])assert.equal(open(hash),undefined,hash);
  assert.equal(plan.projectedSkill(3,16,{items:[{},{}]}),undefined);
});
