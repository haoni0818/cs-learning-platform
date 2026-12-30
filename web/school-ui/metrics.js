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
  var queue = [];
  var todayShownAt = null;
  var todayViewSent = false;
  var firstActionSent = false;

  function enabled() { return window.CS_METRICS_ENABLED === true; }

  function sanitise(type, fields) {
    if (!Object.prototype.hasOwnProperty.call(FIELDS, type)) return null;
    var out = { type: type };
    FIELDS[type].forEach(function (name) {
      if (fields && Object.prototype.hasOwnProperty.call(fields, name)) out[name] = fields[name];
    });
    return out;
  }

  function flush() {
    if (!enabled()) { queue.length = 0; return; }
    var endpoint = window.CS_METRICS_ENDPOINT || '/v1/metrics/events';
    // Send every queued batch (pagehide gets one chance), and put a failed
    // batch back at the front instead of silently discarding its events;
    // the next flush retries it. Aggregate counters do not care about
    // batch order if only some batches fail.
    while (queue.length) {
      var batch = queue.splice(0, 20);
      try {
        fetch(endpoint, {
          method: 'POST', credentials: 'same-origin', keepalive: true,
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ events: batch })
        }).catch(function (failed) {
          return function () { queue.unshift.apply(queue, failed); };
        }(batch));
      } catch (e) { queue.unshift.apply(queue, batch); break; }
    }
  }

  function track(type, fields) {
    if (!enabled()) return false;
    var event = sanitise(type, fields || {});
    if (!event) return false;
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
      if (sent) flush();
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
      if (sent) flush();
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
      if (sent) flush();
      return sent;
    },
    _queueLength: function () { return queue.length; }
  };
  window.addEventListener('pagehide', flush);
})();
