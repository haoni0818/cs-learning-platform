'use strict';
// Q5 is a supplied program. Recreate its loads from the published table,
// without a second copy of the correct rows or a mark scheme in the client.
window.G12Trace=(()=>{
  function counter(code){
    const [table,body]=code.split('\n\n');
    const lines=table?.split('\n');
    if(!body||lines.length!==2||!lines[0].startsWith('Address ')||!lines[1].startsWith('Start value '))return null;
    const addresses=lines[0].trim().split(/\s+/).slice(1).map(Number);
    const values=lines[1].trim().split(/\s+/).slice(2).map(Number);
    const memory=new Map(addresses.map((a,i)=>[a,values[i]]));
    const match=body.trim().replace(/\s+/g,' ').match(
      /^LDR #(\d+) NEXT: LDX (\d+) CMP #(\d+) JPE DONE ADD (\d+) STO \4 INC IX JMP NEXT DONE: END$/);
    if(!match||!addresses.length||values.length!==addresses.length||memory.size!==addresses.length||
      ![...addresses,...values].every(Number.isSafeInteger))return null;
    const [first,base,stop,sum]=match.slice(1).map(Number),loads=[];
    if(!memory.has(sum))return null;
    for(let ix=first;loads.length<memory.size;ix++){
      const address=base+ix;
      if(!memory.has(address))break;
      const acc=memory.get(address);
      loads.push([ix,address,acc]);
      if(acc===stop)return {loads,sum,total:memory.get(sum)};
      memory.set(sum,memory.get(sum)+acc);
    }
    return null;
  }

  const limited=(hint,line)=>({status:'limited',title:'Check the trace format',hint,line});
  const review=(title,hint,line,concept)=>({status:'review',title,hint,line,concept});
  const columns=['IX','address','ACC'];
  const hints=[
    'Start with the value loaded by LDR. Count only INC instructions that ran before this load.',
    'Add the current IX to the base address in LDX. Write the address here, then look up its value.',
    'Read the value stored at this address. Record ACC immediately after LDX, before ADD.'
  ];
  function row(text){
    const value=text.replace(/^(?:load\s*\d+[:.)]|\d+[.)])\s*/i,'')
      .replace(/^\s*\|/,'').replace(/\|\s*$/,'').trim();
    const parts=value.split(/\s*[|,;]\s*|\s+/);
    if(parts.length===3&&parts.every(x=>/^[+-]?\d{1,9}$/.test(x)))return parts.map(Number);
    const labelled=value.match(/^IX\s*[:=]\s*([+-]?\d{1,9})[\s,;|]+(?:address|addr)\s*[:=]\s*([+-]?\d{1,9})[\s,;|]+ACC\s*[:=]\s*([+-]?\d{1,9})$/i);
    return labelled?labelled.slice(1).map(Number):null;
  }
  function check(raw,code){
    if(typeof raw!=='string'||raw.length>6000||!raw.trim())return limited('Enter your trace first. Use one line per LDX in the order IX, address, ACC.');
    const model=typeof code==='string'&&counter(code);
    if(!model)return {status:'limited',title:'Trace check unavailable',hint:'You can still submit your work for teacher review.'};
    const rows=[];
    let inTotal=false,total=null,totalLine;
    for(const [i,original] of raw.split(/\r?\n/).entries()){
      const line=i+1;
      let text=original.trim();
      const label=text.match(/^(?:\(([ab])\)|([ab])[.)])\s*:?\s*/i);
      if(label){
        if((label[1]||label[2]).toLowerCase()==='b')inTotal=true;
        text=text.slice(label[0].length);
      }
      if(!text)continue;
      if(!inTotal&&/^(?:the\s+)?(?:final\s+|total\b|M\s*\[)/i.test(text))inTotal=true;
      if(inTotal){
        // A reason can contain addresses and other numbers. Recognise only
        // a separate value or an explicit assignment at the start of a line.
        const value=text.replace(/^(?:the\s+)?(?:final\s+)?value\s+(?:of|at)\s+(?=M\s*\[)/i,'');
        const m=value.match(/^(?:(?:the\s+)?(?:final\s+)?(?:total|value|M\s*\[\s*(\d+)\s*\])\s*(?:is\b|=|:|←)?\s*)?([+-]?\d{1,9})(?:[.,;]?$|[.,;]?\s+[A-Za-z])/i);
        if(!m)continue;
        if(/\b(?:or|plus|minus|and)\s+[+-]?\d+\b/i.test(value))return limited('Put one final total on its own line, then add your explanation below it.',line);
        if(m[1]!==undefined&&Number(m[1])!==model.sum)return review('Check the final address','Use the location written by STO for your total.',line);
        if(total!==null)return limited('Give one final total on its own line, followed by your reason.',line);
        total=Number(m[2]);totalLine=line;
        continue;
      }
      if(/^\|?\s*IX[\s,|;]+(?:addr(?:ess)?(?:\s+read)?)[\s,|;]+ACC\s*\|?$/i.test(text)||/^[\s:|-]+$/.test(text))continue;
      const values=row(text);
      if(!values)return limited('Write three numbers on each load line in the order IX | Address | ACC. Start the total with (b).',line);
      rows.push({values,line});
    }
    if(!rows.length)return limited('Write a separate row for each LDX, with three numbers in the order IX | Address | ACC.');
    for(const [i,{line,values}] of rows.entries()){
      const expected=model.loads[i];
      if(!expected)return review('Check the extra load','Look at CMP and JPE after your previous row. Does execution reach LDX again?',line,'sentinel');
      const j=expected.findIndex((v,k)=>v!==values[k]);
      if(j!==-1)return review('Load '+(i+1)+' · Check '+columns[j],hints[j],line);
    }
    if(rows.length<model.loads.length)return review('Follow the next instruction','Trace CMP and JPE after your last row. Include the load that sends execution to DONE.',rows.at(-1).line,'sentinel');
    if(total===null)return {status:'limited',title:'Load rows match',hint:'Add a line starting with (b) and the final total, then explain why the loop stops.'};
    if(total!==model.total)return review('Recheck the running total','Your loads match. Follow ADD and STO only on passes that reach them. Keep the stored total separate from ACC.',totalLine,'sum');
    return {status:'pass',title:'Load rows and total match',hint:'Finish part (b) by explaining how the comparison and jump affect the next address. Your teacher reviews the explanation.'};
  }
  return Object.freeze({check});
})();
