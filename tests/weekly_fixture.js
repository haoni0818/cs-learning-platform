'use strict';

// A deterministic, in-memory subset of the document API for tests and the
// offline walk-through. This models atomic writes, not a Firestore emulator.
function weeklyFixture(extraMembers=[]){
  const docs=new Map(),log=[];
  const str=stringValue=>({stringValue});
  const members=[
    {uid:'example-g11',code:'CS-AAAAAAAA',role:'student',course:'g11'},
    {uid:'example-peer',code:'CS-BBBBBBBB',role:'student',course:'g11'},
    {uid:'example-g12',code:'CS-CCCCCCCC',role:'student',course:'g12'},
    {uid:'example-teacher',code:'CS-DDDDDDDD',role:'teacher',course:'g11'},
    ...extraMembers
  ];
  for(const m of members){
    const key='members/'+m.uid;
    docs.set(key,{name:key,fields:{code:str(m.code),role:str(m.role),course:str(m.course)}});
  }
  const copy=x=>JSON.parse(JSON.stringify(x));
  const failure=status=>{throw Object.assign(Error('Fixture'),{status});};
  let serial=0,loseResponse=false;
  function list(collection){
    log.push('LIST '+collection);
    return copy([...docs].filter(([path])=>path.startsWith(collection+'/')&&
      !path.slice(collection.length+1).includes('/')).map(([,row])=>row));
  }
  function read(path){
    log.push('GET '+path);
    if(!docs.has(path))failure(404);
    return copy(docs.get(path));
  }
  function query(path,body,actor){
    const {from,where}=body.structuredQuery,{field,op,value}=where.fieldFilter;
    const collection=path.replace(/:runQuery$/,'')+'/'+from[0].collectionId;
    const name=field.fieldPath;
    if(!/^classWeeks\/g1[12]\/retests$/.test(collection)||op!=='EQUAL'||
      (actor.role==='student'?(name!=='uid'||value.stringValue!==actor.uid||
        collection.split('/')[1]!==actor.course):name!=='sheet'))failure(403);
    const data=list(collection).filter(d=>d.fields[name].stringValue===value.stringValue);
    return data.length?data.map(document=>({document})):[{readTime:new Date().toISOString()}];
  }
  function commit(writes,actor){
    const now=new Date(Date.now()+serial++).toISOString();
    const pending=new Map(docs);
    const writeResults=[];
    for(const {update,delete:del,currentDocument:pre,updateTransforms,updateMask} of writes){
      const name=update?.name||del;
      const path=name.split('/documents/').at(-1);
      log.push((del?'DELETE ':'WRITE ')+path);
      const old=docs.get(path);
      if(!pre||pre.exists===false&&old||pre.updateTime&&pre.updateTime!==old?.updateTime)failure(409);
      if(del){pending.delete(path);writeResults.push({});continue;}
      if(updateTransforms?.[0]?.setToServerValue!=='REQUEST_TIME')failure(400);
      const type=path.split('/')[4],base=path.split('/').slice(0,4).join('/');
      if(type==='drafts'||type==='versions'){
        if(!docs.get(base)?.fields.open.booleanValue)failure(403);
        const f=update.fields,uid=f.uid.stringValue,n=Number(f.version.integerValue);
        if(n>1&&!docs.has(base+'/versions/'+uid+'_'+(n-1)))failure(403);
        if(type==='drafts'&&docs.has(base+'/versions/'+uid+'_'+n))failure(409);
        if(type==='versions'){
          const previous=docs.get(base+'/drafts/'+uid);
          if(!previous||previous.fields.version.integerValue!==String(n)||
            JSON.stringify(previous.fields.answers)!==JSON.stringify(f.answers)||
            !writes.some(w=>w.delete?.endsWith('/'+base+'/drafts/'+uid)))failure(403);
        }
      }
      if(type==='checks'){
        const f=update.fields,n=f.version.integerValue;
        const receipt=docs.get(base+'/versions/'+f.uid.stringValue+'_'+n);
        const delay={now:0,day2:2,day7:7}[f.stage.stringValue];
        if(!receipt||Date.parse(now)<Date.parse(receipt.fields.received.timestampValue)+delay*86400000)failure(403);
      }
      if(path.split('/')[2]==='retests'){
        const patch=update.fields,state=patch.state?.stringValue;
        if(!old){
          const f=patch,n=f.version.integerValue,k=f.uid.stringValue+'_'+n+'_';
          const prefix=path.split('/').slice(0,2).join('/')+'/sheets/'+f.sheet.stringValue+'/checks/'+k;
          const first=docs.get(prefix+'now'),stage=f.stage.stringValue;
          if(actor?.role!=='teacher'||!first||!pending.has(prefix+stage)||state!=='sent'||
            Date.parse(now)<Date.parse(first.fields.received.timestampValue)+(stage==='day2'?2:7)*86400000)failure(403);
        }else if(actor?.role==='student'){
          if(old.fields.uid.stringValue!==actor.uid||old.fields.state.stringValue!=='sent'||state!=='answered')failure(403);
        }else if(patch.solution){
          if(old.fields.solution||old.fields.state.stringValue!=='answered')failure(403);
        }else if(old.fields.state.stringValue!=='sent'||state!=='closed')failure(403);
      }
      const row=copy(update);row.createTime=old?.createTime||now;row.updateTime=now;
      if(updateMask){
        row.fields=copy(old.fields);
        for(const k of updateMask.fieldPaths)row.fields[k]=copy(update.fields[k]);
      }
      row.fields[updateTransforms[0].fieldPath]={timestampValue:now};
      pending.set(path,row);writeResults.push({updateTime:now,transformResults:[{timestampValue:now}]});
    }
    docs.clear();for(const [p,d] of pending)docs.set(p,d);
    if(loseResponse){loseResponse=false;failure(503);}
    return {writeResults};
  }
  return {docs,log,members,read,list,query,commit,loseNext(){loseResponse=true;}};
}
if(typeof module!=='undefined')module.exports=weeklyFixture;
