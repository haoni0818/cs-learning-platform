'use strict';

// Explicit matches for the 28 machine-checked tasks in round1. A shared
// unit or source number alone is not evidence of practising the same skill.
window.P3Pairs=(()=>{
  const map=Object.freeze({
    'd13-63_1':['13-68','13-67','13-66'],
    'd13-83_1':['13-78','13-80','13-85'],
    'd13-83_2':['13-81','13-84','13-80'],
    'd13-97_1':['13-94','13-95'],
    'd14-21_1':['14-24'],
    'd14-33_1':['14-30','14-31'],
    'd15-15_1':['15-14','15-11','15-12'],
    'd15-50_1':['15-48','15-73'],
    'd15-58_1':['15-57'],
    'd15-70_1':['15-79','15-68','15-66'],
    'd15-74_1':['15-47','15-72','15-73'],
    'd15-77_1':['15-59','15-55','15-76'],
    'd15-78_1':['15-79','15-66','15-65','15-68','15-67'],
    'd16-09_1':['16-06_2','16-07'],
    'd16-17_1':['16-14','16-15','16-16'],
    'd16-22_1':['16-20'],
    'd16-22_2':['16-19','16-21'],
    'd16-30_1':['16-27_2','16-27'],
    'd16-35_1':['16-32','16-32_2','16-33'],
    'd16-40_1':['16-38','16-41'],
    'd16-49_1':['16-47','16-46'],
    'd16-53_1':['16-50','16-51','16-52'],
    'd16-68_1':['16-66','16-67'],
    'd16-72_1':['16-70','16-69','16-82'],
    'd16-72_2':['16-71','16-73','16-74'],
    'd16-76_1':['16-73','16-74','16-75','16-69'],
    'd17-12_1':['17-10','17-11'],
    'd17-49_1':['17-47']
  });
  const tasks=Object.freeze(Object.keys(map));
  const links=new Map(tasks.map(k=>[k,map[k].map(s=>'f'+s+(s.includes('_')?'':'_1'))]));
  const matches=(task,card)=>links.get(task)?.includes(card)===true;
  const valid=r=>!!r&&tasks.includes(r.task)&&['known','again'].includes(r.rating)&&
    ['first','fixed','miss','help'].includes(r.outcome);

  // Only the first attempt in this account qualifies. Keep the event in
  // this round, separate from the mutable review schedule, until settled.
  function track(task,done,previous){
    if(previous||!tasks.includes(task))return null;
    const pair=done.filter(x=>matches(task,x.item.key));
    if(!pair.length||!pair.every(x=>x.last==='known'||x.last==='again'))return null;
    const rating=pair.every(x=>x.last==='known')?'known':'again';
    let first,help=false,fixed=false,blocked=false;
    function see(mark,saved=true){
      if(!saved){blocked=true;return}
      if(!first&&['first','miss','shown'].includes(mark))first=mark;
      if(mark==='shown')help=true;
      if(first==='miss'&&mark==='corrected'&&!help)fixed=true;
    }
    function result(){
      if(!first||blocked)return null;
      const outcome=first==='shown'?'help':first==='first'?'first':fixed?'fixed':'miss';
      return {task,rating,outcome};
    }
    return {see,result};
  }
  return Object.freeze({matches,tasks,valid,track});
})();
