'use strict';

// The assignment owns the answer text and submission. This module never sends
// notes, page images or coordinates to a grading endpoint.
window.StudyDesk=(()=>{
  const el=(p,tag,cls='',text='')=>{
    const x=document.createElement(tag);x.className=cls;x.textContent=text;p.append(x);return x;
  };
  function button(p,text,fn,cls=''){
    const b=el(p,'button',cls,text);b.type='button';b.onclick=fn;return b;
  }
  const cutoff=day=>day?Date.parse(day+'T00:00:00+08:00')+86400000:Infinity;
  const closed=day=>Date.now()>=cutoff(day);
  function watch(node,ms,fn){
    function check(){
      if(!node.isConnected)return;
      if(Date.now()>=ms)return fn();
      setTimeout(check,Math.min(30000,ms-Date.now()));
    }
    if(Number.isFinite(ms))check();
  }
  function notes(host,id,context,opened=false,feature='Notes tool'){
    if(!id)return;
    const key='cs-notes-v1:'+id;
    const dock=el(host,'div','sd-dock');
    const toggle=button(dock,'My notes',()=>open(panel.hidden),'sd-toggle');
    const panel=el(dock,'aside','sd-notes');panel.setAttribute('aria-label','My notes');
    window.AnswerEditors.credit(dock,feature);
    const top=el(panel,'div','sd-row');
    el(top,'strong','','My notes');
    button(top,'×',()=>open(false),'sd-close').setAttribute('aria-label','Close notes');
    const tools=el(panel,'div','sd-row');
    const list=button(tools,'All notes',library);
    button(tools,'+ New note',()=>edit(),'sd-new');
    const body=el(panel,'div','sd-body');
    const status=el(panel,'small','sd-status');
    status.setAttribute('role','status');
    window.AnswerEditors.credit(panel,'Notes tool');
    let records=[],raw,ready=false;
    function open(show){
      toggle.setAttribute('aria-expanded',String(show));panel.hidden=!show;
      if(show&&!ready){
        try{
          raw=localStorage.getItem(key);records=JSON.parse(raw||'[]');
          if(!Array.isArray(records))throw Error();
          // One damaged record must not lock every note away: drop
          // non-objects and fill missing text fields with ''.
          records=records.filter(note=>note&&typeof note==='object'&&!Array.isArray(note));
          for(const note of records){
            if(typeof note.id!=='string'||!note.id)
              note.id=Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-');
            for(const field of ['title','text','category','source'])
              if(typeof note[field]!=='string')note[field]='';
          }
          const legacy={'\u77e5\u8bc6\u70b9':'Concepts','\u9519\u9898':'Mistakes','\u7591\u95ee':'Questions','\u5176\u4ed6':'Other','\u539f\u5377\u4f5c\u4e1a':'Original past papers'};
          for(const note of records){
            if(Object.hasOwn(legacy,note.category))note.category=legacy[note.category];
            if(Object.hasOwn(legacy,note.source))note.source=legacy[note.source];
          }
          ready=true;edit(records[0]);
        }catch{status.textContent='Could not open notes. Check your browser storage.';tools.hidden=true;}
      }
    }
    function commit(next){
      try{
        if(localStorage.getItem(key)!==raw){
          status.textContent='Notes changed in another tab. Copy your edits before refreshing.';return false;
        }
        const data=JSON.stringify(next);
        localStorage.setItem(key,data);records=next;raw=data;
        status.textContent='Saved in this browser for this profile';return true;
      }catch{status.textContent='Not saved. Copy your note and check your browser storage.';return false;}
    }
    function edit(existing){
      list.textContent='All notes ('+records.length+')';list.onclick=library;
      const record=existing?{...existing}:{id:Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-'),source:typeof context==='function'?context():context,category:'Concepts',title:'',text:''};
      body.replaceChildren();
      const cats=el(body,'div','sd-cats');
      for(const name of ['Concepts','Mistakes','Questions','Other']){
        const b=button(cats,name,()=>{record.category=name;mark();save();});
        b.setAttribute('aria-pressed',String(record.category===name));
      }
      function mark(){for(const b of cats.children)b.setAttribute('aria-pressed',String(b.textContent===record.category));}
      const title=el(body,'input','sd-title');title.value=record.title;title.placeholder='Note title';title.maxLength=100;
      title.setAttribute('aria-label','Note title');
      const memo=el(body,'textarea','sd-memo');memo.value=record.text;memo.placeholder='Write down an idea, formula or question…';memo.maxLength=16000;
      memo.setAttribute('aria-label','Note text');
      const foot=el(body,'div','sd-row sd-foot');
      el(foot,'small','',record.source);
      const del=button(foot,'Delete',()=>{
        if(confirm('Delete this note?')&&commit(records.filter(r=>r.id!==record.id)))library();
      });del.hidden=!existing;
      status.textContent='Saved on this device only. Notes stay out of submissions.';
      function save(){
        record.title=title.value;record.text=memo.value;
        if(del.hidden&&!record.title&&!record.text)return;
        if(commit([{...record},...records.filter(r=>r.id!==record.id)])){
          list.textContent='All notes ('+records.length+')';del.hidden=false;
        }
      }
      title.oninput=memo.oninput=save;
    }
    function library(){
      body.replaceChildren();status.textContent='Saved on this device only. Notes stay out of submissions.';
      const filter=el(body,'select');filter.setAttribute('aria-label','Filter notes by category');
      for(const name of ['All categories','Concepts','Mistakes','Questions','Other'])el(filter,'option','',name);
      const rows=el(body,'div','sd-list');
      filter.onchange=()=>{
        rows.replaceChildren();
        for(const r of records.filter(r=>!filter.selectedIndex||r.category===filter.value)){
          const b=button(rows,r.title||r.text.slice(0,36)||'Untitled',()=>edit(r));
          el(b,'small','',r.category+' · '+r.source);
        }
        if(!rows.children.length)el(rows,'p','','No notes yet. Select New note to start.');
      };filter.onchange();
    }
    panel.onkeydown=e=>{if(e.key==='Escape'){open(false);toggle.focus();}};
    open(opened);
    return {open,panel};
  }

  const {plain,code,replace,linkBoard,blanks,weekly,readBlanks,matchable}=window.AnswerEditors;
  // Scan horizontal rules, including dotted leaders. Paired rules with
  // vertical sides are boxes. Two facing columns are a matching question.
  function analyse(image){
    const c=document.createElement('canvas'),w=1000,h=Math.round(1000*image.height/image.width);
    if(h>4800||h<40)return {lines:[],left:[],right:[]};
    c.width=w;c.height=h;
    const ctx=c.getContext('2d');ctx.drawImage(image,0,0,w,h);
    const data=ctx.getImageData(0,0,w,h).data;
    const ink=(x,y)=>data[(y*w+x)*4]<182&&data[(y*w+x)*4+3]>100;
    const lines=[];
    for(let y=1;y<h;y++){
      let start=-1,last=-20,count=0;
      for(let x=0;x<w+10;x++){
        if(x<w&&ink(x,y)){
          if(start<0)start=x;
          last=x;count++;
        }else if(start>=0&&x-last>8){
          const width=last-start+1;
          if(width>=86&&count/width>.13){
            const prev=lines.slice(-12).find(l=>y-l.end<5&&Math.abs(l.x-start)<10&&Math.abs(l.w-width)<14);
            if(prev)prev.end=y;
            else lines.push({x:start,y,end:y,w:width,solid:count/width>.84});
          }
          start=-1;count=0;
        }
      }
    }
    const boxes=[],used=new Set();
    for(const t of lines){
      if(!t.solid||used.has(t))continue;
      const b=lines.find(l=>l.solid&&l.y>t.y+24&&l.y<t.y+175&&Math.abs(l.x-t.x)<6&&Math.abs(l.w-t.w)<7);
      if(!b)continue;
      let edges=0;
      for(let y=t.y;y<b.y;y++){
        const edge=x=>[-2,-1,0,1,2].some(d=>ink(x+d,y));
        if(edge(t.x)&&edge(t.x+t.w-1))edges++;
      }
      if(edges<(b.y-t.y)*.7)continue;
      used.add(t);used.add(b);boxes.push({...t,h:b.y-t.y});
    }
    const left=boxes.filter(b=>b.x+b.w<485),right=boxes.filter(b=>b.x>515);
    const pairs=left.length>=2&&right.length>=2;
    const blanks=lines.filter(l=>!used.has(l)&&l.y>35&&l.w<940&&
      !boxes.some(b=>l.y>=b.y&&l.y<=b.y+b.h&&l.x>=b.x-5&&l.x<b.x+b.w)&&
      l.end-l.y<=5&&[-13,-10,-8,-6,-4,5,7,9].every(delta=>{
        const y=delta<0?l.y+delta:l.end+delta;
        let n=0;for(let x=l.x+6;x<l.x+l.w-6;x++)if(ink(x,y))n++;
        return n<l.w*.035;
      })).slice(0,32);
    return {height:h,lines:blanks.map(l=>({x:l.x,y:l.y-34,w:l.w,h:36})),left:pairs?left:[],right:pairs?right:[]};
  }

  function paper(view,stage,image,area,tools,id,hint){
    const region=analyse(image),{left,right,lines}=region,height=region.height||1000*image.height/image.width;
    const modes=el(tools,'select','sd-mode');modes.setAttribute('aria-label','Answer format');
    const layer=el(stage,'div','sd-layer'),wrap=area.closest('.pp-sheet');
    const text=el(area.parentElement,'p','sd-help');area.before(text);
    const options={text:'Written answer',code:'Pseudocode'};
    if(lines.length)options.fill='Fill in the blanks';
    if(left.length&&left.length<=26)options.match='Match the boxes';
    options.manual='Place answer boxes';
    for(const [value,label] of Object.entries(options))el(modes,'option','',label).value=value;
    const key='cs-layout-v1:'+id;
    let layout={boxes:[]};
    try{
      const saved=JSON.parse(localStorage.getItem(key));
      if(Array.isArray(saved?.boxes)&&saved.boxes.length<=32&&saved.boxes.every(box=>
        ['x','y','w','h'].every(k=>Number.isFinite(box?.[k]))&&box.x>=0&&box.y>=0&&
        box.w>0&&box.h>0&&box.x+box.w<=1000&&box.y+box.h<=height+1))layout=saved;
    }catch{}
    let active,detach;
    function compatible(mode){
      if(!Object.hasOwn(options,mode))return false;
      if(mode==='match')return matchable(area.value,left.length,right.length);
      if(mode==='fill'||mode==='manual')return !!readBlanks(area.value,mode==='fill'?lines.length:layout.boxes.length);
      return true;
    }
    const suggested=compatible('match')?'match':compatible('fill')?'fill':'text';
    const chosen=layout.mode||hint||suggested;
    modes.value=compatible(chosen)?chosen:'text';
    function keep(){
      try{localStorage.setItem(key,JSON.stringify(layout));}catch{text.textContent+=' This layout will only last until you leave the page.';}
    }
    function draw(){
      const mode=modes.value,overlay=['match','fill','manual'].includes(mode);
      if(!compatible(mode)){
        modes.value=active;
        alert('This format cannot show your whole answer. Your text has been kept. Copy it before clearing it to switch formats.');
        return;
      }
      active=mode;layout.mode=mode;
      const labels=wrap.querySelector('.hw-labels');
      if(labels)labels.hidden=overlay||mode==='code';
      wrap.dataset.mode=mode;
      layer.replaceChildren();layer.onclick=null;layer.classList.toggle('sd-placing',mode==='manual');
      detach?.();detach=null;
      stage.classList.toggle('sd-zoomed',overlay);
      area.hidden=overlay;area.parentElement.querySelector('.pp-answer-line label').textContent=overlay?'How to answer':'Your answer';
      text.hidden=!overlay;text.replaceChildren();
      if(mode==='match'){
        text.textContent='Select a box on the left, then one on the right. Select the same pair again to remove the line.';
        linkBoard(layer,area,left,right,height);
      }else if(mode==='fill'){
        text.textContent='Type in the green boxes on the question. Press Tab to move to the next blank.';
        blanks(layer,area,lines,height);
      }else if(mode==='manual'){
        text.textContent='Select a blank space on the question to add an answer box. Positions are saved on this device.';
        const render=()=>{layer.replaceChildren();blanks(layer,area,layout.boxes,height);};
        render();
        layer.onclick=e=>{
          if(e.target!==layer||area.disabled||area.readOnly||layout.boxes.length>=32)return;
          const rect=layer.getBoundingClientRect(),x=Math.max(0,Math.min(880,(e.clientX-rect.left)*1000/rect.width));
          const y=Math.max(0,Math.min(height-40,(e.clientY-rect.top)*height/rect.height-20));
          if(layout.boxes.length===1&&area.value.trim()&&!replace(area,'[1] '+area.value))return;
          layout.boxes.push({x,y,w:Math.min(320,995-x),h:40});keep();render();layer.lastChild.focus();
        };
        button(text,'Remove last box',()=>{
          if(!layout.boxes.length||area.disabled||area.readOnly)return;
          const inputs=layer.querySelectorAll('input'),last=inputs[inputs.length-1];
          if(last.value&&!confirm('Remove the last box and its answer?'))return;
          last.value='';last.oninput();layout.boxes.pop();
          if(layout.boxes.length===1)replace(area,inputs[0].value);
          keep();render();
        });
      }else if(mode==='code')detach=code(area);
      else area.placeholder='Label each part on a new line.';
      keep();
    }
    modes.onchange=draw;draw();
  }
  function draftCopies(prefix){
    const rows=[];
    try{
      for(let i=0;i<localStorage.length;i++){
        const key=localStorage.key(i);
        if(!key?.startsWith(prefix))continue;
        const match=/^(\d{4}-w\d{1,2}):(10|[1-9])(?::[0-9a-f-]{36})?$/.exec(key.slice(prefix.length));
        if(!match)continue;
        const raw=localStorage.getItem(key);
        try{
          const data=JSON.parse(raw);
          if(!Array.isArray(data?.answers)||!data.answers.length||data.answers.length>8||
              data.answers.some(a=>typeof a!=='string'||a.length>4000))continue;
          rows.push({key,raw,sheet:match[1],version:Number(match[2]),data});
        }catch{}
      }
    }catch{}
    return rows.sort((a,b)=>(Number(b.data.at)||0)-(Number(a.data.at)||0));
  }
  function removeDraft(row){
    try{if(localStorage.getItem(row.key)===row.raw)localStorage.removeItem(row.key);}catch{}
  }
  function recovery(key){
    // Each editor writes a different key, including in a duplicated tab.
    // Keeping the key in this closure lets it survive a failed network
    // request while preventing another editor from acknowledging this copy.
    const owner=window.crypto.randomUUID();
    const slot=key+':'+owner;
    return {
      save(data){localStorage.setItem(slot,data);return {key:slot,raw:data};},
      clear:removeDraft
    };
  }
  function mergeDraft(base,local,account){
    const changed=[],conflicts=[];
    const values=account.map((answer,i)=>{
      if(local[i]===answer||base?.[i]===local[i])return answer;
      if(base?.[i]===answer){changed.push(i);return local[i];}
      conflicts.push(i);
      return answer;
    });
    return {values,changed,conflicts};
  }
  return {notes,watch,cutoff,closed,paper,weekly,analyse,plain,code,recovery,draftCopies,removeDraft,mergeDraft};
})();
