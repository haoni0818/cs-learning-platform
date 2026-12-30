'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const vm=require('node:vm');

const source=readFileSync(__dirname+'/../web/app.js','utf8');
const panel=source.slice(source.indexOf('function tutorPanel(')).split('\n}')[0]+'\n}';
for(const fails of [false,true]){
  test('a delayed initial tutor '+(fails?'error':'response')+' cannot replace a reply after sending',async()=>{
    const input={value:'Practice question'},errors=[],loads=[];
    const el=(tag,text)=>({tag,text,children:[],append(...xs){this.children.push(...xs);},
      replaceChildren(){this.children=[];}});
    const add=(host,...children)=>host.append(...children);
    const api=(url,data)=>data?Promise.resolve():new Promise((resolve,reject)=>loads.push({resolve,reject}));
    let send;
    const tutor=vm.runInNewContext(panel+'\ntutorPanel',{
      el,add,api,notice:e=>errors.push(e),field:()=>[el('label'),input],action:(_,fn)=>{send=fn;}
    });
    const ui=tutor({id:'example'});
    ui.open=true;
    ui.ontoggle();
    const posted=send();
    input.value='Follow-up';
    await new Promise(resolve=>setImmediate(resolve));
    assert.equal(loads.length,2);
    loads[1].resolve({turns:[{question:'Practice question',reply:'Try again'}]});
    await posted;
    if(fails)loads[0].reject(Error('First load failed'));
    else loads[0].resolve({turns:[]});
    await new Promise(resolve=>setImmediate(resolve));
    assert.equal(input.value,'Follow-up');
    const messages=ui.children[1].children[1];
    assert.deepEqual(messages.children.map(m=>m.text),['You: Practice question','Tutor: Try again']);
    assert.deepEqual(errors,[]);
  });
}
