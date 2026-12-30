'use strict';
// One route -> title table for the school surface (see docs/ui-naming.md).
// Every hash route is registered here; tests/test_ui_naming.py fails when a
// route appears in the UI sources without a title. Titles use the canonical
// entry names: "<Name> · CS Learning".
window.RouteTitles = (() => {
  const titles = {
    '': 'CS Learning · Cambridge 9618',
    today: 'Today',
    tasks: 'Homework',
    map: 'Topic map',
    parts: 'Part review',
    progress: 'Progress',
    library: 'Paper index',
    records: 'History',
    recall: 'Mistakes',
    'quick-review': 'Quick review',
    flashcards: 'Flashcards',
    confusable: 'Easily confused pairs',
    chapter1: 'Chapter 1 lesson path',
    chapter2: 'Chapter 2 lesson path',
    'chapter1-papers': 'Chapter 1 paper drills',
    'chapter2-papers': 'Chapter 2 paper drills',
    papers: 'Past papers',
    'paper-filter': 'Past papers filter',
    answers: 'My answers',
    community: 'Community',
    achievements: 'Achievements',
    creator: 'Studio',
    impact: 'My posts',
    relay: 'Class relay',
    checkpoint: 'Exam check',
    timed: 'Timed practice',
    daily: 'Daily three',
    'daily-history': 'Daily three history',
    'quick-check': 'Teacher follow-up',
    materials: 'Resources',
    class: 'Class progress',
    'chapter-class': 'Class practice',
    'worth-a-chat': 'Worth a chat',
    marking: 'Marking',
    bank: 'Question bank',
    insights: 'Class insights',
    verification: 'Verification',
    aggregate: 'Aggregate',
    transfer: 'New questions',
    'daily-review': 'Daily three'
  };
  // Compatibility aliases: names used by the public surface (and the old
  // Feed name) land on the school route for the same concept. Canonical
  // school hashes are unchanged, so issued links keep working; a question
  // suffix is preserved (#past-papers/<id> -> #papers/<id>).
  const aliases = {
    feed: 'community',
    mistakes: 'recall',
    'past-papers': 'papers',
    homework: 'tasks'
  };
  const routeOf = hash => String(hash || '').replace(/^#/, '');
  function canonical(hash) {
    const route = routeOf(hash);
    const slash = route.indexOf('/');
    const base = slash < 0 ? route : route.slice(0, slash);
    if (!Object.hasOwn(aliases, base)) return null;
    return '#' + aliases[base] + (slash < 0 ? '' : route.slice(slash));
  }
  function titleFor(hash) {
    const route = routeOf(canonical(hash) || hash);
    const base = route.split('/')[0];
    if (Object.hasOwn(titles, base)) {
      return base === '' ? titles[''] : titles[base] + ' · CS Learning';
    }
    return titles[''];
  }
  // The private preview reserves the fragment for its account selector
  // (#view=...) and invite links (#invite=...); neither is a page route.
  const reserved = hash => /^#(?:view|invite)=/.test(hash || '');
  function apply(route) {
    if (route !== undefined) {
      if (Object.hasOwn(titles, route)) {
        document.title = route === '' ? titles[''] : titles[route] + ' · CS Learning';
      }
      return;
    }
    if (reserved(location.hash)) return;
    document.title = titleFor(location.hash);
  }
  let normalizing = false;
  function normalize() {
    if (normalizing || reserved(location.hash)) return false;
    const target = canonical(location.hash);
    if (!target) return false;
    normalizing = true;
    try {
      history.replaceState(history.state, '', location.pathname + location.search + target);
      // replaceState fires no hashchange; notify the existing route
      // handlers so the canonical page actually opens.
      window.dispatchEvent(new HashChangeEvent('hashchange'));
    } finally {
      normalizing = false;
    }
    return true;
  }
  // Most in-app navigation writes the hash with pushState/replaceState,
  // which fires no hashchange. Wrap both so the title follows every route
  // change, however it was made.
  for (const method of ['pushState', 'replaceState']) {
    const original = history[method].bind(history);
    history[method] = (...args) => {
      const result = original(...args);
      apply();
      return result;
    };
  }
  window.addEventListener('hashchange', () => {
    if (!normalize()) apply();
  });
  normalize();
  apply();
  return {titles, aliases, canonical, titleFor, apply};
})();
