'use strict';

const test=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const sources=['bits','media','codes','remix','log','class','library'].map(name=>
  fs.readFileSync(path.join(__dirname,'../deploy/vercel/studio-'+name+'.js'),'utf8'));

function fixture(){
  const document={};
  const window={scrollY:0,scrollTo(x,y){this.scrollY=y;}};
  const context=vm.createContext({window,document});
  for(const source of sources)vm.runInContext(source,context);
  const all=node=>node.children.flatMap(child=>[child,...all(child)]);
  function element(tag,className='',text=''){
    return {tag,className,children:[],textContent:text,
      get isConnected(){return this===panel||Boolean(this.parent?.isConnected);},
      contains(node){return this===node||all(this).includes(node);},
      replaceChildren(){for(const child of this.children)child.parent=null;this.children=[];},
      setAttribute(k,v){this[k]=v;},
      focus(){document.activeElement=this;},scrollIntoView(){this.revealed=true;}};
  }
  const panel=element('section');
  const add=(parent,...args)=>{
    const node=element(...args);
    node.parent=parent;
    parent.children.push(node);
    return node;
  };
  const button=(host,cls,caption,act)=>Object.assign(add(host,'button',cls,caption),{onclick:act});
  const find=(cls,root=panel)=>all(root).filter(n=>n.className.split(' ').includes(cls));
  const text=(root=panel)=>all(root).map(n=>n.textContent).join(' ');
  const {StudioCodes:codes,StudioLog:log}=window;
  codes.useBank([{skills:[{items:[{prompt:'How many more bytes are in 10 KiB than in 10 kB?',
    hint:'Compare both sizes.',answer:'240',unit:'bytes',format:'denary',explanation:'Subtract 10000 from 10240.'}]}]}]);
  const post=(letter,recipe,wording='',published='2026-01-01')=>({id:letter.repeat(32),recipe,wording,published});
  const edit=post('a','2/0/0/0','How many extra bytes do 10 KiB hold compared with 10 kB?');
  const fresh=post('b',codes.code(0,0,0,[33,34]),'','2026-01-03');
  const retry=post('d',codes.code(3,0,0,[1,2]));
  const correct=post('e',codes.code(3,1,0,[1,2]));
  const more=post('f',codes.code(0,1,0,[33,34]));
  const key=p=>p.recipe+'@'+p.id;
  const state={},played=[],saved=[],posts=[correct,fresh,more,retry,edit],mine=[];
  const attempt=(p,value)=>assert(log.update(state,'play',key(p),value,20000,()=>true));
  attempt(correct,false);attempt(correct,true);attempt(retry,false);
  const cloud={code:'CS-FACADE00',classQuestions:async()=>posts,myProposals:async()=>mine};
  const options={cloud,state,add,button,back:()=>played.push('back'),play:id=>played.push(id),remember:v=>saved.push(v)};
  const mount=view=>window.StudioLibrary.mount(panel,{...options,view});
  return {panel,document,window,find,text,post,edit,fresh,retry,correct,more,key,posts,mine,cloud,played,saved,mount};
}

test('only current approvals from classmates count, with unseen rewrites before new designs',async()=>{
  const {post,posts,edit,fresh,mine,find,text,key,mount,played}=fixture();
  const own=post('0',edit.recipe,'Private text must never appear.');
  mine.push({id:own.id});
  posts.push(own,{...edit,id:'1'.repeat(32),state:'withdrawn'},null,
    {...edit,id:'2'.repeat(32),state:'pending'},{...edit,id:'3'.repeat(32),published:''},
    post('4','1/0/0/0/invalid'),post('5',fresh.recipe,'Invalid custom wording.'));
  await mount();
  assert.equal(find('library-item').length,5);
  assert.match(text(),/2 of 5 practised · 1 to retry/);
  assert.doesNotMatch(text(),/Private|Invalid|CS-|240|Subtract/);
  const list=find('library-item').map(node=>text(node));
  assert.match(list[0],/New · Rewrite.*extra bytes/);
  assert.match(list[1],/hexadecimal byte 10/);
  assert.match(list[3],/To retry/);
  assert.match(list[4],/Corrected/);
  assert.equal(find('library-next').length,1);
  const lead=find('library-next')[0];
  lead.onclick();lead.onclick();
  assert.deepEqual(played,[key(edit)]);
});

