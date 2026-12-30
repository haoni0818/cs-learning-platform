'use strict';

// Each row starts with the option, the card back and a default hint.
// A topic can supply separate practice feedback for its four variants per option.
// A custom card front follows the four questions when the option is code.
window.G11Algorithms = {
  9: [
    {
      name: 'Computational thinking',
      concepts: [
        ['Abstraction',
          'Abstraction removes irrelevant details and retains the information needed to solve the problem. This simplifies the model and makes the solution easier to design.',
          'Consider why some information was left out.',
          'A train map keeps stations and connections but omits street names. Which skill is being used?',
          'A library reminder needs the due date and contact details. The designer omits book-cover colours. Which skill is this?',
          'A traffic model ignores car brands because only the number of vehicles matters. What does this illustrate?',
          'A timetable shows start times and rooms but hides teacher payroll data. Which skill selects the relevant details?'],
        ['Decomposition',
          'Divide the problem into smaller subproblems, such as updating stock and printing a stock report. Each can be developed and tested as a separate module.',
          'Look for distinct jobs that could be assigned to different people.',
          'A ticket system is split into seat booking, payment and ticket printing. Which skill is shown?',
          'Three teams each take one part of a game: movement, scoring or sound. How was the problem organised?',
          'A shop app is divided into stock control, order handling and delivery tracking. Which skill does this show?',
          'A robot project separates sensing obstacles, choosing a route and steering into independent tasks. Which skill is used?',
          'Explain how decomposition helps develop a stock control program.'],
        ['Stepwise refinement',
          'Start with a high-level task. Repeatedly divide each task into more detailed steps until each step can be coded directly.',
          'Look for successive versions of the same instruction.',
          '“Calculate mean” becomes “sum the values, count them, divide the sum by the count”. Which technique adds this detail?',
          'A designer rewrites “check PIN” as “read four digits, compare them with the stored value, return the result”. Which technique is used?',
          '“Print receipt” is rewritten in stages until the instructions specify every output line. Which technique is this?',
          '“Find the largest” is expanded into initialising a value, comparing each item and updating it. Which technique made the step precise?']
      ],
      extra: ['What is an algorithm?',
        'An algorithm is a finite sequence of precise, unambiguous steps that solves a problem and terminates.']
    },
    {
      name: 'Choosing a loop',
      groupSkills: true,
      concepts: [
        ['FOR',
          'Use a count-controlled FOR loop when the number of iterations is known before the loop starts.',
          'Check whether the counter range is known in advance.',
          'A sensor must be read exactly five times. Which loop gives a counter and both limits in its header?',
          'A board has rows 1 to 8. Which loop directly visits each row once using those limits?',
          'A program displays labels 2, 4 and 6. Which loop has a built-in STEP for this sequence?',
          'The number of books N is known. Which loop can declare a counter range from 1 to N in one line?',
          'When is a FOR loop a natural choice?'],
        ['WHILE',
          'WHILE is a pre-condition loop. It tests the condition before each iteration, so the body is skipped if the condition is initially FALSE.',
          'Check whether the first operation might need to be skipped.',
          'A first value has already been read. Which loop can skip the body immediately if that value is STOP?',
          'An input file might be empty. Which condition-controlled loop can check for data before its first read?',
          'A robot only moves if the way is clear and might already be blocked. Which loop tests before moving?',
          'A queue might start empty. Which condition-controlled loop can skip all removals without an extra IF?',
          'Why might a WHILE loop execute zero times?'],
        ['REPEAT … UNTIL',
          'REPEAT … UNTIL is a post-condition loop. The body executes at least once. The condition is tested after each iteration and the loop ends when it is TRUE.',
          'Find the point at which the first test becomes possible.',
          'A menu must appear at least once and then repeat until Exit is chosen. Which loop tests at the end?',
          'A program must request one password before it can test validity. Which loop places the first test below the input?',
          'A game must play one round before asking whether to stop. Which loop directly expresses this?',
          'A die is rolled at least once and rolling stops on a six. Which loop tests the stopping condition after each roll?',
          'What stops a REPEAT … UNTIL loop?']
      ],
      extra: ['Which counter values occur in FOR i ← 2 TO 8 STEP 3?',
        '2, 5, 8. Add 3 after each iteration. The next value is 11, which exceeds 8, so the body executes three times.']
    },
    {
      name: 'Reading an algorithm',
      groupSkills: true,
      concepts: [
        ['MatchCount',
          'Initialise Count to 0. Execute Count ← Count + 1 each time the condition is TRUE to count the matching items.',
          'Watch what is added each time the test passes.',
          'N starts at 0. For every positive reading, N ← N + 1. Which name best describes N?',
          'An algorithm adds 1 to N for each score above 60. N starts at 0. Which identifier fits N?',
          'N starts at 0 and increases by one for every ticket marked paid. What is a meaningful name for N?',
          'Each time a code begins with A, N ← N + 1. N started at 0. Which name describes the result?',
          'How do you count the items that meet a condition?'],
        ['MatchTotal',
          'Initialise both to 0. An accumulator adds each matching value to the total. A counter adds 1 for each match.',
          'Compare adding one with adding the value itself.',
          'T starts at 0. For each paid order, T ← T + Price. Which identifier describes T?',
          'A program adds every passing score to S, which started at 0. Which name fits S?',
          'For each red box, W ← W + Weight. W starts at 0. Which name describes W?',
          'R starts at 0. Each completed journey adds its entire distance to R. Which variable name fits?',
          'How does an accumulator differ from a counter?'],
        ['LargestMatch',
          'Initialise the maximum to the first valid input. For each later valid input, replace the maximum only if the new value is greater.',
          'Check when the stored value is replaced.',
          'X holds the first valid score. Each later valid score replaces X only if it is greater. Which name fits X?',
          'M starts with the first paid order price. Higher paid prices replace M. What does M represent?',
          'Set L to the first valid length. Replace L only when the next valid length is greater. Which name best describes L?',
          'A qualifying height replaces H only when it exceeds H. H started with the first qualifying height. Which name fits H?',
          'How can you track a maximum if all valid inputs might be negative?']
      ],
      extra: ['Count starts at 0. Each input greater than 0 adds 1 to Count. The final Count is output. State the purpose of the algorithm.',
        'It counts and outputs the number of positive inputs. Zero and negative values do not increase the count.']
    }
  ],
  10: [
    {
      name: 'Records and arrays',
      concepts: [
        ['A record',
          'A record is a composite data type that groups related, named fields under one identifier. The fields can have different data types.',
          'Count the entities and compare their field types.',
          'One parcel has a string code and a real mass. Which structure stores these as named fields of one item?',
          'One player needs a name, a score and a Boolean flag. Which structure gives these fields one shared identifier?',
          'A single event has a title and a date. Which structure lets you refer to Event.Title and Event.Day?',
          'A program stores one product with a string description and an integer quantity. Which structure groups those two fields?',
          'What is a record?'],
        ['An array of integers',
          'A fixed-size collection of integers stored under one identifier. An index identifies each element.',
          'Ask whether each position holds just one whole number.',
          'The only data needed are 12 monthly passenger counts. Which structure lets Month select one count directly?',
          'A game keeps only the whole-number scores of 20 rounds. Which structure supports Score[Round]?',
          'Seven lockers each have a number of spare keys. Which structure holds just these counts, indexed by locker?',
          'A program stores the number of items sold per day. Which structure holds one whole number at each day index?',
          'What is an array of integers?'],
        ['An array of records',
          'Each array element is a record of the same record type. Use an index to select a record and a field identifier to select its value, for example Student[2].Name.',
          'Look for repeated items, each with several named fields.',
          'Each of 50 books needs a title and a loan flag. Which structure lets the program read Books[3].OnLoan?',
          'A team stores a name and a whole-number score for every player. Which structure supports Players[i].Score?',
          'One weather reading contains a time and a temperature. Which structure stores 24 such readings by hour?',
          'Each bus has a route code and a seat count. Which structure allows Fleet[2].Seats?',
          'How is a field accessed in an array of records?']
      ],
      extra: ['How many elements are in ARRAY[3:7] OF INTEGER?',
        '5 elements. The length is upper bound − lower bound + 1, so 7 − 3 + 1 = 5.']
    },
    {
      name: 'Linked list pointers',
      groupSkills: true,
      concepts: [
        ['StartPointer',
          'The start pointer holds the index of the first active node. If it contains the null pointer, the list is empty.',
          'Find the entry point for a traversal of the active list.',
          'A search starts before any active node has been visited. Which pointer gives the first node index?',
          'A node has been inserted before the old first item. Which pointer must now identify the new first item?',
          'The first active node is removed. Which pointer must be redirected to its former successor?',
          'Which pointer should be tested for null to check whether the list contains no active nodes?',
          'Where does a traversal of a linked list begin?'],
        ['FreePointer',
          'It holds the index of the first node in the free list. A null free pointer indicates that no free node is available.',
          'Distinguish unused storage from the active chain.',
          'A list uses a linked chain of spare nodes. Which pointer locates the first slot available for insertion?',
          'An insertion needs an unused node. Which pointer being null means allocation must fail?',
          'A deleted node becomes the first node of the free list. Which pointer must now store its index?',
          'The first spare node has been allocated. Which pointer must advance to the next spare slot?',
          'What does the free pointer identify?'],
        ['Next[p]',
          'Next[p] holds the index of the next node in the list. A null pointer marks the end of the list.',
          'Look for a link stored at an individual node.',
          'Traversal has reached active node p. Which value gives its immediate successor?',
          'A new node is inserted immediately after p. Which link in p must change to point to the new node?',
          'Node p stays in the list but its successor is removed. Which link must bypass the removed node?',
          'Which value should be null if active node p is the last node in the list?',
          'In a linked list using parallel arrays, what does Next[p] store?']
      ],
      extra: ['How do you take node n from the free list and insert it after an existing node p?',
        'Check that a free node exists. Set n ← FreePointer and FreePointer ← Next[n]. Store the new data at n, then set Next[n] ← Next[p] before setting Next[p] ← n.']
    },
    {
      name: 'Stack and queue operations',
      groupSkills: true,
      concepts: [
        ['A',
          'A remains at the bottom. A stack is last in, first out (LIFO). The first two pops remove C and B, leaving A at the top.',
          'Track the order of arrival and the end used for removal.',
          'An empty queue receives A, B, C in that order. Which item leaves on the first dequeue?',
          'An empty stack receives A, B, C in that order. Two items are popped. Which item is now on top?',
          'A and then B join an empty queue. Before C joins, one item leaves. Which item left?',
          'Push A, then B onto an empty stack. Pop once. Which item would another pop return?',
          'Push A, then B, then C onto an empty stack. Which item is on top after two pops, and why?'],
        ['B',
          'B is at the front. A queue is first in, first out (FIFO), so removing A advances the front pointer to B.',
          'Cross out each item as it is removed.',
          'Push A, B, C onto an empty stack in that order. Pop once. Which item is now on top?',
          'Enqueue A, B, C in that order into an empty queue. Which item is at the front after one dequeue?',
          'An empty queue receives A and B, then loses its front item. C joins. Which item leaves next?',
          'Push A, then B. Pop once before pushing C. Which item did the pop return?',
          'Enqueue A, then B, then C into an empty queue. Which item is at the front after one dequeue, and why?'],
        ['C',
          'C is at the rear. Enqueue adds an item at the rear, while dequeue removes the item at the front.',
          'Identify whether the structure removes the newest or oldest item.',
          'Push A, B, C in that order onto an empty stack. Which item does POP return?',
          'An empty queue receives A, B and C in order. Which item remains after two dequeues?',
          'Push A and B onto a stack. Pop once, then push C. Which item is on top now?',
          'A queue receives A, then B. A leaves, then C joins. Which item is at the rear?',
          'Enqueue A, then B, then C into an empty queue. Which item is at the rear, and where is an item removed?']
      ],
      feedback: {
        A: [
          {
            hint: 'A queue removes the item that has waited the longest.',
            explanation: 'A joined first. A queue is first in, first out (FIFO), so the first dequeue removes A.',
            tips: {B: 'B joins second and leaves on the second dequeue.', C: 'C joins last and waits at the rear.'}
          },
          {
            hint: 'Cross out the top item twice, then look at what remains.',
            explanation: 'A stack is last in, first out (LIFO). The two pops remove C and then B, leaving A on top.',
            tips: {B: 'B reaches the top after one pop and leaves on the second.', C: 'C is the first item popped.'}
          },
          {
            hint: 'Find the front of the queue just before the removal.',
            explanation: 'A is at the front when the dequeue happens. B stays in the queue and C joins later.',
            tips: {B: 'B is behind A when the item leaves.', C: 'C has not joined the queue yet.'}
          },
          {
            hint: 'Trace two pops from the top of the stack.',
            explanation: 'The first pop removes B. A is now on top, so the next pop returns A.',
            tips: {B: 'B was already removed by the first pop.', C: 'C was never pushed onto this stack.'}
          }
        ],
        B: [
          {
            hint: 'Remove the most recent push and look at the item underneath.',
            explanation: 'The pop removes C, exposing B as the new top of the stack.',
            tips: {A: 'A is still below B after one pop.', C: 'C is the item removed by the pop.'}
          },
          {
            hint: 'Move the front of the queue forward by one place.',
            explanation: 'The dequeue removes A from the front. B is next in line, ahead of C.',
            tips: {A: 'A has already left the queue.', C: 'C is at the rear behind B.'}
          },
          {
            hint: 'After the dequeue, add the new item at the rear of the queue.',
            explanation: 'Removing A leaves B at the front. C joins behind B, so B leaves next.',
            tips: {A: 'A left before C joined.', C: 'C joined after B and must wait for B to leave.'}
          },
          {
            hint: 'Stop at the pop, before the final push.',
            explanation: 'B is on top when the pop runs, so it returns B. The push of C happens later.',
            tips: {A: 'A is below B when the pop runs.', C: 'C is pushed only after the pop.'}
          }
        ],
        C: [
          {
            hint: 'A pop returns the most recent item still on the stack.',
            explanation: 'C was pushed last, so it is on top. POP removes and returns C.',
            tips: {A: 'A was pushed first and is at the bottom.', B: 'B is underneath C when POP runs.'}
          },
          {
            hint: 'Cross out two items from the front of the queue.',
            explanation: 'The queue removes A first and B second. Only C remains.',
            tips: {A: 'A leaves on the first dequeue.', B: 'B leaves on the second dequeue.'}
          },
          {
            hint: 'Trace the final push as well as the pop.',
            explanation: 'The pop removes B. Pushing C then places it on top of A.',
            tips: {A: 'A is briefly on top before C is pushed.', B: 'B was popped before C was pushed.'}
          },
          {
            hint: 'The rear of a queue is the end where new items join.',
            explanation: 'After A leaves, B is at the front. C joins behind B at the rear.',
            tips: {A: 'A left before C joined.', B: 'B is at the front once C joins.'}
          }
        ]
      },
      // Each existing skill gains two stack traces (4–5) and two queue traces (6–7).
      variants: [
        [
          {
            prompt: 'Push 8, 3 and 5 in that order onto an empty stack. Pop twice. Which value does the second pop return?',
            options: ['3','8','5'], answer: '3',
            hint: 'List the values removed from the top in order.',
            explanation: 'The first pop removes 5. The second pop returns 3, leaving 8.',
            tips: {'8': '8 stays at the bottom through both pops.', '5': '5 is returned by the first pop.'}
          },
          {
            prompt: 'Start with an empty stack. Push K, push M, pop once, then push R. Which item is now on top?',
            options: ['M','K','R'], answer: 'R',
            hint: 'Update the top after each operation, including the last push.',
            explanation: 'The pop removes M. The final push places R on top of K.',
            tips: {M: 'M was popped before R was pushed.', K: 'K is below R after the final push.'}
          },
          {
            prompt: 'Enqueue F, G and H in that order into an empty queue. Which item does the first dequeue return?',
            options: ['G','F','H'], answer: 'F',
            hint: 'A dequeue removes the item that has waited the longest.',
            explanation: 'F entered first and is at the front, so the first dequeue returns F.',
            tips: {G: 'G moves to the front after F leaves.', H: 'H joined last and is at the rear.'}
          },
          {
            prompt: 'An empty queue receives 4 and then 9. Dequeue once, then enqueue 2. Which value is now at the front?',
            options: ['9','2','4'], answer: '9',
            hint: 'Remove the front item before adding the next value at the rear.',
            explanation: 'Removing 4 leaves 9 at the front. The new value 2 joins behind 9.',
            tips: {'2': '2 is the new rear item.', '4': '4 left on the first dequeue.'}
          }
        ],
        [
          {
            prompt: 'Push D, E and F in that order onto an empty stack. Pop once. Which item is now on top?',
            options: ['F','E','D'], answer: 'E',
            hint: 'Look at the item just below the one that is popped.',
            explanation: 'The pop removes F, exposing E as the new top of the stack.',
            tips: {F: 'F was on top before the pop.', D: 'D is still underneath E.'}
          },
          {
            prompt: 'Start with an empty stack. Push 6, then 1. Pop once, push 4, then pop again. What does the last pop return?',
            options: ['4','1','6'], answer: '4',
            hint: 'Check the top again after the push between the two pops.',
            explanation: 'The first pop removes 1. The next push puts 4 on top, so the last pop returns 4.',
            tips: {'1': '1 was removed by the first pop.', '6': '6 remains in the stack after both pops.'}
          },
          {
            prompt: 'Start with an empty queue. Enqueue 7 and then 3. Dequeue once, enqueue 5, then dequeue again. What does the last dequeue return?',
            options: ['5','7','3'], answer: '3',
            hint: 'Keep the waiting items in arrival order as each new item joins.',
            explanation: 'The first dequeue removes 7. Since 5 joins behind 3, the next dequeue returns 3.',
            tips: {'5': '5 is still waiting after the second dequeue.', '7': '7 left on the first dequeue.'}
          },
          {
            prompt: 'Enqueue L, N and P in that order into an empty queue. Dequeue once. Which item is at the rear?',
            options: ['L','P','N'], answer: 'P',
            hint: 'A dequeue changes the front. Check which item joined last.',
            explanation: 'Removing L leaves N at the front and P at the rear.',
            tips: {L: 'L has already left the queue.', N: 'N is now at the front.'}
          }
        ],
        [
          {
            prompt: 'Start with an empty stack. Push 2 and then 7. Pop once before pushing 9. Which value did the pop return?',
            options: ['2','9','7'], answer: '7',
            hint: 'Read the top of the stack at the moment of the pop.',
            explanation: '7 was on top when the pop ran. The push of 9 happened later.',
            tips: {'2': '2 was underneath 7 at the time of the pop.', '9': '9 was pushed after the pop.'}
          },
          {
            prompt: 'Push H, J and K in that order onto an empty stack. Pop twice. Which item is now on top?',
            options: ['J','H','K'], answer: 'H',
            hint: 'Cross out the two most recent pushes to find the remaining item.',
            explanation: 'The two pops remove K and then J. Only H remains on the stack.',
            tips: {J: 'J was removed by the second pop.', K: 'K was removed by the first pop.'}
          },
          {
            prompt: 'Enqueue 5, 2 and 8 in that order into an empty queue. Dequeue twice. Which value remains?',
            options: ['8','5','2'], answer: '8',
            hint: 'Remove two items from the front in arrival order.',
            explanation: 'The first dequeue removes 5 and the second removes 2. Only 8 remains.',
            tips: {'5': '5 left on the first dequeue.', '2': '2 left on the second dequeue.'}
          },
          {
            prompt: 'An empty queue receives X, Y and Z in that order. Dequeue twice. Which item does the second dequeue return?',
            options: ['X','Z','Y'], answer: 'Y',
            hint: 'Track the front item immediately before the second removal.',
            explanation: 'X leaves first. Y then reaches the front and leaves on the second dequeue.',
            tips: {X: 'X was returned by the first dequeue.', Z: 'Z remains in the queue after two removals.'}
          }
        ]
      ],
      extra: ['Why can the next free position in a circular queue have a smaller index than the front?',
        'When the rear pointer reaches the upper bound, its next increment wraps to the lower bound. This reuses free positions while preserving FIFO order.']
    },
    {
      name: 'Text file operations',
      groupSkills: true,
      concepts: [
        ['READFILE',
          'READFILE FileName, Line reads the next line of an open text file into Line. The file must be opened FOR READ.',
          'Follow the direction in which the line travels.',
          'A text file is open for reading. Which command copies its next line into a variable?',
          'The program has checked that another line exists. Which command gets that line for processing?',
          'A program must place the next line of a saved log into Message. Which file operation transfers the text?',
          'A file contains a colour on each line. Which command puts the next colour into ColourName?',
          'What does READFILE do?'],
        ['WRITEFILE',
          'WRITEFILE FileName, Line writes Line to a text file opened FOR WRITE or FOR APPEND.',
          'Decide which destination should receive the data.',
          'A program has built a results line. Which command sends it to an open output file?',
          'A log is already open in append mode. Which command adds the next message?',
          'A program copies selected input lines into a new file. Which command places a selected line in that file?',
          'A receipt has been assembled in a string. Which command saves it as a line in an open text file?',
          'What does WRITEFILE do?'],
        ['EOF',
          'EOF(FileName) returns TRUE when there is no more data to read. Use WHILE NOT EOF(FileName) to avoid reading past the last line.',
          'The program needs a condition without consuming a line.',
          'Which function checks whether an open text file has no more lines to read?',
          'A log may be empty. Which function can guard the first read without advancing the file position?',
          'A loop uses WHILE NOT ___("Data.txt") to process every line. Which function fills the gap?',
          'Which function returns TRUE after the last available line has been read?',
          'What condition does EOF check?']
      ],
      extra: ['Why open an existing log FOR APPEND instead of FOR WRITE?',
        'APPEND preserves the existing contents and writes new lines at the end. Opening the file FOR WRITE clears any existing contents.']
    },
    {
      name: 'Sorted file insertion',
      groupSkills: true,
      concepts: [
        ['Copy the old item first',
          'Copy the old record first. Keep the new record pending and compare it with the next old key if one exists. At EOF, write the pending record once.',
          'Compare the two keys before deciding which one comes earlier.',
          'Insert 8 into an ascending file. The current old key is 5. What should the merge do next?',
          'A new ticket has key 6. The next unread ticket has key 4. To keep ascending order, what happens first?',
          'A file is sorted from low to high. The new key is 3 and the current key is 1. What should you do?',
          'Old keys are 2, 5, 9 in order. Key 2 is already copied and 7 is waiting. What comes next?',
          'When inserting into an ascending file, what happens if the old key is smaller than the pending key?'],
        ['Write the new item first',
          'Write the new record once before the first record with a larger key. Then write that old record and copy all remaining records.',
          'Check whether copying the current item would skip the insertion point.',
          'Insert 4 into an ascending file. The current old key is 7 and the new item is still waiting. What comes next?',
          'An ascending file starts with 9. A new record has key 2. What is the first output action?',
          'Keys 1 and 3 have been copied. The next old key is 8 and key 6 is waiting. Which action preserves ascending order?',
          'An ascending list has one old item with key 5. A new item has key 4. Which action keeps the order?',
          'Where does a pending new item go when the first larger key is found?'],
        ['Append after reaching EOF',
          'After the read loop, if the new record is still pending, write it to the output file before closing both files. This also handles an empty input file.',
          'Check whether any old item remains to compare.',
          'The old file is empty. Which case must handle the waiting new item?',
          'All old keys were smaller than the new key and have been copied. Which insertion case still needs handling?',
          'The input contained only 2 and 4. Both have been copied and 7 is still waiting. Which action completes the output?',
          'The new key is greater than every old key. The last old record has just been copied. Which action completes the insertion?',
          'How do you avoid losing a new record whose key is larger than every old key?']
      ],
      extra: ['Why keep an Inserted flag when copying a sorted file?',
        'Initialise Inserted to FALSE. Set it to TRUE when the new record is written. Only insert while it is FALSE, including the final check after the loop.']
    }
  ],
  11: [
    {
      name: 'Field validation',
      groupSkills: true,
      concepts: [
        ['LENGTH(S)',
          'LENGTH(S) returns the number of characters in S, including spaces. Check this before extracting fixed-length fields.',
          'Decide whether you need a count or some of the text.',
          'A password must have at least eight characters. Which expression supplies the number to compare with 8?',
          'An order code S must contain exactly seven characters. Which expression should be tested for equality with 7?',
          'S contains a description. Which expression gives its character count, including any spaces?',
          'A short message may have at most 20 characters. Which value should be compared with the limit?',
          'What does LENGTH(S) return?'],
        ['LEFT(S, 4)',
          'LEFT(S, 4) returns the first four characters of S as a string. This extraction alone does not check that they are digits.',
          'Look at where the required field starts.',
          'A stock code starts with four digits followed by letters. Which expression extracts the four-character prefix?',
          'S holds "BLUE17". Which expression returns "BLUE"?',
          'A year is stored at the beginning of S as "2027-05". Which expression extracts just the year?',
          'The first four characters of S contain a site code, followed by a room number. Which expression extracts the site code?',
          'What does LEFT(S, 4) extract?'],
        ['MID(S, 5, 3)',
          '5 is the starting position and 3 is the number of characters. Counting from 1, MID(S, 5, 3) returns characters 5, 6 and 7.',
          'Identify the starting position, then count how many characters to keep.',
          'A four-character product number is followed by a three-letter supplier code. Which expression extracts the supplier code?',
          'S holds "1234RED9". Using positions starting at 1, which expression returns "RED"?',
          'The required field occupies positions 5 to 7 inclusive, counting from 1. Which expression reads just that field?',
          'S holds "2026JUN". Which expression extracts the three-letter month after the four digits?',
          'What do 5 and 3 mean in MID(S, 5, 3)?']
      ],
      extra: ['Why check that a field contains only digits before converting it to an integer?',
        'A non-digit may cause a conversion error. Check each character is a digit, then convert the field and check the permitted numeric range.']
    },
    {
      name: 'Parameters and return values',
      groupSkills: true,
      concepts: [
        ['BYVAL parameter',
          'A copy of the argument’s value is passed. Changing the local parameter leaves the original variable in the calling module unchanged.',
          'Think about whether edits must stay inside the module.',
          'A procedure needs a local copy of a count to reduce to zero while preserving the caller’s count. Which input is appropriate?',
          'A procedure temporarily edits a number for display. The original number must stay unchanged. Which parameter should it use?',
          'A procedure receives a copy of a score. Its edits disappear when the call ends. What kind of parameter was used?',
          'A procedure needs a price as input but must never alter the original through that parameter. Which passing mode fits?',
          'What happens when a procedure changes a BYVAL parameter?'],
        ['BYREF parameter',
          'A reference to the original variable is passed. Changing the parameter changes the same variable in the calling module.',
          'Look for a change that must survive the procedure call.',
          'A Reset procedure must directly set the caller’s counter to zero. Which parameter should it use?',
          'Swap must exchange the caller’s two values by assigning to its parameters. What kind of parameter is needed?',
          'A procedure adds one to a parameter and the caller sees that change immediately. Which passing mode allows this?',
          'A procedure must update the original balance through its parameter. Which kind of parameter is appropriate?',
          'What happens when a procedure changes a BYREF parameter?'],
        ['Function return value',
          'Declare the return type in the function header. RETURN sends a value of that type to the calling expression.',
          'Find what the caller receives from the whole expression.',
          'In Total ← Price(Item) + Tax, what supplies the number added to Tax?',
          'In IF IsValid(Code) THEN, what Boolean result controls the branch?',
          'In Name ← Uppercase(Text), which result is assigned to Name?',
          'In OUTPUT Area(Width, Height), what does OUTPUT receive from Area?',
          'How does a function supply a result for use in an expression?']
      ],
      extra: ['How can a procedure send a change back without being used in an expression?',
        'Declare the parameter as BYREF and pass a variable. Assigning to that parameter updates the variable in the calling module.']
    },
    {
      name: 'Boolean conditions',
      groupSkills: true,
      concepts: [
        ['AND',
          'AND returns TRUE only if both conditions are TRUE. It returns FALSE in every other case.',
          'Check whether satisfying only one requirement would be enough.',
          'Accept an integer from 1 to 9 inclusive. Which operator completes N >= 1 ___ N <= 9?',
          'Allow a booking only if a seat is free and payment has cleared. Which operator joins the checks?',
          'Keep scanning while the file has data and the target has not been found. Which operator joins these two tests?',
          'A code must be four characters long and contain only digits. Which operator combines the two requirements?',
          'When does AND return TRUE?'],
        ['OR',
          'OR returns TRUE when either or both conditions are TRUE. It returns FALSE only when both are FALSE.',
          'Ask whether a single true condition can trigger the action.',
          'Reject values outside 1 to 9 inclusive. Which operator completes N < 1 ___ N > 9?',
          'The program stops if Cancel is pressed or the timer expires. Either event is enough. Which operator joins the tests?',
          'A discount applies to members, students and people who are both. Which operator combines IsMember and IsStudent?',
          'Retry if the code is too short or contains a forbidden character. Which operator allows either failure to trigger a retry?',
          'When does OR return TRUE?'],
        ['NOT',
          'NOT reverses the truth value of a condition. TRUE becomes FALSE and FALSE becomes TRUE.',
          'Count how many Boolean values the operator needs.',
          'Display a warning when Valid is FALSE. Which operator completes IF ___ Valid THEN?',
          'A loop should continue until Found becomes TRUE. Which operator completes WHILE ___ Found?',
          'A button is enabled exactly when Locked is FALSE. Which operator completes Enabled ← ___ Locked?',
          'EOF(File) returns TRUE when no more data remains. Which operator makes that expression TRUE while data remains?',
          'What does NOT do to a Boolean expression?']
      ],
      extra: ['Why does N >= 1 OR N <= 9 accept every integer? Correct the test to accept only 1 to 9 inclusive.',
        'Every integer satisfies at least one of the two comparisons. To accept only integers from 1 to 9 inclusive, use N >= 1 AND N <= 9.']
    }
  ],
  12: [
    {
      name: 'Design documents',
      concepts: [
        ['Structure chart',
          'A structure chart shows the hierarchy of modules, which modules are called and the direction in which parameters and results are passed.',
          'Look for relationships between modules.',
          'A developer needs to see which modules are called by Main and what passes between them. Which design document helps?',
          'A designer draws a parent module above its three child modules. What kind of diagram is being made?',
          'A reviewer wants to check the direction of data passed between a caller and a submodule. Which diagram should they inspect?',
          'A team wants one diagram showing a module hierarchy and repeated calls to a child module. What should it draw?'],
        ['Identifier table',
          'An identifier table records the name, data type and purpose of each identifier. It may also show scope, array size or the value of a constant.',
          'Decide whether the reader is looking up the meaning of a name.',
          'A new programmer needs the data type and purpose of TotalDue. Which design document lists these together?',
          'A team records that Attempts is an integer used to count unsuccessful entries. Which table documents this choice?',
          'A reviewer wants to check that every variable has a meaningful name and a suitable type. Which document should they use?',
          'A document has columns for variable name, data type and purpose. Which design document is it?'],
        ['Pseudocode',
          'Pseudocode expresses an algorithm as structured, language-independent instructions using sequence, selection and iteration.',
          'Look for the order of operations inside one module.',
          'A designer wants to specify exactly when a loop stops using language-independent instructions. Which format suits this?',
          'A module design includes IF, THEN, ELSE and ENDIF to describe its decisions. Which format is being used?',
          'A team writes the ordered steps for calculating a fare before choosing a programming language. Which format should it use?',
          'A reviewer needs to check the sequence of assignments and comparisons inside a sorting routine. Which design document gives that detail?']
      ],
      extra: ['What does a curved repetition arrow on a structure chart indicate?',
        'It shows iteration. The calling module repeatedly executes the module calls covered by the arrow.']
    },
    {
      name: 'Testing a module',
      concepts: [
        ['Test stub',
          'A test stub is a temporary dummy module that replaces a called module. It returns a known value or outputs a message to show that it was called.',
          'Check whether a missing component must be replaced.',
          'The delivery function is unfinished. A temporary version always returns a fee of 5 to test the checkout. What is this replacement?',
          'A login module cannot yet call the real account service. A temporary function always returns TRUE. What has been added?',
          'A missing procedure is replaced by one that displays the received arguments so the caller can be checked. What is the replacement?',
          'A game is tested using a substitute dice function that always returns 4. What is this temporary function called?'],
        ['Black-box testing',
          'Design test inputs and expected outputs from the specification without examining the code. Compare actual outputs with expected outputs.',
          'Identify the source used to choose the test cases.',
          'A tester only sees a form and its requirements. They compare the actual response with the specified response. Which method is used?',
          'Without seeing the code, a tester tries valid and invalid passwords against the stated rules. Which approach is this?',
          'Test cases are chosen solely from the published input limits and required outputs. Which method is this?',
          'A tester checks a calculator using its user guide without looking at any program statements. Which approach is being used?'],
        ['White-box testing',
          'Examine the program code and select test data to exercise each path, including both outcomes of decisions. Compare actual results with expected results.',
          'Find out whether the tester inspected the internal logic.',
          'A tester reads the source and chooses inputs that execute both branches of an IF. Which method is this?',
          'The program code is inspected to find a loop path that earlier tests missed. Which approach is being used?',
          'A developer looks at each condition in the code and designs tests to exercise it. What kind of testing is this?',
          'Test data are chosen after reviewing which program statements have never run. Which method uses that information?']
      ],
      extra: ['How can a test stub help locate a fault?',
        'Replace the called module with a stub that returns a known value. If the output is still wrong, check how the calling module uses that value.']
    },
    {
      name: 'Test data',
      concepts: [
        ['Normal data',
          'A typical valid value within the permitted range. The program should accept it and produce the expected result.',
          'Look for a value that stays clear of both endpoints.',
          'An integer from 1 to 9 is accepted. Which category describes the test input 5?',
          'Valid lengths are 4 to 8 characters inclusive. How would you classify a six-character input?',
          'A booking allows 2 to 6 seats inclusive. What kind of test uses 4 seats?',
          'An integer score may range from 0 to 10 inclusive. Which category describes the test value 7?',
          'What are normal test data and what outcome is expected?'],
        ['Boundary (extreme) data',
          'Use the smallest and largest permitted values. Both are valid and should be accepted when the limits are inclusive. To test rejection, also try a value just outside each limit.',
          'Read whether the endpoints are included.',
          'The permitted integer range is 2 to 8 inclusive. Which category describes the test input 2?',
          'A code may contain between 3 and 6 letters inclusive. What kind of test uses exactly 6 letters?',
          'A player can choose 1 to 4 rounds inclusive. What category describes a choice of 4 rounds?',
          'A score from 0 to 5 inclusive is valid. Which kind of test uses a score of 0?',
          'Which boundary values should be accepted for an inclusive range?'],
        ['Abnormal value',
          'Abnormal data fall outside the permitted range or break a validation rule. The program should reject them or report an error.',
          'Check whether the input satisfies every rule.',
          'The allowed integer range is 1 to 9 inclusive. Which category describes a test with 12?',
          'A booking accepts 2 to 6 seats inclusive. What category describes a request for zero seats?',
          'A valid code contains only digits. How would you classify the input "7A2"?',
          'A rating must be a whole number from 1 to 5 inclusive. What kind of input is 2.5?',
          'What are abnormal test data and what outcome is expected?']
      ],
      extra: ['Which integer values test both sides of an inclusive upper limit of 10?',
        '10 is a valid boundary value and should be accepted. 11 is abnormal and should be rejected.']
    },
    {
      name: 'Debugging a loop',
      groupSkills: true,
      concepts: [
        ['Before the loop',
          'Set a breakpoint at the first WHILE condition and watch the initial values before the condition is evaluated. This point is reached even if the body is skipped.',
          'Decide whether any loop test or update should have happened yet.',
          'A WHILE loop never starts. Where should you pause to inspect Ready just before the first condition test?',
          'Total should start at zero. Where should you set a breakpoint to check the initial assignment before any loop test?',
          'An input is read before a loop. Where should you pause to check that first input before the loop condition is evaluated?',
          'A counter starts at 1. Where should you pause to confirm its starting value before the first loop condition is checked?',
          'Where can you inspect initial values even when a WHILE loop never runs?'],
        ['Inside the loop',
          'Set a breakpoint on the update inside the loop. Single-step through that statement, then inspect the new value in the watch window. Repeat for each update.',
          'Check whether the same line must be reached on each pass.',
          'Each pass through a loop adds one price to Total. Where should the breakpoint go to check each update?',
          'A search skips an item. Where should you pause to see Index each time an item is compared?',
          'A running count first goes wrong on an unknown pass. Where should you pause to check every update?',
          'A file loop reads a new line on each pass. Where should you pause to inspect each line immediately after it is read?',
          'Where should a breakpoint go to inspect a variable on every pass?'],
        ['After the loop',
          'Set a breakpoint on the first statement after ENDWHILE. Inspect the result before any later statement changes it.',
          'Decide whether all passes must already be complete.',
          'A total is printed once when the loop finishes. Where should you pause to inspect the final total just before printing?',
          'A search may run zero times. Where should you pause once to inspect Found after the search has finished?',
          'The statement immediately following a loop resets Count. Where should a breakpoint stop just before that reset?',
          'A loop builds a complete string. Where should you pause once to check the result after the final condition test?',
          'Where should a breakpoint go to check a final result once, even after zero iterations?']
      ],
      extra: ['How can you find the first update that makes a running total incorrect?',
        'Set a breakpoint on the update. Watch the total, execute the assignment by single stepping and compare the new total with the expected value on each iteration.']
    }
  ]
};
