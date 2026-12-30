'use strict';

const test=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'../deploy/vercel/goal-recap.js'),'utf8');

function mount(focus='fix',fixed=[],options={}){
  let active,closed=0,save=true;
  const calls=[],offers=[],marks=[];
  const body={children:[],isConnected:true,append(node){node.parent=this;this.children.push(node);}};
  const all=(name,root=body)=>root.children.flatMap(n=>[
    ...(n.tag===name||n.className.split(' ').includes(name.slice(1))?[n]:[]),...all(name,n)]);
  const get=(name,root)=>all(name,root)[0];
  const node=tag=>({
    tag,children:[],className:'',append:body.append,setAttribute(){},showModal(){},
    get classList(){return {add:name=>{this.className+=' '+name;}};},
    get isConnected(){return !!this.parent?.isConnected;},
    querySelector(name){return get(name,this);},
    focus(){active=this;},select(){},scrollIntoView(){},
    after(n){n.remove();n.parent=this.parent;this.parent.children.splice(this.parent.children.indexOf(this)+1,0,n);},
    remove(){this.parent.children.splice(this.parent.children.indexOf(this),1);this.parent=null;},
    replaceChildren(){for(const n of [...this.children])n.remove();},
    close(){this.onclose();}
  });
  const trigger=node('button');body.append(trigger);
  const window={GuestNetworks:{
    choices(form,item,add){add(form,'input');return form;},
    read(form){return get('input',form).value;}
  }};
  vm.runInNewContext(source,{window,document:{createElement:node,body,activeElement:trigger}});
  const rows=[false,true,false].map((correct,id)=>({
    id,index:0,correct,skill:{name:'Skill '+id},
    item:{prompt:'Question '+id,format:id===2?'choice':'denary',answer:'2',options:['1','2'],tips:['Check the unit.']}
  }));
  const original=JSON.stringify(rows);
  window.GoalRecap.open({
    rows,focus,daily:true,date:'Today',card:{id:1,front:'Front',back:'Back',topic:'Topic'},
    terms:(n,t)=>{n.textContent=t;},corrected:r=>fixed.includes(r.id),
    check(item,value){if(!value)throw Error('Answer required');return item.answer===value;},
    record(row,right,code){calls.push([row.id,right,code]);return save;},
    offer:(host,id)=>offers.push(id),marks:{mount:(host,ref)=>marks.push(ref.id)},
    closed:()=>{closed++;},...options,
  });
  const submit=value=>{
    const form=get('form');
    get('input',form).value=value;
    form.onsubmit({preventDefault(){}});
  };
  return {get,all,submit,calls,offers,marks,setSave:value=>{save=value;},
    active:()=>active,trigger,closed:()=>closed,unchanged:()=>assert.equal(JSON.stringify(rows),original)};
}

test('practice correction targets just the selected miss without inventing a Daily score',()=>{
  const row={id:1,index:3,skill:{name:'Convert'},item:{prompt:'Write in binary',format:'binary',answer:'11'},correct:false};
  const opts={practice:true,daily:false,date:'Practice · Q2',rows:[row],backLabel:'Back to results',card:null};
  let saved;
  const recap=mount('fix',[],{...opts,record:(item,correct)=>{saved=[item,correct];return true;}});
  assert.equal(recap.get('.recap-caption'),undefined);
  assert.equal(recap.active().textContent,row.item.prompt);
  recap.submit('11');
  assert.equal(saved[0],row);
  assert.equal(saved[1],true);
  assert.equal(recap.get('.recap-next-fix').textContent,'Back to results');
  recap.get('.recap-next-fix').onclick();
  assert.equal(recap.active(),recap.trigger);
  assert.equal(row.correct,false);
  const updated=mount('fix',[1],opts);
  assert.equal(updated.get('form'),undefined);
  assert.equal(updated.get('.recap-solution').open,true);
});

test('a concurrent attempt replaces only the matching solution and retry with an explicit continuation',()=>{
  for(const focus of ['week','fix']){
    let continued=0;
    const link={label:'Continue review',note:'Question 1 of 1 in your review.',go:()=>{continued++;}};
    const {get,all,closed}=mount(focus,[],{card:null,pending:row=>row.id===0?link:null});
    assert.equal(all('.recap-solution').length,focus==='week'?2:0);
    assert.equal(all('.recap-retry').length,focus==='week'?1:0);
    assert.equal(continued,0);
    const action=all('button').find(n=>n.textContent===link.label);
    assert.ok(action);
    get('dialog').open=true;
    action.onclick();
    assert.equal(continued,1);
    assert.equal(closed(),0);
  }
});

