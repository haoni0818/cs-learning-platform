import {LSPClient,serverCompletionSource,serverDiagnostics,signatureHelp} from '@codemirror/lsp-client';
import {globalCompletion,localCompletionSource} from '@codemirror/lang-python';
import {snippet} from '@codemirror/autocomplete';

// The editor and the language service have separate lifecycles. No Python
// execution, package installation, remote imports or class data go to the LSP.
const url='./pyright-1403.js';
const uri='file:///practice/solution.py';
export function service(onReady,onError){
  const workers=[],listeners=new Set();
  const client=new LSPClient({
    rootUri:'file:///practice',initializationOptions:{files:{
      '/practice/solution.py':'',
      '/practice/pyrightconfig.json':JSON.stringify({typeCheckingMode:'basic',include:['solution.py']})
    }},timeout:15000,
    extensions:[serverDiagnostics(),signatureHelp()],
    // All descriptions are shown as plain text below. Never render a
    // Markdown link, image or HTML from a learner's docstring.
    sanitizeHTML:()=>''
  });
  let closed=false,ready=false,items=new Map();
  function spawn(){
    const worker=new Worker(url);
    workers.push(worker);
    worker.onerror=worker.onmessageerror=()=>{if(!closed)onError();};
    return worker;
  }
  const primary=spawn();
  function receive({data}){
    if(closed)return;
    if(data.type==='browser/newWorker'){
      const {initialData,port}=data;
      try{spawn().postMessage({type:'browser/boot',mode:'background',initialData,port},[port]);}
      catch{onError();}
      return;
    }
    if(data.method==='workspace/configuration'){
      const result=data.params.items.map(()=>({diagnosticMode:'openFilesOnly',typeCheckingMode:'basic',
        autoImportCompletions:false,indexing:false}));
      primary.postMessage({jsonrpc:'2.0',id:data.id,result});
      return;
    }
    if(data.result?.items){
      // The isolated interpreter has no third-party modules or auto-imports.
      data.result.items=data.result.items.filter(item=>!item.additionalTextEdits?.length&&item.detail!=='Auto-import');
      items=new Map(data.result.items.map(item=>[item.label,item]));
    }
    if(data.method==='textDocument/publishDiagnostics'){
      // Hide optional style advice such as "unused result" in starter code.
      data.params.diagnostics=data.params.diagnostics.filter(d=>d.severity===1&&!/^report(Unknown|Unused|MissingParameterType|Unannotated)/.test(d.code||''));
    }
    for(const listener of listeners)listener(JSON.stringify(data));
  }
  primary.onmessage=receive;
  primary.postMessage({type:'browser/boot',mode:'foreground'});
  client.connect({
    send(text){
      const msg=JSON.parse(text);
      if(msg.method==='initialize'){
        msg.params.workspaceFolders=[{uri:'file:///practice',name:'practice'}];
        msg.params.capabilities.workspace={...msg.params.capabilities.workspace,configuration:true};
        const caps=msg.params.capabilities.textDocument;
        caps.completion.completionItem.documentationFormat=['plaintext'];
        caps.signatureHelp.signatureInformation.documentationFormat=['plaintext'];
      }
      primary.postMessage(msg);
    },
    subscribe:fn=>listeners.add(fn),unsubscribe:fn=>listeners.delete(fn)
  });
  client.initializing.then(()=>{
    if(closed)return;
    ready=true;
    // Load the built-in type definitions in the local worker while the
    // student reads the exercise. Do not block edits or show this result.
    client.request('textDocument/completion',{textDocument:{uri},
      position:{line:0,character:0},context:{triggerKind:1}}).catch(()=>{});
    onReady();
  },()=>{if(!closed)onError();});
  async function describe(item){
    if(closed||!item)return null;
    try{
      const data=await client.request('completionItem/resolve',item);
      const text=data.documentation?.value||data.documentation||data.detail;
      if(closed||typeof text!=='string'||!text.trim())return null;
      const panel=document.createElement('div');
      const [signature,...paragraphs]=text.replace(/^\((method|function|variable|property)\)\s*/,'').trim().split(/\n\s*\n/);
      const code=document.createElement('code');
      code.textContent=signature.replace(/\s*\n\s*/g,' ').replace(/\( /g,'(').replace(/ \)/g,')').slice(0,300);
      panel.append(code);
      if(paragraphs.length){
        const description=document.createElement('div');
        description.textContent=paragraphs.join('\n\n').slice(0,430);
        panel.append(description);
      }
      return panel;
    }catch{return null;}
  }
  return {
    extension:client.plugin(uri,'python'),
    async complete(context){
      if(closed||!ready)return null;
      const result=await serverCompletionSource(context);
      if(!result||closed||context.aborted)return null;
      const privateName=context.state.sliceDoc(result.from,context.pos).startsWith('_');
      result.options=result.options.filter(o=>privateName||!o.label.startsWith('_')).map(option=>{
        const item=items.get(option.label);
        const callable=item?.kind===2||item?.kind===3;
        const apply=callable&&!option.apply&&context.state.sliceDoc(context.pos,context.pos+1)!=='('
          ?snippet(option.label+'(#{}' + ')'):option.apply;
        return {...option,apply,info:()=>describe(item)};
      });
      return result;
    },
    close(){
      closed=true;listeners.clear();items.clear();client.disconnect();
      for(const worker of workers)worker.terminate();
    }
  };
}

export function completion(getService){
  return async context=>{
    const member=context.matchBefore(/\.\w*$/);
    if(!member&&!context.explicit&&!context.matchBefore(/\w{2,}$/))return null;
    try{
      const result=await getService()?.complete(context);
      if(result||context.aborted)return result;
    }catch{/* Keep editing when a worker cannot be started. */}
    if(member)return null;
    const local=localCompletionSource(context),global=await globalCompletion(context);
    if(!local||!global||local.from!==global.from)return local||global;
    return {...local,options:[...local.options,...global.options]};
  };
}
