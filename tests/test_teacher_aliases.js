'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const source=require('node:fs').readFileSync(require('node:path').join(__dirname,'../deploy/vercel/teacher-aliases.js'),'utf8');

test('local names are scoped to one teacher and can be cleared without changing student identity',async()=>{
  const synthetic=n=>'CS-'+n.toString(16).padStart(8,'0').toUpperCase();
  const cloud={code:synthetic(1)};
  const input={},status={},clear={},label={dataset:{}};
  const nodes={'teacher-alias-file':input,'teacher-alias-status':status,'teacher-alias-clear':clear};
  const document={getElementById:id=>nodes[id],querySelectorAll:()=>[label]};
  const saved=new Map(),localStorage={setItem:(k,v)=>saved.set(k,v),getItem:k=>saved.get(k),removeItem:k=>saved.delete(k)};
  const window={ClassCloud:cloud};
  vm.runInNewContext(source,{window,document,localStorage});
  const api=window.TeacherAliases;
  const student=synthetic(16);
  api.start();
  api.mark(label,student,' · To mark');
  const importRows=async rows=>{
    input.files=[{size:100,text:async()=>JSON.stringify(rows)}];
    await input.onchange();
  };
  await importRows([{code:student,name:'Example Learner'}]);
  assert.equal(label.textContent,'Example Learner · To mark');
  assert.equal(label.dataset.localStudentCode,student);
  await importRows([{code:student,name:'One'},{code:student,name:'Two'}]);
  assert.match(status.textContent,/Could not import/);
  assert.equal(label.textContent,'Example Learner · To mark');
  api.reset();
  assert.equal(label.textContent,student+' · To mark');
  cloud.code=synthetic(2);api.start();
  assert.equal(label.textContent,student+' · To mark');
  cloud.code=synthetic(1);api.start();
  assert.equal(label.textContent,'Example Learner · To mark');
  clear.onclick();
  assert.equal(label.textContent,student+' · To mark');
  assert.equal(saved.size,0);
});
