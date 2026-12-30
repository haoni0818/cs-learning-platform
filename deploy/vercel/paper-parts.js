'use strict';
// Reading positions and answer formats for the eight reviewed Week 1 scans.
// Never store the scans or a second draft. PaperPack still owns the original
// one-string-per-question format, save guards, conflicts and submissions.
window.PaperParts=(()=>{
  const layouts={
    '9618_s24_13_q1':[1429,1756,[
      ['(a)',4,0,'Four blanks in order',2],
      ['(b)',1,345,'Hexadecimal'],
      ['(c)',1,530,'Meaning of overflow',2],
      ['(d)(i)',1,714,'Bits for ASCII, extended ASCII and Unicode'],
      ['(d)(ii)',2,1215,'How the word is represented',2]
    ]],
    '9618_w22_13_q9':[1325,984,[
      ['(a)(i)',1,0,'Hexadecimal'],
      ['(a)(ii)',1,337,'Denary'],
      ['(b)',2,640,'Two benefits of BCD',3]
    ]],
    '9618_w23_12_q3':[1325,1593,[
      ['(a)',1,0,'One difference between the units',2],
      ['(b)(i)',1,193,'12-bit two’s complement'],
      ['(b)(ii)',1,478,'BCD to denary'],
      ['(b)(iii)',1,818,'Unsigned binary to denary'],
      ['(c)',2,1127,'Application and justification',2]
    ]],
    '9618_s25_12_q2':[1429,1738,[
      ['(a)',2,0,'12-bit binary and hexadecimal',2],
      ['(b)(i)',1,305,'Denary'],
      ['(b)(ii)',2,523,'Smallest and largest 8-bit patterns',2],
      ['(c)',2,855,'Application and justification',2]
    ]],
    '9618_s22_11_q1':[1325,1306,[
      ['(a)',1,0,'Difference between the units'],
      ['(b)',1,238,'Working and 8-bit answer',2],
      ['(c)',2,499,'Working and hexadecimal answer',3],
      ['(d)',1,916,'Unsigned binary sum']
    ]],
    '9618_s23_12_q4':[1325,1320,[
      ['(a)',1,0,'Number of distinct values'],
      ['(b)',2,229,'One’s complement · working and answer',3],
      ['(c)',2,650,'Denary · working and answer',3],
      ['(d)',1,1150,'Result of the logical shift']
    ]],
    '9618_s26_13_q6':[1429,3138,[
      ['(a)',4,0,'Match the boxes','match'],
      ['(b)',2,1375,'Binary addition · show all working',3],
      ['(c)',1,1764,'Denary'],
      ['(d)',1,1983,'Choose one box from the top','choice']
    ]],
    '9618_w25_11_q1':[1429,3494,[
      ['(a)(i)',1,0,'Hexadecimal'],
      ['(a)(ii)',1,310,'BCD'],
      ['(a)(iii)',2,560,'Working and denary answer',3],
      ['(b)(i)',1,1750,'8-bit addition'],
      ['(b)(ii)',2,2284,'Name and describe the error',2]
    ]]
  };
  // x, y, width, height in original scan pixels. Labels on split fields
  // also identify their values in the existing plain-text submission.
  const spaces={
    '9618_s24_13_q1':[
      [[474,57,348,45,'Blank 1'],[266,119,347,45,'Blank 2'],[496,181,348,45,'Blank 3'],[266,244,347,45,'Blank 4']],
      [[231,394,1031,112]], [[231,581,1031,112]],
      [[627,962,501,62,'Row 1'],[627,1033,501,61,'Row 2'],[627,1103,501,60,'Row 3']], [[290,1266,972,237]]
    ],
    '9618_w22_13_q9':[
      [[380,251,583,50]], [[380,570,583,50]], [[349,695,957,113,'Benefit 1'],[349,820,957,112,'Benefit 2']]
    ],
    '9618_w23_12_q3':[
      [[231,57,1031,112]], [[385,431,877,50]], [[385,743,877,50]], [[385,1055,877,50]],
      [[371,1180,935,112,'Application'],[378,1305,928,237,'Justification']]
    ],
    '9618_s25_12_q2':[
      [[319,144,987,50,'Binary'],[393,207,913,50,'Hexadecimal']], [[290,363,972,175]],
      [[400,644,906,50,'Smallest'],[385,706,921,50,'Largest']],
      [[371,862,935,50,'Application'],[378,924,928,113,'Justification']]
    ],
    '9618_s22_11_q1':[
      [[231,119,1031,113]], [[334,306,972,113,'Working'],[326,431,553,50,'Answer']],
      [[334,556,972,237,'Working'],[326,806,553,50,'Answer']], [[323,1165,283,65]]
    ],
    '9618_s23_12_q4':[
      [[231,119,1031,50]], [[334,306,972,238,'Working'],[327,556,979,50,'Answer']],
      [[334,774,972,238,'Working'],[327,1024,979,50,'Answer']], [[231,1250,1031,50]]
    ],
    '9618_s26_13_q6':[null, [[282,1566,958,188]], [[231,1818,1031,113]], null],
    '9618_w25_11_q1':[
      [[290,207,972,50]], [[290,487,972,50]], [[393,737,913,237,'Working'],[451,987,363,50,'Answer']],
      [[592,1995,245,65]], [[290,2337,972,237]]
    ]
  };
  function combine(fields,values){
    if(fields.length===1)return values[0];
    return fields.flatMap((field,j)=>values[j].trim()?[field[4]+': '+values[j]]:[]).join('\n');
  }
  function split(fields,value){
    if(fields.length===1)return [value];
    const values=fields.map(()=>'');
    let current=-1;
    if(value)for(const line of value.split('\n')){
      const j=fields.findIndex(f=>line.startsWith(f[4]+': '));
      if(j>=0){
        if(j<=current)return null;
        current=j;values[j]=line.slice(fields[j][4].length+2);
      }else if(current<0)return null;
      else values[current]+='\n'+line;
    }
    return combine(fields,values)===value?values:null;
  }
  function layout(item){
    const spec=layouts[item.id];
    if(!spec||spec[0]!==item.width||spec[1]!==item.height||
        spec[2].reduce((sum,p)=>sum+p[1],0)!==item.marks)return null;
    return spec[2];
  }
  function encode(parts,values){
    return parts.map(([tag],i)=>values[i].trim()?tag+' '+values[i]:'').filter(Boolean).join('\n');
  }
  const rowPattern=/^L([1-4]) -> R[1-6](, R[1-6])*$/;
  function matches(text){
    if(!text)return [];
    const rows=text.split('\n');
    if(rows.length>4||!rows.every(row=>rowPattern.test(row))||
        new Set(rows.map(row=>row[1])).size!==rows.length)return null;
    const keys=rows.flatMap(row=>row.slice(6).split(', ').map(r=>row.slice(0,2)+r));
    return keys.join()===Array.from(new Set(keys)).sort().join()?keys:null;
  }
  function decode(parts,raw){
    const values=parts.map(()=>'');
    // Only split a previous answer if it reassembles byte for byte.
    if(raw)for(const line of raw.split(/\n(?=\([a-d]\))/)){
      const i=parts.findIndex(([tag])=>line.startsWith(tag+' '));
      if(i<0)return null;
      values[i]=line.slice(parts[i][0].length+1);
      if(parts[i][4]==='match'&&!matches(values[i]))return null;
      if(parts[i][4]==='choice'&&!/^Box [1-4] from the top$/.test(values[i]))return null;
    }
    return encode(parts,values)===raw?values:null;
  }
  function missing(item,raw){
    const parts=layout(item),values=parts&&decode(parts,raw);
    if(!values||!raw.trim())return [];
    return parts.flatMap(([tag,,,,kind],i)=>{
      const fields=spaces[item.id][i];
      const incomplete=fields?.length>1&&split(fields,values[i])?.some(value=>!value.trim());
      return !values[i].trim()||incomplete||(kind==='match'&&values[i].split('\n').length<4)?[tag]:[];
    });
  }

  // Box centres on the reviewed 1429 x 3138 scan, in printed order.
  const leftY=[327,454,580,707],rightY=[201,327,454,580,707,833],tickY=[2105,2167,2230,2292];
  function markers(layer,add){
    const place=(prefix,x,ys)=>ys.forEach((y,i)=>{
      const tag=add(layer,'span','',prefix+(i+1));
      tag.setAttribute('aria-hidden','true');
      tag.style.left=x/1429*100+'%';
      tag.style.top=y/3138*100+'%';
    });
    place('L',129,leftY);
    place('R',1299,rightY);
    place('',186,tickY);
  }
  function matrix(host,text,add,button,layer,area){
    const selected=matches(text);
    const editors=window.AnswerEditors;
    const grid=add(host,'details','hw-match-grid');
    add(grid,'summary','','Use checkbox grid');
    const table=add(grid,'table','hw-match');
    table.setAttribute('aria-label','Match left and right boxes');
    const titles=add(add(table,'thead'),'tr');
    add(titles,'td','','');
    for(let j=1;j<=6;j++)add(titles,'th','','R'+j).scope='col';
    const body=add(table,'tbody'),inputs=[];
    for(let i=1;i<=4;i++){
      const tr=add(body,'tr');
      add(tr,'th','','L'+i).scope='row';
      const cells=[];
      for(let j=1;j<=6;j++){
        const box=add(add(add(tr,'td'),'label'),'input');
        box.type='checkbox';box.checked=selected.includes('L'+i+'R'+j);
        box.setAttribute('aria-label','L'+i+' to R'+j);
        cells.push(box);
      }
      inputs.push(cells);
    }
    if(editors?.linkBoard){
      const wire=add(layer,'div','sd-layer hw-wire');
      wire.setAttribute('role','group');
      wire.setAttribute('aria-label','Part (a). Select a left box and then a right box. Repeat a pair to remove it.');
      const panel=add(host,'div','hw-links');
      grid.before(panel);
      add(panel,'p','pp-note','Tap a left box on the paper, then a right box. You can connect each box more than once.');
      const status=add(panel,'div','hw-link-status');
      status.setAttribute('role','status');
      const list=add(panel,'div','hw-link-list');
      editors.credit?.(host,'Matching tool');
      const locked=()=>area.disabled||area.readOnly||!wire.isConnected||host.closest('fieldset').disabled;
      function toggle(i,j){
        if(locked())return;
        const cell=inputs[i][j];
        cell.checked=!cell.checked;
        cell.dispatchEvent(new Event('input',{bubbles:true}));
      }
      // The accessible grid is the single source of truth, including for
      // old drafts. Every edit goes through the same guarded input event.
      const scale=1000/1429;
      const boxes=(x,w,ys)=>ys.map(y=>({x:x*scale,y:(y-47)*scale,w:w*scale,h:94*scale}));
      const board=editors.linkBoard(wire,area,boxes(173,339,leftY),boxes(814,441,rightY),3138*scale,false,{
        locked,toggle,
        pairs:()=>inputs.flatMap((row,i)=>row.flatMap((cell,j)=>cell.checked?[[i,j]]:[])),
        render(pairs,from){
          status.textContent=from!==null?'L'+(from+1)+' selected. Choose a right box.':
            pairs.length?'Repeat a pair or tap × to remove a line.':'No connections yet.';
          list.replaceChildren();
          for(const [i,j] of pairs){
            const a='L'+(i+1),b='R'+(j+1);
            const remove=button(list,'hw-unlink',a+' → '+b+' ×',()=>toggle(i,j));
            remove.setAttribute('aria-label','Remove '+a+' to '+b);
          }
        }
      });
      table.addEventListener('input',board.redraw);
    }else{
      grid.open=true;
      add(host,'p','pp-note','For each left box, select all matching right boxes.');
    }
    return ()=>inputs.map((row,i)=>{
      const chosen=row.flatMap((box,j)=>box.checked?['R'+(j+1)]:[]);
      return chosen.length?'L'+(i+1)+' -> '+chosen.join(', '):'';
    }).filter(Boolean).join('\n');
  }
  function choice(host,text,add,button){
    const row=add(host,'div','hw-choice');
    for(let i=1;i<=4;i++){
      const label=add(row,'label'),radio=add(label,'input');
      radio.type='radio';radio.name='paper-choice';radio.value='Box '+i+' from the top';
      radio.checked=radio.value===text;
      add(label,'span','','Box '+i);
    }
    button(row,'pp-link','Clear choice',()=>{
      const selected=row.querySelector('input:checked');
      if(!selected)return;
      selected.checked=false;
      selected.dispatchEvent(new Event('input',{bubbles:true}));
    });
    return ()=>row.querySelector('input:checked')?.value||'';
  }
  async function fingerprint(parts){
    try{
      const data=await window.crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(parts)));
      return [...new Uint8Array(data)].map(n=>n.toString(16).padStart(2,'0')).join('');
    }catch{return null;}
  }
  // A review can suggest a starting position. Only explicit, validated
  // submarks qualify, and a suggestion never becomes a saved cursor.
  function reviewStart(item,row){
    if(!row||!item||row.mark>=item.marks)return;
    const result=window.PaperFocus?.feedback?.(item.id,row.mark,item.marks,row.comment);
    const gap=result?.lines.find(line=>line.score<line.max);
    if(!gap?.key)return;
    const index=layout(item)?.findIndex(([tag,max])=>tag.replace(/[()]/g,'')===gap.key&&max===gap.max);
    if(index>=0)return [index,0];
  }
  // Each tab keeps only an opaque draft fingerprint and numeric positions.
  // A different account, paper or draft revision cannot reuse this record.
  function places(scope,draft){
    const key='cs-paper-place-v1',map=new Map();
    let latest=0,reset=false;
    const draftToken=value=>value?fingerprint([scope,value.base,value.updated]):Promise.resolve();
    let marker=draftToken(draft);
    const loaded=marker.then(token=>{
      if(!token||reset)return;
      try{
        const saved=JSON.parse(window.sessionStorage.getItem(key));
        if(saved?.token!==token||!Array.isArray(saved.rows))return;
        for(const row of saved.rows.slice(0,8)){
          if(Array.isArray(row)&&row.length===3&&row.every(n=>Number.isInteger(n)&&n>=0&&n<8)&&
              !map.has(row[0]))map.set(row[0],row.slice(1));
        }
      }catch{}
    });
    async function persist(){
      const seq=++latest;
      const token=await marker;
      await loaded;
      if(!token||seq!==latest||!map.size)return;
      try{
        const rows=[...map].map(([n,[i,j]])=>[n,i,j]);
        window.sessionStorage.setItem(key,JSON.stringify({token,rows}));
      }catch{}
    }
    return {
      paperToken:()=>fingerprint([scope]),
      updated(value,replace=false){
        const previous=marker;
        marker=draftToken(value);
        if(!value||replace){
          const seq=++latest;
          reset=true;map.clear();
          return previous.then(token=>{
            if(!token||seq!==latest)return;
            try{
              const store=window.sessionStorage;
              if(JSON.parse(store.getItem(key))?.token===token)store.removeItem(key);
            }catch{}
          });
        }
        return persist();
      },
      forQuestion(n,item,review){
        return {
          set(i,j){map.set(n,[i,j]);return persist();},
          async get(){await loaded;return map.get(n)??reviewStart(item,review);}
        };
      }
    };
  }
  function mount({item,area,add,button,toolsRow,frame,place:position}){
    const parts=layout(item);
    if(!parts)return;
    const canvas=frame.querySelector('canvas');
    const label=area.closest('.pp-response').querySelector('.pp-answer-line label');
    const jump=add(frame.parentNode,'div','hw-jump');
    frame.before(jump);
    add(jump,'span','',item.height>3000?'Two pages':'View part');
    const links=[];
    let touched=false,selected,blank=0;
    function mark(i,j=0,remember=true){
      selected=i;blank=j;
      links.forEach((b,k)=>{
        if(k===i)b.setAttribute('aria-current','location');
        else b.removeAttribute('aria-current');
      });
      for(const node of layer.querySelectorAll('[data-paper-part]')){
        node.classList.toggle('hw-current-blank',+node.dataset.paperPart===i&&+node.dataset.blank===j);
      }
      if(remember){touched=true;position?.set(i,j);}
    }
    function reveal(i,j=0,remember=true){
      mark(i,j,remember);
      const target=layer.querySelector('.hw-current-blank');
      let top=canvas.clientHeight*parts[i][2]/item.height;
      if(target){
        const bottom=target.getBoundingClientRect().bottom-canvas.getBoundingClientRect().top;
        top=Math.max(top,bottom-frame.clientHeight+16);
      }
      frame.scrollTop=top;
      frame.scrollLeft=0;
    }
    for(const [i,[tag]] of parts.entries()){
      const link=button(jump,'',tag,()=>{
        reveal(i);
        frame.focus({preventScroll:true});
        frame.scrollIntoView({block:'nearest'});
      });
      link.setAttribute('aria-label','View part '+tag);
      links.push(link);
    }
    const grid=frame.closest('.hw-paper-grid');
    const layer=add(frame,'div','hw-scan-keys');
    function track(e){
      const field=e.target.closest('[data-paper-part]');
      if(field)mark(+field.dataset.paperPart,+field.dataset.blank);
      else if(e.target.closest('.hw-wire'))mark(0);
    }
    layer.addEventListener('focusin',track);
    layer.addEventListener('input',track);
    layer.addEventListener('pointerdown',track);
    for(const type of ['wheel','pointerdown','keydown'])frame.addEventListener(type,()=>{touched=true;});
    layer.style.width=canvas.style.width;
    layer.style.aspectRatio=item.width+' / '+item.height;
    if(parts[0][4]==='match')markers(layer,add);
    const tools=add(jump,'div','hw-write-tools');
    const mode=button(tools,'hw-toggle','By part',()=>{
      touched=true;
      if(grid.classList.contains('hw-on-paper')){
        leavePaper();
        hint.textContent='Answer each part below.';
      }else build(true);
    });
    const instruction=add(frame.parentNode,'p','hw-write-help');
    frame.before(instruction);
    const notice=add(frame.parentNode,'div','hw-write-error');
    notice.setAttribute('role','alert');
    frame.before(notice);
    const dispose=window.ConceptBook?.paper({frame,canvas,item,host:tools,layer});
    if(dispose){
      const previous=frame.dispose;
      frame.dispose=()=>{dispose();previous?.();};
    }
    const box=add(area.parentNode,'fieldset','hw-paper-parts');
    box.setAttribute('aria-label','Answer by part');
    const top=add(area.parentNode,'div','hw-paper-mode');
    toolsRow.before(top);
    area.after(box);
    const hint=add(top,'small','pp-note');
    const toggle=button(top,'hw-toggle','',()=>{
      touched=true;
      if(box.hidden)build(false);
      else plain();
    });
    function leavePaper(){
      grid.classList.remove('hw-on-paper');
      layer.querySelector('.hw-writes')?.remove();
      mode.textContent='On paper';
      instruction.hidden=true;
      notice.textContent='';
      label.textContent='Your answer';
    }
    function plain(){
      leavePaper();
      layer.querySelector('.hw-wire')?.remove();
      box.hidden=true;area.hidden=toolsRow.hidden=false;
      label.htmlFor=area.id;
      toggle.textContent='By part';
      mode.hidden=toggle.hidden=!decode(parts,area.value);
      hint.textContent=toggle.hidden?'Original text layout preserved.':'Label each part on a new line.';
    }
    area.addEventListener('input',()=>{if(box.hidden)plain();});
    function build(onPaper){
      const values=decode(parts,area.value);
      if(!values)return plain();
      leavePaper();
      layer.querySelector('.hw-wire')?.remove();
      box.replaceChildren();
      mode.hidden=box.hidden=toggle.hidden=false;area.hidden=toolsRow.hidden=true;
      toggle.textContent='Plain text';
      hint.textContent='Answer each part below.';
      const readers=parts.map(([tag,points,,name,kind],i)=>{
        const group=add(box,'div','hw-paper-group');
        const title=add(group,'div','hw-paper-label');
        add(title,'strong','',tag);
        add(title,'span','',name);
        add(title,'small','',points+(points===1?' mark':' marks'));
        group.addEventListener('focusin',()=>reveal(i));
        if(kind==='match'){
          group.classList.add('hw-matching');
          return matrix(group,values[i],add,button,layer,area);
        }
        if(kind==='choice')return choice(group,values[i],add,button);
        const field=add(group,'textarea');
        field.rows=kind||1;field.value=values[i];
        field.autocomplete='off';field.autocapitalize='off';field.spellcheck=false;
        field.setAttribute('aria-label',tag+' '+name);
        return ()=>field.value;
      });
      const first=box.querySelector('textarea,input');
      if(first.tagName==='TEXTAREA')label.htmlFor=first.id='pp-first-field';
      else label.removeAttribute('for');
      box.oninput=()=>{
        const next=readers.map(read=>read());
        const encoded=encode(parts,next);
        if(encoded.length>area.maxLength){
          build(grid.classList.contains('hw-on-paper'));
          notice.textContent='This question has a 4,000 character limit. The last edit was not saved.';
          return;
        }
        notice.textContent='';
        area.value=encoded;
        area.dispatchEvent(new Event('input',{bubbles:true}));
        const restored=decode(parts,area.value);
        if(area.value!==encoded||!restored||next.some((value,i)=>value.trim()&&value!==restored[i])){
          plain();
          area.focus();
        }
      };
      if(!onPaper)return;
      const rects=spaces[item.id];
      const entries=rects.map((fields,i)=>fields?split(fields,values[i]):[]);
      if(entries.some(row=>!row)){
        mode.hidden=true;
        hint.textContent='Existing answer kept by part. The blanks could not be separated safely.';
        return;
      }
      const writing=add(layer,'div','hw-writes');
      const locked=()=>area.readOnly||area.disabled||box.disabled||!writing.isConnected;
      grid.classList.add('hw-on-paper');
      instruction.hidden=false;
      instruction.textContent=parts[0][4]==='match'?
        'Tap a left box, then a right box. Repeat to remove a line. Write or tick on page two.':
        'Write in the shaded spaces. Tap a field to expand it.';
      mode.textContent='By part';
      hint.textContent='Writing on the paper';
      label.textContent='Answer sheet';
      label.removeAttribute('for');
      const place=(node,x,y,w,h)=>{
        node.style.setProperty('--x',x/item.width*100+'%');
        node.style.setProperty('--y',y/item.height*100+'%');
        node.style.setProperty('--w',w/item.width*100+'%');
        node.style.setProperty('--h',h/item.height*100+'%');
      };
      for(const [i,[tag,,,name,kind]] of parts.entries()){
        const group=box.children[i];
        if(kind==='match')continue;
        if(kind==='choice'){
          const radios=[...group.querySelectorAll('input')];
          const buttons=radios.map((radio,j)=>{
            const tick=button(writing,'hw-paper-tick','',()=>{
              if(locked())return;
              mark(i,j);
              radio.checked=!radio.checked;
              radio.dispatchEvent(new Event('input',{bubbles:true}));
              refresh();
            });
            tick.setAttribute('aria-label',tag+' Box '+(j+1));
            tick.dataset.paperPart=i;tick.dataset.blank=j;
            place(tick,228,tickY[j]-27,54,54);
            return tick;
          });
          function refresh(){
            buttons.forEach((tick,j)=>tick.setAttribute('aria-pressed',String(radios[j].checked)));
          }
          refresh();
          continue;
        }
        const field=group.querySelector('textarea');
        const fields=rects[i];
        const inputs=fields.map(([x,y,w,h,part],j)=>{
          const input=add(writing,'textarea','hw-ink');
          input.dataset.paperPart=i;input.dataset.blank=j;
          place(input,x,y,w,h);
          input.setAttribute('aria-label',tag+' '+(part||name));
          input.autocomplete='off';input.spellcheck=false;input.autocapitalize='off';
          input.rows=1;
          input.value=entries[i][j];
          input.style.setProperty('--rule',100*h/item.width/Math.max(1,Math.round(h/60))+'cqw');
          input.onbeforeinput=e=>{if(locked())e.preventDefault();};
          function grow(){
            input.style.removeProperty('--grow');
            if(document.activeElement===input&&input.scrollHeight>input.clientHeight){
              input.style.setProperty('--grow',Math.min(input.scrollHeight+3,frame.clientHeight*.65)+'px');
            }
          }
          input.onfocus=grow;
          input.onblur=()=>{
            input.style.removeProperty('--grow');
            input.scrollTop=0;
            input.classList.toggle('hw-long',input.scrollHeight>input.clientHeight+1);
          };
          input.oninput=()=>{
            if(locked()){input.value=entries[i][j];return;}
            const values=inputs.map(node=>node.value);
            const joined=combine(fields,values);
            const restored=split(fields,joined);
            // Never silently move pasted field labels into another blank.
            if(!restored||restored.some((v,k)=>v.trim()!==values[k].trim())){
              input.value=entries[i][j];
              notice.textContent='Enter one blank at a time or use By part for a labelled answer.';
              return;
            }
            entries[i][j]=input.value;
            field.value=joined;
            field.dispatchEvent(new Event('input',{bubbles:true}));
            grow();
          };
          return input;
        });
      }
      if(selected!==undefined)mark(selected,blank,false);
    }
    build(true);
    // The canvas can still be a 300 by 150 placeholder when the form
    // mounts. Wait for its first paint and let any manual navigation win.
    if(position)position.get().then(value=>{
      if(!value||!frame.isConnected||touched||box.hidden)return;
      const [i,j]=value;
      if(!parts[i]||j>=(parts[i][4]==='choice'?tickY.length:spaces[item.id][i]?.length||1))return;
      const restore=()=>{
        if(!touched&&frame.isConnected&&!box.hidden)reveal(i,j,false);
      };
      if(canvas.dataset.ready)restore();
      else canvas.addEventListener('paperpaint',restore,{once:true});
    });
  }
  return Object.freeze({mount,layout,encode,decode,missing,places});
})();
