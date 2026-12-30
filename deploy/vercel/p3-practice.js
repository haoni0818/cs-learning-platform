'use strict';

// One transient workspace per question. Inputs and stack traces stay in the DOM.
window.P3Practice = (() => {
  function put(host,tag,cls='',text) {
    const node=document.createElement(tag);
    node.className=cls;
    if (text!==undefined) node.textContent=text;
    host.append(node);
    return node;
  }
  const wipe=host=>host.replaceChildren();
  const div=(host,cls,text)=>put(host,'div',cls,text);
  function btn(host,label,action,cls='') {
    const b=put(host,'button',cls,label);
    b.type='button';
    b.onclick=action;
    return b;
  }
  function grid(host,rows,cl=''){
   const wrap=div(host,'tablebox');const tbl=put(wrap,'table',cl);
   rows.forEach((row,i)=>{let tr=put(tbl,'tr');row.forEach((s,j)=>{let cell=put(tr,!i||!j?'th':'td','',s);if(!i)cell.scope='col';else if(!j)cell.scope='row'})});
   return tbl;
  }
  function svg(host,view,title){
   const add=(tag,atts={},txt)=>{
    let x=document.createElementNS('http://www.w3.org/2000/svg',tag);for(let [a,b] of Object.entries(atts))x.setAttribute(a,b);
    if(txt!=null)x.textContent=txt;return x;
   };
   let s=add('svg',{viewBox:view,role:'img','aria-label':title,'class':'diagram'});s.append(add('title',{},title));host.append(s);
   const line=(d,color='#648398',width=2)=>s.append(add('path',{d,fill:'none',stroke:color,'stroke-width':width,'stroke-linejoin':'round','stroke-linecap':'round'}));
   const rect=(x,y,w,h,fill='#f3f7fa',stroke='#c5d4df',r=9,sw=1.4)=>s.append(add('rect',{x,y,width:w,height:h,rx:r,fill,stroke,'stroke-width':sw}));
   const text=(x,y,txt,size=16,col='#163449',weight=570)=>s.append(add('text',{x,y,'font-size':size,'font-weight':weight,fill:col,'text-anchor':'middle','dominant-baseline':'middle'},txt));
   return {s,line,rect,text};
  }
  function kmap(host,c,reveal,w,save){
   const type=c.visual;
   const interactive=!!w&&!reveal,twogroup=type==='kmap',full=['row','krow'].includes(type),wrap=type==='wrap',single=type==='minterm';
   const [values,rowLabel,pairLabel]=c.plot[0];
   const labels=['00','01','11','10'];
   const box=div(host,'kmapbox');const m=div(box,'kgrid');
   const corner=div(m,'axis map-corner');
   put(corner,'span','','A');put(corner,'span','','BC');
   for(const x of labels)div(m,'axis',x);
   for(let i=0;i<8;i++){
    const a=i>>2,b=i%4; if(!b)div(m,'axis',String(a));
    if(interactive){
     const toggle=btn(m,w.bits[i],()=>{
      w.touched=true;
      w.bits[i]=w.bits[i]==='0'?'1':'0';toggle.textContent=w.bits[i];toggle.setAttribute('aria-pressed',String(w.bits[i]==='1'));save();
     },'kcell');
     toggle.setAttribute('aria-pressed',String(w.bits[i]==='1'));
     toggle.setAttribute('aria-label','A '+a+', BC '+labels[b]);toggle.dataset.cell=String(i);
    }else{
     div(m,'kcell '+(values[i]==='1'?'set':''),values[i]);
    }
   }
   if(!interactive){
    if(full||twogroup)div(m,'outline horizontal');
    if(twogroup)div(m,'outline vertical');
    if(single)div(m,'outline one');
    if(wrap){div(m,'outline edgeL');div(m,'outline edgeR')}
    if(twogroup){let key=div(box,'mapkey');put(key,'span','tea',rowLabel);put(key,'span','violet',pairLabel)}
   }else div(box,'hint','Tap a cell to switch between 0 and 1.');
  }
  function stackDiagram(host,items,cl=''){
   const holder=div(host,'stackroom '+cl);const inside=div(holder,'stack');
   if(!items.length){div(inside,'emptySlot','Empty');return}
   [...items].reverse().forEach((v,i)=>{
    let s=div(inside,'stackval'+(!i?' topval':''));put(s,'b','',v);if(i===0)put(s,'small','','TOP');
   });
  }
  function stackCard(host,c){
   const type=c.visual;
   let pair=div(host,'stackcard');
   stackDiagram(pair,c.plot[0]);
   const rb=div(pair,'tokbox');
   div(rb,'hint',type==='ops'?'Infix expression':'Next token');
   div(rb,'tokenExample',c.plot[1][0]);
  }
  function adder(host){
   const {line,rect,text}=svg(host,'0 0 555 220','Two half adders connected to an OR gate');
   const teal='#08776a';rect(55,33,112,78,'#e5f7f0','#8cc8b9');rect(259,33,112,78,'#e5f7f0','#8cc8b9');
   text(111,62,'Half adder',16);text(111,85,'1',16,teal);text(315,62,'Half adder',16);text(315,85,'2',16,teal);
   text(22,54,'A');text(22,91,'B');line('M35 54 H55 M35 91 H55 M167 54 H259 M167 91 H202 V188 H415 M371 54 H483 M371 91 H392 V151 H415');
   text(207,41,'P',16,teal);text(228,91,'Cin',16);line('M244 91 H259');text(509,54,'Sum');rect(415,132,58,73,'#f1edff','#ada4df');text(444,169,'OR');line('M473 169 H492');text(521,169,'Carry');text(228,173,'C1',15,teal);text(371,136,'C2',15,teal);
  }
  function railroad(host){
   const {line,rect,text}=svg(host,'0 0 540 195','At least one letter followed by optional digits. Letters may repeat, then digits may repeat.');
   line('M14 100 H526 M63 100 V42 H234 V100 M302 100 V42 H470 V100 M277 100 V164 H497 V100');
   rect(95,76,106,48,'#e3f6ef','#7ab5a8');rect(334,76,106,48,'#e8effc','#90aad1');
   text(148,100,'letter',19);text(387,100,'digit',19);
   for(const x of [43,258,521])line('M'+(x-7)+' 95 l7 5 -7 5');
   for(const x of [147,386])line('M'+(x+7)+' 37 l-7 5 7 5');
   line('M380 159 l7 5 -7 5');
  }
  function gantt(host,plans){
   for(const [label,...parts] of plans){
    const segments=[];
    for(let i=0;i<parts.length;i+=2)segments.push([parts[i],parts[i+1]]);
    const total=segments.reduce((s,x)=>s+x[1],0);
    const {text,rect}=svg(host,'0 0 585 78',label+' CPU schedule');
    text(34,28,label,16);let pos=0;
    const fill={A:'#c9ebe1',B:'#ccdff8',C:'#f8deb2'};
    for(let [task,n] of segments){
     let x=70+pos*494/total,width=n*494/total;
     rect(x,8,width-2,39,fill[task],fill[task],5);text(x+width/2,29,task,16);
     text(x,63,String(pos),14);pos+=n;
    }text(564,63,String(pos),14);
   }
  }
  // Print the supplied minterms as a sum of products. Read only the
  // question, never the grid used to check the student's answer.
  function expression(host,source){
   if(!/^ABC\s*∈\s*\{\s*[01]{3}(?:,\s*[01]{3})*\s*\}$/.test(source))return false;
   const formula=div(host,'map-expression','F = ');
   formula.setAttribute('role','img');
   formula.setAttribute('aria-label','F is 1 for '+source);
   source.match(/[01]{3}/g).forEach((bits,i)=>{
    const term=put(formula,'span','map-term',i?' + ':'');
    for(let j=0;j<3;j++){
     if(j)term.append('.');
     put(term,'span',bits[j]==='0'?'map-not':'','ABC'[j]);
    }
   });
   return true;
  }
  function picture(host,c,answer=false){
   const v=c.visual;
   if(!answer&&c.code&&!(v==='kmap'&&expression(host,c.code)))put(host,'pre','example',c.code);
   if(!answer&&v==='rpn')put(host,'pre','rpn-expression',c.plot[0].join('  '));
   if(!answer&&c.table){
    if(v==='bits')window.ExamLayout.fields(host,c.table.slice(1));
    else grid(host,c.table,v);
   }
   if(!answer&&v==='adder')adder(host);
   if(!answer&&v==='rail')railroad(host);
   if(!answer&&v==='hash')grid(host,[['Slot',0,1,2,3,4,5,6,7,8,9],['Key',...Array(10).fill('·')]],'tight');
   if(!answer&&v==='network')div(host,'path',c.plot[0][0]);
   if(answer&&['fcfs','srt','rr'].includes(v))gantt(host,c.plot);
   if(answer&&v==='pages'){
    const rows=[['Page','FIFO','F / H','LRU','F / H']];
    let mem=[[],[]],order=[[],[]];
    for(let n of c.plot[0]){
     let r=[n];
     for(let j of [0,1]){
      const m=mem[j],o=order[j],hit=m.includes(n);
      if(!hit){if(m.length===3)m[m.indexOf(o.shift())]=n;else m.push(n);o.push(n)}
      else if(j===1){o.splice(o.indexOf(n),1);o.push(n)}
      r.push(m.concat(Array(3-m.length).fill('–')).join('  '),hit?'H':'F');
     }rows.push(r);
    }
    grid(host,rows);
   }
   if(answer&&v==='pipeline'){
    const [[count,cycles],steps]=c.plot;
    const rows=[['I',...Array.from({length:cycles},(_,j)=>j+1)]];
    for(let i=0;i<count;i++){
     rows.push(['I'+(i+1),...Array.from({length:cycles},(_,j)=>steps[j-i]||'')]);
    }
    grid(host,rows,'tight');
   }
   if(answer&&['qkd','paging','segment'].includes(v))div(host,'path',c.plot[0][0]);
   if(answer&&v==='hash')grid(host,[['Slot',0,1,2,3,4,5,6,7,8,9],c.plot[0]],'tight');
  }
  function trace(tokens){
   let s=[],rows=[];
   for(let t of tokens){
    const before=s.slice();let op='';
    if(['*','-','+','/'].includes(t)){
     let b=s.pop(),a=s.pop();
     let n=t==='*'?a*b:t==='-'?a-b:t==='+'?a+b:a/b;
     op=a+' '+t+' '+b+' = '+n;s.push(n);
    }else s.push(Number(t));
    rows.push({before,op,after:s.slice(),token:t});
   }
   return rows;
  }
  // 9618/32/M/J/24 Q5(b). Each column is the stack after one token,
  // filled from the bottom. Future columns contain no solution values.
  function stackHistory(host,rows,done){
   const pane=div(host,'rpn-history');
   const height=Math.max(5,...rows.map(r=>r.after.length));
   pane.setAttribute('role','group');
   pane.setAttribute('aria-label','Stack after each token');
   rows.forEach(({token,after},i)=>{
    const column=div(pane,'rpn-column'+(i===done?' current':''));
    column.setAttribute('role','img');
    column.setAttribute('aria-label','Token '+(i+1)+', '+token+(i<done?', bottom to top '+after.join(', '):', blank'));
    put(column,'b','',token);
    for(let j=height-1;j>=0;j--)put(column,'span','',i<done?after[j]??'':'');
   });
  }
  // Fold keyboard-width characters without turning superscripts into digits.
  // A numeric stack entry must still be one literal, with no internal spaces.
  function keyboardText(s){
   return s.trim().replace(/[\uFF01-\uFF5E]/g,c=>String.fromCharCode(c.charCodeAt(0)-0xFEE0)).replaceAll('−','-');
  }
  function tracePlay(host,w,rpnTokens,complete,observe){
   const traceRows=trace(rpnTokens);
   const frame=div(host,'traceboard');
   function paint(){
    wipe(frame);const i=w.step||0,ended=i===traceRows.length,row=traceRows[i],items=ended?traceRows[i-1].after:row.before;
    const nav=div(frame,'flex apart');div(nav,'eyebrow',ended?'COMPLETE':'TOKEN '+(i+1)+' / '+rpnTokens.length);
    btn(nav,'Restart',()=>{if(w.step)w.missed=true;w.step=0;w.rpn='';w.hint='';paint()},'link');
    stackHistory(frame,traceRows,i);
    const stage=div(frame,'tracearea');stackDiagram(stage,items);
    let info=div(stage,'traceinfo');
    if(ended){
     div(info,'hint','Final stack');put(info,'h2','','Result = '+items[0]);
     div(info,'en small',traceRows[i-1].op);btn(info,'Finish trace',()=>complete(w.assist?'shown':w.missed?'corrected':'first'),'primary');
     btn(info,'Back one step',()=>{w.missed=true;w.step=i-1;w.rpn='';w.hint='';paint()},'link');return;
    }
    div(info,'hint',row.op?'Operator':'Operand');
    put(info,'b','opbig',row.token);
    let input,msg;
    const advance=(show=false)=>{
     const value=row.op&&!show?keyboardText(input.value):'';
     if(row.op&&!show&&!value){msg.textContent='Enter a value to push.';return}
     if(row.op&&!show&&(!/^[-+]?(?:[0-9]+[.]?[0-9]*|[.][0-9]+)$/.test(value)||Number(value)!==row.after.at(-1))){
      w.missed=true;observe('miss');msg.textContent='Pop the right operand '+items.at(-1)+' first, then the left operand '+items.at(-2)+'.';msg.className='coral';return;
     }
     if(row.op&&show){w.assist=true;observe('shown')}
     w.step=i+1;w.hint=row.op||'Push '+row.token;w.rpn='';paint();
    };
    if(row.op){
     input=put(info,'input');input.type='text';input.inputMode='decimal';input.value=w.rpn||'';input.placeholder='Value';input.setAttribute('aria-label','Value to push');
     input.oninput=()=>{w.rpn=input.value;};input.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing)advance()};
    }
    let controls=div(info,'flex wrap');btn(controls,row.op?'Check & push':'Push  →',()=>advance(),'primary');
    if(row.op)btn(controls,'Show step',()=>advance(true),'link');
    msg=div(info,'hint',w.hint?'Last step   '+w.hint:'');msg.setAttribute('role','status');
    if(i>0)btn(info,'← Back one step',()=>{w.missed=true;w.step=i-1;w.rpn='';w.hint='';paint()},'link quiet');
   }
   paint();
  }
  function normalized(s,k){
   s=keyboardText(s).replaceAll('×','*').replaceAll('÷','/').replaceAll('·','.').replace(/\s+/g,'').toLowerCase();
   if(['srt','rr','qkd'].includes(k))s=s.replace(/[→,，;、>\-]/g,'');
   if(k==='kmap'||k==='krow')s=s.replace(/^f=/,'').replaceAll('*','.').replace(/\(([bc]\.?[bc])\)/g,'$1');
   return s;
  }
  function solution(host,c){
   picture(host,c,true);
   if(['kmap','krow'].includes(c.visual))kmap(host,c,true);
   if(c.visual==='truth'){
    const t=[['A','B','Cin','Sum','Carry']];
    for(let i=0;i<8;i++){
     const bits=i.toString(2).padStart(3,'0').split('').map(Number),n=bits.reduce((a,b)=>a+b,0);
     t.push([...bits,n%2,n>>1]);
    }grid(host,t);
   }
   if(c.visual==='rpn'){
    const rows=trace(c.plot[0]);
    stackHistory(host,rows,rows.length);
    grid(host,[['Token','Action'],...rows.map(x=>[x.token,x.op||'Push '+x.token])]);
   }
   if(c.inputs.length) {
    const answers=div(host,'solvalues');
    if(c.visual==='bits'&&c.inputs[0][0]==='Mantissa')
      window.ExamLayout.fields(answers,[c.inputs.map(row=>row[1].split('|')[0])]);
    else for(let [name,correct] of c.inputs)div(answers,'',name+'   '+correct.split('|')[0]);
   }
   const model=put(host,c.visual==='writecode'?'pre':'p','en small',c.a);
   if(c.visual!=='writecode')window.ExamLayout?.decorate(model);
  }
  function truth(host,w,save){
   const rows=[['A','B','Cin','Sum','Carry']];
   for(let i=0;i<8;i++)rows.push([...i.toString(2).padStart(3,'0').split(''),'','']);
   const table=grid(host,rows,'truth');
   for(let i=0;i<16;i++){
    const cell=table.rows[(i>>1)+1].cells[3+i%2];
    const b=btn(cell,w.bits[i],()=>{w.touched=true;w.bits[i]=w.bits[i]==='0'?'1':'0';b.textContent=w.bits[i];b.setAttribute('aria-pressed',String(w.bits[i]==='1'));save()},'bitButton');
    b.setAttribute('aria-label',rows[(i>>1)+1].slice(0,3).join('')+' '+rows[0][3+i%2]);b.setAttribute('aria-pressed',String(w.bits[i]==='1'));
   }
  }

  function flashArt(host,c) {
    if (['row','minterm','wrap'].includes(c.visual)) kmap(host,c,false);
    else if (['minus','ops','pop'].includes(c.visual)) stackCard(host,c);
  }
  function exercise(body,c,complete,store,previous) {
    put(body,'h2','',c.title);
    const prompt=put(body,'p','prompt',c.q);
    window.ExamLayout?.written(prompt);
    const v=c.visual;
    const w={values:c.inputs.map(()=>''),bits:Array(v==='truth'?16:8).fill('0'),step:0};
    let missed=previous,seen=false,logged='',retried=false;
    function observe(result){
      if(result==='shown')seen=true;
      if(seen)result='shown';
      if(logged!==result&&store(result,independent(result)))logged=result;
    }
    const independent=result=>!retried&&!seen&&(result==='first'||result==='corrected');
   const markList=[];
   let msg,sol;
   function save(){
    if(msg){msg.textContent='';markList.forEach(x=>x.classList.remove('right','wrong'))}
    if(sol)sol.hidden=true;

   }
   picture(body,c,false);
   if(v==='kmap'||v==='krow')kmap(body,c,false,w,save);
   if(v==='rpn')tracePlay(body,w,c.plot[0],answer=>reveal(answer),observe);
   if(v==='truth'){div(body,'hint','Tap a value to change it.');truth(body,w,save)}
   if(c.inputs.length){
    let form=div(body,'fields');
    c.inputs.forEach(([label,expected],j)=>{
     const l=put(form,'label','',label);
     const inp=put(l,'input');inp.value=w.values[j];inp.setAttribute('aria-label',label);
     inp.spellcheck=false;inp.maxLength=220;inp.placeholder='…';
     if(v==='bits'&&['Mantissa','Exponent'].includes(label))window.ExamLayout.input(inp,expected.length);
     inp.oninput=()=>{w.values[j]=inp.value;save()};
     inp.onkeydown=ev=>{if(ev.key==='Enter'&&!ev.isComposing)check()};
     markList.push(inp);
    });
   }else if(!['truth','rpn'].includes(v)){
    const ans=put(body,'textarea',v==='writecode'?'code':'');
    ans.setAttribute('aria-label','Your answer');ans.rows=v==='writecode'?6:3;ans.maxLength=5000;ans.placeholder=v==='writecode'?'Your pseudocode or working':'Your answer';ans.oninput=save;
   }
   msg=div(body,'hint statusline');msg.setAttribute('aria-live','polite');
   const commands=div(body,'flex wrap controls');
   sol=div(body,'solution');sol.hidden=true;
    const auto=!!c.inputs.length||v==='truth'||v==='rpn';
    function reveal(result) {
      if(result==='corrected')retried=true;
      if (result==='first'&&missed) result='corrected';
      observe(result);
      if (seen && result!=='self') result='shown';
      wipe(sol);
      sol.hidden=false;
      const titles={first:'Correct on the first try',corrected:'Correct after a retry',shown:'Worked solution',self:'Compare your answer'};
      div(sol,'eyebrow',titles[result]);
      solution(sol,c);
      const acts=div(sol,'flex wrap solacts');
      if (result!=='shown') btn(acts,'Review again',()=>complete('again'));
      btn(acts,result==='shown'?'Save for review':result==='self'?'I checked my work':'Continue',()=>complete(result,independent(result)),'primary');
      sol.scrollIntoView({block:'nearest'});
    }
   function check(){
    if(w.values.some(x=>!x.trim())){
     msg.textContent='Complete each field before checking.';msg.className='statusline coral';return;
    }
    if(['truth','krow','kmap'].includes(v)&&w.bits.every(x=>x==='0')&&!w.touched){
     msg.textContent='Fill in the grid cells before checking.';msg.className='statusline coral';return;
    }
    let errors=0;
    c.inputs.forEach(([name,allowed],i)=>{
     let valid=allowed.split('|').map(a=>normalized(a,v)).includes(normalized(w.values[i],v));
     markList[i].classList.toggle('right',valid);markList[i].classList.toggle('wrong',!valid);
     if(!valid)errors++;
    });
    let mapErrors=0;
    if(['truth','krow','kmap'].includes(v)){
     const goal=c.plot[0][0];
     w.bits.forEach((n,i)=>{if(n!==goal[i])mapErrors++});
    }
    const ok=!mapErrors&&!errors;
    msg.className='statusline '+(ok?'tea':'coral');
    msg.textContent=ok?'Correct.':[
      mapErrors ? 'Check '+mapErrors+' grid cell'+(mapErrors===1?'':'s')+'.' : '',
      errors ? 'Recheck '+errors+' field'+(errors===1?'':'s')+'.' : '',
      v==='kmap' ? 'Columns run 00, 01, 11, 10.' : ''
    ].filter(Boolean).join(' ');
    if(ok) reveal('first');
    else { missed=true;retried=true;observe('miss');sol.hidden=true; }
   }
   if(c.inputs.length||v==='truth')btn(commands,'Check answer',check,'primary');
   btn(commands,auto?'Show solution':'Compare with model answer',()=>{
     if(!sol.hidden){sol.hidden=true;return}
     const written=body.querySelector('textarea')?.value.trim();
     reveal(!auto && written?'self':'shown');
   },auto?'link':'primary');
  }
  return {put,div,btn,flashArt,exercise,solution,picture};
})();
