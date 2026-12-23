// Report rehearsal only. Simulate the same save / submit / observe calls
// as the class client. Never include this cohort in the release build.
db=weeklyFixture(Array.from({length:11},(_,i)=>({
  uid:'fictional-'+i,code:'CS-'+(0x10000000+i).toString(16).toUpperCase(),role:'student',course:'g12'
})));
account=db.members[3];
offset=-19;
async function reportLab(){
  const P=window.WeeklyProcess;
  const correctQueue=firstDraft.replace('self.front + self.count\n        if rear >= len(self.jobs):\n            return False',
    '(self.front + self.count) % len(self.jobs)');
  const correctLog='def set_page(self, page):\n    if 0 <= page <= self.pages:\n        self.page = page\n        return True\n    return False';
  account=db.members[3];
  const sheets=await api.sheets();
  for(const week of [2,3]){
    const s=sheets.find(s=>s.week===week),q=week===2,day=q?-17:-9;
    const task=window.WeeklyPython.match('g12',s.questions[0]);
    if(task.id!==(q?'queue':'bookmark'))throw Error('Check the demo tasks');
    const learners=db.members.slice(4,q?14:13);
    const ok=q?correctQueue:correctLog,bad=q?firstDraft:correctLog.replace('<= self.pages','< self.pages');
    const miss=q?'11101':'10111';
    for(const [i,student] of learners.entries()){
      offset=day;
      account=student;
      const pupil=weekly('g12');
      const fails=q?i===4||i===5:i===2;
      const first=i<(q?6:4)?miss:P.full,again=i<(q?5:4),stale=i===8;
      const error=i%3===1?1:0,checks=again?2:1;
      const r={time:12+3*i,ready:[1,1,2,1,3,2,1,1,3][i],hard:[3,3,5,2,1,3,5,4,1][i],
        runs:checks+error+1,errors:error,checks,first,last:stale?'-':fails?miss:P.full,
        retry:+again,hint:+(i%2===0),trace:[2,3,1,1,4,0,1,1,0][i],review:[2,1,0][i%3]};
      async function handIn(n,text,code){
        const saved=await pupil.save(s,n,[text],null);
        await pupil.submit(s,n,[text],saved.stamp,[['none','debug','none','hint','generated'][i%5]],code?[code]:undefined);
      }
      if(i===3)await handIn(1,bad);
      await handIn(i===3?2:1,fails?bad:ok,i<9?P.encode(r):undefined);
    }
    account=db.members[3];
    const {students}=await api.roster(s);
    for(const [i,{code}] of learners.entries()){
      const v=students.find(r=>r.code===code).versions.at(-1);
      offset=day;
      if(v.version===2)await api.returnWork(s,code,1,{marks:[2],comment:'Try the boundary case.'});
      const mark=v.answers[0]===bad?2:s.maxima[0];
      await api.returnWork(s,code,v.version,{marks:[mark],comment:'Show the key step.'});
      if(i===7||i===9)continue;
      const needs=(q?[0,1,4,5,8]:[0,2,8]).includes(i);
      const observe=(stage,shown)=>api.assess(s,code,v.version,{stage,question:0,outcome:shown?'shown':'support'});
      await observe('now',!needs);
      if(i===8)continue;
      offset=day+3;
      await observe('day2',!needs||i===1||i===0);
      offset=day+8;
      await observe('day7',q?i!==5:i!==6);
    }
  }
  offset=0;
}