test('an attempt belongs to its exact approval. Withdrawn history cannot populate the list',async()=>{
  const {mount,posts,correct,retry,post,find,text}=fixture();
  posts.splice(0,posts.length,post('c',correct.recipe),{...retry,state:'declined'});
  await mount();
  assert.match(text(),/0 of 1 practised/);
  assert.equal(find('library-item').length,1);
  assert.equal(find('library-filters')[0].children.length,0);
  posts.length=0;
  await mount();
  assert.match(text(),/after teacher approval/);
  assert.equal(find('library-item').length,0);
});

test('filters restore by position, never persisting a prompt, student, recipe or approval ID',async()=>{
  const {mount,window,document,find,text,saved,played,key,retry}=fixture();
  await mount();
  const [topic,status]=find('library-filters')[0].children;
  const old=find('library-item')[0];
  topic.value='3';topic.onchange();
  status.value='new';status.onchange();
  assert.match(text(),/No questions match/);
  old.onclick();
  assert.deepEqual(played,[]);
  find('library-reset')[0].onclick();
  assert.equal(document.activeElement,topic);
  assert.equal(find('library-item').length,5);
  status.value='retry';status.onchange();
  assert.equal(find('library-item').length,1);
  window.scrollY=317;
  find('library-item')[0].onclick();
  assert.deepEqual(played,[key(retry)]);
  const view=structuredClone(saved.at(-1));
  assert.deepEqual(view,{topic:-1,status:'retry',index:0,y:317});
  assert.doesNotMatch(JSON.stringify(saved),/CS-|bytes|@|dddddddd/);
  window.scrollY=0;
  await mount(view);
  assert.equal(window.scrollY,317);
  assert.equal(document.activeElement,find('library-item')[0]);
  assert.equal(document.activeElement.revealed,true);
});

test('failed author lookup fails closed, retry reads fresh approvals and respects focus',async()=>{
  const {mount,cloud,find,text,posts,document}=fixture();
  cloud.myProposals=async()=>{throw Error('Private account information');};
  await mount();
  assert.doesNotMatch(text(),/Private account information|bytes/);
  const retry=find('primary')[0];
  assert.equal(document.activeElement,retry);
  let complete;
  cloud.myProposals=()=>new Promise(resolve=>{complete=resolve;});
  posts.pop();
  const resumed=retry.onclick();
  const back=find('exit')[0];
  back.focus();
  complete([]);
  await resumed;
  assert.equal(document.activeElement,back);
  assert.equal(find('library-item').length,4);
  assert.doesNotMatch(text(),/extra bytes/);
});

test('late loads cannot revive a closed or remounted library, or cross account boundaries',async()=>{
  const {mount,cloud,find,text,posts,played}=fixture();
  let finish;
  cloud.classQuestions=()=>new Promise(resolve=>{finish=resolve;});
  const abandoned=mount();
  find('exit')[0].onclick();
  finish(posts);await abandoned;
  assert.deepEqual(played,['back']);
  assert.equal(find('library-item').length,0);
  const old=mount(),late=finish;
  const current=mount();
  finish([]);await current;
  late(posts);await old;
  assert.equal(find('library-item').length,0);
  const switching=mount();
  cloud.code='CS-AAAAAAAA';
  finish(posts);await switching;
  assert.match(text(),/Sign in/);
  assert.equal(find('library-item').length,0);
  let calls=0;
  cloud.classQuestions=async()=>{calls++;return posts;};
  cloud.g12=true;await mount();
  cloud.g12=false;cloud.code=undefined;await mount();
  assert.equal(calls,0);
});
