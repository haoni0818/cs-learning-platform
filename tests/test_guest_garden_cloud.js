'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const vm=require('node:vm');
const source=readFileSync(join(__dirname,'../deploy/vercel/cloud.js'),'utf8');
const str=stringValue=>({stringValue});
const plain=x=>JSON.parse(JSON.stringify(x));
const root='/classGardens/g11/';
const conflict={code:'conflict'};

// A synthetic Firestore commit checks ALL preconditions before applying any
// writes. This lets independent clients race without an account or network.
function server(){
  const docs=new Map(),commits=[],reads=[];
  let revision=0;
  function put(path,fields){
    const row={name:'mock/documents'+path,fields,updateTime:'t'+ ++revision};
    docs.set(path,row);
    return row;
  }
  async function signIn(uid='one',{role='student',course='g11',preview=false}={}){
    const window={},code='CS-AAAABBBB';
    const member={role:str(role),course:str(course),code:str(code),preview:{booleanValue:preview}};
    if(role)put('/members/'+uid,member);
    const reply=(body,status=200)=>({ok:status===200,status,json:async()=>body});
    async function fetch(url,options){
      const path=url.split('/documents').at(-1).split('?')[0];
      if(url.includes('accounts:signInWithPassword?'))return reply({localId:uid,idToken:'fixture'});
      assert.equal(options.headers.Authorization,'Bearer fixture');
      if(path==='/members/'+uid)return reply({fields:member});
      if(options.method==='GET'){
        if(path==='/members'){
          assert.equal(role,'teacher');
          assert.ok(url.includes('mask.fieldPaths=preview'));
        }else assert.match(path,/^\/classGardens\/g1[12]\/(profiles|verified)$/);
        reads.push(path);
        return reply({documents:Array.from(docs).filter(([key])=>key.startsWith(path+'/')).map(([,row])=>row)});
      }
      assert.equal(path,':commit');
      const {writes}=JSON.parse(options.body);
      commits.push(writes);
      const paths=writes.map(w=>(w.update?.name||w.verify||w.delete).split('/documents').at(-1));
      for(const [i,write] of writes.entries()){
        const before=docs.get(paths[i]),guard=write.currentDocument;
        if(before?guard.updateTime!==before.updateTime:guard.exists!==false)
          return reply({error:{status:guard.exists===false?'ALREADY_EXISTS':'FAILED_PRECONDITION'}},400);
        if(write.updateMask)assert.deepEqual(write.updateMask.fieldPaths,Object.keys(write.update.fields));
      }
      return reply({writeResults:writes.map((write,i)=>{
        if(write.verify)return {};
        if(write.delete){docs.delete(paths[i]);return {};}
        const old=write.updateMask?docs.get(paths[i]).fields:{};
        return {updateTime:put(paths[i],{...old,...write.update.fields}).updateTime};
      })});
    }
    vm.runInNewContext(source,{window,fetch,location:{href:'https://example.invalid/'},URL,
      AbortController,setTimeout,clearTimeout,sessionStorage:{removeItem(){}}});
    if(role)await window.ClassCloud[role+'Login'](code,'fixture');
    return window.ClassCloud;
  }
  return {docs,commits,reads,signIn,put};
}

test('only enrolled classmates and teachers can open a park, and sign-out retires the handle',async()=>{
  const s=server();
  for(const options of [{role:null},{preview:true}]){
    const api=await s.signIn('one',options);
    assert.throws(()=>api.garden());
  }
  const api=await s.signIn('one',{course:'g12'});
  assert.throws(()=>api.garden('g11'));
  const g=api.garden();
  assert.equal(g.course,'g12');
  api.logout();
  await assert.rejects(g.read());
  await assert.rejects(g.place('swing'));
  const teacher=await s.signIn('teacher',{role:'teacher'});
  assert.throws(()=>teacher.garden('../members'));
  const view=teacher.garden('g12');
  await assert.rejects(view.save({nickname:'Test'}));
  await assert.rejects(view.place('swing'));
  assert.equal(s.reads.length+s.commits.length,0);
  assert.deepEqual(plain(await view.read()),{profiles:[]});
  assert.deepEqual(s.reads,['/classGardens/g12/profiles','/classGardens/g12/verified','/members']);
});

