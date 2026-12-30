"""Build the public, self-marked exercises for Chapters 1 and 2 in a fresh directory.

The answers are intentionally public. Never use this bundle as evidence for marks.
No school API, student files, environment secrets or past-paper bank are needed.
"""
import argparse
import gzip
from base64 import b64encode
from hashlib import sha256
import json
from pathlib import Path
from random import Random
import re
import sys

if not __package__:
    sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import daily_quick
import exam_points
from scripts import build_study_preview as preview
from scripts.guest_coaching import coaching
from scripts.guest_advanced import public_topics
from scripts import guest_number_variants, guest_python
from starter_cards import CONCEPT_CARDS


AVATAR = "jenny-jia.webp"
SITE = ("index.html", "study.css", "recall.js", "study.js", "python-editor.js", "vercel.json", AVATAR)
ART = ("meadow.svg", "cards.svg", "sprout.svg", "bit-stack.svg", "chapter-flag.svg", "summit.svg")
SCENES = ("coast.svg", "grove.svg", "starlight.svg")
PUBLISHED = frozenset((*SITE, *ART, *SCENES, *guest_python.ASSETS, "notes.html", "park-sample.html", "bank.json",
                       "choice-checks.json", "pyright-1403.js"))
LOGIN = "<!--STUDENT_LOGIN-->"
# Class releases can cache the synchronous public lessons independently of
# changes to the app. Guest and single-file builds keep their original order.
COURSE_END = b"/*END_PUBLIC_LESSONS*/"
# Keep public copy independent of the private FastAPI routes. The keys identify
# original templates, never records, and are not included in the exported JSON.
TOPICS = (
    ("数制与单位", "Number systems", ("Storage units", "Denary to binary", "Binary to hex", "BCD")),
    ("补码运算", "Signed integers", ("Ones’ complement", "Two’s complement", "Read signed values", "Overflow")),
    ("字符编码", "Character encoding", ("Uppercase codes", "Decode a character", "UTF-8 storage", "Padding")),
    ("图像表示", "Images", ("Minimum colour depth", "Vector file size", "Bitmap file size", "Calculate colour depth")),
    ("声音采样", "Sound sampling", ("Quantisation levels", "Samples per channel", "Two-channel file size", "Recording length")),
    ("数据压缩", "Data compression", ("Run-length encoding", "Maximum run length", "Dictionary coding", "Space saved")),
)


def _examples(topic, step):
    make = daily_quick.BUILDERS[topic]
    rng = Random(f"public-study-v1:{topic}:{step}")
    unique = {}
    # Some small mental arithmetic tasks have only nine possible prompts.
    for _ in range(256):
        q = make(rng, step)
        if q.prompt in unique:
            continue
        unique[q.prompt] = q
        if len(unique) == 16:
            break
    if not unique:
        raise ValueError("A public skill is missing questions")
    # Existing learner records refer to the original positions in each list.
    return [*unique.values(), *guest_number_variants.EXTRA.get((topic, step), ())]


def _items(topic, step):
    return [dict(prompt=q.prompt, answer=q.answer, unit=q.unit, format=q._notation,
                 hint=q.hint, explanation=q.explanation) for q in _examples(topic, step)]


def bank():
    topics = []
    for key, name, labels in TOPICS:
        cards = [dict(front=c["front"], back=c["back"]) for c in CONCEPT_CARDS if c["topic"] == key]
        if not cards:
            raise ValueError(f"Missing original flashcards for {name}")
        skills = [dict(name=label, items=_items(key, step)) for step, label in enumerate(labels)]
        topics.append(dict(name=name, skills=skills, cards=cards))
    return {"topics": topics}


def _login(origin):
    if origin is None:
        return ""
    # Parse the entire input as a single ASCII DNS origin before inserting it
    # into HTML. Reject IPs, userinfo, ports, escaped characters and URL parts.
    match = re.fullmatch(r"https://([a-z0-9.-]{1,253})/?", origin, re.ASCII | re.IGNORECASE)
    if match:
        host = match[1].lower()
        labels = host.split(".")
        if (len(labels) >= 2 and re.fullmatch(r"[a-z]{2,63}", labels[-1])
                and all(re.fullmatch(r"[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?", s) for s in labels[:-1])):
            return f'<a href="https://{host}/?login=1" rel="noreferrer">Class sign in</a>'
    raise ValueError("--student-origin must be an HTTPS domain, e.g. https://class.school.edu")


