'use strict';

// For the teacher's existing check queue only. Lower ordinals come first.
// Each call considers one submission. Only fixed labels and question indexes
// leave this module. It never selects a grade or schedules a new check.
window.VerificationPriority=(()=>{
  const stages=['now','day2','day7'];
  function assess(course,sheet,version,next){
    if(!version||next?.type==='waiting'||!['g11','g12'].includes(course)||
      sheet?.course!==course||!Array.isArray(sheet.questions))return null;
    const {Weekly:W,WeeklyVariants:V,WeeklyProcess:P}=window;
    const checks=version.checks||{},tasks=version.tasks||{};
    // A teacher may omit the independent prompt for an individual answer.
    const valid=q=>Number.isInteger(q)&&q>=0&&q<sheet.questions.length&&
      (!sheet.checkable||sheet.checkable[q]===true);
    const observed=c=>c&&(c.outcome==='shown'||c.outcome==='support');
    const result=(priority,reason,question)=>({priority,reason,question});

    // An unanswered request on a follow-up takes precedence over the
    // submission. A reply alone is never an independent demonstration.
    const stage=next?.stage;
    if(W.delayed(stage)){
      const task=tasks[stage],check=checks[stage];
      const q=task?.question??check?.question;
      if(task?.reply?.stuck===true&&(!task.state||task.state==='answered')&&!observed(check)&&valid(q)&&
        (!check||check.question===q)&&(task.version==null||task.version===version.version)){
        return result(1,'Help requested on the follow-up.',q);
      }
    }
    const process=P?.valid(sheet,version.process)?version.process.map(P.decode):[];
    if(!stages.some(k=>observed(checks[k]))){
      // A saved check pins its question even before the outcome is recorded.
      const pinned=stages.map(k=>checks[k]).find(Boolean);
      const q=process.findIndex((r,i)=>r.ready===3&&valid(i)&&(!pinned||pinned.question===i));
      return q<0?null:result(1,'Help requested on the submission.',q);
    }

    let gap=null;
    for(const key of stages){
      const check=checks[key];
      if(!observed(check)||!valid(check.question))continue;
      if(check.outcome==='support'){
        gap={check,key};
      }else if(gap){
        // The latest observation can be a success even when the original
        // skill still lacks a comparable follow-up. Explain both on the row.
        const same=check.question===gap.check.question&&(gap.check.focus||'')===(check.variant||'');
        if(!same){
          gap.reason='The student succeeded on a different task. Recheck the original skill.';
          continue;
        }
        if(!(gap.key==='now'?V.comparable(version,key):V.matched(version,key))){
          const elapsed=Date.parse(check.first||check.received)-Date.parse(checks.now?.received);
          gap.reason=elapsed<W.stages[key]*86400000
            ?'The student succeeded early. Check again after the full interval.'
            :'The student succeeded. A matching follow-up is still due.';
          continue;
        }
        // A learner can also need support for the first time on Day 2
        // after a successful classroom observation.
        gap=null;
      }
    }
    if(!gap)return null;
    const q=gap.check.question;
    // Only pair the written result with that very question. An early or
    // different follow-up can justify practice, but not a matched comparison.
    if(gap.key==='now'||V.matched(version,gap.key)){
      const max=sheet.maxima?.[q];
      if(Number.isInteger(max)&&max>0&&version.feedback?.marks?.[q]===max)
        return result(2,gap.reason||'Full marks. The teacher check showed a need for practice.',q);
      if(process[q]&&process[q].last===P.full&&window.WeeklyPython?.match(course,sheet.questions[q]))
        return result(2,gap.reason||'Code passed all checks. The teacher check showed a need for practice.',q);
    }
    return result(3,gap.reason||'The teacher marked this for more practice.',q);
  }
  return Object.freeze({assess});
})();
