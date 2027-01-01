'use strict';

window.TopicReview=(()=>{
  const engine=window.ReviewSets;
  const chooseBank=(state,cloud)=> (cloud?cloud.g12:state.chapter===3)?window.RecapG12:window.RecapG11;
  function mount(host,api){
    const {state,add,button,cloud,save,exit,day,fromBook,topic,fromToday,followUp}=api;
    const root=add(host,'section','lesson case-panel recap-panel');
    const bank=chooseBank(state,cloud);
    const school=bank===window.RecapG12?'G12 · Paper 3':'G11 · Paper 2';
    const code=cloud?.code;
    const teacherSet=picks=>picks.map(({topic,start})=>({...bank[topic],start}));
    const alive=()=>root.isConnected&&(!cloud||cloud.code===code);
    let assigned,custom,current=0;
    function clear(){
      root.replaceChildren();current++;
      window.scrollTo(0,0);
    }
    function launch(selection){
      if(!alive()||!selection.length)return;
      const rows=engine.clean(state),items=engine.questions(selection,rows);
      clear();
      const round=current;
      const extra=items.some(q=>q.id.endsWith('-extra'));
      let finished=false,stamp,outcome;
      const share=!extra&&cloud?.shareTopics&&items.every(q=>bank.some(t=>t.id===q.id))?async (results,named)=>{
        if(!alive()||round!==current)throw Error('This round is no longer open.');
        if(stamp!==day())throw Object.assign(Error('Day changed.'),{code:'round-closed'});
        const report=results.map(r=>({id:r.id,result:r.first?'first':r.correct?'corrected':'retry'}));
        await cloud.shareTopics(stamp,report,{named});
      }:undefined;
      window.RecapRound.mount(root,{add,button,items,title:extra?'Extra practice':'Topic review',share,
        backLabel:fromToday?'Back to Today':undefined,
        outcome:()=>outcome,
        onCompleteActions:extra?undefined:(host,results)=>{
          const next=engine.followUp(results);
          if(!next.length)return;
          const label=next.length===1?'Try another question on '+next[0].name:'Try '+next.length+' more questions';
          button(host,'lab-link topic-extra',label,()=>{
            if(alive()&&round===current)launch(next);
          });
        },
        exit:()=>{if(round===current){if(fromToday)exit();else show();}},
        finish:results=>{
          if(finished||!alive()||round!==current)return false;
          finished=true;
          stamp=day();
          if(!engine.record(state,items,results,stamp,save))return false;
          outcome=!extra?engine.outcome(rows,engine.clean(state),items,stamp):
            results.some(r=>!r.correct)?'Open Mistakes to retry the questions you missed.':
              'Extra practice complete. Your usual review schedule stays the same.';
          return true;
        }
      });
    }
    function show(){
      if(!alive())return;
      clear();
      const view=add(root,'div','topic-plan');
      const top=add(view,'div','case-bar');
      button(top,'exit',fromToday?'‹ Today':fromBook?'‹ Mistakes':'‹ Practice',exit);
      add(top,'small','',school);
      const title=add(view,'h1','','Topic review');
      title.tabIndex=-1;title.focus({preventScroll:true});
      const rows=engine.clean(state),today=day();
      const selection=custom||assigned||engine.select(bank,rows,today);
      const mode=custom?'Your selection':assigned?'From your teacher':'Suggested for you';
      const card=add(view,'section','topic-set');
      const header=add(card,'div','topic-set-head');
      add(header,'h2','',mode);
      add(header,'span','',selection.length===1?'1 question':selection.length+' questions');
      const list=add(card,'ol','topic-path');
      for(const [pos,t] of selection.entries()){
        const status=engine.status(rows[t.id],today);
        const item=add(list,'li','');
        const number=add(item,'span','topic-number',String(pos+1));
        number.setAttribute('aria-hidden','true');
        add(item,'strong','',t.name);
        const label=add(item,'small','',status);
        if(status==='See Mistakes')label.dataset.stage='Retry';
        else if(['Retry','Ready','Corrected','2 days correct'].includes(status))label.dataset.stage=status;
      }
      if(selection.length)button(card,'primary topic-start','Start review',()=>launch(selection));
      else add(card,'p','','No new or due topics. Choose one below to practise again.');
      add(view,'p','topic-note','Get three different questions right on the first try to retire a topic from suggestions.');
      const picker=add(view,'details','topic-switch');
      add(picker,'summary','','Choose topics');
      const form=add(picker,'form','topic-picker');
      const select=add(form,'fieldset','');
      const legend=add(select,'legend','','Choose up to three');
      const choices=bank.map(t=>{
        const item=add(select,'label','');
        const box=add(item,'input','');
        box.type='checkbox';box.checked=selection.some(item=>item.id===t.id);
        add(item,'span','',t.name);add(item,'small','','Ch. '+t.chapter);
        return {t,box};
      });
      const submit=add(form,'button','primary','Use these topics');
      submit.type='submit';
      const selected=()=>choices.filter(c=>c.box.checked).map(c=>c.t);
      const update=()=>{
        const n=selected().length;
        legend.textContent=n===3?'3 selected · Untick one to change it':'Choose up to three · '+n+' selected';
        submit.disabled=!n||n>3;
        for(const {box} of choices)box.disabled=!box.checked&&n>=3;
      };
      form.onchange=update;
      form.onsubmit=e=>{
        e.preventDefault();
        if(!alive()||!form.isConnected||submit.disabled)return;
        const topics=selected();
        if(!topics.length||topics.length>3)return;
        custom=topics;show();
      };
      update();
      if(custom)button(form,'lab-link',assigned?'Restore teacher set':'Restore suggestions',()=>{custom=null;show();});
      if(!cloud){
        if(window.ClassCloud)add(view,'p','topic-note','Have a review code? Sign in with your class account to use it.');
        return;
      }
      const details=add(view,'details','topic-switch topic-invite');
      add(details,'summary','',assigned?'Manage review code':'Use a review code');
      picker.ontoggle=()=>{if(picker.open)details.open=false;};
      details.ontoggle=()=>{if(details.open)picker.open=false;};
      const accept=add(details,'form','topic-code');
      accept.autocomplete='off';
      const label=add(accept,'label','','Paste your teacher’s review code');
      const input=add(label,'input','');
      input.type='text';input.maxLength=40;input.placeholder='R1-…';input.spellcheck=false;
      input.autocomplete='off';input.setAttribute('autocapitalize','characters');
      const note=add(accept,'p','topic-note','This set stays in this tab until you sign out. Only your new practice results sync.');
      note.id='topic-local';input.setAttribute('aria-describedby',note.id);
      const message=add(accept,'p','error');
      message.setAttribute('role','alert');
      const apply=add(accept,'button','primary','Use review code');apply.type='submit';
      if(assigned)button(accept,'lab-link','Forget this code',async()=>{
        if(apply.disabled||!alive())return;
        try{await cloud.reviewCode(null);assigned=null;custom=null;show();}
        catch{message.textContent='Could not clear this code. Sign out to close the session.';}
      });
      input.oninput=()=>{message.textContent='';};
      accept.onsubmit=async event=>{
        event.preventDefault();
        if(!alive()||!accept.isConnected||apply.disabled)return;
        apply.disabled=input.disabled=true;
        try{
          const ids=await cloud.reviewCode(input.value);
          if(!alive()||!accept.isConnected)return;
          assigned=teacherSet(ids);custom=null;show();
        }catch{
          message.textContent='Check the review code and make sure you signed in with the right account.';
          input.disabled=apply.disabled=false;input.focus();
        }
      };
    }
    // A correction in Mistakes must use the precise item. It never enters
    // the optional topic report or counts as a fresh first try.
    if(fromBook&&Number.isInteger(topic?.index)){
      const miss=engine.misses(state).find(m=>!m.correct&&m.id===topic.id&&m.index===topic.index);
      if(!miss)return exit();
      const {id,index,question,name}=miss;
      let resolved=false;
      window.RecapRound.mount(root,{add,button,items:[{...question,id,index,topic:name}],
        title:'Retry this question',backLabel:'Back to Mistakes',exit,correction:true,
        finish:([r])=>{
          if(!alive()||r?.id!==id||r.index!==index)return false;
          resolved=r.correct;
          return engine.retry(state,id,index,resolved,save);
        },
        outcome:()=>resolved?'Question corrected. Your topic schedule stays the same.':
          'This question is still in Mistakes.'
      });
      return;
    }
    const retry=topic&&engine.all().find(t=>t.id===topic);
    const load=async()=>{
      if(fromToday&&followUp?.length){
        const list=followUp.map(id=>bank.find(t=>t.id===id));
        if(list.every(Boolean)&&list.length<=3)return launch(list);
        // Chapter 19 also tests foundational ADTs. Only a current personal
        // suggestion may open a single cross-course item. The report and
        // teacher-code paths remain scoped to the signed-in class bank.
        if(bank===window.RecapG12&&followUp.length===1){
          const next=engine.ready(state,day(),'g12')?.item.topics;
          const t=window.RecapG11.find(t=>t.id===followUp[0]);
          if(t&&next?.length===1&&next[0]===t.id)return launch([t]);
        }
      }
      if(cloud)try{
        const ids=await cloud.reviewCode();
        if(ids)assigned=teacherSet(ids);
      }catch{}
      if(!alive())return;
      if(retry)launch([retry]);else show();
    };
    load();
  }
  function entry(host,{add,button,open}){
    const tile=button(host,'topic-entry','',()=>open());
    const copy=add(tile,'span','');
    add(copy,'strong','','Topic review');
    add(copy,'small','',window.ClassCloud?'Choose a topic or use a review code':'Pick up to three topics');
    add(tile,'i','lab-chevron').setAttribute('aria-hidden','true');
  }
  function mistakes(host,rows,{add,button,open}){
    if(!rows.length)return;
    const group=add(host,'details','book-group topic-misses');
    const n=rows.filter(r=>!r.correct).length;
    group.open=n>0;
    add(group,'summary','',n?'Topic review · '+n+' to check':'Topic review · No pending questions');
    for(const item of rows){
      const row=add(group,'article','mistake');
      const line=add(row,'div','book-line'),text=add(line,'div','');
      add(text,'strong','',item.name+' · Q'+(item.index+1));
      add(text,'span','book-date',item.correct?'Corrected':'Check this question');
      button(line,'small-btn',item.correct?'Topic practice':'Retry',()=>
        open(item.correct?item.id:{id:item.id,index:item.index})).dataset.retryTopic=item.id;
      const q=item.question;
      if(q){
        const why=add(row,'details','topic-original');
        add(why,'summary','','Question and explanation');
        const prompt=add(why,'p','',q.prompt);
        window.ExamLayout?.preview(prompt);
        if(q.code&&window.ExamLayout)window.ExamLayout.example(why,q.code,add);
        else if(q.code)add(why,'pre','recap-round-code',q.code);
        const key=add(why,'strong','','Answer · '+q.choices[q.answer]);
        window.ExamLayout?.option(key,q.prompt);
        add(why,'p','solution',q.why);
        if(!item.correct)button(why,'small-btn','Topic practice',()=>open(item.id));
      }
    }
  }
  return Object.freeze({mount,entry,mistakes});
})();
