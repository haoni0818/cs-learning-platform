'use strict';
// Structured fields are a view of the usual answer string. A draft from an
// older client stays in text mode unless every character can round-trip.
window.HomeworkParts=(()=>{
  const fields={clauses:3,rules:3,trace:2};
  const letters='abc';
  const numbered=(part,text)=>'('+letters[part]+') '+text;
  function encode(id,values){
    const parts=values.slice();
    if(id==='trace'){
      const [rows,total,reason]=values;
      parts.splice(0,3,rows.filter(row=>row.some(x=>x.trim())).map(row=>row.join(' | ')).join('\n'),
        total.trim()||reason.trim()?total+'\n'+reason:'');
    }
    return parts.map((value,i)=>value.trim()?numbered(i,value):'').filter(Boolean).join('\n');
  }
  function decode(id,raw){
    if(!Object.hasOwn(fields,id))return null;
    let values=Array(fields[id]).fill('');
    if(raw){
      for(const part of raw.split(/\n(?=\([abc]\) )/)){
        const i=letters.indexOf(part[1]);
        if(i<0||i>=values.length||!part.startsWith(numbered(i,'')))return null;
        values[i]=part.slice(4);
      }
    }
    if(id==='trace'){
      const [a,b]=values,lines=b.split('\n');
      const rows=a?a.split('\n').map(line=>line.split(' | ')):[['','','']];
      if(rows.length>100||rows.some(row=>row.length!==3))return null;
      values=[rows,lines.shift(),lines.join('\n')];
    }
    return encode(id,values)===raw?values:null;
  }
  // Highlight omissions without changing the rules for accepting a submission.
  function missing(id,raw){
    const values=decode(id,raw);
    if(!values)return [];
    if(id==='trace'){
      const [rows,total,why]=values,empty=[];
      if(rows.some(row=>row.some(cell=>!cell.trim())))empty.push('(a)');
      if(!total.trim()||!why.trim())empty.push('(b)');
      return empty;
    }
    return values.flatMap((v,i)=>v.trim()?[]:['('+letters[i]+')']);
  }
  return Object.freeze({encode,decode,missing});
})();
