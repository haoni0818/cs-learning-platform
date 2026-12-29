'use strict';
window.AnswerEditors=(()=>{
  const el=(p,tag,cls='',text='')=>{
    const x=document.createElement(tag);x.className=cls;x.textContent=text;p.append(x);return x;
  };
  function button(p,text,fn,cls=''){
    const b=el(p,'button',cls,text);b.type='button';b.onclick=fn;return b;
  }
  const contributor='Jenny Jia · Class of 2028';
  // UI attribution only. Keep student records, reports and exports independent.
  function contributorAvatar(size){
    const img=document.createElement('img');
    img.alt='';img.className='sd-avatar';img.width=img.height=size;
    img.onerror=()=>img.remove();
    img.src='./jenny-jia.webp';
    return img;
  }
  function credit(host,feature){
    const line=el(host,'small','sd-credit');
    line.append(contributorAvatar(24));
    const label=el(line,'span','',feature+' by ');
    el(label,'strong','','Jenny Jia');
    label.append(' · Class of 2028');
    return line;
  }
  function plain(area){
    area.spellcheck=false;area.autocomplete='off';area.autocapitalize='off';
    area.setAttribute('autocorrect','off');area.setAttribute('data-gramm','false');
    area.setAttribute('data-lt-active','false');area.setAttribute('data-gramm_editor','false');
  }
  const step='    ';
  function statement(line){
    return line.replace(/"[^"]*"|'[^']*'/g,'?').split('//')[0].trim().toUpperCase();
  }
  function opener(s){
    const m=s.match(/^(?:(?:PUBLIC|PRIVATE)\s+)?(IF|FOR|WHILE|REPEAT|CASE|FUNCTION|PROCEDURE|TYPE|CLASS)\b/);
    if(!m||m[1]==='TYPE'&&s.includes('='))return '';
    return m[1];
  }
  function closes(s){
    if(/^(ELSE|ELSEIF|THEN)\b/.test(s))return 'IF';
    if(/^OTHERWISE\b/.test(s))return 'CASE';
    if(/^UNTIL\b/.test(s))return 'REPEAT';
    if(/^NEXT\b/.test(s))return 'FOR';
    return s.match(/^END\s*(IF|WHILE|CASE|FOR|PROCEDURE|FUNCTION|TYPE|CLASS)\b/)?.[1];
  }
  const space=line=>line.match(/^[ \t]*/)[0];
  // Resolve closing words against the actual indentation of their opener.
  function indentation(before){
    const lines=before.split('\n'),line=lines.pop(),s=statement(line);
    let current=space(line);
    const match=closes(s);
    if(match){
      const stack=[];
      for(const l of lines){
        const t=statement(l),start=opener(t);
        if(start)stack.push({type:start,pad:space(l)});
        else if(/^(?:END|NEXT\b|UNTIL\b)/.test(t)&&closes(t)&&stack.at(-1)?.type===closes(t))stack.pop();
      }
      const start=stack.reverse().find(o=>o.type===match);
      if(start)current=start.pad+(/^OTHERWISE\b/.test(s)?step:'');
    }
    const more=(opener(s)&&(!/^IF\b/.test(s)||/\bTHEN$/.test(s)))||
      /^(ELSE|ELSEIF|THEN)\b/.test(s)||/^(OTHERWISE|[^:]+:)$/.test(s);
    return {current,next:current+(more?step:'')};
  }
  function code(area){
    plain(area);area.classList.add('sd-code');area.wrap='off';
    area.placeholder='Write your pseudocode here…';area.rows=12;
    const bar=document.createElement('div');bar.className='sd-symbols';
    bar.setAttribute('role','group');bar.setAttribute('aria-label','CIE pseudocode symbols');
    (area.closest('label')||area).before(bar);
    const locked=()=>area.disabled||area.readOnly;
    function insert(text,a=area.selectionStart,b=area.selectionEnd){
      if(locked()||area.maxLength>=0&&area.value.length-b+a+text.length>area.maxLength)return false;
      area.focus({preventScroll:true});area.setSelectionRange(a,b);
      // Use the native editing history where supported.
      if(!document.execCommand?.('insertText',false,text)){
        area.setRangeText(text,a,b,'end');
        area.dispatchEvent(new Event('input',{bubbles:true}));
      }
      return true;
    }
    function indent(out){
      const a=area.selectionStart,b=area.selectionEnd,v=area.value;
      if(a===b&&!out)return insert(step);
      const start=v.slice(0,a).lastIndexOf('\n')+1;
      const end=b>a&&v[b-1]==='\n'?b-1:b;
      const cut=v.slice(start,end),lines=cut.split('\n');
      const result=lines.map(l=>out?l.replace(/^(\t| {1,4})/,''):step+l);
      if(result.join('\n')===cut)return;
      if(insert(result.join('\n'),start,end)){
        const left=Math.max(start,a+result[0].length-lines[0].length);
        area.setSelectionRange(left,b+result.join('\n').length-cut.length);
      }
    }
    for(const [symbol,title] of [['←','Assign'],['<>','Not equal to'],['<=','Less than or equal to'],['>=','Greater than or equal to'],['DIV','Integer division'],['MOD','Remainder'],['AND','Logical AND'],['OR','Logical OR'],['NOT','Logical NOT'],['&','Concatenate']]){
      const b=button(bar,symbol,()=>insert(symbol));b.title=title;
    }
    const keys=el(bar,'span','sd-indent');
    button(keys,'⇤',()=>indent(true)).title='Decrease indent';
    button(keys,'⇥',()=>indent(false)).title='Increase indent';
    for(const b of bar.children)b.onmousedown=e=>e.preventDefault();
    el(bar,'small','','Auto-indent on Enter · Shift + Tab to outdent · No autocomplete');
    function newline(e){
      const a=area.selectionStart,v=area.value.slice(0,a),line=v.slice(v.lastIndexOf('\n')+1);
      const {current,next}=indentation(v);
      e.preventDefault();
      if(current===space(line))insert('\n'+next);
      else insert(current+line.trimStart()+'\n'+next,a-line.length);
    }
    // On touch keyboards there may be no Enter keydown.
    area.onbeforeinput=e=>{
      if(!locked()&&!e.isComposing&&e.cancelable&&e.inputType==='insertLineBreak')newline(e);
    };
    let escape=false;
    area.onkeydown=e=>{
      if(locked()||e.isComposing||e.keyCode===229||e.altKey||e.ctrlKey||e.metaKey)return;
      const skip=escape;escape=e.key==='Escape';
      if(e.key==='Tab'&&!skip){
        e.preventDefault();indent(e.shiftKey);
      }else if(e.key==='Enter')newline(e);
    };
    function align(e){
      if(locked()||e.isComposing||e.inputType!=='insertText'||e.data?.length!==1)return;
      const a=area.selectionStart,before=area.value.slice(0,a),line=before.slice(before.lastIndexOf('\n')+1);
      if(!/^(ELSE|ELSEIF|OTHERWISE|NEXT|UNTIL|END\s*(IF|FOR|CASE|WHILE|TYPE|FUNCTION|PROCEDURE|CLASS))$/i.test(line.trim())||
        /\w/.test(area.value.charAt(a)))return;
      const pad=space(line),{current}=indentation(before);
      if(pad.length>current.length)area.setRangeText(current,a-line.length,a-line.length+pad.length,'preserve');
    }
    area.addEventListener('input',align,true);
    const sync=()=>{for(const b of bar.querySelectorAll('button'))b.disabled=locked();};
    const observer=new MutationObserver(sync);
    observer.observe(area,{attributes:true,attributeFilter:['disabled','readonly']});sync();
    return ()=>{observer.disconnect();bar.remove();area.removeEventListener('input',align,true);
      area.classList.remove('sd-code');area.wrap='soft';area.onkeydown=area.onbeforeinput=null;};
  }
  function replace(area,value){
    if(area.disabled||area.readOnly||value.length>4000)return false;
    area.value=value;area.dispatchEvent(new Event('input',{bubbles:true}));return true;
  }

  // Store readable strings in the existing answer field. Never replace
  // legacy prose merely because a different input mode was selected.
  function encodeBlanks(values){
    return values.length===1?values[0]:
      values.map((x,k)=>x.trim()?'['+(k+1)+'] '+x:'').filter(Boolean).join('\n');
  }
  function readBlanks(raw,n){
    if(n===1)return /[\r\n]/.test(raw)?null:[raw];
    const values=Array(n).fill('');
    if(!raw)return values;
    for(const line of raw.split('\n')){
      const m=line.match(/^\[([1-9]\d*)\] (.+)$/);
      if(!m||+m[1]>n)return null;
      values[+m[1]-1]=m[2];
    }
    return encodeBlanks(values)===raw?values:null;
  }
  function matchable(raw,nLeft,nRight){
    let previous=-1;
    return !raw||raw.split('\n').every(line=>{
      const m=line.match(/^([A-Z]) → ([1-9]\d*)$/);
      if(!m)return false;
      const i=m[1].charCodeAt(0)-65;
      if(i<=previous||i>=nLeft||+m[2]>nRight)return false;
      previous=i;
      return true;
    });
  }
  // A split answer owns its own pairs and serialisation. The original
  // single-match editor continues to read and write the full text field.
  function linkBoard(host,area,left,right,height,labels=false,multi=null){
    const links=new Map(),nodes=[],svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
    svg.setAttribute('viewBox','0 0 1000 '+height);svg.setAttribute('preserveAspectRatio','none');
    svg.setAttribute('aria-hidden','true');
    host.append(svg);let selected=null;
    const colours=['#00846a','#7763c9','#c07d20','#2878b6'];
    const locked=()=>area.disabled||area.readOnly||multi?.locked();
    function wire(i,end,z){
      const a=left[i],x=a.x+a.w,y=a.y+a.h/2;
      const path=document.createElementNS(svg.namespaceURI,'path');
      const bend=Math.min(108,Math.max(0,(end-x)/2));
      path.setAttribute('d','M'+x+' '+y+' C'+(x+bend)+' '+y+' '+(end-bend)+' '+z+' '+end+' '+z);
      path.setAttribute('stroke',colours[i%4]);svg.append(path);
      return path;
    }
    function redraw(){
      const pairs=multi?multi.pairs():[...links];
      svg.replaceChildren();
      for(const [i,j] of pairs){
        const b=right[j];
        wire(i,b.x,b.y+b.h/2);
      }
      for(const {side,i,b} of nodes){
        b.classList.toggle('sd-active',selected===i&&!side);
        if(!side)b.setAttribute('aria-pressed',String(selected===i));
        const pair=pairs.find(p=>p[side]===i);
        b.classList.toggle('sd-connected',!!pair);
        b.style.setProperty('--cord',colours[(pair?.[0]??i)%4]);
      }
      multi?.render(pairs,selected);
    }
    function dragFrom(b,i){
      let preview,dragged=false;
      b.onpointerdown=e=>{
        if(e.pointerType!=='mouse'||e.button!==0||locked())return;
        dragged=false;
        b.setPointerCapture(e.pointerId);
      };
      b.onpointermove=e=>{
        if(!b.hasPointerCapture(e.pointerId)||e.pointerType!=='mouse')return;
        if(!dragged&&document.elementFromPoint(e.clientX,e.clientY)===b)return;
        dragged=true;
        const rect=svg.getBoundingClientRect();
        preview?.remove();
        preview=wire(i,(e.clientX-rect.left)*1000/rect.width,(e.clientY-rect.top)*height/rect.height);
        preview.setAttribute('stroke-dasharray','7 5');
      };
      b.onlostpointercapture=()=>{preview?.remove();preview=null;};
      b.onpointerup=e=>{
        if(e.pointerType!=='mouse'||!b.hasPointerCapture(e.pointerId)||locked())return;
        const target=document.elementFromPoint(e.clientX,e.clientY);
        const hit=nodes.find(n=>n.side&&n.b===target);
        if(hit){dragged=true;selected=null;multi.toggle(i,hit.i);}
      };
      // Pointer capture dispatches a click on the starting box after a drag.
      b.addEventListener('click',e=>{
        if(dragged&&e.detail)e.stopImmediatePropagation();
        dragged=false;
      },true);
    }
    for(const [side,boxes] of [left,right].entries())boxes.forEach((box,i)=>{
      const label=side?String(i+1):String.fromCharCode(65+i);
      const b=button(host,labels?box.label:'',()=>{
        if(locked())return;
        if(multi){
          if(!side){selected=selected===i?null:i;return redraw();}
          if(selected!==null){
            const from=selected;selected=null;multi.toggle(from,i);
          }
          return;
        }
        if(!side&&selected!==i){selected=i;return redraw();}
        if(selected===null){
          selected=[...links.keys()].find(k=>links.get(k)===i)??null;return redraw();
        }
        if(!side||links.get(selected)===i)links.delete(selected);
        else links.set(selected,i);
        selected=null;redraw();
        replace(area,[...links].sort((a,b)=>a[0]-b[0]).map(([a,b])=>String.fromCharCode(65+a)+' → '+(b+1)).join('\n'));
      },'sd-port '+(side?'sd-right':'sd-left'));
      b.setAttribute('aria-label',multi?(side?'Right R':'Left L')+(i+1):(side?'Right ':'Left ')+label+(box.label?' '+box.label:''));
      if(multi&&!side)dragFrom(b,i);
      place(b,box,height);nodes.push({side,i,b});
    });
    if(!multi)for(const m of area.value.matchAll(/^([A-Z]) → (\d+)$/gm)){
      const a=m[1].charCodeAt(0)-65,b=Number(m[2])-1;
      if(left[a]&&right[b])links.set(a,b);
    }
    redraw();
    return {redraw};
  }
  function place(node,b,h){
    Object.assign(node.style,{left:b.x/10+'%',top:b.y/h*100+'%',width:b.w/10+'%',height:b.h/h*100+'%'});
  }
  function blanks(host,area,boxes,h){
    const values=readBlanks(area.value,boxes.length);
    boxes.forEach((b,i)=>{
      const input=el(host,'input','sd-blank');plain(input);input.value=values[i];
      input.setAttribute('aria-label','Blank '+(i+1));place(input,b,h);
      input.oninput=()=>{
        const old=values[i];values[i]=input.value;
        if(!replace(area,encodeBlanks(values)))input.value=values[i]=old;
      };
    });
  }
  function weekly(card,area,q){
    plain(area);
    const {kind,pairs,pieces}=window.Weekly.answerKind(q);
    if(kind==='code')return code(area);
    if(kind==='fill'){
      const n=pieces.length-1;
      const values=readBlanks(area.value,n);
      if(!values)return;
      const prompt=card.querySelector('.wk-text');prompt.replaceChildren();
      pieces.forEach((piece,i)=>{
        prompt.append(piece);if(i===n)return;
        const input=el(prompt,'input','sd-inline');plain(input);input.value=values[i];
        input.setAttribute('aria-label','Blank '+(i+1));
        input.oninput=()=>{
          const old=values[i];values[i]=input.value;
          if(!replace(area,encodeBlanks(values)))input.value=values[i]=old;
        };
      });
      area.hidden=true;area.parentElement.hidden=true;
      return;
    }
    if(kind==='match'){
      if(!matchable(area.value,pairs.length,pairs.length))return;
      const h=pairs.length*105,box=(label,i,x)=>({label,x,w:355,y:i*105+6,h:85});
      const board=el(card,'div','sd-board');board.style.aspectRatio='1000 / '+h;
      area.parentElement.before(board);
      linkBoard(board,area,pairs.map(([l],i)=>box(l,i,0)),pairs.map(([,r],i)=>box(r,i,645)),h,true);
      area.hidden=true;area.parentElement.hidden=true;
      card.querySelector('.wk-text').textContent=q.split('\n').filter(s=>!s.includes('|')).join('\n')+' · Select a box on the left, then one on the right.';
    }
  }
  function preview(host,q){
    host.replaceChildren();
    const card=el(host,'div','sd-sample');
    const prompt=el(card,'p','wk-text',q);
    window.ExamLayout?.written(prompt);
    const area=window.Weekly.field(card,'Your answer','textarea','',4000);
    area.rows=5;weekly(card,area,q);
  }
  return {contributor,contributorAvatar,credit,plain,code,indentation,replace,linkBoard,blanks,weekly,preview,readBlanks,matchable};
})();
