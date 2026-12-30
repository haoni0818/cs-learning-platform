'use strict';

// Short private traces. The exact published prompt selects a lesson, but
// neither the submitted program nor the teacher's checks supply its inputs.
window.WeeklyCodePractice=(()=>{
  function step(question,value,method,hint,zh){
    return {question,value,unit:'',method,hint,zh,traps:[]};
  }
  function badges(n,solo){
    const row=2+n%6,seat=12+n%9,other=row+7,last=seat+12;
    const first=solo?'b':'a',second=solo?'a':'b';
    const r=solo?other:row,s=solo?last+5:last;
    return {prompt:'Badge(row, seat) saves both numbers on the new object. The getters read its saved fields.\n'+
      'a = Badge('+row+', '+seat+')\nb = Badge('+other+', '+last+')'+
      (solo?'\na = Badge('+(row+1)+', '+s+')':'')+'\nprint('+first+'.get_row(), '+second+'.get_seat())',steps:[
      step('Which row belongs to '+first+'?',r,'The first argument of the Badge assigned to '+first+' is '+r+'.',
        'Find the assignment to '+first+' and read the first argument.','找到给 '+first+' 赋值的那一行，读第一个参数。'),
      step('Which seat belongs to '+second+'?',s,'The latest assignment to '+second+' gives it seat '+s+'.',
        'Use the second argument of the object the name now refers to.','看变量现在指向的对象，座位号来自第二个参数。'),
      step('What two numbers are printed, in order?',r+', '+s,
        'Each getter reads its own object. Print row '+r+' then seat '+s+'.',
        'Read the name before each dot from left to right.','从左到右看每个点号前的对象名。')
    ]};
  }
  function entries(n,solo){
    const cut=(solo?50:20)+n%13,high=cut+4;
    const scores=[cut,high,n%2?cut-2:cut+1,high,cut-1];
    if(solo)scores.push(cut+2);
    const order=scores.slice(n%scores.length).concat(scores.slice(0,n%scores.length));
    const labels=solo?'KLMNPQRSTUVWX':'ABCDEFGHJ';
    const names=Array.from(labels.slice(n%5,n%5+order.length));
    const passed=names.filter((_,i)=>order[i]>=cut),winner=names[order.indexOf(high)];
    return {prompt:'Entries in arrival order\n'+names.map((name,i)=>name+'='+order[i]).join(', ')+
      '\nScores of '+cut+' or more qualify. The first entry with the highest score wins.',steps:[
      step('How many entries qualify?',passed.length,passed.join(', ')+' each scored at least '+cut+'.',
        'Count every qualifying entry, including a score equal to the cutoff.','达到分数线也算合格。相同分数的参赛者要分别计数。'),
      step('What is the highest score?',high,'The largest score is '+high+'. Two entries have it.',
        'Compare each score with the largest seen so far.','依次比较每个分数，记下目前为止的最高分。'),
      step('Give the qualifying count, then the winning letter, separated by a comma.',passed.length+', '+winner,
        'Keep '+winner+' when the next '+high+' appears. Only a higher score replaces the leader.',
        'Count all qualifiers. For the winner, stop at the first highest score.','先数合格人数，再找第一个得到最高分的参赛者。')
    ]};
  }
  function playlists(n,solo){
    const a=6+n%5,b=14+n%7,now=(solo?36:23)+n%9;
    const changed=solo?'B':'A',times={A:a,B:b};
    const p=solo?['B','A']:['A','B','A'],q=solo?['B','A','B']:['B','A'];
    if(n%2)(solo?q:p).push(changed);
    times[changed]=now;
    const total=list=>list.reduce((sum,id)=>sum+times[id],0);
    const working=list=>list.map(id=>times[id]).join(' + ')+' = '+total(list)+' seconds.';
    const copies=p.concat(q).filter(id=>id===changed).length;
    return {prompt:'Tracks A and B last '+a+' and '+b+' seconds. Both playlists hold references to the tracks.\n'+
      'P = ['+p.join(', ')+']\nQ = ['+q.join(', ')+']'+
      '\nTrack '+changed+' changes to '+now+' seconds.',steps:[
      step('How many entries across both lists refer to '+changed+'?',copies,
        'One playlist lists '+changed+' in '+(copies-1)+' positions. The other lists it once.',
        'Count every occurrence, even within one playlist.','同一首曲目在歌单中每出现一次就计一次。'),
      step('How many seconds does P last after the change?',total(p),'P now lasts '+working(p),
        'Read the current duration at each position in P.','按 P 的顺序逐项读取曲目现在的时长。'),
      step('Give the new totals in seconds for P and Q, in that order.',total(p)+', '+total(q),
        'Q uses the same updated track. Its total is '+working(q),
        'Recalculate both lists. Every reference sees the new duration.','两份歌单都引用了同一个对象。把每一项按新时长重新相加。')
    ]};
  }
  function passes(n,solo){
    const code=41+n%10,limit=8+n%4,other=code+20,cap=limit+6;
    const name=solo?'b':'a',id=solo?other:code,max=solo?cap:limit;
    const count=max+[0,1,-1][n%3],ok=count<=max?'True':'False';
    return {prompt:'Pass stores a code. Its subclass Group(code, limit) calls super().__init__(code) and saves limit. '+
      'allows(n) returns n <= limit.\na = Group('+code+', '+limit+')\nb = Group('+other+', '+cap+')\n'+
      'print('+name+'.get_code(), '+name+'.allows('+count+'))',steps:[
      step('Which code does the parent constructor store for '+name+'?',id,
        'Group passes '+id+' to Pass on this same object.',
        'Follow the first argument through the call to super().','沿着 super() 的调用，追踪第一个参数传给父类的值。'),
      step('What is the group limit for '+name+'?',max,'The subclass saves '+max+' as its limit.',
        'Read the second argument on the line that creates '+name+'.','找到创建 '+name+' 的一行，读第二个参数。'),
      step('Give the printed code and Boolean, in order.',id+', '+ok,
        'The inherited getter returns '+id+'. Comparing '+count+' ≤ '+max+' gives '+ok+'.',
        'Use the same object twice. A group exactly at the limit fits.','两次调用用的是同一个对象。人数刚好达到上限时也可以通过。')
    ]};
  }
  function queue(n,solo){
    const size=5+n%4,front=size-1-n%2,a=21+n%11,job=a+30;
    const jobs=[a,a+3,a+6];
    if(solo)jobs.push(a+9);
    const removed=solo?2:1,head=(front+removed)%size,slot=(head+2)%size,oldest=jobs[removed];
    return {prompt:'Circular queue of size '+size+', indexed from 0. Front index '+front+'.\nJobs from oldest to newest are '+jobs.join(', ')+'.'+
      '\ntake() removes the oldest job and advances front. put adds at the rear.\n'+
      (solo?'take(), ':'')+'take(), put('+job+'), take()',steps:[
      step('What is the front index just before put?',head,
        'Advance '+removed+' from '+front+'. The front index is ('+front+' + '+removed+') % '+size+' = '+head+'.',
        'Advance once per removal. The slot after the last index is 0.','每次取出后，队首前进一格。末尾的下一格是下标 0。'),
      step('Which index receives job '+job+'?',slot,
        'Two jobs remain. The next free slot is ('+head+' + 2) % '+size+' = '+slot+'.',
        'Add the remaining count to front and wrap at the capacity.','队首下标加上剩余数量，再对容量取余。'),
      step('Give the index used by put, then the job returned by the last take.',slot+', '+oldest,
        'Job '+job+' enters slot '+slot+' at the rear. Job '+oldest+' is still first.',
        'Cross out each removed job. Read the oldest one left before the last take.','划掉已经取出的任务，最后一次取出前排在最前面的是哪个任务？')
    ]};
  }
  function stack(n,solo){
    const base=13+n%11,top=base+5,extra=top+6,job=extra+9;
    const items=solo?[base,top,extra]:[base,top],full=n%2===0,size=items.length+(full?0:1);
    const old=items.at(-1),popped=full?old:job,left=full?items.at(-2):old;
    return {prompt:'Stack capacity '+size+'. Items from bottom to top are '+items.join(', ')+
      '.\npeek reads the top. pop removes and returns it. A full stack rejects a push and returns False. Otherwise push adds the item and returns True.'+
      '\npeek(), push('+job+'), pop(), peek()',steps:[
      step('What does the first peek return?',old,'The top is '+old+'. Reading it leaves all '+items.length+' items in place.',
        'Look at the last item in the bottom-to-top list.','从栈底到栈顶列出时，最后一个数在栈顶。'),
      step('Does push return True or False?',full?'False':'True',
        full?'The stack already holds '+size+' items. The push fails.':'There is one free slot. Push adds '+job+'.',
        'Compare the count after peek with the capacity.','peek 不会删除元素。比较当前数量和栈的容量。'),
      step('Give the pop result and the final peek result, in order.',popped+', '+left,
        'The pop removes '+popped+', exposing '+left+' for the final peek.',
        'Apply the push only if there was space. Then remove one item from the top.','只有栈未满时才压入新元素。弹出一个元素后再看栈顶。')
    ]};
  }
  const lessons=new Map([
    ['constructor',{title:'Read two objects',lesson:badges}],
    ['collection',{title:'Resolve a tie',lesson:entries}],
    ['aggregation',{title:'Trace shared objects',lesson:playlists}],
    ['inheritance',{title:'Follow the parent constructor',lesson:passes}],
    ['queue',{title:'Wrap a circular queue',lesson:queue}],
    ['stack',{title:'Check stack capacity',lesson:stack}]
  ]);
  function find(course,text,marks){
    if(course!=='g12'||marks!==5||typeof text!=='string')return null;
    const task=window.WeeklyPython?.match(course,text);
    return lessons.get(task?.id)??null;
  }
  return Object.freeze({find});
})();
