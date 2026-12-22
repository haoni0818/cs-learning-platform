'use strict';

// IDs are stable across lessons, bookmarks, profile imports and shared links.
// All sizes describe uncompressed data only. A bit stream is packed into bytes.
window.LabLessons=(()=>{
  const widths=[80,160,320],colours=[1,4,8,24],rates=[4000,8000,16000],depths=[4,8,16];
  const number=n=>n.toLocaleString('en-GB');
  const dimensions=w=>w+' × '+w*5/8;
  const units=['px','bits per pixel','Hz','bits per sample'];
  const topics=[
    {
      slug:'resolution',title:'Image resolution',action:'Watch the balloon ropes and the distant trees.',
      start:[320,24],end:[160,24],
      prompt:'Halve the width and height. How much pixel data is left?',
      choices:['Half','A quarter','The same amount'],answer:1,
      discovery:'A quarter of the data',
      why:'Half as many rows and half as many pixels in each row leave one pixel for every four. Fine lines lose detail.',
      checks:[
        ['A camera doubles both dimensions. The colour depth stays fixed. How does the pixel data change?',
          ['It doubles.','It stays the same.','It quadruples.'],2,
          'The number of rows doubles and the number of pixels in each row doubles. Together they multiply storage by four.'],
        ['A banner becomes twice as wide but keeps its height and colour depth. How much pixel data does it need?',
          ['Twice as much','Four times as much','The same amount'],0,
          'The number of rows stays fixed. There are twice as many pixels in each row, so there are twice as many bits.'],
        ['A 320 × 200 image is stored at 160 × 400 with the same colour depth. How much pixel data is needed?',
          ['Half as much','The same amount','Twice as much'],1,
          'The width halves while the height doubles. Both sizes contain 64,000 pixels.']
      ]
    },
    {
      slug:'colour-depth',title:'Colour depth',action:'Look for bands of colour in the sky.',
      start:[320,24],end:[320,8],
      prompt:'Go from 24 to 8 bits per pixel. What changes in the sky?',
      choices:['Fewer shades are available.','There are fewer pixels.','The picture gets narrower.'],answer:0,
      discovery:'The same pixels, fewer shades',
      why:'Eight bits give 256 codes per pixel. This palette rounds many shades to the same colour, leaving visible bands. The pixels need a third of the data.',
      checks:[
        ['A game icon needs 32 distinct colours. What is the smallest fixed number of bits per pixel that works?',
          ['4 bits','5 bits','8 bits'],1,
          'Four bits give 16 codes. Five give 32, so all the colours fit without using a sixth bit.'],
        ['A badge needs 17 distinct colours. Why will a 4-bit palette fail?',
          ['The image has too few rows.','Four bits store only four colours.','Four bits give only 16 codes.'],2,
          'Four bits allow 2⁴ = 16 codes. The seventeenth colour needs an extra bit, even in a larger image.'],
        ['A bitmap goes from 8 to 24 bits per pixel at the same dimensions. What happens to the pixel data?',
          ['It triples.','It doubles.','It grows by 16 bytes per pixel.'],0,
          'Each pixel takes three bytes instead of one. The pixel count stays the same.']
      ]
    },
    {
      slug:'sampling-rate',title:'Sampling rate',action:'Listen for the brightness at the start of each note.',
      start:[4000,16],end:[16000,16],
      prompt:'Take four times as many samples per second. What happens to the sound data?',
      choices:['It stays the same.','It doubles.','It quadruples.'],answer:2,
      discovery:'Four times the sound data',
      why:'More frequent readings can capture faster changes. Here, the higher rate keeps more of the high frequencies that brighten each note. Playback still lasts two seconds.',
      checks:[
        ['A bird call loses its highest notes. Which change lets the recorder capture faster changes in the wave?',
          ['Raise the sampling rate.','Make the recording longer.','Use more bits per sample.'],0,
          'More samples per second leave shorter gaps between measurements. Extra bits refine the height measured at each instant.'],
        ['A recorder changes from 8,000 Hz to 16,000 Hz. What happens to the gap between samples?',
          ['It doubles.','It halves.','It stays the same.'],1,
          'Twice as many equally spaced readings must fit into the same second. Each gap is half as long.'],
        ['At the same bits per sample, a mono clip doubles its sampling rate and halves its duration. How much data is needed?',
          ['Twice as much','Half as much','The same amount'],2,
          'Samples per second double but there are half as many seconds. The total sample count stays fixed.']
      ]
    },
    {
      slug:'sampling-resolution',title:'Sampling resolution',action:'Listen to how each note fades away.',
      start:[16000,16],end:[16000,4],
      prompt:'Reduce each sample from 16 bits to 4 bits. What do you lose?',
      choices:['Time between samples','Precision in the measured height','Seconds of playback'],answer:1,
      discovery:'Fewer amplitude levels',
      why:'Four bits give only 16 levels instead of 65,536. Rounding each wave height to a coarser level can make quiet sounds rough or silent.',
      checks:[
        ['A recorder uses 8 bits for each sample. How many different amplitude levels can it represent?',
          ['8','64','256'],2,
          'Eight bits allow 2⁸ = 256 patterns. Each pattern can identify one amplitude level.'],
        ['A recorder uses more bits per sample at the same rate. Why can a quiet note sound smoother?',
          ['Heights are rounded to closer levels.','There are more samples per second.','Playback becomes slower.'],0,
          'More codes divide the same amplitude range into smaller steps. The stored height can be closer to the original.'],
        ['A mono clip changes from 8 bits to 16 bits per sample. The rate and duration stay fixed. How does storage change?',
          ['It stays the same.','It doubles.','It quadruples.'],1,
          'There are just as many samples. Each uses twice as many bits, even though the number of possible levels increases much more.']
      ]
    },
  ];

  function measure(sound,[x,bits]){
    if(!(sound?rates:widths).includes(x)||!(sound?depths:colours).includes(bits))return null;
    const count=sound?2*x:x*(x*5/8);
    const formula=(sound?number(x)+' Hz × 2 s':dimensions(x))+' × '+bits+(bits===1?' bit':' bits')+' ÷ 8';
    return {count,bytes:count*bits/8,formula,
      detail:sound?number(count)+' samples · '+number(2**bits)+' levels':
        number(count)+' pixels · '+number(2**bits)+' possible colours'};
  }
  const label=(id,v)=>id===0?dimensions(v):number(v)+' '+(v===1?'bit per pixel':units[id]);
  const slug=id=>id===null?'#lab':topics[id]?'#lab/'+topics[id].slug:
    id==='images'||id==='sound'?'#lab/'+id:null;
  const preset=(id,values)=>['images','sound'].includes(id)&&Array.isArray(values)&&values.length===2&&
    measure(id==='sound',values)?slug(id)+'/'+values.join('/'):null;
  function decode(hash){
    const [,id,x,bits]=hash.split('/');
    const values=[Number(x),Number(bits)];
    return preset(id,values)===hash?values:undefined;
  }
  function parse(hash){
    if(hash==='#lab')return null;
    if(decode(hash))return hash.split('/')[1];
    return [0,1,2,3,'images','sound'].find(id=>slug(id)===hash);
  }
  const variant=row=>row.correct===undefined?0:row.correct?2:1;
  return Object.freeze({topics,number,dimensions,measure,label,slug,parse,variant,preset,decode,settings:[widths,colours,rates,depths]});
})();
