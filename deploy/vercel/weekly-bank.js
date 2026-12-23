'use strict';

// Teacher bundle only. Each new ID owns its wording, numbers and marking
// guide. Reserve 0–3 for the starter and its three editable written checks.
// Retests use separate parameters from those and from the practice lessons.
window.WeeklyBank=(()=>{
  const W=window.Weekly;
  const card=(prompt,answer,why,...patterns)=>({prompt,answer:String(answer),why,patterns});
  const pattern=(value,skill,observation,ask)=>({value,skill,observation,ask});
  const list=a=>a.join(', ');
  function signed(n,late){
    const low=[109,35,113,9][n]??((late?87:14)+n%18);
    const bits=(128+low).toString(2),answer=low-128;
    const parts=Array.from(bits).flatMap((b,i)=>i&&b==='1'?[2**(7-i)]:[]);
    return card('Convert the 8-bit two’s complement number '+bits+' to denary. Show your working.',
      answer,'The leftmost bit has weight −128. −128 + '+parts.join(' + ')+' = '+answer+'.',
      pattern(128+low,'signed1','This is the unsigned value.','What is the weight of the leftmost bit?'),
      pattern(-low,'signed1','This matches a sign-and-magnitude reading.','How do the weights differ in two’s complement?'));
  }
  function transfer(n,late){
    const size=100*(n%13+4),time=n<4?n+4:8+Math.floor(n/13)%11;
    const count=late?3:1,rate=8*size,bytes=time*size,bits=count*bytes*8;
    return card('A device sends '+(count===1?'one file of '+bytes+' bytes.':'three files of '+bytes+' bytes each.')+
      ' The rate is '+rate+' bits per second. Ignore overheads. Calculate the total time in seconds. Show your working.',
      count*time+' seconds',count+' × '+bytes+' × 8 = '+bits+' bits. '+bits+' ÷ '+rate+' = '+count*time+' seconds.',
      pattern(count*time/8,'transfer1','This matches dividing bytes by the bit rate.','What unit must the file size be in?'),
      ...(late?[pattern(time,'transfer1','This is the time for one file.','How many files are sent?')]:[]));
  }
  function loop(n,late){
    const start=late?2:1,initial=n<4?n+1:6+n%12;
    const a=Array.from({length:6},(_,i)=>2+(n*5+i*3)%13);
    const idx=[start,start+2,start+4],terms=idx.map(i=>a[i-1]);
    const total=terms.reduce((x,y)=>x+y,initial);
    return card('A[1] to A[6] contain '+list(a)+' in order.\nTotal ← '+initial+
      '\nFOR i ← '+start+' TO '+idx[2]+' STEP 2\n    Total ← Total + A[i]\nNEXT i\nGive the final value of Total. Show the indices used.',
      total,'The indices are '+list(idx)+'. '+[initial,...terms].join(' + ')+' = '+total+'.',
      pattern(total-terms[2],'loop1','This matches stopping before the last index.','Does the loop visit index '+idx[2]+'?'),
      pattern(total-initial,'loop1','This is the sum of the selected elements.','What was Total before the loop?'));
  }
  function stack(n,late){
    const a=10+(n<4?n:5+n%23),b=a+2,c=a+4,d=a+6,e=a+8;
    const operations=late?'POP, PUSH('+d+'), PUSH('+e+'), POP, POP':'PUSH('+d+'), POP, POP, PUSH('+e+'), POP';
    const removed=late?[c,e,d]:[d,c,e];
    return card('A stack contains '+list([a,b,c])+' from bottom to top. Perform '+operations+
      '. List the three values returned by POP in order. Show the top after each operation.',
      list(removed),'POP removes the top item. The successive tops are '+list(late?[b,d,e,d,b]:[d,c,b,e,b])+'.',
      pattern(list([a,b,c]),'stack1','These are the first three items added.','Which end does POP remove from?'));
  }
  function override(n,late){
    const x=n<4?3+n:8+n%17,k=2+n%4,m=6+Math.floor(n/4)%3;
    const base=x+k,result=late?base*m:base+m,op=late?'×':'+';
    // The three written checks each occupy one editable line. The
    // assignment and generated checks show the Python indentation.
    const prompt=n>0&&n<4?'Base.score(x) returns x + '+k+'. Bonus inherits from Base and overrides score(x). '+
      'It returns super().score(x) '+op+' '+m+'. b is a Bonus object. What does b.score('+x+') return? Show both method results.':
      'What does this Python code print? Show the value returned by each method.\n'+
      'class Base:\n    def score(self, x):\n        return x + '+k+'\n\n'+
      'class Bonus(Base):\n    def score(self, x):\n        return super().score(x) '+(late?'*':'+')+' '+m+'\n\n'+
      'b = Bonus()\nprint(b.score('+x+'))';
    return card(prompt,
      result,'Base.score returns '+x+' + '+k+' = '+base+'. Bonus.score returns '+base+' '+op+' '+m+' = '+result+'.',
      pattern(base,'override1','This is the result from the base method.','What happens after super().score returns?'),
      pattern(late?x*m:x+m,'override1','This matches using the input directly in the override.','Which value comes back from the base method?'));
  }
  function recur(n,late){
    const base=n<4?2+n:7+n%13,top=3+Math.floor(n/13)%3,factor=late?2:1;
    const terms=Array.from({length:top},(_,i)=>(i+1)*factor);
    let answer=base;
    const trace=terms.map((x,i)=>'F('+(i+1)+') = '+(answer+=x));
    return card('F(0) returns '+base+'. For positive integers n, F(n) returns '+(late?'2 × n':'n')+
      ' + F(n − 1). What does F('+top+') return? Show how the calls return.',
      answer,'Start with F(0) = '+base+'. Then '+trace.join(', ')+'.',
      pattern(answer-base,'recur1','This is the sum of the additions alone.','What does the base case return?'),
      pattern(base+terms.at(-1),'recur1','This includes the first call and the base case only.','What happens to the calls between them?'));
  }
  function search(n,late){
    const first=late?1:0,base=n<4?11+n:21+n%25;
    const values=Array.from({length:late?8:7},(_,i)=>base+i*(2+n%5));
    const target=(late?[4,7,0,2]:[0,2,4,6])[n%4];
    const path=[],read=[];
    let low=0,high=values.length-1;
    while(low<=high){
      const mid=Math.floor((low+high)/2);
      path.push(first+mid);read.push(values[mid]);
      if(mid===target)break;
      if(mid<target)low=mid+1;else high=mid-1;
    }
    return card('A['+first+'] to A['+(first+values.length-1)+'] contain '+list(values)+' in order. Use binary search for '+values[target]+
      '. Start with the whole array. Use mid = (low + high) DIV 2. List the indices tested in order, including the match. Show the values compared.',
      list(path),'Read '+list(read)+'. After each miss, exclude mid and keep only the half that can contain the target.',
      pattern(list(read),'search1','These are the values compared.','At which index is each value stored?'));
  }
  function links(n,late){
    const base=n<4?16+n:25+n%22,len=late?4:3;
    const path=late?(n%2?[2,0,3,1]:[1,3,0,2]):(n%2?[1,0,2]:[2,0,1]);
    const values=Array.from({length:len},(_,i)=>base+(len-i)*3);
    const next=values.map((_,i)=>path[path.indexOf(i)+1]??-1);
    return card('Node indices are 0 to '+(len-1)+'. In index order, Data = ['+list(values)+'] and Next = ['+list(next)+
      ']. Start at index '+path[0]+'. Stop at −1. List the data values visited in order. Show the index path.',
      list(path.map(i=>values[i])),'Follow Next. The indices are '+list(path)+'. The last link is −1, so stop before reading another node.',
      pattern(list(values),'links1','These values are in array order.','Which index does the first Next field give?'),
      pattern(list(path),'links1','These are the visited indices.','What does Data store at each of these indices?'));
  }
  const recipes={signed1:signed,transfer1:transfer,loop1:loop,stack1:stack,override1:override,
    recur1:recur,search1:search,links1:links};
  function generate(skill,n,late){
    if(!Object.hasOwn(recipes,skill))throw Error('Unknown recipe.');
    return recipes[skill](n+4,late);
  }

  const examples=Object.freeze({
    units:'A file contains 7168 bytes. Give its size in KiB. Show your calculation.',
    image:'A bitmap is 80 pixels wide and 40 pixels high. Each pixel uses 4 bits. Calculate the size of the pixel data in bytes. Show your working. Ignore metadata and compression.',
    log:'A ReadingLog stores the total pages in self.pages and the current bookmark in self.page. Write set_page(self, page). For an integer from 0 to self.pages inclusive, save it and return True. Otherwise return False and keep the old bookmark.',
    counters:'A Counter starts at 0. Its add(self, n) method adds n to this object only. Write the Python class. Then create two counters, call add(3) on the first and print both values.',
    queue:'A queue contains A, B and C from front to rear. Add D, remove one item, add E, then remove one item. List the items removed in order. Give the final queue from front to rear.'
  });

  // The original five starters retain their exact wording. The other
  // three let the teacher practise just one part of a compound question.
  const entries={};
  function add(key,prompt,marks,why,lines){
    entries[key]=Object.freeze({prompt,marks,why,answer:'',cards:lines.join('\n')});
  }
  add('kib1',examples.units,2,'Use 1024 bytes per KiB. 7168 ÷ 1024 = 7 KiB.',
    [12,17,22].map(n=>'Convert '+n*1024+' bytes to KiB. Explain the divisor. | '+n+' KiB. Divide by 1024.'));
  add('bits1',examples.image,3,'80 × 40 = 3200 pixels. 3200 × 4 = 12,800 bits. Divide by 8 to get 1600 bytes.',
    [24,56,88].map(w=>'An image is '+w+' by 16 pixels at 4 bits per pixel. Give the pixel data size in bytes. | '+
      w+' × 16 × 4 ÷ 8 = '+w*8+' bytes.'));
  add('pixels1','A 30 by 20 pixel image uses 6 bits per pixel. Give the size of its pixel data in bits. Show your working.',
    2,'30 × 20 = 600 pixels. 600 × 6 = 3600 bits.',
    [12,18,22].map(w=>'An image is '+w+' by 10 pixels at 4 bits per pixel. Give the pixel data size in bits. | '+
      w+' × 10 × 4 = '+w*40+' bits.'));
  add('fifo1',examples.queue,3,'Remove A, then B. The final queue is C, D, E from front to rear.',[
    'A printer queue holds J, K, L from front to rear. Add M and remove one job. Which job leaves? Give the final queue. | J leaves. K, L, M remain.',
    'A queue holds F, G, H from front to rear. Remove one item, add J and remove one item. Give both removed items and the final queue. | F then G leave. H, J remain.',
    'A queue holds R, S from front to rear. Add T, remove one item, add U and remove one item. Which item is now at the front? | T. R and S left first.'
  ]);
  add('keep1',examples.log,5,'Use self and page. Check 0 <= page <= self.pages. Assign self.page only inside that branch. Return True there. Return False otherwise.',
    [42,62,82].map((limit,i)=>{
      const next=[limit+1,0,limit][i];
      return 'A bookmark is at 9. set_page accepts 0 to '+limit+' inclusive. If valid it saves the page and returns True. Otherwise it returns False and keeps the page. Trace set_page('+next+'). | '+
        (i?'True, '+next+'. The endpoint is valid.':'False, 9. No assignment runs.');
    }));
  add('limits1','A reading log accepts pages from 0 to 50 inclusive. Give the smallest and largest valid values and the integer just outside each end.',
    2,'Lower boundary −1 and 0. Upper boundary 50 and 51. Only 0 and 50 are valid.',
    [24,49,73].map(n=>'A page must be from 0 to '+n+' inclusive. Which of −1, 0, '+n+' and '+(n+1)+
      ' are valid? | 0 and '+n+'. Both endpoints count.'));
  add('objects1',examples.counters,4,'Initialise self.value to 0. Use self.value += n. Create two separate instances. Call add only on the first and print 3 and 0.',
    [2,5,8].map(n=>'A and B are separate counters at 0. add(n) increases that object by n. Trace A.add('+n+
      '), B.add(3), A.add(1). | A = '+(n+1)+', B = 3. Each instance has its own value.'));
  add('add1','A counter starts at 0. add(n) increases its value by n. Give the value after each call to add(4), add(3) and add(6).',
    3,'4, 7, 13. Each call adds to the previous value.',
    [3,7,10].map(n=>'A counter starts at 0. add(n) increases the value by n. Trace add('+n+'), add(4), add(2). | '+
      list([n,n+4,n+6])+'. Carry the total forward.'));

  for(const [key,make] of Object.entries(recipes)){
    const item=make(0,false);
    const cards=[1,2,3].map(i=>{
      const task=make(i,i===3);
      return task.prompt.replace(/\n\s*/g,' · ')+' | '+task.answer+'. '+task.why;
    }).join('\n');
    const marks=['signed1','override1','transfer1'].includes(key)?2:3;
    entries[key]=Object.freeze({...item,cards,marks});
  }
  function get(course,key){
    if(!W.focusOK(course,key))throw Error('Unknown topic for this course.');
    return entries[key];
  }
  function match(s,q){
    return Object.keys(W.focuses[s.course]||{}).find(k=>entries[k].prompt===s.questions[q]);
  }
  function topics(course){
    const all=Object.keys(W.focuses[course]);
    return [...all.filter(k=>Object.hasOwn(recipes,k)),...all.filter(k=>!Object.hasOwn(recipes,k))];
  }
  return Object.freeze({examples,generate,get,match,topics});
})();
