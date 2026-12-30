// Exercise the same renderers used in practice, without recording answers.
async () => {
 const ex=document.querySelector('.question');
 const b=(await(await fetch('./bank.json')).json()).topics;
 const audit=[],groups={};
 for(let [idx,s] of b.flatMap(t=>t.skills).entries())for(let [n,q] of s.items.entries()){
  audit.push(['main',q]);
  for(let v of [0,1])audit.push(['rewrite',StudioRemix.make(b,idx,n,v)]);
 }
 for(let t of StudioCodes.tools)for(let a of t.fields[0].values.keys())for(let n of t.fields[1].values.keys())audit.push(['studio',t.make(a,n)]);
 const checks=await ChoiceChecks.load(),seen=new Set();
 for(let q of GuestNetworks.topics.flatMap(t=>t.skills).flatMap(s=>s.items)){
  audit.push(['choice',q]);
  if(!q.check)continue;
  const ref=q.check.ref;
  if(Number.isInteger(ref)){
   if(seen.has(ref)||!checks[ref]?.prompt)throw Error('Invalid quick check '+ref);
   seen.add(ref);
   audit.push(['check',checks[ref]]);
  }else audit.push(['check',q.check]);
 }
 if(seen.size!==checks.length)throw Error('Unlinked quick checks');
 for(let q of [...WeekOne.items,...Warmup.items.flat(),...Object.values(GuestTransfer.items).flat()])audit.push(['weekly',q]);
 for(let q of [...RepairBits,...RepairMedia,...BeatCases,...ExamCases])audit.push(['case',q]);
 for(let q of [...RecapG11,...RecapG12].flatMap(t=>t.items))audit.push(['review',q]);
 let bad=[],sum=0,kmap=0,tabs=0;
 const add=(p,t,c,s)=>{const n=document.createElement(t);n.className=c;n.textContent=s||'';p.append(n);return n};
 for(let [group,q] of audit){
  groups[group]=(groups[group]||0)+1;
  ex.replaceChildren();const prompt=add(ex,'h2','');
  ExamLayout.render(prompt,q.prompt,TermHelp.render);
  if(q.code)ExamLayout.example(ex,q.code,add);
  for(const answer of q.choices||q.options||[])ExamLayout.option(add(ex,'span','network-text',answer),q.prompt);
  if(ex.querySelector('.exam-addition'))sum++;
  if(ex.querySelector('.exam-map'))kmap++;
  if(ex.querySelector('.exam-data'))tabs++;
  const right=ex.getBoundingClientRect().right;
  if(ex.scrollWidth>ex.clientWidth+1||document.documentElement.scrollWidth>innerWidth+1||
     [...ex.querySelectorAll('.exam-word,.exam-row,.exam-fields,.exam-data')].some(n=>n.getBoundingClientRect().right>right+1||n.scrollWidth>n.clientWidth+1))bad.push([group,q.prompt,ex.scrollWidth,ex.clientWidth]);
 }
 return {groups,sum,kmap,tabs,bad:bad.length,first:bad.slice(0,3)};
}
