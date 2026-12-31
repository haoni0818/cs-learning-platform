/* Structured answer editors. No external libraries; teacher sees original structured payload. */
const NS='http://www.w3.org/2000/svg';
function svg(tag,attrs={}){const n=document.createElementNS(NS,tag);for(const [k,v] of Object.entries(attrs))n.setAttribute(k,v);return n;}
function diagramPreview(payload,directed=false){
 const canvas=svg('svg',{viewBox:'0 0 600 340',class:'diagram-canvas','data-tutor-diagram':'true',role:'img','aria-label':'Network or logic diagram'});
 const nodes=(Array.isArray(payload?.nodes)?payload.nodes:[]).filter(n=>n&&typeof n==='object'&&Number.isFinite(n.x)&&Number.isFinite(n.y)).slice(0,30);
 const edges=(Array.isArray(payload?.edges)?payload.edges:[]).slice(0,100);
 const byId=new Map(nodes.map(n=>[n.id,n]));const px=n=>40+Math.min(1,Math.max(0,n.x))*520,py=n=>30+Math.min(1,Math.max(0,n.y))*280;
 for(const edge of edges){if(!Array.isArray(edge))continue;const [from,to]=edge;const a=byId.get(from),b=byId.get(to);if(!a||!b)continue;canvas.append(svg('line',{x1:px(a),y1:py(a),x2:px(b),y2:py(b),stroke:'#64748b','stroke-width':2,'data-tutor-edge':`${from}:${to}`}));if(directed){const dx=px(b)-px(a),dy=py(b)-py(a),len=Math.hypot(dx,dy);if(len>1){const ux=dx/len,uy=dy/len,x=px(a)+dx*.65,y=py(a)+dy*.65;canvas.append(svg('path',{d:`M ${x} ${y} L ${x-12*ux+6*uy} ${y-12*uy-6*ux} L ${x-12*ux-6*uy} ${y-12*uy+6*ux} Z`,fill:'#64748b'}));}}}
 for(const n of nodes){const x=px(n),y=py(n);canvas.append(svg('rect',{x:x-34,y:y-16,width:68,height:32,rx:5,fill:'#e7f0ed',stroke:'#146c58','data-tutor-node':n.id}));const label=svg('text',{x,y:y+4,'text-anchor':'middle','font-size':11,fill:'#1e293b'});label.textContent=typeof n.type==='string'?n.type:'';canvas.append(label);const detail=svg('text',{x,y:y+29,'text-anchor':'middle','font-size':10,fill:'#1e293b'});detail.textContent=`${n.id}: ${typeof n.label==='string'?n.label:''}`;canvas.append(detail);}
 return canvas;
}
function answerEditor(q){
 const cfg=q.answer_format;
 // A malformed stored format (huge inputs, non-array columns/node_types)
 // must degrade to a plain textarea, not hang or crash the question.
 const validCfg=cfg&&typeof cfg==='object'&&(
  cfg.kind==='working'||
  (cfg.kind==='truth_table'&&Array.isArray(cfg.columns)&&cfg.columns.length<=8&&
   cfg.columns.every(c=>typeof c==='string')&&Number.isInteger(cfg.inputs)&&
   cfg.inputs>=1&&cfg.inputs<=4&&cfg.inputs<cfg.columns.length)||
  (cfg.kind==='diagram'&&Array.isArray(cfg.node_types)&&cfg.node_types.length>=1&&
   cfg.node_types.length<=20&&cfg.node_types.every(t=>typeof t==='string')));
 if(!validCfg){const [l,a]=field('Your answer','textarea','');a.maxLength=12000;return {node:l,draft:a,payload:()=>null,clear:()=>a.value='',valid:()=>!!a.value.trim(),restore:d=>{a.value=typeof d.answer==='string'?d.answer:'';}};}
 const node=el('section',undefined,'answer-editor');node.tabIndex=0;node.setAttribute('role','group');node.setAttribute('aria-label','Answer editor');let payload,clear,valid,draftText,restore;
 if(cfg.kind==='working'){
  const [wl,w]=field('Show your working','textarea',''),[rl,r]=field('Final answer','input','');w.maxLength=9000;r.maxLength=1000;w.dataset.tutorField='working';r.dataset.tutorField='result';add(node,wl,rl);payload=()=>({kind:'working',working:w.value,result:r.value});clear=()=>{w.value=r.value='';};restore=d=>{w.value=typeof d.structured?.working==='string'?d.structured.working:'';r.value=typeof d.structured?.result==='string'?d.structured.result:'';};valid=()=>!!r.value.trim();draftText=()=>`Working: ${w.value}\nFinal answer: ${r.value}`;
 }else if(cfg.kind==='truth_table'){
  const table=el('table',undefined,'truth-table'),head=el('tr');for(const col of cfg.columns){const th=el('th',col);th.scope='col';head.append(th);}table.append(head);const fields=[];
  for(let i=0;i<2**cfg.inputs;i++){const tr=el('tr'),bits=i.toString(2).padStart(cfg.inputs,'0');for(const bit of bits)tr.append(el('td',bit));const row=[];for(let j=cfg.inputs;j<cfg.columns.length;j++){const td=el('td'),sel=el('select');sel.setAttribute('aria-label',`Row ${i+1}, ${cfg.columns[j]}`);sel.dataset.tutorCell=`${i}:${j-cfg.inputs}`;for(const [v,t] of [['','—'],['0','0'],['1','1']]){const o=el('option',t);o.value=v;sel.append(o);}row.push(sel);td.append(sel);tr.append(td);}fields.push(row);table.append(tr);}node.append(table);payload=()=>({kind:'truth_table',outputs:fields.map(row=>row.map(s=>s.value===''?null:Number(s.value)))});clear=()=>fields.flat().forEach(s=>s.value='');restore=d=>fields.forEach((row,i)=>row.forEach((s,j)=>s.value=d.structured?.outputs?.[i]?.[j]??''));valid=()=>fields.flat().every(s=>s.value!=='');draftText=()=>JSON.stringify(payload());
 }else if(cfg.kind==='diagram'){
  const state={kind:'diagram',nodes:[],edges:[]};let next=1;const preview=el('div'),list=el('div'),[tl,t]=choiceField('Component type',cfg.node_types.map(x=>[x,x]),cfg.node_types[0]),[ll,label]=field('Label (optional)','input','');label.maxLength=40;const [fl,from]=choiceField('Connect from',[],''),[ol,to]=choiceField('Connect to',[],'');
  function update(){preview.replaceChildren(diagramPreview(state,cfg.directed));list.replaceChildren();for(const n of state.nodes){const [xl,x]=field('Horizontal position','input',n.x*100),[yl,y]=field('Vertical position','input',n.y*100);for(const [input,key] of [[x,'x'],[y,'y']]){input.type='range';input.min=0;input.max=100;input.addEventListener('input',()=>{n[key]=Number(input.value)/100;preview.replaceChildren(diagramPreview(state,cfg.directed));});}const p=el('div',undefined,'diagram-item');p.dataset.tutorNode=n.id;add(p,el('strong',`${n.id}: ${n.type} ${n.label}`),xl,yl,action('Remove node',()=>{const hadFocus=list.contains(document.activeElement)||document.activeElement===document.body;state.nodes=state.nodes.filter(x=>x.id!==n.id);state.edges=state.edges.filter(e=>!e.includes(n.id));update();if(hadFocus&&document.activeElement===document.body)(list.querySelector('button')||node.querySelector('button'))?.focus({preventScroll:true});},'secondary'));list.append(p);}for(const e of state.edges){list.append(add(el('div',undefined,'row'),el('span',`${e[0]} ${cfg.directed?'→':'—'} ${e[1]}`),action('Remove connection',()=>{const hadFocus=list.contains(document.activeElement)||document.activeElement===document.body;state.edges=state.edges.filter(x=>x!==e);update();if(hadFocus&&document.activeElement===document.body)(list.querySelector('button')||node.querySelector('button'))?.focus({preventScroll:true});},'secondary')));}for(const s of [from,to]){const v=s.value;s.replaceChildren();for(const n of state.nodes){const o=el('option',`${n.id}: ${n.type} ${n.label}`);o.value=n.id;s.append(o);}if(state.nodes.some(n=>String(n.id)===v))s.value=v;}node.dispatchEvent(new Event('draftchange'));}
  add(node,preview,tl,ll,action('Add component',()=>{if(state.nodes.length>=30)throw Error('30-component limit');state.nodes.push({id:next++,type:t.value,label:label.value,x:((next-2)%5)/4,y:Math.min(1,Math.floor((next-2)/5)/5)});label.value='';update();}),fl,ol,action('Connect',()=>{const a=Number(from.value),b=Number(to.value);if(!a||!b||a===b)throw Error('Select two different components');if(state.edges.length>=100||state.edges.some(e=>e[0]===a&&e[1]===b||!cfg.directed&&e[0]===b&&e[1]===a))throw Error('Connection already exists or limit reached');state.edges.push([a,b]);update();}),list);update();payload=()=>state;clear=()=>{state.nodes=[];state.edges=[];next=1;update();};restore=d=>{const seen=new Set();state.nodes=(Array.isArray(d.structured?.nodes)?d.structured.nodes:[]).filter(n=>n&&Number.isInteger(n.id)&&n.id>0&&!seen.has(n.id)&&cfg.node_types.includes(n.type)&&Number.isFinite(n.x)&&Number.isFinite(n.y)&&(seen.add(n.id),true)).slice(0,30).map(n=>({id:n.id,type:n.type,label:typeof n.label==='string'?n.label.slice(0,40):'',x:Math.min(1,Math.max(0,n.x)),y:Math.min(1,Math.max(0,n.y))}));const ids=new Set(state.nodes.map(n=>n.id)),pairs=new Set();state.edges=(Array.isArray(d.structured?.edges)?d.structured.edges:[]).filter(e=>Array.isArray(e)&&e.length===2&&ids.has(e[0])&&ids.has(e[1])&&e[0]!==e[1]&&!pairs.has(cfg.directed?e.join(':'):[...e].sort((a,b)=>a-b).join(':'))&&(pairs.add(cfg.directed?e.join(':'):[...e].sort((a,b)=>a-b).join(':')),true)).slice(0,100).map(e=>[e[0],e[1]]);next=Math.max(0,...state.nodes.map(n=>n.id))+1;update();};valid=()=>state.nodes.length>0;draftText=()=>JSON.stringify(state);
 }else throw Error('Unknown answer editor');
 const draft={get value(){return draftText();},scrollIntoView:(o)=>node.scrollIntoView(o),focus:(o)=>node.focus(o)};return {node,draft,payload,clear,valid,restore};
}

