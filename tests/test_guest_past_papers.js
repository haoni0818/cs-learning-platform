'use strict';

const test=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const source=require('node:fs').readFileSync(require('node:path').join(__dirname,'../deploy/vercel/past-papers.js'),'utf8');
const first='9618_w23_11_q1',second='9618_s24_42_q2',locked='9618_w22_13_q9';
const image='data:image/webp;base64,UklGRhoAAABXRUJQVlA4TA0AAAAvAAAAEAcQERGIiP4HAA==';
const items=[first,second,locked].map((id,i)=>({id,marks:4,topic:'Chapter '+(i===1?19:1)+' · Example',
  chapters:[i===1?19:1],tags:i===1?['Python']:[],locked:false}));
const flush=()=>new Promise(resolve=>setImmediate(resolve));

async function mount(options={},adapter={}){
  const events={},calls=[],route=[];
  let focused;
  function node(tag){
    return {tag,children:[],className:'',isConnected:true,attributes:{},
      setAttribute(k,v){this.attributes[k]=v;},
      append(n){this.children.push(n);n.parent=this;},
      remove(){this.isConnected=false;this.replaceChildren();this.parent.children=this.parent.children.filter(c=>c!==this);},
      replaceChildren(){for(const child of [...this.children])child.remove();},
      focus(){focused=this;},scrollIntoView(){},getBoundingClientRect(){return {top:0};},
      classList:{contains:()=>false},querySelector:q=>q==='.past-search'?get('past-search'):
        q===':focus'&&focused?.isConnected?focused:null};
  }
  const host=node('main');
  const api={
    list:async()=>items,
    async question(...args){calls.push(['question',...args]);return {images:[image],files:[]};},
    async attempt(...args){calls.push(['attempt',...args]);},
    async scheme(...args){calls.push(['scheme',...args]);return {images:[image,image]};},
    ...adapter,
  };
  const window={addEventListener(key,fn){events[key]=fn;},ClassCloud:{paperMaxima:{[locked]:4},
    pastPapers:()=>api,losslessImage(src){if(src!==image)throw Error();return {width:1,height:1,blob:{type:'image/webp'}};}}};
  vm.runInNewContext(source,{window,document:{createElement:node},atob,btoa});
  await window.PastPapers.mount(host,{onQuestion:id=>route.push(id),save(...args){calls.push(['save',...args]);return true;},...options});
  await flush();
  function all(n=host){return [n,...n.children.flatMap(all)];}
  const get=cls=>all().find(n=>n.className.split(' ').includes(cls)||n.tag===cls);
  const click=async text=>{
    const b=all().find(n=>n.tag==='button'&&n.textContent===text&&!n.hidden&&!n.disabled);
    assert.ok(b,'missing button '+text);await b.onclick();await flush();
  };
  return {calls,route,events,all,get,click,api,window};
}

test('a private draft can be found, resumed and cleared from a fresh Mistakes view without touching the mark',async()=>{
  const data=new Map();
  const workspace={read:id=>data.get(id),ids:()=>new Set(data.keys()),
    write(id,value){if(value===null)data.delete(id);else data.set(id,value);return true;}};
  const paper=await mount({focusId:second},{workspace});
  const text='(a)\n    total = 10';
  type(paper,text);
  assert.deepEqual(JSON.parse(data.get(second)),{answer:text,marks:4,plain:false,pins:[]});
  paper.events.pagehide();
  const ui=await mount({retryOnly:true,history:{[second]:[1,4]}},{workspace});
  assert.equal(ui.get('past-count').textContent,'1 question');
  assert.equal(ui.get('past-saved-tag').textContent,'Continue answer');
  const picker=ui.get('past-status');
  picker.value='written';picker.onchange();
  await ui.get('past-row').onclick();
  assert.equal(ui.get('textarea').value,text);
  ui.window.confirm=()=>false;
  await ui.click('Clear answer');
  assert.equal(ui.get('textarea').value,text);
  ui.window.confirm=()=>true;
  await ui.click('Clear answer');
  assert.equal(data.size,0);
  assert.ok(ui.get('past-action').disabled);
  await ui.click('‹ All questions');
  assert.equal(ui.get('past-saved-tag'),undefined);
  assert.ok(ui.all().some(n=>n.textContent==='1 / 4'));
  assert.deepEqual(ui.calls,[['question',second]]);
});

