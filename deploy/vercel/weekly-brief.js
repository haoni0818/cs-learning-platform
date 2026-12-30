'use strict';

// Fixed one-page staff handout. Use the two PDF base fonts and ASCII so it
// also works offline with no font downloads, print dialog or third party.
// Inputs are numeric aggregates, grade/week keys and public task labels.
window.WeeklyBrief=(()=>{
  const R=window.WeeklyReport;
  const ink='0.045 0.208 0.180',leaf='0.018 0.410 0.319',light='0.914 0.957 0.935';
  const grey='0.25 0.35 0.33',line='0.835 0.893 0.865',white='1 1 1',accent='0.83 0.96 0.59';
  const count=(n,d)=>d?n+' / '+d:'--';
  function pdf(reports,demo){
    const o=R.combine(reports),course=reports[0].course.toUpperCase();
    const code=o.checked>0,peak=R.hotspots(o,true)[0];
    const page=[];
    function text(x,y,str,size=11,bold=false,color=ink){
      const t=String(str).replace(/[^ -~]/g,' ').replace(/[\\()]/g,'\\$&');
      page.push('BT '+color+' rg /'+(bold?'B':'R')+' '+size+' Tf '+x+' '+(842-y)+' Td ('+t+') Tj ET');
    }
    function rect(x,y,w,h,color){
      page.push(color+' rg '+x+' '+(842-y-h)+' '+w+' '+h+' re f');
    }
    function section(y,n,title){
      text(40,y,n,11,true,leaf);
      text(70,y,title,16,true);
    }
    function metric(y,label,n,d){
      text(70,y,label,10.8);
      rect(325,y-8,121,7,line);
      if(n&&d)rect(325,y-8,(121*n/d).toFixed(2),7,leaf);
      text(462,y,count(n,d),11,true,d?ink:grey);
    }
    text(40,37,'9618    /    COMPUTER SCIENCE                                     '+course,10,true,leaf);
    rect(429,22,126,21,demo?'1 0.91 0.74':light);
    text(440,36,demo?'SIMULATED DATA':'CLASS RECORDS',10,true,demo?'0.50 0.24 0.02':leaf);
    text(39,79,'Can students explain their work?',26,true);
    const keys=reports.map(r=>r.week.replace('-w',' W'));
    const range=keys.length<=4?keys.join('   /   '):keys.length+' selected weeks from '+keys[0]+' to '+keys.at(-1);
    text(40,99,range+'     |     Latest submission per student per week',10,false,grey);
    rect(40,116,515,71,ink);
    const tiles=[['Submissions received',o.submitted,o.places],['Summaries shared',o.shared,o.submitted],
      ['Checked in class',o.observed,o.submitted]];
    tiles.forEach(([label,n,d],i)=>{
      const x=56+i*170;
      if(i)rect(x-15,130,0.6,42,'0.37 0.54 0.48');
      text(x,149,count(n,d),20,true,i===2?accent:white);
      text(x,170,label,10.4,false,white);
    });
    if(code){
      section(220,'01','From debugging to a working solution');
      metric(247,'Missed at least one initial test',o.failed,o.checked);
      metric(270,'Of these, edited and rechecked',o.retry,o.failed);
      metric(293,'Of these, passed all five tests',o.fixed,o.retry);
      text(70,316,'Submitted answers passing all five tests    '+count(o.pass,o.checked-o.stale)+
        '     Edited since checking    '+o.stale,10,true,leaf);
      if(peak)text(70,331,'Most frequent failed test ('+peak.current+')    '+peak.name.replace(' · ',' / '),10.5,false,grey);
      else if(o.stale)text(70,331,'Edited answers without a new check have no confirmed result.',10,false,grey);
    }else{
      section(220,'01','Revision and feedback');
      metric(247,'Submitted a revised version',o.revised,o.submitted);
      metric(270,'Of these, both versions marked',o.paired,o.revised);
      metric(293,'Of these, a higher final mark',o.improved,o.paired);
      text(70,316,'Marks compare the first and latest submissions on the same assignment.',10,false,grey);
      text(70,331,'Unmarked pairs are excluded. A change in marks alone cannot establish independence.',10,false,grey);
    }
    rect(40,349,515,1,line);
    section(378,'02','An independent explanation');
    metric(405,'Demonstrated the method in class',o.shown,o.observed);
    if(code&&o.pass){
      metric(428,'All tests passed and checked in class',o.passObserved,o.pass);
      metric(451,'Of these, still needed practice',o.passGap,o.passObserved);
    }else{
      metric(428,'Full-mark answers checked in class',o.fullObserved,o.full);
      metric(451,'Of these, still needed practice',o.fullGap,o.fullObserved);
    }
    if(o.aidedObserved){
      text(70,470,'AI help was reported on '+(o.answers-o.help[0]-o.undeclared)+' answers. Teachers checked '+o.aidedObserved+' of those same questions in class.',9.8,false,grey);
      text(70,483,'Students explained '+o.aidedShown+' of the '+o.aidedObserved+' checked answers independently.',9.8,true,leaf);
    }else text(70,474,'Only a teacher observation on the same question counts towards this comparison.',10,false,grey);
    rect(40,491,515,1,line);
    section(521,'03','What happened on a fresh question?');
    rect(40,537,515,24,light);
    const columns=[51,185,257,320,392,472];
    ['In class','Delay','Initial','Matched','Missing*','Explained'].forEach((t,i)=>text(columns[i],553,t,9.5,true,leaf));
    const groups=[['Needed practice','2+ days',o.base2,o.match2,o.gain2],
      ['Needed practice','7+ days',o.base7,o.match7,o.gain7],
      ['Demonstrated','7+ days',o.keepBase,o.keptMatch,o.kept]];
    groups.forEach(([group,delay,base,pairs,shown],i)=>{
      const y=578+i*24;
      [group,delay,base,pairs,base-pairs,count(shown,pairs)].forEach((v,j)=>text(columns[j],y,v,10.5,j===5));
      rect(40,y+8,515,0.7,line);
    });
    text(40,651,'* Missing includes early, pending and different-skill checks. Explained uses matched observations only.',9.5,false,grey);
    text(40,665,'Pairs require the same learner, version, question and skill after at least 48 or 168 hours.',9.5,false,grey);
    rect(40,683,515,68,light);rect(40,683,3,68,leaf);
    text(55,702,'NEXT LESSON',9,true,leaf);
    let suggestion;
    if(!o.submitted)suggestion=['Start with one short assignment. Choose one question to check in class.',
      'Ask each student to explain one step, then repeat the check with fresh data.'];
    else if(peak?.name==='Circular queue · Reuse the first slot')suggestion=[
      'Draw a full queue. Remove one item. Ask which index accepts the next item and why.',
      'Change the capacity and ask for another trace before anyone runs the code.'];
    else if(code)suggestion=['Change one boundary value. Ask for a prediction and a short trace before running code.',
      'Return to the same skill after seven days with a different input.'];
    else suggestion=['Ask students to identify the command word, then explain one step without notes.',
      'Change the data and revisit the same skill after seven days.'];
    suggestion.forEach((s,i)=>text(55,721+15*i,s,10.6));
    text(40,775,'Expected submissions use the current roster. A learner can contribute once each week.',9.5,false,grey);
    text(40,789,'Process summaries are voluntary and cover the final visit only. Dashes mean no eligible sample.',9.5,false,grey);
    text(40,803,'These observations cannot establish authorship or causation. Keep small groups private.',9.5,false,grey);
    return pack(page.join('\n')+'\n');
  }

  function pack(content){
    const objects=[
      '<< /Type /Catalog /Pages 2 0 R >>',
      '<< /Type /Pages /Count 1 /Kids [3 0 R] >>',
      '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /R 4 0 R /B 5 0 R >> >> /Contents 6 0 R >>',
      '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
      '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>',
      '<< /Length '+content.length+' >>\nstream\n'+content+'endstream'
    ];
    let file='%PDF-1.4\n',offsets='0000000000 65535 f \n';
    objects.forEach((obj,i)=>{
      offsets+=String(file.length).padStart(10,'0')+' 00000 n \n';
      file+=(i+1)+' 0 obj\n'+obj+'\nendobj\n';
    });
    const start=file.length;
    return file+'xref\n0 7\n'+offsets+'trailer\n<< /Size 7 /Root 1 0 R >>\nstartxref\n'+start+'\n%%EOF\n';
  }
  return Object.freeze({pdf});
})();
