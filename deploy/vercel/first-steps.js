'use strict';

// Start with a real Chapter 1 card. A reveal alone is never a learning event.
// Existing study records and links directly into the library always take priority.
window.FirstSteps = (() => {
  const cardId = 2;
  function phase(state, hash) {
    if (state.chapter>1 || !['','#today'].includes(hash) ||
        state.guide === 'skip' || state.days.length) return null;
    if (state.homework?.draft || state.homework?.versions?.length || Object.keys(state.pastScores||{}).length) return null;
    if (state.reasoning||state.reasoningPending||state.labs||state.studio||state.g12Recall||state.networkChecks) return null;
    if (state.guide === 'daily' && typeof state.cards[cardId] === 'boolean') {
      if (Object.keys(state.cards).length > 1 || Object.keys(state.sessions||{}).some(k=>k!=='daily')) return null;
      if (Object.keys(state.tries||{}).some(k=>!state.sessions?.daily?.ids?.includes(Number(k)))) return null;
      return 'daily';
    }
    if (['cards','tries','sessions','reviews','passed','skillMisses','marks','warmupMisses'].some(k => Object.keys(state[k] || {}).length)) return null;
    return 'card';
  }

  function render(host, {step, card, paused, known, add, button, art, terms, rate, start, skip}) {
    const daily = step === 'daily';
    const panel = add(host,'section','first-steps banner');
    panel.setAttribute('aria-label','Quick start');
    art(panel,'meadow');
    const content = add(panel,'div','first-copy');
    const bar = add(content,'div','first-bar');
    const label = add(bar,'strong','',daily ? 'Step 2 · Daily three' : 'Step 1 · Flashcard');
    label.setAttribute('aria-label',daily ? 'Step 2 of 2, Daily three' : 'Step 1 of 2, One flashcard');
    const track = add(bar,'span','first-track');
    track.setAttribute('aria-hidden','true');
    add(track,'i',daily ? 'complete' : 'current');
    add(track,'i',daily ? 'current' : '');
    const title = add(content,'h2');
    if (daily) {
      title.textContent = paused ? 'Pick up where you left off' : 'Daily three unlocked!';
      const message = paused ? paused.results.length+' of 3 answered. Your place is saved.' :
        (known ? 'Card recalled. ' : 'We’ll bring that card back. ')+'Try three short questions. Use a hint if you need one.';
      add(content,'p','first-guide',message);
      button(content,'primary',paused ? 'Continue daily three' : 'Start daily three',start);
      add(content,'span','first-next','Finish to unlock your weekly review.');
    } else {
      terms(title,card.front);
      const turn = add(content,'div','first-turn');
      add(turn,'p','first-guide','Think of your answer. How sure are you? Pick one to see the answer.');
      const picks = add(turn,'div','pair confidence-row');
      for (const [level,caption] of [['guess','Guess'],['unsure','Unsure'],['sure','Sure']]) {
        button(picks,'secondary',caption,() => {
          turn.replaceChildren();
          const answer = add(turn,'p','first-answer');
          terms(answer,card.back);
          answer.tabIndex = -1;
          const line = add(turn,'p','first-guide','Did you remember it?');
          const choices = add(turn,'div','pair');
          choices.setAttribute('role','group');
          choices.setAttribute('aria-label',line.textContent);
          for (const [rating,text] of [[false,'Again'],[true,'Got it']]) {
            button(choices,rating?'primary':'secondary',text,() => {
              if (turn.isConnected) rate(cardId,rating,level);
            });
          }
          add(turn,'span','first-next','Either choice unlocks Daily three.');
          answer.focus({preventScroll:true});
        });
      }
      add(turn,'span','first-next','Next up · Daily three');
    }
    button(content,'first-skip','Skip guide',skip);
    return title;
  }
  return Object.freeze({phase,render});
})();