// Only server-produced, typed editor targets are accepted. No dynamic CSS from the model.
function clearTutorFocus(ed){for(const item of ed.node.querySelectorAll('.tutor-focus'))item.classList.remove('tutor-focus');ed.node.classList.remove('tutor-focus');}
function focusTutorTarget(ed,target){
 clearTutorFocus(ed);if(!target||typeof target!=='object')return;let matches=[];
 const find=(attr,value)=>[...ed.node.querySelectorAll(`[data-tutor-${attr}]`)].filter(n=>n.getAttribute(`data-tutor-${attr}`)===String(value));
 if(target.type==='cell'&&Number.isInteger(target.row)&&Number.isInteger(target.column))matches=find('cell',`${target.row}:${target.column}`);
 if(target.type==='field'&&['working','result'].includes(target.field))matches=find('field',target.field);
 if(target.type==='node'&&Number.isInteger(target.id))matches=find('node',target.id);
 if(target.type==='edge'&&Number.isInteger(target.from)&&Number.isInteger(target.to))matches=find('edge',`${target.from}:${target.to}`);
 if(target.type==='diagram')matches=find('diagram','true');
 if(!matches.length)return;for(const item of matches)item.classList.add('tutor-focus');
 const primary=matches[0];const isSvg=primary.namespaceURI===NS;(isSvg?primary.closest('svg'):primary).scrollIntoView({block:'nearest',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});if(primary.matches('input,textarea,select'))primary.focus({preventScroll:true});
}

