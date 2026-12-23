'use strict';

// A task is identified by the entire published question and the class.
// Keep these prompts stable. Code and tests come only from local assets,
// never from text entered by a teacher or from a previous submission.
window.WeeklyPython=(()=>{
  const tasks=[],byText=new Map();
  const test=(name,code,hint)=>Object.freeze({name,code,hint});
  function register(task){
    if(byText.has(task.prompt)||tasks.some(t=>t.id===task.id))throw Error('Duplicate Python task');
    const entry=Object.freeze(task);
    tasks.push(entry);byText.set(entry.prompt,entry);
  }
  function match(course,text){return course==='g12'?byText.get(text):undefined;}
  function unfinished(task,text){
    const body=s=>s.replace(/#.*/g,'').replace(/\s+/g,'');
    return !body(text)||body(text)===body(task.starter);
  }

  // These two questions already exist in Week 2. Accommodate a standalone
  // method as well as a complete class, without changing the saved source.
  const log='A ReadingLog stores the total pages in self.pages and the current bookmark in self.page. Write set_page(self, page). For an integer from 0 to self.pages inclusive, save it and return True. Otherwise return False and keep the old bookmark.';
  const counters='A Counter starts at 0. Its add(self, n) method adds n to this object only. Write the Python class. Then create two counters, call add(3) on the first and print both values.';
  register({
    id:'bookmark',title:'Update a bookmark',prompt:log,
    starter:'def set_page(self, page):\n    # Check the page before changing self.page.\n    pass\n',
    example:'log = ReadingLog(20)\nlog.set_page(8)   # True\nlog.set_page(21)  # False\nprint(log.page)   # 8',
    note:'Write the method alone, or submit the class with ReadingLog(pages). Checks provide an object for a standalone method.',
    zh:'先看页码在不在允许范围内。拒绝时，书签应该停在哪一页？',
    tests:[
      test('Save a valid page','log = ReadingLog(25)\nassert log.set_page(12) is True\nassert log.page == 12','Store the new page on this object and return a Boolean.'),
      test('Accept the last page','log = ReadingLog(19)\nassert log.set_page(19) is True\nassert log.page == 19','The last page is valid.'),
      test('Move back to zero','log = ReadingLog(30)\nlog.set_page(13)\nassert log.set_page(0) is True\nassert log.page == 0','Include the lower endpoint.'),
      test('Reject a negative page','log = ReadingLog(15)\nlog.set_page(7)\nassert log.set_page(-1) is False\nassert log.page == 7','Compare the saved page before and after the rejected call.'),
      test('Keep the last valid page','log = ReadingLog(28)\nlog.set_page(4)\nlog.set_page(9)\nassert log.set_page(29) is False\nassert log.page == 9','Return False without changing the previous bookmark.')
    ]
  });
  register({
    id:'counter',title:'Keep two counters separate',prompt:counters,
    starter:'class Counter:\n    def __init__(self):\n        pass\n\n    def add(self, n):\n        pass\n\n# Create two objects, update the first and print both values.\n',
    example:'a = Counter()\nb = Counter()\na.add(3)\nprint(a.value, b.value)  # 3 0',
    note:'The optional class checks read self.value. If you used another field, use Run code and compare the printed values yourself. Check the printout separately.',
    zh:'分别画出两个对象的值。看调用时点号左边是哪一个对象，另一个对象要不要改？',
    tests:[
      test('Initial value','a = Counter()\nassert a.value == 0','Initialise self.value for every new counter.'),
      test('One update','a = Counter()\na.add(6)\nassert a.value == 6','Store the result on the object.'),
      test('Several updates','a = Counter()\na.add(2)\na.add(5)\nassert a.value == 7','Include the old value in the calculation.'),
      test('Independent counters','a = Counter()\nb = Counter()\na.add(3)\nassert (a.value, b.value) == (3, 0)','Only the first object received the call.'),
      test('A new counter','a = Counter()\na.add(9)\nb = Counter()\nb.add(4)\nassert (a.value, b.value) == (9, 4)','Creating another counter must preserve the first one.')
    ]
  });
  function checks(task,source){
    const prefix=task.id==='bookmark'&&/^def\s+set_page\s*\(/m.test(source)?
      'class ReadingLog:\n    def __init__(self, pages):\n        self.pages = pages\n        self.page = 0\n    set_page = set_page\n':'';
    return task.tests.map(t=>prefix+t.code);
  }

  const zh={
    constructor:'每本书都要保留自己的书名和年份。检查构造方法里是否把参数保存到了这个对象上。',
    setter:'先判断两个边界。无效请求不能改变上一次成功保存的页码。',
    collection:'遇到年份相同的两期杂志，题目要你保留先到的还是后到的？',
    aggregation:'两份清单可能引用同一篇文章。文章阅读时间变了，旧的总数还能直接用吗？',
    inheritance:'新对象同时需要父类的编号和自己的大小。先看父类构造方法接收哪些参数。',
    polymorphism:'对列表里每个对象调用同名方法。每个对象按自己的规则算费用。'
  };
  // Use the same six Paper 4 tasks and tests as the existing practice area.
  for(const task of window.OOPTasks||[]){
    register({...task,zh:zh[task.id],prompt:'Python · '+task.title+'\n'+task.brief+'\n'+
      task.requirements.map(s=>'• '+s).join('\n')+'\nSubmit the complete program, including any supplied classes.'});
  }

  register({
    id:'queue',title:'Circular queue',
    prompt:'Python · Circular queue\nA print queue has a fixed capacity of at least 1. Complete PrintQueue(size). Use the supplied list without resizing it. front is the index of the next job to remove. count is the number of jobs.\n'+
      '• put(job) adds an integer at the rear and returns True. If full, return False and leave the queue unchanged.\n'+
      '• take() removes and returns the oldest job. If empty, return None and leave the queue unchanged.\n'+
      '• Move front to the next index after each removal. Wrap around at the end of the list.',
    starter:'class PrintQueue:\n    def __init__(self, size):\n        self.jobs = [None] * size\n        self.front = 0\n        self.count = 0\n\n    def put(self, job):\n        pass\n\n    def take(self):\n        pass\n',
    example:'q = PrintQueue(2)\nq.put(12)\nq.put(25)\nq.take()    # 12\nq.put(39)   # True\nq.take()    # 25',
    zh:'画两个格子。队首向后移动后，空出的是哪一格？下标走到列表末尾后应该回到哪里？',
    tests:[
      test('Empty queue','q = PrintQueue(3)\nassert q.take() is None\nassert (q.front, q.count) == (0, 0)','Check count before reading or moving front.'),
      test('First in, first out','q = PrintQueue(4)\nassert q.put(10) is True\nassert q.put(20) is True\nassert q.take() == 10\nassert (q.front, q.count) == (1, 1)\nassert q.take() == 20','Read the old front before advancing it.'),
      test('Full queue','q = PrintQueue(2)\nq.put(30)\nq.put(40)\nassert q.put(50) is False\nassert (q.front, q.count, len(q.jobs)) == (0, 2, 2)\nassert q.take() == 30\nassert q.take() == 40','Test for a full queue before writing to any slot.'),
      test('Reuse the first slot','q = PrintQueue(3)\nq.put(5)\nq.put(8)\nq.put(11)\nq.take()\nassert q.put(14) is True\nassert q.jobs == [14, 8, 11]\nassert (q.take(), q.take(), q.take()) == (8, 11, 14)','Track front and count. Reduce the next free index modulo the capacity.'),
      test('Capacity of one','q = PrintQueue(1)\nq.put(0)\nassert q.take() == 0\nassert q.front == 0\nassert q.take() is None\nassert q.put(7) is True\nassert q.take() == 7','A valid job can be zero. A queue of size one always uses index 0.')
    ]
  });
  register({
    id:'stack',title:'Bounded stack',
    prompt:'Python · Bounded stack\nComplete the Stack class. Stack(size) creates an empty stack with a fixed capacity of at least 1. Items are integers.\n'+
      '• push(item) adds an item and returns True. If full, return False without changing the stack.\n'+
      '• pop() removes and returns the last item pushed. peek() returns the same item without removing it.\n'+
      '• Both pop() and peek() return None on an empty stack.',
    starter:'class Stack:\n    def __init__(self, size):\n        self.size = size\n        self.items = []\n\n    def push(self, item):\n        pass\n\n    def pop(self):\n        pass\n\n    def peek(self):\n        pass\n',
    example:'s = Stack(2)\ns.push(5)\ns.push(8)\ns.peek()  # 8\ns.pop()   # 8\ns.pop()   # 5',
    zh:'先区分读取栈顶和移除栈顶。栈满时，原来的元素是否还在？',
    tests:[
      test('Empty stack','s = Stack(2)\nassert s.peek() is None\nassert s.pop() is None','Check for an empty stack before indexing.'),
      test('Peek twice','s = Stack(2)\nassert s.push(0) is True\nassert s.peek() == 0\nassert s.peek() == 0\nassert s.pop() == 0','A peek leaves the item in place. Zero is a valid item.'),
      test('Last in, first out','s = Stack(3)\ns.push(4)\ns.push(6)\ns.push(8)\nassert (s.pop(), s.pop(), s.pop()) == (8, 6, 4)','Remove the most recently pushed item first.'),
      test('Full stack','s = Stack(1)\ns.push(11)\nassert s.push(12) is False\nassert s.pop() == 11\nassert s.push(13) is True\nassert s.pop() == 13','Reject an extra push without replacing an existing item.'),
      test('Two independent stacks','a = Stack(2)\nb = Stack(2)\na.push(9)\nb.push(1)\nassert (a.peek(), b.peek()) == (9, 1)','Each object needs its own list.')
    ]
  });
  register({
    id:'walk',title:'Linked list traversal',
    prompt:'Python · Linked list traversal\nWrite traverse(data, link, head). The two lists use indices starting at 0. data[i] is an integer. link[i] is the index of the next node, or -1 at the end.\n'+
      '• Start at index head. Return a new list of the data values you visit, in order. Ignore unused nodes.\n'+
      '• If head is -1, return an empty list. Leave both input lists unchanged. All links are valid and there are no cycles.',
    starter:'def traverse(data, link, head):\n    result = []\n    current = head\n    # Follow links until the end of the list.\n    pass\n',
    example:'traverse([14, 25, 39], [1, -1, 0], 2)  # [39, 14, 25]',
    zh:'先把当前下标写下来。Data 中的数是要读的值，Link 决定下一个下标。遇到 -1 就停止。',
    tests:[
      test('Empty list','assert traverse([], [], -1) == []\nassert traverse([9], [-1], -1) == []','Check head before using it as an index.'),
      test('Index zero','assert traverse([17], [-1], 0) == [17]','Zero is a valid index.'),
      test('Follow the links','assert traverse([7, 4, 9, 2], [2, -1, 1, 0], 3) == [2, 7, 9, 4]','The next index comes from link[current].'),
      test('Unused nodes and repeated data','assert traverse([8, 1, 8, 3], [-1, -1, 0, 2], 3) == [3, 8, 8]','The same data can occur at two different nodes. Ignore any unreachable node.'),
      test('Keep the input lists','data = [0, 2, 3]\nlink = [2, 0, -1]\nassert traverse(data, link, 1) == [2, 0, 3]\nassert data == [0, 2, 3]\nassert link == [2, 0, -1]','Use a separate variable for the current index.')
    ]
  });
  register({
    id:'binary',title:'Binary search with a trace',
    prompt:'Python · Binary search with a trace\nWrite search(values, target). The list contains distinct integers in ascending order. Indices start at 0. Leave the list unchanged.\n'+
      '• Start with low = 0 and high = len(values) - 1. While low <= high, use mid = (low + high) // 2. Exclude mid from the next search after a miss.\n'+
      '• Return a tuple (index, visited). Use -1 for a missing target. visited is a list of all indices tested, including the match.',
    starter:'def search(values, target):\n    low = 0\n    high = len(values) - 1\n    visited = []\n    # Search the interval and record each index.\n    pass\n',
    example:'search([2, 6, 7, 9], 9)  # (3, [1, 2, 3])',
    zh:'先写出 low、high、mid。比较失败时，下一轮还会包括刚试过的 mid 吗？注意返回的是下标。',
    tests:[
      test('Empty input','assert search([], 4) == (-1, [])','An empty interval has no middle index.'),
      test('Match at the midpoint','assert search([4, 7, 10, 18, 24], 10) == (2, [2])','Record the matching index as well.'),
      test('Last element of an even list','assert search([2, 3, 6, 8, 9, 10], 10) == (5, [2, 4, 5])','Use integer division and move low beyond the previous midpoint.'),
      test('First element and final interval','assert search([-5, 0, 8, 17, 19, 25, 34], -5) == (0, [3, 1, 0])\nassert search([9], 9) == (0, [0])','One candidate remains when low equals high.'),
      test('Missing values','a = [1, 3, 7, 11]\nassert search(a, 4) == (-1, [1, 2])\nassert search(a, 15) == (-1, [1, 2, 3])\nassert a == [1, 3, 7, 11]','Stop when the interval becomes empty. Keep the trace even on a miss.')
    ]
  });
  register({
    id:'recursive',title:'Recursive total',
    prompt:'Python · Recursive total\nWrite a recursive function total(n, start). n is an integer from 0 to 50. start is an integer.\n'+
      '• If n is 0, return start. Otherwise return n plus the result of total(n - 1, start).\n'+
      '• Use a recursive call. Do not use a loop or a formula. Be ready to explain the calls in return order.',
    starter:'def total(n, start):\n    # Write the base case and the recursive case.\n    pass\n',
    example:'total(3, 5)  # 11, from 5 + 1 + 2 + 3',
    note:'The checks compare return values. Your teacher will look for the recursive call.',
    zh:'从 n 等于 0 的调用开始往回推。每返回一层，加的是哪一个数？',
    tests:[
      test('Base case','assert total(0, 7) == 7\nassert total(0, -2) == -2','Use the supplied start value in the base case.'),
      test('One call','assert total(1, 6) == 7','Add the current n after the smaller call returns.'),
      test('Several returns','assert total(4, 0) == 10\nassert total(5, 3) == 18','Trace the return values from n = 0 upwards.'),
      test('Negative start','assert total(3, -8) == -2','Include start exactly once.'),
      test('Separate calls','assert total(50, 1) == 1276\nassert total(2, 5) == 8','A new call starts with its own arguments.')
    ]
  });
  return Object.freeze({tasks:Object.freeze(tasks),match,unfinished,checks});
})();