test('stored text is never a receipt, an AI result or permission to read a protected answer',async()=>{
  const raw=JSON.stringify({answer:'Own work',marks:4,plain:false,pins:[[99,0,0,0,3,'','']],
    checked:true,job:{},result:{},hint:{text:'untrusted'}});
  const workspace={read:()=>raw,write:()=>true,ids:()=>new Set([first,locked])};
  const ui=await mount({focusId:first},{workspace});
  assert.equal(ui.get('textarea').value,'Own work');
  await ui.click('Check against mark scheme');
  assert.deepEqual(ui.calls,[['question',first],['attempt',first],['scheme',first]]);
  for(const options of [{focusId:locked},{focusId:first,teacher:true}]){
    const safe=await mount(options,{workspace});
    assert.equal(safe.get('textarea'),undefined);
    assert.equal(safe.get('past-saved'),undefined);
  }
  for(const value of ['{broken',JSON.stringify({marks:3,answer:'old'}),JSON.stringify({marks:4,answer:1})]){
    const clean=await mount({focusId:first},{workspace:{...workspace,read:()=>value}});
    assert.equal(clean.get('textarea').value,'');
  }
});

test('Paper 3 topic frequency counts exam series, preserves mixed topics and respects practice locks',async()=>{
  const q=(id,chapters,tags,locked=false)=>({id,marks:4,topic:'Chapter '+chapters[0]+' · Example',chapters,tags,locked});
  const data=[
    q('9618_s25_31_q1',[19],['Algorithms','Recursion']),
    q('9618_s25_32_q1',[19],['Algorithms']),
    q('9618_w25_31_q1',[19,20],['Algorithms','File Processing and Exception Handling']),
    q('9618_w25_31_q2',[20],['Recursion']), // Inconsistent metadata stays in the ordinary catalogue.
    q('9618_w24_31_q3',[19],['Recursion'],true),
    q('9618_w24_41_q1',[19],['Recursion'])
  ];
  for(const teacher of [false,true]){
    const ui=await mount({course:'g12',teacher},{list:async()=>data});
    const count=()=>ui.get('past-count').textContent;
    const choose=(key,value)=>{
      const n=ui.get('past-'+key);
      n.value=value;
      (key==='search'?n.oninput:n.onchange)();
    };
    const topics=ui.all().filter(n=>n.className==='past-topic');
    assert.equal(topics.length,3);
    assert.equal(count(),'6 questions');
    assert.match(topics[0].attributes['aria-label'],/^19.1 · Algorithms in 2 of 2 exam series$/);
    assert.match(topics[1].attributes['aria-label'],/^19.2 · Recursion in 1 of 2 exam series$/);
    topics[0].onclick();
    assert.equal(count(),'3 questions');
    choose('series','w');
    assert.equal(count(),'1 question');
    choose('series','s25');
    assert.equal(count(),'2 questions');
    choose('search','recursion');
    assert.equal(count(),'1 question');
    choose('search','19.2');
    assert.equal(count(),'1 question');
    await ui.click('Clear filters');
    assert.equal(count(),'6 questions');
    choose('search','20.2');
    assert.equal(count(),'1 question');
    choose('search','');
    ui.get('past-topic').onclick();
    choose('paper','4');
    assert.equal(ui.get('past-frequency').hidden,true);
    assert.equal(count(),'1 question');
    choose('paper','3');
    assert.equal(count(),'5 questions');
    assert.deepEqual(ui.calls,[]);
  }
});

test('cross-course search, chapter and source filters retain the answer and the return position',async()=>{
  const ui=await mount();
  const search=ui.get('past-search');
  search.value='python 9618/42';search.oninput();
  const series=ui.get('past-series');series.value='s24';series.onchange();
  const chapter=ui.get('past-chapter');chapter.value='1';chapter.onchange();
  assert.equal(ui.get('past-count').textContent,'0 questions');
  chapter.value='19';chapter.onchange();
  assert.equal(ui.get('past-count').textContent,'1 question');
  await ui.get('past-row').onclick();
  const answer=ui.get('textarea');
  answer.value='Private sample';answer.oninput();
  await ui.click('‹ All questions');
  assert.equal(ui.get('past-search').value,search.value);
  await ui.get('past-row').onclick();
  assert.equal(ui.get('textarea').value,answer.value);
  assert.deepEqual(ui.route,[second,null,second]);
  assert.deepEqual(ui.calls,[['question',second],['question',second]]);
});

