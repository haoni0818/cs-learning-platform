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
    if(/^AttributeError/.test(message))return 'Compare the spelling and underscores with the constructor. Has this object received the attribute before the method uses it?';
    if(/^TypeError: .*positional argument/.test(message))return 'Compare the call with the method header. Python supplies the first argument when you call a method on an instance.';
    return '';
  }
  function compare(rows,previous){
    const passed=rows.filter(r=>r.ok).length;
    const fixed=previous?rows.filter((r,i)=>r.ok&&!previous[i]).length:0;
    const lost=previous?rows.filter((r,i)=>!r.ok&&previous[i]).length:0;
    return {passed,fixed,lost,first:rows.findIndex(r=>!r.ok)};
  }
  // In both editors, indent a selection as a block. In particular, pressing
  // Tab after following a line link must never replace the selected method.
  function bindEditor(input,check){
    let leave=false;
    function replace(text,start,end,select=false){
      if(input.value.length+text.length-(end-start)>input.maxLength)return;
      input.setRangeText(text,start,end,select?'select':'end');
      input.focus({preventScroll:true});
      input.dispatchEvent(new Event('input',{bubbles:true}));
      const step=parseFloat(getComputedStyle(input).lineHeight);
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
      if(e.isComposing||input.readOnly)return;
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
    return ()=>indent();
  }
  function lineLink(input,button,host,n){
    if(!Number.isInteger(n)||n<1||n>input.value.split('\n').length)return;
    const jump=button(host,'coach-line','Line '+n,()=>{
      const text=input.value.split('\n');
      const start=text.slice(0,n-1).reduce((sum,s)=>sum+s.length+1,0);
      input.focus({preventScroll:true});
      input.setSelectionRange(start,start+text[n-1].length);
      if(input.wrap==='off'){
        const step=parseFloat(getComputedStyle(input).lineHeight);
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
    function detail(host,row,test){
      const intro=add(host,'div','coach-title');
      add(intro,'strong','',test.name);
      line(intro,row.line);
      const evidence=row.evidence;
      const msg=(row.message||'').replace(/^AssertionError: /,'');
      if(evidence&&['call','expected','actual'].every(k=>typeof evidence[k]==='string')){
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
      add(host,'p','coach-hint',advice(msg)||test.hint);
    }
    function display(result,mark=true){
      report.replaceChildren();
      const root=add(report,'div','code-coach');
      if(result.message){
        const title=add(root,'div','coach-title');
        add(title,'strong','','Check your code');
        line(title,result.line);
        add(root,'p','coach-message',result.message);
        const tip=advice(result.message);
        if(tip)add(root,'p','coach-hint',tip);
      }else if(mark){
        const rows=result.rows;
        if(!Array.isArray(rows)||rows.length!==task.tests.length||rows.some(row=>typeof row?.ok!=='boolean')){
          report.textContent='Checks incomplete. Try again.';return;
        }
        const {passed,fixed,lost,first}=compare(rows,previous);
        previous=rows.map(row=>row.ok);
        const summary=add(root,'div','coach-summary');
        add(summary,'strong','',passed+' / '+rows.length+' checks passed');
        if(fixed)add(summary,'span','coach-fixed',fixed+' fixed');
        if(lost)add(summary,'span','coach-regression',lost+(lost===1?' new issue':' new issues'));
        const track=add(root,'div','coach-meter');
        track.setAttribute('aria-hidden','true');
        for(const row of rows)add(track,'span',row.ok?'passed':'');
        if(first>=0)detail(add(root,'div','coach-focus'),rows[first],task.tests[first]);
        else if(homework)add(root,'p','coach-hint','All checks passed. Your teacher awards the marks.');
        const list=add(root,'details','coach-list');
        add(list,'summary','',first<0?'Review checks':'Other checks ('+(rows.length-1)+')');
        rows.forEach((row,i)=>{
          if(i===first)return;
          const test=task.tests[i];
          if(row.ok)add(list,'div','coach-pass','✓  '+test.name);
          else{
            const item=add(list,'details','coach-more');
            add(item,'summary','',test.name+' · Review');
            detail(item,row,test);
          }
        });
        if(!homework)onPassed?.(passed,summary);
      }else add(root,'strong','','Run complete');
      if(result.output){
        if(mark){
          const output=add(root,'details','coach-list');
          add(output,'summary','','Printed output');
          add(output,'pre','oop-output',result.output);
        }else add(root,'pre','oop-output',result.output);
      }else if(!mark&&!result.message)add(root,'p','','No output. Use print() to inspect values or Check code to run the tests.');
    }
    return {display,reset(){previous=null;report.replaceChildren();}};
  }
  return Object.freeze({create,bindEditor,lineLink});
})();
