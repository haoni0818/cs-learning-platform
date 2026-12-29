'use strict';

// Cosmetic, private milestones. They never affect marks, assignment access,
// or review intervals. No page visit or card flip earns a day on its own.
window.StudyScenes = (() => {
  const titles = {meadow:'Meadow',coast:'Paper boat',grove:'Autumn grove',starlight:'Starlight'};
  const steps = {grove:3,starlight:7};
  const ids = Object.keys(titles);

  function progress(state,today) {
    const days = [...new Set([...(state.days || []), ...Object.keys(window.GuestCards.calendar(state,today)).map(Number)])]
      .filter(d=>Number.isSafeInteger(d) && d>=0 && d<=today).sort((a,b)=>a-b);
    // P0-7: scenes unlock on cumulative study days, not a consecutive run,
    // so a gap can never take progress away. `run` keeps its stored shape
    // (0/3/7) for import compatibility; users who unlocked under the old
    // streak rule keep their scene via the previous.run floor below.
    const previous = state.scenes;
    let best = days.length;
    if ([3,7].includes(previous?.run)) best = Math.max(best,previous.run);
    const run = best>=7 ? 7 : best>=3 ? 3 : 0;
    const complete = Array.from({length:6},(_,i)=>i).some(i=>
      [0,1,2,3].every(j=>state.passed?.[4*i+j]===true)) ||
      window.GuestRecall?.networks?.complete(state.passed);
    const earned = ids.filter(id=>id==='meadow'||(id==='coast' ? complete : run>=steps[id]));
    const choice = earned.includes(previous?.choice) ? previous.choice : 'meadow';
    const seen = earned.filter(id=>id!=='meadow' &&
      (id===choice || (Array.isArray(previous?.seen) && previous.seen.includes(id))));
    const fresh = earned.filter(id=>id!=='meadow'&&!seen.includes(id));
    const current = days.length;
    return {choice,current,earned,fresh,record:earned.length>1 ? {choice,run,seen} : null};
  }

  function icon(host,kind) {
    const ns='http://www.w3.org/2000/svg';
    const svg=document.createElementNS(ns,'svg'),p=document.createElementNS(ns,'path');
    svg.setAttribute('aria-hidden','true');
    svg.setAttribute('viewBox','0 0 24 24');
    const shapes={
      lock:'M6 10h12q2 0 2 2v7q0 2-2 2H6q-2 0-2-2v-7q0-2 2-2ZM8 10V7a4 4 0 0 1 8 0v3M12 15v2',
      tick:'M4 12 9 17 20 6',
      picture:'M5 4h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V6q0-2 2-2Zm-2 12 6-6 6 6 3-3 3 3M15 8h.3'
    };
    p.setAttribute('d',shapes[kind]);
    svg.append(p);host.append(svg);
  }

  function label(button,view) {
    button.replaceChildren();
    icon(button,'picture');
    const total = view.earned.length+' of '+ids.length+' unlocked';
    button.append(view.fresh.length ? 'New scene' : 'My scenes');
    button.classList.toggle('has-new',!!view.fresh.length);
    button.setAttribute('aria-label','My scenes · '+total+(view.fresh.length?' · New scene':''));
    button.setAttribute('aria-haspopup','dialog');
  }

  function open({view,plan,add,button,art,save,start}) {
    const dlg=add(document.body,'dialog','scene-dialog');
    const heading=add(dlg,'div','scene-heading');
    add(heading,'h2','','My scenes').id='scene-title';
    dlg.setAttribute('aria-labelledby','scene-title');
    const done=button(heading,'small-btn','Done',()=>dlg.close());
    done.autofocus=true;
    const copy=add(dlg,'p','scene-instruction','Choose a background for Today.');
    copy.setAttribute('role','status');
    const grid=add(dlg,'div','scene-grid');
    let selected=view.choice;
    function select(id) {
      if (!view.earned.includes(id)) return;
      if (!save(id)) {
        copy.textContent='Could not save. Check your connection or browser storage.';
        return;
      }
      selected=id;
      for (const tile of grid.children) {
        const active=tile.dataset.scene===selected;
        tile.setAttribute('aria-pressed',String(active));
        if (!tile.disabled) tile.querySelector('small').textContent=active?'In use':'Available';
      }
      copy.textContent='Selected · '+titles[id];
    }
    for (const id of ids) {
      const locked=!view.earned.includes(id),active=id===selected;
      const tile=button(grid,'scene-tile','',()=>select(id));
      tile.type='button';
      tile.dataset.scene=id;
      tile.disabled=locked;
      tile.setAttribute('aria-pressed',String(active));
      const picture=add(tile,'span','scene-picture');
      art(picture,id);
      const mark=add(picture,'span','scene-mark');
      icon(mark,locked?'lock':'tick');
      add(tile,'strong','',titles[id]);
      const status=locked?(id==='coast'?'Finish one topic':steps[id]+' study days in total'):active?'In use':'Available';
      add(tile,'small','',status);
      if (locked)tile.setAttribute('aria-label',titles[id]+' locked · '+status);
    }
    if (plan) {
      const area=add(dlg,'div','scene-topic');
      const detail=add(area,'div');
      add(detail,'strong','',plan.name);
      add(detail,'span','',plan.passed+' / '+plan.total+' skills passed');
      const n=plan.remaining.length;
      const action=plan.resume?'Continue':n===1?'Try 1 question':'Try '+n+' questions';
      button(area,'small-btn',action,()=>{dlg.close();start();});
      if (!view.earned.includes('coast')) {
        const hint=plan.targets?.length?'Pass '+plan.targets.join(' and ')+' to unlock Paper boat.':
          'Pass every skill in one topic to unlock Paper boat. You can do this over several days.';
        add(dlg,'p','scene-note',hint);
      }
    }
    const next=view.earned.includes('starlight')?null:view.earned.includes('grove')?'starlight':'grove';
    if (next) {
      const run=add(dlg,'div','scene-streak');
      add(run,'strong','',view.current+' / '+steps[next]+' days');
      add(run,'span','','Finish either daily goal on '+steps[next]+' different days for '+titles[next]+' — gaps do not reset this.');
    }
    dlg.onclose=()=>dlg.remove();
    dlg.showModal();
  }

  return Object.freeze({progress,label,open,titles:Object.freeze(titles)});
})();
