'use strict';

const test=require('node:test'),assert=require('node:assert/strict');
const vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');

function mount(store,previewStudent=false){
  function node(){
    return {children:[],dataset:{},classList:{add(){},toggle(){}},isConnected:true,
      append(child){this.children.push(child);},replaceChildren(...children){this.children=children;},
      after(){},setAttribute(k,v){this[k]=v;},close(){this.open=false;},showModal(){this.open=true;},
      all(){return [this,...this.children.flatMap(child=>child.all())];}};
  }
  const body=node(),launch=node(),find=cls=>body.all().find(n=>n.className?.includes(cls));
  const document={body,createElement:node,getElementById:()=>launch,
    querySelector:q=>({'#profile':launch,header:node(),'#student-account':body.children[0],
      '#student-account .student-nickname':find('student-nickname')})[q]};
  const read=async()=>({profiles:[{id:'me',nickname:store.name},{id:'other',nickname:'Other'}]});
  const window={ClassCloud:{code:'CS-AAAAAAAA',previewStudent,garden:()=>({
    uid:'me',read,async save(data){store.name=data.nickname;return read();}
  })},ClassProfile:{avatar:node,open(options){store.editor=options;return {addEventListener(){}};}}};
  for(const file of ['student-login','class-garden']){
    const source=fs.readFileSync(path.join(__dirname,'../deploy/vercel/'+file+'.js'),'utf8');
    vm.runInNewContext(source,{window,document});
  }
  window.StudentLogin.mount({code:window.ClassCloud.code});
  window.ClassGarden.mount();
  return {launch,body,find};
}

test('nickname works without a park link, survives sign-in and leaves the code visible in the account',async()=>{
  const store={name:''};
  const {launch,body,find}=mount(store);
  launch.onclick();
  find('edit-class-profile').onclick();
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(store.editor.profile.id,'me');
  await store.editor.save({nickname:'小林'});
  assert.equal(launch.children[1].textContent,'小林');
  assert.equal(find('student-nickname').textContent,'小林');
  assert.ok(body.all().some(n=>n.textContent==='Sign-in code · CS-AAAAAAAA'));
  const next=mount(store);
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(next.find('student-nickname').textContent,'小林');
  assert.equal(mount(store,true).find('edit-class-profile'),undefined);
});
