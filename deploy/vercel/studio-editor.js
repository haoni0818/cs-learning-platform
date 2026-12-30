'use strict';

window.StudioEditor=(()=>{
  const codes=window.StudioCodes;
  const format=(item,n)=>String(n).replace('-','−')+(item.unit?' '+item.unit:'');
  const blank=n=>n<0?'−'+Math.abs(n):String(n);
  const line=(item,value)=>item.traps.find(t=>t.value===value);
  function design(host,d,api){
    const {add,button,drafts,open,save,state,persistent,day,done}=api;
    const family=codes.tools[d.kind];
    const bar=add(host,'div','case-bar');
    const back=button(bar,'exit','',()=>{
      if(d.step===0)return api.returnRound?api.exit():open();
      d.step--;draw();
    });
    add(bar,'strong','','Question Studio');
    const menu=button(bar,'studio-leave','Exit',()=>open());
    const progress=add(host,'div','case-progress');
    for(let i=0;i<3;i++)add(progress,'i','');
    const body=add(host,'div','case-stage');
    const warning=add(host,'p','studio-warning');
    warning.setAttribute('role','status');
    function store(){
      warning.textContent=drafts.write(d)?'':'Draft kept in memory only. Reloading will lose your edits.';
    }
    function forward(){d.step++;draw();}
    function draw(){
      store();
      body.replaceChildren();body.dataset.step=d.step;
      back.textContent=d.step?'‹ Back':api.returnRound?'‹ Results':'‹ Studio';menu.hidden=!d.step;
      [...progress.children].forEach((el,i)=>el.classList.toggle('lit',i<d.step));
      const title=['Set the question','Pick two wrong answers','Try your question'][d.step];
      add(body,'span','eyebrow',(d.step+1)+' of 3 · '+family.name);
      const heading=add(body,'h2','case-prompt',title);
      if(d.step===0)setup();
      else if(d.step===1)traps();
      else preview();
      heading.tabIndex=-1;heading.focus({preventScroll:true});
      if(window.scrollY>host.offsetTop)host.scrollIntoView({block:'start',behavior:'instant'});
    }

    function setup(){
      const scene=add(body,'div','studio-paper');
      const parts=add(scene,'div','studio-parts');
      parts.setAttribute('aria-hidden','true');
      const prompt=add(scene,'p','');
      prompt.setAttribute('aria-live','polite');
      const fields=add(body,'div','studio-fields');
      function render(){
        const values=family.fields.map((field,i)=>field.values[i?d.b:d.a]);
        parts.replaceChildren();
        if(d.kind===5){
          for(const strip of values){
            const group=add(parts,'span','studio-strip');
            for(const ch of strip)add(group,'b','strip-'+ch,ch);
          }
        }else{
          if(d.kind===2&&d.b===1)values[0]=values[0].toLowerCase();
          if(d.kind===3)values[1]+=' colours';
          if(d.kind===4)values[1]+=' bits';
          for(const text of values)add(parts,'span','studio-value',text);
        }
        prompt.textContent=family.make(d.a,d.b).prompt;
        window.ExamLayout?.preview(prompt);
      }
      family.fields.forEach(({name,values},i)=>{
        const key=i?'b':'a';
        const field=add(fields,'label','');
        add(field,'span','',name);
        const pick=add(field,'select','');
        values.forEach((value,index)=>{
          const opt=add(pick,'option','',value);
          opt.value=index;opt.selected=index===d[key];
        });
        pick.onchange=()=>{
          if(d[key]===pick.selectedIndex||pick.selectedIndex<0)return;
          d[key]=pick.selectedIndex;d.picks=[];render();store();
          note.textContent='Pick new wrong answers for this version.';
        };
      });
      const note=add(body,'p','studio-help',d.picks.length?
        'Changing either value resets the wrong answers. Shared links stay the same.':
        'Choose your values. The correct answer is calculated for you.');
      render();
      button(body,'primary','Design answers',forward);
    }
    function traps(){
      const item=family.make(d.a,d.b);
      const key=add(body,'div','studio-key');
      add(key,'span','','Correct answer');add(key,'strong','',format(item,item.answer));
      const reveal=add(body,'details','studio-reason');
      add(reveal,'summary','','Check the working');
      const prompt=add(reveal,'p','',item.prompt);
      window.ExamLayout?.preview(prompt);
      add(reveal,'p','',item.why);
      const list=add(body,'div','studio-traps');
      const [min,max]=codes.bounds[d.kind];
      const other=add(body,'form','studio-custom');
      const label=add(other,'label','');
      add(label,'span','','Or write your own');
      const input=add(label,'input','');
      input.type='text';input.maxLength=6;input.autocomplete='off';input.spellcheck=false;
      input.inputMode=min<0?'text':'numeric';input.placeholder=blank(min)+' to '+max;
      const include=add(other,'button','secondary','Add');
      include.type='submit';
      const message=add(body,'p','studio-message');
      message.setAttribute('role','status');
      const next=button(body,'primary','Try my question',forward);
      const buttons=new Map();
      function redraw(status){
        for(const [n,entry] of buttons)entry.setAttribute('aria-pressed',d.picks.includes(n));
        const left=2-d.picks.length;
        message.textContent=status||(left?'Choose '+left+' more.':'Both choices are distinct. Ready to try.');
        message.classList.toggle('error',!!status);
        next.disabled=!!left;
      }
      function option(value,text,custom){
        const b=button(list,'studio-trap','',()=>{
          if(d.picks.includes(value)){
            d.picks=d.picks.filter(v=>v!==value);
            if(custom){b.remove();buttons.delete(value);input.focus({preventScroll:true});}
          }else if(d.picks.length===2)return redraw('Unselect a value before adding another.');
          else d.picks.push(value);
          store();redraw();
        });
        buttons.set(value,b);
        const box=add(b,'i','studio-box');box.setAttribute('aria-hidden','true');
        const mark=document.createElementNS('http://www.w3.org/2000/svg','svg');
        const path=document.createElementNS(mark.namespaceURI,'path');
        mark.setAttribute('viewBox','0 0 24 24');
        path.setAttribute('d','M4 12L9 17 20 7');mark.append(path);box.append(mark);
        add(b,'span','',text);add(b,'strong','',format(item,value));
      }
      for(const trap of item.traps)option(trap.value,trap.label,false);
      for(const value of d.picks)if(!line(item,value))option(value,'Your value',true);
      other.onsubmit=e=>{
        e.preventDefault();
        const raw=input.value.normalize('NFKC').trim().replace('−','-'),n=Number(raw);
        if(!/^-?\d{1,4}$/.test(raw)||n<min||n>max)return redraw('Use a whole number from '+blank(min)+' to '+max+'.');
        if(n===item.answer)return redraw('That is the correct answer. Pick a different number.');
        if(d.picks.includes(n))return redraw('That value is already selected.');
        if(d.picks.length===2)return redraw('Unselect a value before adding another.');
        if(!buttons.has(n))option(n,'Your value',true);
        d.picks.push(n);store();input.value='';redraw();buttons.get(n).focus({preventScroll:true});
      };
      redraw();
    }
    function preview(){
      const id=codes.code(d.kind,d.a,d.b,d.picks),row=codes.parse(id);
      const {item}=row;
      const values=codes.options(row);
      const question=add(body,'p','studio-preview',item.prompt);
      window.ExamLayout?.preview(question);
      const shelf=window.StudioLog.list(state).mine;
      if(!shelf.includes(id)&&shelf.length===window.StudioLog.mineLimit){
        add(body,'p','studio-warning','My questions is full. Remove a saved design to make room. Your draft stays in this tab.');
        button(body,'primary','Manage my questions',()=>open('#studio/mine'));
        return;
      }
      window.CasePractice.choose(body,{question:'Which answer is correct?',choices:values.map(n=>format(item,n)),kind:'reasons',
        cta:persistent?'Check and keep':'Check answer',submit:index=>{
          if(values[index]!==item.answer){
            question.nextElementSibling.remove();
            const tip=add(body,'div','case-solution');
            add(tip,'strong','','Check your working');
            add(tip,'p','',line(item,values[index])?.why??item.hint);
            button(body,'primary','Try again',draw).focus({preventScroll:true});
            return true;
          }
          if(!window.StudioLog.update(state,'keep',id,undefined,day(),save))return false;
          drafts.drop(d.kind);done(id);return true;
        }});
      add(body,'p','studio-help',persistent?'Solve it to save a copy in My questions. Only you can see this test.':
        'Practice only. This profile cannot keep a copy.');
    }
    draw();
  }
  return Object.freeze({design,format,line});
})();