test('anonymous placement is atomic and subsequent profile edits can never move the object',async()=>{
  const s=server(),g=(await s.signIn()).garden();
  assert.equal(g.uid,'one');
  assert.deepEqual(plain(await g.place('boat')),{profiles:[
    {id:'one',nickname:'',avatar:'fern',github:'',object:'boat',verified:''}
  ]});
  assert.deepEqual(s.commits[0].map(w=>w.currentDocument),[{exists:false},{exists:false}]);
  assert.deepEqual(s.docs.get(root+'plots/boat').fields,{owner:str('one')});
  const result=await g.save({nickname:'Birch',avatar:'daisy',github:'Mock-1'});
  assert.deepEqual(s.docs.get(root+'profiles/one').fields,{
    nickname:str('Birch'),avatar:str('daisy'),github:str('Mock-1'),object:str('boat')
  });
  assert.equal(result.profiles[0].object,'boat');
  result.profiles[0].object='';
  await assert.rejects(g.place('swing'),conflict);
  assert.equal(s.commits.length,2);
});

test('only a matching trusted handle earns verification and student requests cannot forge identity',async()=>{
  const s=server(),g=(await s.signIn()).garden();
  for(const input of [{id:'two'},{object:'boat'},{verified:'tester'},{avatar:'./icon.png'},
    {nickname:'<img>'},{nickname:'n'.repeat(25)},{nickname:'CS-AAAABBBB'},{github:'x--y'},{github:'a'.repeat(40)}])
    await assert.rejects(g.save(input));
  for(const obj of ['bench','flowers','../../secret',{},''])await assert.rejects(g.place(obj));
  assert.equal(s.commits.length+s.reads.length,0);
  s.put(root+'verified/one',{github:str('Mock-1')});
  const result=await g.save({nickname:'Birch',avatar:'moon',github:'mock-1'});
  assert.equal(result.profiles[0].verified,'');
  assert.equal((await g.save({github:'Mock-1'})).profiles[0].verified,'Mock-1');
  const changed=(await g.save({github:'Another'})).profiles[0];
  assert.equal(changed.verified,'');
  assert.equal(changed.nickname,'Birch');
  assert.equal(changed.avatar,'moon');
  assert.equal(s.commits.length,3);
  assert.ok(s.commits.every(writes=>writes.length===1&&writes[0].update.name.endsWith(root+'profiles/one')));
});

test('teacher review joins codes to existing profiles in this class only, never to student responses',async()=>{
  const s=server(),student=(await s.signIn()).garden();
  await student.save({nickname:'Pine',github:'Demo-1'});
  const member={role:str('student'),code:str('CS-0000AAAA')};
  s.put('/members/one',member); // Legacy G11 enrolment without a course field.
  s.put('/members/waiting',member);
  s.put('/members/other',{...member,course:str('g12')});
  s.put('/members/test',{...member,preview:{booleanValue:true}});
  const view=(await s.signIn('staff',{role:'teacher'})).garden('g11');
  for(const id of ['other','staff','test','orphan'])s.put(root+'profiles/'+id,s.docs.get(root+'profiles/one').fields);
  const people=await view.read();
  assert.deepEqual(plain(people),{profiles:[{id:'one',nickname:'Pine',avatar:'fern',object:'',
    github:'Demo-1',verified:'',code:'CS-0000AAAA'}]});
  for(const id of ['other','staff','test','orphan','waiting','../one'])await assert.rejects(view.verify(id,'Demo-1'));
  await assert.rejects(view.verify('one','demo-1'),conflict);
  await assert.rejects(view.verify('one',''),conflict);
  await assert.rejects(student.verify('one','Demo-1'),/teachers/);
  await assert.rejects(student.verify('one',''),/teachers/);
  assert.equal(s.commits.length,1);
  assert.ok((await student.read()).profiles.every(p=>!Object.hasOwn(p,'code')));
  assert.equal(s.reads.filter(p=>p==='/members').length,1);
});

