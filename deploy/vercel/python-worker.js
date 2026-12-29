'use strict';
// The host transfers the runtime before the student's code. No network or
// package service is available in this worker.
self.onmessage=async({data})=>{
  self.onmessage=null;
  try{
    const base='https://python.invalid/';
    const assets=new Map([['pyodide.asm.wasm',data.wasm],['python_stdlib.zip',data.stdlib]]);
    self.fetch=async url=>{
      const path=String(url);
      const name=path.slice(base.length);
      if(!path.startsWith(base)||!assets.has(name))throw Error('Unavailable asset');
      return new Response(assets.get(name),{headers:{'Content-Type':name.endsWith('.wasm')?'application/wasm':'application/zip'}});
    };
    const py=await loadPyodide({indexURL:base,packageBaseUrl:base,lockFileContents:data.lock,fullStdLib:false});
    assets.clear();
    self.onmessage=({data:job})=>{
      self.onmessage=null;
      try{
        py.globals.set('_payload',JSON.stringify(job));
        const result=JSON.parse(py.runPython(/*PROGRAM*/null));
        self.postMessage({kind:'done',result});
      }catch{self.postMessage({kind:'failed'});}
    };
    self.postMessage({kind:'ready'});
  }catch{
    self.postMessage({kind:'failed'});
  }
};
