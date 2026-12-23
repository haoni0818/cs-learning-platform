'use strict';

const test=require('node:test'),assert=require('node:assert/strict');
const vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const source=['recap-g11','recap-g12','topic-board'].map(file=>
  fs.readFileSync(path.join(__dirname,'../deploy/vercel/'+file+'.js'),'utf8')).join('\n');

function fixture(){
  const window={innerHeight:720},blocked=[];
  for(const key of ['location','history','ClassCloud','LocalProfiles','sessionStorage','localStorage','fetch']){
    Object.defineProperty(window,key,{get(){blocked.push(key);throw Error('Unexpected access to '+key);}});
  }
  vm.runInNewContext(source,{window});
  const all=node=>node.children.flatMap(n=>[n,...all(n)]);
  let focus;
  function add(parent,tag,className='',textContent=''){
    const node={tag,className,textContent,parent,children:[],offsetHeight:720,
      get isConnected(){return this===host||!!this.parent?.isConnected;},
      contains(n){return all(this).includes(n);},
      setAttribute(key,value){this[key]=value;},
      remove(){this.parent.children=this.parent.children.filter(n=>n!==this);this.parent=null;},
      replaceChildren(){for(const child of this.children)child.parent=null;this.children=[];},
      scrollIntoView(){},focus(){focus=this;},
    };
    parent?.children.push(node);
    return node;
  }
  function button(parent,cls,caption,action){
    const b=add(parent,'button',cls,caption);
    b.type='button';
    b.onclick=action;
    b.click=()=>{if(!b.disabled)b.onclick();};
    return b;
  }
  const host=add(null,'main');
  const mount=id=>window.TopicBoard.mount(host,{id,add,button});
  const find=cls=>all(host).filter(n=>n.className.split(' ').includes(cls));
  const one=cls=>find('topic-board-'+cls)[0];
  const text=()=>all(host).map(n=>n.textContent).join(' ');
  const options=()=>find('topic-board-option');
  const key=(value,extra={})=>{
    let handled=false;
    find('topic-board')[0].onkeydown({key:value,preventDefault(){handled=true;},...extra});
    return handled;
  };
  return {mount,find,one,text,options,key,blocked,focused:()=>focus,topics:[...window.RecapG11,...window.RecapG12]};
}

test('all public topics preserve question text, code, answer order and explanation through a full cycle',()=>{
  const {mount,topics,text,one,find,options,focused,blocked}=fixture();
  assert.equal(new Set(topics.map(t=>t.id)).size,16);
  const before=structuredClone(topics);
  for(const {id,name,items} of topics){
    mount(id);
    assert(text().includes(name));
    for(const [i,item] of items.entries()){
      assert.equal(one('count').textContent,(i+1)+' of '+items.length);
      assert.equal(one('prompt').textContent,item.prompt);
      assert.equal(focused(),one('prompt'));
      assert.equal(one('code')?.textContent,item.code);
      assert.deepEqual(find('topic-board-value').map(n=>n.textContent),Array.from(item.choices));
      assert(options().every(n=>n['aria-pressed']==='false'&&!n.disabled));
      assert(!text().includes(item.why));
      assert.equal(one('key'),undefined);
      const reveal=one('action');
      assert.equal(reveal.textContent,'Reveal answer');
      reveal.click();
      assert.equal(one('key'),options()[item.answer]);
      assert(options().every(n=>n.disabled));
      assert(text().includes('Answer '+'ABC'[item.answer]));
      assert(text().includes(item.why));
      assert.equal(one('prompt').textContent,item.prompt);
      assert.equal(one('code')?.textContent,item.code);
      const next=one('action');
      assert.equal(focused(),next);
      assert.equal(next.textContent,i+1===items.length?'Start again':'Next question');
      next.click();
      reveal.onclick();
      next.onclick();
    }
    assert.equal(one('prompt').textContent,items[0].prompt);
    assert.equal(one('key'),undefined);
  }
  assert.deepEqual(structuredClone(topics),before);
  assert.deepEqual(blocked,[]);
});

test('a class vote is optional, exclusive, reversible and separate from revealing the answer',()=>{
  const {mount,options,one,text,topics,blocked}=fixture();
  mount('array');
  const item=topics[0].items[0],other=(item.answer+1)%3;
  const votes=()=>options().map(n=>n['aria-pressed']);
  options()[0].click();
  assert.deepEqual(votes(),['true','false','false']);
  options()[1].click();
  assert.deepEqual(votes(),['false','true','false']);
  options()[1].click();
  assert.deepEqual(votes(),['false','false','false']);
  options()[other].click();
  const result='Class vote '+ 'ABC'[other];
  assert.equal(one('key'),undefined);
  assert(!text().includes(item.why));
  one('action').click();
  assert(text().includes(result));
  options()[item.answer].onclick();
  assert(text().includes(result));
  assert.equal(one('key'),options()[item.answer]);
  one('action').click();
  assert.deepEqual(votes(),['false','false','false']);
  assert(!text().includes(item.why));
  assert.deepEqual(blocked,[]);
});

test('presenter keys respect modifiers, held keys, short viewports and remounts',()=>{
  const {mount,options,key,one,find,text}=fixture();
  mount('gates');
  assert.equal(key('a',{ctrlKey:true}),false);
  assert.equal(key('c',{isComposing:true}),false);
  assert(key('c'));
  assert.equal(options()[2]['aria-pressed'],'true');
  assert(key('ArrowRight',{repeat:true}));
  assert.equal(one('key'),undefined);
  find('topic-board')[0].offsetHeight=800;
  assert.equal(key('PageDown'),false);
  assert(key('ArrowRight'));
  assert(one('key'));
  assert.equal(key('A'),false);
  find('topic-board')[0].offsetHeight=720;
  assert(key('PageDown'));
  assert.equal(one('count').textContent,'2 of 5');
  const old=one('action'),vote=options()[0];
  mount('queue');
  const fresh=text();
  old.onclick();
  vote.onclick();
  assert.equal(text(),fresh);
});

test('unknown and malformed topic ids replace any previous question without echoing input',()=>{
  const {mount,one,text,options}=fixture();
  for(const id of [undefined,null,'','ARRAY','array/1','array?x=3','constructor','__proto__','<b>bad</b>']){
    mount('array');
    mount(id);
    assert.match(text(),/Topic unavailable/);
    assert.equal(one('prompt'),undefined);
    assert.equal(one('action'),undefined);
    assert.equal(options().length,0);
    assert(!text().includes('<b>'));
  }
});
