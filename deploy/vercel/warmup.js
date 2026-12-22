'use strict';

// Version 1 uses the public WeekOne order. Keep these positions stable for
// existing links. Projector steps stop before the final answer is revealed.
window.Warmup = (() => {
  const bits = (n,width) => n.toString(2).padStart(width,'0');
  const group = word => word.match(/..../g).join(' ');
  const places = n => [...bits(n,12)].flatMap((bit,i)=>bit==='1'?[2**(11-i)]:[]).join(' + ');

  function storage([size,working]) {
    const answer = String(size*1024);
    return {
      prompt:`A file takes up ${size} KiB. How many bytes does it contain?`,
      format:'denary',unit:'bytes',answer,
      hint:'The Ki prefix means a power of two. Start with the number of bytes in one KiB.',
      steps:['1 KiB contains 2¹⁰ bytes, which is 1,024 bytes.',working],
      explanation:`${working} This gives ${answer} bytes.`
    };
  }

  function hex(n) {
    const word = bits(n,8);
    const answer = n.toString(16).toUpperCase().padStart(2,'0');
    const parts = group(word).split(' ');
    const read = (part,i) => {
      const decimal = parseInt(part,2);
      return part+' gives '+decimal+(decimal>9?' ('+answer[i]+')':'');
    };
    return {
      prompt:`Write the byte ${group(word)} as two hexadecimal digits.`,
      format:'hex',unit:'2 hex digits',answer,
      hint:'Each hexadecimal digit represents four bits. Keep both digits, even if one is zero.',
      steps:['Use the weights 8, 4, 2, 1 within each group.',
        `The left group ${parts[0]} gives ${n>>4} in denary. Work out the right group.`,
        'Map values 10 to 15 to A through F, then write the left digit first.'],
      explanation:parts.map(read).join(' and ')+'. Together they give '+answer+'.'
    };
  }

  function bcd(n) {
    const digits = [...String(n)];
    const parts = digits.map(d=>bits(Number(d),4));
    return {
      prompt:`A display stores ${parts.join(' ')} in 8421 BCD. What denary number does it show?`,
      format:'denary',unit:'denary',answer:String(n),
      hint:'Each group of four bits represents one decimal digit.',
      steps:[`Read the first group with weights 8, 4, 2 and 1. ${parts[0]} gives ${digits[0]}.`,
        'Restart the weights at 8 for each group. Keep a zero wherever a group contains four zeros.'],
      explanation:parts.map((part,i)=>part+' gives '+digits[i]).join(', ')+'. The display reads '+n+'.'
    };
  }

  function unsigned(n) {
    const answer = bits(n,12);
    const largest = 2**Math.floor(Math.log2(n));
    return {
      prompt:`Store denary ${n} in a 12-bit unsigned register. Write all twelve bits.`,
      format:'binary',unit:'12 bits',answer,
      hint:'Find the highest power of two that fits. Put zeros to its left.',
      steps:[`Set the ${largest} position to 1. That leaves ${n-largest}.`,
        'Fill the remaining positions, then check that you have three groups of four bits.'],
      explanation:`Use the place value${n===largest?'':'s'} ${places(n)}. With leading zeros the register holds ${group(answer)}.`
    };
  }

  function encode(n,twos) {
    const positive = group(bits(n,8));
    const inverted = bits(255-n,8);
    const answer = twos?bits(256-n,8):inverted;
    const steps = [`Write +${n} in eight bits as ${positive}.`];
    if (twos) steps.push(`Flip every bit to get ${group(inverted)}.`,'Add 1 at the right. Carry across any run of ones.');
    else steps.push('Swap every 0 and 1 in all eight positions. Stop after this inversion.');
    return {
      prompt:`Write −${n} in 8-bit ${twos?'two’s':'one’s'} complement.`,
      format:'binary',unit:'8 bits',answer,
      hint:twos?'Write the positive magnitude, flip all eight bits, then add one.':
        'Write the positive magnitude using eight bits, then flip each bit once.',
      steps,
      explanation:`Flip the bits of ${positive} to get ${group(inverted)}.`+
        (twos?` Adding 1 gives ${group(answer)}.`:' This is the one’s complement value.')
    };
  }

  function signed(n) {
    const word = group(bits(n<0?4096+n:n,12));
    const flipped = n<0?group(bits(-n-1,12)):null;
    return {
      prompt:`A 12-bit two’s complement register holds ${word}. What is its denary value?`,
      format:'denary',unit:'denary',answer:String(n),
      hint:'Start with the leftmost bit. Decide whether the number is negative.',
      steps:n<0?['The leading 1 means the value is negative.',`Flip all twelve bits to get ${flipped}.`,
        'Add 1 to find the magnitude, then apply the negative sign.']:
        ['The leading 0 means the value is non-negative. Read the other bits directly.',
          `Add the place values of the ones (${places(n)}).`],
      explanation:n<0?`Flip the bits to get ${flipped}. Add 1 for a magnitude of ${-n}. The leading 1 means the result is −${-n}.`:
        `The leading 0 means the number is non-negative. The ones give ${places(n)} = ${n}.`
    };
  }

  const items = [
    [[5,'Split 5 × 1,024 into 5,000 + 120.'],[0.125,'One eighth of a KiB is 1,024 ÷ 8.'],
      [0.75,'Three quarters of a KiB is 1,024 − 256.'],[1.25,'One and a quarter KiB is 1,024 + 256.']].map(storage),
    [0x0B,0xD0,0x4E,0xA5].map(hex),
    [409,650,881,216].map(bcd),
    [17,64,129,264].map(unsigned),
    [1,7,16,22].map(n=>encode(n,true)),
    [14,23,32,33].map(n=>encode(n,false)),
    [6,19,40,68].map(signed),
    [-1,-4,-9,-18].map(signed)
  ];
  for (const row of items) {
    for (const item of row) {
      Object.freeze(item.steps);
      Object.freeze(item);
    }
    Object.freeze(row);
  }

  function url(q,variant) {
    if (!Number.isInteger(q)||q<0||q>=items.length||
        !Number.isInteger(variant)||variant<0||variant>=items[q].length) return null;
    return 'https://haoni0818.github.io/cs-learning-platform/#warmup/1/'+(q+1)+'/'+(variant+1);
  }

  function parse(hash) {
    if (typeof hash!=='string') return null;
    const match = /^#warmup\/1\/([1-8])\/([1-4])$/.exec(hash);
    return match?{q:Number(match[1])-1,variant:Number(match[2])-1}:null;
  }
  return Object.freeze({items:Object.freeze(items),url,parse});
})();
