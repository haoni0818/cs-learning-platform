'use strict';
/* Privacy-restrained aggregate metrics (P0-9, docs/METRICS.md).
   OFF by default: nothing is queued or sent unless the page sets
   window.CS_METRICS_ENABLED === true, which must only happen after the
   teacher/school privacy review. Events carry only allowlisted
   type/count/bucket fields -- never identity, answers or question content.
   The server re-validates and stores weekly aggregate counters only. */
(function () {
  var FIELDS = {
    today_view: [],
    primary_task_click: ['task_type'],
    first_action: ['seconds'],
    daily_complete: ['first_try_correct'],
    feedback_open: [],
    correction_start: [],
    correction_complete: [],
    delayed_check_result: ['lag', 'outcome'],
    return_after_gap: ['gap_bucket', 'returned'],
    due_backlog_snapshot: ['backlog_median', 'active_students']
  };
  // Bound the entire unsent buffer, including requests waiting for a response.
  var limit = 100, queue = [], retries = [], inFlight = 0, generation = 0;
  var todayShownAt = null;
  var todayViewSent = false;
  var firstActionSent = false;

  function enabled() {
    if (window.CS_METRICS_ENABLED === true) return true;
    // A rejected request from before opt-out cannot join a later session.
    if (queue.length || retries.length || inFlight) {
      generation++;
      queue.length = retries.length = inFlight = 0;
    }
    return false;
  }

  function sanitise(type, fields) {
    if (!Object.prototype.hasOwnProperty.call(FIELDS, type)) return null;
    var out = { type: type };
    FIELDS[type].forEach(function (name) {
      if (fields && Object.prototype.hasOwnProperty.call(fields, name)) out[name] = fields[name];
    });
    return out;
  }

  function send(endpoint, batch, retried) {
    var owner = generation;
    inFlight += batch.length;
    function finish(failed) {
      if (owner !== generation || !enabled()) return;
      inFlight -= batch.length;
      // Only the fresh tail may retry once on a later flush. In particular,
      // a disconnected page must not resend its full history at every click.
      if (failed) retries.push.apply(retries, batch.slice(retried));
    }
    try {
      fetch(endpoint, {
        method: 'POST', credentials: 'same-origin', keepalive: true,
        // A hung request must release its in-flight quota instead of
        // silently dropping every later event until page reload.
        signal: (typeof AbortSignal !== 'undefined' && AbortSignal.timeout)
          ? AbortSignal.timeout(10000) : undefined,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ events: batch })
      }).then(function (response) {
        // An HTTP error is a failed send: queue the fresh tail for the
        // same single retry a network failure gets, instead of silently
        // dropping the events. (Collection stays off by default.)
        finish(!!response && response.ok === false);
      }, function () { finish(true); });
    } catch (e) { finish(true); }
  }

  function flush() {
    if (!enabled()) return;
    var endpoint = window.CS_METRICS_ENDPOINT || '/v1/metrics/events';
    // Snapshot the old retries first. A synchronous failure must not add
    // work to this flush. Only new events count towards the auto-flush.
    var backlog = retries;
    retries = [];
    while (backlog.length || queue.length) {
      var batch = backlog.splice(0, 20);
      var retried = batch.length;
      batch.push.apply(batch, queue.splice(0, 20 - retried));
      send(endpoint, batch, retried);
    }
  }

  function track(type, fields) {
    if (!enabled()) return false;
    var event = sanitise(type, fields || {});
    if (!event) return false;
    // A whole burst can fail together. Give a full buffer its last attempt
    // even if there is no room for another ten events to trigger it.
    if (queue.length + retries.length >= limit) flush();
    if (queue.length + retries.length + inFlight >= limit) return false;
    queue.push(event);
    if (queue.length >= 10) flush();
    return true;
  }

  window.CSMetrics = {
    track: track,
    flush: flush,
    todayView: function () {
      /* Today re-renders often (plan refreshes, tab returns); count one
         view per page load so the funnel denominator is not inflated.
         Timing for first_action starts at the first render. */
      if (todayShownAt === null) todayShownAt = Date.now();
      if (todayViewSent) return false;
      todayViewSent = track('today_view');
      return todayViewSent;
    },
    primaryTaskClick: function (taskType) {
      return track('primary_task_click', { task_type: taskType });
    },
    firstAction: function () {
      if (firstActionSent || todayShownAt === null) return false;
      var seconds = Math.max(0, Math.min(3600, Math.round((Date.now() - todayShownAt) / 1000)));
      firstActionSent = track('first_action', { seconds: seconds });
      return firstActionSent;
    },
    dailyComplete: function (firstTryCorrect) {
      var sent = track('daily_complete', { first_try_correct: firstTryCorrect });
      if (sent && queue.length) flush();
      return sent;
    },
    delayedCheckResult: function (priorDay, today, correct, hintUsed) {
      /* Natural-week delayed verification: only an unhinted answer in a
         later calendar week (Mon-Sun, Asia/Shanghai day numbers) than the
         correction / last pass is independent evidence. Buckets
         (docs/METRICS.md): next_week = the following week (a check deferred
         over a school holiday still counts here when answered in the first
         week back), later = two or more weeks on. Hinted or same-week
         answers are not counted. */
      if (hintUsed !== false || !Number.isFinite(priorDay) ||
          !Number.isFinite(today) || today <= priorDay) return false;
      var monday = function (d) { return d - ((d + 3) % 7); };
      var weeks = (monday(today) - monday(priorDay)) / 7;
      if (weeks < 1) return false;
      var holidayBetween = priorDay < 20854 && today >= 20864; // Spring Festival deferral
      var lag = weeks === 1 || (weeks === 2 && holidayBetween) ? 'next_week' : 'later';
      var sent = track('delayed_check_result',
        { lag: lag, outcome: correct ? 'success' : 'fail' });
      if (sent && queue.length) flush();
      return sent;
    },
    /* Teacher marking time (docs/METRICS.md "Teacher time"). Separate
       from track(): teacher events must never go to the student ingest
       endpoint. Same default-off switch; no call site yet -- the
       start/stop definition in review.js awaits Aaron's confirmation,
       so nothing measures or sends today. Only mode + duration leave
       the browser: no teacher/student/question identifier, ever. */
    teacherReviewTime: function (mode, seconds) {
      if (!enabled()) return false;
      if (mode !== 'ai_assisted' && mode !== 'teacher_only') return false;
      if (!Number.isInteger(seconds) || seconds < 0 || seconds > 1800) return false;
      try {
        var headers = { 'Content-Type': 'application/json' };
        var session = window.SchoolSession;
        if (session && session.headers) {
          var auth = session.headers();
          Object.keys(auth).forEach(function (k) { headers[k] = auth[k]; });
        }
        fetch('/v1/teacher/metrics/teacher-time', {
          method: 'POST', credentials: 'same-origin', keepalive: true,
          headers: headers,
          body: JSON.stringify({ events: [{
            type: 'teacher_review_time', mode: mode, seconds: seconds
          }] })
        }).catch(function () { /* metrics must never break marking */ });
      } catch (e) { return false; }
      return true;
    },
    feedbackOpen: function () { return track('feedback_open'); },
    correctionStart: function () { return track('correction_start'); },
    correctionComplete: function () {
      var sent = track('correction_complete');
      if (sent && queue.length) flush();
      return sent;
    },
    _queueLength: function () { return enabled() ? queue.length + retries.length : 0; }
  };
  window.addEventListener('pagehide', flush);
})();
