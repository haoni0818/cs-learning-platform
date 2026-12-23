'use strict';

// Worked examples for private practice and the classroom. No student or
// assignment data is used. Keep the delayed assessment recipes separate.
window.WeeklyExamples=(()=>{
  function step(question,value,unit,method,hint,zh,traps=[]){
    return {question,value,unit,method,hint,zh,traps};
  }
  function fileSize(n,solo,board){
    const count=board?(solo?5:4):(solo?3:2),each=1024*((solo?7:2)+n%5),total=count*each;
    return {prompt:'A folder contains '+count+' files. Each file contains '+each+' bytes.',steps:[
      step('How many bytes are in the folder?',total,'bytes',count+' × '+each+' = '+total+' bytes.',
        'Count every file before changing the unit.','每个文件大小相同，先求所有文件的总字节数。'),
      step('What is the total size of the files in KiB?',total/1024,'KiB',total+' ÷ 1024 = '+total/1024+' KiB.',
        'One KiB contains 1024 bytes. How many groups of 1024 are there?','1 KiB 等于 1024 字节。总共能分成几组？',
        [[each/1024,'That is one file. Include all '+count+' files.'],[total/1000,'Check the divisor. One KiB is 1024 bytes.']])
    ]};
  }
  function bitmap(n,solo,convert,board){
    const count=solo?2:1,w=8*((board?(solo?8:6):(solo?4:2))+n%2),h=5+n%10,d=[2,4,6][n%3];
    const pixels=count*w*h,bits=pixels*d,unit=convert?'bytes':'bits';
    const prompt=(solo?'Two identical icons are stored. Each icon is ':'A bitmap is ')+w+' pixels wide and '+h+
      ' pixels high. Each pixel uses '+d+' bits. Ignore metadata, padding and compression.';
    const steps=[
      step('How many pixels are there in total?',pixels,'pixels',(solo?'2 × ':'')+w+' × '+h+' = '+pixels+' pixels.',
        'Count the pixels in one row, then the rows in each image.','先求一张图的像素数，再看一共有几张图。'),
      step('How many bits are needed for all the pixels?',bits,'bits',pixels+' × '+d+' = '+bits+' bits.',
        'The colour depth tells you how many bits each pixel needs.','每个像素所需的位数就是色深。像素数要乘以色深。',
        [[pixels,'That is the pixel count. How many bits does each pixel need?'],[bits/8,'You gave a byte count. This step asks for bits.']])
    ];
    if(convert)steps.push(step('How many bytes are needed for all the pixels?',bits/8,'bytes',
      bits+' ÷ 8 = '+bits/8+' bytes.','Group the bits into bytes. Each byte holds 8 bits.','8 位组成 1 字节。先求总位数，再换成字节。',
      [[bits,'That is the number of bits. How many groups of 8 bits are there?'],
        [pixels/8,'Check the colour depth before dividing by 8.']]));
    if(solo){
      const last=steps.at(-1);
      last.question='Calculate the total size of the pixel data for both icons in '+unit+'.';
      last.traps.push([last.value/2,'Check that you counted both icons and used the colour depth.']);
    }
    return {prompt,steps};
  }
  function queue(n,solo,board){
    const names='ABCDEFGHJKLMNPQRSTUVWXYZ'.split('');
    const [a,b,c,d,e]=names.concat(names).slice(n%names.length,n%names.length+5);
    const initial=[a,b,c],waiting=[...initial];
    const events=board?(solo?[null,d,e,null]:[null,d,e]):(solo?[null,d,null,e]:[d,null,e]);
    const steps=events.map((x,i)=>{
      if(x)waiting.push(x);else waiting.shift();
      const list=waiting.join(', ');
      return step('Give the queue from front to rear after operation '+(i+1)+'.',list,'',
        (x?'Add '+x+' at the rear.':'Remove the front item.')+' Queue now '+list+'.',
        'Keep the order of the remaining items. Add at the rear and remove from the front.',
        '从队首取出，在队尾加入。剩下的元素保持原顺序。');
    });
    if(solo)steps.at(-1).question='Give the final queue from front to rear.';
    return {prompt:'The queue is '+initial.join(', ')+' from front to rear.\n'+
      events.map((x,i)=>(i+1)+'. '+(x?'Add '+x:'Remove one item')).join('\n'),steps};
  }
  function log(n,solo,limits,board){
    const max=(board?(solo?52:42):(solo?21:12))+n%8,start=(board?10:3)+n%5;
    const inside=limits?(n%2?0:max):start+2,invalid=n%2?max+1:-1;
    const calls=solo?(limits?[invalid,inside]:[inside,invalid]):[limits?inside:invalid];
    const steps=[];
    let saved=start;
    for(const x of calls){
      const ok=x>=0&&x<=max,word=ok?'True':'False';
      const reason=ok?x+' is in the allowed range.':x+' is outside the allowed range.';
      const previous=saved;
      if(ok)saved=x;
      steps.push(step('What does set_page('+x+') return?',word,'',reason+' Return '+word+'.',
        'The limits 0 and '+max+' are both included.','判断输入是否在允许范围内。两个端点都算有效。'));
      steps.push(step('Where is the bookmark after this call?',saved,'',ok?'Save page '+x+'.':
        'The request failed. The bookmark stays at '+previous+'.','Only a valid request changes the bookmark.',
        '只有输入有效时才更新书签。输入无效时，保留上一次有效的页码。',
        ok?[]:[[x,'The page was rejected. Which page was saved before the call?']]));
    }
    const prompt='The bookmark is at page '+start+'. set_page(p) accepts integers from 0 to '+max+
      ' inclusive. It saves a valid page and returns True. Otherwise it returns False and keeps the bookmark.\n'+
      calls.map(x=>'set_page('+x+')').join('\n');
    if(solo){
      const last=steps.at(-1),word=steps.at(-2).value;
      last.value=word+', '+saved;
      last.question='Give the return value of the last call and the final bookmark, separated by a comma.';
      last.traps=limits?[]:[['False, '+invalid,'False means the new page was rejected. Trace the previous call.'],
        ['False, '+start,'Did the first call change the bookmark?']];
    }
    return {prompt,steps};
  }
  function counters(n,solo,separate,board){
    const a=(board?(solo?18:13):(solo?8:2))+n%4,b=3+n%6,c=2+n%5;
    const calls=separate?(solo?[['B',a],['A',b],['B',c]]:[['A',a],['B',b],['A',c]]):
      [['A',a],['A',b],...(solo?[['A',c]]:[])];
    const values={A:0,B:0};
    const steps=calls.map(([obj,k],index)=>{
      const old=values[obj];values[obj]+=k;
      const result=separate?values.A+', '+values.B:values.A;
      const question=separate?'Give A and B in that order, separated by a comma':'Give the value of A';
      return step(question+' after '+(solo?'all calls':'call '+(index+1))+'.',result,'',
        obj+' becomes '+old+' + '+k+' = '+values[obj]+'.'+(separate?' The other object stays the same.':''),
        separate?'Only the object before the dot changes.':'Add the input to the previous value.',
        separate?'只更新点号左边的对象，另一个对象保持原值。':'把传入的数加到原值上。',
        !separate&&old?[[k,'That is the last input. Include the old value.']]:[]);
    });
    return {prompt:(separate?'A and B are separate counters. Both start at 0.':'Counter A starts at 0.')+
      ' The method add(n) increases the value of that counter by n.\n'+calls.map(([obj,k])=>obj+'.add('+k+')').join('\n'),steps};
  }
  // A room, a private practice session and the two independent attempts
  // use different inputs. These worked examples need no teacher records.
  function signed(n,solo,board){
    const low=(board?(solo?75:65):(solo?50:40))+n%10;
    const bits=(128+low).toString(2);
    const parts=Array.from(bits.slice(1)).flatMap((bit,i)=>bit==='1'?[2**(6-i)]:[]);
    return {prompt:'The 8-bit two’s complement number is '+bits+'.',steps:[
      step('What is the weight of the leftmost bit?',-128,'','The leftmost bit has weight −128.',
        'Use a negative weight for the first bit.','最高位的权值是负数。8 位补码的最高位对应负的 2 的 7 次方。'),
      step('What is the sum of the other seven bit values?',low,'',parts.join(' + ')+' = '+low+'.',
        'Work from right to left. Start with 1, 2, 4, 8.','从最右边开始，权值依次是 1、2、4、8……只把值为 1 的位算进去。'),
      step('Give the denary value of the whole number.',low-128,'','−128 + '+low+' = '+(low-128)+'.',
        'Add the signed weight of the first bit to the other seven values.','将最高位的负权值与后七位的值相加。',
        [[128+low,'That is the unsigned value. Check the sign of the first weight.'],[-low,'The first bit has its own negative weight.']])
    ]};
  }
  function transfer(n,solo,board){
    const count=board?(solo?5:4):(solo?2:1),rate=80*(2+n%6),bytes=(3+n%7)*rate/8;
    const bits=count*bytes*8,time=bits/rate;
    return {prompt:(count===1?'Send one file of '+bytes+' bytes.':'Send '+count+' files of '+bytes+' bytes each.')+
      ' The rate is '+rate+' bits per second. Ignore overheads.',steps:[
      step('How many bits are sent in total?',bits,'bits',count+' × '+bytes+' × 8 = '+bits+' bits.',
        'Count all the bytes. Each byte has 8 bits.','先求总字节数，再乘 8 换成位数。'),
      step('How long does the whole transfer take in seconds?',time,'seconds',bits+' ÷ '+rate+' = '+time+' seconds.',
        'Divide the total bits by the number of bits sent each second.','用总位数除以每秒能传输的位数。',
        [[bits/8/rate,'The rate uses bits per second. Convert the file size to bits first.']])
    ]};
  }
  function loop(n,solo,board){
    const first=solo?2:1,initial=(board?6:1)+n%5;
    const a=Array.from({length:6},(_,i)=>1+(n+i*5)%12);
    const indices=[first,first+2,first+4],values=indices.map(i=>a[i-1]);
    const result=values.reduce((x,y)=>x+y,initial);
    const prompt='A[1] to A[6] contain '+a.join(', ')+' in order.\nTotal ← '+initial+
      '\nFOR i ← '+first+' TO '+indices[2]+' STEP 2\n    Total ← Total + A[i]\nNEXT i';
    return {prompt,steps:[
      step('List the indices visited, in order.',indices.join(', '),'','Start at '+first+' and add 2 each time. Visit '+indices.join(', ')+'.',
        'Include the end index if the step lands on it.','步长是 2。若正好到达终点，终点也要执行。'),
      step('List the array values used, in order.',values.join(', '),'',indices.map((i,j)=>'A['+i+'] = '+values[j]).join(', ')+'.',
        'The first value is at index 1.','数组从下标 1 开始。用每个下标找对应的值。'),
      step('Give the final value of Total.',result,'',[initial,...values].join(' + ')+' = '+result+'.',
        'Start with the initial Total and add the selected elements.','保留循环开始前的 Total，再依次加上选中的数组元素。',
        [[result-initial,'Check the initial value of Total.'],[result-values.at(-1),'Check the last iteration.']])
    ]};
  }
  function stack(n,solo,board){
    const letters='ABCDEFGHJKLMNPQRSTUVWXYZ';
    const [a,b,c,d,e]=(letters+letters).slice(n%letters.length,n%letters.length+5);
    const ops=board?(solo?[null,d,null,e,null]:[d,null,null]):(solo?[d,null,null,e,null]:[null,d,null]);
    const contents=[a,b,c],removed=[];
    const steps=[];
    ops.forEach((x,i)=>{
      if(x){contents.push(x);return;}
      const value=contents.pop();removed.push(value);
      steps.push(step('What does POP return at operation '+(i+1)+'?',value,'',
        'POP returns '+value+'. The new top is '+contents.at(-1)+'.',
        'Remove the item at the top. PUSH puts a new item there.','PUSH 把新元素放到栈顶，POP 取出当前栈顶。'));
    });
    steps.push(step('List all values returned by POP, in order.',removed.join(', '),'',
      'The removed values are '+removed.join(', ')+'.','Read only the POP results in time order.','按发生顺序记录每次 POP 的返回值。'));
    return {prompt:'The stack contains '+[a,b,c].join(', ')+' from bottom to top.\n'+
      ops.map((x,i)=>(i+1)+'. '+(x?'PUSH('+x+')':'POP')).join('\n'),steps};
  }
  function override(n,solo,board){
    const x=(board?11:2)+n%8,k=2+n%3,m=2+n%4;
    const base=x*k,result=solo?base*m:base+m,op=solo?'×':'+';
    return {prompt:'Player.points(n) returns n × '+k+'. Star inherits from Player and overrides points(n). '+
      'It returns super().points(n) '+op+' '+m+'. p is a Star object. The call is p.points('+x+').',steps:[
      step('Which class supplies the method called first?', 'Star','','p is a Star, so its override runs first.',
        'Find the class used to create p.','先看 p 属于哪个类。子类重写了这个方法。'),
      step('What value does super().points('+x+') return?',base,'','Player.points returns '+x+' × '+k+' = '+base+'.',
        'Use the calculation in Player.','super() 调用父类的方法。先算父类的返回值。'),
      step('What does p.points('+x+') return?',result,'','Star.points returns '+base+' '+op+' '+m+' = '+result+'.',
        'Finish the calculation in Star after the parent method returns.','父类方法返回后，子类还要继续计算。',
        [[base,'That is the value from Player. Complete the calculation in Star.']])
    ]};
  }
  function recursive(n,solo,board){
    const base=(board?11:2)+n%8,top=solo?4:3,k=1+n%2;
    let total=base;
    const steps=[step('What does R(0) return?',base,'','The base case returns '+base+'.',
      'Find the call that makes no further calls.','先找不再调用自身的那一项。')];
    for(let i=1;i<=top;i++){
      const previous=total;total+=i*k;
      steps.push(step('What does R('+i+') return?',total,'','R('+i+') = '+i*k+' + '+previous+' = '+total+'.',
        'Use the returned value of R('+(i-1)+') in this call.','先得到上一层的返回值，再加上本层的数值。',
        [[total-base,'Include the value returned by the base case.']]));
    }
    return {prompt:'R(0) returns '+base+'. For positive integers n, R(n) returns '+(k===1?'n':'2 × n')+' + R(n − 1). Trace R('+top+').',steps};
  }
  function search(n,solo,board){
    const start=solo?1:0,base=(board?61:11)+n%9;
    const a=Array.from({length:solo?8:7},(_,i)=>base+i*(2+n%4));
    const target=a[(solo?[0,2,4,7]:[0,2,4,6])[n%4]],path=[],read=[],steps=[];
    let low=start,high=start+a.length-1;
    while(low<=high){
      const mid=Math.floor((low+high)/2),value=a[mid-start];
      path.push(mid);read.push(value);
      const update=value===target?'Match.':value<target?'Set low to '+(mid+1)+'.':'Set high to '+(mid-1)+'.';
      steps.push(step('Which index is tested on comparison '+path.length+'?',mid,'',
        '('+low+' + '+high+') DIV 2 = '+mid+'. A['+mid+'] = '+value+'. '+update,
        'Use the current low and high indices. Discard the previous mid after a miss.','用当前区间的两个下标求中点。若没有命中，下一轮排除刚检查的中点。'));
      if(value===target)break;
      if(value<target)low=mid+1;else high=mid-1;
    }
    steps.push(step('List all indices tested in order, including the match.',path.join(', '),'',
      'Test indices '+path.join(', ')+'.','Write the index of each comparison.','每次比较都写下对应的下标，包括命中的那次。',
      [[read.join(', '),'These are the values. Give their indices instead.']]));
    return {prompt:'A['+start+'] to A['+(start+a.length-1)+'] contain '+a.join(', ')+' in order.\nSearch the whole array for '+target+
      ' using binary search. Use mid = (low + high) DIV 2.',steps};
  }
  function links(n,solo,board){
    const letters='ABCDEFGHJKLMNPQRSTUVWXYZ';
    const path=board?(solo?[3,0,2,1]:[1,2,0]):(solo?[2,0,3,1]:[2,1,0]);
    const data=(letters+letters).slice(n%letters.length,n%letters.length+path.length).split('');
    const next=data.map((_,i)=>path[path.indexOf(i)+1]??-1);
    const result=path.map(i=>data[i]).join(', ');
    const steps=path.map((i,j)=>step('Which index is visited on step '+(j+1)+'?',i,'',
      'Data['+i+'] = '+data[i]+'. Next['+i+'] = '+next[i]+'.'+(next[i]===-1?' Stop.':''),
      j?'Read Next at the previous index.':'Start at the given index.',
      j?'读上一个结点的 Next 字段，找到下一个下标。':'从题目给出的起始下标开始。'));
    steps.push(step('List the data values visited in order.',result,'','The values are '+result+'.',
      'Read Data at each visited index. Stop before using −1 as an index.','按访问顺序读取 Data。遇到 −1 就停止。',
      [[data.join(', '),'That is array order. Follow the links.'],[path.join(', '),'Those are indices. Look up Data for each one.']]));
    return {prompt:'Indices run from 0 to '+(data.length-1)+'. In index order, Data = ['+data.join(', ')+'] and Next = ['+
      next.join(', ')+']. Start at index '+path[0]+'. Stop at −1.',steps};
  }
  const extra={signed1:signed,transfer1:transfer,loop1:loop,stack1:stack,override1:override,recur1:recursive,
    search1:search,links1:links};

  function lesson(key,n,solo=false,board=false){
    if(Object.hasOwn(extra,key))return extra[key](n,solo,board);
    switch(key){
      case 'kib1':return fileSize(n,solo,board);
      case 'pixels1':case 'bits1':return bitmap(n,solo,key==='bits1',board);
      case 'fifo1':return queue(n,solo,board);
      case 'keep1':case 'limits1':return log(n,solo,key==='limits1',board);
      case 'objects1':case 'add1':return counters(n,solo,key==='objects1',board);
      default:throw Error('Unknown practice topic');
    }
  }

  return Object.freeze({lesson});
})();
