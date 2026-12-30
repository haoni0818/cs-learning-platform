'use strict';

window.QuestionStudio=(()=>{
  const codes=window.StudioCodes,log=window.StudioLog,group=window.StudioClass;
  const {format,line}=window.StudioEditor;
  const title=row=>row.skill===undefined?codes.tools[row.kind].name:
    ['Number systems','Signed integers','Character encoding','Images','Sound sampling','Compression'][row.kind];
  const name=row=>row.skill===undefined?'Question Studio':row.style?'Step by step':'Concise rewrite';
  const misses=state=>log.list(state).plays.filter(p=>p.missed).sort((a,b)=>a.correct-b.correct);
  function describe(ref){
    const row=codes.parse(ref.id);
    return {ref,kind:'studio',type:name(row),topic:title(row),
      prompt:row.post?'Open the approved class version.':row.item.prompt,action:'Try again'};
  }
  function art(host){
    const ns='http://www.w3.org/2000/svg';
    function shape(owner,tag,attrs){
      const node=document.createElementNS(ns,tag);
      Object.entries(attrs).forEach(([k,v])=>node.setAttribute(k,v));
      owner.append(node);return node;
    }
    const icon=shape(host,'svg',{viewBox:'0 0 72 60',class:'case-art','aria-hidden':'true'});
    const path=(d,fill)=>shape(icon,'path',{d,fill});
    const rect=(x,y,width,height,rx,fill)=>shape(icon,'rect',{x,y,width,height,rx,fill});
    shape(icon,'ellipse',{cx:35,cy:53,rx:28,ry:4,fill:'#ecc2b3'});
    rect(8,11,41,41,7,'#b74c33');rect(8,8,41,41,7,'#ed7653');
    rect(14,8,35,38,5,'#fffdf4');
    for(const y of [15,25,35])rect(6,y,12,4,2,'#664041');
    rect(23,15,17,4,2,'#e9b394');rect(23,23,14,4,2,'#e9b394');
    path('M29 49L32 36L55 9L66 18L43 45Z','#f0a123');
    path('M32 36L39 42L60 16L55 9Z','#ffd65d');
    path('M53 12L59 5Q62 2 65 5L69 9Q71 11 68 15L63 21Z','#226456');
    path('M32 36L43 45L29 49Z','#ffe1a6');path('M29 49L30 43L35 47Z','#674341');
  }
  function tile(host,state,open,{add,button}){
    host.classList.add('with-studio');
    const b=button(host,'case-tile studio-tile','',()=>open());
    b.dataset.studio='';art(b);
    const text=add(b,'span','case-tile-text');
    add(text,'strong','','Question Studio');
    const count=log.list(state).mine.length;
    const shared=window.ClassCloud?.code&&!window.ClassCloud.g12;
    add(text,'small','',shared?'Class practice & writing':count?count+' created':'Write a challenge');
  }
  function mistakes(host,rows,open,{add,button}){
    if(!rows.length)return;
    const list=add(host,'details','book-group case-misses studio-misses');
    const count=rows.filter(r=>!r.correct).length;
    list.open=!!count;
    add(list,'summary','',count?'Question Studio · '+count+' to retry':'Question Studio · All corrected');
    for(const item of rows){
      const row=codes.parse(item.id);
      const block=add(list,'article','mistake'),bar=add(block,'div','book-line');
      const copy=add(bar,'div','');
      add(copy,'strong','',title(row));
      add(copy,'span','book-date',(row.correct?'Corrected':'Retry')+' · '+name(row));
      button(bar,'small-btn',item.correct?'Revisit':'Retry',()=>open('#studio/try/'+row.id,'mistakes')).dataset.retryStudio=row.id;
    }
  }
  function mount(host,api){
    const {add,button,sketch,state,open,exit,target,source,save,day,marks,drafts,topics,cloud}=api;
    function showQuestion(parent,tag,cls,text){
      const node=add(parent,tag,cls,text);
      window.ExamLayout?.preview(node);
    }
    const panel=add(host,'section','lesson case-panel studio-panel');
    const {mine,plays}=log.list(state);
    const listName=source==='feed'?'Class practice':source==='mine'?'My questions':
      api.returnRound?'Results':source==='mistakes'?'Mistakes':source==='saved'?'Saved':'Practice';
    const base=()=>open();
    const collection=()=>open('#studio/mine');
    const manage=id=>open('#studio/mine/'+id);
    const move=()=>{
      panel.replaceChildren();
      panel.focus({preventScroll:true});
      if(window.scrollY>panel.offsetTop)panel.scrollIntoView({block:'start',behavior:'instant'});
    };
    function bar(back,label,action){
      const top=add(panel,'div','case-bar');
      button(top,'exit','‹ '+back,action);
      add(top,'strong','',label);return top;
    }
    function start(){
      const top=bar(listName,'',exit);
      if(mine.length||cloud)button(top,'studio-leave','My questions',collection);
      const banner=add(panel,'div','studio-intro');
      art(banner);
      const copy=add(banner,'div','');
      add(copy,'h1','','Question Studio');
      add(copy,'p','',cloud?'Practise together or write a question.':'Set the values, design two wrong answers and test your question.');
      if(cloud){
        const browse=button(panel,'studio-browse','',()=>open('#studio/feed'));
        const label=add(browse,'span','');
        add(label,'strong','','Class practice');
        add(label,'small','','Teacher-approved questions from classmates');
        add(browse,'i','lab-chevron').setAttribute('aria-hidden','true');
        add(panel,'h2','studio-subtitle','Create a question');
      }
      const grid=add(panel,'div','studio-grid');
      for(const [kind,tool] of codes.tools.entries()){
        const draft=drafts.read(kind);
        const b=button(grid,'studio-topic','',()=>open('#studio/build/'+kind));
        b.dataset.kind=kind;sketch(b,kind);
        const text=add(b,'span','');
        add(text,'strong','',tool.name);
        if(draft)add(text,'small','','Continue draft · Step '+(draft.step+1));
        add(b,'i','lab-chevron').setAttribute('aria-hidden','true');
      }
      add(panel,'p','studio-help',cloud?.previewStudent?
        'Test account · You can practise and design questions privately.':
        'To improve a question you answered, use the link below your round rating.');
    }
    function missing(text){
      move();bar(listName,'Question Studio',exit);
      add(panel,'p','studio-preview',text||'This question is unavailable. Check the complete link.');
      button(panel,'primary','Back to '+listName,exit);
    }
    function library(){
      bar('Studio','',base);
      add(panel,'h2','case-prompt','My questions');
      if(cloud?.previewStudent){
        add(panel,'p','studio-help',mine.length?'Your designs stay in your test profile.':
          'Test a design to keep it here. Test accounts cannot send questions for review.');
      }else if(cloud){
        const queue=add(panel,'section','studio-inbox');
        const status=add(queue,'p','','Checking teacher reviews…');
        status.setAttribute('role','status');
        const states={pending:'In review',approved:'Published',declined:'Not approved',withdrawn:'Withdrawn'};
        cloud.myProposals({includeWording:true}).then(reviews=>{
          if(!queue.isConnected)return;
          const items=reviews.map(r=>({...r,row:codes.parse(r.recipe)}))
            .filter(r=>r.row&&Object.hasOwn(states,r.state)&&group.validId(r.id));
          // Newest first. A revision may change style while keeping its source.
          const seen=new Set(),returned=[],current=[],past=[];
          for(const item of items){
            const {row,state,recipe,reason}=item;
            const key=row.skill===undefined?recipe:row.skill+'/'+row.index;
            if(state==='declined'&&typeof reason==='string'&&Object.hasOwn(cloud.studioReasons||{},reason)){
              item.note='Teacher feedback · '+cloud.studioReasons[reason];
            }
            if(item.note&&!seen.has(key))returned.push(item);
            else if(state==='declined'||state==='withdrawn')past.push(item);
            else current.push(item);
            seen.add(key);
          }
          const count=key=>items.filter(r=>r.state===key).length;
          const needsWork=returned.length?returned.length+' to revise · ':'';
          status.textContent=items.length?needsWork+count('approved')+' published · '+count('pending')+' in review':
            'Questions you send to your teacher will appear here.';
          if(!items.length)return;
          const active=add(queue,'div',''),history=add(queue,'details','studio-earlier');
          if(past.length){
            history.open=!current.length&&!returned.length;
            add(history,'summary','','Not published · '+past.length);
          }else history.remove();
          for(const item of [...returned,...current,...past]){
            const {row,id,state:decision,wording,custom,note}=item;
            const archived=['declined','withdrawn'].includes(decision);
            const cell=add(archived&&!returned.includes(item)?history:active,'div','studio-submission');
            const detail=add(cell,'div','');
            add(detail,'small','',(note?'Returned for revision':states[decision])+' · '+title(row));
            if(note)add(detail,'p','studio-revision-note',note);
            if(wording||custom)add(detail,'strong','',wording||'Your wording');
            else showQuestion(detail,'strong','',row.item.prompt);
            if(decision==='approved')button(cell,'small-btn','View',()=>open('#studio/class/'+id,'mine'));
            if(archived&&wording&&row.skill!==undefined){
              button(cell,'small-btn','Revise',()=>rewrite(row.skill,row.index,row.style,wording,id,note));
            }else if(archived&&!custom){
              button(cell,'small-btn','Edit a copy',()=>copyDraft(row));
            }
          }
        }).catch(()=>{
          if(!queue.isConnected)return;
          status.textContent='Could not load teacher reviews.';
          button(queue,'small-btn','Retry',collection);
        });
      }
      if(mine.length||!cloud)add(panel,'p','studio-help',mine.length+' / '+log.mineLimit+' saved designs');
      if(!mine.length&&!cloud)add(panel,'p','studio-preview','Your questions will appear here once you have tested them.');
      for(const id of mine){
        const row=codes.parse(id),b=button(panel,'studio-list-item','',()=>manage(id));
        add(b,'strong','',title(row));showQuestion(b,'span','',row.item.prompt);
      }
    }
    function copyDraft(row){
      if(row.skill!==undefined)return open('#studio/improve/'+row.skill+'/'+row.index+'/'+row.style);
      const current=drafts.read(row.kind);
      const start=()=>{
        drafts.write({...row,step:0});
        open('#studio/build/'+row.kind);
      };
      if(!current)return start();
      move();bar('Studio','',base);
      add(panel,'h2','case-prompt','You have a draft for this topic');
      showQuestion(panel,'p','studio-preview',codes.tools[row.kind].make(current.a,current.b).prompt);
      button(panel,'primary','Continue draft',()=>open('#studio/build/'+row.kind));
      button(panel,'lab-link','Replace draft with this question',start);
    }
    function mineDetail(row){
      if(!mine.includes(row.id))return missing('This design is private to the profile where you kept it.');
      bar('My questions','',collection);
      const intro=add(panel,'div','studio-intro');art(intro);
      const text=add(intro,'div','');
      add(text,'h2','','Question ready');
      add(text,'p','',title(row));
      showQuestion(panel,'p','studio-preview remix-copy',row.item.prompt);
      if(row.picks)add(panel,'p','studio-options',codes.options(row).map(n=>format(row.item,n)).join('   ·   '));
      const details=add(panel,'details','studio-reason');
      add(details,'summary','','Answer and working');
      add(details,'p','',row.item.why||row.item.explanation);
      const slot=add(panel,'div','studio-review');
      group.request(slot,row,api);
      if(api.returnRound)button(panel,'lab-link','Back to results',exit);
      button(panel,'lab-link','Edit a copy',()=>copyDraft(row));
      const remove=add(panel,'details','studio-remove');
      add(remove,'summary','','Remove from My questions');
      add(remove,'p','','This removes your saved copy. It leaves teacher reviews and approved questions unchanged.');
      button(remove,'small-btn','Remove this copy',()=>{
        if(log.update(state,'remove',row.id,undefined,day(),save))collection();
        else add(remove,'p','error','Could not remove this copy.');
      });
    }
    function rewrite(skill,index,style,initialWording,revisionId,revisionNote){
      const id='2/'+skill+'/'+index+'/'+style;
      const row=codes.parse(id);
      if(!row)return missing();
      move();
      const account=cloud?.code;
      window.StudioRemixView.edit(panel,{...api,skill,index,style,initialWording,revisionId,revisionNote,viewSubmissions:collection,
        exit:initialWording?collection:api.returnRound||base,
        suggest:cloud?async(text,choice)=>{
          const recipe='2/'+skill+'/'+index+'/'+choice;
          const own=await cloud.myProposals({includeWording:true});
          if(!panel.isConnected||account!==cloud.code)return false;
          const normalize=s=>s?.trim().normalize('NFKC').replace(/\s+/g,' ');
          const duplicate=own.find(p=>p.recipe.startsWith('2/'+skill+'/'+index+'/')&&
            ['approved','pending'].includes(p.state)&&normalize(p.wording)===normalize(text));
          if(duplicate)return duplicate.state;
          await cloud.propose(recipe,text);return true;
        }:undefined,
        share:choice=>open('#studio/test/2/'+skill+'/'+index+'/'+choice)
      });
    }
    function test(row){
      const edit=()=>rewrite(row.skill,row.index,row.style);
      window.StudioRemixView.play(panel,{...api,...row,exit:edit,preview:true,
        finish:(correct,item,raw,actions)=>{
          if(!correct){
            button(actions,'primary','Try again',()=>open(target));return;
          }
          if(log.update(state,'keep',row.id,undefined,day(),save))return manage(row.id);
          add(actions,'p','studio-warning',mine.length>=log.mineLimit?'My questions is full. Remove a design to make room.':'Could not save this version.');
          button(actions,'primary','My questions',collection);
        }
      });
    }
    function play(row,own=false){
      const {item,id}=row;
      const prev=plays.find(r=>r.id===id);
      let attempt=0;
      function record(right){
        if(own)return true;
        if(!log.update(state,'play',id,right,day(),save))return false;
        api.remember(true);return true;
      }
      function actions(area,right){
        if(!own){
          if(!right&&api.persistent)add(area,'p','studio-help','Saved in Mistakes.');
          group.clarity(area,row,api);
        }
        if(right&&source!=='skills')button(area,'primary','Back to '+listName,exit);
        else if(right)button(area,'primary',own?'Back to Studio':'Make your version',own?base:()=>copyDraft(row));
        else button(area,'primary','Try again',()=>{attempt++;ask();});
        if(row.post&&own)group.share(area,id,{add,button});
        if(!right&&source==='skills')button(area,'lab-link','Make your version',()=>copyDraft(row));
      }
      function result(right,selected){
        move();
        const top=bar(listName,'Question Studio',exit);
        marks.mount(top,{kind:'studio',id},{compact:true,label:title(row)});
        const titleText=right?(prev?.missed||attempt?'Corrected':'Correct'):'Check the reasoning';
        const h=add(panel,'h2','case-prompt',titleText);
        h.tabIndex=-1;h.focus({preventScroll:true});
        const box=add(panel,'div','case-solution');
        add(box,'strong','case-best','Answer · '+(row.picks?format(item,item.answer):item.answer));
        add(box,'p','',item.why||item.explanation);
        if(!right&&selected!==undefined){
          add(box,'p','case-incorrect','You chose '+format(item,selected)+'.');
          const feedback=line(item,selected);
          if(feedback)add(box,'p','',feedback.why);
        }
        showQuestion(panel,'p','studio-preview remix-copy',item.prompt);
        actions(panel,right);
      }
      function ask(){
        move();api.remember(false);
        if(row.skill!==undefined){
          window.StudioRemixView.play(panel,{...api,...row,preview:false,
            finish:(right,item,raw,host)=>{
              if(!record(right)){
                const error=add(host,'p','error','Could not save your answer.');
                const retry=button(host,'primary','Retry saving',()=>{
                  if(record(right)){error.remove();retry.remove();actions(host,right);}
                });return;
              }
              actions(host,right);
            }
          });
          marks.mount(panel.querySelector('.case-bar'),{kind:'studio',id},{compact:true,label:title(row)});return;
        }
        const top=bar(listName,'Question Studio',exit);
        marks.mount(top,{kind:'studio',id},{compact:true,label:title(row)});
        add(panel,'p','eyebrow',row.post?'Teacher approved · '+title(row):title(row));
        showQuestion(panel,'h2','case-prompt',item.prompt);
        const details=add(panel,'details','studio-reason');
        add(details,'summary','','Hint');add(details,'p','',item.hint);
        const values=codes.options(row,attempt);
        window.CasePractice.choose(panel,{question:'Choose one answer',choices:values.map(n=>format(item,n)),kind:'reasons',
          cta:'Check answer',submit:i=>{
            const right=values[i]===item.answer;
            if(!record(right))return false;
            result(right,values[i]);return true;
          }});
      }
      if(api.restore&&prev&&!own){api.remember(true);result(prev.correct);}
      else ask();
    }
    async function resolve(post,expected){
      if(!cloud)return missing('Sign in with your class account to open this question.');
      const load=add(panel,'p','studio-help','Checking teacher approval…');
      try{
        const [posts,own]=await Promise.all([cloud.classQuestions(),cloud.myProposals()]);
        if(!load.isConnected)return;
        const row=group.resolve(posts.find(p=>p.id===post));
        if(!row||expected&&expected!==row.id)return missing('This question is no longer available to your class.');
        play(row,own.some(p=>p.id===post));
      }catch{
        if(!load.isConnected)return;
        missing('Could not load the class question. Check your connection.');
        button(panel,'lab-link','Try again',()=>open(target,source,api.restore));
      }
    }
    if(target==='#studio')return start();
    if(target==='#studio/feed')return window.StudioLibrary.mount(panel,{
      cloud,state,add,button,back:base,view:api.view,remember:api.rememberView,
      play:id=>open('#studio/try/'+id,'feed')
    });
    if(target==='#studio/mine')return library();
    const build=/^#studio\/build\/([0-5])$/.exec(target);
    if(build){
      const kind=Number(build[1]),d=drafts.read(kind)||window.StudioDrafts.fresh(kind);
      return window.StudioEditor.design(panel,d,{...api,done:manage});
    }
    const edit=/^#studio\/improve\/(\d{1,2})\/(\d{1,2})(?:\/([01]))?$/.exec(target);
    if(edit)return rewrite(+edit[1],+edit[2],Number(edit[3]||0));
    const active=/^#studio\/class\/([0-9a-f]{32})$/.exec(target);
    if(active)return resolve(active[1]);
    const route=/^#studio\/(mine|try|test)\/(.+)$/.exec(target);
    const row=route&&codes.parse(route[2]);
    if(!row)return missing();
    if(route[1]==='mine')return mineDetail(row);
    if(route[1]==='test')return !row.post&&row.skill!==undefined?test(row):missing();
    if(row.post)return resolve(row.post,row.id);
    play(row);
  }
  return Object.freeze({tile,misses,mistakes,describe,mount,suggest:group.suggest});
})();
