'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const vm=require('node:vm');
const src=name=>readFileSync(join(__dirname,'../deploy/vercel',name+'.js'),'utf8');
const manifest={url:'./choice-checks.json?v=0123456789ab',integrity:'sha256-test',count:1};
const row={prompt:'Which value?',options:['First','Second'],key:1,why:'The other value is unchanged.'};

function mount(fetch){
  const window={RepairBits:[],RepairMedia:[]};
  const ctx={window,fetch,AbortController,setTimeout,clearTimeout};
  vm.runInNewContext(src('choice-checks').replace('/*CHECKS_FILE*/null',JSON.stringify(manifest)),ctx);
  vm.runInNewContext(src('repair'),ctx);
  const host={children:[]};
  function add(parent,tag,cls,textContent){
    const node={tag,cls,textContent,children:[],setAttribute(){},replaceChildren(){this.children=[];}};
    parent.children.push(node);
    return node;
  }
  const button=(parent,cls,text,onclick)=>Object.assign(add(parent,'button',cls,text),{onclick});
  function step(q={ref:0}){
    window.RepairCoach.step(host,q,{add,button});
    const wrap=host.children.at(-1);
    return {wrap,body:wrap.children[1],open(){wrap.open=true;return wrap.ontoggle?.();}};
  }
  return step;
}

test('only opening a choice check requests the shared public file, once per page',async()=>{
  let requests=0;
  const step=mount(async(url,opts)=>{
    assert.equal(url,manifest.url);
    assert.equal(opts.integrity,manifest.integrity);
    assert.equal(opts.credentials,'omit');
    assert.equal(opts.mode,'same-origin');
    assert.equal(opts.referrerPolicy,'no-referrer');
    assert.equal(opts.redirect,'error');
    assert.equal(opts.body,undefined);
    requests++;
    return {ok:true,json:async()=>[row]};
  });
  assert.equal(step(row).body.children[0].textContent,row.prompt);
  const a=step(),b=step();
  assert.equal(requests,0);
  await Promise.all([a.open(),b.open()]);
  const c=step();
  await c.open();
  assert.equal(requests,1);
  for(const {wrap,body} of [a,b,c]){
    assert.equal(wrap.ontoggle,null);
    assert.equal(body.children[0].textContent,row.prompt);
    assert.deepEqual(body.children[1].children.map(opt=>opt.textContent),row.options);
  }
});

test('a stale, interrupted or missing pack never enables an unrelated correction and can retry',async()=>{
  for(const invalid of [{ok:false},{ok:true,json:async()=>[]},null]){
    let calls=0;
    const step=mount(async(url,{cache})=>{
      if(++calls===1){
        if(!invalid)throw Error('Interrupted');
        return invalid;
      }
      assert.equal(cache,'reload');
      return {ok:true,json:async()=>[row]};
    });
    const check=step();
    await check.open();
    const [status,retry]=check.body.children;
    assert.match(status.textContent,/result is unchanged/);
    assert.equal(retry.textContent,'Try again');
    await retry.onclick();
    assert.equal(check.body.children[0].textContent,row.prompt);
    assert.equal(calls,2);
  }
});