function editorReadOnlyPreview(q,payload,plain){
 if(!payload||typeof payload!=='object')return el('pre',plain||'No answer yet.');
 if(payload.kind==='diagram')return diagramPreview(payload,q?.answer_format?.directed);
 if(payload.kind==='working')return el('pre',`Working: ${typeof payload.working==='string'&&payload.working?payload.working.slice(0,9000):'—'}\nFinal answer: ${typeof payload.result==='string'&&payload.result?payload.result.slice(0,1000):'—'}`);
 if(payload.kind==='truth_table'){const cfg=q?.answer_format;if(!cfg||!Array.isArray(cfg.columns)||cfg.columns.length>8||!cfg.columns.every(c=>typeof c==='string')||!Number.isInteger(cfg.inputs)||cfg.inputs<1||cfg.inputs>4||cfg.inputs>=cfg.columns.length||!Array.isArray(payload.outputs)||payload.outputs.length>16)return el('p','No preview available.');const table=el('table',undefined,'truth-table'),head=el('tr');for(const col of cfg.columns){const th=el('th',col);th.scope='col';head.append(th);}table.append(head);for(let i=0;i<payload.outputs.length;i++){const row=el('tr');for(const bit of i.toString(2).padStart(cfg.inputs,'0'))row.append(el('td',bit));for(const v of (Array.isArray(payload.outputs[i])?payload.outputs[i]:[]).slice(0,8))row.append(el('td',v===null?'—':String(v).slice(0,20)));table.append(row);}return table;}
 return el('p','No preview available.');
}

