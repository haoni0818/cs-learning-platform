'use strict';
// Standalone demonstrations for the 24 Chapter 1 skills. Only the visible
// topic, skill, title and prompt are read. Never use an answer, a learner ID,
// a network request, or a copy of the assessment code to run a demonstration.
window.SkillLab=(()=>{
  const display=value=>window.CSEnglish?.text?.(value)??value;
  const add=(host,tag,cls,text)=>{
    const el=document.createElement(tag);el.className=cls;
    if(text!=null)el.textContent=text;
    host.append(el);
    return el;
  };
  const box=(host,cls)=>add(host,'div',cls);
  function button(host,cls,text,handler){
    const el=add(host,'button',cls,text);
    el.type='button';el.onclick=handler;
    return el;
  }
  const icon=(host,name)=>add(host,'i','ti ti-'+name).setAttribute('aria-hidden','true');
  const bits=(n,w=8)=>n.toString(2).padStart(w,'0');
  const thousands=n=>n.toLocaleString('en-US');
  const scene=(question,controls,tip,show)=>({question,controls,tip,show});
  const example=(draw,work,result)=>({draw,work,result});

  // Compact diagrams. Every picture is accompanied by its calculation in text.
  function tiles(p,entries,cls=''){
    const group=box(p,'sl-tiles '+cls);
    for(const [main,sub,tone=''] of entries){
      const cell=box(group,'sl-tile '+tone);
      add(cell,'b','',main);
      if(sub!=null)add(cell,'span','',sub);
    }
  }
  function register(p,value,opts={}){
    const {width=8,signed=false,highlight=[],weights=true}=opts;
    const digits=bits(value,width);
    tiles(p,[...digits].map((n,i)=>{
      const weight=2**(width-1-i);
      return [n,weights?(signed&&i===0?'−':'')+weight:null,
              highlight.includes(i)?'sl-purple':n==='1'?'sl-green':''];
    }),'sl-bits');
  }
  function ribbon(p,entries){
    const row=box(p,'sl-ribbon');
    for(const [word,tone=''] of entries)add(row,'b',tone,word);
  }
  function blocks(p,rows){
    const sheet=box(p,'sl-blocks');
    for(const line of rows){
      const strip=box(sheet,'sl-row');
      for(const [count,tone] of line){
        for(let i=0;i<count;i++)add(strip,'span',tone);
      }
    }
  }
  function board(p,palette,indices,columns){
    const panel=box(p,'sl-board');
    panel.style.gridTemplateColumns='repeat('+columns+',1fr)';
    for(const i of indices)box(panel,'').style.backgroundColor=palette[i];
  }
  function chart(p,w,h){
    const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
    svg.setAttribute('viewBox','0 0 '+w+' '+h);svg.setAttribute('class','sl-chart');
    p.append(svg);
    return (tag,values)=>{
      const shape=document.createElementNS(svg.namespaceURI,tag);
      for(const [key,v] of Object.entries(values))shape.setAttribute(key,v);
      svg.append(shape);
      return shape;
    };
  }

  const numbers=[
    ()=>scene('How many bytes apart are these units?',['1 KiB vs 1 kB','1 MiB vs 1 MB'],
      'Each step up with a binary prefix multiplies by 1024. Convert both sizes to bytes.',i=>{
        const a=1024**(i+1),b=1000**(i+1);
        return example(p=>{
          tiles(p,[[i?'MiB':'KiB',i?'1024 × 1024':'1024','sl-green'],
                   [i?'MB':'kB',i?'1000 × 1000':'1000','sl-purple']]);
        },thousands(a)+' − '+thousands(b),'Difference · '+thousands(a-b)+' B');
      }),
    has=>{
      const base=has(13)||has(45)?18:13;
      return scene('How much does switching on the bit with weight 32 add?',['32 off','32 on'],
        'Add the weights of the set bits. Pad the eight-bit number with leading zeros.',i=>{
          const value=base+32*i;
          const terms=[32,16,8,4,2,1].filter(t=>value&t);
          return example(p=>register(p,value,{highlight:[2]}),
            terms.join(' + ')+' = '+value,'8-bit binary '+bits(value));
        });
    },
    has=>{
      const high=has('00111011')||has('00111111')?5:3;
      return scene('Which hex digit changes when you edit the last four bits?',['Last four 1011','Last four 1111'],
        'Four bits give one hex digit. Use A to F for 10 to 15.',i=>{
          const low=i?15:11,digit=low.toString(16).toUpperCase();
          return example(p=>tiles(p,[[bits(high,4),high,'sl-green'],[bits(low,4),digit,'sl-purple']]),
            bits(low,4)+' = '+(i?'8 + 4 + 2 + 1':'8 + 2 + 1')+' = '+low,
            'Hex '+high+digit);
        });
    },
    has=>{
      const base=has(27)||has(37)?46:27;
      return scene('Which four BCD bits change when you edit the tens digit?',[base+'',base+10+''],
        '8421 BCD uses four bits per decimal digit.',i=>{
          const first=Math.floor(base/10)+i,last=base%10;
          return example(p=>tiles(p,[[first,'Tens','sl-purple'],[last,'Units','sl-green']]),
            first+' → '+bits(first,4)+'　'+last+' → '+bits(last,4),
            'BCD '+bits(first,4)+' '+bits(last,4));
        });
    }
  ];

  function negatives(has,two){
    const n=[12,20,36].find(v=>![v-1,v,v+1].some(has));
    const controls=['Positive','Invert bits'];
    if(two)controls.push('Add 1');
    return scene('How do you turn +'+n+' into −'+n+' using '+(two?'two’s complement':'ones’ complement')+'?',controls,
      two?'To check an eight-bit result, subtract the positive value from 256.':'Flip every bit exactly once. Stop there for ones’ complement.',i=>{
        const value=[n,255-n,256-n][i];
        const terms=[32,16,8,4].filter(t=>n&t).join(' + ');
        const text=[n+' = '+terms+'. Write all eight bits.','Change each 0 to 1 and each 1 to 0.',bits(value-1)+' + 1'][i];
        return example(p=>{
          if(i)ribbon(p,[[bits(i===1?n:value-1)],['↓ '+controls[i],'sl-purple']]);
          register(p,value,{weights:false});
        },text,['Positive','ones’ complement','two’s complement'][i]+' '+bits(value));
      });
  }
  const signed=[
    has=>negatives(has,false),
    has=>negatives(has,true),
    has=>{
      const low=has('10000101')?10:5;
      return scene('What happens when the leading bit changes from 0 to 1?',['First bit 0','First bit 1'],
        'In eight-bit two’s complement the first bit has weight −128. The other seven weights stay the same.',i=>{
          const value=i*128+low;
          return example(p=>register(p,value,{signed:true,highlight:[0]}),
            (i?'−128':'0')+' + '+(low===5?'4 + 1':'8 + 2'),
            'Signed value '+(low-128*i));
        });
    },
    has=>{
      // Pick two sums outside the current pair's range, without solving it.
      const nearLimit=has(/\+(?:[1-9]|[1-5]\d|6[0-4])\b/);
      const a=nearLimit?124:121,second=nearLimit?[2,120]:[6,7];
      return scene('How can two positive numbers add up to a negative result?',second.map(b=>a+' + '+b),
        'Eight-bit two’s complement tops out at +127. When two positive values give a leading 1, the sum has overflowed.',i=>{
          const sum=a+second[i];
          return example(p=>register(p,sum,{signed:true,highlight:[0]}),
            a+' + '+second[i]+' = '+sum+(i?', above 127':', within range'),
            i?'Read as '+sum+' − 256 = '+(sum-256):'Read as +'+sum);
        });
    }
  ];

  const letter=code=>String.fromCharCode(code);
  function ascii(has,caps){
    const start=caps?[65,70,75].find(c=>!has(letter(c+2))&&!has(letter(c+3))):97;
    const offset=caps?2:has(99)||has(100)?5:2;
    const controls=[0,1].map(i=>caps?letter(start+offset+i):String(start+offset+i));
    return scene(caps?'Starting at '+letter(start)+', how does the ASCII code change?':'If a is 97, which letters do these codes represent?',
      controls,'ASCII letters of the same case have consecutive codes. Start counting at zero.',i=>{
        const n=offset+i,code=start+n;
        return example(p=>tiles(p,Array.from({length:offset+2},(_,j)=>
            [letter(start+j),start+j,j===n?'sl-purple':j?'':'sl-green']),'sl-letters'),
          caps?start+' + '+n+' = '+code:code+' − 97 = '+n+' steps',
          caps?'7-bit ASCII '+bits(code,7):'From a to '+letter(code));
      });
  }
  const characters=[
    has=>ascii(has,true),
    has=>ascii(has,false),
    ()=>scene('How many more UTF-8 bytes does ★ take?',['AB€','AB€★'],
      'A and B take one byte each. The symbols € and ★ take three bytes each.',i=>{
        const text=i?'AB€★':'AB€';
        return example(p=>{
          tiles(p,[...text].map((c,j)=>[c,j<2?'1 B':'3 B',j<2?'sl-green':'sl-purple']));
          blocks(p,[[[2,'sl-green'],[3*(1+i),'sl-purple']]]);
        },'2 × 1 + '+(i+1)+' × 3','Total '+(5+3*i)+' B');
      }),
    ()=>scene('Does one more packed ASCII character need another byte?',['7 characters','8 characters'],
      'Store eight bits per row. The eighth seven-bit character fills the seven bits of padding at the end.',i=>{
        const n=7+i;
        const tones=['sl-green','sl-purple','sl-gold'];
        return example(p=>blocks(box(p,'sl-pack'),Array.from({length:7},(_,row)=>{
          const used=7-row;
          return [[used,tones[row%3]],[8-used,!i&&row===6?'sl-pad':tones[(row+1)%3]]];
        })),n+' × 7 = '+7*n+' bits, '+(i?'exact fit':'7 padding bits'),
          i?'56 ÷ 8 = 7 B':'(49 + 7) ÷ 8 = 7 B');
      })
  ];

  const colours=['#147b62','#ffba59','#7764c6','#5ebecd'];
  function pixels(p,depth){
    const palette=Array.from({length:2**depth},(_,i)=>colours[i]||'hsl('+(i*41%360)+' 50% 58%)');
    const sequence=[0,1,0,1,1,2,3,0,0,3,2,1,1,0,1,0];
    board(p,palette,Array.from({length:16},(_,j)=>depth<=2?sequence[j]%palette.length:
      (j*3)%palette.length),4);
  }
  const images=[
    ()=>scene('Can the same number of bits store one more colour?',['2 colours','3 colours'],
      'With n bits you have 2ⁿ codes. Choose the fewest bits that cover all the colours.',i=>
        example(p=>tiles(p,Array.from({length:i?4:2},(_,j)=>[
          bits(j,1+i),['Green','Orange','Purple','Unused'][j],['sl-green','sl-gold','sl-purple',''][j]])),
          i?'One bit gives two codes. Two bits give four.':'One bit gives the codes 0 and 1.','Minimum depth · '+(i+1)+(i?' bits/pixel':' bit/pixel'))),
    ()=>scene('What happens to the vector file size when you add a circle?',['1 circle','2 circles'],
      'Each circle uses one byte each for x, y and radius, plus three for RGB. Store the header only once.',i=>{
        const n=i+1;
        return example(p=>{
          const draw=chart(p,210,62);
          for(let j=0;j<n;j++){
            const cx=n===1?105:64+j*82;
            draw('circle',{cx,cy:31,r:j?21:29,fill:j?colours[2]:colours[0]});
            draw('circle',{cx,cy:31,r:2,fill:'#fff'});
            draw('path',{d:'M'+cx+' 31h'+(j?21:29),stroke:'#fff','stroke-width':1.8});
          }
          ribbon(p,[['Header 4 B'],['Circle 6 B','sl-green'],...(i?[['Circle 6 B','sl-purple']]:[])]);
        },'Per circle 3 × 1 + 3 = 6 B','4 + '+n+' × 6 = '+(4+n*6)+' B');
      }),
    ()=>scene('How does colour depth affect this 4 × 4 bitmap?',['1 bit/pixel','2 bits/pixel'],
      'Find the uncompressed size in bits. Convert to bytes and add the two-byte header.',i=>{
        const n=i+1;
        return example(p=>pixels(p,n),'4 × 4 × '+n+' ÷ 8 = '+(2*n)+' B',
          'File size '+(2*n)+' + 2 = '+(2*n+2)+' B');
      }),
    ()=>scene('How can you find the depth of a 4 × 4 bitmap with a two-byte header?',['8 B file','12 B file'],
      'The pixels are tightly packed. Subtract the header, then multiply by eight to get the pixel data in bits.',i=>{
        const total=8+4*i,depth=(total-2)*8/16;
        return example(p=>{
          blocks(p,[[[2,'sl-purple'],[total-2,'sl-green']]]);
          ribbon(p,[['Header 2 B','sl-purple'],['Pixels '+(total-2)+' B','sl-green']]);
        },'('+total+' − 2) × 8 = '+((total-2)*8)+' bits',
           ((total-2)*8)+' ÷ 16 = '+depth+' bits/pixel');
      })
  ];

  function signal(p,levels,count){
    const draw=chart(p,244,94);
    for(let y=0;y<levels;y++){
      const top=8+y*78/(levels-1);
      draw('path',{d:'M5 '+top+'H239',stroke:'#b3c9c3','stroke-width':1,'stroke-dasharray':'4 3'});
    }
    let line='';
    const step=78/(levels-1);
    for(let x=0;x<230;x++){
      const y=47-34*Math.sin((x+8)/35);
      line+=(x?'L':'M')+(7+x)+' '+y;
    }
    draw('path',{d:line,stroke:'#557774',fill:'none','stroke-width':1.75});
    for(let k=0;k<count;k++){
      const x=230/count*k;
      const y=47-34*Math.sin((x+8)/35);
      const quantized=8+step*Math.round((y-8)/step);
      draw('path',{d:'M'+(7+x)+' 90V'+quantized,stroke:'#17795e','stroke-width':1.5});
      draw('circle',{cx:7+x,cy:quantized,r:4.5,fill:'#6649bc',stroke:'white','stroke-width':1.4});
    }
  }
  const audio=[
    ()=>scene('How many levels can a sample have with one extra bit?',['2 bits','3 bits'],
      'Each dashed line is a possible amplitude. An extra bit doubles the levels without changing the sample count.',i=>{
        const levels=2**(i+2);
        return example(p=>signal(p,levels,10),
          'Codes '+bits(0,i+2)+' to '+bits(levels-1,i+2),
          (i?'2³':'2²')+' = '+levels+' levels');
      }),
    ()=>scene('What does doubling the sample rate do over 2 ms?',['2 kHz','4 kHz'],
      'Each point is one sample. Count only the left channel here. The right channel is separate.',i=>{
        const hz=(2+2*i)*1000;
        return example(p=>signal(p,8,hz/500),
          '2 ms = 0.002 s at '+thousands(hz)+' Hz',
          thousands(hz)+' × 0.002 = '+hz/500+' samples');
      }),
    ()=>scene('How does stereo change the size of a one-second recording?',['Mono','Stereo'],
      'Each channel uses 2 kHz and 16 bits per sample. Count only uncompressed PCM data.',i=>
        example(p=>ribbon(p,[['Left 4,000 B','sl-green'],...(i?[['Right 4,000 B','sl-purple']]:[])]),
          'Per channel 2,000 × 16 ÷ 8 = 4,000 B','4,000 × '+(i+1)+' = '+thousands(4000*(i+1))+' B')),
    ()=>scene('How long will 1,000 bytes of mono audio last?',['8 bits/sample','16 bits/sample'],
      'The sample rate is 1 kHz. Divide the total bytes by the bytes per second.',i=>{
        const bytes=1000*(1+i);
        return example(p=>{
          blocks(p,[[[i?5:10,'sl-green'],[i?5:0,'sl-pad']]]);
          ribbon(p,[['0 s'],[i?'To 0.5 s':'To 1 s','sl-green'],['1 s']]);
        },'Per second 1,000 × '+(8+8*i)+' ÷ 8 = '+thousands(bytes)+' B',
          '1,000 ÷ '+thousands(bytes)+' = '+(1000/bytes)+' s');
      })
  ];

  const compression=[
    ()=>scene('How many runs do we save if the last two pixels turn green?',['Two colours','All green'],
      'RLE groups consecutive pixels of the same colour. Each run uses one byte for length and one for colour.',i=>
        example(p=>{
          blocks(p,[[[3,'sl-green'],[2,i?'sl-green':'sl-purple']]]);
          ribbon(p,i?[['5 × green','sl-green']]:[['3 × green','sl-green'],['2 × purple','sl-purple']]);
        },i?'Adjacent green pixels form one run.':'A new colour starts a new run.',(i?1:2)+' × 2 = '+(i?2:4)+' B')),
    ()=>scene('Each run holds up to 15 pixels. What does one more pixel cost?',['180 pixels','181 pixels'],
      'All pixels have one colour. Each box is one byte holding a run length. Any remainder needs another box.',i=>
        example(p=>{
          const row=box(p,'sl-runs');
          for(let j=0;j<12;j++)add(row,'b','sl-green','15');
          add(row,'b',i?'sl-purple':'sl-pad',i?'1':'');
        },(180+i)+' ÷ 15 = 12 remainder '+i,'Minimum '+(12+i)+' B')),
    ()=>scene('How much can a one-byte code for the three bytes of CAT save?',['2 copies','4 copies'],
      'The dictionary stores CAT and its code once, using four bytes. Each copy in the text then needs one byte.',i=>{
        const copies=i?4:2;
        return example(p=>{
          ribbon(p,Array.from({length:copies},()=>['CAT','sl-green']));
          ribbon(p,[['CAT → 1','sl-purple'],...Array.from({length:copies},()=>['1','sl-green'])]);
        },'Original 3 × '+copies+' = '+(3*copies)+' B, compressed 4 + '+copies+' = '+(4+copies)+' B',
          'Saved '+(3*copies)+' − '+(4+copies)+' = '+(2*copies-4)+' B');
      }),
    ()=>scene('What percentage of the original 250 bytes did we save?',['190 B left','130 B left'],
      'Find the bytes saved. Divide by the original size and multiply by 100%.',i=>{
        const saved=60*(1+i);
        return example(p=>{
          const meter=box(p,'sl-size');
          add(meter,'span','sl-purple','Left').style.flex=250-saved;
          add(meter,'span','sl-green','Saved').style.flex=saved;
        },'Saved 250 − '+(250-saved)+' = '+saved+' B',
          saved+' ÷ 250 × 100% = '+(saved/250*100)+'%');
      })
  ];

  const lessons=new Map([
    ['数制与单位',numbers],['补码运算',signed],['字符编码',characters],
    ['图像表示',images],['声音采样',audio],['数据压缩',compression]
  ]);
  function getLesson(q){
    if(!q||!Number.isInteger(q.skill))return null;
    const lesson=lessons.get(q.topic)?.[q.skill];
    if(!lesson)return null;
    const prompt=String(q.prompt||'');
    // Exclude the same example inputs. Match visible tokens, never evaluate
    // the exercise or pre-fill its answer. Classroom mode has no prompt.
    const tokens=new Set(prompt.match(/[A-Za-z]+|\d+/g)||[]);
    return lesson(test=>test instanceof RegExp?test.test(prompt):tokens.has(String(test)));
  }

  function open(host,q){
    const lesson=getLesson(q);
    if(!lesson||!host?.isConnected||host.querySelector('.sl-demo[open]'))return;
    const modal=add(host,'dialog','sl-demo');
    if(q.teacher)modal.classList.add('sl-class');
    modal.setAttribute('aria-label',display(q.label||q.topic));
    modal.onclose=()=>modal.remove();

    const head=box(modal,'sl-head');
    const heading=box(head,'sl-tag');
    icon(heading,'bulb');
    add(heading,'span','', (q.teacher?'Class demo':'Example')+' · '+display(q.label||q.topic));
    const close=button(head,'sl-close',null,()=>modal.close());
    icon(close,'x');close.setAttribute('aria-label','Close example');

    const main=box(modal,'sl-body');
    add(main,'h3','sl-question',lesson.question);
    const controls=box(main,'sl-controls');
    controls.setAttribute('role','group');controls.setAttribute('aria-label','Change the example');
    const picture=box(main,'sl-picture');
    picture.setAttribute('aria-hidden','true');
    const status=box(main,'sl-status');status.setAttribute('aria-live','polite');
    status.setAttribute('aria-atomic','true');
    const line=add(status,'div','sl-work');
    const result=add(status,'strong','sl-result');
    add(main,'p','sl-tip',lesson.tip);

    const buttons=lesson.controls.map((text,i)=>button(controls,'sl-option',text,()=>select(i)));
    function select(i){
      buttons.forEach((el,index)=>el.setAttribute('aria-pressed',String(i===index)));
      const state=lesson.show(i);
      picture.replaceChildren();
      state.draw(picture);
      line.textContent=state.work;
      result.textContent=state.result;
    }
    select(0);
    if(!q.teacher)button(main,'sl-return','Back to practice',()=>modal.close());
    modal.showModal();
    buttons[0].focus({preventScroll:true});
  }
  function mount(host,q){
    if(!Number.isInteger(q?.skill)||!lessons.get(q.topic)?.[q.skill])return;
    const launch=button(host,'sl-launch',null,()=>open(host,q));
    icon(launch,'bulb');
    launch.append(q.teacher?'Class demo':'See an example');
    launch.setAttribute('aria-haspopup','dialog');
    return launch;
  }
  // A small, ungraded experiment on the current skill. Read no exercise,
  // mark, attempt or answer. Mixed challenges keep the plain hero.
  function onToday(host,journey){
    if(!journey||journey.finished||
        journey.unit<1||journey.unit>6||!Number.isInteger(journey.step))return false;
    const lesson=getLesson({topic:journey.focus_topic,skill:journey.step});
    if(!lesson)return false;
    const storage=journey.unit===1&&journey.step===0;
    const panel=add(host,'section','sl-demo sl-inline');
    panel.setAttribute('aria-label','Interactive example');
    add(panel,'h3','sl-title',storage?'How does the gap between KiB and kB grow?':lesson.question);
    const picture=box(panel,'sl-picture');
    picture.setAttribute('aria-hidden','true');
    const line=add(panel,'div','sl-work');
    const result=add(panel,'output','sl-result');
    result.setAttribute('aria-live','polite');
    const rail=add(panel,'label','sl-rail');
    const caption=add(rail,'span');
    const slider=add(rail,'input');
    slider.type='range';slider.min=storage?'1':'0';slider.max=storage?'8':String(lesson.controls.length-1);slider.step='1';
    slider.value=storage?'3':'0';slider.setAttribute('aria-label',storage?'Number of storage units':lesson.question);
    function draw(){
      const i=Number(slider.value);
      picture.replaceChildren();
      if(storage){
        const group=box(picture,'sl-banks');
        for(let j=0;j<8;j++){
          const block=box(group,'sl-chip'+(j<i?' sl-active':''));
          for(let k=0;k<5;k++)add(block,'i');
        }
        line.textContent=i+' KiB = '+thousands(1024*i)+' B   ·   '+i+' kB = '+thousands(1000*i)+' B';
        result.textContent=24*i+' extra bytes';
        caption.textContent=i+' '+(i===1?'unit':'units');
      }else{
        const view=lesson.show(i);
        view.draw(picture);
        line.textContent=view.work;
        result.textContent=view.result;
        caption.textContent=lesson.controls[i];
      }
      slider.setAttribute('aria-valuetext',caption.textContent);
    }
    slider.oninput=draw;draw();
    host.classList.add('lp-experiment');
    return true;
  }
  return {mount,open,onToday};
})();
