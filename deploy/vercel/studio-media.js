'use strict';

// Shared links store the two field indices. Append new choices to each list.
window.StudioMedia=(()=>{
  const sizes=[[16,8],[8,8],[8,12],[16,12],[16,16],[24,8],[24,12],[24,16],
    [24,24],[32,12],[32,16],[32,24],[32,32]];
  const colours=[16,2,3,4,5,8,12,17,32,64,100,128,200,256];
  const rates=[8,4,12,16,20,24,32,40,48];
  const depths=[8,4,12,16,24];
  const left=['AABBA','AAABB','ABCCC','AABCC','BBBCC','CCCAA','ABBCA','BCABB','CACCA','ACBBC'];
  const right=['ACCBA','AABCC','ABBBA','BBBAA','BAAAC','BBBCC','CCABB','CAAAB','CBBCA','CCBBC'];

  function family(name,fields,generate){
    return {name,fields,make(a,b){
      if(![a,b].every((v,i)=>Number.isInteger(v)&&v>=0&&v<fields[i].values.length))return null;
      return generate(a,b);
    }};
  }

  const bitmap=family('Bitmap size',[
    {name:'Dimensions',values:sizes.map(size=>size.join(' × '))},
    {name:'Palette size',values:colours.map(String)}
  ],(a,b)=>{
    const [w,h]=sizes[a],n=colours[b];
    const depth=Math.ceil(Math.log2(n)),bits=w*h*depth;
    const depthRule=depth===1?'One bit gives two codes.':
      `${depth} bits give ${2**depth} codes. One fewer bit gives only ${2**(depth-1)}.`;
    return {
      prompt:`A ${w} × ${h} bitmap has a palette of ${n} colours. Use the fewest bits per pixel that can index the whole palette.\nCalculate the size of the packed pixel data in bytes.`,
      answer:bits/8,unit:'bytes',
      hint:'Find the fewest bits that give enough colour codes. Count all pixels before converting to bytes.',
      why:`${depthRule} ${w} × ${h} × ${depth} ÷ 8 = ${bits/8} bytes.`,
      traps:[
        {value:bits,label:'Bits as bytes',why:`${bits} is the number of bits. Eight bits fit in one byte.`},
        {value:w*depth/8,label:'One row only',why:`That covers a single row of ${w} pixels. There are ${h} rows.`},
        {value:w*h*(depth+1)/8,label:'One extra bit',
          why:`${depth+1} bits per pixel would give ${2**(depth+1)} codes. Only ${n} palette entries are needed.`}
      ]
    };
  });

  const sound=family('Sound size',[
    {name:'Sampling rate',values:rates.map(rate=>rate+' kHz')},
    {name:'Bits per sample',values:depths.map(String)}
  ],(a,b)=>{
    const rate=rates[a],depth=depths[b],kbits=rate*2*depth;
    return {
      prompt:`A 2-second clip has 1 channel sampled at ${rate} kHz and ${depth} bits per sample. Use 1 kB = 1,000 bytes.\nCalculate the size of the packed, uncompressed sample data in kB.`,
      answer:kbits/8,unit:'kB',
      hint:'Count the samples in both seconds. Multiply by the bits per sample, then convert to bytes.',
      why:`${rate} kHz gives ${rate},000 samples per second. ${rate} × 2 × ${depth} = ${kbits} kilobits. ${kbits} ÷ 8 = ${kbits/8} kB.`,
      traps:[
        {value:kbits/16,label:'One second only',why:'That is the data for one second. The clip lasts two seconds.'},
        {value:kbits/4,label:'Two channels',why:'That would fit 2 channels at this sampling rate. The clip stores just 1 channel.'},
        {value:kbits,label:'Kilobits as kilobytes',why:`${kbits} counts kilobits. Each kilobyte holds eight kilobits.`}
      ]
    };
  });

  const compression=family('Run-length encoding',[
    {name:'Left strip',values:left},
    {name:'Right strip',values:right}
  ],(a,b)=>{
    const first=left[a],second=right[b],row=first+second;
    const merge=first.at(-1)===second[0];
    const groups=row.match(/(.)\1*/g),runs=groups.length;
    const pairs=groups.map(g=>g.length+g[0]).join(' ');
    const join=merge?`The ${second[0]} symbols at the join form one run.`:'The symbols differ at the join, so a new run starts.';
    return {
      prompt:`Join ${first} and ${second} into one row with no gap. Run-length encoding uses one byte for the count and one for the symbol.\nCalculate the size of the encoded row in bytes.`,
      answer:2*runs,unit:'bytes',
      hint:'Check the two symbols at the join. Start a new run only when the symbol changes.',
      why:`${join} ${row} becomes ${pairs}. ${runs} runs × 2 = ${2*runs} bytes.`,
      traps:[
        {value:runs,label:'Count runs only',why:'That counts runs. Each run needs both a count byte and a symbol byte.'},
        {value:2*(runs-1),label:'Count changes only',why:`There are ${runs-1} changes, but the first run starts before any change.`},
        merge?{value:2*(runs+1),label:'Split matching symbols',why:'The two strips meet on the same symbol. Their touching runs share one pair.'}:
          {value:2*(runs+1),label:'Add a separator',why:'That allows an extra pair for a separator. No symbol is inserted between the strips.'}
      ]
    };
  });
  return Object.freeze([bitmap,sound,compression]);
})();
