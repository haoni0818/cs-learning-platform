"""Render the teacher-only sign-in page. No accounts or classroom data enter the build."""

import json

from scripts import build_pages, build_vercel, build_week_reader as reader, paper_card_pack, p3_round_pack


CSS = """
[hidden]{display:none!important}
header strong{font-size:1.07rem}
.signin{max-width:420px;margin:clamp(20px,10vh,112px) auto}
.signin h1{font-size:2rem}
.signin p{font-size:.93rem}
.signin label{display:block;margin-top:16px;font-weight:620;font-size:.92rem}
.signin input{display:block;width:100%;min-height:48px;margin-top:6px;border-radius:10px;
  border:1px solid #bacfc3;color:#183b32;background:white;padding:10px 12px;font:inherit;font-size:1rem}
.signin .remember{display:flex;align-items:flex-start;gap:10px;cursor:pointer}
.signin .remember input{width:18px;height:18px;min-height:0;flex:none;margin:2px 0 0;accent-color:#096854}
.signin .remember small{display:block;font-size:.85rem;font-weight:400;color:#4f665c}
.signin a{display:block;margin-top:16px;text-align:center;font-size:.9rem;color:#096854}
.signin button{width:100%;padding:13px;margin:22px 0 0;background:#096854;color:white;border-color:#096854}
.signin button:hover{background:#075744}
.signin p[role=status]:not(:empty){margin:12px 0 0}
#class-heading{font-size:clamp(1.7rem,4vw,2.15rem);margin:0}
#delivery{padding:18px 22px;background:#e4f4e8;border-radius:16px;margin:16px 0 0}
#delivery h2{margin:0;font-variant-numeric:tabular-nums}
#delivery p{margin:8px 0 0}
#waiting,#check-records{display:flex;gap:6px 10px;align-items:center;flex-wrap:wrap}
#delivery span{font-size:.86rem;color:#183b32;background:white;padding:4px 10px;border-radius:8px}
#class-status{margin:7px 0 0;font-size:.88rem}
#adapted-practice>summary{cursor:pointer;color:#145744;font-weight:650}
#adapted-practice>summary:focus-visible{outline:2px solid #176653;outline-offset:5px}
#adapted-practice[open]>summary{margin-bottom:14px}
#results .bar{margin-bottom:6px}
#results th,#results td{padding-inline:8px}
#results th:first-child,#results td:first-child{padding-left:0}
#results td{font-size:.92rem}
#results td:last-child{padding-right:0}
#results td button{font-size:.9rem}
#results th:nth-child(5),#results td:nth-child(5){font-weight:650;color:#096854}
#results td:nth-child(6){color:#4f665c}
#results .hint{margin-top:8px}
@media(min-width:741px) and (max-width:860px){
  #results th,#results td{padding-inline:4px}
  #results td button{padding-inline:7px}
  #results td:nth-child(5),#results td:nth-child(6){white-space:normal}
}
@media(max-width:740px){
  #delivery{padding:15px}
  #results table,#results tbody{display:block}
  #results thead{position:absolute;clip-path:inset(100%);width:1px;height:1px;overflow:hidden}
  #results tbody tr{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:0 8px;align-items:center;
    padding:10px 0;border-top:1px solid #d9e5dc}
  #results tbody td{padding:3px 0;border:0;font-size:.87rem;white-space:normal}
  #results tbody td:first-child{grid-column:1/3;grid-row:1}
  #results tbody td:nth-child(2){grid-column:2;grid-row:1;text-align:right;pointer-events:none}
  #results td:nth-child(3)::before{content:"First  "}
  #results td:nth-child(4)::before{content:"Latest  "}
  #results td:nth-child(n+5){grid-column:1 / -1;font-size:.8rem}
  #results td:nth-child(5)::before{content:"Last received  "}
  #results td:nth-child(6)::before{content:"Device time  "}
  #results td:nth-child(7)::before{content:"Device status · "}
  .detail-head select{font-size:.83rem}
}
"""

# Keep ratings visible, while the old adapted class report, its export and
# its roster stay together behind an explicit choice.
_RATINGS, _HEADING, _ADAPTED = reader.CLASS_PANELS.partition('<section class="panel" id="class-review" hidden>')
if not _HEADING:
    raise ValueError("Adapted practice report not found")