test('approval and revocation guard the reviewed versions and do not touch a profile or its plot',async()=>{
  const s=server(),student=(await s.signIn()).garden();
  await student.place('kite');
  await student.save({github:'Demo-1'});
  const staff=await s.signIn('staff',{role:'teacher'}),teacher=staff.garden(),second=staff.garden();
  await Promise.all([teacher.read(),second.read()]);
  const path=root+'verified/one',profile=root+'profiles/one',plot=root+'plots/kite';
  const original=s.docs.get(profile),object=s.docs.get(plot);
  const result=await teacher.verify('one','Demo-1');
  assert.equal(result.profiles[0].verified,'Demo-1');
  assert.equal(result.profiles[0].code,'CS-AAAABBBB');
  assert.deepEqual(s.docs.get(path).fields,{github:str('Demo-1')});
  assert.equal(s.docs.get(profile),original);
  assert.deepEqual(s.commits.at(-1)[0].currentDocument,{exists:false});
  assert.deepEqual(s.commits.at(-1)[1].currentDocument,{updateTime:original.updateTime});
  await assert.rejects(second.verify('one','Demo-1'),conflict);
  assert.equal((await student.read()).profiles[0].verified,'Demo-1');
  await second.read();
  await student.save({github:'Demo-2'});
  assert.equal((await student.read()).profiles[0].verified,'');
  await assert.rejects(teacher.verify('one','Demo-1'),conflict);
  const pending=(await teacher.read()).profiles[0];
  assert.equal(pending.verified,'Demo-1');
  assert.equal(pending.github,'Demo-2');
  await teacher.verify('one','Demo-2');
  await assert.rejects(second.verify('one',''),conflict);
  assert.equal(s.docs.get(path).fields.github.stringValue,'Demo-2');
  await student.save({github:''});
  const changed=s.docs.get(profile),latest=s.docs.get(path);
  await teacher.read();
  assert.equal((await teacher.verify('one','')).profiles[0].verified,'');
  assert.deepEqual(s.commits.at(-1),[{delete:latest.name.replace('mock/documents',
    'projects/__PUBLIC_PROJECT__/databases/(default)/documents'),currentDocument:{updateTime:latest.updateTime}}]);
  assert.ok(!s.docs.has(path));
  assert.equal(s.docs.get(profile),changed);
  assert.equal(s.docs.get(plot),object);
  staff.logout();
  await assert.rejects(teacher.verify('one','Demo-1'),{expired:true});
});

test('races on the same plot and stale tabs never overwrite another student or newer profile',async()=>{
  const s=server(),api=await s.signIn(),one=api.garden(),stale=api.garden(),two=(await s.signIn('two')).garden();
  await Promise.all([one.read(),two.read()]);
  await one.place('books');
  await assert.rejects(two.place('books'),conflict);
  assert.equal(s.docs.has(root+'profiles/two'),false);
  assert.deepEqual(s.docs.get(root+'plots/books').fields,{owner:str('one')});
  await two.save({nickname:'Pine'});
  const secondTab=(await s.signIn('two')).garden();
  await secondTab.read();
  await two.save({nickname:'Maple'});
  await assert.rejects(secondTab.place('kite'),conflict);
  assert.equal(s.docs.has(root+'plots/kite'),false);
  await stale.read();
  await one.save({nickname:'Oak'});
  await assert.rejects(stale.save({nickname:'Stale'}),conflict);
  assert.deepEqual(s.docs.get(root+'profiles/one').fields.nickname,str('Oak'));
  assert.deepEqual(s.docs.get(root+'profiles/two').fields.nickname,str('Maple'));
  await secondTab.read();
  await secondTab.place('kite');
  assert.deepEqual(s.commits.at(-1)[0].update.fields,{object:str('kite')});
  assert.deepEqual(s.docs.get(root+'profiles/two').fields.nickname,str('Maple'));
});
