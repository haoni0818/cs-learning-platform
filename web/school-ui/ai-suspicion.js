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
  var FIELDS = ['answer_chars', 'paste_chars', 'paste_events', 'duration_s',
    'idle_before_input_s', 'markdown_markers', 'structured_lines',
    'ai_phrase_hits', 'edit_events', 'run_events', 'hint_events',
    'first_try_full_marks'];

  function enabled() { return window.CS_AI_SUSPICION_ENABLED === true; }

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
      if (name === 'first_try_full_marks') {
        if (typeof value === 'boolean') out[name] = value;
      } else if (typeof value === 'number' && Number.isFinite(value) && value >= 0) {
        out[name] = Math.round(value);
      }
      // Anything else (strings, objects) is dropped here, on-device,
      // rather than sent for the server to reject.
    });
    return out;
  }

  function send(label, features) {
    if (!enabled()) return false;
    var endpoint = window.CS_AI_SUSPICION_ENDPOINT || '/v1/ai-suspicion/features';
    var body = JSON.stringify(Object.assign({ label: label || '' }, sanitise(features)));
    try {
      // Same auth headers as the app's api(): without them a stale page
      // could attribute evidence to whoever signed in next on a shared
      // browser, and bearer/preview sessions would silently fail.
      var headers = { 'Content-Type': 'application/json' };
      if (window.SchoolSession && window.SchoolSession.headers) {
        Object.assign(headers, window.SchoolSession.headers());
      }
      fetch(endpoint, {
        method: 'POST', credentials: 'same-origin', keepalive: true,
        headers: headers, body: body
      }).catch(function () { /* hints must never break study */ });
    } catch (e) { /* ignore */ }
    return true;
  }

  /* Watch one answer field. Returns a session with finish(answerText,
     opts) to call on submit; opts may carry run_events, hint_events and
     first_try_full_marks from the surrounding surface. While disabled,
     no listeners are registered and finish() is a no-op returning null.
     Only lengths and counts are recorded -- never typed content. */
  function attach(field, label) {
    var startedAt = Date.now();
    var firstInputAt = null;
    var pasteChars = 0;
    var pasteEvents = 0;
    var editEvents = 0;
    var seenInput = false;
    function onPaste(event) {
      var text = event.clipboardData && event.clipboardData.getData('text');
      pasteEvents++;
      pasteChars += text ? text.length : 0; // length only, content discarded
      if (firstInputAt === null) firstInputAt = Date.now();
    }
    function onInput() {
      if (firstInputAt === null) firstInputAt = Date.now();
      if (seenInput) editEvents++;
      seenInput = true;
    }
    var listening = false;
    var finished = false;
    if (enabled() && field && field.addEventListener) {
      field.addEventListener('paste', onPaste);
      field.addEventListener('input', onInput);
      listening = true;
    }
    return {
      finish: function (answerText, opts) {
        if (!enabled() || finished) return null;
        finished = true;
        if (listening && field.removeEventListener) {
          field.removeEventListener('paste', onPaste);
          field.removeEventListener('input', onInput);
          listening = false;
        }
        opts = opts || {};
        var now = Date.now();
        var features = Object.assign({
          answer_chars: typeof answerText === 'string' ? answerText.length : 0,
          paste_chars: pasteChars,
          paste_events: pasteEvents,
          duration_s: Math.max(0, Math.round((now - startedAt) / 1000)),
          idle_before_input_s: firstInputAt === null ? 0
            : Math.max(0, Math.round((firstInputAt - startedAt) / 1000)),
          edit_events: editEvents,
          run_events: opts.run_events || 0,
          hint_events: opts.hint_events || 0,
          first_try_full_marks: opts.first_try_full_marks === true
        }, styleFeatures(answerText));
        send(label, features);
        return features;
      },
      _counts: function () {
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
