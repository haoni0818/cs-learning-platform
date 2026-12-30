import {EditorState,Compartment,Transaction,Prec} from '@codemirror/state';
import {EditorView,lineNumbers,keymap,highlightActiveLine,highlightActiveLineGutter,placeholder} from '@codemirror/view';
import {defaultKeymap,history,historyKeymap,indentMore,indentLess} from '@codemirror/commands';
import {autocompletion,closeBrackets,closeBracketsKeymap,completionStatus,startCompletion,acceptCompletion} from '@codemirror/autocomplete';
import {indentUnit,bracketMatching} from '@codemirror/language';
import {pythonLanguage} from '@codemirror/lang-python';
import {forEachDiagnostic,setDiagnostics} from '@codemirror/lint';
import {theme,positionInfo} from './theme.mjs';
import {service,completion} from './language.mjs';

const editors=new WeakMap();
let active;
function element(tag,cls,text){
  const el=document.createElement(tag);
  el.className=cls;
  if(text)el.textContent=text;
  if(tag==='button')el.type='button';
  return el;
}
function attach(input,check){
  if(editors.has(input)||!input.isConnected||!('adoptedStyleSheets' in ShadowRoot.prototype))return;
  const box=input.closest('.oop-source,.library-editor')||input;
  const surface=element('div','py-surface');
  const root=surface.attachShadow({mode:'open'});
  const rail=element('div','py-rail'),suggest=element('button','py-suggest','Suggestions');
  suggest.append(element('kbd','','Ctrl + Space'));
  const issue=element('button','py-issue'),location=element('span','py-location');
  issue.hidden=true;
  rail.append(suggest,issue,location);
  const lock=new Compartment(),assist=new Compartment();
  let view,bridge,updating=false,disposed=false;
  const writable=()=>!input.readOnly&&!input.disabled;
  function permission(){
    return [EditorState.readOnly.of(!writable()),EditorView.editable.of(writable())];
  }
  function go(from,to=from){
    if(!view||disposed)return;
    view.dispatch({selection:{anchor:from,head:to},scrollIntoView:true});
    view.focus();
    surface.scrollIntoView({block:'nearest'});
  }
  function status(state){
    const at=state.selection.main.head,line=state.doc.lineAt(at);
    location.textContent='Ln '+line.number+'  ·  Col '+(at-line.from+1);
    let first;
    const choosing=completionStatus(state)&&/\.\w*$/.test(line.text.slice(0,at-line.from));
    forEachDiagnostic(state,(d,from,to)=>{
      if(choosing&&from>=line.from&&to<=line.to)return;
      if(!first&&d.severity==='error')first={from,to,message:d.message.split('\n')[0]};
    });
    issue.hidden=!first;
    suggest.hidden=location.hidden=!!first;
    if(first){
      issue.textContent='Line '+state.doc.lineAt(first.from).number+' · '+first.message;
      issue.onclick=()=>go(first.from,first.to);
    }
  }
  function stop(){
    if(active===stop)active=null;
    if(!bridge)return;
    if(!disposed){
      input.dataset.pythonEditor='basic';
      view.dispatch(setDiagnostics(view.state,[]),{effects:assist.reconfigure([])});
    }
    bridge.close();bridge=null;
  }
  function start(){
    if(disposed||active===stop||!input.isConnected)return;
    active?.();active=stop;
    input.dataset.pythonEditor='loading';
    const failed=()=>{
      if(disposed||active!==stop)return;
      stop();input.dataset.pythonEditor='basic';
      suggest.title='Basic Python suggestions only. Refocus to retry the language service.';
    };
    try{
      bridge=service(()=>{
        if(disposed||active!==stop)return;
        input.dataset.pythonEditor='ready';suggest.title='';
        if(view.hasFocus&&view.state.sliceDoc(0,view.state.selection.main.head).endsWith('.'))startCompletion(view);
      },failed);
      view.dispatch({effects:assist.reconfigure(bridge.extension)});
    }catch{failed();}
  }
  const wasFocused=document.activeElement===input;
  const config=[
    theme,lineNumbers(),highlightActiveLine(),highlightActiveLineGutter(),history(),closeBrackets(),
    pythonLanguage,bracketMatching(),indentUnit.of('    '),EditorState.tabSize.of(4),
    lock.of(permission()),assist.of([]),placeholder(input.placeholder||''),
    EditorView.contentAttributes.of({'aria-label':input.getAttribute('aria-label')||input.labels?.[0]?.textContent||'Python code',
      'aria-description':input.title,autocapitalize:'off',autocorrect:'off',spellcheck:'false'}),
    autocompletion({override:[completion(()=>bridge)],activateOnTypingDelay:65,icons:true,maxRenderedOptions:24,positionInfo}),
    Prec.highest(keymap.of([
      {key:'Mod-Enter',run:()=>{if(writable())check();return true;}},
      {key:'Tab',run:v=>acceptCompletion(v)||indentMore(v),shift:indentLess}
    ])),
    keymap.of([...closeBracketsKeymap,...defaultKeymap,...historyKeymap]),
    EditorState.changeFilter.of(tr=>!tr.docChanged||updating||writable()&&
      (input.maxLength<0||tr.newDoc.length<=input.maxLength)),
    EditorView.updateListener.of(update=>{
      if(update.docChanged&&!updating){
        input.value=update.state.doc.toString();
        const {from,to}=update.state.selection.main;
        input.setSelectionRange(from,to);
        input.dispatchEvent(new Event('input',{bubbles:true}));
      }
      status(update.state);
    }),
    EditorView.domEventHandlers({
      focus:()=>{queueMicrotask(start);},
      beforeinput:(event,editor)=>{
        // Chromium may format a multi-line insertText as styled HTML. Treat
        // it as a plain-text paste, with one undo step and no inline styles.
        if(event.inputType!=='insertText'||!event.cancelable||event.isComposing||
            !event.data?.includes('\n')||!writable())return false;
        event.preventDefault();
        editor.dispatch({...editor.state.replaceSelection(event.data),userEvent:'input.paste',scrollIntoView:true});
        return true;
      }
    })
  ];
  box.after(surface,rail);
  try{
    view=new EditorView({parent:root,root,doc:input.value,
      selection:{anchor:input.selectionStart,head:input.selectionEnd},extensions:config});
  }catch{
    surface.remove();rail.remove();return;
  }
  box.classList.add('py-original');
  const external=()=>{
    if(view.state.doc.toString()===input.value)return;
    updating=true;
    try{view.dispatch({changes:{from:0,to:view.state.doc.length,insert:input.value},
      selection:{anchor:input.selectionStart,head:input.selectionEnd},
      annotations:Transaction.addToHistory.of(false)});}
    finally{updating=false;}
  };
  input.addEventListener('input',external);
  const watch=new MutationObserver(records=>{
    if(!input.isConnected||!surface.isConnected){
      disposed=true;watch.disconnect();view.destroy();stop();
      input.removeEventListener('input',external);editors.delete(input);
      return;
    }
    if(records.some(r=>r.target===input))view.dispatch({effects:lock.reconfigure(permission())});
  });
  watch.observe(document.body,{childList:true,subtree:true});
  watch.observe(input,{attributes:true,attributeFilter:['readonly','disabled']});
  editors.set(input,{go,indent(){view.focus();if(writable())indentMore(view);},focus:()=>view.focus()});
  suggest.onclick=()=>{if(writable()){view.focus();start();startCompletion(view);}};
  status(view.state);
  input.dataset.pythonEditor='basic';
  if(!active||wasFocused)start();
  if(wasFocused)view.focus();
}
window.PythonEditor=Object.freeze({attach,get:input=>editors.get(input)});
