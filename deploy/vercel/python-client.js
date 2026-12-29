'use strict';
// Initialise one empty interpreter while the student edits. Each interpreter
// receives exactly one job, inside its own network-isolated sandbox.
window.PythonPractice=(()=>{
  let runtime=null,spare=null,parked=false,retryAfter=0,watch;
  const active=new Set();
  const supported=()=>window.DecompressionStream&&window.WebAssembly&&window.MessageChannel;
  const editing=()=>document.querySelector('[data-python-practice]');
  function release(){
    if(spare)spare.close('Stopped');
  }
  function prepare(){
    const channel=new MessageChannel(),host=document.createElement('iframe');
    const controller=new AbortController();
    let ready=false,closed=false,job,timer;
    const stop=()=>close('Stopped');
    function startDeadline(){
      clearTimeout(timer);
      timer=setTimeout(()=>close('Python took too long to start. Please try again.'),20000);
    }
    function close(error,result){
      if(closed)return;
      closed=true;
      clearTimeout(timer);
      controller.abort();
      channel.port1.close();
      host.remove();
      if(spare===slot){
        spare=null;watch?.disconnect();
        if(error!=='Stopped')retryAfter=Date.now()+15000;
      }
      if(!job)return;
      job.signal.removeEventListener('abort',stop);
      if(error)job.reject(Error(error));else job.resolve(result);
    }
    function start(){
      clearTimeout(timer);
      timer=setTimeout(()=>close('Time limit reached. Check for a loop that never ends.'),3500);
      job.status(job.tests.length?'Checking your code…':'Running your code…');
      channel.port1.postMessage({source:job.source,tests:job.tests});
    }
    const slot={close,execute(source,tests,signal,status){
      return new Promise((resolve,reject)=>{
        job={source,tests,signal,status,resolve,reject};
        if(signal.aborted)return stop();
        signal.addEventListener('abort',stop,{once:true});
        if(ready)start();
        else{
          // A slow background download must not consume the student's Run budget.
          startDeadline();
          status(runtime?'Starting Python…':'Loading Python · 5.5 MB');
        }
      });
    }};
    channel.port1.onmessage=({data})=>{
      if(closed)return;
      if(data.kind==='ready'&&!ready){
        ready=true;
        if(job)return start();
        clearTimeout(timer);
        timer=setTimeout(stop,120000);
      }else if(data.kind==='done'&&ready&&job)close(null,data.result);
      else close('Python could not start. Please try again.');
    };
    async function load(signal){
      if(!runtime){
        const file=await fetch('./python-0295.bin',{credentials:'omit',signal});
        if(!file.ok)throw Error('Could not load Python. Check your connection and try again.');
        const bundle=await file.arrayBuffer();
        if(bundle.byteLength!==5459728)throw Error('Incomplete Python download. Reload and try again.');
        if(closed)return;
        runtime=bundle;
        job?.status('Starting Python…');
      }
      host.setAttribute('sandbox','allow-scripts');
      host.hidden=true;
      host.title='Isolated Python worker';
      host.onload=()=>{
        if(!closed)host.contentWindow.postMessage({bundle:runtime},'*',[channel.port2]);
      };
      host.src='./python-runner.html';
      document.body.append(host);
    }
    startDeadline();
    load(controller.signal).catch(()=>close('Could not load Python. Check your connection and try again.'));
    return slot;
  }
  function warm(){
    if(parked||spare||active.size||document.hidden||!supported()||Date.now()<retryAfter||
        !runtime&&navigator.connection?.saveData||!editing())return;
    spare=prepare();
    watch??=new MutationObserver(()=>{if(!editing())release();});
    watch.observe(document.body,{childList:true,subtree:true});
  }
  function register(input){
    input.setAttribute('data-python-practice','');
    input.addEventListener('focus',warm);
    input.addEventListener('input',warm);
    warm();
  }
  async function run(source,tests,signal,status){
    if(!supported())throw Error('Open this exercise in a current browser with WebAssembly enabled.');
    if(source.length>24000||!source.trim())throw Error('Enter between 1 and 24,000 characters.');
    if(parked||signal.aborted)throw Error('Stopped');
    const slot=spare||prepare();
    spare=null;watch?.disconnect();active.add(slot);
    try{return await slot.execute(source,tests,signal,status);}
    finally{
      active.delete(slot);
      if(!active.size)warm();
    }
  }
  // Switching tabs only discards the idle spare. Leaving the page also stops
  // active jobs, including loads that have not created their sandbox yet.
  window.addEventListener?.('pagehide',()=>{
    parked=true;
    release();
    for(const slot of active)slot.close('Stopped');
    runtime=null;
  });
  window.addEventListener?.('pageshow',()=>{
    if(parked){parked=false;warm();}
  });
  document.addEventListener?.('visibilitychange',()=>document.hidden?release():warm());
  return {run,register};
})();
