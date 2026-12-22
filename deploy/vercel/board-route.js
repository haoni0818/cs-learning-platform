'use strict';

// This document has no access to the class adapter. Its fragment names only
// a fixed example. The QR is precomputed locally from that same public link.
(() => {
  const host=document.getElementById('board');
  const topics=['Storage units','Binary to hex','Binary-coded decimal','Denary to binary',
    'Two’s complement','One’s complement','Reading positive values','Reading negative values'];
  const hash=(q,v)=>new URL(window.Warmup.url(q,v)).hash;
  function qr(box,link){
    if(!Object.hasOwn(qrCodes,link))return;
    const bytes=atob(qrCodes[link]);
    const ns='http://www.w3.org/2000/svg';
    const svg=document.createElementNS(ns,'svg'),pixels=document.createElementNS(ns,'path');
    svg.setAttribute('viewBox','-4 -4 '+(qrSize+8)+' '+(qrSize+8));
    svg.setAttribute('shape-rendering','crispEdges');
    svg.setAttribute('aria-label','Scan to try this question');
    svg.setAttribute('role','img');
    let path='';
    for(let k=0;k<qrSize*qrSize;k++){
      if(bytes.charCodeAt(k>>3)&(128>>(k%8)))path+='M'+(k%qrSize)+' '+Math.floor(k/qrSize)+'h1v1h-1Z';
    }
    pixels.setAttribute('d',path);
    pixels.setAttribute('fill','#071e19');
    svg.append(pixels);box.append(svg);
  }
  function menu(invalid){
    const section=document.createElement('section');
    section.className='board-menu';
    const label=document.createElement('p');
    label.textContent='Cambridge 9618  /  Chapter 1';
    const title=document.createElement('h1');
    title.textContent='Class warm-ups';
    const note=document.createElement('p');
    note.textContent=invalid?'This example is unavailable. Choose a topic below.':
      'Choose a topic. Students can scan the question before you reveal each step.';
    const list=document.createElement('nav');
    list.setAttribute('aria-label','Warm-up topics');
    topics.forEach((name,i)=>{
      const link=document.createElement('a');
      const no=document.createElement('span');
      no.textContent='0'+(i+1);
      link.href=hash(i,0);
      link.append(no,name);list.append(link);
    });
    section.append(label,title,note,list);
    host.replaceChildren(section);
  }
  function show(){
    const ref=window.Warmup.parse(location.hash);
    if(!ref)return menu(!!location.hash&&location.hash!=='#topics');
    const {q,variant}=ref;
    window.ClassBoard.render(host,{q,variant,topic:topics[q],item:window.Warmup.items[q][variant],
      link:window.Warmup.url(q,variant),qr,change:next=>{
        if(window.Warmup.url(q,next)){
          history.replaceState(null,'',hash(q,next));
          show();
        }
      }});
  }
  window.addEventListener('hashchange',show);
  show();
})();
