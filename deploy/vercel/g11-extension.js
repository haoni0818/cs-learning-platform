'use strict';

// Append after the AS 1–4 and A2 releases. Never re-order a published topic.
window.G11Extension=(()=>{
  const raw={...window.G11Theory,...window.G11Algorithms};
  const titles=['System software','Security, privacy and data integrity','Ethics and ownership','Databases',
    'Algorithm design and problem-solving','Data types and structures','Programming','Software development'];
  const words=v=>typeof v==='string'&&v.trim();
  function variant({prompt,options,answer,hint,explanation,tips}){
    if(![prompt,answer,hint,explanation].every(words)||!Array.isArray(options)||options.length!==3||
        !options.every(words)||new Set(options).size!==3||!options.includes(answer)||
        options.some(option=>option!==answer&&!words(tips?.[option])))throw Error('Invalid practice variant');
    return {prompt,format:'choice',answer,hint,explanation,unit:'',key:options.indexOf(answer),options,
      tips:options.map(option=>option===answer?null:tips[option])};
  }
  function make({name,concepts,extra,feedback,variants,groupSkills=false},n){
    if(!words(name)||concepts.length!==3||extra.length!==2||!extra.every(words)||
       concepts.some(row=>![7,8].includes(row.length)||!row.every(words)||new Set(row.slice(3,7)).size!==4)||
       new Set(concepts.map(row=>row[0])).size!==3)throw Error('Invalid topic '+name);
    const cards=concepts.map(([term,back,,,,,,front])=>({front:front||'What is meant by “'+term+'”?',back}));
    cards.push({front:extra[0],back:extra[1]});
    const skills=concepts.map(([answer,explanation,hint,...items],index)=>({
      name:groupSkills?name+' · '+(index+1):answer,
      items:items.slice(0,4).map((prompt,v)=>{
        const order=[0,1,2];
        let seed=97*n+31*v+index;
        for(const ch of prompt)seed=(seed*33+ch.charCodeAt(0))>>>0;
        if(seed%2)order.reverse();
        order.push(...order.splice(0,(seed>>>3)%3));
        const options=order.map(i=>concepts[i][0]);
        // For traces, a label can play a different role in every question.
        // Keep the feedback tied to that trace even after shuffling options.
        const guide=feedback?.[answer]?.[v];
        if(feedback&&(!words(guide?.hint)||!words(guide?.explanation)||
            options.some(option=>option!==answer&&!words(guide.tips?.[option])))){
          throw Error('Missing practice feedback for '+name+' '+answer+' '+v);
        }
        return {prompt,format:'choice',answer,hint:guide?.hint??hint,explanation:guide?.explanation??explanation,
          unit:'',key:order.indexOf(index),options,
          tips:order.map(i=>i===index?null:guide?guide.tips[concepts[i][0]]:concepts[i][1])};
      })
    }));
    // Append only. Existing questions and flashcards have persistent IDs.
    if(variants){
      if(variants.length!==skills.length)throw Error('Invalid variant groups for '+name);
      skills.forEach((skill,i)=>skill.items.push(...variants[i].map(variant)));
    }
    return {name,cards,skills};
  }
  return titles.map((title,n)=>{
    const rows=raw[5+n];
    if(!Array.isArray(rows)||rows.length<2||rows.length>6)throw Error('Missing AS chapter '+(n+5));
    const topics=rows.map(make);
    return {key:n+6,title,topics,links:topics.map(()=>[0,1,2,0])};
  });
})();
