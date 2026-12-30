'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm');
const source=require('node:fs').readFileSync(require('node:path').join(__dirname,'../web/school-ui/materials.js'),'utf8');
const tick=()=>new Promise(resolve=>setImmediate(resolve));

async function resources(){
  class Element{
    children=[];
    append(child){this.children.push(child);}
    prepend(child){this.children.unshift(child);}
    add(option){this.children.push(option);}
    get options(){return this.children;}
    addEventListener(type,handler){this[type]=handler;}
    setAttribute(){} removeAttribute(){}
    focus(){if(!this.disabled)document.activeElement=this;}
    contains(n){return this===n||this.children.some(c=>c.contains?.(n));}
    replaceChildren(){if(this.contains(document.activeElement))body.focus();this.children=[];}
    set disabled(value){this.off=value;if(value&&document.activeElement===this)body.focus();}
    get disabled(){return this.off;}
    querySelectorAll(){return [];}
    querySelector(selector){
      if(selector==='#'+this.id)return this;
      for(const child of this.children){
        const found=child.querySelector?.(selector);
        if(found)return found;
      }
    }
    dataset={};
  }
  const body=new Element(),get=id=>body.querySelector('#'+id);
  for(const id of ['study-nav','application','revision','study','staff','navigator'])body.append(Object.assign(new Element(),{id}));
  const document={activeElement:body,body,getElementById:get,createElement:()=>new Element()};
  const row={id:'sample',title:'Revision',chapter:1,body:'Notes',is_read:false,pdf_bytes:1024};
  const window={};
  let poll,delay;
  async function api(url,method){
    if(method==='PUT'){row.is_read=true;return;}
    if(url.includes('?'))return {items:[{...row}],counts:{1:1}};
    if(delay)await delay;
    return {...row};
  }
  vm.runInNewContext(source,{window,document,api,CSS:{escape:id=>id},Option:class{},
    clearInterval(){},setInterval:fn=>{poll=fn;}});
  window.Materials.mount(false);
  get('materials-link').click();
  await tick();
  return {get,poll:async()=>{poll();await tick();},row,active:()=>document.activeElement.id,
    hold:()=>{let release;delay=new Promise(resolve=>{release=resolve;});return release;}};
}

test('an unchanged poll cannot return focus to the reader on a later poll',async()=>{
  const {get,poll,row,active}=await resources();
  get('material-read').focus();
  await poll();
  get('material-filter').focus();
  row.title='Updated';
  await poll();
  assert.equal(active(),'material-filter');
});

test('a slow poll respects the latest focus inside or outside the reader',async()=>{
  for(const id of ['material-filter','material-download']){
    const {get,poll,row,hold,active}=await resources();
    get('material-read').focus();
    const release=hold();
    row.title='Updated';
    const redraw=poll();
    await tick();
    get(id).focus();
    release();
    await redraw;
    await tick();
    assert.equal(active(),id);
    assert.equal(get('material-heading').textContent,'Updated');
  }
});

test('marking a resource read restores the heading unless the learner moved on',async()=>{
  for(const move of [false,true]){
    const {get,hold,active}=await resources();
    const release=hold(),button=get('material-read');
    button.focus();
    const done=button.click();
    await tick();
    if(move)get('material-filter').focus();
    release();
    await done;
    assert.equal(get('material-read').disabled,true);
    assert.equal(active(),move?'material-filter':'material-heading');
  }
});
