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
    if (!enabled() || !queue.length) return;
    var endpoint = window.CS_METRICS_ENDPOINT || '/v1/metrics/events';
    var body = JSON.stringify({ events: queue.splice(0, 20) });
    try {
      fetch(endpoint, {
        method: 'POST', credentials: 'same-origin', keepalive: true,
        headers: { 'Content-Type': 'application/json' }, body: body
      }).catch(function () { /* metrics must never break study */ });
    } catch (e) { /* ignore */ }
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
