'use strict';

// One line per response. Keep case significant for constants and variables.
// Read only the small predicate forms shown in these examples.
window.G12RecallLogic=(()=>{
  const yes=message=>({ok:true,message});
  const retry=message=>({ok:false,message});
  const variable=word=>/^[A-Z]/.test(word);
  // A group may enclose the whole conjunction or either individual test.
  // Never strip the two different pairs in "(a(X)) AND (b(X))" as one.
  function ungroup(text){
    text=text.trim();
    while(text.startsWith('(')&&text.endsWith(')')){
      let depth=0;
      for(let i=0;i<text.length;i++){
        if(text[i]==='(')depth++;
        if(text[i]===')'&&--depth===0&&i<text.length-1)return text;
      }
      if(depth!==0)return text;
      text=text.slice(1,-1).trim();
    }
    return text;
  }
  function atom(text){
    const match=/^([a-z]\w*)\s*\(\s*([a-zA-Z]\w*)\s*(?:,\s*([a-zA-Z]\w*)\s*)?\)$/.exec(text.trim());
    return match&&{name:match[1],first:match[2],second:match[3]};
  }
  function pack(items){
    return Object.freeze(items.map(({check,...item})=>Object.freeze({...item,check(raw){
      if(typeof raw!=='string'||raw.length>160||/[\r\n\0\u2028\u2029]/.test(raw)||!raw.trim())
        return retry('Enter one line of up to 160 characters.');
      return check(raw.trim().replace(/\.$/,'').trimEnd());
    }})));
  }

  const clauses=pack([
    {
      title:'Count the clauses',
      prompt:'How many clauses are in this weather program? Give one number.',
      code:'rain(hill).\nrain(lake).\nroof(hill).\nshelter(X) IF rain(X)\n  AND roof(X).',
      placeholder:'Number of clauses',
      answer:'4',
      hint:'Follow each statement to its full stop, even if it wraps onto another line.',
      explain:'Each of the three facts counts once. The entire shelter rule adds one clause, including both conditions.',
      check(text){
        if(/^(?:0*4|four)(?:\s+clauses)?$/i.test(text))return yes('Three facts and one rule make four clauses.');
        if(/^(?:0*3|three)\b/i.test(text))return retry('Count the rule as well as the facts.');
        if(/^(?:0*5|five)\b/i.test(text))return retry('The line starting with AND continues the previous line.');
        return retry('Count each fact and each complete rule once.');
      }
    },
    {
      title:'Spot the rule',
      prompt:'Which numbered line is a rule? Give its line number.',
      code:'1  paid(team7).\n2  enters(T) IF paid(T).\n3  paid(team8).',
      placeholder:'Line number',
      answer:'2',
      hint:'A rule states when its conclusion follows. A fact can stand on its own.',
      explain:'The condition paid(T) must hold for enters(T) to follow. Lines 1 and 3 state facts about particular teams.',
      check(text){
        if(/^(?:line\s*)?(?:0*2|two)$/i.test(text))return yes('Line 2 gives a condition for entry.');
        return retry('Find the line where IF introduces a condition.');
      }
    },
    {
      title:'Name the predicate',
      prompt:'Give the predicate name and arity (number of arguments) in the form name/number.',
      code:'route(tram, park, rink).',
      placeholder:'name/number',
      answer:'route/3',
      hint:'Look before the opening parenthesis for the name. Count the values inside it.',
      explain:'route has three arguments. The two commas separate the vehicle, start and destination.',
      check(text){
        const m=/^([a-zA-Z]\w*)(?:\s*[/,]\s*|\s+)(\d+)(?:\s+arguments?)?$/.exec(text);
        if(!m)return retry('Type the predicate name, a slash and the number of arguments.');
        if(m[1]!=='route')return retry('Copy the lowercase name before the parentheses. The vehicle is an argument.');
        return Number(m[2])===3?yes('The three values give route an arity of 3.'):
          retry('Count all the values between the parentheses, including the vehicle.');
      }
    },
    {
      title:'Add a festival fact',
      prompt:'plays(Band, Stage) records a performance. Write one fact for band echo playing on stage pier. Use lowercase constants.',
      code:'plays(comet, loft).\nplays(nova, lawn).',
      placeholder:'One fact',
      answer:'plays(echo, pier).',
      hint:'Replace both positions in plays(Band, Stage) with the particular names.',
      explain:'The band comes first and the stage second. An uppercase initial would make the name a variable.',
      check(text){
        if(/^\?|\bIF\b/i.test(text))return retry('State the performance directly as a fact. Leave out the query marker and conditions.');
        const fact=atom(text);
        if(fact?.name!=='plays'||!fact.second)return retry('Use plays with two arguments separated by a comma.');
        if(variable(fact.first)||variable(fact.second))return retry('Use a lowercase initial for each constant.');
        if(fact.first==='pier')return retry('The stage goes in the second position. Put the band first.');
        return fact.first==='echo'&&fact.second==='pier'?yes('This fact places echo on stage pier.'):
          retry('Check the band and stage names against the new performance.');
      }
    }
  ]);
  const rules=pack([
    {
      title:'Connect two journeys',
      prompt:'The second train must leave from the arrival station of the first train. Fill the gap with one variable from the rule.',
      code:'trip(A, B) IF train(A, Via)\n  AND train(___, B).',
      placeholder:'Variable name',
      answer:'Via',
      hint:'In train(From, To), the second argument names the arrival station.',
      explain:'Using Via in both places forces the two journeys to meet at the same station. A fresh variable would allow unrelated journeys.',
      check(text){
        if(text==='Via')return yes('Both trains share the transfer station.');
        if(text.toLowerCase()==='via')return retry('Use the exact capitalisation of the variable in the first condition.');
        if(text==='A'||text==='B')return retry('A and B are the endpoints. Find the station between them.');
        return retry('Reuse the variable that receives the first train’s destination.');
      }
    },
    {
      title:'Write a race rule',
      prompt:'A rider can race if entered in heat h2 and wearing a helmet. Write a general race(R) rule using IF and AND. Start the rider variable with a capital letter.',
      code:'entered(jo, h2).\nentered(lee, h1).\nhelmet(jo).\nhelmet(lee).',
      placeholder:'One rule',
      answer:'race(R) IF entered(R, h2) AND helmet(R).',
      hint:'The rider from the rule head must satisfy both conditions. Keep the heat fixed.',
      explain:'Both conditions refer to the same rider. A helmet alone cannot qualify lee because the heat must also match h2.',
      check(text){
        const parts=text.split(/\bIF\b/i);
        if(parts.length!==2)return retry('Use IF to separate the rule head from the conditions.');
        const head=atom(parts[0]);
        if(head?.name!=='race'||head.second||!variable(head.first))
          return retry('Give race one variable beginning with an uppercase letter so the rule applies to any rider.');
        const conditions=ungroup(parts[1]).split(/\bAND\b/i).map(part=>atom(ungroup(part)));
        const entry=conditions.find(c=>c?.name==='entered');
        const helmet=conditions.find(c=>c?.name==='helmet');
        if(conditions.length!==2||!entry?.second||!helmet||helmet.second)
          return retry('Join entered with two arguments and helmet with one argument using AND.');
        if(entry.second!=='h2')return retry('Fix the second argument of entered to the required heat, using a lowercase constant.');
        if(entry.first!==head.first||helmet.first!==head.first)
          return retry('Use the same rider variable in the head and both conditions. Otherwise a different rider could supply the helmet.');
        return yes('A single rider must pass both tests.');
      }
    },
    {
      title:'Ask for a set of results',
      prompt:'grows(Farm, Crop) records what each farm grows. Write one goal to find every farm growing mint. Use a named variable starting with a capital letter.',
      code:'grows(hill, mint).\ngrows(river, peas).\ngrows(coast, mint).',
      placeholder:'One goal',
      answer:'grows(F, mint).',
      hint:'Keep the crop fixed. Leave the farm position free to take different values.',
      explain:'The variable in the first position can match hill and coast. A constant there would test just one farm.',
      check(text){
        const goal=atom(text.replace(/^\?-?\s*/,'').replace(/\?$/,''));
        if(goal?.name!=='grows'||!goal.second)return retry('Query grows with a farm argument and a crop argument.');
        if(goal.first==='mint')return retry('The first position names a farm. Put the crop second.');
        if(goal.second!=='mint')return retry('Keep mint as a lowercase constant in the second position.');
        if(!variable(goal.first))return retry('Use a variable starting with an uppercase letter to find all matching farms.');
        return yes('This goal can return a different farm for each match.');
      }
    },
    {
      title:'Trace every match',
      prompt:'For the goal train(P), try the conditions left to right and facts top to bottom. List the values of P in order, separated by commas.',
      code:'spot(fern, gym).\nspot(ash, yard).\nspot(oak, gym).\nspot(elm, gym).\nready(elm).\nready(ash).\nready(fern).\ntrain(P) IF spot(P, gym)\n  AND ready(P).',
      placeholder:'First match, next match',
      answer:'fern, elm',
      hint:'Start with the spot facts. For each gym candidate, look for ready with that same name.',
      explain:'fern passes both conditions. ash is in the yard, oak lacks a ready fact and elm passes both. The order comes from spot.',
      check(text){
        const names=text.replace(/^\[(.*)\]$/,'$1').trim().split(/\s*,\s*|\s+/);
        if(names.includes('ash'))return retry('Check the location of ash. The first condition requires the gym.');
        if(names.includes('oak'))return retry('Look for a ready fact for oak before including that match.');
        if(names.join(',')==='elm,fern')return retry('Follow the order of the spot facts first. The ready facts filter each candidate.');
        if(names.length===1)return retry('After finding a match, continue through the remaining spot facts.');
        return names.join(',')==='fern,elm'?yes('Both names pass the two tests in the order shown.'):
          retry('List each matching lowercase name once, in the order found.');
      }
    }
  ]);
  return Object.freeze({clauses,rules});
})();
