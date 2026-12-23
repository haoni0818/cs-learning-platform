'use strict';
// A private channel and a new opaque-origin worker per run. Only static
// runtime bytes cross the network. The application never evaluates a program.
window.PythonPractice=(()=>{
  let runtime=null;
  async function run(source,tests,signal,status){
    if(!window.DecompressionStream||!window.WebAssembly)throw Error('Open this exercise in a current browser with WebAssembly enabled.');
    if(source.length>24000||!source.trim())throw Error('Enter between 1 and 24,000 characters.');
    if(!runtime){
      status('Loading Python · 5.5 MB');
      const file=await fetch('./python-0295.bin',{credentials:'omit',signal});
      if(!file.ok)throw Error('Could not load Python. Check your connection and try again.');
      const bundle=await file.arrayBuffer();
      if(bundle.byteLength!==5459728)throw Error('Incomplete Python download. Reload and try again.');
      runtime=bundle;
    }
    if(signal.aborted)throw Error('Stopped');
    status('Starting Python…');
    return new Promise((resolve,reject)=>{
      const channel=new MessageChannel(),host=document.createElement('iframe');
      let timer,finished=false;
      const stop=()=>end('Stopped');
      function end(error,result){
        if(finished)return;
        finished=true;
        clearTimeout(timer);
        signal.removeEventListener('abort',stop);
        channel.port1.close();host.remove();
        if(error)reject(Error(error));else resolve(result);
      }
      signal.addEventListener('abort',stop,{once:true});
      host.setAttribute('sandbox','allow-scripts');
      host.hidden=true;
      host.title='Isolated Python worker';
      host.onload=()=>{
        if(finished)return;
        host.contentWindow.postMessage({bundle:runtime,job:{source,tests}},'*',[channel.port2]);
      };
      channel.port1.onmessage=({data})=>{
        if(data.kind==='start'){
          clearTimeout(timer);
          timer=setTimeout(()=>end('Time limit reached. Check for a loop that never ends.'),3500);
          status(tests.length?'Checking your code…':'Running your code…');
        }else if(data.kind==='done')end(null,data.result);
        else end('Python could not start. Reload the page or try another browser.');
      };
      timer=setTimeout(()=>end('Python took too long to start. Please try again.'),20000);
      host.src='./python-runner.html?v=77';
      document.body.append(host);
    });
  }
  return {run};
})();
