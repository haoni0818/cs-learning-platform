'use strict';

// Optional code blocks hold a table, trace or expression. The tip guides a
// second attempt, before the explanation is shown.
window.RecapG12=[
  {id:'gates',name:'Logic gates and K-maps',chapter:15,items:[
    {
      prompt:'Two sensors each output 0 or 1. A warning light must come on only when the sensors disagree. Which gate can drive the light?',
      choices:['OR','XOR','AND'],answer:1,
      why:'XOR gives 1 for 01 and 10, and 0 for both matching pairs.',
      tip:'Check both the 01 and 11 input pairs.'
    },
    {
      prompt:'A controller needs a signal that is 0 when both switches are 1 and is 1 in every other case. Which single gate gives this output?',
      choices:['NAND','NOR','AND'],answer:0,
      why:'AND gives 1 only for 11. NAND inverts that result.',
      tip:'First find a gate that gives the opposite output.'
    },
    {
      prompt:'A safety circuit uses one NAND gate followed by a NOR gate. With the input values below, what are the intermediate signal P and the output Q?',
      code:'A = 1   B = 1   C = 0\nP = A NAND B\nQ = P NOR C',
      choices:['P = 1, Q = 0','P = 0, Q = 0','P = 0, Q = 1'],answer:2,
      why:'NAND inverts 1 AND 1 to give P = 0. NOR inverts 0 OR 0 to give Q = 1.',
      tip:'Find P first. Each gate inverts the result of its underlying operation.'
    },
    {
      prompt:'In this Karnaugh map, columns give AB and rows give C. Which product term covers exactly the two 1s?',
      code:'C   00  01  11  10\n0    0   0   0   0\n1    1   0   0   1',
      choices:['(NOT A) AND C','(NOT B) AND C','B AND C'],answer:1,
      why:'The outer columns are adjacent. A changes, but B stays 0 and C stays 1.',
      tip:'Compare column labels 00 and 10. Keep only the fixed variables.'
    },
    {
      prompt:'Columns give AB and rows give C. How few rectangular groups can cover every 1 in this Karnaugh map without including a 0? Groups may overlap.',
      code:'C   00  01  11  10\n0    1   1   1   0\n1    1   1   1   0',
      choices:['Two groups','One group','Three groups'],answer:0,
      why:'Six cells cannot form one group. Two blocks of four can overlap in column 01.',
      tip:'A group must contain a power of two cells. Try to use both rows.'
    }
  ]},
  {id:'processor',name:'Processors and interrupts',chapter:15,items:[
    {
      prompt:'An image processor sends one instruction to many lanes. Each lane applies it to a different pixel at the same time. Which processor class fits?',
      choices:['MIMD','SISD','SIMD'],answer:2,
      why:'There is a single instruction stream acting on multiple data streams.',
      tip:'Count instruction streams separately from the pixels being processed.'
    },
    {
      prompt:'A Harvard processor has separate instruction and data buses. Each bus handles one transfer per cycle. Which pair can use the two buses in one cycle?',
      choices:['Fetch an instruction and read a data value','Fetch two instructions','Read two data values'],answer:0,
      why:'An instruction fetch and a data read use different buses. The other pairs compete for one bus.',
      tip:'Assign each transfer to the bus that carries that type of information.'
    },
    {
      prompt:'A pipeline has fetched instructions after a branch. The branch is taken and those instructions are on the wrong path. What should the processor do?',
      choices:['Finish the wrong-path instructions first','Discard them and fetch from the branch target','Restart the program at its first instruction'],answer:1,
      why:'The wrong-path instructions must not change the program’s result. Fetching resumes at the target.',
      tip:'Which instruction should have an effect immediately after the branch?'
    },
    {
      prompt:'An interrupt is accepted between instructions. Which saved register value tells the processor where to fetch the next instruction of the interrupted program?',
      choices:['Accumulator','Current instruction register','Program counter'],answer:2,
      why:'The saved program counter holds the address at which the program should resume.',
      tip:'Look for an address, rather than a calculation result or an instruction itself.'
    },
    {
      prompt:'A handler can interrupt a running handler only if it has higher priority. All requests are enabled. Larger numbers mean higher priority. Which handler runs next?',
      code:'Timer      3  running\nKeyboard   1  waiting\nDisk       5  waiting',
      choices:['Timer continues','Disk starts','Keyboard starts'],answer:1,
      why:'The disk request outranks the timer, so its handler starts while the timer handler is suspended.',
      tip:'Compare each waiting priority with the priority of the running handler.'
    }
  ]},
  {id:'scheduling',name:'CPU scheduling',chapter:16,items:[
    {
      prompt:'One CPU runs jobs first come, first served (FCFS) with no switching delay. How long does B wait before it starts?',
      code:'Job  Arrival  CPU time\n A      0        4\n B      1        2',
      choices:['4 units','3 units','1 unit'],answer:1,
      why:'A finishes at time 4. B arrived at time 1, so it waits for 4 − 1 = 3 units.',
      tip:'Waiting starts on arrival, even if the CPU was already busy.'
    },
    {
      prompt:'At time 3 the CPU becomes free. It chooses the shortest job first (SJF) from jobs that have arrived. None of these jobs has run yet. Which starts now?',
      code:'Job  Arrival  CPU time\n A      0        5\n B      2        3\n C      4        1',
      choices:['Job C','Job A','Job B'],answer:2,
      why:'C has not arrived. Of the two available jobs, B needs less CPU time than A.',
      tip:'Cross out jobs that have yet to arrive before comparing their lengths.'
    },
    {
      prompt:'A non-preemptive shortest job first scheduler starts P at time 0. P needs 5 CPU units. Q arrives at time 1 and needs just 1 unit. What happens at time 1?',
      choices:['P keeps the CPU','Q replaces P immediately','P and Q start alternating'],answer:0,
      why:'A non-preemptive scheduler lets P finish its CPU burst. It chooses again at time 5.',
      tip:'Does the arrival of a new job end the current CPU burst?'
    },
    {
      prompt:'A and B arrive together on one CPU. A needs 4 units and B needs 2. FCFS runs A first. SJF runs B first. With no switching delay, how much does SJF reduce the mean waiting time?',
      choices:['2 units','3 units','1 unit'],answer:2,
      why:'The waits are 0 and 4 under FCFS, then 0 and 2 under SJF. The mean falls from 2 to 1.',
      tip:'Include the first job’s zero wait in each mean.'
    },
    {
      prompt:'A long job is ready to run. Every time the CPU becomes free, a shorter job is also ready and is chosen instead. What risk does this show?',
      choices:['Starvation','Deadlock','Thrashing'],answer:0,
      why:'Short jobs keep making progress while the long job may be postponed indefinitely.',
      tip:'Decide whether all jobs are stuck or just one job keeps losing its turn.'
    }
  ]},
  {id:'paging',name:'Virtual memory and paging',chapter:16,items:[
    {
      prompt:'Pages and frames each hold 16 bytes. A program requests virtual page 2 at byte offset 5. Using this page table, where is the byte in RAM?',
      code:'Page   Frame\n  0      2\n  1      5\n  2      3',
      choices:['Frame 2, offset 5','Frame 3, offset 2','Frame 3, offset 5'],answer:2,
      why:'Page 2 maps to frame 3. The position within the page stays at offset 5.',
      tip:'Use the page number as the lookup key. Which part of the address stays fixed?'
    },
    {
      prompt:'A program reads a valid virtual page. The page is on disk and its page table entry says it is absent from RAM. Which event asks the operating system to bring it in?',
      choices:['Page fault','Cache hit','Stack overflow'],answer:0,
      why:'The page is valid but absent, so the access triggers a page fault. The OS loads the page into a frame.',
      tip:'Focus on the missing page in main memory.'
    },
    {
      prompt:'The operating system needs to reuse a RAM frame. Its page has been modified and the copy on disk is out of date. How should the OS preserve the changes?',
      choices:['Replace the page with its old disk copy','Write the changed page back before reusing the frame','Only mark the page as absent'],answer:1,
      why:'The frame holds the latest data. Writing it back prevents changes being lost when the frame is reused.',
      tip:'Which copy would survive if the frame were overwritten now?'
    },
    {
      prompt:'A process needs 10 KiB of storage. The operating system assigns the minimum number of whole 4 KiB pages. How much space is unused in the last page?',
      choices:['2 KiB','3 KiB','4 KiB'],answer:0,
      why:'Three pages provide 12 KiB. The process uses 10 KiB, leaving 2 KiB unused.',
      tip:'Round the required capacity up to a whole number of pages.'
    },
    {
      prompt:'Active processes need more pages than fit in RAM. Most time is spent moving pages to and from disk. With the same hardware, what would most directly reduce this thrashing?',
      choices:['Start more processes','Give each process fewer frames','Run fewer processes at once'],answer:2,
      why:'Fewer active processes compete for frames, so more of their frequently used pages can stay in RAM.',
      tip:'Think about how to reduce the combined demand for RAM.'
    }
  ]},
  {id:'translation',name:'Translation and RPN',chapter:16,items:[
    {
      prompt:'A compiler recognises the characters in count2 as a single identifier. Which stage groups these characters into a token?',
      choices:['Syntax analysis','Lexical analysis','Code generation'],answer:1,
      why:'The lexical analyser groups characters into tokens, including identifiers and operators.',
      tip:'The compiler has not started checking how tokens fit together yet.'
    },
    {
      prompt:'Each token below is valid. The language requires every opening bracket to have a closing bracket. Which compiler stage should detect the problem?',
      code:'total ← (price + tax',
      choices:['Lexical analysis','Code optimisation','Syntax analysis'],answer:2,
      why:'The token sequence breaks a grammar rule because the closing bracket is missing.',
      tip:'Look at how the tokens are arranged, rather than how they are spelt.'
    },
    {
      prompt:'This language does not convert strings to integers automatically. Which symbol table entry for seats lets the compiler reject the assignment?',
      code:'DECLARE seats : INTEGER\nseats ← "full"',
      choices:['Declared data type','Memory address','Source line of declaration'],answer:0,
      why:'The compiler compares the declared type INTEGER with the string value being assigned.',
      tip:'Which property of seats tells you what values it may hold?'
    },
    {
      prompt:'Multiplication takes priority over addition. Which reverse Polish notation (RPN) expression is equivalent to the expression below?',
      code:'x + y * z',
      choices:['x y + z *','x y z * +','x y * z +'],answer:1,
      why:'The first operation combines y and z. Its result is then added to x.',
      tip:'In RPN each operator follows its operands. Locate the multiplication first.'
    },
    {
      prompt:'A stack evaluates this reverse Polish notation (RPN) expression. The slash means division. Which value remains on the stack?',
      code:'8 2 - 3 /',
      choices:['−2','2','6'],answer:1,
      why:'The subtraction gives 8 − 2 = 6. The division then gives 6 ÷ 3 = 2.',
      tip:'For subtraction and division, the first value popped is the right operand.'
    }
  ]},
  {id:'pathfinding',name:'Pathfinding',chapter:18,items:[
    {
      prompt:'A* selects the open node with the lowest g + h. Here g is the cost so far and h estimates the remaining cost. Which node is selected next?',
      code:'Node   g   h\n A     1   6\n B     3   2\n C     6   1',
      choices:['Node C','Node A','Node B'],answer:2,
      why:'The totals for A, B and C are 7, 5 and 7. B has the smallest total.',
      tip:'Look for the smallest row total across both columns.'
    },
    {
      prompt:'In Dijkstra’s algorithm, the tentative distance to N is 8. The shortest distance to M is 3 and the edge from M to N costs 2. What distance should now be recorded for N?',
      choices:['5','8','2'],answer:0,
      why:'Reaching N via M costs 3 + 2 = 5. That improves on the old distance of 8.',
      tip:'Include the cost of reaching M before comparing the two routes to N.'
    },
    {
      prompt:'The true shortest remaining costs from P and Q are 4 and 2 respectively. Which pair of A* estimates avoids overestimating the remaining cost at either node?',
      choices:['P = 5, Q = 1','P = 2, Q = 3','P = 3, Q = 2'],answer:2,
      why:'3 is below 4 and 2 equals 2. The other pairs overestimate at P or Q.',
      tip:'Check each estimate against its own true cost. Equality is allowed.'
    },
    {
      prompt:'A search recorded each node’s predecessor on the best route from S. What is the route from S to G?',
      code:'Node   Previous\n R        S\n T        S\n L        R\n G        L',
      choices:['S → T → L → G','S → R → L → G','G → L → R → S'],answer:1,
      why:'Following predecessors from G gives L, R and S. Reverse that sequence to travel from S.',
      tip:'Start at the goal and work backwards, then check the requested direction.'
    },
    {
      prompt:'All edge costs are non-negative. A* uses g + h, but its estimate h is set to 0 at every node. Which cost now determines priority?',
      choices:['Lowest cost from the start so far','Fewest edges taken','Lowest cost of the last edge alone'],answer:0,
      why:'With h = 0, priority depends only on the path cost g, as in Dijkstra’s algorithm.',
      tip:'Substitute zero into the priority expression before comparing paths.'
    }
  ]},
  {id:'learning',name:'Machine learning',chapter:18,items:[
    {
      prompt:'An inspector marks each training photo as “cracked” or “intact”. A model learns to predict that label for new photos. Which type of learning is used?',
      choices:['Unsupervised learning','Reinforcement learning','Supervised learning'],answer:2,
      why:'Each example has a target label supplied by the inspector. The model learns from these input and output pairs.',
      tip:'Ask whether the correct output is supplied for each training example.'
    },
    {
      prompt:'A library has borrowing patterns but no reader categories. It wants to discover groups of readers with similar habits. Which approach fits?',
      choices:['Unsupervised clustering','Supervised classification','Supervised regression'],answer:0,
      why:'Clustering finds groups in unlabelled data. No predefined reader category is needed.',
      tip:'Are the groups known in advance, or must the model discover them?'
    },
    {
      prompt:'A robot tries different moves in a maze. It gains points for reaching the exit and loses points for collisions. Which learning method uses this feedback to choose future moves?',
      choices:['Supervised learning','Reinforcement learning','Unsupervised learning'],answer:1,
      why:'The points act as rewards and penalties. The robot learns a strategy for maximising its total reward.',
      tip:'Look at what happens after an action. Is the robot given the correct move or a score?'
    },
    {
      prompt:'Training records pair each route with its measured journey time. A model predicts the time for a new route in minutes, including fractions of a minute. Which task is this?',
      choices:['Regression','Classification','Clustering'],answer:0,
      why:'The target is a continuous numerical measurement. Regression predicts such values.',
      tip:'Decide whether the output is a category or a quantity.'
    },
    {
      prompt:'A classifier scores 99% on its training examples and 61% on a large unseen test set from the same population. What problem does this gap most strongly suggest?',
      choices:['Underfitting both sets','Consistently good generalisation','Overfitting the training examples'],answer:2,
      why:'High training accuracy with much weaker results on new examples suggests the model learnt details that do not generalise.',
      tip:'Compare how well the model handles familiar and unfamiliar examples.'
    }
  ]},
  {id:'floating',name:'Floating-point numbers',chapter:13,items:[
    {
      prompt:'The value is a binary mantissa multiplied by 2 to the power of the exponent. Both fields use two’s complement. What is the denary value?',
      code:'Mantissa   0.1010\nExponent   0010',
      choices:['1.25','2.5','5'],answer:1,
      why:'The exponent is +2. Moving the point two places right gives 010.10 in binary, which is 2.5.',
      tip:'Decode the exponent first. Then move the point in the mantissa.'
    },
    {
      prompt:'A non-zero mantissa uses two’s complement with the binary point after the sign bit. Which negative mantissa is normalised?',
      choices:['1.010','1.110','1.100'],answer:0,
      why:'A normalised negative mantissa starts with 10. The other two repeat the sign bit.',
      tip:'Compare the sign bit with the first bit after the point.'
    },
    {
      prompt:'A number equals its binary mantissa times 2 raised to the exponent. The exponent is shown in denary. What new exponent keeps the value unchanged after normalisation?',
      code:'Before   0.0100 × 2^3\nAfter    0.1000 × 2^n',
      choices:['+3','+4','+2'],answer:2,
      why:'The mantissa doubles, so the power of two must halve. Reducing the exponent by one keeps the value unchanged.',
      tip:'Consider how the mantissa changed and compensate in the opposite direction.'
    },
    {
      prompt:'Each format uses 12 bits in total and can represent the required range. Which split gives the finest precision near 1?',
      choices:['6 mantissa bits, 6 exponent bits','8 mantissa bits, 4 exponent bits','4 mantissa bits, 8 exponent bits'],answer:1,
      why:'At the same scale, more mantissa bits allow smaller steps between nearby values.',
      tip:'Which field stores the significant digits of the number?'
    },
    {
      prompt:'Both fields use two’s complement. The binary point follows the sign bit. Multiply the mantissa by 2 raised to the exponent. What is the denary value?',
      code:'Mantissa   1.000\nExponent   1111',
      choices:['−0.5','−2','−1'],answer:0,
      why:'The mantissa is −1 and the exponent is −1. Multiplying by 2⁻¹ halves the value to −0.5.',
      tip:'Decode the sign of each field separately. The sign bit of this mantissa has weight −1.'
    }
  ]}
];

