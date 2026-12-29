'use strict';
// The host cannot access student profiles. Ignore standalone page loads.
if(self.origin==='null'&&parent!==self){
  window.onmessage=async({source,ports,data})=>{
    if(source!==parent||ports.length!==1)return;
    window.onmessage=null;
    const port=ports[0];
    let url,worker;
    const finish=reply=>{
      worker?.terminate();
      if(url)URL.revokeObjectURL(url);
      port.postMessage(reply);
      port.close();
    };
    try{
      const stream=new Blob([data.bundle]).stream().pipeThrough(new DecompressionStream('gzip'));
      const bytes=await new Response(stream).arrayBuffer();
      const view=new DataView(bytes);
      let at=0;
      function part(){
        const len=view.getUint32(at,true);
        at+=4;
        const result=new Uint8Array(bytes,at,len);
        at+=len;
        return result;
      }
      const code=new Blob([part(),'\n;\n',part(),'\n;\n',/*WORKER*/null],{type:'text/javascript'});
      const wasm=part(),stdlib=part(),lock=new TextDecoder().decode(part());
      url=URL.createObjectURL(code);
      worker=new Worker(url);
      worker.onerror=()=>finish({kind:'failed'});
      worker.onmessage=e=>{
        if(e.data.kind!=='ready')return finish(e.data);
        port.onmessage=({data:job})=>{
          port.onmessage=null;
          worker.postMessage(job);
        };
        port.postMessage({kind:'ready'});
      };
      worker.postMessage({wasm,stdlib,lock},[bytes]);
    }catch{finish({kind:'failed'});}
  };
}
