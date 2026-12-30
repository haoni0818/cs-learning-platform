'use strict';
// The two choices explain a method. They do not submit or change an answer.
window.MistakeGuide=(()=>{
  const display=value=>window.CSEnglish?.text?.(value)??value;
  function node(p,tag,cls='',text){
    const n=document.createElement(tag);
    n.className=cls;
    if(text!=null)n.textContent=display(text);
    p.append(n);return n;
  }
  const box=(p,c)=>node(p,'div',c);
  function icon(p,key){
    node(p,'i','ti ti-'+key).setAttribute('aria-hidden','true');
  }
  function show(host,g,hint){
    // A two-character string also has length 2 but no .entries(): require a
    // real array of two strings, plus string copy fields, before rendering.
    if(!host||!g||!Array.isArray(g.options)||g.options.length!==2||
       !g.options.every(o=>typeof o==='string'&&o)||![0,1].includes(g.key)||
       ![g.title,g.tip,g.prompt,g.why].every(v=>typeof v==='string'))return false;
    const panel=node(host,'section','mg-card');
    panel.dataset.code=g.code;
    const heading=box(panel,'mg-heading');
    const token=box(heading,'mg-token');
    icon(token,'bulb');
    const caption=box(heading,'');
    node(caption,'small','','Check this first');
    node(caption,'strong','',g.title);
    node(panel,'p','mg-tip',g.tip);
    const review=box(panel,'mg-review');
    const question=box(review,'mg-question');
    node(question,'span','','Self-check');
    node(question,'b','',g.prompt);
    const row=box(review,'mg-row');row.setAttribute('role','group');
    row.setAttribute('aria-label',display(g.prompt));
    let result;
    for(const [i,text] of g.options.entries()){
      const b=node(row,'button','mg-choice');b.type='button';
      b.setAttribute('aria-pressed','false');b.dataset.index=i;
      node(b,'span','mg-letter',i?'B':'A').setAttribute('aria-hidden','true');
      node(b,'span','',text);
      b.onclick=()=>{
        if(!panel.isConnected)return;
        const ok=i===g.key;
        for(const choice of row.children){
          choice.setAttribute('aria-pressed',String(choice===b));
          choice.dataset.mark=choice!==b?'':ok?'yes':'no';
        }
        if(!result){result=box(review,'mg-result');result.setAttribute('role','status');}
        result.replaceChildren();result.dataset.ok=String(ok);
        icon(result,ok?'circle-check':'refresh');
        const label=box(result,'');
        node(label,'b','',ok?'Good thinking. Try the question again.':'Think it through and try another option.');
        node(label,'p','',g.why);
        result.scrollIntoView({block:'nearest'});
      };
    }
    if(hint){
      const d=node(panel,'details','mg-hint');
      const trigger=node(d,'summary');icon(trigger,'chevron-down');
      trigger.append('Show hint');
      node(d,'p','',hint);
    }
    return true;
  }
  function recap(host,r){
    if(!host||!r||typeof r.title!=='string'||typeof r.why!=='string')return;
    const panel=box(host,'mg-reminder');
    const tag=box(panel,'mg-caption');
    icon(tag,'bulb');node(tag,'b','','Remember · '+r.title);
    node(panel,'p','',r.why);
  }
  return {show,recap};
})();
