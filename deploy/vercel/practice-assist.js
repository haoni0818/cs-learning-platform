// Included only by the school server. Use the existing short-lived ID token.
// Never put an answer or identity in a URL, a log, or browser storage.
(({a,token,check,live})=>{
  const fail=code=>Object.assign(Error('Practice feedback unavailable.'),{code});
  async function send(action,id,answer,notify){
    check(id,true);
    if(answer!==undefined){
      if(typeof answer!=='string'||!answer.trim()||answer.length>12000)throw fail('invalid');
      if(/\bCS-[\da-f]{8}\b|\b[\w.+-]+@[\w.-]+\.[a-z]{2,}|\b1[3-9]\d{9}\b/i.test(answer))throw fail('privacy');
    }
    const bearer=await token(a);
    live();
    const signal=new AbortController();
    const timer=setTimeout(()=>signal.abort(),action==='mark'?119000:35000);
    try{
      notify?.('Checking each part against the mark scheme…');
      const response=await fetch('/api/practice/'+action,{
        method:'POST',credentials:'omit',mode:'same-origin',cache:'no-store',redirect:'error',
        referrerPolicy:'no-referrer',signal:signal.signal,
        headers:{'Content-Type':'application/json',Authorization:'Bearer '+bearer,'X-Practice-User':a.uid},
        body:JSON.stringify({id,answer})
      });
      const payload=await response.json();
      live();
      if(!response.ok)throw fail(payload?.code||'offline');
      return payload.result;
    }catch(e){
      if(e.name==='AbortError')throw fail('timeout');
      if(typeof e.code==='string')throw e;
      throw fail('offline');
    }finally{clearTimeout(timer);}
  }
  return {mark:(id,answer,notify)=>send('mark',id,answer,notify),
    lastMark:id=>send('last',id),hint:(id,answer)=>send('hint',id,answer)};
})
