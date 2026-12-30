'use strict';

const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const path=require('node:path');
const test=require('node:test');
const vm=require('node:vm');
const scripts=['bits','media','codes','drafts'].map(name=>
  readFileSync(path.join(__dirname,'../deploy/vercel/studio-'+name+'.js'),'utf8')).join('\n');
const base='https://haoni0818.github.io/cs-learning-platform/#studio/try/';
function client(sessionStorage){
  const window={};
  vm.runInNewContext(scripts,{window,sessionStorage});
  return {...window.StudioCodes,...window.StudioDrafts};
}
const api=client();

test('each preset pair opens the same problem and all three answer positions work',()=>{
  const ids=new Set();
  assert.equal(api.tools.length,6);
  for(const [kind,tool] of api.tools.entries()){
    const [left,right]=tool.fields;
    for(const a of left.values.keys())for(const b of right.values.keys()){
      const item=tool.make(a,b),traps=item.traps;
      for(let i=0;i<traps.length;i++)for(let j=i+1;j<traps.length;j++){
        const x=traps[i].value,y=traps[j].value;
        const id=api.code(kind,a,b,[x,y]);
        assert.ok(id&&!ids.has(id),item.prompt);
        ids.add(id);
        assert.equal(api.code(kind,a,b,[y,x]),id);
        const url=api.url(id);
        assert.equal(url,base+id);
        const row=api.parse(url.slice(base.length));
        assert.deepEqual([row.id,row.kind,row.a,row.b],[id,kind,a,b]);
        assert.deepEqual(row.item,item);
        assert.deepEqual([...row.picks],[Math.min(x,y),Math.max(x,y)]);
        const positions=new Set();
        for(const offset of [0,1,2]){
          const options=api.options(row,offset);
          assert.deepEqual(new Set(options),new Set([x,y,item.answer]));
          positions.add(options.indexOf(item.answer));
        }
        assert.equal(positions.size,3);
      }
    }
  }
});

test('custom integers include each endpoint but never the answer or a duplicate',()=>{
  for(const [kind,[min,max]] of api.bounds.entries()){
    const {a,b}=api.fresh(kind),answer=api.tools[kind].make(a,b).answer;
    const encode=values=>api.code(kind,a,b,values);
    const row=api.parse(encode([min,max]));
    assert.deepEqual([...row.picks],[min,max]);
    for(const invalid of [[min-1,max],[min,max+1],[min,min],[min,answer],[answer,max],
      [String(min),max],[min+0.5,max],[min],[min,max,0],null])assert.equal(encode(invalid),null);
  }
});

test('only canonical versioned codes can become public links',()=>{
  // Hex 10 has answer 16. Pair 1 is [0,1], pair 16 contains the key.
  const id='1/0/0/0/1';
  assert.equal(api.url(id),base+id);
  for(const bad of [null,1,base+id,id+'/',id+'\n',id+'?profile=p',id+'#extra',
    '2/0/0/0/1','1/6/0/0/1','1/0/15/0/1','1/0/0/16/1','1/0/00/0/1',
    '1/0/0/0/01','1/0/0/0/-1','1/0/0/0/0','1/0/0/0/16','1/0/0/0/256','1/0/0/0/65536']){
    assert.equal(api.parse(bad),null);
    assert.equal(api.url(bad),null);
  }
});

test('sign-out also clears old account design keys without touching guest designs',()=>{
  const rows=new Map([['other','keep']]);
  const storage={get length(){return rows.size;},key:i=>[...rows.keys()][i],
    getItem:k=>rows.get(k),setItem:(k,v)=>rows.set(k,v),removeItem:k=>rows.delete(k)};
  const tab=client(storage),old=tab.drafts('account:one');
  old.write(tab.fresh(0));old.write(tab.fresh(1));
  tab.drafts('guest:one').write(tab.fresh(0));
  tab.endSession();
  assert.equal(old.write(tab.fresh(1)),false);
  assert.equal(tab.drafts('account:one').read(0),null);
  assert.equal(client(storage).drafts('account:one').read(1),null);
  assert.equal(tab.drafts('guest:one').read(0).kind,0);
  assert.deepEqual([...rows.keys()],['other','cs-studio-v1/guest:one/0']);
});

test('drafts isolate profiles and topics and validate data again after a reload',()=>{
  const rows=new Map();
  const storage={getItem:k=>rows.get(k),setItem:(k,v)=>rows.set(k,v),removeItem:k=>rows.delete(k)};
  const tab=client(storage),a=tab.drafts('one'),b=tab.drafts('two');
  const clean={kind:0,a:0,b:0,picks:[1,2],step:2};
  assert.ok(a.write({...clean,picks:[1,2],note:'omit me'}));
  assert.deepEqual(JSON.parse(rows.values().next().value),clean);
  assert.equal(b.read(0),null);
  assert.ok(a.write(tab.fresh(1)));
  assert.ok(b.write(tab.fresh(0)));
  for(const bad of [{step:3},{a:99},{picks:[1]},{picks:[1,16]},{picks:[1,1]},{picks:[-1,2]}]){
    assert.equal(a.write({...clean,...bad}),false);
  }
  const restored=client(storage).drafts('one');
  a.read(0).picks.pop();
  assert.deepEqual(structuredClone(a.read(0)),clean);
  assert.deepEqual(structuredClone(restored.read(0)),clean);
  restored.drop(0);
  assert.equal(client(storage).drafts('one').read(0),null);
  assert.equal(restored.read(1).kind,1);
  assert.equal(client(storage).drafts('two').read(0).step,0);
  for(const raw of ['{',JSON.stringify({...clean,picks:[1,16]}),JSON.stringify(tab.fresh(1))]){
    for(const key of rows.keys())rows.set(key,raw);
    assert.equal(client(storage).drafts('two').read(0),null);
  }
});
