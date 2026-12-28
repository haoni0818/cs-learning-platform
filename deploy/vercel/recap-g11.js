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

// Parallel variants keep the original four review-code slots unchanged.
// Layout references include 9618/22/M/J/26 Q1, Q3, Q4 and Q5 and
// 9618/22/M/J/25 Q2, Q5 and Q6. Examples here use original data.
window.RecapExtraG11=(()=>{
  const sets={
    array:[
      {
        prompt:"Each entry is a single integer. How many entries can be stored in this array?",
        code:"DECLARE Values :\n    ARRAY[3:8] OF INTEGER",
        choices:["5","6","8"],answer:1,
        why:"The available indices are 3, 4, 5, 6, 7 and 8. Subtracting the two bounds alone misses one endpoint.",
        tip:"Both bounds in an array declaration are inclusive."
      },
      {
        prompt:"The first index selects the row. Which pair of loop bounds visits every column of row 3 exactly once?",
        code:"DECLARE Board :\n    ARRAY[1:3, 2:4] OF INTEGER\nFOR C ← ... TO ...\n    OUTPUT Board[3, C]\nNEXT C",
        choices:["0 TO 2","1 TO 3","2 TO 4"],answer:2,
        why:"The second dimension runs from 2 through 4. The bounds 0 through 2 belong to a different, zero-based array.",
        tip:"Match the loop variable to its position inside the square brackets."
      },
      {
        prompt:"A single left-to-right pass compares each adjacent pair in an array with indices 1 to 6. What is the largest safe value of I for this comparison?",
        code:"IF Mark[I] > Mark[I + 1] THEN\n    // Swap the adjacent values\nENDIF",
        choices:["5","6","4"],answer:0,
        why:"At I = 5 the second index is 6. At I = 6 it would be 7, outside the array. Stopping at 4 misses the final pair.",
        tip:"Check the larger of the two subscripts."
      },
      {
        prompt:"The array contains four active entries. Remove B and close the gap, keeping the relative order of the others. Which assignment must be made first?",
        code:"Index   1  2  3  4\nSlot    A  B  C  D",
        choices:["Slot[3] ← Slot[4]","Slot[2] ← Slot[3]","Slot[3] ← Slot[2]"],answer:1,
        why:"C must move into B’s old position before D moves into C’s. Moving D first would overwrite C.",
        tip:"Copy towards the gap without destroying the next value you need."
      }
    ],
    stack:[
      {
        prompt:"A stack holds the letters A, B and C with C at the top. Which letter is returned by the last POP?",
        code:"POP\nPUSH D\nPOP\nPOP",
        choices:["B","C","D"],answer:0,
        why:"The first POP removes C. D is pushed and immediately removed. B is then the most recently added remaining item.",
        tip:"Cross out one top item for each POP."
      },
      {
        prompt:"TOS is the index of the current top item. The stack grows towards higher indices. If TOS = 3, which two statements correctly pop the top item into V?",
        choices:["TOS ← TOS - 1\nV ← S[TOS]","V ← S[TOS]\nTOS ← TOS + 1","V ← S[TOS]\nTOS ← TOS - 1"],answer:2,
        why:"Read slot 3 while TOS still identifies it. Reducing TOS to 2 then exposes the next item. Reducing it first would return the wrong value.",
        tip:"Find the occupied slot that must be read before changing the pointer."
      },
      {
        prompt:"A stack uses slots 0 to 4. TOS is the index of the top item, with −1 representing empty. Which condition must prevent a further push?",
        choices:["TOS = 5","TOS = 4","TOS = -1"],answer:1,
        why:"All five slots are occupied when TOS reaches 4. Waiting for 5 would allow a write outside the array.",
        tip:"Distinguish the final valid index from the number of slots."
      },
      {
        prompt:"A browser puts the current page on the forward stack and pops the back stack into the current page. Which page is shown after Back is used twice?",
        code:"Back stack\nNews     ← TOS\nMap\nHome\nCurrent page = Shop",
        choices:["Map","News","Home"],answer:0,
        why:"The first operation displays News and moves Shop to the forward stack. The second displays Map and moves News to the forward stack.",
        tip:"Read the back stack from TOS downwards."
      }
    ],
    queue:[
      {
        prompt:"A queue initially contains K followed by L. After these operations, which items remain in order from front to rear?",
        code:"Add M\nRemove one item\nAdd N\nRemove one item",
        choices:["K, L","N, M","M, N"],answer:2,
        why:"Removing twice takes K and L in arrival order. M arrived before N, so M is now at the front.",
        tip:"Remove from the front and insert at the rear."
      },
      {
        prompt:"A circular queue uses array indices 0 to 4. Front is the index of the next item to remove. There are three items, with Front = 4. What is Front after one removal?",
        choices:["0","1","5"],answer:0,
        why:"Incrementing 4 reaches the end of the array. Wrapping returns the pointer to the lower bound, 0.",
        tip:"Use the stated lower bound at the wrap point."
      },
      {
        prompt:"A circular queue has four usable slots numbered 1 to 4. Front points to the next item to remove. Count is 2 and Front is 4. Which slot should receive the next item?",
        choices:["1","2","3"],answer:1,
        why:"The two live items occupy slots 4 and 1. Slot 2 is next in the circular order.",
        tip:"Mark the occupied slots first, starting at Front."
      },
      {
        prompt:"The queue can hold three items. A removal is attempted when Count is 0. Which action avoids an underflow error?",
        choices:["Return the old data at Front","Decrease Count and move Front","Report an empty queue and leave both values unchanged"],answer:2,
        why:"Count = 0 means no live item remains. The old array contents cannot be returned and the pointers must stay unchanged.",
        tip:"Test whether a live item exists before reading any array slot."
      }
    ],
    linked:[
      {
        prompt:"Head points to the first node. Link = −1 marks the end of the list. In which order are the active data values visited?",
        code:"Head = 2\nIndex    Data    Link\n  1       P       -1\n  2       Q        3\n  3       R        1",
        choices:["P, Q, R","R, P, Q","Q, R, P"],answer:2,
        why:"Start at index 2. Its link leads to 3, which points to 1. The null pointer in node 1 ends the traversal.",
        tip:"Write down the index before reading the data at that index."
      },
      {
        prompt:"Node 5 is already allocated and must become the new first node. Which two statements insert it without losing the rest of the list?",
        code:"Head = 3\nLink[3] = 1\nLink[1] = -1   // null",
        choices:["Head ← 5\nLink[5] ← Head","Link[5] ← Head\nHead ← 5","Link[5] ← -1\nHead ← 5"],answer:1,
        why:"Save the old head in Link[5] first. Setting Head to 5 too soon would make node 5 point to itself. Storing −1 would disconnect the old list.",
        tip:"The original head must remain available until the new link has been written."
      },
      {
        prompt:"The active list follows 4 → 1 → 6 → −1. Which assignment removes node 1 from the active chain while keeping nodes 4 and 6 linked?",
        choices:["Link[4] ← Link[1]","Link[1] ← Link[4]","Head ← Link[1]"],answer:0,
        why:"Node 4 is the predecessor. Replacing its link with the successor of node 1 connects 4 directly to 6. Changing Head would also drop node 4.",
        tip:"Find the node whose link currently points to the one being removed."
      },
      {
        prompt:"An array stores an active list and a free list. Free points to the first unused node and −1 is null. What value must Free have after the next two allocations?",
        code:"Free = 6\nLink[6] = 2\nLink[2] = -1",
        choices:["6","2","-1"],answer:2,
        why:"Allocating index 6 moves Free to 2. Allocating index 2 moves Free to −1, which means no spare node remains.",
        tip:"Follow the free chain once for each allocation."
      }
    ],
    records:[
      {
        prompt:"A text file stores a four-character part code on each line. The first line is 0034. Which declaration preserves the code when the line is stored in a record?",
        choices:["DECLARE Code : INTEGER","DECLARE Code : REAL","DECLARE Code : STRING"],answer:2,
        why:"A string preserves all four characters. A numeric field would lose the two leading zeros even though the numeric value is unchanged.",
        tip:"Check whether every character has a meaning."
      },
      {
        prompt:"A text file is already open for reading. Each line contains one item name. Which statement puts the next line into the Name field of the current record?",
        code:"DECLARE Stock :\n    ARRAY[1:8] OF TItem\n// Each TItem has a STRING Name.\n// F stores the file name.",
        choices:["READFILE F, Stock[I].Name","WRITEFILE F, Stock[I].Name","READFILE F, Stock.Name[I]"],answer:0,
        why:"READFILE transfers a line from the file into a variable. Select record I from Stock first, then its Name field. WRITEFILE moves information in the opposite direction.",
        tip:"Find the direction of transfer and identify what the array index selects."
      },
      {
        prompt:"F holds the name of an existing text file with one result per line. Which opening mode keeps every earlier result and adds a new one at the end?",
        choices:["OPENFILE F FOR READ","OPENFILE F FOR APPEND","OPENFILE F FOR WRITE"],answer:1,
        why:"APPEND positions the next write after the existing data. WRITE would replace the previous contents. READ does not allow a new record to be written.",
        tip:"Decide what must happen to the lines already in the file."
      },
      {
        prompt:"A file stores each parcel as two consecutive lines, first the code and then the destination. Both are strings. What is the destination of the second parcel?",
        code:"C7\nNorth\nE2\nWest\nB4\nEast",
        choices:["E2","North","West"],answer:2,
        why:"The first record uses lines 1 and 2. The second uses lines 3 and 4, so E2 is its code and West is its destination.",
        tip:"Group the lines into records before selecting a field."
      }
    ],
    trace:[
      {
        prompt:"A trace table records Sum immediately after each assignment inside the loop. Which entries appear in its Sum column?",
        code:"Sum ← 0\nFOR I ← 2 TO 4\n    Sum ← Sum + I\nNEXT I",
        choices:["2, 3, 4","2, 5, 9","2, 5, 5"],answer:1,
        why:"The loop includes both 2 and 4. Each iteration adds its index to the running total, giving 2, then 5, then 9.",
        tip:"Carry the previous total into the next pass."
      },
      {
        prompt:"A counter is updated before the stopping test. Which pair of values is output for A and B?",
        code:"A ← 6\nB ← 0\nREPEAT\n    A ← A - 1\n    B ← B + 1\nUNTIL A <= 6\nOUTPUT A, B",
        choices:["5, 1","6, 0","4, 2"],answer:0,
        why:"The body executes once even though the initial value of A already meets the stopping condition. A falls to 5 and B rises to 1.",
        tip:"Locate the test in relation to the two assignments."
      },
      {
        prompt:"F holds the name of a text file. It has three lines containing RED, BLUE and RED in that order. What value is output?",
        code:"Count ← 0\nOPENFILE F FOR READ\nWHILE NOT EOF(F) DO\n    READFILE F, S\n    IF S = \"RED\" THEN\n        Count ← Count + 1\n    ENDIF\nENDWHILE\nCLOSEFILE F\nOUTPUT Count",
        choices:["3","1","2"],answer:2,
        why:"Two of the three lines match RED. The read happens once per iteration, and only a matching line increases Count.",
        tip:"List each value read into S and mark the comparisons that are true."
      },
      {
        prompt:"The input values are 5, 0 and 6 in that order. What is output?",
        code:"Sum ← 0\nINPUT N\nWHILE N <> 0 DO\n    Sum ← Sum + N\n    INPUT N\nENDWHILE\nOUTPUT Sum",
        choices:["11","5","0"],answer:1,
        why:"The first value 5 is added. Reading 0 stops the loop before another addition or input, leaving 6 unread.",
        tip:"After each input, find the next test of the sentinel."
      }
    ],
    parameters:[
      {
        prompt:"What values of Items and Extra are output after this call?",
        code:"PROCEDURE Add(BYVAL A : INTEGER,\n              BYVAL B : INTEGER)\n    A ← A + B\n    B ← 0\nENDPROCEDURE\nItems ← 5\nExtra ← 3\nCALL Add(Items, Extra)\nOUTPUT Items, Extra",
        choices:["8, 3","5, 3","8, 0"],answer:1,
        why:"Both parameters receive copies. The additions and reset affect local storage only. The two original variables retain 5 and 3.",
        tip:"Label each copy separately from the variable that supplied it."
      },
      {
        prompt:"After the call, what are the values of First and Last, in that order?",
        code:"PROCEDURE SetX(BYREF X : INTEGER,\n               BYVAL Y : INTEGER)\n    X ← Y\n    Y ← 9\nENDPROCEDURE\nFirst ← 4\nLast ← 9\nCALL SetX(Last, First)",
        choices:["9, 9","9, 4","4, 4"],answer:2,
        why:"X refers to Last, so the assignment stores the value of First in Last. Changing the copy Y has no effect on First.",
        tip:"Match parameters by position. The variable passed first is Last."
      },
      {
        prompt:"Score is an integer array with indices 1 to 5. Which call correctly allows the procedure to increase the score at index 3?",
        code:"PROCEDURE Inc(BYREF N : INTEGER)\n    N ← N + 1\nENDPROCEDURE",
        choices:["CALL Inc(Score[3])","CALL Inc(3)","CALL Inc(Score[3] + 1)"],answer:0,
        why:"Score[3] identifies a writable integer cell. A literal and the result of an addition cannot receive the update made through N.",
        tip:"Find the argument that can appear on the left of an assignment."
      },
      {
        prompt:"A function converts a number of full boxes into the number of pieces. Which line supplies the value needed by the calling expression?",
        code:"FUNCTION Pieces(BYVAL N : INTEGER)\n    RETURNS INTEGER\n    // Each box holds six pieces.\n    // Missing line\nENDFUNCTION\nTotal ← Pieces(3) + 2",
        choices:["OUTPUT N * 6","RETURN N * 6","N ← N * 6"],answer:1,
        why:"RETURN supplies the product to the addition. OUTPUT displays text, and assigning to N changes a local copy.",
        tip:"The caller needs an integer result from the function."
      }
    ],
    testing:[
      {
        prompt:"The valid integers are 4 to 9 inclusive. Which pair checks both sides of the upper boundary?",
        choices:["3 and 4","4 and 9","9 and 10"],answer:2,
        why:"9 must be accepted and 10 rejected. The pair 4 and 9 checks two valid extremes, so it misses a condition that also accepts 10.",
        tip:"Choose one value on each side of the decision."
      },
      {
        prompt:"The file reader is unfinished. The caller should output 7 in this test. What should a stub for ReadCount() do?",
        code:"Total ← ReadCount() + 2\nOUTPUT Total",
        choices:["Return the integer 5","Output 7","Call the main program"],answer:0,
        why:"The expression adds 2 to the function result. A return value of 5 makes the output 7. Printing a number from the stub supplies no value for the addition.",
        tip:"Work backwards through the calculation to the value needed by the caller."
      },
      {
        prompt:"The first test uses N = 2. Which further valid integer makes a white-box test enter both branches across the two tests?",
        code:"// Valid range 0 to 8 inclusive\nIF N > 0 THEN\n    OUTPUT \"Open\"\nELSE\n    OUTPUT \"Closed\"\nENDIF",
        choices:["0","3","8"],answer:0,
        why:"The first test already enters the positive branch. Only 0 enters ELSE because the comparison is strictly greater than zero.",
        tip:"Follow the condition once with N = 2, then find a value that takes the other path."
      },
      {
        prompt:"A batch code must start with B and end in two digits. Which test checks only what happens when the final character is a letter?",
        choices:["\"X41\"","\"B4X\"","\"B4\""],answer:1,
        why:"B4X has the required prefix and length. Its last character alone breaks the digit rule. X41 checks the prefix, and B4 checks the length.",
        tip:"Keep every other part of the code valid."
      }
    ]
  };
  return window.RecapG11.map(({id,name,chapter})=>({id:id+'-extra',name,chapter,items:sets[id]}));
})();
