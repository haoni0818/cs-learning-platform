'use strict';

// A small interpreter for the instruction table in Library systems Q6.
// Only CMP sets the equality flag. No initial ACC, flag or scratch memory
// is assumed. Use denary integers without inventing a machine word size.
window.G12Assembly=(()=>{
  const maxSteps=4096,visible=40;
  const opcodes=new Set(['LDD','LDM','CMP','JPE','JMP','SUB','STO','END']);
  const name=/^[A-Za-z_][A-Za-z_0-9]*$/;
  const issue=(title,hint,line,status='review')=>({status,title,hint,...(line?{line}:{})});
  const limited=(title,hint,line)=>issue(title,hint,line,'limited');
  const tooLarge=line=>limited('Number outside the simulator range',
    'Use smaller whole numbers so the simulator can calculate every step exactly.',line);

  function parse(raw){
    if(typeof raw!=='string'||raw.length>6000||raw.includes('\0')){
      return limited('Cannot read this program','Use up to 6,000 characters of plain text.');
    }
    const code=[],labels=new Map();
    const lines=raw.split(/\r\n?|\n/);
    for(let i=0;i<lines.length;i++){
      const line=i+1;
      let text=lines[i].split(/;|\/\//,1)[0].trim();
      if(!text)continue;
      if(text.includes(':')){
        const colon=text.indexOf(':'),label=text.slice(0,colon).trim().toUpperCase();
        if(/^(JPE|JMP)\s/.test(label))return issue('Check the jump destination','Use a colon only where the label is defined. Remove it from the jump instruction.',line);
        if(!name.test(label))return issue('Check the label','Start a label with a letter or underscore and put a colon after its name.',line);
        if(labels.has(label))return issue('Repeated label','Give each destination a different name. The simulator ignores capitalisation.',line);
        labels.set(label,{at:code.length,line});
        text=text.slice(colon+1).trim();
        if(!text)continue;
      }
      const op=text.split(/\s/,1)[0].toUpperCase();
      const arg=text.slice(op.length).trim();
      const row={op,line};
      if(!opcodes.has(op)){
        if(opcodes.has(arg.split(/\s/,1)[0].toUpperCase())){
          return issue('Check the label','Put a colon after a label and before its instruction.',line);
        }
        return issue('Unknown instruction','Use one of the eight instructions in the table. Put one instruction on each line.',line);
      }
      if(op==='END'){
        if(arg)return issue('Unexpected operand','END takes no operand. Put the next instruction on a new line.',line);
      }else if(op==='JMP'||op==='JPE'){
        if(!name.test(arg))return issue('Check the jump destination','Use a label name after '+op+'. Include the colon only where you define the label.',line);
        row.label=arg.toUpperCase();
      }else{
        const direct=op==='LDD'||op==='STO';
        if(direct&&!/^\d+$/.test(arg)){
          return issue('Check the address',op+' needs a denary address. Use a plain number without # or brackets.',line);
        }
        if(!direct&&!/^#\s*[+-]?\d+$/.test(arg)){
          return issue('Check the immediate value',op+' takes # followed by a whole number. This operand is a value, not a memory address.',line);
        }
        row.n=Number(direct?arg:arg.slice(1));
        if(!Number.isSafeInteger(row.n))return tooLarge(line);
      }
      row.text=op+(row.label?' '+row.label:row.n===undefined?'':' '+(op==='LDD'||op==='STO'?'':'#')+row.n);
      code.push(row);
    }
    if(!code.length)return limited('No instructions yet','Write one instruction per line, then run the check.');
    for(const row of code){
      if(!row.label)continue;
      const target=labels.get(row.label);
      if(!target)return issue('Unknown jump destination','Check the spelling of the target label and define it with a colon.',row.line);
      if(target.at===code.length)return issue('Empty destination','Add an instruction at this destination. A label on its own cannot stop execution.',target.line);
      row.to=target.at;
    }
    return {code};
  }

  function verdict(sample,lastStore,end){
    const {stock,actualStock,expectedStock,actualResult,expectedResult}=sample;
    if(actualStock!==expectedStock){
      return issue('Check the saved stock',!lastStore[0]?
        'The program reached END without writing the new stock. What value is still in memory?' :
        stock===0?'Trace the path taken when the stock starts at zero. Which instruction changes the stock?' :
        'Compare ACC before and after the stock update. Check the value stored at address 220.',lastStore[0]||end);
    }
    if(actualResult!==expectedResult){
      return issue('Check the request result',!lastStore[1]?
        'This path leaves the previous result at address 221. Check which instruction should update it.' :
        'Check ACC when you write the result. It should describe this request even when the remaining stock is zero.',lastStore[1]||end);
    }
    return {status:'pass',title:'This case passed',hint:'Other starting values may take different paths.'};
  }

  function execute(code,stock,previous,trace){
    const mem=new Map([[220,stock],[221,previous]]),lastStore=[];
    let pc=0,acc=null,equal=null,count=0;
    const history=[];
    function finish(result){
      if(!trace)return result;
      if(!result.example)result.detail='Starting stock '+stock+' · Previous result '+previous;
      if(count>visible){
        result.detail=(result.detail?result.detail+'. ':'')+'Showing the last '+visible+' of '+count+' instructions.';
        const split=count%visible;
        result.steps=history.slice(split).concat(history.slice(0,split));
      }else if(count)result.steps=history;
      return result;
    }
    while(count<maxSteps){
      const row=code[pc];
      if(!row)return finish(issue('Missing stop','Execution ran off the end. Check how this path reaches END.',code.at(-1).line));
      const {op,n,line}=row;
      let next=pc+1;
      if(acc===null&&(op==='CMP'||op==='STO'||op==='SUB')){
        return finish(issue('ACC has no value yet','Check which instruction loads ACC before this '+op+'. Its starting value is unspecified.',line));
      }
      switch(op){
        case 'LDD':
          if(!mem.has(n))return finish(issue('Uninitialised address','Only 220 and 221 have starting values. Store a value before reading another address.',line));
          acc=mem.get(n);
          break;
        case 'LDM': acc=n;break;
        case 'CMP': equal=acc===n;break;
        case 'JPE':
          if(equal===null)return finish(issue('Missing comparison','JPE uses the result of a comparison. Trace this path back to a CMP.',line));
          if(equal)next=row.to;
          break;
        case 'JMP': next=row.to;break;
        case 'SUB':
          acc-=n;
          if(!Number.isSafeInteger(acc))return finish(tooLarge(line));
          break;
        case 'STO':
          mem.set(n,acc);
          if(n===220||n===221)lastStore[n-220]=line;
          break;
      }
      if(trace){
        const step={line,op:row.text,acc,stock:mem.get(220),result:mem.get(221)};
        if(op==='CMP')step.comparison=equal;
        if(op==='JMP'||op==='JPE')step.jump=op==='JMP'||equal?code[next].line:null;
        history[count%visible]=step;
      }
      count++;
      if(op==='END'){
        const example={stock,previous,actualStock:mem.get(220),actualResult:mem.get(221),
          expectedStock:Math.max(0,stock-1),expectedResult:Number(stock>0)};
        return finish({...verdict(example,lastStore,line),example});
      }
      if(next===pc)return finish(issue('Jump to the same instruction','This jump repeats without changing any value. Check the destination label.',line));
      pc=next;
    }
    return finish(limited('Instruction limit reached','No END was reached in '+maxSteps+' steps. Check whether the loop can exit.',code[pc]?.line));
  }

  function run(raw,stock,previous){
    if(!Number.isInteger(stock)||stock<0||stock>99||![0,1].includes(previous)){
      return limited('Check the starting values','Use a stock of 0 to 99 and a previous result of 0 or 1.');
    }
    const parsed=parse(raw);
    return parsed.code?execute(parsed.code,stock,previous,true):parsed;
  }

  function check(raw){
    const parsed=parse(raw);
    if(!parsed.code)return parsed;
    // Prioritise the last copy, a stale success and the upper boundary.
    // Save one diagnostic trace only. All runs start with fresh memory.
    const cases=[1,0,99];
    for(let stock=2;stock<99;stock++)cases.push(stock);
    let example;
    for(const stock of cases){
      for(const previous of stock===0?[1,0]:[0,1]){
        const result=execute(parsed.code,stock,previous,!example);
        if(result.status!=='pass')return !example?result:execute(parsed.code,stock,previous,true);
        example??=result;
      }
    }
    return {...example,title:'All 200 cases passed',
      hint:'Both previous results were checked for every stock from 0 to 99. Your teacher awards the marks.'};
  }
  return Object.freeze({check,run});
})();
