'use strict';

// The Week 1 editor holds both prose and code. Check only Q3(c) or Q4(a,b).
// All diagnostics are fixed text. No student expression is evaluated.
window.G12Logic=(()=>{
  const limited=(title,hint)=>({status:'limited',title,hint});
  const review=(line,title,hint,concept)=>({status:'review',title,hint,line,concept});
  const pass=(title,hint)=>({status:'pass',title,hint});
  const variable=name=>/^[A-Z]/.test(name);
  const identifier=word=>typeof word==='string'&&/^[a-zA-Z]\w*$/.test(word);
  const scope=facts=>facts?
    limited('Check part (c)','Put the two new facts under (c), one per line. Keep your explanations in (a) and (b).'):
    limited('Check the rule and goal','Label the rule (a) and the goal (b). Put your matches and explanation under (c).');

  function tokens(raw,facts){
    const lines=[];
    let part='';
    for(const [i,line] of raw.split(/\r\n?|\n/).entries()){
      if(!line.trim()||/^\s*\x60{3}/.test(line))continue;
      // Split inline labels only at clear boundaries. A unary argument
      // such as the B in free(B) must never start a new part.
      const text=line.replace(/\/\/.*|[%#].*$/,'').replace(/\x60/g,'');
      for(let piece of text.split(/(?<=[.)])\s+(?=\([A-Ca-c]\)|[A-Ca-c][.):])| (?=\([abc]\) [a-z]\w*\s*\()/)){
        piece=piece.trim().replace(/^[-*•]\s*/,'').replace(/^(?:\(\d+\)|(?:Q\s*)?\d+[.):\-]?)\s*/i,'');
        const tag=/^(?:part\s*)?(?:\(([abc])\)|([abc])[.):])\s*[-:]?\s*/i.exec(piece);
        if(tag){
          part=(tag[1]||tag[2]).toLowerCase();
          piece=piece.slice(tag[0].length).replace(/^(?:\(\d+\)|\d+[.):])\s*/,'');
        }
        piece=piece.replace(/^(?:facts?\s*\d*|goal|rule|query)\s*[:=\-]\s*/i,'').trim();
        if(piece)lines.push({piece,part,line:i+1});
      }
    }
    const tagged=lines.some(row=>row.part);
    const result=[];
    let depth=0;
    for(const {piece,part,line} of lines){
      if(facts?tagged&&part!=='c':part==='c')continue;
      const explicit=facts?part==='c':part==='a'||part==='b';
      if(!depth&&!/^(?:[a-z]\w*\s*\(|(?:if|and|or|on|open|offer|about|free|wants)\b|[?,:(.)])/i.test(piece)){
        if(explicit)return [];
        continue;
      }
      for(const value of piece.match(/[A-Za-z0-9_]+|\?-|\S/g)){
        result.push({value,part,line});
        if(value==='(')depth++;
        if(value===')')depth--;
      }
    }
    return result;
  }

  // Parse flat predicate applications. Stop at an ambiguous fragment so
  // that a well-formed prefix alone cannot pass the check.
  function read(stream,facts){
    let i=0;
    const at=()=>stream[i]?.value;
    function take(word){
      if(at()?.toUpperCase()!==word)return false;
      i++;return true;
    }
    const syntax=line=>review(line,'Check the arguments','Use parentheses around the arguments and commas between them. Check for a missing closing parenthesis.');
    function atom(){
      const name=stream[i++];
      if(!identifier(name?.value))return scope(facts);
      if(!take('('))return syntax(name.line);
      const args=[];
      while(identifier(at())){
        args.push(stream[i++]);
        if(!take(','))break;
        if(!identifier(at()))return syntax(name.line);
      }
      if(!take(')'))return syntax(name.line);
      return {name:name.value,args,line:name.line,part:name.part};
    }
    const clauses=[];
    while(i<stream.length){
      const query=take('?-')||take('?');
      const head=atom();
      if(head.status)return head;
      const body=[];
      if(take('IF')){
        if(facts||query)return review(head.line,'Check the clause type','Use a direct statement here. IF introduces a rule with conditions.');
        do{
          const condition=atom();
          if(condition.status)return condition;
          body.push(condition);
        }while(take('AND'));
      }
      if(facts&&query)return review(head.line,'Write a fact','A fact states what holds. Remove the query marker.');
      const end=take('.')||(!facts&&!body.length&&take('?'));
      if(i<stream.length){
        const next=stream[i];
        if(/^(?:IF|AND|OR|,|:|;|wants|about|free)$/i.test(next.value))return facts?
          review(next.line,'Separate the facts','Write each fact as its own clause ending in a full stop.'):
          review(next.line,'Check the connectors','Use IF after the rule head and AND between required conditions.');
        if(!end&&next.line===stream[i-1].line&&next.part===head.part)return scope(facts);
      }
      clauses.push({...head,body});
      if(clauses.length>2)return scope(facts);
    }
    return clauses;
  }

  function checkFacts(clauses){
    const seen=new Set();
    for(const {line,name,args} of clauses){
      if(!['on','open'].includes(name))return review(line,'Check the predicate','Use a predicate already in the catalogue. Check its spelling and lowercase initial.');
      if(seen.has(name))return review(line,'Check the second fact','One fact places a book in a bay. The other states that readers can enter the bay.');
      seen.add(name);
      if(args.length!==(name==='on'?2:1))return review(line,'Count the arguments','Compare the number of arguments with the same predicate in the numbered facts.');
      const upper=args.find(t=>variable(t.value));
      if(upper)return review(upper.line,'Use constants in a fact','An uppercase initial marks a variable. These facts describe a particular book and bay.');
      if(name==='on'&&args[0].value!=='dunes')return review(args[0].line,'Check the book','The first argument identifies the book. Use the name from part (c).');
      if(args.at(-1).value!=='gold')return review(args.at(-1).line,'Check the bay','Both facts need the same bay named in part (c).');
    }
    if(clauses.length!==2)return scope(true);
    return pass('Both facts match','This checks part (c) only. Remember the line numbers and predicate details in (a) and (b).');
  }

  function checkRule(clauses){
    const [head,goal]=clauses;
    if(!head||head.part==='b'||clauses.length===1&&!head.body.length&&!head.part)return scope(false);
    if(head.name!=='offer'||head.args.length!==2)return review(head.line,'Check the rule head','Use the requested predicate with two arguments in member, book order.');
    if(!head.body.length)return review(head.line,'Add the rule conditions','A rule needs IF after its head and a set of conditions.');
    const [member,book]=head.args.map(arg=>arg.value);
    if(member===book||!variable(member)||!variable(book))return review(head.line,'Keep the rule general','Use distinct variables for the member and book. Variables start with uppercase letters.');
    const seen=new Set();
    let topic;
    for(const {line,name,args,part} of head.body){
      if(part==='b')return scope(false);
      if(!['wants','about','free'].includes(name))return review(line,'Check the condition','Use a predicate from the given facts. Keep its spelling and lowercase initial.');
      if(seen.has(name))return limited('Repeated condition','The quick check supports one condition per predicate. Check whether the repetition is necessary.');
      seen.add(name);
      if(args.length!==(name==='free'?1:2))return review(line,'Count the arguments','Compare the arguments of this condition with the corresponding facts.');
      if(args[0].value!==(name==='wants'?member:book))return review(args[0].line,'Follow the variable',name==='wants'?
        'Use the member from the rule head when you look up the preferred topic.':
        'Follow the book variable from the rule head through the topic and availability checks.');
      if(name!=='free'){
        const {value,line:where}=args[1];
        if(!variable(value)||value===member||value===book)return review(where,'Keep the topic separate','Use a topic variable distinct from both the member and the book.');
        if(topic&&value!==topic)return review(where,'Link the topics','The reader’s preference and the book’s topic must agree. Check that both conditions share one topic variable.','join');
        topic=value;
      }
    }
    if(seen.size!==3)return review(head.line,'Look for a missing condition',seen.has('free')?
      'How does the rule connect the reader’s preference to the topic of a particular book?':
      'A book can match the topic but be unavailable. Which fact tests availability?');
    if(!goal)return limited('Add the goal','Include a separate query for part (b) after your rule.');
    if(goal.body.length||goal.name!=='offer'||goal.args.length!==2)return review(goal.line,'Check the goal','Query the rule with two arguments. Keep the conditions in the rule itself.','goal');
    if(goal.args[0].value!=='m1'||!variable(goal.args[1].value))return review(goal.line,'Check the goal arguments','Fix the member named in part (b) and leave the book as a variable with an uppercase initial.','goal');
    return pass('Rule and goal match','This checks (a) and (b) only. Trace the matches in order and explain the excluded book in (c).');
  }

  function check(id,raw){
    const facts=id==='clauses';
    if((!facts&&id!=='rules')||typeof raw!=='string'||raw.length>6000||raw.includes('\0'))return limited('No check available','Use a plain text answer for this logic question.');
    const clauses=read(tokens(raw,facts),facts);
    if(clauses.status)return clauses;
    return facts?checkFacts(clauses):checkRule(clauses);
  }
  return Object.freeze({check});
})();
