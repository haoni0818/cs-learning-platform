'use strict';
// Phase 1 aggregate dashboard: whole-class numbers only, never a ranking
// and never a per-student list. Pure computation over data the teacher
// surface already has — no new collection, and the metrics switch stays
// off by default (docs/METRICS.md).
//
// Two sources, labelled on every card so they are never confused:
//  - "Weekly counters": GET /v1/teacher/metrics (metrics.py dashboard()).
//    Anonymous weekly aggregates; only present once collection is enabled
//    after the privacy review.
//  - "Verification snapshot": GET /v1/teacher/verification-queue rows,
//    folded to class totals here. Current states, not attempt history.
// A metric prefers the weekly counters when that week carries the events
// behind it; the snapshot only fills in while collection is off or empty,
// so a suppressed small sample is never circumvented by switching source.
//
// Small-sample suppression: any metric whose sample (denominator) is
// below MIN_SAMPLE is hidden behind "Sample too small" and its value is
// dropped, not merely unrendered. This is stricter than the server floor
// in metrics.py (MIN_SAMPLE 3) on purpose for a class-facing board.
window.AggregateStats=(()=>{
  const MIN_SAMPLE=5;
  const OPEN_STATES=['failed','overdue','due'];
  const KNOWN_STATES=[...OPEN_STATES,'scheduled','passed'];

  const finite=value=>typeof value==='number'&&Number.isFinite(value)?value:null;
  const count=value=>{
    const n=finite(value);
    return n==null||n<0?null:Math.floor(n);
  };
  function median(values){
    const sorted=[...values].sort((a,b)=>a-b);
    if(!sorted.length)return null;
    const mid=Math.floor(sorted.length/2);
    return sorted.length%2?sorted[mid]:(sorted[mid-1]+sorted[mid])/2;
  }
  // Monday (UTC date math on ISO strings, no timezone drift) of the
  // Mon-Sun week containing an ISO day, or null for malformed input.
  function weekStart(day){
    if(typeof day!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(day))return null;
    const date=new Date(day+'T00:00:00Z');
    if(Number.isNaN(date.getTime())||date.toISOString().slice(0,10)!==day)return null;
    date.setUTCDate(date.getUTCDate()-((date.getUTCDay()+6)%7));
    return date.toISOString().slice(0,10);
  }
  const inSameWeek=(day,anchor)=>{
    const start=weekStart(anchor);
    if(!start||!weekStart(day))return false;
    return weekStart(day)===start;
  };

  // One card. value is nulled when suppressed or unavailable so callers
  // cannot render a number the suppression rule meant to hide.
  function card(key,label,{value,sample,format,source,detail,emptyDetail}){
    const n=count(sample);
    if(value==null||!n){
      return {key,label,value:null,display:'—',sample:n,suppressed:false,
        available:false,source,detail:emptyDetail||detail};
    }
    if(n<MIN_SAMPLE){
      return {key,label,value:null,display:'Sample too small',sample:n,
        suppressed:true,available:false,source,
        detail:'Hidden until at least '+MIN_SAMPLE+' are in the sample, so a small group cannot be picked out.'};
    }
    return {key,label,value,display:format(value),sample:n,suppressed:false,
      available:true,source,detail};
  }
  const percent=value=>Math.round(value*100)+'%';
  const perStudent=value=>String(Math.round(value*100)/100);
  const plain=value=>String(Math.round(value*10)/10);

  function latestWeek(metrics){
    const weeks=Array.isArray(metrics?.weeks)?metrics.weeks.filter(w=>w&&typeof w==='object'):[];
    return weeks.length?[...weeks].sort((a,b)=>String(a.week).localeCompare(String(b.week))).at(-1):null;
  }

  // input: {day, members:[{view}|view], queueRows:[{view,state,last_on}],
  //         metrics:{enabled,weeks:[metrics.py dashboard row]}}
  // Every field is optional; missing data degrades to "—" cards.
  function compute(input){
    if(!input||typeof input!=='object')input={};
    const roster=new Set((Array.isArray(input.members)?input.members:[])
      .map(m=>typeof m==='string'?m:m?.view).filter(v=>typeof v==='string'&&v));
    const rows=(Array.isArray(input.queueRows)?input.queueRows:[])
      .filter(r=>r&&roster.has(r.view)&&KNOWN_STATES.includes(r.state));
    const week=latestWeek(input.metrics);
    const counts=week&&typeof week.counts==='object'&&week.counts?week.counts:{};
    const weekLabel=week?.week?'Weekly counters · '+week.week:'Weekly counters';
    const snapshot='Verification snapshot';

    // North star: delayed independent wins per active student, per week.
    // Snapshot fallback: checks passed this Mon-Sun week divided by the
    // students who have any check in the system (the engaged group).
    let northStar;
    if(week&&count(week.active_students)!=null){
      northStar=card('northStar','Delayed wins per active student',{
        value:finite(week.north_star_delayed_wins_per_active_student),
        sample:week.active_students,format:perStudent,source:weekLabel,
        detail:'Independent checks passed in a later week, per active student this week.',
        emptyDetail:'No active-student count in the latest weekly counters yet.'});
    }else{
      const engaged=new Set(rows.map(r=>r.view));
      const passedThisWeek=rows.filter(r=>r.state==='passed'&&inSameWeek(r.last_on,input.day)).length;
      northStar=card('northStar','Delayed wins per active student',{
        value:engaged.size&&weekStart(input.day)?passedThisWeek/engaged.size:null,
        sample:engaged.size,format:perStudent,source:snapshot,
        detail:'Independent checks passed this week, per student with checks in the system.',
        emptyDetail:'No independent checks yet. They are scheduled from mistakes in daily, chapter and paper work.'});
    }

    // Correction completion exists only in the anonymous counters; the
    // queue carries check states, not correction starts, so there is no
    // honest snapshot version of this card.
    const correctionStarts=count(counts.correction_start);
    const correction=card('correction','Corrections completed',{
      value:week?finite(week.correction_completion_rate):null,
      sample:correctionStarts,format:percent,source:weekLabel,
      detail:'Corrections completed out of corrections started this week.',
      emptyDetail:input.metrics?.enabled===false
        ?'Needs the anonymous weekly counters, which are off until the privacy review approves collection.'
        :'No corrections started in the weekly counters yet.'});

    // Delayed pass rate: weekly delayed_check_result outcomes, else the
    // current-state share passed / (passed + failed) from the queue.
    let delayedPass;
    const delayedEvents=count(counts.delayed_check_result);
    if(week&&delayedEvents){
      delayedPass=card('delayedPass','Delayed checks passed',{
        value:finite(week.delayed_success_rate),sample:delayedEvents,
        format:percent,source:weekLabel,
        detail:'Later-week independent checks passed first try, out of all such checks this week.',
        emptyDetail:'No delayed check results in the latest weekly counters yet.'});
    }else{
      const passed=rows.filter(r=>r.state==='passed').length;
      const failed=rows.filter(r=>r.state==='failed').length;
      delayedPass=card('delayedPass','Delayed checks passed',{
        value:passed+failed?passed/(passed+failed):null,sample:passed+failed,
        format:percent,source:snapshot,
        detail:'Checks currently passed, out of checks with a result (passed or failed). Current states, not attempt history.',
        emptyDetail:'No independent check has a result yet.'});
    }

    // Backlog median: weekly due_backlog_snapshot, else the median open
    // checks (failed + overdue + due) per student across the whole
    // roster, zeros included so a quiet majority reads as quiet.
    let backlogMedian;
    if(week&&finite(week.backlog_median)!=null){
      backlogMedian=card('backlogMedian','Open checks per student (median)',{
        value:finite(week.backlog_median),sample:week.active_students,
        format:plain,source:weekLabel,
        detail:'Median due backlog per active student in the latest snapshot.',
        emptyDetail:'No backlog snapshot in the latest weekly counters yet.'});
    }else{
      const open=new Map([...roster].map(view=>[view,0]));
      for(const row of rows)if(OPEN_STATES.includes(row.state))open.set(row.view,open.get(row.view)+1);
      backlogMedian=card('backlogMedian','Open checks per student (median)',{
        value:roster.size?median([...open.values()]):null,sample:roster.size,
        format:plain,source:snapshot,
        detail:'Median failed, overdue or due-this-week checks per student, whole class including students with none.',
        emptyDetail:'No students in this class yet.'});
    }

    return {
      cards:[northStar,correction,delayedPass,backlogMedian],
      rosterSize:roster.size,
      queueRows:rows.length,
      collectionEnabled:typeof input.metrics?.enabled==='boolean'?input.metrics.enabled:null,
      week:week?.week||null,
    };
  }

  return {MIN_SAMPLE,compute,median,weekStart};
})();
