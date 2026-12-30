"""Patrol 2026-12-30 13:25 regressions.

- Demo draft autosave left a false "Unsaved changes" status when an edit
  was reverted before the debounce fired; a failed /api/view refresh
  disposed the draft controllers of the still-visible editors, silently
  disabling autosave and the unload warning.
- Both tutor composers cleared their textarea unconditionally after the
  request, erasing a follow-up typed while waiting.
- Voice controls removed on pagehide never came back from the
  back-forward cache; a late live-session transcript-save failure after
  Stop was swallowed.
- School voice: a ticket message without requestId dereferenced a null
  pending ticket (undefined === undefined); a call cancelled while the
  audio context resumed still requested a ticket.
- Materials creation kept its idempotency request_id after a confirmed
  409, so an unchanged retry conflicted forever.
- Demo api() threw a raw SyntaxError on non-JSON error bodies (e.g. a
  proxy 502 page) instead of a readable failure.
- Timed-paper question URLs did not encode the question id, unlike every
  other question fetch.
- Notes reveal accepted unbounded card_id/attempt (the only unbounded
  string fields among the API models) and the attempt box had no limit.
- VoiceInput accepted a whitespace-only question_id; relay-lesson and
  peer-checkpoint accepted impossible calendar dates (2026-02-31) and
  later reported a misleading 409.
- Diagram coordinate validation called math.isfinite() before the range
  check, so a huge JSON integer raised OverflowError past the handlers
  that expect ValueError.
"""
import math
import unittest
from pathlib import Path

import answer_formats

ROOT = Path(__file__).resolve().parent.parent


def read(*parts):
    return ROOT.joinpath(*parts).read_text("utf8")


class DiagramCoordinateTests(unittest.TestCase):
    CFG = {"kind": "diagram", "node_types": ["Switch"], "directed": False}

    def payload(self, x, y=0.5):
        return {"kind": "diagram", "edges": [], "nodes": [
            {"id": 1, "type": "Switch", "label": "S", "x": x, "y": y}]}

    def test_huge_integer_coordinate_is_value_error_not_overflow(self):
        with self.assertRaises(ValueError):
            answer_formats.normalize(self.CFG, self.payload(10 ** 400))

    def test_nan_and_infinite_coordinates_rejected(self):
        for bad in (math.nan, math.inf, -math.inf, -0.1, 1.1, True, "0.5"):
            with self.assertRaises(ValueError, msg=repr(bad)):
                answer_formats.normalize(self.CFG, self.payload(bad))

    def test_boundary_coordinates_still_accepted(self):
        out = answer_formats.normalize(self.CFG, self.payload(0, 1))
        self.assertIn("position (0.000, 1.000)", out)