test('guided retries require a saved correct result and an explicit action to advance',()=>{
  const {get,all,submit,calls,offers,marks,setSave,active,trigger,closed,unchanged}=mount();
  const count=get('.recap-fix-progress').children[0],score=get('.recap-caption').children[1];
  assert.equal(count.textContent,'0 of 2 corrected');
  assert.equal(all('.recap-row').length,1);
  assert.equal(active().textContent,'Question 0');
  submit('');assert.equal(calls.length,0);
  submit('1');setSave(false);submit('2');
  assert.match(get('.recap-result').textContent,/Could not save/);
  assert.equal(count.textContent,'0 of 2 corrected');
  assert.equal(get('.recap-next-fix'),undefined);
  setSave(true);submit('2');
  assert.equal(count.textContent,'1 of 2 corrected');
  assert.equal(get('.recap-prompt').textContent,'Question 0');
  assert.ok(get('.recap-solution'));
  assert.deepEqual(offers,[0]);
  const next=get('.recap-next-fix');
  assert.equal(next.textContent,'Next missed question');
  next.onclick();next.onclick();
  assert.equal(active().textContent,'Question 2');
  assert.equal(get('.recap-next-fix'),undefined);
  submit('1');assert.match(get('.recap-result').textContent,/Check the unit/);
  submit('2');
  assert.equal(count.textContent,'2 of 2 corrected');
  assert.equal(score.textContent,'Original score · 1 / 3');
  assert.equal(closed(),0);
  assert.deepEqual(marks,[0,2]);
  assert.deepEqual(offers,[0,2]);
  assert.deepEqual(calls.map(c=>c.slice(0,2)),[[0,false],[0,true],[0,true],[2,false],[2,true]]);
  assert.equal(active().textContent,'Back to Today');
  active().onclick();
  assert.equal(closed(),1);
  assert.equal(active(),trigger);
  unchanged();
});

test('History corrections identify each date without inventing a new first-try score',()=>{
  const rows=['Fri 25 Dec','Sun 27 Dec'].map((sourceDate,id)=>({id,index:0,sourceDate,
    correct:false,skill:{name:'Units'},item:{prompt:'Question '+id,format:'denary',answer:'2'}}));
  const {get,active,submit,closed}=mount('fix',[],{fromWeek:true,rows,backLabel:'Back to History'});
  assert.equal(get('.recap-caption'),undefined);
  assert.equal(get('.recap-note').textContent,rows[0].sourceDate);
  submit('2');active().onclick();
  assert.equal(get('.recap-note').textContent,rows[1].sourceDate);
  submit('2');
  assert.equal(active().textContent,'Back to History');
  active().onclick();
  assert.equal(closed(),1);
});

test('end-of-round corrections keep quick checks inside the solution and return to the same results',()=>{
  const checks=[];
  const {active,get,calls,closed,submit,unchanged}=mount('fix',[0],{
    backLabel:'Back to results',
    quickCheck:(host,row)=>checks.push([host,row.id]),
  });
  assert.equal(checks.length,1);
  assert.equal(checks[0][0],get('.recap-solution').querySelector('.worked'));
  assert.equal(checks[0][1],2);
  assert.equal(get('.recap-solution').open,false);
  assert.deepEqual(calls,[]);
  submit('2');
  assert.equal(active().textContent,'Back to results');
  active().onclick();
  assert.equal(closed(),1);
  assert.deepEqual(calls.map(c=>c.slice(0,2)),[[2,true]]);
  unchanged();
});

test('guided and ordinary recaps skip corrected misses while preserving card focus',()=>{
  const guided=mount('fix',[0]);
  assert.equal(guided.active().textContent,'Question 2');
  assert.equal(guided.get('.recap-fix-progress').children[0].textContent,'1 of 2 corrected');
  const complete=mount('fix',[0,2]);
  assert.equal(complete.get('form'),undefined);
  assert.equal(complete.active().textContent,'Back to Today');
  assert.deepEqual(complete.calls,[]);
  const daily=mount('daily',[0]);
  assert.deepEqual(daily.all('.recap-row').map(n=>n.open),[false,false,true,false]);
  assert.equal(daily.get('.recap-fix-progress'),undefined);
  const card=mount('card',[0]);
  assert.deepEqual(card.all('.recap-row').map(n=>n.open),[true,false,false,false]);
});
