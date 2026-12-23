'use strict';

// Original short Paper 2 practice. Item order is stable within each topic.
window.RecapG11=[
  {id:'array',name:'Array indices',chapter:10,items:[
    {
      prompt:'Readings are stored in increasing index order. Which index holds the second reading?',
      code:'DECLARE Reading :\n    ARRAY[3:7] OF INTEGER',
      choices:['2','4','5'],answer:1,
      why:'The first index is 3. Moving one position forward gives index 4.',
      tip:'Place the first reading at the lower bound, then count on.'
    },
    {
      prompt:'The first index selects a row and the second selects a column. Which expression reads the last column of row 2?',
      code:'DECLARE Grid :\n    ARRAY[1:3, 0:4] OF INTEGER',
      choices:['Grid[4, 2]','Grid[2, 5]','Grid[2, 4]'],answer:2,
      why:'Row 2 supplies the first index. The five columns run from 0 to 4, so the final column has index 4.',
      tip:'Check the upper bound of the column range separately from the row range.'
    },
    {
      prompt:'After this attempted swap, what are Key[1] and Key[2], in that order?',
      code:'Key[1] ← 8\nKey[2] ← 6\nKey[2] ← Key[1]\nKey[1] ← Key[2]',
      choices:['8, 8','6, 8','6, 6'],answer:0,
      why:'The third line replaces 6 with 8. The last line copies that 8 back. A swap needs to preserve the original 6.',
      tip:'Cross out the old value as soon as each assignment runs.'
    },
    {
      prompt:'Make room at index 2 by moving B, C and D one place right. No temporary storage is available. Which assignment must run first?',
      code:'Index   1  2  3  4  5\nSlot    A  B  C  D  –\n– means empty',
      choices:['Slot[3] ← Slot[2]','Slot[5] ← Slot[4]','Slot[4] ← Slot[3]'],answer:1,
      why:'Moving D into the empty slot keeps every value available. Moving B or C first would overwrite a value still needed.',
      tip:'Find a destination that holds nothing you need to keep.'
    }
  ]},
  {id:'stack',name:'Stacks',chapter:10,items:[
    {
      prompt:'An empty stack receives these operations in order. Which item does the final POP return?',
      code:'PUSH 10\nPUSH 20\nPOP\nPUSH 30\nPOP\nPOP',
      choices:['20','30','10'],answer:2,
      why:'The first POP removes 20. The next removes 30, leaving 10 for the final POP.',
      tip:'Add and remove items at the same end of your sketch.'
    },
    {
      prompt:'A stack grows towards higher indices. Top is the index of the current top item. With Top = 2 and space available, how should 9 be pushed?',
      choices:['Increase Top, then write 9 at Top','Write 9 at Top, then increase Top','Decrease Top, then write 9 at Top'],answer:0,
      why:'Index 2 is occupied. Increasing Top by one first lets the new item go into index 3.',
      tip:'Decide whether the pointer currently identifies a used slot or a spare one.'
    },
    {
      prompt:'A stack uses slots 1 to 4. Free starts at 1 and increases by one after every push. There have been no pops. Which value of Free means the stack is full?',
      choices:['4','1','5'],answer:2,
      why:'After four pushes, all four slots are used. Free has advanced from 1 to 5, beyond the last slot.',
      tip:'Follow the pointer after the fourth write as well as before it.'
    },
    {
      prompt:'A drawing app pushes each edit onto an undo stack. Three different edits are stored. How can it show the next edit to undo without changing the stack?',
      choices:['Pop the top item','Peek at the top item','Read the bottom item'],answer:1,
      why:'Undo targets the most recent edit. Peek reads that item while leaving it available for a later undo.',
      tip:'Separate reading an item from removing it.'
    }
  ]},
  {id:'queue',name:'Queues',chapter:10,items:[
    {
      prompt:'Print jobs leave in arrival order. Which job is at the front after these events?',
      code:'Front to rear: P, Q, R\nAdd S\nRemove one job\nAdd T\nRemove one job',
      choices:['R','Q','T'],answer:0,
      why:'P and then Q leave the queue. The remaining order is R, S, T.',
      tip:'Add new jobs at the rear and cross out each departing job at the front.'
    },
    {
      prompt:'A circular queue uses slots 1 to 5 in ascending order. Only slots 4 and 5 are occupied. Rear points to the last item at slot 5. Where will the next item be stored?',
      choices:['Slot 0','Slot 1','Slot 5'],answer:1,
      why:'After slot 5 the queue wraps to its first valid slot, 1. Slot 5 still holds an item.',
      tip:'Check the lower bound before wrapping around.'
    },
    {
      prompt:'All four slots of a circular queue can be used. Front is the next read index and Free is the next write index. Count is the number of items. Which operation can succeed now?',
      code:'Front = 2\nFree  = 2\nCount = 4',
      choices:['Both adding and removing','Adding only','Removing only'],answer:2,
      why:'Count equals the capacity, so an item can leave but there is no room to add one. Equal indices alone cannot distinguish full from empty.',
      tip:'Compare the item count with the number of usable slots.'
    },
    {
      prompt:'Removing an item leaves its old value in the array. Count records the number of live items. How should the next removal request be handled?',
      code:'Count = 0\nFront = 3\nJob[3] = "POSTER"',
      choices:['Report an empty queue','Return POSTER','Advance Front and read the next slot'],answer:0,
      why:'There are no live items. The old text in slot 3 belongs to a job that has already left.',
      tip:'Which variable says how many jobs are still waiting?'
    }
  ]},
  {id:'linked',name:'Linked lists',chapter:10,items:[
    {
      prompt:'Head points to the first node. Follow Link until the null pointer -1. Which data value is visited second?',
      code:'Head = 3\nIndex   Data   Link\n  1      V      -1\n  2      S       1\n  3      M       2',
      choices:['V','S','M'],answer:1,
      why:'Head selects node 3, which stores M. Its Link field points to node 2, which stores S.',
      tip:'Begin at Head and follow one link. The table is in storage order.'
    },
    {
      prompt:'Link stores the index of the next node. Node 2 points to node 5. Insert node 7 between them. What should Link[2] and Link[7] be, in that order?',
      choices:['7, 5','5, 7','7, 2'],answer:0,
      why:'The new chain is 2 → 7 → 5. Node 7 must point to the old successor of node 2.',
      tip:'Draw the three nodes in the required visiting order.'
    },
    {
      prompt:'The active list starts at Head. Which single assignment removes its first node from the chain while keeping all later nodes? Ignore the free list.',
      code:'Head = 4\nLink[4] = 2\nLink[2] = 5\nLink[5] = -1   // null',
      choices:['Head ← Head + 1','Link[Head] ← -1','Head ← Link[Head]'],answer:2,
      why:'The second node is at index 2. Moving Head to Link[4] makes that node the start and preserves the link to node 5.',
      tip:'Identify the node that should become the new head.'
    },
    {
      prompt:'Free points to the first unused node. The allocator takes one node from the front of this free list. Which node is taken and what is the new Free value?',
      code:'Free = 6\nLink[6] = 3\nLink[3] = 9\nLink[9] = -1   // null',
      choices:['Take 3, Free becomes 6','Take 6, Free becomes 3','Take 6, Free becomes 9'],answer:1,
      why:'The allocator takes node 6. Its saved link leads to node 3, the next available node.',
      tip:'Read the link from the current free node before reusing it.'
    }
  ]},
  {id:'records',name:'Records',chapter:10,items:[
    {
      prompt:'A product record must store a five-digit code exactly as entered, including leading zeros such as 00291. Which field type preserves all five characters directly?',
      choices:['STRING','INTEGER','CHAR'],answer:0,
      why:'A string keeps the whole sequence. An integer loses the leading zeros and a CHAR stores just one character.',
      tip:'Decide whether the code represents a quantity or a sequence of symbols.'
    },
    {
      prompt:'Each TBook record has an integer field Copies. Which assignment sets the number of copies in the third record to 4?',
      code:'DECLARE Shelf :\n    ARRAY[1:8] OF TBook',
      choices:['Shelf.Copies[3] ← 4','Shelf[3] ← 4','Shelf[3].Copies ← 4'],answer:2,
      why:'Shelf[3] selects one TBook record. The dot then selects its Copies field for the update.',
      tip:'Select one element of the array before selecting its field.'
    },
    {
      prompt:'Two records each contain Team and Score. A faulty sort swaps only their Score fields. What does the first record contain after the swap?',
      code:'Index   Team   Score\n  1     Red      2\n  2     Blue     5',
      choices:['Blue, 5','Red, 5','Red, 2'],answer:1,
      why:'The first Team field stays Red but its Score becomes 5. Swapping whole records would keep each score with its team.',
      tip:'Mark the fields that change and leave all other fields in place.'
    },
    {
      prompt:'A route has 12 stops. Each needs a name, a distance and a flag showing whether it is open. Which design lets Stop[4] alone retrieve all three details with their own types?',
      choices:['An array of 12 stop records','An array of 36 integers','Three separate arrays of 12 values'],answer:0,
      why:'One record groups the three typed fields. Selecting one element retrieves that whole record. Separate arrays require three element accesses.',
      tip:'Look for one array element that can contain different kinds of data.'
    }
  ]},
  {id:'trace',name:'Tracing algorithms',chapter:9,items:[
    {
      prompt:'What value is output after this loop?',
      code:'Sum ← 0\nFOR N ← 1 TO 3\n    IF N >= 2 THEN\n        Sum ← Sum + N\n    ENDIF\nNEXT N\nOUTPUT Sum',
      choices:['3','5','6'],answer:1,
      why:'The test fails for 1. The loop adds 2 and then 3, leaving Sum equal to 5.',
      tip:'Record a running total and update it only when the condition is true.'
    },
    {
      prompt:'What is output when this REPEAT loop finishes?',
      code:'N ← 4\nREPEAT\n    N ← N + 2\nUNTIL N >= 4\nOUTPUT N',
      choices:['4','8','6'],answer:2,
      why:'The body runs once before the first test. N becomes 6 and the condition is then true, so the loop ends.',
      tip:'Locate the first point where the loop tests its condition.'
    },
    {
      prompt:'What are X and Y, in that order, after both IF statements?',
      code:'X ← 2\nY ← 5\nIF X < Y THEN\n    X ← Y\nENDIF\nIF X = Y THEN\n    Y ← Y + 1\nENDIF',
      choices:['5, 6','5, 5','2, 6'],answer:0,
      why:'The first IF sets X to 5. The second IF now sees two equal values and increases Y to 6.',
      tip:'Use the updated values when you reach the second test.'
    },
    {
      prompt:'The input values are 3, 7, 0, 9 in that order. How many times is INPUT executed before the loop stops?',
      code:'INPUT Value\nWHILE Value <> 0 DO\n    OUTPUT Value\n    INPUT Value\nENDWHILE',
      choices:['2','3','4'],answer:1,
      why:'The program reads 3, then 7, then the stop value 0. It never reads 9.',
      tip:'Count the initial read and the read that supplies the stop value.'
    }
  ]},
  {id:'parameters',name:'Parameters',chapter:11,items:[
    {
      prompt:'What is output after this procedure call?',
      code:'PROCEDURE Raise(BYVAL N : INTEGER)\n    N ← N + 2\nENDPROCEDURE\nCount ← 4\nCALL Raise(Count)\nOUTPUT Count',
      choices:['6','2','4'],answer:2,
      why:'BYVAL gives N a copy of 4. The local copy becomes 6 while the caller’s Count stays 4.',
      tip:'Track the caller’s variable separately from the local parameter.'
    },
    {
      prompt:'After the call, what are A and B, in that order?',
      code:'PROCEDURE Add(BYREF X : INTEGER,\n              BYVAL Y : INTEGER)\n    X ← X + Y\n    Y ← 0\nENDPROCEDURE\nA ← 3\nB ← 2\nCALL Add(A, B)',
      choices:['5, 2','5, 0','3, 2'],answer:0,
      why:'X refers to A, so A becomes 5. Y holds a copy of B, so setting Y to zero leaves B equal to 2.',
      tip:'Match each argument to its parameter and mark which one shares storage.'
    },
    {
      prompt:'Reset must change its caller’s integer variable through a BYREF parameter. Count is an integer variable. Which call passes a writable variable?',
      code:'PROCEDURE Reset(BYREF N : INTEGER)\n    N ← 0\nENDPROCEDURE',
      choices:['CALL Reset(7)','CALL Reset(Count)','CALL Reset(Count + 1)'],answer:1,
      why:'Count identifies storage that Reset can update. A literal and a calculated value do not name writable variables.',
      tip:'Ask which argument could also appear on the left of an assignment.'
    },
    {
      prompt:'Bonus must supply an integer directly to this expression. Which design allows the assignment to work?',
      code:'Total ← Base + Bonus(Points)',
      choices:['A procedure that outputs a number','A procedure that changes Points by reference','A function that returns an integer'],answer:2,
      why:'A function call provides a value for the addition. Printing a number or changing a parameter does not supply that expression value.',
      tip:'Look for the construct that can be used as an operand of +.'
    }
  ]},
  {id:'testing',name:'Testing',chapter:12,items:[
    {
      prompt:'The required valid range is 3 to 12 inclusive. Which single test value exposes the error in this condition?',
      code:'Valid ← (N >= 3) AND (N < 12)',
      choices:['3','12','13'],answer:1,
      why:'The specification accepts 12. The strict upper comparison rejects it. Both 3 and 13 receive the intended result.',
      tip:'Compare the required and actual results at each end of the range.'
    },
    {
      prompt:'A checkout calls DeliveryFee(Zone), which is unfinished. To test the checkout total now, what should a test stub for DeliveryFee do?',
      choices:['Accept Zone and return a known fee','Call the checkout with test orders','Remove the fee from the total'],answer:0,
      why:'The stub stands in for the missing function and returns a predictable fee. The tester can then check the addition.',
      tip:'Consider which module is missing and what the caller expects back.'
    },
    {
      prompt:'A timing module outputs milliseconds. A results module expects seconds. Both pass their own unit tests. Which test checks that the actual modules exchange the time correctly?',
      choices:['Test the timing module alone','Test the results module with typed input','Connect both modules and check a known duration'],answer:2,
      why:'Integration testing exercises the interface between the real modules. A known duration reveals any missing unit conversion.',
      tip:'The possible fault lies where one module hands data to the other.'
    },
    {
      prompt:'A PIN must contain exactly four characters, all digits. Which input breaks only the length rule?',
      choices:['"02A5"','"023"','"0215"'],answer:1,
      why:'023 contains only digits but has three characters. 02A5 fails the digit check, and 0215 meets both rules.',
      tip:'Keep the character type valid while varying the number of characters.'
    }
  ]}
];
