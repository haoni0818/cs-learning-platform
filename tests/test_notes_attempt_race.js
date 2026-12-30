'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '../web/school-ui/notes.js'), 'utf8');

function fixture(){
  const window = {};
  vm.runInNewContext(source, {window});
  const ownerDocument={body:{hidden:false}};
  function add(parent,tag,cls='',text=''){
    const node={
      tag,cls,textContent:text,ownerDocument,parent,children:[],dataset:{},disabled:false,
      classList:{toggle(){}},setAttribute(){},scrollIntoView(){},focus(){ownerDocument.activeElement=this;},
      get isConnected(){return this.parent ? this.parent.isConnected : this.tag==='root';},
      replaceChildren(){for(const child of this.children)child.parent=null;this.children=[];},
      remove(){this.parent.children=this.parent.children.filter(child=>child!==this);this.parent=null;},
    };
    parent?.children.push(node);
    return node;
  }
  const button=(p,label,cls,onclick)=>Object.assign(add(p,'button',cls,label),{onclick});
  const calls=[];
  const api=(url,method,body)=>new Promise((resolve,reject)=>{
    calls.push({url,method,body,resolve:answer=>resolve({answer}),reject});
  });
  const host=add(null,'root');
  const sections=[1,2].map(number=>({
    number,title:'Section '+number,syllabus:'15.'+number,must_know:[],body:[],examples:[],
    cards:[{id:'card-'+number,title:'Watch out',teach:'A reminder',question:'Card?'}],
    checks:[{question:'Self-check?'}],
  }));
  const render=()=>window.TopicNotes.render(host,{chapter:15,sections},{add,button,api});
  const page=render();
  function find(node,cls){
    return (node.cls===cls?[node]:[]).concat(node.children.flatMap(child=>find(child,cls)));
  }
  function question(index=1){
    const node=find(host,'tn-question')[index],input=find(node,'tn-attempt')[0];
    return {
      set(value){input.value=value;input.oninput();},
      focus(){input.focus();},
      get value(){return input.value;},
      get reveal(){return find(node,'tn-reveal')[0];},
      get answers(){return find(node,'tn-answer').map(x=>x.textContent);},
    };
  }
  return {calls,host,render,ownerDocument,question,go:n=>page.show(sections[n-1])};
}

test('a reveal keeps the keyboard with the learner, even if they move on while waiting',async()=>{
  for(const moved of [true,false]){
    const {question,calls,ownerDocument}=fixture();
    const a=question(0),b=question(1);
    a.set('attempt');
    a.reveal.focus();
    const pending=a.reveal.onclick();
    assert.equal(a.reveal.disabled,false);
    assert.equal(a.reveal.textContent,'Loading answer…');
    await a.reveal.onclick();
    assert.equal(calls.length,1);
    if(moved)b.focus();
    const before=ownerDocument.activeElement;
    calls[0].resolve('Answer A');
    await pending;
    assert.deepEqual(a.answers,['Answer A']);
    if(moved)assert.equal(ownerDocument.activeElement,before);
    else assert.equal(ownerDocument.activeElement.cls,'tn-answer');
  }
});

test('late reveal updates only the current self-check and never rolls back newer writing',async()=>{
  const {question,go,calls}=fixture();
  const old=question();
  old.set(' first ');
  const pending=old.reveal.onclick();
  assert.equal(calls[0].body.card_id,'check-1-1');
  assert.equal(calls[0].body.attempt,'first');
  go(2);
  question().set('other section');
  const other=question().reveal.onclick();
  go(1);
  assert.equal(question().value,' first ');
  assert.equal(question().reveal.disabled,true);
  question().set('new writing');
  await question().reveal.onclick();
  assert.equal(calls.length,2);
  calls[1].resolve('Model 2');
  await other;
  assert.deepEqual(question().answers,[]);
  calls[0].resolve('Model 1');
  await pending;
  assert.deepEqual(old.answers,[]);
  assert.deepEqual(question().answers,['Model 1']);
  assert.equal(question().reveal,undefined);
  assert.equal(question().value,'new writing');
  go(2);
  assert.deepEqual(question().answers,['Model 2']);
  assert.equal(question().value,'other section');
  go(1);
  assert.equal(question().value,'new writing');
  assert.deepEqual(question().answers,['Model 1']);
});

test('a failed card reveal allows retry with the new attempt, including an intentional clear',async()=>{
  const {question,go,calls}=fixture();
  question(0).set('old');
  const pending=question(0).reveal.onclick();
  go(2);
  go(1);
  question(0).set('edited');
  calls[0].reject(new Error('offline'));
  await pending;
  assert.equal(question(0).reveal.disabled,false);
  assert.equal(question(0).reveal.textContent,'Try again');
  const retry=question(0).reveal.onclick();
  assert.equal(calls[1].body.card_id,'card-1');
  assert.equal(calls[1].body.attempt,'edited');
  go(2);
  go(1);
  question(0).set('');
  calls[1].resolve('Card answer');
  await retry;
  go(2);
  go(1);
  assert.equal(question(0).value,'');
  assert.deepEqual(question(0).answers,['Card answer']);
  assert.deepEqual(question().answers,[]);
});

test('responses after sign-out or replacement never populate the closed page or a new render',async()=>{
  for(const signedOut of [true,false]){
    const {question,calls,host,ownerDocument,render}=fixture();
    const old=question();
    old.set('old account');
    const pending=old.reveal.onclick();
    const oldCard=question(0);
    oldCard.set('card attempt');
    const later=oldCard.reveal.onclick();
    if(signedOut)ownerDocument.body.hidden=true;
    else {host.replaceChildren();render();}
    calls[0].resolve('Previous answer');
    await pending;
    assert.deepEqual(old.answers,[]);
    if(signedOut)ownerDocument.body.hidden=false;
    calls[1].resolve('Late card answer');
    await later;
    assert.deepEqual(oldCard.answers,[]);
    if(signedOut){host.replaceChildren();render();}
    assert.equal(question().value,'');
    assert.deepEqual(question().answers,[]);
    assert.equal(question().reveal.disabled,false);
  }
});
