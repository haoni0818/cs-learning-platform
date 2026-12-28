'use strict';

// Extract only the existing class tasks and teacher guides, never student work.
// Run this when reviewing a deliberate change to a task or its marking criteria.
const {readFileSync,writeFileSync}=require('node:fs'),{join}=require('node:path'),{createHash}=require('node:crypto');
const vm=require('node:vm'),ctx=vm.createContext({window:{}});
for(const file of ['oop-tasks','g12-week','weekly','weekly-python','weekly-bank','weekly-code-bank']){
  const path=join(__dirname,'../deploy/vercel',file+'.js');
  vm.runInContext(readFileSync(path,'utf8'),ctx,{filename:path});
}
const {G12Week,WeeklyBank:B,WeeklyCodeBank:C}=ctx.window;
const items={};
for(const q of G12Week.items){
  items[q.id]={course:'g12',question:q.prompt+'\n\n'+q.code,marks:q.marks,guide:''};
}
for(const course of ['g11','g12']){
  const keys=[...B.topics(course),...C.list(course).filter(t=>!t.legacy).map(t=>t.key)];
  for(const key of keys){
    const item=C.get(course,key);
    items[key]={course,question:item.prompt,marks:item.marks,guide:[item.answer,item.why].filter(Boolean).join('\n')};
  }
}
if(process.argv[2]==='--tasks')console.log(JSON.stringify(items));
else {
  let hashes='';
  for(const [key,item] of Object.entries(items)){
    hashes+=createHash('sha256').update(JSON.stringify(item)).digest('hex')+'  '+key+'\n';
  }
  if(process.argv[2]==='--write')writeFileSync(join(__dirname,'assist_materials.sha256'),hashes);
  else process.stdout.write(hashes);
}
