'use strict';
// Revision comparisons are made only from the private history/moderation response.
// No HTML interpretation, browser storage, third-party scripts or model requests.
window.Resubmit=(()=>{
  function el(p,tag,cls,text){
    const n=document.createElement(tag);n.className=cls;
    if(text!=null)n.textContent=text;
    p.append(n);return n;
  }
  function glyph(p,name){el(p,'i','ti ti-'+name).setAttribute('aria-hidden','true');}
  const str=s=>typeof s==='string'?s:'';
  const norm=s=>str(s).normalize('NFKC').toLowerCase().replace(/\s/g,'');
  const tokenize=s=>str(s).match(/[A-Za-z0-9_]+|\s+|./gu)||[];
  // Word boundaries for English, individual characters for CJK. For unusually
  // long comparisons retain just the matching ends to bound memory on phones.
  function changes(before,after){
    const a=tokenize(before),b=tokenize(after);
    const sameA=new Set(),sameB=new Set();
    let i=0,j=0,m=a.length,n=b.length;
    function keep(x,y){sameA.add(x);sameB.add(y);}
    while(i<m&&j<n&&a[i]===b[j])keep(i++,j++);
    while(i<m&&j<n&&a[m-1]===b[n-1])keep(--m,--n);
    if((m-i)*(n-j)<=240000&&m>i&&n>j){
      const width=n-j+1,start=i,left=j;
      const score=new Uint16Array((m-i+1)*width);
      const pos=(x,y)=>(x-start)*width+y-left;
      for(let x=m-1;x>=start;x--)for(let y=n-1;y>=left;y--){
        score[pos(x,y)]=a[x]===b[y]?1+score[pos(x+1,y+1)]:Math.max(score[pos(x+1,y)],score[pos(x,y+1)]);
      }
      while(i<m&&j<n){
        if(a[i]===b[j])keep(i++,j++);
        else if(score[pos(i+1,j)]>=score[pos(i,j+1)])i++;
        else j++;
      }
    }
    return [[a,sameA],[b,sameB]];
  }
  function line(parent,tag,parts,old){
    const [tokens,kept]=parts;
    const wrap=el(parent,'div','rv-version'+(old?' rv-old':''));
    el(wrap,'small','',tag);
    const p=el(wrap,'p','');
    for(let i=0;i<tokens.length;){
      const start=i,plain=kept.has(i);
      while(i<tokens.length&&kept.has(i)===plain)i++;
      const text=tokens.slice(start,i).join('');
      if(plain)p.append(text);
      else el(p,old?'del':'ins','',text);
    }
  }
  function compare(p,item){
    if(!item||typeof item!=='object'||!item.previous||typeof item.previous!=='object')return;
    const prev=item.previous,card=item.kind==='flashcard';
    const fields=[['title',card?'Question':'Title'],['body',card?'Answer':'Body'],['topic','Topic']]
      .filter(([key])=>prev[key]!==item[key]);
    const d=el(p,'details','rv-compare');
    const s=el(d,'summary','');
    glyph(s,'arrows-exchange');
    el(s,'strong','','Compare versions');
    el(s,'span','',fields.length?'Changed '+fields.map(([,label])=>label).join(', '):'No text changes');
    glyph(s,'chevron-down');
    // Rendering expensive diffs is deferred until opened in the current view.
    d.ontoggle=()=>{
      if(!d.open||d.childElementCount>1)return;
      if(prev.reason)el(d,'p','rv-note','Previous suggestion · '+prev.reason);
      for(const [key,label] of fields){
        const pair=el(d,'div','rv-pair');
        const value=post=>key==='topic'?window.CSEnglish.text(str(post[key])):str(post[key]);
        const [a,b]=changes(value(prev),value(item));
        line(pair,label+' · Before',a,true);
        line(pair,label+' · After',b,false);
      }
    };
  }
  function presets(dialog,reason,item,required){
    const area=el(dialog,'div','rv-prompts');
    reason.before(area);
    const head=el(area,'div','rv-head');
    el(head,'strong','',required?'Suggest one specific improvement':'Advice for the author (optional)');
    const count=el(head,'small','');
    const options=el(area,'div','rv-options');
    const items=item.kind==='flashcard'?[
      ['Add context','Include all the given information so readers can answer without guessing.'],
      ['Why?','Show the key step that explains your answer.'],
      ['Example','Give a specific example with input, steps and output.'],
      ['One question','Focus the card on one question.']
    ]:[
      ['Follow the prompt','Check the command word and answer each part of the question.'],
      ['Marking point','Use the mark scheme to explain the missing step in your own words.'],
      ['Boundary','Trace a boundary value and compare with the expected result.'],
      ['Correction','Explain the mistake and show how to fix it with an example.']
    ];
    items.push(['Privacy','Remove personal details and keep only what is needed for the question.']);
    for(const [label,text] of items){
      const b=el(options,'button','rv-preset',label);b.type='button';b.title=text;
      b.onclick=()=>{
        if(!reason.value.includes(text)){
          const next=(reason.value.trim()?reason.value.trim()+'\n':'')+text;
          if(next.length>reason.maxLength){
            const warn=dialog.querySelector('.co-warn');if(warn)warn.textContent='This would exceed 200 characters. Shorten the comment first.';return;
          }
          reason.value=next;
        }
        reason.dispatchEvent(new Event('input'));reason.focus();
      };
    }
    reason.placeholder='Pick a suggestion or write your own. Omit personal details.';
    reason.required=required;
    return confirm=>{
      const update=()=>{
        count.textContent=reason.value.length+' / 200';
        confirm.disabled=required&&!reason.value.trim();
        const warn=dialog.querySelector('.co-warn');if(warn)warn.textContent='';
      };
      reason.addEventListener('input',update);update();
    };
  }
  function coach(form,origin,card,title,body,agree){
    if(!origin||!origin.previous||typeof origin.previous!=='object')return null;
    const root=el(form,'section','rv-coach');
    form.prepend(root);
    const head=el(root,'div','rv-head');
    glyph(head,'messages');
    el(head,'strong','',origin.previous.reason?'Teacher advice':'Revise and resubmit');
    const state=el(head,'small','');state.setAttribute('role','status');
    if(origin.previous.reason)el(root,'p','',origin.previous.reason);
    const help=el(root,'p','rv-hint');
    const original=el(root,'details','rv-original');
    el(original,'summary','','Original');
    el(original,'strong','',str(origin.previous.title));
    el(original,'p','',str(origin.previous.body));
    function changed(){
      return !origin.closed&&(norm(title.value)!==norm(origin.previous.title)||norm(body.value)!==norm(origin.previous.body));
    }
    function update(){
      root.classList.toggle('rv-ready',changed());
      state.textContent=origin.closed?'Newer version':changed()?'Edited':'To revise';
      help.textContent=origin.closed?'Already submitted. Save this text separately and check My posts for the latest version.':
        changed()?'Check that your changes address the feedback. Only approved posts are shared.':
        card?'Edit the question or answer. Changes to topic, case or spacing alone do not count.':'Edit the title or content. Keep the post type and question.';
      agree.disabled=!!origin.closed;
      if(agree.disabled)agree.checked=false;
    }
    title.addEventListener('input',update);body.addEventListener('input',update);
    update();
    return {changed,update};
  }
  function banner(parent,count,go){
    if(!Number.isInteger(count)||count<1)return;
    const wrap=el(parent,'section','rv-banner');
    const icon=el(wrap,'div','rv-icon');glyph(icon,'pencil');
    const main=el(wrap,'div','');
    el(main,'strong','',count+(count===1?' post':' posts')+' to revise');
    el(main,'p','','Check your feedback, then resubmit.');
    const btn=el(wrap,'button','co-main rv-go','See feedback');btn.type='button';btn.onclick=go;
    glyph(btn,'chevron-right');
  }
  return {presets,compare,coach,banner};
})();
