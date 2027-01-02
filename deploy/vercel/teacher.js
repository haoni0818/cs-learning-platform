'use strict';

// Only ClassCloud handles authentication and transport. The dashboard keeps
// class snapshots in memory and rechecks teacher access before displaying them.
(() => {
  const el = id => document.getElementById(id);
  const cloud = window.ClassCloud;
  const form = el('signin-form'), login = el('teacher-login'), password = el('teacher-password');
  const code = el('teacher-code'), message = el('signin-status'), dashboard = el('dashboard');
  const fields = el('teacher-fields'), retry = el('teacher-retry');
  const remember = el('teacher-remember');
  const refresh = el('refresh-class'), logout = el('sign-out'), checked = el('class-status');
  const interval = 90000;
  let epoch = 0, signedIn = false, reading = false, timer = null, dueAt = 0;
  let tabWarning = '';
  let previous = null, lastCheck = '', idleAfter = 0, interaction = 0, report = '';
  const canPoll = () => signedIn && !dashboard.hidden && !document.hidden &&
    globalThis.navigator?.onLine !== false;
  function pauseReason() {
    if (window.getSelection?.()?.isCollapsed === false) return 'text selected';
    if (window.G12Teacher?.editing() || window.PaperTeacher?.editing() || window.WeeklyTeacher?.editing()) return 'unsaved marks';
    // Rosters and goal summaries can stay open. An answer, preview, archive or
    // other expanded review must stay still while the teacher is reading.
    if (window.G12Teacher?.reviewing() || Review.exporting?.() ||
        [...(dashboard.querySelectorAll?.('details[open]') || [])].some(node =>
          node !== el('teacher-goals') && node.parentElement !== el('g12-teacher') &&
          node.getClientRects().length)) return 'review open';
    // The class picker is persistent navigation. It keeps keyboard focus
    // when reports refresh, unlike the controls rebuilt during a review.
    const active = document.activeElement;
    if (active && active !== el('class-course') &&
        active.matches('input,textarea,select,[contenteditable],.g12-roster button:focus-visible,#paper-accounts button:focus-visible'))
      return 'control in use';
    return '';
  }
  function showStatus() {
    if (!signedIn || dashboard.hidden || !report) return;
    const reason = pauseReason();
    const suffix = reason ? 'Auto-refresh paused · ' + reason + '. Use Refresh class to check now.' :
      'Checks every 90 seconds while idle';
    const text = tabWarning + report + ' · ' + suffix;
    if (checked.textContent !== text) checked.textContent = text;
  }
  const inspecting = () => Date.now() < idleAfter || !!pauseReason();
  // The roster and marking controls are rebuilt as submissions arrive.
  // Read the resulting state after the event handler has finished.
  for (const type of ['toggle','click','input','change','selectionchange','focusin','focusout']) {
    document.addEventListener?.(type, showStatus, type === 'toggle');
  }
  function pauseTimer() {
    clearTimeout(timer);
    timer = null;
  }
  function schedule() {
    pauseTimer();
    if (!reading && canPoll()) timer = setTimeout(poll, Math.max(0, dueAt - Date.now()));
  }
  function poll() {
    if (reading || !canPoll()) return;
    // While a review is open, only check local UI state. No server calls.
    showStatus();
    if (inspecting()) timer = setTimeout(poll, 10000);
    else loadClass(epoch, true);
  }
  function markInteraction() {
    interaction++;
    idleAfter = Date.now() + 8000;
  }
  for (const event of ['keydown','pointerdown','pointerup','wheel','selectstart']) {
    window.addEventListener(event, markInteraction, {passive:true, capture:true});
  }
  // A native picker can commit a change without a key or pointer event.
  // Discard any earlier automatic read and keep the usual idle delay.
  window.addEventListener('change', event => {
    if (event.target === el('class-course')) markInteraction();
  }, true);
  for (const event of ['visibilitychange','online','offline']) {
    window.addEventListener(event, schedule);
  }

  function resetScreen() {
    dashboard.hidden = true;
    window.TeacherAliases?.reset();
    window.TeacherDashboard?.reset();
    window.WeeklyTeacher?.reset();
    window.TeacherGoals?.reset();
    window.TeacherTopics?.reset();
    window.StudioTeacher?.reset();
    window.G12Teacher?.reset();
    window.PaperTeacher?.reset();
    window.PaperCardTeacher?.stop();
    window.P3Teacher?.stop();
    window.P3InsightsView?.stop();
    el('adapted-practice').open = false;
    el('lesson-focus').hidden = true;
    el('lesson-focus').replaceChildren();
    Review.reset();
    for (const id of ['submitted-count','waiting','check-records','report-warning','class-status']) {
      el(id).replaceChildren();
    }
  }
  function showLogin(note = '', error = false) {
    logout.hidden = retry.hidden = true;
    form.reset();
    password.value = code.value = '';
    remember.checked = remember.disabled = false;
    el('teacher-remember-option').hidden = cloud.canRemember !== true;
    form.hidden = fields.hidden = false;
    login.disabled = code.disabled = password.disabled = false;
    message.className = error ? 'wrong' : '';
    message.textContent = note;
  }
  function showOpening(note, failed = false) {
    fields.hidden = true;
    login.disabled = code.disabled = password.disabled = true;
    logout.hidden = !signedIn && !failed;
    retry.hidden = !failed;
    message.className = failed ? 'wrong' : '';
    message.textContent = note;
  }
  function sessionEnd(note = '', error = false, action = 'logout') {
    // Invalidate a pending read before touching the UI or the auth adapter.
    const ticket = ++epoch;
    signedIn = false;
    pauseTimer();
    reading = false;
    previous = null;
    tabWarning = report = lastCheck = '';
    resetScreen();
    showLogin(note, error);
    const failed = () => {
      if (ticket !== epoch) return;
      login.disabled = true;
      message.className = 'wrong';
      message.textContent = 'Could not finish signing out. Reload and try again.';
    };
    try {
      if (action === 'suspend') cloud.suspend?.();
      if (action === 'logout') cloud.logout('teacher')?.catch(failed);
    } catch { failed(); }
  }
  function showCodes(id, label, codes) {
    const host = el(id);
    host.replaceChildren();
    host.hidden = !codes.length;
    if (!codes.length) return;
    const title = document.createElement('strong');
    title.textContent = label + ' · ' + codes.length;
    host.append(title);
    for (const value of codes) {
      const chip = document.createElement('span');
      chip.textContent = value;
      host.append(chip);
    }
  }
  function importFeedback(rows) {
    const merge = ratings => Reader.merge(JSON.stringify({format:'cs-learning-feedback-v1', ratings}));
    let skipped = 0;
    for (let i = 0; i < rows.length; i += 60) {
      const batch = rows.slice(i, i + 60);
      try { merge(batch); }
      catch {
        // One malformed record must not hide the other ratings in its batch.
        for (const row of batch) {
          try { merge([row]); } catch { skipped++; }
        }
      }
    }
    return skipped;
  }
  function receipt(value) {
    if (typeof value !== 'string' || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,9})?Z$/.test(value) ||
        !Number.isFinite(Date.parse(value)) || new Date(value).toISOString().slice(0, 19) !== value.slice(0, 19)) {
      return 'Unavailable';
    }
    return Reader.time(value);
  }
  function present({roster, homework, feedback, received}) {
    if (!Array.isArray(roster) || !roster.every(c => typeof c === 'string' && /^CS-[A-F0-9]{8}$/.test(c)) ||
        !Array.isArray(homework) || !Array.isArray(feedback) || !received || typeof received !== 'object' ||
        Array.isArray(received)) throw new Error('Invalid class snapshot');
    const members = new Set(roster), receipts = new Map(), affected = new Set();
    if (members.size !== roster.length) throw new Error('Repeated account');
    Reader.clear();
    let rejected = 0;
    for (const record of homework) {
      // A valid export for a different class must not change this class's
      // denominator, even if the account code is otherwise well formed.
      if (!members.has(record?.profile)) { rejected++; continue; }
      try { Reader.merge(JSON.stringify(record)); }
      catch { affected.add(record.profile); }
    }
    const missing = [], check = [];
    for (const member of [...members].sort()) {
      const receivedAt = Object.hasOwn(received, member) ? received[member] : null;
      if (Reader.records.has(member)) receipts.set(member, receipt(receivedAt));
      else if (!affected.has(member) && !receivedAt) missing.push(member);
      else check.push(member);
    }
    const skipped = importFeedback(feedback);
    const warnings = [];
    if (rejected) warnings.push('Unrecognised homework records excluded · ' + rejected);
    if (skipped) warnings.push('Invalid ratings excluded · ' + skipped);
    if (affected.size) warnings.push('Homework records with invalid or conflicting histories · ' + affected.size);
    el('submitted-count').textContent = Reader.records.size + ' of ' + members.size + ' submitted';
    showCodes('waiting', 'No adapted practice received', missing);
    showCodes('check-records', 'Check record', check);
    el('report-warning').textContent = warnings.join(' · ');
    el('report-warning').hidden = !warnings.length;
    Review.draw(receipts);
    window.ClassFocus?.render(el('lesson-focus'),Reader);
  }
  // Query order can change without any change to the class. Keep version
  // order, but compare top-level documents and map fields in stable order.
  function signature(snapshot) {
    const stable = value => JSON.stringify(value, (_, entry) =>
      entry && typeof entry === 'object' && !Array.isArray(entry) ?
        Object.fromEntries(Object.keys(entry).sort().map(k => [k, entry[k]])) : entry);
    return JSON.stringify([snapshot.roster.map(stable).sort(), snapshot.homework.map(stable).sort(),
      snapshot.feedback.map(stable).sort(), stable(snapshot.received)]);
  }
  async function loadClass(ticket, automatic = false) {
    if (reading) return;
    reading = true;
    pauseTimer();
    const started = interaction;
    const applicable = () => ticket === epoch && signedIn &&
      (!automatic || (canPoll() && started === interaction && !inspecting()));
    if (!automatic) {
      report = '';
      refresh.disabled = true;
      checked.textContent = 'Loading class…';
    }
    try {
      // The role has been verified. Start the summary reads now, but keep all
      // reports and marking controls hidden until the class check succeeds.
      const opening = dashboard.hidden;
      if (opening) showOpening('Loading class…');
      const summary = opening ? window.TeacherDashboard?.prepare?.() : null;
      let snapshot;
      try { snapshot = await cloud.readClass(); }
      catch (err) {
        if (ticket !== epoch) return;
        const lostAccess = [400,401,403].includes(err?.status) ||
          ['Please sign in again.','Signed out','Sign in as a teacher.'].includes(err?.message);
        if (lostAccess) {
          sessionEnd('Please sign in again.', true);
        } else if (opening) {
          showOpening('Could not load the class. Check your connection and retry.', true);
        } else {
          report = 'Refresh unavailable.' + (lastCheck ? ' Showing the class as of ' + lastCheck + ' Shanghai.' : '');
        }
        return;
      }
      if (ticket !== epoch || !signedIn) return;
      // A submission may have been opened while a slow request was in flight.
      if (!applicable()) return;
      const current = signature(snapshot);
      if (current !== previous) {
        present(snapshot);
        previous = current;
      }
      if (dashboard.hidden) {
        form.hidden = true;
        dashboard.hidden = false;
        window.TeacherAliases?.start();
        window.TeacherDashboard?.start();
        window.WeeklyTeacher?.start();
        window.TeacherGoals?.start();
        window.TeacherTopics?.start();
        window.PaperCardTeacher?.start();
        window.P3Teacher?.start();
        window.P3InsightsView?.start();
        if(!el('paper-card-teacher')?.open&&!el('p3-insights')?.open)el('class-heading').focus({preventScroll:true});
      }
      // Question review runs independently of homework. Only read on sign-in
      // or an explicit refresh, never in the 90-second homework polling loop.
      if (!automatic) window.StudioTeacher?.refresh();
      // Each list has a separate server receipt. A refresh of the archive
      // alone must never claim both class rosters have just been checked.
      const rosters = {
        g11: window.PaperTeacher?.refresh(applicable),
        g12: window.G12Teacher?.refresh(automatic, applicable),
      };
      if (opening) window.TeacherDashboard?.refresh(false, {summary, rosters});
      const results = await Promise.all(Object.values(rosters));
      if (!applicable()) return;
      if (!opening) window.TeacherDashboard?.refresh(automatic);
      if (results.includes(false)) {
        report = 'Class check incomplete. Use Refresh class to try again.';
      } else {
        lastCheck = Reader.time(new Date().toISOString());
        report = 'Last checked · ' + lastCheck + ' Shanghai';
      }
    } catch {
      if (ticket === epoch) sessionEnd('Could not verify the class data. Sign in to try again.', true);
    } finally {
      if (ticket === epoch) {
        reading = false;
        refresh.disabled = false;
        showStatus();
        dueAt = Date.now() + interval;
        schedule();
      }
    }
  }
  async function restore() {
    if (!cloud.restore) return showLogin();
    const ticket = ++epoch;
    showOpening('Checking your teacher session…');
    try {
      const account = await cloud.restore('teacher');
      if (ticket !== epoch) return;
      if (!account) return showLogin();
      signedIn = true;
      await loadClass(ticket);
    } catch {
      if (ticket === epoch) showOpening('Could not verify your session. Check your connection and retry.', true);
    }
  }
  retry.onclick = () => {
    if (!retry.hidden) return signedIn ? loadClass(epoch) : restore();
  };
  form.onsubmit = async e => {
    e.preventDefault();
    if (login.disabled || signedIn) return;
    const account = code.value.trim().toUpperCase();
    if (!account || !password.value) return;
    const keep = cloud.canRemember === true && remember.checked === true;
    const ticket = ++epoch;
    login.disabled = code.disabled = password.disabled = remember.disabled = true;
    message.className = '';
    message.textContent = 'Signing in…';
    try {
      const ready = cloud.teacherLogin(account, password.value);
      password.value = '';
      await ready;
      if (ticket !== epoch) return;
      let warning = '';
      try {
        const saved = await cloud.persist?.(keep);
        if (saved === false) warning = '30-day sign-in unavailable. This tab stays signed in for up to 12 hours. ';
      } catch { warning = 'Sign in again after reloading. '; }
      if (ticket !== epoch) return;
      tabWarning = warning;
      signedIn = true;
      code.value = '';
      await loadClass(ticket);
    } catch (err) {
      if (ticket === epoch) sessionEnd(err?.message === 'Could not sign in. Check your connection and try again.'
        ? err.message : 'Sign-in failed. Check your teacher code and password.', true);
    }
  };
  refresh.onclick = () => {
    if (!signedIn || refresh.disabled) return;
    window.TeacherGoals?.refresh();
    window.TeacherTopics?.refresh();
    loadClass(epoch);
  };
  logout.onclick = () => {
    sessionEnd('Signed out.');
    code.focus();
  };
  if (window.top !== window.self || !cloud ||
      !['teacherLogin','readClass','logout'].every(key => typeof cloud[key] === 'function')) {
    message.textContent = 'Open the teacher page directly and reload to sign in.';
    code.disabled = password.disabled = true;
    return;
  }
  if (window.location?.origin === 'https://haoni0818.github.io' && cloud.classSite) {
    const destination = new URL('teacher.html', cloud.classSite);
    if (destination.protocol === 'https:' && destination.hostname.endsWith('.web.app')) {
      const site = el('teacher-class-site');
      site.href = destination.href;
      site.hidden = false;
    }
  }
  // Never leave class data in the back/forward cache. Recheck the account
  // before showing the class on a browser back/forward navigation too.
  window.addEventListener('pagehide', () => sessionEnd('', false, 'suspend'));
  window.addEventListener('pageshow', event => { if (event.persisted) return restore(); });
  window.addEventListener('cs-session-ended', event => {
    if (event.detail?.role !== 'teacher') return;
    sessionEnd('Please sign in again.', true, 'ended');
    window.location?.reload?.();
  });
  restore();
})();
