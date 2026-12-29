'use strict';

// Append-only. The position fixes the card and review IDs in saved profiles.
// Each row is [skill, front, back, three short applications]. Each application
// stores the correct response first, followed by two distractors, a hint and feedback.
window.ExamPoints=(()=>{
  const {topics,links,conditional}=/*EXAM_BANK*/null;

  // These parts assess several operations. A lost mark alone does not
  // identify which operation to revisit. Never scan the student's answer.
  const evidence={
    272:/\bwan\b|wide area network/,
    273:/\brout(er|ers|ing|ing table)\b|next hop/,
    274:/shared (ethernet|medium)|csma|collision detection/,
    276:/\b(fdm|sla)\b|extrud|photopolymer|layer by layer/,
    277:/coordinate|touch position/,
    278:/actuator|control system|monitoring system/,
    279:/\bxor\b|exclusive or/,
    280:/interrupt priority|higher priority|interrupt cycle|end of (the |an )?instruction/,
    283:/bit mask|\bmasking\b/,
    285:/device driver|hardware abstraction/,
    287:/\bdll\b|dynamic link library/,
    288:/authentication factor|two factor|multi factor/,
    289:/date format|date type|date length|valid date|format check/,
    290:/\b(range|limit) check/,
    291:/parity byte|block parity/,
    292:/open source/,
    294:/social impact|social isolation|digital divide/,
    297:/composite (primary )?key|compound key|junction table/,
    298:/developer (interface|tool)|application programming interface/,
    299:/group by|order by/,
    301:/loop counter|attempt counter|number of attempts/,
    304:/str to num|convert\w* (the )?(string|text|field) (back )?to (an? )?(integer|number|real)/,
    305:/\bwritefile\b|writ\w* .*records? (back )?to/,
    308:/\brand\b|random (number|integer)/,
    310:/dayindex|day (of (the )?week|index)|weekday/,
    312:/type (error|mismatch)|incompatible (data )?types/,
    313:/final (value of (the )?)?(loop |counter)|counter .*after (the )?loop/,
    321:/ip header|data link (layer )?frame|frame header/,
    322:/flow control|sequence number|retransmi|acknowledg/,
    325:/isolation|isolated|guest .*?(crash|fail)|host .*?(unaffected|protected)/,
    336:/infinity|initial (cost|distance)|start (vertex|node) .*?(0|zero)/,
    337:/alternative (cost|path|route)|competing (cost|path|route)|cheaper (path|route)/,
    341:/gradient|back ?propagation|weight update/,
    344:/leaf (node|pointer)|null (pointer|link)|child pointer/,
    345:/collision|overflow (area|chain|table)/,
    348:/boolean (field|conversion|value)|string false|convert\w* .*boolean/,
    350:/shared (object|reference|instance)|same (object|instance)|separate instances|object reference/
  };
  function permits(id,max,skill){
    const direct=links[id],mixed=conditional[id];
    return Number.isInteger(skill)&&(
      (direct?.[0]===max&&Object.values(direct[1]).some(([n])=>n===skill))||
      (mixed?.[0]===max&&Object.values(mixed[1]).some(rows=>rows.some(([n])=>n===skill))));
  }
  // undefined delegates to the existing chapter rules. null is a reviewed
  // part without enough evidence, which must not trigger a broader guess.
  function match(id,max,gap){
    const direct=links[id],mixed=conditional[id];
    if(!direct&&!mixed)return;
    if((direct&&max!==direct[0])||(mixed&&max!==mixed[0])||typeof gap?.part!=='string')return null;
    const label=gap.part.toLowerCase().trim(),prefix=id.split('_').at(-1);
    const part=label.startsWith(prefix)?label.slice(prefix.length).trim():label;
    if(!label||(part&&!/^\([a-z]\)(\([ivx]+\))?$/.test(part)))return null;
    const row=direct?.[1][part],candidates=mixed?.[1][part];
    if(!row&&!candidates)return part?undefined:null;
    if(!Number.isInteger(gap.score)||gap.score<0||gap.score>=gap.max)return null;
    if(row)return row[1]===gap.max?row[0]:null;
    const loss=typeof gap.loss==='string'?gap.loss.slice(0,1200).toLowerCase().replace(/[^a-z0-9]+/g,' '):'';
    const found=candidates.filter(([n,cap])=>cap===gap.max&&evidence[n]?.test(loss));
    return found.length===1?found[0][0]:null;
  }
  window.ExamPractice=Object.freeze({permits,match});
  return topics.map(([examChapter,name,rows],topic)=>({
    examChapter,name,
    cards:rows.map(([,front,back])=>({front,back})),
    skills:rows.map(([name,,,cases],skill)=>({
      name,
      items:cases.map(([prompt,answer,a,b,hint,explanation],index)=>{
        // Balance answer positions across the three variants of each skill.
        const key=(topic+2*skill+index*(1+(topic+skill)%2))%3;
        const options=(index+topic)%2?[b,a]:[a,b];
        options.splice(key,0,answer);
        return {prompt,format:'choice',answer,options,key,hint,explanation,unit:''};
      })
    }))
  }));
})();