test('only a successful receipt opens the scheme and the self-mark can be zero',async()=>{
  const ui=await mount({focusId:second});
  const answer=ui.get('textarea');
  assert.equal(ui.get('past-action').disabled,true);
  answer.value='Do not transmit this answer';answer.oninput();
  const original=ui.api.attempt;
  ui.api.attempt=async()=>{throw Error('private failure');};
  await ui.click('Check against mark scheme');
  assert.ok(!answer.readOnly);
  assert.deepEqual(ui.calls,[['question',second]]);
  ui.api.attempt=original;
  await ui.click('Retry');
  const field=ui.get('past-self').children[0];
  field.value='0';field.onchange();
  await ui.click('Save mark');
  assert.deepEqual(ui.calls,[['question',second],['attempt',second],['scheme',second],['save',second,0,4]]);
  await ui.click('‹ All questions');
  const status=ui.get('past-status');
  status.value='retry';status.onchange();
  assert.equal(ui.get('past-count').textContent,'1 question');
  assert.equal(ui.get('past-score').textContent,'0 / 4');
});

test('homework keeps its protection even if the catalogue flag is missing, teachers can see the scheme',async()=>{
  const g11=await mount({focusId:locked,homework:id=>g11.calls.push(['homework',id])});
  assert.equal(g11.get('textarea'),undefined);
  await g11.click('Open homework');
  assert.deepEqual(g11.calls,[['question',locked],['homework',locked]]);
  const g12=await mount({focusId:locked,course:'g12'});
  assert.equal(g12.get('past-action'),undefined);
  assert.ok(g12.all().some(n=>/reserved for returned G11 homework/.test(n.textContent)));
  const teacher=await mount({teacher:true,focusId:locked});
  await teacher.click('View mark scheme');
  assert.deepEqual(teacher.calls,[['question',locked],['scheme',locked]]);
  assert.equal(teacher.get('past-self'),undefined);
});

test('invalid sources never render and a late receipt cannot reveal the mark scheme after sign-out',async()=>{
  const invalid=await mount({focusId:first},{question:async()=>({images:['https://example.invalid/scan']})});
  assert.equal(invalid.get('img'),undefined);
  assert.ok(invalid.get('past-error'));
  let finish;
  const ui=await mount({history:{[first]:[1,4],[second]:[4,4]},retryOnly:true},
    {attempt:()=>new Promise(resolve=>{finish=resolve;})});
  assert.equal(ui.get('past-count').textContent,'1 question');
  await ui.get('past-row').onclick();
  const answer=ui.get('textarea');answer.value='Example';answer.oninput();
  const pending=ui.get('past-action').onclick();
  ui.events['cs-session-ended']({detail:{role:'student'}});
  finish();await pending;
  assert.deepEqual(ui.calls,[['question',first]]);
  assert.equal(ui.get('past-bank'),undefined);
});

const feedback={score:2,max:4,parts:[
  {part:'Q1(a)',score:2,max:2,credit:'Both symbols are correct.',loss:'',fix:''},
  {part:'Q1(b)',score:0,max:2,credit:'',loss:'The unit is missing.',fix:'Give the value in bytes.'}
],advice:'Check the units before submitting.'};
function type(ui,text){
  const answer=ui.get('textarea');
  answer.value=text;answer.oninput();
}

