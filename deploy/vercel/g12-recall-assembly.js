'use strict';

// Each check accepts a trace row or one instruction. Nothing is executed.
window.G12RecallAssembly=(()=>{
  const retry=message=>({ok:false,message});
  const line=raw=>typeof raw==='string'&&raw.length<=160&&!/[\r\n\u2028\u2029]/.test(raw)?raw.trim():'';
  function row(item,diagnose){
    const expected=item.answer.split(', ').map(Number);
    return {...item,check(raw){
      const text=line(raw);
      if(!/^\d+(?:(?:\s*[,|]\s*|\s+)\d+)*$/.test(text))
        return retry(expected.length===1?'Enter one denary whole number.':'Enter denary numbers, separated by commas.');
      const values=text.split(/[,|\s]+/).map(Number);
      if(values.length===expected.length&&values.every((n,i)=>n===expected[i]))
        return {ok:true,message:item.explain};
      return retry(diagnose(values));
    }};
  }
  function instruction(item,wrongOp,wrongOperand){
    const [op,arg]=item.answer.split(' ');
    return {...item,check(raw){
      const text=line(raw).toUpperCase();
      if(/^\d+$/.test(text))return retry('Include the instruction name before the address.');
      const parts=text.match(/^([A-Z]+)\s+(\S+)$/);
      if(!parts)return retry('Write one instruction with a space before its operand.');
      if(parts[1]!==op)return retry(wrongOp);
      if(parts[2].startsWith('#'))return retry('The # sign marks a literal. This instruction needs a '+(op==='JPE'?'label.':'memory address.'));
      if(op==='JPE'&&parts[2].endsWith(':'))return retry('Use the colon only where a label is defined.');
      const operand=parts[2].replace(/^0+(?=\d)/,'');
      if(operand!==arg)return retry(wrongOperand);
      return {ok:true,message:item.explain};
    }};
  }

  const trace=[
    row({
      title:'Find the sensor reading',
      prompt:'LDR sets IX and INC adds one to IX. LDX a loads the value at address a + IX into ACC. Give the address read, then ACC.',
      code:'Address  36  37  38  39\nValue     2   8   6   5\n\nLDR #1\nINC IX\nLDX 36',
      placeholder:'Address, ACC',answer:'38, 6',
      hint:'Update IX before adding it to the base. Then look below the address in the table.',
      explain:'IX rises from 1 to 2. The sensor address is 36 + 2 = 38. Its value, 6, goes into ACC.'
    },a=>a.length!==2?'Give two entries in order, first the address and then the value.':
      a[0]===6?'The reading belongs in the second position. Start with its address.':
      a[0]===37?'INC IX runs before LDX. Move one more place along the table.':
      a[0]!==38?'Add the updated IX to the base address 36.':
      'You found the address. Read the value directly below it for ACC.'),
    row({
      title:'Stop at the end marker',
      prompt:'List ACC after each LDX, including the last. LDR sets IX. LDX a reads address a + IX. CMP tests ACC. JPE jumps if equal. INC adds 1 to IX. JMP always jumps.',
      code:'Address  54  55  56  57\nValue     8   3  99   7\n\n      LDR #0\nREAD: LDX 54\n      CMP #99\n      JPE STOP\n      INC IX\n      JMP READ\nSTOP: END',
      placeholder:'ACC values in order',answer:'8, 3, 99',
      hint:'The end marker has to reach ACC before the comparison can detect it.',
      explain:'The loads read 8, 3 and then 99. The last comparison triggers the jump to END, so address 57 is never read.'
    },a=>a[0]===54?'You listed an address. Record the values from the second row.':
      a[0]!==8?'IX starts at zero. Begin with the value at the base address.':
      a[1]!==3?'The first comparison fails. Advance IX by one and follow JMP back to READ.':
      a.length===2?'Include the load that makes the comparison succeed.':
      a[2]===99?'After equality, JPE jumps straight to END. Stop recording loads there.':
      'Check the third load. The comparison happens after ACC receives the value.'),
    row({
      title:'Carry the score forward',
      prompt:'M[a] is the value at address a. LDD loads that value into ACC. ADD adds a memory value to ACC. STO writes ACC to memory. What is the final value of M[90]?',
      code:'Address  88  89  90\nValue     3   1   2\n\nLDD 88\nADD 90\nSTO 90\nLDD 89\nADD 90\nSTO 90',
      placeholder:'Final score',answer:'6',
      hint:'Write the new value under address 90 at the first STO. Use that updated value for the second ADD.',
      explain:'The first store writes 3 + 2 = 5. The next load replaces ACC with 1. Adding the stored 5 gives a final score of 6.'
    },a=>a.length!==1?'Enter just the value after the second store.':
      a[0]===5?'That is the first stored score. Continue through the second load and addition.':
      a[0]===4?'The score already contains 2 at the start. Include it in the first addition.':
      a[0]===3?'The first STO changes address 90. Use the new score in the next ADD.':
      'Keep ACC and address 90 in separate columns. LDD replaces ACC and STO updates the score.'),
    instruction({
      title:'Recover the base address',
      prompt:'Write the missing LDX instruction to read a temperature at address 51. LDR sets IX. LDX a reads address a + IX.',
      code:'LDR #3\n____\nEND',
      placeholder:'LDX followed by a base',answer:'LDX 48',
      hint:'Work backwards from the address read. Which base plus the index gives 51?',
      explain:'LDX 48 adds IX = 3 to the base 48. The processor reads the temperature at address 51.'
    },'Use an indexed load so the instruction takes IX into account.',
    'The operand is the base. Subtract IX from the required address before writing the instruction.')
  ];

  const program=[
    instruction({
      title:'Read a changing value',
      prompt:'Load the current wind speed from address 81 with one instruction. LDD a loads ACC from address a. LDM #n loads the number n. STO a stores ACC at address a.',
      code:'____\nSTO 82\nEND',
      placeholder:'One load instruction',answer:'LDD 81',
      hint:'Choose a load whose result changes when the reading in memory changes.',
      explain:'LDD 81 reads the latest measurement from memory. LDM #81 would put the fixed number 81 in ACC.'
    },'Use the load that reads a memory cell. An immediate load would give the same number every second.',
    'Read from the sensor address. The following STO gives the destination.'),
    instruction({
      title:'Stop the timer at zero',
      prompt:'CMP #0 tests if ACC is zero. Write the jump to FINISH for that case only. Otherwise SUB #1 must run. JPE jumps on equality and JMP always jumps.',
      code:'        CMP #0\n        ____\n        SUB #1\nFINISH: END',
      placeholder:'Jump and label',answer:'JPE FINISH',
      hint:'Try a countdown of 2. The jump must allow execution to reach SUB.',
      explain:'JPE FINISH skips the subtraction only when ACC is zero. A positive countdown falls through to SUB.'
    },'The branch must depend on the comparison. An unconditional jump would always skip SUB.',
    'Use the label attached to END as the jump destination.'),
    instruction({
      title:'Keep the original reading',
      prompt:'LDD reads a value into ACC. SUB #2 reduces it by 2. Write one instruction to save the result at 65 and keep the original at 64. STO a writes ACC to address a.',
      code:'LDD 64\nSUB #2\n____\nEND',
      placeholder:'One store instruction',answer:'STO 65',
      hint:'ACC already holds the corrected reading. Which memory cell should change?',
      explain:'STO 65 saves the result in the second cell. The original measurement at 64 is still available.'
    },'The calculation is complete. Write ACC to memory before the program stops.',
    'Use the destination for the correction. Writing back to the input address would lose the original.'),
    row({
      title:'Spot a missing store',
      prompt:'At END, give ACC, then M[86]. LDD a loads ACC from M[a]. CMP tests ACC. JPE jumps if equal. LDM #n sets ACC to n. Only STO writes memory.',
      code:'M[85] = 2    M[86] = 9\n\n     LDD 85\n     CMP #2\n     JPE LOW\n     LDM #6\n     STO 86\n     END\nLOW: LDM #1\n     END',
      placeholder:'ACC, M[86]',answer:'1, 9',
      hint:'Trace the branch that is actually taken. Check whether it reaches a store instruction.',
      explain:'The value 2 triggers the jump to LOW. LDM #1 changes ACC to 1. This path never executes STO, so the previous value 9 remains in memory.'
    },a=>a.length!==2?'Enter the final register value followed by the value at address 86.':
      a[0]===6?'The comparison succeeds. Follow the jump to LOW before executing the next load.':
      a[0]!==1?'At LOW, the immediate load sets ACC. Trace it before END.':
      'ACC is correct. Look for a store on the LOW path before changing memory.')
  ];
  return {trace,program};
})();