// Optional transfer questions. The original positions are used by existing
// review codes and by saved retries. Keep this rotation independent.
window.RecapExtraG12=(()=>{
  function q(prompt,choices,answer,tip,why,code){
    return {prompt,choices,answer,tip,why,...(code?{code}:{})};
  }
  const extra={
    gates:[
      q('Columns give AB and rows give C. Which simplified term covers all four 1s?',
        ['NOT A','NOT B','C'],1,'Treat the two outside columns as neighbours. Which bit stays fixed?',
        'AB is 00 or 10, so B is always 0. Both values of A and C occur. The single term is NOT B.',
        'C   00  01  11  10\n0    1   0   0   1\n1    1   0   0   1'),
      q('In this K-map, the columns represent AB. Which cell can pair with the 1 at AB = 01, C = 0?',
        ['AB = 11, C = 1','AB = 00, C = 0','AB = 11, C = 0'],2,
        'A pair must contain two 1s in adjacent cells. Diagonals do not count.',
        'In row 0, columns 01 and 11 differ only in A. The 1 in row 1, column 11 is diagonal to the specified cell.',
        'C   00  01  11  10\n0    0   1   1   0\n1    0   0   1   0'),
      q('A full adder receives A = 1, B = 0 and carry-in = 1. What are its two outputs?',
        ['Sum 0, carry-out 1','Sum 1, carry-out 0','Sum 1, carry-out 1'],0,
        'Add all three input bits. The right bit of the result is the sum.',
        'The total is binary 10. The low bit is 0 and the bit carried to the next column is 1.'),
      q('Use De Morgan’s law to rewrite NOT (A OR B). Which expression is equivalent?',
        ['(NOT A) OR (NOT B)','(NOT A) AND (NOT B)','A AND B'],1,
        'Check the input pair 01. The original expression gives 0.',
        'The OR result is 0 only for 00. Inverting the OR gives 1 only when both inputs are 0.')
    ],
    processor:[
      q('A program and its data are fetched in the same clock cycle over separate buses. Which feature enables this?',
        ['A longer instruction word','A larger clock period','Independent instruction and data paths'],2,
        'Count the transfers that must happen at the same time.',
        'Independent paths let the instruction fetch and a data access proceed together without competing for one bus.'),
      q('Three cores run different programs on different data at the same time. Which architecture describes this?',
        ['MIMD','SIMD','SISD'],0,'Count the independent instruction streams first.',
        'Each core follows its own instructions on its own data. Both counts are multiple, giving MIMD.'),
      q('A processor accepts an interrupt. Why does it save the current status register?',
        ['To empty the ready queue','To restore flags used by the interrupted code','To fetch the next keyboard character'],1,
        'Think about a conditional branch after the handler returns.',
        'A handler may change comparison flags. Restoring the saved status preserves the meaning of a later conditional branch.'),
      q('A teacher needs to run two incompatible operating systems together on one physical computer. What would a virtual machine provide?',
        ['An additional physical processor','A second physical memory bus','An isolated guest environment with virtual hardware'],2,
        'Separate the hardware seen by the guest from the hardware installed in the computer.',
        'The guest sees its own virtual devices and can run a different OS while sharing the physical host.')
    ],
    scheduling:[
      q('One CPU uses round robin with a time slice of two units. At time 0 the ready queue is P, Q, R. Each needs five units. Who runs from time 4 to 6? Ignore switch time.',
        ['R','P','Q'],0,'Move each unfinished process to the back after its slice.',
        'P runs from 0 to 2 and Q from 2 to 4. R then takes the CPU before P gets a second turn.'),
      q('The only running process asks for disk input and cannot proceed until it arrives. Which transition happens immediately?',
        ['Running to ready','Blocked to ready','Running to blocked'],2,
        'Can this process do more work if the CPU becomes available now?',
        'The process still needs the disk result, so it is blocked. It becomes ready when the input completes.'),
      q('The scheduler always selects the job with the shortest remaining time. P starts at time 0. Which job runs immediately after Q arrives?',
        ['P, with 2 units left','Q, with 1 unit left','P, with 4 units left'],1,
        'Subtract the time P has already used before comparing jobs.',
        'P has used two of its four units. Q needs only one, so the scheduler pre-empts P.',
        'Job  Arrival  CPU time\nP    0        4\nQ    2        1'),
      q('A running job still has work when its time slice expires. What lets the kernel regain control?',
        ['A timer interrupt','A page table entry','A compiler warning'],0,
        'Which event can occur without a request from the running program?',
        'A timer generates an interrupt. The kernel can save the current state and dispatch another ready process.')
    ],
    paging:[
      q('Page 3 is in RAM. An instruction reads page 3, offset 5. Which physical location is accessed?',
        ['Frame 3, offset 1','Frame 5, offset 3','Frame 1, offset 5'],2,
        'Use the page number to select the row. The position inside the page is unchanged.',
        'The page table maps page 3 to frame 1. Byte 5 within the page is still byte 5 within the frame.',
        'Page  Frame\n2     3\n3     1\n4     2'),
      q('RAM holds three pages. The page loaded earliest is X, followed by Y and Z. X was read again a moment ago. Which page will first-in first-out replace?',
        ['Z','X','Y'],1,'Distinguish the loading order from the reading order.',
        'FIFO uses the original arrival order. Reading X again does not change when it entered RAM.'),
      q('A program is split into variable-sized logical units for its code, stack and data. Which technique is described?',
        ['Segmentation','Fixed-size paging','Round robin'],0,
        'Does every unit have to be the same length?',
        'Segments correspond to logical parts of a program and may differ in size. A paging system uses fixed-size pages.'),
      q('An operating system reduces the number of active processes. The page fault rate drops sharply. Why might this happen?',
        ['Page sizes become zero','Every disk operation now takes less time','More of each active process can remain in RAM'],2,
        'Consider how many processes are competing for the same frames.',
        'With fewer competing processes, frequently used pages are less likely to be evicted and immediately needed again.')
    ],
    translation:[
      q('Which operation is performed first in this reverse Polish notation expression?',
        ['b + c','a × b','c − d'],0,'Read from left to right until you reach the first operator.',
        'The + removes c and b from the stack. The later multiplication combines a with their sum.',
        'a b c + * d -'),
      q('A stack contains 9 at the bottom and 4 at the top. The next RPN token is subtraction. What remains?',
        ['−5','5','13'],1,'The first value popped is the right operand.',
        'The evaluator pops 4 and then 9, so it computes 9 − 4.'),
      q('A compiler recognises the characters in a source file and groups them into identifiers, numbers and operators. Which stage is this?',
        ['Code generation','Syntax analysis','Lexical analysis'],2,
        'Grammatical structure is checked after tokens have been produced.',
        'Lexical analysis groups characters into tokens. Syntax analysis later checks the arrangement of those tokens.'),
      q('An integer variable is assigned a string. Both the tokens and the grammar are valid. The language forbids this assignment. Which check detects it?',
        ['Semantic type checking','Removing whitespace','Matching brackets'],0,
        'The compiler needs information about the declared variable.',
        'The assignment has a valid form. Comparing the types reveals that its meaning violates the language rules.')
    ],
    pathfinding:[
      q('A* selects the smallest g + h. Here g is the cost so far and h estimates the remaining cost. Which node wins even though it has the greatest g?',
        ['P','Q','R'],1,'Calculate one total per row. A small g alone is insufficient.',
        'The totals for P, Q and R are 7, 5 and 6. Q has the lowest estimated total.',
        'Node  g  h\nP     1  6\nQ     4  1\nR     3  3'),
      q('Dijkstra’s algorithm has recorded distance 7 to V via A. It reaches B at cost 3. Edge B to V costs 2. What should the entry for V become?',
        ['Distance 2, via B','Distance 5, via A','Distance 5, via B'],2,
        'A shorter route changes two fields in the entry.',
        'Via B the total is 3 + 2 = 5. Record the improved distance and replace the predecessor with B.'),
      q('A graph has non-negative edge costs. Dijkstra’s algorithm has three unvisited nodes with tentative distances X = 6, Y = 3 and Z = 4. Which becomes permanent next?',
        ['Y','Z','X'],0,'Select the smallest known distance from the start.',
        'Y has cost 3. With non-negative edges, going through X or Z cannot give Y a cost below 3.'),
      q('An A* estimate must never exceed the true remaining cost. The cheapest route from P to the goal costs 5. Which estimate breaks the rule?',
        ['0','6','5'],1,'Equal to the cost is allowed.',
        'Six exceeds five. Both zero and five are valid lower bounds on this remaining cost.')
    ],
    learning:[
      q('A system estimates the exact delivery time in minutes from earlier journeys with measured times. Which output task fits?',
        ['Clustering','Classification into route types','Regression'],2,
        'Decide whether the required output is a category or a numerical quantity.',
        'Regression predicts a numerical value, such as a journey time. The measured times provide target values.'),
      q('A dataset has no labels. An algorithm puts similar recordings together using their measured features. What is the learning category?',
        ['Unsupervised learning','Supervised learning','Reinforcement learning'],0,
        'Are known target outputs or rewards supplied?',
        'The algorithm discovers groups from similarities without labelled examples or feedback rewards.'),
      q('A neural network predicts a label for a training example. The correct label is known. What is the purpose of backpropagation?',
        ['To sort examples alphabetically','To find how weights contributed to the error','To remove the output layer'],1,
        'Think about how information travels back from the output.',
        'Backpropagation computes how the loss changes with each weight. The training algorithm uses these gradients to update the weights.'),
      q('A robot learns by trying routes. It receives a reward for reaching an exit and a penalty for a collision. Which change shows what it has learned?',
        ['Every route is given a fixed target label','All collisions are deleted from the data','It favours actions with higher expected total reward'],2,
        'Rewards can reflect the later consequences of a choice.',
        'Reinforcement learning improves the policy for choosing actions using feedback from outcomes over time.')
    ],
    floating:[
      q('Both fields use two’s complement. The point follows the mantissa sign bit. Which denary value is represented?',
        ['1.5','0.75','3'],0,'The exponent is +1. Start with the fractional value of the mantissa.',
        'The mantissa is 0.5 + 0.25 = 0.75. Multiplying by two gives 1.5.',
        'Mantissa   0.110\nExponent   001'),
      q('The signed mantissa is already normalised. Which denary value is represented? Both fields use two’s complement, with the point after the mantissa sign bit.',
        ['−1.5','−0.375','+0.375'],1,'The sign bit contributes −1 to the mantissa. The exponent 111 means −1.',
        'The mantissa is −1 + 0.25 = −0.75. An exponent of −1 halves that value.',
        'Mantissa   1.010\nExponent   111'),
      q('A positive mantissa changes from 0.0100 to 0.1000 during normalisation. The initial denary exponent is +2. Which exponent preserves the value?',
        ['+3','+2','+1'],2,'The mantissa has doubled. How must its scale factor change?',
        'Halve the scale factor by decreasing the exponent by one. Both 0.25 × 4 and 0.5 × 2 equal 1.'),
      q('A fixed-length floating-point format moves two bits from the mantissa to the exponent. What is the usual trade-off?',
        ['Greater range and lower precision','Greater precision and smaller range','Greater range and greater precision'],0,
        'One field controls the scale and the other holds significant bits.',
        'More exponent bits allow a wider range of scales. Fewer mantissa bits retain less detail at a given scale.')
    ]
  };
  return window.RecapG12.map(({id,name,chapter})=>({id:id+'-extra',name,chapter,items:extra[id]}));
})();