test('AI marking is explicit, saves one validated result with topic metadata and loads the MS only on request',async()=>{
  const ui=await mount({focusId:first,save(...args){ui.calls.push(['save',...args]);return 'File size';}},{
    async mark(id,answer,onStatus){
      onStatus('Checking part (a)…');
      ui.calls.push(['mark',id,answer]);
      return feedback;
    }
  });
  assert.ok(ui.all().some(n=>n.textContent?.includes('OpenAI')));
  type(ui,'   ');
  assert.ok(ui.get('past-action').disabled);
  type(ui,'(a) A, B');
  assert.deepEqual(ui.calls,[['question',first]]);
  await ui.click('Submit for AI marking');
  assert.deepEqual(ui.calls,[['question',first],['attempt',first],['mark',first,'(a) A, B'],['save',first,2,4,feedback,items[0]]]);
  assert.equal(ui.get('past-daily').textContent,'Added to your Daily three review pool · File size');
  assert.equal(ui.get('past-lost').open,true);
  assert.equal(ui.get('details').open,false);
  // Three stages: where marks were lost, next step, then the delayed score.
  const headings=ui.all().filter(n=>n.tag==='h3').map(n=>n.textContent);
  assert.deepEqual(headings,['1 · Where marks were lost','2 · Next step','3 · Score']);
  assert.equal(ui.get('past-score-box').hidden,true);
  for(const txt of ['Marks lost',feedback.parts[1].loss,feedback.parts[1].fix,feedback.advice])
    assert.ok(ui.all().some(n=>n.textContent===txt),txt);
  await ui.click('Show score');
  assert.equal(ui.get('past-score-box').hidden,false);
  for(const txt of ['2 / 4','Q1(b) · 0/2'])
    assert.ok(ui.all().some(n=>n.textContent===txt),txt);
  await ui.click('View mark scheme');
  assert.deepEqual(ui.calls.at(-1),['scheme',first]);
  await ui.click('Revise answer');
  assert.equal(ui.get('textarea').value,'(a) A, B');
  await ui.click('Submit for AI marking');
  assert.equal(ui.calls.filter(([action])=>action==='mark'||action==='save').length,2);
});

test('a student may bypass AI, including while waiting, without a late AI score replacing a self-mark',async()=>{
  for(const submit of [false,true]){
    let finish,pending;
    const ui=await mount({focusId:first},{
      mark(id,answer,progress){
        progress('Queued for marking…');
        return new Promise(resolve=>{finish=resolve;});
      }
    });
    type(ui,'A private response');
    if(submit){
      pending=ui.get('past-action').onclick();await flush();
      assert.ok(ui.get('textarea').readOnly);
      assert.ok(ui.all().some(n=>n.textContent==='Queued for marking…'));
    }
    await ui.click('Self-mark instead');
    const field=ui.get('past-self').children[0];
    field.value='1';field.onchange();await ui.click('Save mark');
    if(submit){finish(feedback);await pending;}
    else assert.equal(finish,undefined);
    assert.equal(ui.get('past-result'),undefined);
    assert.deepEqual(ui.calls,[['question',first],['attempt',first],['scheme',first],['save',first,1,4]]);
  }
});

test('previous feedback cannot overwrite the current mark without an explicit choice',async()=>{
  const ui=await mount({focusId:first,history:{[first]:[4,4]}},{mark:async()=>feedback,lastMark:async()=>feedback});
  type(ui,'New draft');
  await ui.click('Last AI feedback');
  assert.deepEqual(ui.calls,[['question',first]]);
  await ui.click('Back to answer');
  assert.equal(ui.get('textarea').value,'New draft');
  await ui.click('Last AI feedback');
  assert.equal(ui.get('past-score-box').hidden,true);
  await ui.click('Show score');
  await ui.click('Replace saved 4/4 with this mark');
  assert.deepEqual(ui.calls.at(-1),['save',first,2,4,feedback,items[0]]);
});

test('invalid marks and service errors never save, expose diagnostic data or discard drafts',async()=>{
  for(const result of [{...feedback,score:4},{...feedback,parts:[]},'offline','privacy','limit']){
    const ui=await mount({focusId:first},{mark:async()=>{
      if(typeof result==='string')throw Object.assign(Error('sensitive'),{code:result});
      return result;
    }});
    type(ui,'Sample');
    await ui.click('Submit for AI marking');
    assert.equal(ui.get('past-result'),undefined);
    assert.equal(ui.get('textarea').value,'Sample');
    assert.equal(ui.get('textarea').readOnly,false);
    assert.equal(ui.all().some(n=>n.textContent?.includes('sensitive')),false);
    assert.deepEqual(ui.calls,[['question',first],['attempt',first]]);
    await ui.click('Self-mark instead');
    assert.ok(ui.get('past-self'));
  }
});

