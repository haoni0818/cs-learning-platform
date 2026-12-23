'use strict';

// Each blank has a narrow, stated format. Compare only the expected tokens
// or printed output. No part of a learner's answer is executed.
window.G12RecallOOP=(()=>{
  const result=(ok,message)=>({ok,message});
  function example(item,accept,feedback=[]){
    const check=raw=>{
      if(typeof raw!=='string'||raw.length>160||/[\r\n]/.test(raw)||!raw.trim())
        return result(false,'Enter one short line.');
      const line=raw.trim().replace(/[ \t]+/g,' ');
      if(/[<>] =/.test(line))return result(false,'Keep both characters of each comparison operator together.');
      // Leave spaces inside identifiers and multi-character operators intact.
      const text=line.replace(/ *(<=|>=|==|=|\.|-) */g,'$1');
      if(accept(text))return result(true,item.explain);
      const match=feedback.find(([pattern])=>pattern.test(text));
      return result(false,match?match[1]:item.hint);
    };
    return Object.freeze({...item,check});
  }
  const assignment=[
    [/==/,'A double equals sign compares values. Use one equals sign to store a value.'],
    [/^__/,'A name on its own is local to the method. Attach the field to the current object.'],
    [/^self\._?[^_]/,'Use exactly two leading underscores on the private field.']
  ];
  const returning=[
    [/^print\b/,'Printing displays the value. Use return to send it back to the caller.'],
    [/^self\./,'Start the line with the Python keyword that sends a value back.'],
    [/^return[ (]+__/,'The value belongs to this object. Qualify the field with self.']
  ];
  const statement=line=>line.replace(/ *;$/,'');
  // Strip a pair only if it surrounds the whole expression. In (a)and(b)
  // the first closing parenthesis belongs to the first comparison alone.
  function ungroup(text){
    text=text.trim();
    while(text.startsWith('(')&&text.endsWith(')')){
      let depth=0;
      for(let i=0;i<text.length;i++){
        if(text[i]==='(')depth++;
        else if(text[i]===')'&&--depth===0&&i<text.length-1)return text;
      }
      if(depth!==0)return text;
      text=text.slice(1,-1).trim();
    }
    return text;
  }
  function range(text){
    const halves=ungroup(text).split(/\band\b/).map(part=>
      ungroup(part).split(/(<=|>=)/).map(ungroup).join(''));
    if(halves.length===1)return halves[0]==='0<=level<=self.__limit'||halves[0]==='self.__limit>=level>=0';
    return halves.length===2&&halves.some(s=>s==='0<=level'||s==='level>=0')&&
      halves.some(s=>s==='level<=self.__limit'||s==='self.__limit>=level');
  }
  const book=[
    example({
      title:'Set the starting gear',
      prompt:'Replace ___ with one assignment that stores gear in the private field __gear of this bike.',
      code:'class Bike:\n    def __init__(self, gear):\n        ___',
      placeholder:'One Python assignment',
      answer:'self.__gear = gear',
      hint:'Put the field on the left and the constructor parameter on the right.',
      explain:'Each call to Bike creates a new object. Assigning to self.__gear gives that bike its own gear.'
    },s=>/^self\.__gear=(?:gear|\( *gear *\))$/.test(statement(s)),[
      ...assignment,
      [/^gear=self\./,'The field is the destination. Swap the two sides of the assignment.'],
      [/^Bike\./,'A field on Bike would be shared by every bike. Use the current instance.']
    ]),
    example({
      title:'Read the duration',
      prompt:'The seconds parameter is an integer. Complete duration with one return statement that returns the stored field directly, without conversion.',
      code:'class Clip:\n    def __init__(self, seconds):\n        self.__seconds = seconds\n\n    def duration(self):\n        ___',
      placeholder:'One return statement',
      answer:'return self.__seconds',
      hint:'Read the private field set by the constructor through self.',
      explain:'The parameter seconds exists inside __init__. Another method can retrieve the stored integer through self.'
    },s=>/^return(?: self\.__seconds| ?\( *self\.__seconds *\))$/.test(statement(s)),[
      ...returning,
      [/\bint\b/,'The constructor already stores an integer. Return the field directly.'],
      [/\bstr\b/,'The stored value is already an integer. Converting it to text changes its type.'],
      [/^return seconds$/,'The constructor parameter is out of scope inside duration. Read the field instead.']
    ]),
    example({
      title:'Trace two tickets',
      prompt:'What does the last line print? Enter the two numbers in order, separated by a space.',
      code:'class Ticket:\n    def __init__(self, row):\n        self.__row = row\n\n    def row(self):\n        return self.__row\n\na = Ticket(4)\nb = Ticket(9)\nprint(b.row(), a.row())',
      placeholder:'Two numbers',
      answer:'9 4',
      hint:'Track the row on each ticket separately, then read the print call from left to right.',
      explain:'The call reads b first, then a. The second constructor call leaves the first ticket’s row unchanged.'
    },s=>s==='9 4',[
      [/^4 9$/,'Look at which ticket the print call reads first.'],
      [/^(4 4|9 9)$/,'Each instance has its own __row. One ticket cannot overwrite the other here.']
    ]),
    example({
      title:'Build a race label',
      prompt:'The name is text and the bib number is an integer. Fill ___ with one call to str to complete the label.',
      code:"class Runner:\n    def __init__(self, name, bib):\n        self.__name = name\n        self.__bib = bib\n\n    def label(self):\n        text = self.__name + ' #'\n        return text + ___",
      placeholder:'A Python expression',
      answer:'str(self.__bib)',
      hint:'Pass the stored bib number as the argument to str.',
      explain:'The label joins strings. Convert the number when building the label so the stored bib stays an integer.'
    },s=>/^str ?\( *self\.__bib *\)$/.test(s),[
      [/^self\.__bib$/,'Python cannot join a string and an integer with +. Convert the number to text.'],
      [/^str ?\( *bib *\)$/,'The label method needs the bib stored on the runner. The parameter bib is local to the constructor.']
    ])
  ];
  const log=[
    example({
      title:'Start with an empty cart',
      prompt:'Replace ___ with one assignment. Each new cart starts with zero items in its private field __count, whatever its capacity.',
      code:'class Cart:\n    def __init__(self, capacity):\n        self.__capacity = capacity\n        ___',
      placeholder:'One Python assignment',
      answer:'self.__count = 0',
      hint:'Initialise the item count on this cart with the integer zero.',
      explain:'Capacity is the upper limit. The current count starts at zero and can change as items are added.'
    },s=>/^self\.__count=(?:0|\( *0 *\))$/.test(statement(s)),[
      ...assignment,
      [/capacity$/,'A new cart is empty. Its capacity tells you how much it can hold.'],
      [/[\'"]0[\'"]$/,'Use an integer so later methods can add to the count.']
    ]),
    example({
      title:'Allow both endpoints',
      prompt:'A speaker accepts any integer level from 0 through self.__limit, inclusive. Fill ___ with the condition using <= or >=. Omit if and the colon.',
      code:'def set_level(self, level):\n    if ___:\n        self.__level = level\n        return True\n    return False',
      placeholder:'A Python condition',
      answer:'0 <= level <= self.__limit',
      hint:'Compare level with both 0 and self.__limit. Both comparisons must hold.',
      explain:'Equality at either boundary is valid. Test the proposed level before changing the saved setting.'
    },range,[
      [/^if\b|:$/,'Enter just the condition. The if and colon are already in the code.'],
      [/\bor\b/,'Try a negative level. It passes the upper test, so both checks must be required.'],
      [/[<>](?!=)/,'A strict comparison rejects a boundary. Test zero and the limit itself.'],
      [/self\.__level/,'Check the incoming level. The field still holds the old setting.']
    ]),
    example({
      title:'Reject an invalid score',
      prompt:'What does the last line print? Enter a Python Boolean and a number separated by a space.',
      code:'class Score:\n    def __init__(self):\n        self.value = 0\n\n    def set(self, n):\n        if n < 0 or n > 5:\n            return False\n        self.value = n\n        return True\n\ns = Score()\ns.set(4)\nprint(s.set(7), s.value)',
      placeholder:'Boolean then number',
      answer:'False 4',
      hint:'Follow the call with 7 until it returns. Does it ever reach the assignment?',
      explain:'The first call stores 4. The next call exits with False before it can change that value.'
    },s=>s==='False 4',[
      [/^True\b/,'The second call requests 7. Check the upper limit before deciding what it returns.'],
      [/^False 0$/,'The constructor runs only once. Rejection leaves the most recent valid score in place.'],
      [/^False 7$/,'The return exits the method before the assignment can run.'],
      [/^false 4$/i,'Use the same capitalisation that Python displays for a Boolean.']
    ]),
    example({
      title:'Count free seats',
      prompt:'Complete free with one return statement using subtraction. The number of occupied seats can change between calls.',
      code:'class Coach:\n    def __init__(self, seats):\n        self.__seats = seats\n        self.__taken = 0\n\n    def free(self):\n        ___',
      placeholder:'One return statement',
      answer:'return self.__seats - self.__taken',
      hint:'Read both fields on the current coach. Subtract occupied seats from total seats.',
      explain:'Computing the difference inside free uses the latest count of occupied seats on every call.'
    },s=>/^return(?: self\.__seats-self\.__taken| ?\( *self\.__seats-self\.__taken *\))$/.test(statement(s)),[
      ...returning,
      [/__taken-self\.__seats/,'Try 10 seats with 3 taken. Which value should come first to give 7 free seats?'],
      [/^return self\.__seats$/,'The coach may already have passengers. Include the current occupied count.']
    ])
  ];
  return Object.freeze({book:Object.freeze(book),log:Object.freeze(log)});
})();
