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
  const norm=s=>s.normalize('NFKC').toLowerCase().replace(/\s/g,'');
  const tokenize=s=>s.match(/[A-Za-z0-9_]+|\s+|./gu)||[];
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
    if(!item.previous)return;
    const prev=item.previous,card=item.kind==='flashcard';
    const fields=[['title',card?'题面':'标题'],['body',card?'答案':'正文'],['topic','考点']]
      .filter(([key])=>prev[key]!==item[key]);
    const d=el(p,'details','rv-compare');
    const s=el(d,'summary','');
    glyph(s,'arrows-exchange');
    el(s,'strong','','对照上次投稿');
    el(s,'span','',fields.map(([,label])=>label).join('、')+'有改动');
    glyph(s,'chevron-down');
    // Rendering expensive diffs is deferred until opened in the current view.
    d.ontoggle=()=>{
      if(!d.open||d.childElementCount>1)return;
      if(prev.reason)el(d,'p','rv-note','上次建议　'+prev.reason);
      for(const [key,label] of fields){
        const pair=el(d,'div','rv-pair');
        const [a,b]=changes(prev[key],item[key]);
        line(pair,'原'+label,a,true);
        line(pair,'新'+label,b,false);
      }
    };
  }
  function presets(dialog,reason,item,required){
    const area=el(dialog,'div','rv-prompts');
    reason.before(area);
    const head=el(area,'div','rv-head');
    el(head,'strong','',required?'给作者一个具体改法':'给作者的建议（选填）');
    const count=el(head,'small','');
    const options=el(area,'div','rv-options');
    const items=item.kind==='flashcard'?[
      ['补条件','请在题面补齐已知条件，让同学不用猜也能作答。'],
      ['讲原因','请在答案后写出关键一步，解释为什么能得到这个结果。'],
      ['举例验证','请补一个具体例子，写出输入、推导和结果。'],
      ['拆成一问','这张卡涉及多个问题，请选一个考点单独讲清楚。']
    ]:[
      ['对准题意','请对照原题的指令词，补上题目要求但还没回答的部分。'],
      ['补得分点','请参考评分细则，用自己的话补出能拿到这一分的关键步骤。'],
      ['验证边界','请用一个边界值走一遍，写出预期结果并核对你的步骤。'],
      ['讲清改法','请写清容易出错的原因，再用一个例子说明如何改正。']
    ];
    items.push(['保护隐私','请去掉可识别个人的信息，只保留解题所需的条件。']);
    for(const [label,text] of items){
      const b=el(options,'button','rv-preset',label);b.type='button';b.title=text;
      b.onclick=()=>{
        if(!reason.value.includes(text)){
          const next=(reason.value.trim()?reason.value.trim()+'\n':'')+text;
          if(next.length>reason.maxLength){
            dialog.querySelector('.co-warn').textContent='加上这条建议会超过 200 字，请先精简。';return;
          }
          reason.value=next;
        }
        reason.dispatchEvent(new Event('input'));reason.focus();
      };
    }
    reason.placeholder='选择上面的建议后可以修改，也可以直接写。请勿包含身份信息。';
    reason.required=required;
    return confirm=>{
      const update=()=>{
        count.textContent=reason.value.length+' / 200';
        confirm.disabled=required&&!reason.value.trim();
        dialog.querySelector('.co-warn').textContent='';
      };
      reason.addEventListener('input',update);update();
    };
  }
  function coach(form,origin,card,title,body,agree){
    if(!origin)return null;
    const root=el(form,'section','rv-coach');
    form.prepend(root);
    const head=el(root,'div','rv-head');
    glyph(head,'messages');
    el(head,'strong','',origin.previous.reason?'上次教师建议':'修改后再送审');
    const state=el(head,'small','');state.setAttribute('role','status');
    if(origin.previous.reason)el(root,'p','',origin.previous.reason);
    const help=el(root,'p','rv-hint');
    const original=el(root,'details','rv-original');
    el(original,'summary','','查看原稿');
    el(original,'strong','',origin.previous.title);
    el(original,'p','',origin.previous.body);
    function changed(){
      return !origin.closed&&(norm(title.value)!==norm(origin.previous.title)||norm(body.value)!==norm(origin.previous.body));
    }
    function update(){
      root.classList.toggle('rv-ready',changed());
      state.textContent=origin.closed?'已有新版':changed()?'内容已改动':'待修改';
      help.textContent=origin.closed?'同一原稿已送审过。可复制保留这里的文字，在“我的投稿”查看最新版。':
        changed()?'再读一次，确认已回应上次反馈。通过后才会分享。':
        card?'请修改题面或答案。只换考点、大小写或空格不算修改。':'请修改标题或正文。投稿类型和原题保持不变。';
      agree.disabled=!!origin.closed;
      if(agree.disabled)agree.checked=false;
    }
    title.addEventListener('input',update);body.addEventListener('input',update);
    update();
    return {changed,update};
  }
  function banner(parent,count,go){
    if(!count)return;
    const wrap=el(parent,'section','rv-banner');
    const icon=el(wrap,'div','rv-icon');glyph(icon,'pencil');
    const main=el(wrap,'div','');
    el(main,'strong','',count+' 篇投稿等你修改');
    el(main,'p','','看看教师的建议，改好后再送审。');
    const btn=el(wrap,'button','co-main rv-go','查看建议');btn.type='button';btn.onclick=go;
    glyph(btn,'chevron-right');
  }
  return {presets,compare,coach,banner};
})();