def _file(relative):
    path = preview.ROOT / relative
    if path.resolve(strict=True) != path or not path.is_file():
        raise ValueError(f"Expected a regular source file at {relative}")
    return path.read_bytes()


def inline_avatar(script):
    """Keep the teacher and offline pages self-contained under their existing CSP."""
    url = "./" + AVATAR
    if script.count(url) != 1:
        raise ValueError("Expected a single contributor avatar URL")
    return script.replace(url, "data:image/webp;base64," + b64encode(_file("deploy/vercel/" + AVATAR)).decode("ascii"))


def pin_python_runner(script, frame):
    # Keep the interpreter cached but refresh the runner when its worker changes.
    runner = b"./python-runner.html"
    if script.count(runner) != 1:
        raise ValueError("Expected one Python runner URL")
    revision = sha256(frame).hexdigest()[:12].encode()
    return script.replace(runner, runner + b"?v=" + revision)


def pin_python_editor(script, bundle):
    editor = b"./python-editor.js"
    if script.count(editor) != 1:
        raise ValueError("Expected one on-demand editor URL")
    revision = sha256(bundle).hexdigest()[:12].encode()
    return script.replace(editor, editor + b"?v=" + revision)


def split_checks(topics):
    """Replace only the optional second question. All first-attempt feedback stays local."""
    checks = []
    for topic in topics:
        for skill in topic["skills"]:
            for item in skill["items"]:
                check = item["check"]
                item["check"] = {"ref": len(checks)}
                if "\n" in check["prompt"] and topic["name"] in (
                        "Python OOP", "Declarative programming", "Assembly language"):
                    check = dict(check, listing=True)
                checks.append(check)
    return json.dumps(checks, ensure_ascii=False, separators=(",", ":")).encode("utf-8")


def check_loader(data):
    digest = sha256(data)
    config = {"url": "./choice-checks.json?v=" + digest.hexdigest()[:12],
              "integrity": "sha256-" + b64encode(digest.digest()).decode("ascii"),
              "count": len(json.loads(data))}
    script = _file("deploy/vercel/choice-checks.js")
    marker = b"/*CHECKS_FILE*/null"
    if script.count(marker) != 1:
        raise ValueError("Expected one quick check URL slot")
    return script.replace(marker, json.dumps(config).encode())


def inline_checks(script, data):
    """The one-file exports have no network access."""
    loader = check_loader(data).decode("utf-8").replace("\r\n", "\n")
    if script.count(loader) != 1:
        raise ValueError("Quick check data does not match the application")
    literal = data.decode("utf-8").replace("<", r"\u003c")
    return script.replace(loader, "window.ChoiceChecks=(rows=>({load:async()=>rows}))(" + literal + ");")


