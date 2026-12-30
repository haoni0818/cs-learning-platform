'use strict';

// One static, anonymous request for all optional checks. A question, answer
// or account ID never enters the URL. A stale file cannot grade a new prompt.
window.ChoiceChecks=(({url,integrity,count})=>{
  let pending,retry=false;
  async function read(){
    const controller=new AbortController();
    const timer=setTimeout(()=>controller.abort(),10000);
    try{
      const response=await fetch(url,{signal:controller.signal,integrity,credentials:'omit',
        mode:'same-origin',redirect:'error',referrerPolicy:'no-referrer',cache:retry?'reload':'default'});
      if(!response.ok)throw Error('Quick checks unavailable');
      const rows=await response.json();
      if(!Array.isArray(rows)||rows.length!==count)throw Error('Unexpected quick check list');
      return rows;
    }finally{clearTimeout(timer);}
  }
  function load(){
    return pending??=read().catch(error=>{
      pending=undefined;
      retry=true;
      throw error;
    });
  }
  return Object.freeze({load});
})(/*CHECKS_FILE*/null);