class DemoDraftAndTutorTests(unittest.TestCase):
    def test_reverted_edit_restores_clean_status(self):
        js = read("web", "app.js")
        self.assertIn("if(raw===last){if(status.textContent==='Unsaved changes')"
                      "status.textContent=failed||clean;return;}", js)
        # A failed save (e.g. another tab's revision) stays visible.
        self.assertIn("failed=status.textContent='Not saved: '+e.message", js)
        self.assertIn("clean=status.textContent='Saved on server'", js)
        self.assertIn("clean=status.textContent='Submitted'", js)

    def test_failed_refresh_keeps_draft_controllers(self):
        js = read("web", "app.js")
        # Allow the newer concurrent-render guards between these steps.
        render = js.split("async function render()", 1)[1].split("if(!data.role)return;", 1)[0]
        flush = render.index("await flushDrafts()")
        request = render.index("await api('/api/view')")
        clear = render.index("clearDrafts()")
        self.assertLess(flush, request)
        self.assertLess(request, clear)
        self.assertLess(clear, render.index("clearInterval(activityTimer)"))
        self.assertNotIn(".dispose()", render[:clear])

    def test_tutor_composers_only_clear_the_sent_text(self):
        js = read("web", "app.js")
        self.assertIn("await api('/api/tutor',{attempt_id:a.id,message});"
                      "if(input.value===message)input.value='';", js)
        self.assertIn("const result=await send(message);"
                      "if(input.value===message)input.value='';", js)

    def test_api_reports_non_json_failures_readably(self):
        js = read("web", "app.js")
        self.assertIn("const v=await r.json().catch(()=>null);", js)
        self.assertIn("typeof v?.error==='string'&&v.error?v.error:'Request failed (HTTP '+r.status+')'", js)

    def test_voice_controls_return_from_back_forward_cache(self):
        js = read("web", "app.js")
        self.assertIn("voiceMount=[questions,liveAvailable];", js)
        self.assertIn("window.addEventListener('pageshow'", js)
        self.assertIn("if(e.persisted&&voiceMount&&!voiceController)", js)
        # A deliberate reset (render, exam expiry) must not resurrect them.
        self.assertIn("voiceController=null;voiceMount=null;", js)

    def test_stale_voice_session_cannot_overwrite_a_new_call(self):
        js = read("web", "app.js")
        self.assertIn("onState:s=>{if(transport===session)state.textContent=s;}", js)
        self.assertIn("onFinish:s=>{if(transport!==session)return;", js)

    def test_late_transcript_save_failure_is_surfaced(self):
        js = read("web", "live.js")
        self.assertIn("try{await this.save();}catch{this.onState("
                      "'Voice session ended · transcript save failed');}", js)


class SchoolVoiceTests(unittest.TestCase):
    def test_ticket_message_requires_a_pending_ticket(self):
        js = read("web", "school-voice.js")
        self.assertIn("awaitingTicket && awaitingTicket.id === message.requestId", js)
        self.assertNotIn("awaitingTicket?.id === message.requestId", js)

    def test_cancelled_call_does_not_request_a_ticket(self):
        js = read("web", "school-voice.js")
        resume = js.index("await context.resume();")
        ticket = js.index("const ticket = await getTicket(call);")
        self.assertIn("if (active !== call) return;", js[resume:ticket])


class SchoolSurfaceTests(unittest.TestCase):
    def test_materials_conflict_clears_idempotency_key(self):
        js = read("web", "school-ui", "materials.js")
        self.assertIn("catch (err) {if (err.status===409) pending=null;error(err);}", js)

    def test_timed_paper_encodes_question_id(self):
        # id is encoded once at definition; encoding again double-encodes
        # ids containing reserved characters (corrected 2026-12-30 15:55).
        js = read("web", "school-ui", "timed-paper.js")
        self.assertIn("id=encodeURIComponent(item.question_id)", js)
        self.assertIn("api('/v1/questions/'+id)", js)
        self.assertIn("fetch('/v1/questions/'+id+'/image'", js)
        self.assertNotIn("'/v1/questions/'+encodeURIComponent(id)", js)

    def test_notes_attempt_box_is_bounded(self):
        js = read("web", "school-ui", "notes.js")
        self.assertIn("input.maxLength=4000;input.autocomplete='off';", js)


class ApiModelTests(unittest.TestCase):
    def test_notes_reveal_fields_are_bounded(self):
        py = read("notes.py")
        self.assertIn("model_config = ConfigDict(extra='forbid')", py)
        self.assertIn("card_id: str = Field(min_length=1, max_length=120)", py)
        self.assertIn("attempt: str = Field(min_length=1, max_length=4000)", py)

    def test_voice_input_strips_whitespace(self):
        py = read("production_voice.py")
        self.assertIn('ConfigDict(extra="forbid", str_strip_whitespace=True)', py)

    def test_impossible_calendar_dates_are_rejected(self):
        for name, field in (("relay_lesson.py", "start"),
                            ("peer_checkpoint.py", "day")):
            py = read(name)
            self.assertIn(f'@field_validator("{field}")', py, name)
            self.assertIn("date.fromisoformat(value)", py, name)


if __name__ == "__main__":
    unittest.main()
