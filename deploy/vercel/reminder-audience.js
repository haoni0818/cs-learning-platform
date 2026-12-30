'use strict';

// Operates only on class-only teacher snapshots. The caller supplies the active
// codes in scope and today's Shanghai day number. Never infer an audience from
// a missing selection, a failed read or an empty object.
window.ReminderAudience=(()=>{
  const codeOK=code=>typeof code==='string'&&/^CS-[A-Z0-9]{8}$/.test(code);
  const dayOK=day=>Number.isSafeInteger(day)&&day>0&&day<3000000;
  const date=s=>typeof s==='string'&&/^20\d\d-\d\d-\d\d$/.test(s)&&Number.isFinite(Date.parse(s))&&
    new Date(s).toISOString().slice(0,10)===s?Date.parse(s)/86400000:null;
  const stop=(status,unknown=[])=>({status,eligible:[],unknown});
  function select({course,codes,today},check){
    if(!['g11','g12'].includes(course)||!Array.isArray(codes)||!codes.length||
        !Array.from(codes).every(codeOK))return stop('no-scope');
    const scope=[...new Set(codes)];
    if(!dayOK(today))return stop('unavailable',scope);
    const done=check();
    if(typeof done==='string')return stop(done,done==='unavailable'?scope:[]);
    const result=stop('ready');
    for(const code of scope){
      const value=done(code);
      if(value===false)result.eligible.push(code);
      else if(value!==true)result.unknown.push(code);
    }
    return result;
  }

  function daily(options={}){
    const {course,today,goals,attendance}=options;
    return select(options,()=>{
      const A=window.TeacherAttendance;
      if(!A||!Array.isArray(goals)||!Array.isArray(attendance?.rows)||
          attendance.today!==today||attendance.week!==A.monday(today)||!dayOK(attendance.startsAt)||
          (attendance.course!=null&&attendance.course!==course))return 'unavailable';
      if(today<attendance.startsAt)return 'not-started';
      if(window.GoalWeek.optional(today))return 'closed';
      const target=window.GoalWeek.targetFor(today);
      // Reuse the register's validation for raw readAttendance records,
      // including make-up limits and the matching normal-day receipt.
      let register;
      try{
        register=attendance.byCode?attendance:A.summary(attendance,course,attendance.week);
      }catch{return 'unavailable';}
      if(typeof register.byCode?.get!=='function')return 'unavailable';
      const latest=new Map();
      for(const row of goals){
        if(row?.course!==course||row.preview===true)continue;
        latest.set(row.code,latest.has(row.code)?null:row);
      }
      return code=>{
        const row=register.byCode.get(code),goal=latest.get(code);
        if(!row||row.code!==code||!goal||typeof row.doneToday!=='boolean'||
            !Number.isInteger(row.count)||row.count<0||row.count>today-attendance.week+1||
            row.remaining!==Math.max(0,target-row.count))return null;
        for(const key of ['daily','card']){
          const day=goal[key+'Day'];
          if(typeof goal[key]!=='boolean'||(day!=null&&(!dayOK(day)||day>today))||
              (Object.hasOwn(goal,key+'Day')&&goal[key]!== (day===today)))return null;
        }
        // The register can have seen both goals after the Daily view loaded.
        return row.doneToday||row.pending===true||row.remaining===0||(goal.daily&&goal.card);
      };
    });
  }

  function homework(options={}){
    const {course,today,report}=options;
    return select(options,()=>{
      if(!report||report.course!==course||report.unavailable)return 'unavailable';
      const open=report.open===undefined?options.open:report.open;
      if(open===false)return 'closed';
      const due=date(report.due===undefined?options.due:report.due);
      const start=report.startsAt===undefined?options.startsAt:report.startsAt;
      if(open!==true||due===null)return 'unavailable';
      if(today>due)return 'expired';
      // Some teacher bundles omit the G11 calendar. An open sheet may have
      // been published in advance. Keep the receipt chart but withhold its
      // audience until the planned start can be checked.
      if(course==='g11'&&report.year===2026&&report.week>1&&start===undefined&&
          !window.G11Plan?.weeks?.[report.week-1])return 'unavailable';
      if(start!==undefined&&(date(start)===null||date(start)>due))return 'unavailable';
      if(start!==undefined&&date(start)>today)return 'not-started';
      // The trend combines both Week 1 rosters and weekly scoreSeries.
      // "submitted" means a confirmed version, regardless of any later edits.
      if(report.byCode&&typeof report.byCode==='object'&&!Array.isArray(report.byCode)){
        return code=>{
          const row=report.byCode[code];
          if(!Object.hasOwn(report.byCode,code)||row?.preview===true||row?.unavailable||
              row?.graded===true&&row.submitted!==true)return null;
          return row?.submitted;
        };
      }
      // A raw weekly report needs the matching scoreSeries roster. Absence
      // from a receipt list alone says nothing about class membership.
      if(!Array.isArray(report.codes)||!report.codes.every(codeOK)||!Array.isArray(report.received))
        return 'unavailable';
      const roster=new Set(report.codes),submitted=new Set();
      for(const receipt of report.received){
        if(!roster.has(receipt?.code)||!Number.isInteger(receipt.version)||receipt.version<1||
            receipt.version>10||submitted.has(receipt.code))return 'unavailable';
        submitted.add(receipt.code);
      }
      return code=>roster.has(code)?submitted.has(code):null;
    });
  }
  // One private draft per student per snapshot. The lookup code stays
  // outside the message. Only include homework due today or tomorrow.
  function drafts(options={}){
    const {today,reports}=options;
    const due=new Map(),checkIns=daily(options);
    for(const code of checkIns.eligible){
      const goal=options.goals.find(row=>row?.code===code&&row.course===options.course&&row.preview!==true);
      due.set(code,{daily:[!goal.daily&&'Daily practice',!goal.card&&'one flashcard'].filter(Boolean).join(' and ')});
    }
    for(const report of Array.isArray(reports)?reports:[]){
      const deadline=date(report?.due);
      if(deadline===null||deadline<today||deadline>today+1)continue;
      for(const code of homework({...options,report}).eligible){
        const tasks=due.get(code)||{};
        tasks[deadline===today?'tonight':'tomorrow']=true;
        due.set(code,tasks);
      }
    }
    return Array.from(due,([code,tasks])=>{
      const lines=['CS 9618 reminder'];
      if(tasks.daily)lines.push('Finish today’s check-in with '+tasks.daily+' → https://learn9618.web.app/#today');
      if(tasks.tonight||tasks.tomorrow){
        const when=[tasks.tonight&&'today',tasks.tomorrow&&'tomorrow'].filter(Boolean).join(' and ');
        lines.push('Submit your homework due '+when+' → https://learn9618.web.app/#homework');
      }
      return {code,message:lines.join('\n')};
    });
  }
  return Object.freeze({daily,homework,drafts});
})();
