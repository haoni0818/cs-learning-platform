'use strict';

// The class build loads this after both published catalogs. A weekly-only
// preset keeps its own ID, starter and checks. In particular the standalone
// bookmark method is not the full ReadingLog class in Week 1.
(()=>{
  const library=window.OOPTasks,presets=window.WeeklyPython;
  if(!Array.isArray(library)||!presets)return;
  const topics=new Map([
    ['bookmark',['Methods','Test both end points and a rejected page. Compare the bookmark before and after each call.']],
    ['counter',['Object state','Create two instances. After updating the first, inspect both values.']],
    ['queue',['Circular queues','Trace a removal and an insertion with a queue of size two. Watch where the next free position moves.']],
    ['stack',['Stacks','Trace a push, a peek and a pop. Which operations should move the pointer?']],
    ['walk',['Linked lists','Draw a column for the index and one for the data. Use the link at the current index to move on.']],
    ['binary',['Binary search','Record the middle index before each comparison. Check what happens when only one value remains.']],
    ['recursive',['Recursion','Trace the calls down to zero and write the return value beside each call on the way back.']]
  ]);
  for(const task of presets.tasks){
    const topic=topics.get(task.id);
    if(!topic||library.some(t=>t.id===task.id)||presets.match('g12',task.prompt)!==task)continue;
    const prefix='Python · '+task.title+'\n';
    const body=task.prompt.startsWith(prefix)?task.prompt.slice(prefix.length):task.prompt;
    const [brief,...requirements]=body.split('\n• ');
    library.push(Object.freeze({...task,weeklyOnly:true,skill:topic[0],hint:topic[1],brief,
      requirements:Object.freeze(requirements)}));
  }
})();