// An optional, finite worked example. Values are generated by a deterministic server rule.
function workedExamplePanel(example){
 if(!example||typeof example!=='object'||!Array.isArray(example.steps)||example.steps.length<3||!example.steps.slice(0,3).every(x=>typeof x==='string')||!Array.isArray(example.bits)||!Array.isArray(example.place_values)||!Array.isArray(example.contributions)||!example.bits.length||example.bits.length>16||example.place_values.length!==example.bits.length||example.contributions.length!==example.bits.length||![...example.bits,...example.place_values,...example.contributions].every(x=>typeof x==='string'||Number.isFinite(x)))return el('p','No worked example available.','muted');
 const panel=el('details',undefined,'worked-example'),summary=el('summary','Show a different worked example'),body=el('div');let step=0;
 const button=action('Next step',()=>{step=Math.min(2,step+1);draw();},'secondary');
 function draw(){body.replaceChildren(el('strong',typeof example.title==='string'?example.title.slice(0,200):'Worked example'),el('p',`Step ${step+1}/3: ${example.steps[step].slice(0,500)}`));const table=el('table',undefined,'truth-table');
  const rows=[['Bit',...example.bits],['Place value',...example.place_values]];if(step>=1)rows.push(['Contribution',...example.contributions]);
  for(const row of rows){const tr=el('tr');row.forEach((item,i)=>{const cell=el(i?'td':'th',String(item));if(!i)cell.scope='row';tr.append(cell);});table.append(tr);}body.append(table);if(step===2)body.append(el('p',example.contributions.join(' + ')+' = '+example.result));button.hidden=step===2;if(button.hidden&&(document.activeElement===document.body||document.activeElement===button))summary.focus({preventScroll:true});
 }
 draw();add(panel,summary,body,button);return panel;
}
