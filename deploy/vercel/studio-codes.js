'use strict';

// Version 1 is a recipe. Only two field indices and two different wrong
// integers are editable. Every receiver recomputes the question and key.
window.StudioCodes=(()=>{
  const tools=[...window.StudioBits,...window.StudioMedia];
  let bank;
  function useBank(topics){bank=topics;}
  const bounds=[[0,255],[-128,255],[0,127],[1,8192],[1,2304],[1,20]];
  const valid=(kind,a,b)=>Number.isInteger(kind)&&kind>=0&&kind<tools.length&&
    [a,b].every((n,i)=>Number.isInteger(n)&&n>=0&&n<tools[kind].fields[i].values.length);
  const valueOK=(kind,v)=>Number.isInteger(v)&&v>=bounds[kind][0]&&v<=bounds[kind][1];
  function code(kind,a,b,picks){
    if(!valid(kind,a,b)||!Array.isArray(picks)||picks.length!==2)return null;
    const [x,y]=picks;
    if(!valueOK(kind,x)||!valueOK(kind,y)||x===y||picks.includes(tools[kind].make(a,b).answer))return null;
    // Sorting makes a swapped pair the same question in Saved and Mistakes.
    const [min,max]=bounds[kind],base=max-min+1;
    const pair=(Math.min(x,y)-min)*base+Math.max(x,y)-min;
    return ['1',kind,a,b,pair].join('/');
  }
  function parse(id){
    if(typeof id!=='string'||id.length>55)return null;
    // A class reference is bound to one review decision. Its wording must
    // be fetched again from the approved collection before rendering.
    if(id.includes('@')){
      const [recipe,post]=id.split('@');
      if(!/^[0-9a-f]{32}$/.test(post)||recipe+'@'+post!==id)return null;
      const row=parse(recipe);
      return row?{...row,id,recipe,post}:null;
    }
    if(/^2\/\d{1,2}\/\d{1,2}\/[01]$/.test(id)&&bank){
      const [,skill,index,style]=id.split('/').map(Number);
      if(['2',skill,index,style].join('/')!==id)return null;
      const kind=Math.floor(skill/4);
      const original=bank[kind]?.skills?.[skill%4]?.items?.[index];
      if(!original)return null;
      const change=window.StudioRemix.make(bank,skill,index,style);
      if(!change)return null;
      return {id,kind,skill,index,style,item:{...original,...change,answer:original.answer,format:original.format,unit:original.unit}};
    }
    if(typeof id!=='string'||id.length>20||!/^1\/[0-5]\/\d{1,2}\/\d{1,2}\/\d{1,8}$/.test(id))return null;
    const [,kind,a,b,pair]=id.split('/').map(Number);
    if(!valid(kind,a,b))return null;
    const [min,max]=bounds[kind],base=max-min+1;
    const picks=[min+Math.floor(pair/base),min+pair%base];
    if(code(kind,a,b,picks)!==id)return null;
    return {kind,a,b,picks,id,item:tools[kind].make(a,b)};
  }
  function url(id){
    return parse(id)?'https://haoni0818.github.io/cs-learning-platform/#studio/try/'+id:null;
  }
  function options(row,offset=0){
    const {picks:[x,y],kind,a,b,item:{answer}}=row;
    const values=(x+y+a)%2?[y,x]:[x,y];
    values.splice(Math.abs(5*kind+7*a+11*b+x+2*y+6000+offset)%3,0,answer);
    return values;
  }

  return Object.freeze({tools,bounds,code,parse,url,options,valid,valueOK,useBank});
})();
