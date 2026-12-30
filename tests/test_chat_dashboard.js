'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const source=require('node:fs').readFileSync(require.resolve('../web/school-ui/insights.js'),'utf8');
const tick=()=>new Promise(resolve=>setImmediate(resolve));
const row={view:'slot',day:'2027-01-03',label:'Homework',level:'low',
  reasons_en:['Pasted 320 characters'],action_en:'Worth a chat'};
const enabled={enabled:true,day:row.day,rows:[row]};

// Exercise the normal teacher mount, report refresh and tab UI with only
// in-memory fixtures. No session or network access.
function fixture(){
  const ids={};
  class Element{
    constructor(tag){this.tag=tag;this.children=[];this.classList={toggle(){}};this.dataset={};}
    set id(value){ids[value]=this;}
    append(child){this.children.push(child);}
    prepend(child){this.children.unshift(child);}
    replaceChildren(){this.children=[];}
    add(child){this.append(child);}
    insertBefore(){}
    addEventListener(){}
    setAttribute(){}
    removeAttribute(){}
    querySelector(){}
    text(){return [this.textContent,...this.children.map(n=>n.text())].join(' ');}
  }
  const el=id=>ids[id]??=new Element();
  const document={createElement:tag=>new Element(tag),body:el('body'),querySelectorAll:()=>[],addEventListener(){}};
  const window={addEventListener(){}};
  const ctx={window,document,el,Option:Element,history:{replaceState(){}},location:{},leaving:false,
    setInterval:fn=>{ctx.refresh=fn;},name:'First fixture',hints:enabled,
    api:async url=>{
      if(url.endsWith('/diagnostics'))return {members:[{view:'slot',name:ctx.name}],
        tracking:[],questions:[],daily:[],history:[]};
      if(url.endsWith('/ai-suspicion'))return ctx.hints;
      return {items:[]};
    }};
  vm.runInNewContext(source,ctx);
  ctx.ui=window.Insights;
  ctx.ui.mount(true);
  ctx.stats=el('ix-stats');
  ctx.panel=el('insights').children[0].children.find(n=>n.className==='ix-view');
  ctx.checkPrivate=()=>{
    assert.equal(ctx.stats.hidden,true);
    assert.equal(ctx.stats.children.length,0);
    assert.doesNotMatch(ctx.panel.text(),/fixture|Pasted|private/);
    assert.equal(ctx.panel.children[0]?.children.some(n=>n.tag==='select'),false);
  };
  return ctx;
}

test('disabled, malformed and unavailable hints leave no stats, names or learner picker',async()=>{
  const t=fixture();
  t.ui.open('chat');
  await tick();
  assert.match(t.panel.text(),/Pasted/);
  for(const hints of [{...enabled,enabled:false},{...enabled,enabled:'true'},
    {...enabled,rows:[{...row,label:'private'}]},{...enabled,rows:[{...row,reasons_en:{}}]},
    {...enabled,rows:[{...row,day:'2026-02-30'}]},null]){
    t.hints=hints;t.refresh();await tick();
    t.checkPrivate();
    assert.match(t.panel.text(),hints?.enabled===false?/Not switched on/:/could not load/);
  }
  t.hints={...enabled,rows:[]};t.refresh();await tick();
  assert.equal(t.stats.hidden,false);
  assert.match(t.panel.text(),/Nothing to look at/);
});

test('reused roster slots cannot display the previous snapshot or a late reply',async()=>{
  const t=fixture();
  t.ui.open('chat');await tick();
  assert.match(t.panel.text(),/First fixture/);
  let oldReply,newReply;
  t.hints=new Promise(resolve=>{oldReply=resolve;});
  t.refresh();await tick();
  t.name='Second fixture';
  t.hints=new Promise(resolve=>{newReply=resolve;});
  t.refresh();await tick();
  t.checkPrivate();
  oldReply(enabled);await tick();
  t.checkPrivate();
  newReply({...enabled,rows:[{...row,reasons_en:['New evidence']},
    {...row,view:'unknown'},{...row,day:'2024-05-31'},{...row,label:'private'}]});
  await tick();
  assert.match(t.panel.text(),/Second fixture.*New evidence/);
  assert.doesNotMatch(t.panel.text(),/Pasted|private|First fixture/);
  assert.match(t.panel.text(),/1 hint\b/);
  t.ui.mount(false);
  assert.equal(t.panel.children.length,0);
  assert.equal(t.stats.children.length,0);
});
