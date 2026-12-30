'use strict';

// Keep both banks in their published order. A link carries a bank number,
// skill, variant and hint choice. It never carries sender or answer data.
window.PeerQuestion = (() => {
  const site = 'https://haoni0818.github.io/cs-learning-platform/';
  const prefix = '#challenge/';
  const approach = [
    // Number systems
    'A kB holds 1,000 bytes. A KiB holds 1,024. How many extra bytes does each block contribute?',
    'Divide by two repeatedly. Read the remainders backwards and pad on the left to eight bits.',
    'Read each half of the byte using the weights 8, 4, 2, 1. After 9, the hex digits continue with A.',
    'Write 8, 4, 2, 1 above each half of the byte. Fit one decimal digit in each half.',
    // Signed integers
    'Ignore the minus sign and subtract the positive number from 255. Write the result in eight bits.',
    'Start with the positive byte. From the right, copy up to and including the first 1. Flip all bits to its left.',
    'Read the byte as unsigned first. A leading 1 here means you then subtract 256.',
    'Add the two values. How far short of 256 is the sum? Give that distance a minus sign.',
    // Character encoding
    'Capital A has code 65. Add the number of steps from A to the target letter, then convert to seven bits.',
    'Subtract 96 from the code to find the position in the alphabet. Count the first letter as 1.',
    'Allow one byte per character first. Add two more bytes for each Chinese character in this label.',
    'Multiply the number of codes by seven bits. Divide by eight and round up to a whole byte.',
    // Images
    'Find the smallest power of two that covers all the colours. Its exponent gives the bit depth.',
    'Each circle needs three numbers and one RGB fill. Multiply their combined size by the circle count, then add the header.',
    'Find width × height × bits per pixel. Divide by eight before adding the header bytes.',
    'Subtract the header in bytes. Multiply the remaining bytes by eight, then divide by the number of pixels.',
    // Sound sampling
    'Each binary pattern represents one level. Count all possible patterns, including all zeros.',
    'Use just the left channel. Multiply the rate in kHz by the time in ms. The factors of 1,000 cancel.',
    'Multiply the rate in kHz by the time in ms, two channels and the bits per sample. Convert the total bits to bytes.',
    'Multiply the size in kB by eight. Divide by the bits per sample and then by the rate in kHz.',
    // Data compression
    'Count colour changes and add one for the opening run. Allow two bytes per run.',
    'Divide the number of pixels by the maximum count per byte and round up to a whole byte.',
    'Each occurrence saves the word length minus one byte. Subtract the cost of storing the word and code once.',
    'Find the percentage left after compression, then subtract it from 100%.',
  ];

  // One alternative strategy for all four scenarios in each network skill.
  // All choice banks share the same link format and reserve a fourth ID.
  const choiceHints = [
    [
      'Draw the area served by the network in question. Where are its outer limits?',
      'List what each person needs to do. Which shared resource could handle that job?',
      'Follow the connection from the device to the provider. What has to work beyond the local network?',
    ],
    [
      'Draw an arrow for the request. What role does each end play in this exchange?',
      'Imagine unplugging one peer. Which files and permissions would still be available elsewhere?',
      'Follow one calculation. Which processor does the work, and what crosses the network?',
    ],
    [
      'Sketch the cable and both ends. What happens to the signal along the way?',
      'Draw one line per cable. Trace a route between working devices after the fault.',
      'List each pair of neighbours once. Does the question concern one device or the whole network?',
    ],
    [
      'Follow a frame in and out. What can a device learn by reading its addresses?',
      'Draw the first link. What needs to be present at each end?',
      'Mark the final destination and the next stop. Which part of the journey matters here?',
    ],
    [
      'Follow a signal from port to port. What conditions does the cable have to handle?',
      'Picture the radio link. What changes as devices move or more users join?',
      'Sketch the route taken by a signal. Consider the distance and time involved.',
    ],
    [
      'Mark the moment a station starts sending. What matters just before and just after that moment?',
      'Trace the signals as they travel. Could they meet on the same channel?',
      'Draw a timeline for each sender from the failed transmission to the next attempt.',
    ],
    [
      'Distinguish the digits used for display from the bits each group represents.',
      'Where can the address be used? How is it assigned? Consider these separately.',
      'Mark the bits shared by devices on the same subnet. Which bits are left?',
    ],
    [
      'Who can use the infrastructure, and who can open or edit a file on it?',
      'List the resources needed and how long each is used. Where is the limit?',
      'Which copy would still be usable after the problem? Check where and when it was saved.',
    ],
    [
      'Trace the request from application to server. What does the underlying network provide?',
      'Put the steps in order from choosing a site to requesting one page on it.',
      'Sketch two timelines for data arriving and playback. What has reached the player so far?',
    ],
  ];

  // G12 skills mix notation, code, calculations and short case studies.
  // Keep an alternative hint for each item in the published variant order.
  const paperHints = {
    60: [
      'Try assigning a fourth state. Which type could reject it solely because it is missing from the list?',
      'Look at the finishing time and the name. Can one structure give both parts names and their own types?',
      'Imagine checking whether the pass opens a particular room. Should it matter how often the room was added?',
      'If the next task changes, the list should still refer to that same task without copying its data.',
    ],
    61: [
      'Would a scan with a low ticket number have to be inserted before earlier scans?',
      'An index can change the way you find a record without moving that record on disk.',
      'Group each key into whole tens. Which one has the same amount left over as the stored key?',
      'Draw the slots in a circle and cross out the occupied ones. Follow the rule for passing the last slot.',
    ],
    62: [
      'The first two fractional positions have weights of one half and one quarter. Apply the power of two afterwards.',
      'Try doubling the mantissa. What must happen to the power of two to keep the product unchanged?',
      'Consider two nearby readings and then two readings far apart. Which field helps with each comparison?',
      'Is the result too close to zero to represent, or too large in magnitude?',
    ],
    64: [
      'If the phone is switched off, the laptop should still be able to retrieve the read status from the server.',
      'Sketch the journey from sender to inbox. This step happens before the recipient opens a mail app.',
      'The client can issue a directory command while using another connection for the contents of a file.',
      'Imagine a player who has received just one piece. Can that player already help someone else download it?',
    ],
    65: [
      'The machine already has the data. Which level knows which local process should receive it?',
      'Consider what the router needs to read to decide where a packet goes beyond its current network.',
      'Which level works directly with the local hardware and its frame format?',
      'Picture a web request inside a TCP segment, inside an IP packet, inside a frame. Start at the centre.',
    ],
    66: [
      'The callers stay connected while neither speaks. Does silence end the call?',
      'Imagine only one meter is active. How much of the shared route could it use?',
      'The packets share a destination. What tells the receiver which part of the message belongs first?',
      'Should later packets depend on the old route if the router can now reach the destination another way?',
    ],
    68: [
      'Identify where the counter must be when the processor adds one, then where it must be after the update.',
      'Count how often the loop would need to fetch the counter if it lived only in main memory.',
      'Draw three instruction timelines. Look for overlap rather than a change in the length of each stage.',
      'After the interrupt, what values must be in the registers for the next instruction to work correctly?',
    ],
    69: [
      'Are the processing units choosing their own operations or all responding to the same command?',
      'Write one line for each processor. See whether both its instructions and its data can vary independently.',
      'Which parts of a computer can be presented separately to each guest while sharing the same machine?',
      'Adding limits together is useful only if the host can supply that much memory at once.',
    ],
    70: [
      'The low bit gives the sum. The next bit gives the carry to the next column.',
      'Use the row for two high inputs in the JK table, then apply it once to the initial stored value.',
      'Move the negation inside the brackets. What must happen to the operation joining the two terms?',
      'If B switches from zero to one, does the output differ between the two cells?',
    ],
    72: [
      'The disk has done its job. Is the CPU available to this process yet?',
      'Write B then C in a line. Where does a job go once its current turn ends?',
      'If the new job ran now, would it finish sooner than the job already using the CPU?',
      'List the waiting jobs by length. Which one can be done soonest?',
    ],
    73: [
      'Imagine the stack growing while the code stays the same size. Which method can give each its own region?',
      'The next attempt to read the page must find its new position in RAM. What information must be updated?',
      'Put the three times on a time axis ending at now. Which event is furthest in the past?',
      'Trace a page from disk to RAM and back again. How much useful work happens between these transfers?',
    ],
    74: [
      'The compiler has identified the pieces of the expression. Has it checked their arrangement yet?',
      'Replace each bracketed name with a single character of the required kind, then read from left to right.',
      'The first value pushed becomes the left operand of the subtraction. Use its result in the multiplication.',
      'Compare the instructions needed for the original calculation with those needed to use its known result.',
    ],
    76: [
      'Pick the recipient first. Which part of its key pair is the sender allowed to obtain?',
      'Could the player use its decryption key to encrypt a new recording with that same method?',
      'Follow the message from its readable form through encryption. Which term names the data now in transit?',
      'What could the laboratories use afterwards as input to the same symmetric encryption method?',
    ],
    77: [
      'Readers need to check the timetable without being able to sign a timetable on behalf of the publisher.',
      'Imagine the council signed a notice containing a typo. Would this make its signature invalid?',
      'Think of the evidence a website operator can supply about its right to use a particular name.',
      'Which part of the key pair can a visitor receive and use to check the identity of the site?',
    ],
    78: [
      'Trace the booking from the app to the server. Separate the journey from what the server does on arrival.',
      'The certificate could be valid for a different shop. Which two names must match in this connection?',
      'The initial exchange gives the two ends key material for the session. How is it used for page data?',
      'Would a perfect copy of an inaccurate measurement make that measurement accurate?',
    ],
    80: [
      'Think of the units you want for the final total. Which edge value uses those units?',
      'Choose the node with the lowest known cost.',
      'Walk to A and then to B. Does the whole walk cost less than the initial value at B?',
      'Think of the whole cost. Include the estimated cost still to go.',
    ],
    81: [
      'Can the training program check a prediction for each fruit against an expert answer?',
      'The app has descriptions of songs but no list of correct groups. What can it discover by comparing tracks?',
      'A long route and a short one both reach the exit. How does the penalty help the robot choose between them?',
      'Would a set of fixed labels give the shop a travel time in minutes for each trip?',
    ],
    82: [
      'Each input has its own multiplier. Work out both contributions before combining them.',
      'Imagine keeping the same photos and pixels but removing the middle layers. What happens to depth?',
      'Which values can the training process change to reduce the difference between prediction and target?',
      'Imagine using the camera far from its training data. What can the learned weights already do?',
    ],
    84: [
      'Place the supplied colour and size under their parameter names. Which position is already occupied by the new object?',
      'Which side of an assignment would still exist on this object after the method has finished?',
      'Sketch a separate box for each lamp and record its own level in that box.',
      'Draw an arrow from each variable to its object. Does the assignment create another robot?',
    ],
    85: [
      'Imagine adding a number to the result of calling the getter. What must cross the method boundary?',
      'Read the expression from left to right. At what point should the function object become a number?',
      'Consider a subclass that defines a private field with the same spelling. How could the two fields coexist?',
      'Imagine removing the print call. Would the method supply a different value to its caller?',
    ],
    86: [
      'Trace a value far above the upper limit. Could the lower comparison alone let it through?',
      'Keep separate columns for the requested seat, the success flag and the seat that survives each step.',
      'Assume the validity check fails. Which options already changed the stored speed before that point?',
      'Underline each comparison symbol. Which boundary is missing its equality case?',
    ],
    88: [
      'Imagine swapping both arguments for another person and instrument. Which part of the fact stays fixed?',
      'Cover the relation name and give each comma-separated term a box of its own.',
      'Substitute the specific starting point and destination into the pattern without leaving any unknowns.',
      'Keep the requested colour fixed. Which position in the parentheses would change for another person?',
    ],
    89: [
      'A fact can stand alone. Which statement needs the knowledge base to establish something else first?',
      'Try marking the end of each statement. Does the conjunction create a new statement of its own?',
      'Split the rule at IF. Which side names the relationship being defined?',
      'Suppose the venue is free on Monday and the musicians on Tuesday. Which condition would reject that pairing?',
    ],
    90: [
      'Start with a completed fact for a particular person. Which term would you replace to search for other people?',
      'Scan once in the given order. Skip a fact only if its direction does not match.',
      'Make two lists, one for each predicate in the body. Which names appear in both?',
      'Try writing the first argument of each fact into both gaps in the goal. Does the resulting pair match?',
    ],
    92: [
      'Look at the instruction itself. Would changing the contents of memory affect a literal load?',
      'Follow the instruction to the cell it names. Does it tell you to treat the result as another address?',
      'Separate the base address and the offset. Which two values form the effective address?',
      'Imagine the loop moving to another row without rewriting the instruction. Which operation can follow that movement?',
    ],
    93: [
      'Number the table positions from zero and move your finger as each index instruction executes.',
      'Make two columns for the register and the equality result. Which column changes during the test?',
      'Draw a box for the accumulator and a separate box for memory. A later arithmetic operation changes which box?',
      'Before the last addition, read the memory cell again. Is its content still the starting value?',
    ],
    94: [
      'Trace the next instruction after the conditional jump, then stop as soon as execution reaches an END.',
      'Test the same instruction with a nonzero accumulator. Would it still transfer control to the label?',
      'If you reload the original memory location later, it must contain the new value. Which action makes that happen?',
      'Make a tally whenever execution enters the loop body. Include the pass that triggers the exit.',
    ],
  };

  function numberHint(skill,index) {
    if(skill===0&&index>=9)return 'Try a size in KiB and multiply by 1024. Does it give the byte count in the question?';
    if(index<16)return approach[skill];
    const first=window.GuestRecall?.operationGroup?window.GuestRecall.operationGroup(skill,index)===1:index%8<4;
    if(skill===14)return first?
      'Find the bits in one row of 8 pixels, then multiply by the number of rows. Keep the answer in bits.':
      'A row has 8 pixels. At 1 bit per pixel that is 1 byte per row. Scale up for the colour depth and the number of rows.';
    if(skill===1)return 'Divide by two repeatedly. Read the remainders backwards and pad on the left to 12 bits.';
    if(skill===2)return 'Split the 12 bits into three groups of four. Use the weights 8, 4, 2, 1 for each hexadecimal digit.';
    if(skill===3)return first?
      'Read the 12 bits in groups of four. Each group gives one denary digit, including zero.':
      'Draw three groups of four boxes for the 12 bits. Fill one group per decimal digit, including zero.';
    if(skill===5)return 'Start with the positive value in 12 bits. From the right, copy through the first 1 and flip every bit to its left.';
    if(skill===6)return first?
      'The leading 0 in this 12-bit integer contributes nothing. Add the positive weights of the set bits.':
      'Read the 12 bits as unsigned first. The leading 1 means you then subtract 4096.';
  }
  const valid = (n,limit) => Number.isInteger(n) && n>=0 && n<limit;
  const text = value => typeof value==='string' && value.trim().length>0;
  const size = skill => window.GuestRecall?.size?.(skill) ??
    (skill>=24 ? (window.GuestNetworks?.variantCount?.(skill)??4) : ({0:17,1:24,2:24,3:32,5:24,6:32,14:32,16:9}[skill]??16));
  const allowed = (skill,index,style) =>
    valid(skill,window.G11Extension?4*(6+window.GuestNetworks.topics.length):144) && valid(index,size(skill)) && valid(style,skill>=96?1:2) &&
    (skill<24 || window.GuestNetworks?.skills?.includes(skill));

  function choice(item) {
    const {options,key,answer}=item;
    return item.format==='choice' && Array.isArray(options) && options.length===3 &&
      [...options].every(text) && new Set(options).size===3 && valid(key,3) && options[key]===answer;
  }

  function get(topics,skill,index,style) {
    if (!allowed(skill,index,style)) return null;
    const unit = topics?.[Math.floor(skill/4)]?.skills?.[skill%4];
    const item = unit?.items?.[index];
    if (!item || ![unit.name,item.prompt,item.hint,item.answer,item.explanation].every(text)) return null;
    if (skill>=24 ? !choice(item) : item.format==='choice') return null;
    const alternative = skill<24 ? numberHint(skill,index) : skill<60 ?
      item.challengeHint??choiceHints[Math.floor(skill/4)-6][skill%4] : paperHints[skill]?.[index]??item.challengeHint;
    if(style===1&&!text(alternative))return null;
    return {skill,index,style,name:unit.name,item,hint:style===0 ? item.hint : alternative};
  }

  function options(topics,skill,exclude) {
    const source = get(topics,skill,exclude,0);
    if (!source) return [];
    const choices = [];
    for (let i=0; i<size(skill); i++) {
      // A peer retry should still ask for the original operation and unit.
      if(window.GuestRecall?.sameOperation?.(skill,exclude,i)===false)continue;
      const next = get(topics,skill,i,0);
      if (next && next.item.prompt!==source.item.prompt) choices.push(i);
    }
    return choices;
  }

  function url(challenge) {
    if (!challenge) return null;
    const {skill,index,style} = challenge;
    if (!allowed(skill,index,style)) return null;
    return site+prefix+(skill<24?'1/':skill<96?'2/':skill<120?'3/':'4/')+skill+'/'+index+'/'+style;
  }

  function parse(topics,hash) {
    if (typeof hash!=='string' || !hash.startsWith(prefix)) return null;
    const parts = /^[1-4]\/([0-9]{1,3})\/([0-9]{1,2})\/([01])$/.exec(hash.slice(prefix.length));
    if (!parts) return null;
    const question = get(topics,Number(parts[1]),Number(parts[2]),Number(parts[3]));
    // The generated URL also pins each skill to its own bank prefix.
    return question && site+hash===url(question) ? question : null;
  }

  return Object.freeze({options,get,url,parse});
})();
