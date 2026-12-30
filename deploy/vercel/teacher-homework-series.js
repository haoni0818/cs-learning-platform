'use strict';

// Dashboard-only, read-only snapshots. No profile, answers, text feedback,
// marking drafts or per-question marks are retained in the chart data.
window.TeacherHomeworkSeries=(()=>{
  const grades=['g11','g12'];
  const sum=values=>values.reduce((total,n)=>total+n,0);
  const percent=(n,d)=>d?100*n/d:null;

  // The teacher dashboard already fetched Week 1 for marking. Reuse its
  // checked latest receipts, joined to the current, non-test roster.
  function firstWeek(course,codes){
    const junior=course==='g11';
    const header={year:2026,week:1,title:junior?'Original past papers':'Library systems',
      open:true,due:window.WeekOneReceipts?.dueFor?.(course)};
    try{
      const current=(junior?window.PaperTeacher:window.G12Teacher).trend();
      if(!current)return {...header,unavailable:true};
      const members=new Map(current.map(r=>[r.code,r]));
      if(members.size!==current.length)return {...header,unavailable:true};
      const maxima=junior?window.ClassCloud.paperMaxima:
        Object.fromEntries(window.G12Week.items.map(q=>[q.id,q.marks]));
      const entries=Object.entries(maxima);
      const below=entries.map(()=>0);
      const received=[];
      for(const code of codes){
        const row=members.get(code);
        if(!row||!Number.isInteger(row.version)||row.version<0||row.version>10)
          return {...header,unavailable:true};
        if(!row.version)continue;
        let mark=null;
        if(row.marks!=null){
          if(Object.keys(row.marks).length!==entries.length||!entries.every(([id,max])=>
            Number.isInteger(row.marks[id])&&row.marks[id]>=0&&row.marks[id]<=max))
            return {...header,unavailable:true};
          entries.forEach(([id,max],i)=>{if(row.marks[id]<max)below[i]++;});
          mark=sum(Object.values(row.marks));
        }
        received.push({code,version:row.version,mark});
      }
      return {...header,total:sum(Object.values(maxima)),maxima:Object.values(maxima),received,
        sharedBelow:below.map(n=>n>=2?n:null)};
    }catch{return {...header,unavailable:true};}
  }

  function totals(row,byCode){
    const people=Object.values(byCode);
    const checked=people.filter(r=>typeof r.demonstrated==='boolean').length;
    const demonstrated=people.filter(r=>r.demonstrated===true).length;
    const observed={checked,demonstrated,mastery:percent(demonstrated,checked)};
    if(row.unavailable)return {...row,byCode,expected:null,submitted:null,graded:null,
      mark:null,max:null,rate:null,participation:null,...observed};
    const expected=people.length,submitted=people.filter(r=>r.submitted).length;
    const marked=people.filter(r=>r.graded),graded=marked.length;
    const mark=graded?sum(marked.map(r=>r.mark)):null,max=graded*row.total;
    return {...row,byCode,expected,submitted,graded,mark,max,rate:percent(mark,max),
      participation:percent(submitted,expected),...observed};
  }

  async function load({course='all'}={}){
    if(course==='all')return (await Promise.all(grades.map(course=>load({course})))).flat();
    if(!grades.includes(course))throw Error('Choose G11 or G12.');
    const {codes,weeks}=await window.ClassCloud.weekly(course).scoreSeries();
    const weekly=weeks??[{year:null,week:null,title:'Weekly assignments',unavailable:true}];
    const sheets=[firstWeek(course,codes),...weekly];
    return sheets.map(s=>{
      const {year,week,title,open,due,total=null,unavailable=false,checksUnavailable=false}=s;
      const key=week?year+'-w'+week:null;
      // Numbering alone does not identify a scheduled revision assignment.
      const plan=course==='g11'&&year===2026&&window.G11Plan?.weeks?.[week-1];
      const startsAt=plan&&plan.due===due&&(week===1||plan.title===title)?
        window.G11Plan.iso(plan.start):s.startsAt;
      const receipts=new Map((s.received||[]).map(v=>[v.code,v]));
      const byCode=Object.fromEntries(codes.map(code=>{
        const v=receipts.get(code);
        const submitted=unavailable?null:!!v,graded=unavailable?null:v?.mark!=null;
        const demonstrated=!unavailable&&!checksUnavailable&&typeof v?.demonstrated==='boolean'?v.demonstrated:null;
        return [code,{submitted,graded,mark:v?.mark??null,max:total,demonstrated}];
      }));
      const row=totals({course,key,year,week,title,open,due,startsAt,total,unavailable,checksUnavailable},byCode);
      // Teacher overview only. Keep at most two question numbers and their
      // shared counts. Never store a student's per-question result here.
      if(row.graded>=2&&Array.isArray(s.sharedBelow)){
        row.gaps=s.sharedBelow.map((below,i)=>({question:i+1,below,max:s.maxima?.[i]}))
          .filter(g=>Number.isInteger(g.below)&&g.below>=2&&g.below<=row.graded)
          .sort((a,b)=>b.below-a.below||a.question-b.question).slice(0,2);
      }
      return row;
    }).sort((a,b)=>(a.year??Infinity)-(b.year??Infinity)||a.week-b.week);
  }

  // A student switch is a projection of the current view, with no extra reads.
  function filter(rows,code=null,course='all'){
    const selected=rows.filter(r=>course==='all'||r.course===course);
    if(!code)return selected;
    return selected.filter(r=>Object.hasOwn(r.byCode,code))
      .map(({gaps,...r})=>totals(r,{[code]:r.byCode[code]}));
  }
  return Object.freeze({load,filter});
})();
