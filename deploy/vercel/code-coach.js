'use strict';
// Shared between Paper 4 practice and the weekly Python questions. Keep
// comparisons inside this editor. Only pass/fail flags survive a recheck.
window.CodeCoach=(()=>{
  function advice(message){
    if(/^TabError/.test(message))return 'Use spaces throughout the block. Use four spaces per level.';
    if(/^IndentationError/.test(message))return 'Check the block above this line. Align statements at the same level and indent the body of each class or method.';
    if(/^SyntaxError/.test(message)){
      if(message.includes("expected ':'"))return 'Finish the class, method or condition header with a colon.';
      if(/never closed|unmatched|closing parenthesis/.test(message))return 'Pair each opening bracket with its closing bracket. Start with the line above the error.';
      if(message.includes('unterminated string'))return 'Check the opening and closing quotes around each string.';
      return 'Check the punctuation on this line and the end of the line above it.';
    }
    if(/^NameError: name 'self'/.test(message))return 'Inside an instance method, put self first in the parameter list. Check that the statement is indented inside the method.';
    if(/^NameError: name 'Type'/.test(message))return 'Python is case-sensitive. To inspect a value, write type(value) with a lowercase t. If Type is your own method, call it on the instance that defines it.';
    if(/^NameError/.test(message))return 'Find the first assignment to this name. Check its spelling, capitalisation and whether the line runs before this use.';
    if(/^UnboundLocalError/.test(message))return 'Trace the path through each branch. Does every path assign this local variable before you read it?';
    if(/^IndexError/.test(message))return 'Print the index and the length just before the failing line. A list with n items has non-negative indices 0 through n − 1.';
    if(/^KeyError/.test(message))return 'Check the key against the dictionary keys. A number and the text containing that number are different keys.';
    if(/^ZeroDivisionError/.test(message))return 'Check the divisor just before the calculation. Can an empty collection or an uninitialised count make it zero?';
    if(/^ValueError/.test(message))return 'Check the value passed into the operation. For example, int() needs digits in a valid integer format.';
    if(/^RecursionError/.test(message))return 'Find the base case. Trace two calls and check that their arguments move closer to it.';
    if(/^AssertionError/.test(message))return 'Write down the expected value and compare it with what your expression actually produced.';
    if(/^AttributeError: 'NoneType'/.test(message))return 'Check where the object came from. A method that ends without return gives you None, even if it changed the object.';
    if(/^AttributeError/.test(message))return 'Compare the spelling and underscores with the constructor. Has this object received the attribute before the method uses it?';
    if(/^TypeError: .*positional argument/.test(message))return 'Compare the call with the method header. Python supplies the first argument when you call a method on an instance.';
    if(/^TypeError: .*not callable/.test(message))return 'Check the name before the parentheses. It may hold a value instead of a function or method.';
    if(/^TypeError/.test(message))return 'Check the types of both values on this line. A digit inside quotes is a string, even if it prints like a number.';
    if(/^NotImplementedError/.test(message))return 'Find the unfinished method in the starter and trace one example by hand before writing its body.';
    if(/^Time limit/.test(message))return 'Trace the stop condition. Make sure the loop variable changes on every path, including before continue.';
    return '';
  }
  function compare(rows,previous){
    const fixed=[],lost=[],remaining=[];
    rows.forEach((row,i)=>{
      if(!row.ok)(previous?.[i]?lost:remaining).push(i);
      else if(previous?.[i]===false)fixed.push(i);
    });
    // Focus on a newly broken case first, even when the total stayed the
    // same. Keep the published check order within each group and on the meter.
    const issues=lost.concat(remaining);
    return {passed:rows.length-issues.length,fixed,lost,issues};
  }
  // All Python surfaces keep a working native input even when the optional
  // local parser is unavailable. Never send source to a completion service.
  let loading;
  function enhance(input,check){
    if(!input.ownerDocument)return;
    window.PythonPractice?.register?.(input);
    if(window.PythonEditor){window.PythonEditor.attach(input,check);return;}
    if(!/^https?:$/.test(window.location?.protocol))return;
    if(!loading)loading=new Promise(resolve=>{
      const script=document.createElement('script');
      script.src='./python-editor.js';
      script.onload=()=>resolve(window.PythonEditor);
      script.onerror=()=>{loading=null;resolve(null);};
      document.head.append(script);
    });
    loading.then(api=>{if(input.isConnected)api?.attach(input,check);});
  }
  // In all editors, indent a selection as a block. In particular, pressing
  // Tab after following a line link must never replace the selected method.
  function bindEditor(input,check){
    let leave=false;
    function replace(text,start,end,select=false){
      if(input.value.length+text.length-(end-start)>input.maxLength)return;
      input.setRangeText(text,start,end,select?'select':'end');
      input.focus({preventScroll:true});
      input.dispatchEvent(new Event('input',{bubbles:true}));
      const step=parseFloat(getComputedStyle(input).lineHeight)||parseFloat(getComputedStyle(input).fontSize)*1.5||24;
      const y=(input.value.slice(0,input.selectionStart).split('\n').length+1)*step;
      if(y>input.scrollTop+input.clientHeight)input.scrollTop=y-input.clientHeight+12;
    }
    function indent(out=false){
      if(input.readOnly)return;
      const start=input.selectionStart,end=input.selectionEnd;
      if(start===end&&!out){replace('    ',start,end);return;}
      const first=start?input.value.lastIndexOf('\n',start-1)+1:0;
      if(start===end){
        const prefix=input.value.slice(first,start).match(/^(?: {1,4}|\t)/);
        if(prefix)replace(input.value.slice(first+prefix[0].length,start),first,start);
        return;
      }
      const last=input.value.indexOf('\n',end-1);
      const stop=last===-1?input.value.length:last;
      const block=input.value.slice(first,stop);
      const text=out?block.replace(/^(?: {1,4}|\t)/gm,''):block.replace(/^/gm,'    ');
      if(text!==block)replace(text,first,stop,true);
    }
    input.onkeydown=e=>{
      if(e.defaultPrevented||e.isComposing||input.readOnly||input.disabled)return;
      const exiting=leave;leave=e.key==='Escape';
      if(e.key==='Enter'&&(e.ctrlKey||e.metaKey)){e.preventDefault();check();return;}
      if(e.altKey||e.ctrlKey||e.metaKey)return;
      if(e.key==='Tab'&&!exiting){
        if(e.shiftKey&&input.selectionStart===input.selectionEnd&&
            !/^[ \t]/.test(input.value.slice(0,input.selectionStart).split('\n').at(-1)))return;
        e.preventDefault();indent(e.shiftKey);return;
      }
      if(e.key!=='Enter'||e.shiftKey)return;
      const line=input.value.slice(0,input.selectionStart).split('\n').at(-1);
      const padding=line.match(/^[ \t]*/)[0]+(line.trimEnd().endsWith(':')?'    ':'');
      if(padding){
        e.preventDefault();
        replace('\n'+padding,input.selectionStart,input.selectionEnd);
      }
    };
    input.title='Tab to indent · Shift+Tab to unindent · Esc then Tab to leave · Ctrl/⌘+Enter to check';
    input.setAttribute('aria-description',input.title);
    enhance(input,check);
    return ()=>{
      const editor=window.PythonEditor?.get(input);
      if(editor)editor.indent();else indent();
    };
  }
  function lineLink(input,button,host,n){
    if(!Number.isInteger(n)||n<1||n>input.value.split('\n').length)return;
    const jump=button(host,'coach-line','Line '+n,()=>{
      const text=input.value.split('\n');
      const start=text.slice(0,n-1).reduce((sum,s)=>sum+s.length+1,0);
      const editor=window.PythonEditor?.get(input);
      if(editor)return editor.go(start,start+text[n-1].length);
      input.focus({preventScroll:true});
      input.setSelectionRange(start,start+text[n-1].length);
      if(input.wrap==='off'){
        const step=parseFloat(getComputedStyle(input).lineHeight)||parseFloat(getComputedStyle(input).fontSize)*1.5||24;
        input.scrollTop=Math.max(0,(n-4)*step);
        input.scrollLeft=0;
        input.dispatchEvent(new Event('scroll'));
      }
      input.scrollIntoView({block:'nearest'});
    });
    jump.setAttribute('aria-label','Go to line '+n+' in your answer');
  }
  function create({input,report,task,add,button,homework=false,onPassed}){
    let previous=null;
    const line=(host,n)=>lineLink(input,button,host,n);
    function hint(host,text){
      if(!text)return;
      const panel=add(host,'details','coach-explain');
      add(panel,'summary','','Show hint');
      add(panel,'p','coach-hint',text);
    }
    function consoleText(host,output,trace){
      const terminal=add(host,'pre','coach-console');
      terminal.setAttribute('aria-label','Python console');
      if(output)add(terminal,'span','',output+(trace&&!output.endsWith('\n')?'\n':''));
      if(trace){
        add(terminal,'span','coach-error',trace);
        // A long printout should never push the exception below the viewport.
        const reveal=()=>{terminal.scrollTop=terminal.scrollHeight;};
        const closed=terminal.closest?.('details:not([open])');
        if(closed)closed.addEventListener('toggle',reveal,{once:true});
        else reveal();
      }
    }
    function detail(host,row,test){
      const intro=add(host,'div','coach-title');
      add(intro,'strong','',test.name);
      line(intro,row.line);
      const evidence=row.evidence;
      const msg=(row.message||'').replace(/^AssertionError: /,'');
      if(row.trace)consoleText(host,'',row.trace);
      else if(evidence&&['call','expected','actual'].every(k=>typeof evidence[k]==='string')){
        const box=add(host,'div','coach-evidence');
        const setup=typeof evidence.setup==='string'?evidence.setup:'';
        const short=setup&&setup.length<=64&&!setup.includes('\n');
        if(setup&&!short){
          const example=add(box,'details','coach-setup');
          add(example,'summary','','Test setup');
          add(example,'code','',setup);
        }
        add(box,'code','coach-call',short?setup+'\n'+evidence.call:evidence.call);
        const values=add(box,'dl','coach-values');
        for(const [key,label] of [['expected','Expected'],['actual','Your result']]){
          const pair=add(values,'div','coach-'+key);
          add(pair,'dt','',label);
          add(add(pair,'dd'),'code','',evidence[key]);
        }
        if(!setup&&msg&&msg!=='AssertionError')add(host,'p','coach-context',msg);
      }else if(msg&&msg!=='AssertionError')add(host,'p','coach-message',msg);
      hint(host,advice(msg)||test.hint);
    }
    function showIssues(root,rows,issues,lost,meter){
      const panels=new Map();
      let pos=0,label,active;
      if(issues.length>1){
        const controls=add(root,'div','coach-navigation');
        label=add(controls,'span','');
        const next=button(controls,'coach-next','Next issue',()=>{
          pos=(pos+1)%issues.length;
          show();
        });
        next.setAttribute('aria-label','Next issue in this check');
      }
      const focus=add(root,'div','coach-focus');
      focus.setAttribute('aria-live','polite');
      focus.setAttribute('aria-atomic','true');
      function show(){
        const i=issues[pos];
        if(label)label.textContent='Issue '+(pos+1)+' of '+issues.length;
        meter.forEach((segment,index)=>{
          if(!rows[index].ok)segment.className=index===i?'selected':'';
        });
        // Keep expanded hints and tracebacks until the student edits or reruns.
        if(active)active.hidden=true;
        active=panels.get(i);
        if(active){active.hidden=false;return;}
        active=add(focus,'div','coach-case');
        panels.set(i,active);
        if(lost.includes(i))add(active,'span','coach-regression','New since last check');
        detail(active,rows[i],task.tests[i]);
      }
      show();
    }
    function display(result,mark=true){
      report.replaceChildren();
      const root=add(report,'div','code-coach');
      if(result.message){
        const title=add(root,'div','coach-title');
        add(title,'strong','','Python console');
        line(title,result.line);
        consoleText(root,result.output,result.trace||result.message);
        hint(root,advice(result.message)||(result.trace?
          'Start with the last line of the traceback. Follow the line number to the failing statement and check the values used there.':''));
        return;
      }else if(mark){
        const rows=result.rows;
        if(!Array.isArray(rows)||rows.length!==task.tests.length||[...rows].some(row=>typeof row?.ok!=='boolean')){
          report.textContent='Checks incomplete. Try again.';return;
        }
        const {passed,fixed,lost,issues}=compare(rows,previous);
        previous=rows.map(row=>row.ok);
        const summary=add(root,'div','coach-summary');
        add(summary,'strong','',passed+' / '+rows.length+' checks passed');
        if(fixed.length)add(summary,'span','coach-fixed',fixed.length+' fixed'+
          (fixed.length<=2?' · '+fixed.map(i=>task.tests[i].name).join(' · '):''));
        const track=add(root,'div','coach-meter');
        track.setAttribute('aria-hidden','true');
        const meter=rows.map(row=>add(track,'span',row.ok?'passed':''));
        if(issues.length)showIssues(root,rows,issues,lost,meter);
        else if(homework)add(root,'p','coach-hint','All checks passed. Your teacher awards the marks.');
        if(passed){
          const list=add(root,'details','coach-list');
          add(list,'summary','',issues.length?'Passed checks ('+passed+')':'Review checks');
          rows.forEach((row,i)=>{
            if(row.ok)add(list,'div','coach-pass',(fixed.includes(i)?'Fixed · ':'✓  ')+task.tests[i].name);
          });
        }
        if(!homework)onPassed?.(passed,summary);
      }else add(root,'strong','','Run complete');
      if(result.output){
        if(mark){
          const output=add(root,'details','coach-list');
          add(output,'summary','','Printed output');
          consoleText(output,result.output);
        }else consoleText(root,result.output);
      }else if(!mark&&!result.message)add(root,'p','','No output. Use print() to inspect values or Check code to run the tests.');
    }
    return {display,reset(){previous=null;report.replaceChildren();}};
  }
  return Object.freeze({create,bindEditor,lineLink});
})();