PAGE = """<!doctype html>
<html lang="en-GB">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'self' '__JS_HASH__'; style-src '__CSS_HASH__'; img-src data:; connect-src https://identitytoolkit.googleapis.com https://firestore.googleapis.com https://securetoken.googleapis.com; form-action 'none'; base-uri 'none'; object-src 'none'; frame-src 'none'">
<meta name="referrer" content="no-referrer">
<meta name="robots" content="noindex,nofollow">
<meta name="viewport" content="width=device-width, initial-scale=1">
<link rel="icon" href="data:,">
<title>CS Learning · Teacher</title>
<style>__CSS__</style>
</head>
<body>
<main>
<header><strong>CS Learning · Teacher</strong><button type="button" id="sign-out" hidden>Sign out</button></header>
<form class="panel signin" id="signin-form" method="post" aria-labelledby="signin-heading">
  <h1 id="signin-heading">Teacher sign in</h1>
  <div id="teacher-fields" hidden>
    <p>By default, this tab stays signed in for up to 12 hours. Sign out on shared devices.</p>
    <label>Teacher code
      <input id="teacher-code" autocomplete="username" autocapitalize="characters" spellcheck="false" maxlength="64" required>
    </label>
    <label>Password
      <input id="teacher-password" type="password" autocomplete="current-password" required>
    </label>
    <label class="remember" id="teacher-remember-option" hidden>
      <input id="teacher-remember" type="checkbox" autocomplete="off">
      <span>Keep me signed in for 30 days<small>Only on your own device.</small></span>
    </label>
    <button id="teacher-login" type="submit" disabled>Sign in</button>
    <a id="teacher-class-site" referrerpolicy="no-referrer" hidden>Use the class site for 30-day sign-in</a>
  </div>
  <p id="signin-status" role="status"></p>
  <button id="teacher-retry" type="button" hidden>Retry</button>
  <noscript>Enable JavaScript to sign in.</noscript>
</form>
<section id="dashboard" hidden aria-labelledby="class-heading">
  <aside id="class-sidebar" aria-label="Class navigation"></aside>
  <div id="class-content">
  <div class="bar class-title">
    <div><p id="class-eyebrow"></p><h1 id="class-heading" tabindex="-1">Class overview</h1></div>
    <button type="button" id="refresh-class">Refresh class</button>
  </div>
  <p id="class-status"></p>
  <details class="panel" id="teacher-aliases">
    <summary>Student names on this device</summary>
    <p>Import a roster to display names beside your existing class records. Names are stored in this browser.</p>
    <label>Import roster <input id="teacher-alias-file" type="file" accept=".json,application/json"></label>
    <button id="teacher-alias-clear" type="button">Clear local names</button>
    <p id="teacher-alias-status" role="status"></p>
  </details>
  <div id="class-reports"></div>
  <div id="class-tools">
    <section id="past-papers-teacher" aria-label="Past papers"></section>
  <details class="panel" id="p3-insights"><summary>Learning analytics · Week 1 and G12 Paper 3</summary></details>
  <details class="panel wk-panel" id="weekly-teacher">
    <summary>Weekly assignments · Week 2 onwards</summary>
    <div id="weekly-tools" class="wk"></div>
  </details>
  <details id="teacher-goals" class="panel"><summary>Daily goals</summary></details>
  <details id="teacher-topics" class="panel">
    <summary>Topic review</summary>
    <a class="all-topic-boards" href="./?v=99#topic" target="_blank" rel="noopener noreferrer">Project any topic ↗</a>
  </details>
  <section id="g12-teacher" class="panel" hidden></section>
  <section id="teacher-papers" class="panel" hidden aria-labelledby="paper-heading">
    <div class="bar">
      <h2 id="paper-heading">G11 · Week 1 · Original papers</h2>
      <strong id="paper-count" class="badge"></strong>
      <button type="button" id="paper-preview" aria-controls="paper-review" aria-pressed="false">Preview questions</button>
      <button type="button" id="paper-return-ready" hidden>Return ready marks</button>
    </div>
    <p id="paper-status" role="status"></p>
    <p id="paper-waiting"></p>
    <details id="paper-deadlines" class="receipt-check" hidden></details>
    <details id="paper-insights" hidden></details>
    <div id="paper-modes" role="group" aria-label="Mark papers" hidden>
      <button type="button" id="paper-by-student" aria-pressed="true" aria-controls="paper-accounts">By student</button>
      <button type="button" id="paper-by-question" aria-pressed="false" aria-controls="paper-review">By question</button>
    </div>
    <div id="paper-accounts"></div>
    <details id="paper-review" hidden>
      <summary id="paper-caption"></summary>
      <div id="paper-view"></div>
    </details>
  </section>
  <details id="p3-round-teacher" class="panel"><summary>Paper 3 quick rounds · G12</summary></details>
  <details id="paper-card-teacher" class="panel"><summary>Paper 3 flashcards</summary></details>
  <details id="question-review" class="panel">
    <summary>Question review <span id="review-total"></span></summary>
    <div class="bar">
      <p>Can students solve it without the hint? Check the facts and answer. Decline anything with personal information.</p>
      <button type="button" id="review-refresh">Refresh questions</button>
    </div>
    <p id="review-status" role="status"></p>
    <div id="review-items"></div>
  </details>
""" + _RATINGS + """
  <details id="adapted-practice" class="panel">
  <summary>G11 · Adapted practice archive</summary>
  <p>These optional exercises are separate from the original paper submissions above.</p>
  <section id="delivery">
    <h2 id="submitted-count"></h2>
    <p id="waiting"></p>
    <p id="check-records" class="wrong" hidden></p>
    <p id="report-warning" class="wrong" hidden></p>
  </section>
  <section id="lesson-focus" hidden aria-label="Suggested class review"></section>
  <section class="panel" id="conflict" hidden>
    <h2>Conflicting histories excluded</h2>
    <p>Check the submission history for these accounts.</p>
    <ul id="excluded"></ul>
  </section>
  <section class="panel" id="results" hidden>
    <div class="bar"><h2 id="total">Submitted work</h2><button id="save" disabled>Export scores to CSV</button></div>
    <p>Choose an account to review its answers and earlier versions.</p>
    <div class="scroll"><table>
      <thead><tr><th>Account</th><th>Version</th><th>First</th><th>Latest</th><th>Last received</th><th>Device time</th><th>Device status</th></tr></thead>
      <tbody id="rows"></tbody>
    </table></div>
    <p class="hint">All times in Shanghai (UTC+8). Last received is the server receipt. On time and late use the student's device clock against the end of 30 December 2026. Scores are for practice.</p>
  </section>
  <section class="panel" id="details" hidden></section>
""" + _HEADING + _ADAPTED + """
  </details>
  </div>
  </div>
</section>
</main>
<script src="./cloud.js"></script>
<script>__JS__</script>
</body>
</html>
"""


