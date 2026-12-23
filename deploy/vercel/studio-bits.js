'use strict';

// Field positions are part of shared questions. Keep their order stable.
window.StudioBits=(()=>{
  const digits=[...'0123456789ABCDEF'];
  const nibble=digits.map((_,i)=>i.toString(2).padStart(4,'0'));
  const letters=[...'BCDEFGHIJKLMNOPQRSTUVWXYZ'];
  const field=(name,values)=>Object.freeze({name,values:Object.freeze(values)});
  function tool(name,left,right,build){
    return Object.freeze({
      name,fields:Object.freeze([left,right]),
      make(a,b){
        if(!Number.isInteger(a)||a<0||a>=left.values.length||
           !Number.isInteger(b)||b<0||b>=right.values.length)return null;
        return build(a,b);
      }
    });
  }

  const hex=tool('Hex to denary',field('Left digit',digits.slice(1)),field('Right digit',digits),(a,b)=>{
    const high=a+1,word=digits[high]+digits[b],answer=16*high+b;
    const codes=[...new Set([high,b])].filter(n=>n>=10).map(n=>digits[n]+' = '+n);
    const key=codes.length?codes.join(' and ')+'. ':'';
    const traps=[
      {value:10*high+b,label:'Count in tens',
        why:'Multiplying the left digit by 10 uses decimal place values. A hexadecimal pair counts in sixteens.'},
      {value:high+b,label:'Add the digits',
        why:'Adding the two digit values gives them equal weight. Each unit in the left place is worth 16.'}
    ];
    // A reversal can reproduce the original or an existing distractor.
    const swapped=b*16+high;
    traps.push(swapped!==answer&&!traps.some(t=>t.value===swapped)?
      {value:swapped,label:'Swap the digits',
        why:'This is the value of '+digits[b]+digits[high]+'. The left digit in '+word+' belongs in the sixteens place.'}:
      {value:15*high+b,label:'Use base fifteen',
        why:'F has value 15. Counting zero as well gives 16 different digits and a place weight of 16.'});
    return {
      prompt:'What is the unsigned denary value of the hexadecimal byte '+word+'?',
      answer,unit:'',hint:'The left digit counts groups of sixteen. The right digit counts units.',
      why:key+'The place weights are 16 and 1, so '+high+' × 16 + '+b+' = '+answer+'.',
      traps
    };
  });

  const signed=tool('Two’s complement',field('First four bits',nibble.slice(8)),field('Last four bits',nibble),(a,b)=>{
    const word=nibble[a+8]+nibble[b],low=16*a+b,answer=low-128;
    const terms=[64,32,16,8,4,2,1].filter(weight=>low&weight);
    const why=low===0?'The only set bit is the leftmost one. Its weight is −128.':
      'The leftmost bit contributes −128. Adding the other set bits gives −128 + '+terms.join(' + ')+' = −'+(-answer)+'.';
    // Sign and magnitude gives negative zero at 10000000 and agrees with
    // two’s complement at 11000000. Ignoring the sign works as a trap there.
    const signTrap=low===0||low===64?
      {value:low,label:'Drop the leading bit',
        why:'The last seven bits alone give '+low+'. Include the leading bit’s contribution of −128.'}:
      {value:-low,label:'Use sign and magnitude',
        why:'Treating the leading 1 as a minus sign gives −'+low+'. In two’s complement it has the place value −128.'};
    return {
      prompt:'Read '+word+' as an 8-bit two’s complement number. What is its denary value?',
      answer,unit:'',hint:'Use a negative weight for the leftmost bit and positive weights for the other bits.',
      why,traps:[
        {value:low+128,label:'Read as unsigned',
          why:'The unsigned reading gives the leading bit a weight of +128. Its signed weight here is −128.'},
        signTrap,
        {value:answer+1,label:'Invert without adding one',
          why:'Flipping all eight bits gives '+(127-low)+'. Add 1 to find the magnitude before applying the minus sign.'}
      ]
    };
  });

  const ascii=tool('ASCII codes',field('Letter',letters),field('Case',['Uppercase','Lowercase']),(a,b)=>{
    const start=b?'a':'A',base=b?97:65,offset=a+1;
    const letter=b?letters[a].toLowerCase():letters[a],other=b?letters[a]:letters[a].toLowerCase();
    const answer=base+offset;
    return {
      prompt:'In ASCII, A has code 65 and a has code 97. Within each case, letters have consecutive codes in alphabetical order. What is the denary code for '+(b?'lowercase ':'uppercase ')+letter+'?',
      answer,unit:'',hint:'Count moves from the first letter of the same case. The starting letter is zero moves away.',
      why:letter+' is '+offset+(offset===1?' step':' steps')+' after '+start+'. Add the offset to the starting code. '+base+' + '+offset+' = '+answer+'.',
      traps:[
        {value:other.charCodeAt(0),label:'Switch the case',
          why:'This code represents '+other+'. The uppercase and lowercase codes for a letter differ by 32.'},
        {value:answer+1,label:'Count the starting letter',
          why:'Counting '+start+' as the first move adds one extra step. The first move takes you to '+(b?'b':'B')+'.'},
        {value:offset+1,label:'Use the alphabet position',
          why:'This is the letter’s position in the alphabet. Its ASCII code starts from the code for '+start+' plus the number of moves.'}
      ]
    };
  });
  return Object.freeze([hex,signed,ascii]);
})();
