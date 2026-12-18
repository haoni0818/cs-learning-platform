'use strict';
// Standalone demonstrations for the 24 Chapter 1 skills. Only the visible
// topic, skill, title and prompt are read. Never use an answer, a learner ID,
// a network request, or a copy of the assessment code to run a demonstration.
window.SkillLab=(()=>{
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
    ()=>scene('换一个前缀，两种单位相差多少字节？',['1 KiB 和 1 kB','1 MiB 和 1 MB'],
      '前缀带 i 时，每升一级乘 1024。先把两边都换成字节。',i=>{
        const a=1024**(i+1),b=1000**(i+1);
        return example(p=>{
          tiles(p,[[i?'MiB':'KiB',i?'1024 × 1024':'1024','sl-green'],
                   [i?'MB':'kB',i?'1000 × 1000':'1000','sl-purple']]);
        },thousands(a)+' − '+thousands(b),'相差 '+thousands(a-b)+' B');
      }),
    has=>{
      const base=has(13)||has(45)?18:13;
      return scene('打开位权 32，数值会增加多少？',['关掉 32','打开 32'],
        '只加标为 1 的位权。写满八位，左边空位填 0。',i=>{
          const value=base+32*i;
          const terms=[32,16,8,4,2,1].filter(t=>value&t);
          return example(p=>register(p,value,{highlight:[2]}),
            terms.join(' + ')+' = '+value,'八位二进制 '+bits(value));
        });
    },
    has=>{
      const high=has('00111011')||has('00111111')?5:3;
      return scene('只改右边四位，哪个十六进制位会变？',['右边 1011','右边 1111'],
        '四个二进制位对应一个十六进制位。10 到 15 依次写成 A 到 F。',i=>{
          const low=i?15:11,digit=low.toString(16).toUpperCase();
          return example(p=>tiles(p,[[bits(high,4),high,'sl-green'],[bits(low,4),digit,'sl-purple']]),
            bits(low,4)+' = '+(i?'8 + 4 + 2 + 1':'8 + 2 + 1')+' = '+low,
            '十六进制 '+high+digit);
        });
    },
    has=>{
      const base=has(27)||has(37)?46:27;
      return scene('改动十位，BCD 的哪四位会变？',[base+'',base+10+''],
        '8421 BCD 把每个十进制数字分别编码，各占四位。',i=>{
          const first=Math.floor(base/10)+i,last=base%10;
          return example(p=>tiles(p,[[first,'十位','sl-purple'],[last,'个位','sl-green']]),
            first+' → '+bits(first,4)+'　'+last+' → '+bits(last,4),
            'BCD '+bits(first,4)+' '+bits(last,4));
        });
    }
  ];

  function negatives(has,two){
    const n=[12,20,36].find(v=>![v-1,v,v+1].some(has));
    const controls=['写正数','逐位取反'];
    if(two)controls.push('加 1');
    return scene('怎样把 +'+n+' 变为 −'+n+' 的'+(two?'补码':'反码')+'？',controls,
      two?'八位补码可以用 256 减去正数来核对。':'反码把每位的 0 和 1 互换，翻转最后一位就完成了。',i=>{
        const value=[n,255-n,256-n][i];
        const terms=[32,16,8,4].filter(t=>n&t).join(' + ');
        const text=[n+' = '+terms+'，写满八位。','0 变成 1，1 变成 0。',bits(value-1)+' + 1'][i];
        return example(p=>{
          if(i)ribbon(p,[[bits(i===1?n:value-1)],['↓ '+controls[i],'sl-purple']]);
          register(p,value,{weights:false});
        },text,['正数','反码','补码'][i]+' '+bits(value));
      });
  }
  const signed=[
    has=>negatives(has,false),
    has=>negatives(has,true),
    has=>{
      const low=has('10000101')?10:5;
      return scene('在补码里，最高位从 0 变成 1 会怎样？',['首位 0','首位 1'],
        '八位补码的最高位权是 −128。其余七位的位权保持不变。',i=>{
          const value=i*128+low;
          return example(p=>register(p,value,{signed:true,highlight:[0]}),
            (i?'−128':'0')+' + '+(low===5?'4 + 1':'8 + 2'),
            '有符号值 '+(low-128*i));
        });
    },
    has=>{
      // Pick two sums outside the current pair's range, without solving it.
      const nearLimit=has(/\+(?:[1-9]|[1-5]\d|6[0-4])\b/);
      const a=nearLimit?124:121,second=nearLimit?[2,120]:[6,7];
      return scene('两个正数相加，为何可能读出负数？',second.map(b=>a+' + '+b),
        '八位补码最多表示 +127。两个正数相加，结果首位为 1，说明发生了溢出。',i=>{
          const sum=a+second[i];
          return example(p=>register(p,sum,{signed:true,highlight:[0]}),
            a+' + '+second[i]+' = '+sum+(i?'，超出上限 127':'，没有超出上限'),
            i?'读作 '+sum+' − 256 = '+(sum-256):'读作 +'+sum);
        });
    }
  ];

  const letter=code=>String.fromCharCode(code);
  function ascii(has,caps){
    const start=caps?[65,70,75].find(c=>!has(letter(c+2))&&!has(letter(c+3))):97;
    const offset=caps?2:has(99)||has(100)?5:2;
    const controls=[0,1].map(i=>caps?letter(start+offset+i):String(start+offset+i));
    return scene(caps?'从 '+letter(start)+' 往后走，码值怎样变化？':'已知 a 是 97，这两个码值代表哪个字母？',
      controls,'同一大小写的英文字母在 ASCII 表中连续排列。起点算第 0 步。',i=>{
        const n=offset+i,code=start+n;
        return example(p=>tiles(p,Array.from({length:offset+2},(_,j)=>
            [letter(start+j),start+j,j===n?'sl-purple':j?'':'sl-green']),'sl-letters'),
          caps?start+' + '+n+' = '+code:code+' − 97 = '+n+' 步',
          caps?'七位 ASCII '+bits(code,7):'从 a 出发，走到 '+letter(code));
      });
  }
  const characters=[
    has=>ascii(has,true),
    has=>ascii(has,false),
    ()=>scene('UTF-8 里多一个“文”字，占用会增加多少？',['AB中','AB中文'],
      '这里每个英文字母占 1 字节，“中”和“文”各占 3 字节。',i=>{
        const text=i?'AB中文':'AB中';
        return example(p=>{
          tiles(p,[...text].map((c,j)=>[c,j<2?'1 B':'3 B',j<2?'sl-green':'sl-purple']));
          blocks(p,[[[2,'sl-green'],[3*(1+i),'sl-purple']]]);
        },'2 × 1 + '+(i+1)+' × 3','共 '+(5+3*i)+' B');
      }),
    ()=>scene('连续打包七位 ASCII，多一个字符就要多一字节吗？',['7 个字符','8 个字符'],
      '每行装 8 位。只在最后补 0，第 8 个字符刚好填满原来的 7 个空位。',i=>{
        const n=7+i;
        const tones=['sl-green','sl-purple','sl-gold'];
        return example(p=>blocks(box(p,'sl-pack'),Array.from({length:7},(_,row)=>{
          const used=7-row;
          return [[used,tones[row%3]],[8-used,!i&&row===6?'sl-pad':tones[(row+1)%3]]];
        })),n+' × 7 = '+7*n+' 位，'+(i?'刚好装满':'末尾补 7 位'),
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
    ()=>scene('再加一种颜色，原来的位数够用吗？',['2 种颜色','3 种颜色'],
      'n 位能编码 2ⁿ 种颜色。选容量首次达到所需颜色数的位数。',i=>
        example(p=>tiles(p,Array.from({length:i?4:2},(_,j)=>[
          bits(j,1+i),['绿','橙','紫','空位'][j],['sl-green','sl-gold','sl-purple',''][j]])),
          i?'1 位只有 2 种，2 位可编码 4 种。':'1 位有 0 和 1 两种编码。','最低色深 '+(i+1)+' 位 / 像素')),
    ()=>scene('多画一个圆，矢量文件会多大？',['1 个圆','2 个圆'],
      '每个圆的 x、y、半径各占 1 B，填充色 RGB 占 3 B。文件头只存一次。',i=>{
        const n=i+1;
        return example(p=>{
          const draw=chart(p,210,62);
          for(let j=0;j<n;j++){
            const cx=n===1?105:64+j*82;
            draw('circle',{cx,cy:31,r:j?21:29,fill:j?colours[2]:colours[0]});
            draw('circle',{cx,cy:31,r:2,fill:'#fff'});
            draw('path',{d:'M'+cx+' 31h'+(j?21:29),stroke:'#fff','stroke-width':1.8});
          }
          ribbon(p,[['文件头 4 B'],['圆 6 B','sl-green'],...(i?[['圆 6 B','sl-purple']]:[])]);
        },'每个圆 3 × 1 + 3 = 6 B','4 + '+n+' × 6 = '+(4+n*6)+' B');
      }),
    ()=>scene('同一张 4 × 4 位图，改变色深会怎样？',['每像素 1 位','每像素 2 位'],
      '未压缩的像素数据先按位计算，再换成字节。最后加上 2 B 文件头。',i=>{
        const n=i+1;
        return example(p=>pixels(p,n),'4 × 4 × '+n+' ÷ 8 = '+(2*n)+' B',
          '文件共 '+(2*n)+' + 2 = '+(2*n+2)+' B');
      }),
    ()=>scene('文件头占 2 B，怎样反推 4 × 4 位图的色深？',['文件 8 B','文件 12 B'],
      '像素数据紧密排列。扣除文件头后，字节数乘 8 就是像素总位数。',i=>{
        const total=8+4*i,depth=(total-2)*8/16;
        return example(p=>{
          blocks(p,[[[2,'sl-purple'],[total-2,'sl-green']]]);
          ribbon(p,[['文件头 2 B','sl-purple'],['像素 '+(total-2)+' B','sl-green']]);
        },'('+total+' − 2) × 8 = '+((total-2)*8)+' 位',
           ((total-2)*8)+' ÷ 16 = '+depth+' 位 / 像素');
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
    ()=>scene('增加一位，每个样本有多少个量化等级？',['2 位','3 位'],
      '每条虚线表示一个可记录的幅度。每多一位，等级数就翻倍，采样次数不变。',i=>{
        const levels=2**(i+2);
        return example(p=>signal(p,levels,10),
          '编码从 '+bits(0,i+2)+' 到 '+bits(levels-1,i+2),
          (i?'2³':'2²')+' = '+levels+' 个等级');
      }),
    ()=>scene('看左声道的 2 ms，采样率翻倍会怎样？',['2 kHz','4 kHz'],
      '每个点是一个样本。题目只问左声道，立体声的右声道另计。',i=>{
        const hz=(2+2*i)*1000;
        return example(p=>signal(p,8,hz/500),
          '2 ms = 0.002 s，每秒 '+thousands(hz)+' 次',
          thousands(hz)+' × 0.002 = '+hz/500+' 个样本');
      }),
    ()=>scene('录制 1 秒，单声道换成立体声会多大？',['单声道','立体声'],
      '每声道 2 kHz，每个样本 16 位。这里仅计算未压缩的 PCM 数据。',i=>
        example(p=>ribbon(p,[['左 4,000 B','sl-green'],...(i?[['右 4,000 B','sl-purple']]:[])]),
          '每声道 2,000 × 16 ÷ 8 = 4,000 B','4,000 × '+(i+1)+' = '+thousands(4000*(i+1))+' B')),
    ()=>scene('同样的 1,000 B 单声道数据，能录多久？',['每样本 8 位','每样本 16 位'],
      '采样率固定为 1 kHz。用总字节数除以每秒需要的字节数。',i=>{
        const bytes=1000*(1+i);
        return example(p=>{
          blocks(p,[[[i?5:10,'sl-green'],[i?5:0,'sl-pad']]]);
          ribbon(p,[['0 秒'],[i?'录到 0.5 秒':'录到 1 秒','sl-green'],['1 秒']]);
        },'每秒 1,000 × '+(8+8*i)+' ÷ 8 = '+thousands(bytes)+' B',
          '1,000 ÷ '+thousands(bytes)+' = '+(1000/bytes)+' 秒');
      })
  ];

  const compression=[
    ()=>scene('把右边两格染成绿色，能少存几段？',['两种颜色','全部绿色'],
      'RLE 把连续同色像素合并。每段用 1 B 记长度、1 B 记颜色。',i=>
        example(p=>{
          blocks(p,[[[3,'sl-green'],[2,i?'sl-green':'sl-purple']]]);
          ribbon(p,i?[['5 × 绿','sl-green']]:[['3 × 绿','sl-green'],['2 × 紫','sl-purple']]);
        },i?'相邻的绿色合在同一段。':'换颜色时，新开一段。',(i?1:2)+' × 2 = '+(i?2:4)+' B')),
    ()=>scene('每段最多 15 个像素，多一个像素会怎样？',['180 个像素','181 个像素'],
      '像素全部同色。每格代表 1 B，格内写这一段的像素数。有余数就多用一格。',i=>
        example(p=>{
          const row=box(p,'sl-runs');
          for(let j=0;j<12;j++)add(row,'b','sl-green','15');
          add(row,'b',i?'sl-purple':'sl-pad',i?'1':'');
        },(180+i)+' ÷ 15 = 12 余 '+i,'最少 '+(12+i)+' B')),
    ()=>scene('用 1 B 代码代替 3 B 的 CAT，省了多少？',['出现 2 次','出现 4 次'],
      '字典存一次 CAT 和一个代码，共 4 B。正文中每次出现 CAT 再用 1 B。',i=>{
        const copies=i?4:2;
        return example(p=>{
          ribbon(p,Array.from({length:copies},()=>['CAT','sl-green']));
          ribbon(p,[['CAT → 1','sl-purple'],...Array.from({length:copies},()=>['1','sl-green'])]);
        },'原文 3 × '+copies+' = '+(3*copies)+' B，压缩后 4 + '+copies+' = '+(4+copies)+' B',
          '节省 '+(3*copies)+' − '+(4+copies)+' = '+(2*copies-4)+' B');
      }),
    ()=>scene('原文件 250 B，压缩后节省了百分之几？',['剩 190 B','剩 130 B'],
      '先算省下了多少字节。除以原文件大小，得到的比例再乘 100%。',i=>{
        const saved=60*(1+i);
        return example(p=>{
          const meter=box(p,'sl-size');
          add(meter,'span','sl-purple','剩余').style.flex=250-saved;
          add(meter,'span','sl-green','节省').style.flex=saved;
        },'省下 250 − '+(250-saved)+' = '+saved+' B',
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
    modal.setAttribute('aria-label',q.label||q.topic);
    modal.onclose=()=>modal.remove();

    const head=box(modal,'sl-head');
    const heading=box(head,'sl-tag');
    icon(heading,'bulb');
    add(heading,'span','', (q.teacher?'课堂演示':'示例')+' · '+(q.label||q.topic));
    const close=button(head,'sl-close',null,()=>modal.close());
    icon(close,'x');close.setAttribute('aria-label','关闭例子');

    const main=box(modal,'sl-body');
    add(main,'h3','sl-question',lesson.question);
    const controls=box(main,'sl-controls');
    controls.setAttribute('role','group');controls.setAttribute('aria-label','切换示例条件');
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
    if(!q.teacher)button(main,'sl-return','回到练习',()=>modal.close());
    modal.showModal();
    buttons[0].focus({preventScroll:true});
  }
  function mount(host,q){
    if(!Number.isInteger(q?.skill)||!lessons.get(q.topic)?.[q.skill])return;
    const launch=button(host,'sl-launch',null,()=>open(host,q));
    icon(launch,'bulb');
    launch.append(q.teacher?'课堂演示':'看个例子');
    launch.setAttribute('aria-haspopup','dialog');
    return launch;
  }
  return {mount,open};
})();
