'use strict';

// A single original 320 x 200 landscape is the source for every comparison.
// All brush marks are repeatable so only the selected parameter changes.
window.LabImage=(()=>{
  const W=320,H=200;
  let source;
  function landscape(){
    const canvas=document.createElement('canvas');
    canvas.width=W;canvas.height=H;
    const g=canvas.getContext('2d',{willReadFrequently:true});
    let seed=2027;
    const rand=()=>((seed=seed*16807%2147483647)/2147483647);
    function gradient(y,end,...inks){
      const blend=g.createLinearGradient(0,y,0,end);
      inks.forEach((ink,i)=>blend.addColorStop(i/(inks.length-1),ink));
      return blend;
    }
    function fill(ink,d){
      g.fillStyle=ink;g.fill(new Path2D(d));
    }
    function line(ink,width,d){
      g.strokeStyle=ink;g.lineWidth=width;g.stroke(new Path2D(d));
    }
    function rect(ink,x,y,w,h){
      g.fillStyle=ink;g.fillRect(x,y,w,h);
    }
    function oval(ink,x,y,rx,ry=rx){
      g.beginPath();g.ellipse(x,y,rx,ry,0,0,2*Math.PI);g.fillStyle=ink;g.fill();
    }
    function place(x,y,scale,paint){
      g.save();g.translate(x,y);g.scale(scale,scale);paint();g.restore();
    }
    function cloud(){
      fill('#fff5d4','M0 12Q6 8 18 9Q25 0 34 3Q47-11 59 5Q75 2 80 9L99 11Z');
      fill('#ffdeb6','M8 12Q22 9 26 10Q33 1 44 5Q52 4 59 10L83 10Z');
      fill('#fff1c8','M43 16L98 14L81 16Z');
    }
    function pine(x,y,h,ink){
      place(x,y,h/40,()=>{
        fill(ink,'M0-40L4-28L2-29L7-20L4-21L10-11L6-13L12-4L1-6L1 0H-1L-1-6L-12-4L-7-13L-10-12L-4-21L-6-20L-2-29L-4-28Z');
      });
    }
    function fir(x,y,h){
      place(x,y,h/100,()=>{
        fill('#192f45','M-2 0L0-100L2 0Z');
        for(let i=0;i<11;i++){
          const length=6+i*1.9;
          for(const side of [-1,1]){
            g.save();
            g.translate(0,-100+i*7+rand()*3);
            g.scale(side*length/20,1);
            fill(side<0?'#15384b':'#1a4654','M0-2Q9 11 18 12L15 13L22 17L13 16L16 19L0 14Z');
            if(side>0)fill('#477469','M6 6L20 12L15 12L17 14L9 11Z');
            g.restore();
          }
        }
      });
    }
    function balloon(){
      // Backlit silk with curved gores, suspension lines and a wicker basket.
      line('#542742',0.9,'M-12 46L-4 63M-5 48L-2 63M5 48L2 63M12 46L4 63');
      fill('#582c38','M-5 61H5L4 68H-4Z');
      rect('#d5803d',-4,62,4,5);
      rect('#ffcd73',-5,61,10,1.4);
      const canopy=new Path2D('M-9 50C-17 40-36 22-36 4C-36-17-21-31 0-31C21-31 36-17 36 4C36 22 17 40 9 50Z');
      g.save();g.clip(canopy);
      rect(gradient(-31,50,'#ff8133','#f33628','#881034'),-36,-31,72,82);
      const silk=gradient(-31,50,'#fffce0','#ffda8e','#e26d45');
      fill(silk,'M0-31C-15-26-15 3-3 50H3C15 3 15-26 0-31M-4-31C-45-23-30 21-8 50H-5C-23 7-25-23-4-31M4-31C45-23 30 21 8 50H5C23 7 25-23 4-31');
      const shade=g.createLinearGradient(-36,0,36,12);
      shade.addColorStop(0,'#ffdc66bd');shade.addColorStop(.38,'#ffbd3500');
      shade.addColorStop(1,'#650e54a3');
      rect(shade,-36,-31,72,82);
      line('#fef1b56e',1,'M-31-2Q-30-20-15-26M-34 7Q-33 14-31 18');
      line('#64264488',.85,'M-24 33Q0 39 24 33');
      g.restore();
      fill('#5a2844','M-11 48Q0 50 11 48L8 52H-8Z');
      rect('#ffaf4c',-8,52,16,1);
    }

    // Sunset and distant ridges.
    rect(gradient(0,113,'#217cab','#88c6db','#ffcea2','#ff9468','#fa7770'),0,0,W,120);
    const glow=g.createRadialGradient(96,76,15,96,76,96);
    glow.addColorStop(0,'#fff795a3');glow.addColorStop(1,'#fff5bc00');
    rect(glow,0,0,195,120);
    place(-14,23,.92,cloud);place(264,17,.66,cloud);place(111,43,.46,cloud);
    oval('#fffacd',96,77,21);
    fill('#fff0ab','M4 67L42 63L83 66L60 67ZM100 74L127 71L155 73L117 74Z');
    fill(gradient(50,114,'#9a6993','#d77982','#ffba72'),
      'M0 81L26 67L49 84L58 82L81 95L97 101L126 88L139 89L162 67L169 65L180 52L195 75L210 80L228 101L265 82L307 47L320 50V120H0Z');
    fill('#ffe1b6','M147 81L162 67L169 65L180 52L174 71L172 66L165 75L164 71L154 80L158 74ZM278 71L307 47L300 61L296 60L283 69L285 65Z');
    fill('#8a5b8738','M166 84L180 52L181 67L190 79L179 72L177 79L174 74ZM282 80L307 47L320 50L307 56L298 70L300 64Z');
    fill(gradient(56,120,'#6f5886','#ad7e97','#f8b094'),
      'M0 54Q27 63 42 84L57 93L73 98L91 109H116Q139 94 152 97L180 84L197 88L243 113L273 82L320 64V120H0Z');
    fill('#526784','M0 74Q26 82 38 98L61 106L87 116H0ZM135 115Q157 100 186 102T232 95L281 78L320 75V120Z');
    fill('#2a5666','M0 92L54 111L77 117H0ZM186 119L259 99L320 86V123Z');
    for(let i=0;i<90;i++){
      const x=220+rand()*102;
      pine(x,117-(x-220)*.25,5+rand()*12,'#2a5666');
    }
    line('#4a4964',1.15,'M108 30Q113 29 116 34Q118 28 123 28M126 23Q129 22 131 25Q132 21 136 21M90 41Q94 40 96 44Q97 40 100 39');
    place(222,36,.9,balloon);
    place(147,60,.24,balloon);

    // Reflect the landscape a scan line at a time. Ripples widen towards us.
    const lake=116;
    rect(gradient(lake,H,'#ffc790','#55cbd1','#208eae','#154c6b'),0,lake,W,H-lake);
    const reflection=document.createElement('canvas');
    reflection.width=W;reflection.height=lake;
    reflection.getContext('2d',{willReadFrequently:true}).drawImage(canvas,0,0);
    g.globalAlpha=.43;
    for(let y=0;y<H-lake;y++){
      const shift=(rand()-.5)*(3+y*.28);
      g.drawImage(reflection,0,lake-1-y,W,1,Math.round(shift),lake+y,W,1);
    }
    g.globalAlpha=1;
    for(let i=0;i<260;i++){
      const y=rand()*84,len=2+rand()*(5+y*.14);
      rect(i%3?'#ffeed257':'#1649773d',rand()*W,lake+y,len,.25+rand()*.9);
      if(i<140){
        const x=96+(rand()-.5)*(18+y*.58);
        rect(i%3?'#ffdb84':'#fffccd',x-len/2,lake+y,len,.4+rand()*1.1);
      }
    }
    fill('#153e50','M248 124Q269 116 283 113L320 103V125Z');
    for(let i=0;i<15;i++){
      const x=270+rand()*55;
      pine(x,124-(x-270)*.1,(x-270)*.8+rand()*20,'#153e50');
    }
    // Boat, sails and wake.
    fill('#ffefc8','M25 154Q77 147 129 150L122 152Z');
    fill('#3a394f','M93 144Q112 147 131 143L124 150H99Z');
    rect('#ff9950',99,146,25,1);
    rect('#523345',110,109,1.1,36);
    fill('#fff8cb','M112 109Q117 131 131 141L112 143ZM108 118L94 141L108 143Z');
    fill('#ff8350','M110 109L103 111L110 113ZM112 133L123 131L126 135L112 137Z');
    line('#ffe9ae',1,'M98 156H126M103 159H119M109 163H123');

    // Wildflowers along the near bank frame the open water.
    fill('#123f4a','M0 153Q66 175 100 184L180 200H0ZM188 200Q272 188 320 157V200Z');
    for(let i=0;i<22;i++){
      const x=rand()*59;
      pine(x,165+x*.25,21+rand()*45,'#1e5961');
    }
    fir(17,179,118);fir(46,178,81);
    for(let i=0;i<380;i++){
      const x=rand()*320,y=169+rand()*38+28*Math.sin(x/100);
      if(y>207)continue;
      const h=5+rand()*14,dx=rand()*16-8;
      const ink=['#28575b','#599463','#0e3948','#98bc61'][i%4];
      line(ink,1.3,'M'+x+' '+y+'l'+dx+' -'+h);
      if(i%4===0){
        const petal=['#ff5743','#ffb92e','#fff3c3'][i%3],r=.8+rand()*1.6;
        oval(petal,x+dx-r*.62,y-h-.3,r);
        oval(petal,x+dx+r*.62,y-h-1,r);
        oval('#ffdb59',x+dx,y-h,.9);
      }
    }
    return g.getImageData(0,0,W,H).data;
  }

  // Four bits index a fixed, scene-specific palette. Eight bits use RGB332.
  const palette=[0x123746,0x2b5769,0x4888a9,0x60a8b9,0x99d1d4,0x757393,0xb28b92,0x538764,
    0x803249,0xd84c36,0xff9057,0xffbe74,0xfee0a9,0xfff9d0,0xefa19a,0x4a374a];
  function colour(r,g,b,bits){
    if(bits===1)return 299*r+587*g+114*b>=127500?0xffffff:0;
    if(bits===4){
      let distance=Infinity,best;
      for(const ink of palette){
        const diff=(r-(ink>>16))**2+(g-(ink>>8&255))**2+(b-(ink&255))**2;
        if(diff<distance){distance=diff;best=ink;}
      }
      return best;
    }
    if(bits===8){
      r=Math.round(Math.round(r*7/255)*255/7);
      g=Math.round(Math.round(g*7/255)*255/7);
      b=Math.round(b/85)*85;
    }
    return (r<<16)|(g<<8)|b;
  }
  function rasterise(rgba,width,bits){
    if(![320,160,80].includes(width)||![1,4,8,24].includes(bits))throw RangeError('Invalid bitmap settings');
    const stride=W/width,n=stride*stride;
    const result=new Uint8ClampedArray(W*H*4/n);
    let out=0;
    // Average non-overlapping source blocks before palette lookup.
    for(let y=0;y<H;y+=stride)for(let x=0;x<W;x+=stride){
      let r=0,g=0,b=0;
      for(let dy=0;dy<stride;dy++)for(let dx=0;dx<stride;dx++){
        const i=((y+dy)*W+x+dx)*4;
        r+=rgba[i];g+=rgba[i+1];b+=rgba[i+2];
      }
      const ink=colour(Math.round(r/n),Math.round(g/n),Math.round(b/n),bits);
      result[out++]=ink>>16;
      result[out++]=ink>>8&255;
      result[out++]=ink&255;
      result[out++]=255;
    }
    return result;
  }
  function draw(canvas,width,bits){
    source??=landscape();
    const pixels=rasterise(source,width,bits);
    canvas.width=width;canvas.height=width*H/W;
    canvas.getContext('2d').putImageData(new ImageData(pixels,width),0,0);
  }
  return Object.freeze({draw,rasterise});
})();