def past_papers():
    """Share only display metadata between student and teacher catalogues."""
    reviews = json.loads((reader.ROOT / "bank_data/paper_chapters_v1.json").read_text("utf-8"))
    fields = ("marks", "fromChapters", "chapters", "topic", "removeTags", "addTags")
    public = {qid: {key: row[key] for key in fields} for qid, row in reviews.items()}
    source = (reader.ROOT / "deploy/vercel/past-papers.js").read_text("utf-8")
    return build_pages._replace(source, "/*PAPER_CHAPTERS*/{}",
                                json.dumps(public, ensure_ascii=False, separators=(",", ":")))


def render():
    assets = reader.ROOT / "deploy/vercel"
    topics = [{"name": t["name"], "skills": t["skills"]} for t in build_vercel.bank()["topics"]]
    public_questions = json.dumps(topics, ensure_ascii=False, separators=(",", ":"))
    studio = ("studio-bits", "studio-media", "studio-remix", "studio-codes", "studio-teacher")
    script = "\n".join((
        "(() => { 'use strict';", (assets / "week-one.js").read_text("utf-8"),
        (assets / "answer-patterns.js").read_text("utf-8"),
        (assets / "class-focus.js").read_text("utf-8"),
        reader.READER, reader.REVIEW_VIEW, reader.REVIEW_END,
        *((assets / (module + ".js")).read_text("utf-8") for module in studio),
        "window.StudioTeacher.init(" + public_questions + ");",
        (assets / "paper-focus.js").read_text("utf-8"),
        (assets / "teacher-insights.js").read_text("utf-8"),
        (assets / "teacher-assist.js").read_text("utf-8"),
        (assets / "paper-scheme.js").read_text("utf-8"),
        past_papers(),
        (assets / "g11-teacher-checks.js").read_text("utf-8"),
        (assets / "g11-plan.js").read_text("utf-8"),
        (assets / "g11-revision.js").read_text("utf-8"),
        (assets / "teacher-marking.js").read_text("utf-8"),
        (assets / "teacher-group.js").read_text("utf-8"),
        (assets / "oop-tasks.js").read_text("utf-8"),
        (assets / "g12-week.js").read_text("utf-8"),
        (assets / "g12-focus.js").read_text("utf-8"),
        (assets / "g12-insights.js").read_text("utf-8"),
        (assets / "week-one-receipts.js").read_text("utf-8"),
        (assets / "g12-teacher.js").read_text("utf-8"),
        p3_round_pack.client(),
        (assets / "p3-practice.js").read_text("utf-8"),
        (assets / "p3-teacher.js").read_text("utf-8"),
        (assets / "p3-pairs.js").read_text("utf-8"),
        (assets / "p3-insights.js").read_text("utf-8"),
        (assets / "p3-insights-view.js").read_text("utf-8"),
        paper_card_pack.client(),
        (assets / "paper-card-teacher.js").read_text("utf-8"),
        (assets / "teacher-aliases.js").read_text("utf-8"),
        (assets / "teacher-papers.js").read_text("utf-8"),
        (assets / "teacher-goals.js").read_text("utf-8"),
        (assets / "topic-catalog.js").read_text("utf-8"),
        (assets / "teacher-topics.js").read_text("utf-8"),
        build_vercel.inline_avatar((assets / "answer-editors.js").read_text("utf-8")),
        (assets / "exam-layout.js").read_text("utf-8"),
        (assets / "weekly.js").read_text("utf-8"),
        (assets / "weekly-python.js").read_text("utf-8"),
        (assets / "weekly-process.js").read_text("utf-8"),
        (assets / "weekly-bank.js").read_text("utf-8"),
        (assets / "weekly-code-bank.js").read_text("utf-8"),
        (assets / "weekly-variants.js").read_text("utf-8"),
        (assets / "weekly-examples.js").read_text("utf-8"),
        (assets / "verification-priority.js").read_text("utf-8"),
        (assets / "weekly-review.js").read_text("utf-8"),
        (assets / "weekly-report.js").read_text("utf-8"),
        (assets / "weekly-brief.js").read_text("utf-8"),
        (assets / "weekly-teacher.js").read_text("utf-8"),
        (assets / "teacher-metrics.js").read_text("utf-8"),
        (assets / "teacher-homework-series.js").read_text("utf-8"),
        (assets / "teacher-attendance.js").read_text("utf-8"),
        (assets / "reminder-audience.js").read_text("utf-8"),
        (assets / "teacher-dashboard.js").read_text("utf-8"),
        (assets / "teacher.js").read_text("utf-8"), "})();",
    ))
    style = (reader.CSS + CSS + (assets / "exam-layout.css").read_text("utf-8")
             + (assets / "class-focus.css").read_text("utf-8")
             + (assets / "studio-teacher.css").read_text("utf-8")
             + (assets / "g12-teacher.css").read_text("utf-8")
             + (assets / "g12-insights.css").read_text("utf-8")
             + (assets / "teacher-goals.css").read_text("utf-8")
             + (assets / "teacher-topics.css").read_text("utf-8")
             + (assets / "p3-round.css").read_text("utf-8")
             + (assets / "p3-insights.css").read_text("utf-8")
             + (assets / "paper-card-teacher.css").read_text("utf-8")
             + (assets / "teacher-papers.css").read_text("utf-8")
             + (assets / "teacher-group.css").read_text("utf-8")
             + (assets / "desk.css").read_text("utf-8")
             + (assets / "weekly.css").read_text("utf-8")
             + (assets / "teacher-assist.css").read_text("utf-8")
             + (assets / "paper-scheme.css").read_text("utf-8")
             + (assets / "past-papers.css").read_text("utf-8")
             + (assets / "g11-revision.css").read_text("utf-8")
             + (assets / "teacher-dashboard.css").read_text("utf-8"))
    if "</script" in script.lower() or "</style" in style.lower():
        raise ValueError("Unexpected inline markup")
    return (PAGE.replace("__CSS_HASH__", reader.digest(style)).replace("__JS_HASH__", reader.digest(script))
            .replace("__CSS__", style).replace("__JS__", script))