def build(out, student_origin=None):
    link = _login(student_origin)
    files = {name: _file(f"deploy/vercel/{name}") for name in SITE}
    files.update(guest_python.runtime())
    files["pyright-1403.js"] = gzip.decompress(_file("deploy/vercel/pyright-1403.js.gz"))
    files.update({name: _file(f"web/school-ui/{name}") for name in ART})
    files.update({name: _file(f"deploy/vercel/{name}") for name in SCENES})
    # Bundle an explicit, browser-only list for both the project subpath and
    # the offline handout. No source repository, teacher tools or scans.
    modules = ("web/school-ui/metrics.js", "deploy/vercel/concept-book.js", "deploy/vercel/study-reminders.js",
               "deploy/vercel/exam-layout.js", "web/school-ui/term-help.js", "web/school-ui/due-queue.js", "web/school-ui/today-task.js", "web/school-ui/evidence-signal.js", "web/school-ui/mastery-map.js",
               "web/school-ui/confusable.js", "web/school-ui/worked-example.js", "deploy/vercel/week-one.js",
               "deploy/vercel/profiles.js", "deploy/vercel/homework.js",
               "deploy/vercel/transfer.js", "deploy/vercel/follow-up.js",
               "deploy/vercel/rating.js", "deploy/vercel/card-plan.js",
               "deploy/vercel/goal-week.js", "deploy/vercel/goal-recap.js",
               "deploy/vercel/first-steps.js", "deploy/vercel/topic-plan.js",
               "web/school-ui/chapter-check.js", "deploy/vercel/chapter-bank.js", "deploy/vercel/chapter-round.js",
               "deploy/vercel/chapter-review.js", "deploy/vercel/study-resume.js",
               "deploy/vercel/prompt-draft.js",
               "deploy/vercel/scenes.js", "deploy/vercel/challenge.js",
               "deploy/vercel/challenge-picker.js", "deploy/vercel/review-progress.js",
               "deploy/vercel/marks.js", "deploy/vercel/saved-shelf.js", "deploy/vercel/week-insight.js",
               "deploy/vercel/next-review.js", "deploy/vercel/personal-review.js",
               "deploy/vercel/answer-patterns.js", "deploy/vercel/warmup.js", "deploy/vercel/warmup-view.js",
               "deploy/vercel/beat-cases.js", "deploy/vercel/exam-cases.js",
               "deploy/vercel/reasoning-log.js", "deploy/vercel/case-practice.js",
               "deploy/vercel/lab-log.js", "deploy/vercel/lab-lessons.js", "deploy/vercel/lab-image.js",
               "deploy/vercel/lab-sound.js", "deploy/vercel/lab-media.js", "deploy/vercel/lab.js",
               "deploy/vercel/studio-bits.js", "deploy/vercel/studio-media.js", "deploy/vercel/studio-codes.js",
               "deploy/vercel/studio-log.js", "deploy/vercel/studio-drafts.js", "deploy/vercel/studio-editor.js",
               "deploy/vercel/studio-round.js", "deploy/vercel/studio-remix.js",
               "deploy/vercel/studio-remix-view.js", "deploy/vercel/studio-class.js",
               "deploy/vercel/studio-library.js", "deploy/vercel/studio.js",
               "deploy/vercel/recap-g11.js", "deploy/vercel/recap-g12.js",
               "deploy/vercel/topic-catalog.js", "deploy/vercel/topic-board.js",
               "deploy/vercel/review-sets.js", "deploy/vercel/recap-round.js",
               "deploy/vercel/review-view.js",
               "deploy/vercel/python-client.js", "deploy/vercel/oop-tasks.js", "deploy/vercel/p4-algorithms.js",
               "deploy/vercel/code-coach.js", "deploy/vercel/oop.js",
               "deploy/vercel/answer-editors.js", "deploy/vercel/desk.js", "deploy/vercel/paper-focus.js", "deploy/vercel/paper-compare.js",
               "deploy/vercel/week-one-student.js", "deploy/vercel/paper-pack.js",
               "deploy/vercel/explain-networks-a.js", "deploy/vercel/explain-networks-b.js",
               "deploy/vercel/explain-networks-c.js", "deploy/vercel/network-explain.js")
    # Compile feedback from the same stable example order as the bank.
    # Raw responses are never needed to build, train or fetch a diagnosis.
    coach = _file("deploy/vercel/repair.js")
    marker = b"/*CHAPTER_ONE_COACHING*/null"
    if coach.count(marker) != 1:
        raise ValueError("Missing or duplicate Chapter 1 coaching slot")
    payload = json.dumps(coaching(), ensure_ascii=False, separators=(",", ":")).encode("utf-8")
    # Keep the original bank and its share links byte-compatible. Only
    # original English case studies and recall prompts enter this module.
    network = _file("deploy/vercel/networks.js")
    slot = b"/*NETWORK_TOPICS*/[]"
    if network.count(slot) != 1:
        raise ValueError("Expected one network topic slot")
    topics = public_topics()
    files["choice-checks.json"] = split_checks(topics)
    content = json.dumps(topics, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
    points = _file("deploy/vercel/exam-points.js")
    point_slot = b"/*EXAM_BANK*/null"
    if points.count(point_slot) != 1:
        raise ValueError("Expected one exam bank slot")
    exam_points.links()  # Validate the same rows used for school feedback checks.
    point_data = json.loads(exam_points.SOURCE.read_text("utf8"))
    payload_points = json.dumps(point_data, ensure_ascii=False, separators=(",", ":")).encode()
    files["recall.js"] = b"\n;\n".join([_file("deploy/vercel/as-hardware-bank.js"),
                                        _file("deploy/vercel/as-processor-bank.js"),
                                        _file("deploy/vercel/g11-theory.js"),
                                        _file("deploy/vercel/g11-algorithms.js"),
                                        _file("deploy/vercel/g11-extension.js"),
                                        points.replace(point_slot, payload_points),
                                        network.replace(slot, content), COURSE_END, files["recall.js"], *map(_file, modules),
                                        check_loader(files["choice-checks.json"]),
                                        _file("deploy/vercel/repair-bits.js"),
                                        _file("deploy/vercel/repair-media.js"),
                                        coach.replace(marker, payload)])
    files["recall.js"] = pin_python_runner(files["recall.js"], files["python-runner.html"])
    files["recall.js"] = pin_python_editor(files["recall.js"], files["python-editor.js"])
    files["study.css"] = b"\n".join((files["study.css"], _file("web/school-ui/term-help.css"), _file("web/school-ui/today-task.css"), _file("web/school-ui/evidence-signal.css"), _file("web/school-ui/mastery-map.css"),
                                    _file("web/school-ui/confusable.css"), _file("web/school-ui/worked-example.css"),
                                    _file("deploy/vercel/homework.css"), _file("deploy/vercel/rating.css"),
                                    _file("deploy/vercel/goal-week.css"), _file("deploy/vercel/goal-recap.css"),
                                    _file("deploy/vercel/first-steps.css"), _file("deploy/vercel/scenes.css"),
                                    _file("deploy/vercel/chapter-round.css"),
                                    _file("deploy/vercel/challenge-picker.css"),
                                    _file("deploy/vercel/review-progress.css"),
                                    _file("deploy/vercel/saved-shelf.css"),
                                    _file("deploy/vercel/week-insight.css"),
                                    _file("deploy/vercel/warmup-view.css"),
                                    _file("deploy/vercel/concept-book.css"), _file("deploy/vercel/study-reminders.css"),
                                    _file("deploy/vercel/case-practice.css"),
                                    _file("deploy/vercel/lab.css"),
                                    _file("deploy/vercel/studio.css"),
                                    _file("deploy/vercel/studio-library.css"),
                                    _file("deploy/vercel/recap-round.css"),
                                    _file("deploy/vercel/topic-board.css"),
                                    _file("deploy/vercel/review-view.css"),
                                    _file("deploy/vercel/studio-remix-view.css"),
                                    _file("deploy/vercel/repair.css"),
                                    _file("deploy/vercel/networks.css"), _file("deploy/vercel/oop.css"),
                                    _file("deploy/vercel/paper-pack.css"), _file("deploy/vercel/desk.css"),
                                    _file("deploy/vercel/paper-compare.css"),
                                    _file("deploy/vercel/network-explain.css"), _file("deploy/vercel/exam-layout.css")))
    template = files["index.html"].decode("utf-8")
    if template.count(LOGIN) != 1:
        raise ValueError(f"Expected exactly one {LOGIN} in index.html")
    files["index.html"] = template.replace(LOGIN, link).encode("utf-8")
    files["bank.json"] = json.dumps(bank(), ensure_ascii=False, separators=(",", ":")).encode("utf-8")

    index = preview.build(Path(out), with_park=True)
    root = index.parent
    index.rename(root / "notes.html")
    for name, data in files.items():
        with (root / name).open("xb") as stream:
            stream.write(data)
    if ({p.name for p in root.iterdir()} != PUBLISHED or
            any(p.is_symlink() or not p.is_file() for p in root.iterdir())):
        raise ValueError("Unexpected build output. Do not publish this directory.")
    return index


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--out", type=Path, required=True, help="New directory outside the repository")
    parser.add_argument("--student-origin", help="Optional school HTTPS sign-in origin")
    args = parser.parse_args()
    try:
        index = build(args.out, args.student_origin)
    except (OSError, ValueError) as exc:
        parser.error(str(exc))
    print(f"Built {index.parent} ({len(PUBLISHED)} public files)")
