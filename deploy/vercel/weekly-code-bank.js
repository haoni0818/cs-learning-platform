'use strict';

// The teacher gets the public task specifications plus separate oral checks.
// Keep these private notes out of the student bundle and the class sheet.
window.WeeklyCodeBank=(()=>{
  const B=window.WeeklyBank,P=window.WeeklyPython;
  const entries=new Map(),byText=new Map();
  function add(id,why,questions,focus=''){
    const task=P.tasks.find(t=>t.id===id);
    const base=id==='bookmark'?'keep1':id==='counter'?'objects1':'';
    const item=Object.freeze({key:'py-'+id,task,focus:base||focus,title:task.title,legacy:!!base,
      ...(base?B.get('g12',base):{prompt:task.prompt,marks:5,cards:questions.join('\n'),why})});
    entries.set(item.key,item);byText.set(task.prompt,item);
  }
  add('bookmark');
  add('counter');
  add('constructor','Check both private instance fields, both getters and the exact label format.',[
    'Make Book("Sky", 2021). Which two attributes are created on the object? | self.__title and self.__year.',
    'a = Book("Sun", 2017). b = Book("Sea", 2019). What should a.get_year() return? | 2017. The two objects have separate values.',
    'A book is called North and its year is 2020. Give its label and explain the type of each part. | North (2020). The year is stored as an integer and formatted as text.'
  ]);
  add('setter','Check initial state, moves in both directions, both endpoints, rejection without mutation and remaining pages.',[
    'A 50-page reading log is at 12. Set page 51. What is returned and which page is saved? | False, 12.',
    'A 38-page log is at 9. Set page 0. Give the return value and remaining pages. | True, 38.',
    'A 20-page log accepts page 20 and then receives −1. How many pages are left? | 0. The failed request leaves the bookmark at 20.'
  ],'keep1');
  add('collection','Look for an inclusive threshold, correct count, first object on a tie, empty input and unchanged order.',[
    'Issues have years 2020, 2021, 2021. How many are from 2021 onwards? | 2. Count both copies.',
    'Two issues have the same latest year. Which object does newest return? | The first one. Replace the best only on a strictly later year.',
    'Trace both functions on an empty list. | The count is 0. There is no newest issue, so return None.'
  ]);
  add('aggregation','Check independent lists, object identity, access by index, repeated entries and a recomputed total.',[
    'An article takes 8 minutes. It appears twice in a list. What is the total? | 16 minutes.',
    'Two lists include the same article. It changes from 9 minutes to 6. Which totals change? | Both. Each list refers to the same object.',
    'A list has articles of 5 and 8 minutes. The first changes to 7. Explain why a stored total could be wrong. | New total 15. Recompute from the objects.'
  ]);
  add('inheritance','Check the inheritance relationship, parent initialisation, object state, getter and exact fit.',[
    'An EBook has code B4 and size 70. Which constructor stores the code? | LibraryItem.__init__ receives B4 through super().',
    'An EBook needs 16 KiB. Exactly 16 KiB is free. What should fits return? | True. The limit is inclusive.',
    'Two EBook objects have different codes. Why can they share a method and still return different codes? | The method reads the instance passed as self.'
  ]);
  add('polymorphism','Check the two overrides, free days, fee cap and a total that calls the method on each object.',[
    'A student loan is 5 days late. The first 2 days are free, then each day costs 4 cents. What is the fee? | 12 cents.',
    'A staff loan is 9 days late at 4 cents per day with a 30-cent cap. Give the fee. | 30 cents.',
    'A new loan subclass overrides fee. What code changes are needed in a loop that already calls loan.fee(days)? | None. The object supplies the method.'
  ],'override1');
  add('queue','Check full and empty guards, FIFO order, count, fixed storage and index wrap-around. Ask for a trace through a reused slot.',[
    'A circular queue has three slots numbered 0 to 2. front = 1 and count = 2. At which index will the next item be stored? | 0. (1 + 2) MOD 3 = 0.',
    'A queue of capacity 2 holds 4 then 8. A put of 12 fails. What do the next two removals return? | 4 then 8. A failed insertion changes nothing.',
    'A circular queue of capacity 4 has front = 3 and count = 2. Give front and count after a removal. | front = 0 and count = 1.'
  ]);
  add('stack','Check both empty operations, a non-destructive peek, LIFO order, overflow and reuse after a pop.',[
    'An empty stack receives 6, then 9. What do peek() and then pop() return? | Both return 9. The peek leaves it in place.',
    'A stack of capacity 1 holds 7. A push of 8 fails. What does pop() return? | 7. A rejected push leaves the stack unchanged.',
    'An empty stack receives 0. What do two calls to pop() return? | 0, then None. Zero is valid data.'
  ]);
  add('walk','Check the starting pointer, data access, next link, sentinel before indexing and a new result list with no unused nodes.',[
    'Data = [7, 6, 4], link = [-1, 0, 1], head = 2. List the indices visited. | 2, 1, 0. Then the link is −1.',
    'Data = [8, 2, 5], link = [-1, 0, -1], head = 1. Which data values are visited? | 2, 8. The last array element is unused.',
    'Why check for −1 before reading the array in Python? | It marks the end. Using it as an index reads the last element.'
  ],'links1');
  add('binary','Check the initial interval, lower midpoint, update after each miss, final candidate and the full index trace on success or failure.',[
    'Search [3, 8, 11, 16] for 16 using indices from 0 and the lower midpoint. Give the indices tested. | 1, 2, 3.',
    'After a miss at index 4 the target is smaller. What is the new high index? | 3. Exclude the tested index.',
    'Search [1, 5, 8] for 6. Give the result and visited indices. | −1 and [1, 2]. The interval becomes empty.'
  ],'search1');
  add('recursive','Read the submitted source. Check the base case, decreasing argument, unchanged start, addition on return and actual recursion.',[
    'For total(2, 7), which call stops the recursion? | total(0, 7) returns 7.',
    'Trace total(3, 1). List the values in return order. | 1, 2, 4, 7.',
    'Why does total(n - 1, start) reach the base case for non-negative n? | Each call decreases n by one until n is zero.'
  ],'recur1');
  function match(s,i){return s.course==='g12'?byText.get(s.questions[i]):undefined;}
  function get(course,key){return course==='g12'&&entries.get(key)||B.get(course,key);}
  function list(course){return course==='g12'?[...entries.values()]:[];}
  return Object.freeze({match,get,list});
})();
