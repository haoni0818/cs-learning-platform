'use strict';
/* AI-assistance possibility hints: student-side feature collector (v1).
   OFF by default and NOT loaded by web/school.html: enabling needs three
   deliberate steps after the teacher/school privacy review -- load this
   script, set window.CS_AI_SUSPICION_ENABLED === true, and set
   CS_AI_SUSPICION_ENABLED=1 on the server (docs/AI-SUSPICION.md).
   While off, attach() registers no listeners and sends nothing.
   Only feature COUNTS ever leave the device (paste length, durations,
   style-marker counts, edit/run/hint counters). Answer text and
   keystroke content are never read into a payload, never stored here,
   and the server rejects any field outside its allowlist. Students are
   never shown a score; the server response carries no result. */
(function () {
  var AI_PHRASES = [
    'in conclusion', 'in summary', 'furthermore', 'moreover', 'additionally',
    'it is important to note', "it's important to note", 'delve', 'crucial',
    'plays a vital role', 'plays a crucial role', 'overall,', 'firstly,',
    'secondly,', 'thirdly,', 'on the other hand', "in today's world",
    '综上所述', '总而言之', '值得注意的是', '此外，', '首先，', '其次，', '最后，'
  ];
  var LABELS = new Set(['Arrays · Trace', 'Arrays', 'Loops', 'Daily practice',
    'Chapter practice', 'Homework', 'Paper practice', 'Programming']);
  var FIELDS = ['answer_chars', 'paste_chars', 'paste_events', 'duration_s',
    'idle_before_input_s', 'markdown_markers', 'structured_lines',
    'ai_phrase_hits', 'edit_events', 'run_events', 'hint_events'];

  function enabled() { return window.CS_AI_SUSPICION_ENABLED === true; }

  var active = new Set();
  // Watch only an explicitly enabled, writable page flag. Switching off
  // closes existing attempts even if switched on again before the next edit.
  function watchFlag() {
    var flag = Object.getOwnPropertyDescriptor(window, 'CS_AI_SUSPICION_ENABLED');
    if (flag && flag.set === setFlag) return true;
    if (!flag || !flag.configurable || !flag.writable || flag.value !== true) return false;
    Object.defineProperty(window, 'CS_AI_SUSPICION_ENABLED', {
      configurable: true, enumerable: flag.enumerable, get: getFlag, set: setFlag
    });
    allowed = true;
    return true;
  }
  var allowed = false;
  function getFlag() { return allowed; }
  function setFlag(value) {
    allowed = value === true;
    if (!allowed) active.forEach(function (cancel) { cancel(); });
  }
  // Preview roles and untagged cookies do not identify an individual session.
  function identity() {
    try {
      var headers = window.SchoolSession.headers();
      var tag = headers['X-CS-Session-Tag'];
      if (typeof tag === 'string' && tag.trim()) return {'X-CS-Session-Tag': tag};
      var token = headers.Authorization;
      if (typeof token === 'string' && /^Bearer \S+$/.test(token)) return {Authorization: token};
    } catch (e) { /* No signed-in session. */ }
    return null;
  }

  /* Style-marker counts, computed locally; mirrors ai_suspicion.py
     style_features(). The text itself is never sent or kept. */
  function styleFeatures(text) {
    var value = typeof text === 'string' ? text : '';
    var markdown = value.match(/(^|\n)\s{0,3}(#{1,6}\s|>\s)|\*\*[^*]+\*\*|__[^_]+__|`[^`]+`/g);
    var structured = value.match(/^\s*(?:[-*+•]|\d{1,2}[.)])\s+\S/gm);
    var lowered = value.toLowerCase();
    var phrases = 0;
    AI_PHRASES.forEach(function (phrase) {
      var at = lowered.indexOf(phrase);
      while (at !== -1) { phrases++; at = lowered.indexOf(phrase, at + phrase.length); }
    });
    return {
      markdown_markers: markdown ? markdown.length : 0,
      structured_lines: structured ? structured.length : 0,
      ai_phrase_hits: phrases
    };
  }

  function sanitise(features) {
    var out = {};
    FIELDS.forEach(function (name) {
      if (!features || !Object.prototype.hasOwnProperty.call(features, name)) return;
      var value = features[name];
      if (typeof value === 'number' && Number.isFinite(value) && value >= 0) {
        out[name] = Math.round(value);
      }
      // Anything else (strings, objects) is dropped here, on-device,
      // rather than sent for the server to reject.
    });
    return out;
  }

  function send(label, features, owner) {
    if (!enabled() || !LABELS.has(label) || !owner ||
        JSON.stringify(owner) !== JSON.stringify(identity())) return false;
    var body = JSON.stringify(Object.assign({label: label}, sanitise(features)));
    try {
      fetch('/v1/ai-suspicion/features', {
        method: 'POST', mode: 'same-origin', credentials: 'same-origin',
        redirect: 'error', cache: 'no-store', referrerPolicy: 'no-referrer',
        headers: Object.assign({'Content-Type': 'application/json'}, owner), body: body
      }).catch(function () { /* hints must never break study */ });
    } catch (e) { /* ignore */ }
    return true;
  }

  var inactive = Object.freeze({
    finish: function () { return null; }, cancel: function () {},
    _counts: function () { return {paste_chars: 0, paste_events: 0, edit_events: 0}; }
  });
  /* Only attach to a recognised surface in a signed-in session. Call
     finish(answerText, opts) once on submission, or cancel() on abandonment.
     The client can report runs and hints, never marks. */
  function attach(field, label) {
    if (!enabled() || !LABELS.has(label) || !field || !field.addEventListener ||
        !field.removeEventListener || field.isConnected === false) return inactive;
    var owner = identity();
    if (!owner || !watchFlag()) return inactive;
    var startedAt = Date.now();
    var firstInputAt = null;
    var pasteChars = 0;
    var pasteEvents = 0;
    var editEvents = 0;
    var seenInput = false;
    function cancel() {
      if (!owner) return;
      owner = null;
      field.removeEventListener('paste', onPaste);
      field.removeEventListener('input', onInput);
      if (window.removeEventListener) window.removeEventListener('pagehide', cancel);
      active.delete(cancel);
      pasteChars = pasteEvents = editEvents = 0;
    }
    function current() {
      if (owner && enabled() && field.isConnected !== false &&
          JSON.stringify(owner) === JSON.stringify(identity())) return true;
      cancel();
      return false;
    }
    function onPaste(event) {
      if (!current()) return;
      var text = event.clipboardData && event.clipboardData.getData('text');
      pasteEvents++;
      pasteChars += text ? text.length : 0; // length only, content discarded
      if (firstInputAt === null) firstInputAt = Date.now();
    }
    function onInput() {
      if (!current()) return;
      if (firstInputAt === null) firstInputAt = Date.now();
      if (seenInput) editEvents++;
      seenInput = true;
    }
    active.add(cancel);
    field.addEventListener('paste', onPaste);
    field.addEventListener('input', onInput);
    if (window.addEventListener) window.addEventListener('pagehide', cancel);
    return {
      cancel: cancel,
      finish: function (answerText, opts) {
        if (!current()) return null;
        opts = opts || {};
        var now = Date.now();
        var features = sanitise(Object.assign({
          answer_chars: typeof answerText === 'string' ? answerText.length : 0,
          paste_chars: pasteChars,
          paste_events: pasteEvents,
          duration_s: Math.max(0, Math.round((now - startedAt) / 1000)),
          idle_before_input_s: firstInputAt === null ? 0
            : Math.max(0, Math.round((firstInputAt - startedAt) / 1000)),
          edit_events: editEvents,
          run_events: opts.run_events || 0,
          hint_events: opts.hint_events || 0
        }, styleFeatures(answerText)));
        var signed = owner;
        cancel();
        if (!send(label, features, signed)) return null;
        return features;
      },
      _counts: function () {
        if (!current()) return inactive._counts();
        return { paste_chars: pasteChars, paste_events: pasteEvents, edit_events: editEvents };
      }
    };
  }

  window.CSAISuspicion = {
    enabled: enabled,
    attach: attach,
    styleFeatures: styleFeatures,
    _sanitise: sanitise
  };
})();
