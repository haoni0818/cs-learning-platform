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
    return parts.flatMap(([tag,,,,kind],i)=>
      !values[i].trim()||(kind==='match'&&values[i].split('\n').length<4)?[tag]:[]);
  }

  // Box centres on the reviewed 1429 x 3138 scan, in printed order.
  const leftY=[327,454,580,707],rightY=[201,327,454,580,707,833];
  function markers(frame,canvas,add){
    const layer=add(frame,'div','hw-scan-keys');
    const place=(prefix,x,ys)=>ys.forEach((y,i)=>{
      const tag=add(layer,'span','',prefix+(i+1));
      tag.setAttribute('aria-hidden','true');
      tag.style.left=x/1429*100+'%';
      tag.style.top=y/3138*100+'%';
    });
    place('L',129,leftY);
    place('R',1299,rightY);
    place('',186,[2119,2177,2236,2295]);
    layer.style.width=canvas.style.width;
    return layer;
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
  function mount({item,area,add,button,toolsRow,frame}){
    const parts=layout(item);
    if(!parts)return;
    const canvas=frame.querySelector('canvas');
    const label=area.closest('.pp-response').querySelector('.pp-answer-line label');
    const jump=add(frame.parentNode,'div','hw-jump');
    frame.before(jump);
    add(jump,'span','',item.height>3000?'Two pages':'View part');
    function reveal(i){
      const y=parts[i][2];
      frame.scrollTop=canvas.clientHeight*y/item.height;
      frame.scrollLeft=0;
    }
    for(const [i,[tag]] of parts.entries()){
      const link=button(jump,'',tag,()=>{
        reveal(i);
        frame.focus({preventScroll:true});
        frame.scrollIntoView({block:'nearest'});
      });
      link.setAttribute('aria-label','View part '+tag);
    }
    const layer=parts[0][4]==='match'?markers(frame,canvas,add):null;
    const box=add(area.parentNode,'fieldset','hw-paper-parts');
    box.setAttribute('aria-label','Answer by part');
    const top=add(area.parentNode,'div','hw-paper-mode');
    toolsRow.before(top);
    area.after(box);
    const hint=add(top,'small','pp-note');
    const toggle=button(top,'hw-toggle','',()=>{
      if(box.hidden)build();
      else plain();
    });
    function plain(){
      layer?.querySelector('.hw-wire')?.remove();
      box.hidden=true;area.hidden=toolsRow.hidden=false;
      label.htmlFor=area.id;
      toggle.textContent='By part';
      toggle.hidden=!decode(parts,area.value);
      hint.textContent=toggle.hidden?'Original text layout preserved.':'Label each part on a new line.';
    }
    area.addEventListener('input',()=>{if(box.hidden)plain();});
    function build(){
      const values=decode(parts,area.value);
      if(!values)return plain();
      box.replaceChildren();
      box.hidden=toggle.hidden=false;area.hidden=toolsRow.hidden=true;
      toggle.textContent='Plain text';
      hint.textContent='Answer each part below.';
      const readers=parts.map(([tag,points,,name,kind],i)=>{
        const group=add(box,'div','hw-paper-group');
        const title=add(group,'div','hw-paper-label');
        add(title,'strong','',tag);
        add(title,'span','',name);
        add(title,'small','',points+(points===1?' mark':' marks'));
        if(kind==='match')return matrix(group,values[i],add,button,layer,area);
        group.addEventListener('focusin',()=>reveal(i));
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
        area.value=encoded;
        area.dispatchEvent(new Event('input',{bubbles:true}));
        const restored=decode(parts,area.value);
        if(area.value!==encoded||!restored||next.some((value,i)=>value.trim()&&value!==restored[i])){
          plain();
          area.focus();
        }
      };
    }
    build();
  }
  return Object.freeze({mount,layout,encode,decode,missing});
})();