test('AI controls are restricted to practice and pending feedback never appears after sign-out',async()=>{
  let finish;
  const adapter={mark:()=>new Promise(resolve=>{finish=resolve;}),lastMark:async()=>feedback,hint:async()=>'A clue'};
  for(const options of [{focusId:first,teacher:true},{focusId:locked}]){
    const ui=await mount(options,adapter);
    assert.equal(ui.get('past-options'),undefined);
    assert.equal(ui.get('past-hint'),undefined);
    assert.equal(ui.get('textarea'),undefined);
  }
  const ui=await mount({focusId:first},adapter);
  type(ui,'Sample');
  const pending=ui.get('past-action').onclick();await flush();
  ui.events['cs-session-ended']({detail:{role:'student'}});
  finish(feedback);await pending;
  assert.deepEqual(ui.calls,[['question',first],['attempt',first]]);
  assert.equal(ui.get('past-bank'),undefined);
});

test('one explicit hint keeps later edits, never opens the MS and can be reopened without paying again',async()=>{
  let finish;
  const ui=await mount({focusId:first},{mark:async()=>feedback,hint(id,text){
    ui.calls.push(['hint',id,text]);
    return new Promise(resolve=>{finish=resolve;});
  }});
  const hint=ui.all().find(n=>n.textContent==='Get a hint');
  assert.ok(hint.hidden);
  type(ui,'  ');assert.ok(hint.hidden);
  type(ui,'First draft');
  assert.equal(hint.hidden,false);
  assert.deepEqual(ui.calls,[['question',first]]);
  const pending=hint.onclick();
  assert.ok(hint.disabled);
  await hint.onclick();
  assert.equal(ui.get('textarea').readOnly,false);
  type(ui,'Edited during the request');
  finish('Think about units.');await pending;
  assert.equal(ui.get('past-hint').textContent,'Think about units.');
  assert.equal(ui.get('textarea').value,'Edited during the request');
  await ui.click('Hide hint');
  assert.ok(ui.get('past-hint').hidden);
  await ui.click('‹ All questions');
  await ui.get('past-row').onclick();
  await ui.click('Show hint');
  assert.equal(ui.get('past-hint').textContent,'Think about units.');
  assert.deepEqual(ui.calls,[['question',first],['hint',first,'First draft'],['question',first]]);
});

test('hint failures keep the draft private and submission available',async()=>{
  const ui=await mount({focusId:first},{mark:async()=>feedback,
    hint:async()=>{throw Object.assign(Error('sensitive'),{code:'privacy'});}});
  type(ui,'Sample answer');
  await ui.click('Get a hint');
  assert.match(ui.get('past-hint').textContent,/Remove personal details/);
  assert.equal(ui.get('textarea').value,'Sample answer');
  assert.equal(ui.get('past-action').disabled,false);
  assert.deepEqual(ui.calls,[['question',first]]);
});

test('a failed autosave can be retried without revealing the score',async()=>{
  let attempts=0;
  const ui=await mount({focusId:first,save(){attempts++;return attempts>1;}},
    {mark:async()=>feedback});
  type(ui,'Sample');
  await ui.click('Submit for AI marking');
  assert.equal(attempts,1);
  assert.equal(ui.get('past-score-box').hidden,true);
  const retry=ui.all().find(n=>n.tag==='button'&&n.textContent==='Retry saving'&&!n.hidden);
  assert.ok(retry,'visible retry before score reveal');
  await ui.click('Retry saving');
  assert.equal(attempts,2);
  assert.equal(retry.hidden,true);
  assert.equal(ui.get('past-score-box').hidden,true);
});

test('an autosave does not reveal an AI mark through the question catalogue',async()=>{
  const ui=await mount({focusId:first},{mark:async()=>feedback,lastMark:async()=>feedback});
  type(ui,'Sample');
  await ui.click('Submit for AI marking');
  await ui.click('‹ All questions');
  assert.ok(ui.all().some(n=>n.textContent==='Feedback ready'));
  assert.ok(!ui.all().some(n=>n.textContent==='2 / 4'));
  await ui.get('past-row').onclick();await flush();
  await ui.click('Last AI feedback');
  await ui.click('Show score');
  await ui.click('‹ All questions');
  assert.ok(ui.all().some(n=>n.textContent==='2 / 4'));
});

test('a failed autosave offers one usable retry after reveal',async()=>{
  const ui=await mount({focusId:first,save:()=>false},{mark:async()=>feedback});
  type(ui,'Sample');
  await ui.click('Submit for AI marking');
  await ui.click('Show score');
  await ui.click('Retry saving');
  assert.equal(ui.all().filter(n=>n.textContent==='Retry saving'&&!n.hidden).length,1);
});
