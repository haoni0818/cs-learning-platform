"""Create a single offline guest practice HTML file from the public allowlist."""
import argparse
from base64 import b64encode
from hashlib import sha256
import json
from pathlib import Path
import re
import sys
from tempfile import TemporaryDirectory

ROOT = Path(__file__).resolve().parents[1]
if not __package__:
    sys.path.insert(0, str(ROOT))

from scripts import build_vercel


# The fragment changes the view without destroying the exercise in progress.
NOTES_STYLE = """
#notes{display:none;width:min(94%,800px);margin:24px auto 46px}
#notes:target{display:block}
#notes:target~main,#notes:target~footer{display:none}
#notes a{display:inline-block;color:var(--leaf);font-weight:650;padding:10px 0}
#notes section{display:grid;gap:12px;grid-template-columns:repeat(auto-fit,minmax(min(100%,310px),1fr));margin-top:18px}
#notes article{padding:20px;background:#fff;border:1px solid var(--line);border-radius:18px}
#notes h2{font-size:19px}
#notes span,#notes b{color:var(--leaf);margin-right:10px}
#notes p{margin:8px 0;color:var(--muted)}
#notes .shift-note{grid-column:1/-1;padding:20px;background:#fff;border:1px solid var(--line);border-radius:18px}
#notes .shift-note span,#notes .shift-note dd code{display:block}
#notes .shift-note dl{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,245px),1fr));gap:10px;margin:14px 0}
#notes .shift-note dl div{background:#eff5f6;border-radius:12px;padding:12px 15px}
#notes .shift-note dl div+div{background:#e3f5ed}
#notes .shift-note dt{font-weight:700;color:var(--leaf)}
#notes .shift-note dd{margin:4px 0 0}
#notes .shift-note code{white-space:nowrap;font:600 1em/1.5 Consolas,monospace}
#notes .shift-note dd code{font-size:18px;letter-spacing:.065em;margin-top:3px}
#notes .shift-note mark{background:#ffe19a;color:#462c02;border-radius:3px}
"""


def _hash(text):
    return "'sha256-" + b64encode(sha256(text.encode("utf-8")).digest()).decode("ascii") + "'"


def _render(bundle):
    def read(name):
        return (bundle / name).read_text("utf-8")

    def icon(name):
        encoded = b64encode((bundle / (name + ".svg")).read_bytes()).decode("ascii")
        return "data:image/svg+xml;base64," + encoded

    template = read("index.html")
    sheet = re.search(r'<section aria-label="Six quick reminders">.*?</section>', read("notes.html"), re.S)
    if not sheet or sheet[0].count("<article>") != 6:
        raise ValueError("Expected all six Chapter 1 reminders")
    notes = ('<section id="notes" tabindex="-1" aria-labelledby="notes-heading">'
             '<a href="#">‹ Back to practice</a><h1 id="notes-heading">Chapter 1 notes</h1>'
             + sheet[0] + '</section>')

    style = read("study.css") + NOTES_STYLE
    art = {name: icon(name) for name in ("meadow", "sprout", "summit", "bit-stack", "cards")}
    for scene in build_vercel.SCENES:
        name = Path(scene).stem
        art[name] = icon(name)
    recall = build_vercel.inline_avatar(read("recall.js"))
    recall = build_vercel.inline_checks(recall, (bundle / "choice-checks.json").read_bytes())
    # Python requires a separate sandboxed frame and an on-demand runtime.
    # Keep both out of the legacy one-file export with its network ban.
    for name in ("python-client.js", "oop-tasks.js", "p4-algorithms.js", "code-coach.js", "oop.js"):
        module = (build_vercel.preview.ROOT / "deploy/vercel" / name).read_text("utf-8")
        if name == "python-client.js":
            frame = (bundle / "python-runner.html").read_bytes()
            module = build_vercel.pin_python_runner(module.encode("utf-8"), frame).decode("utf-8")
        if name == "code-coach.js":
            editor = (bundle / "python-editor.js").read_bytes()
            module = build_vercel.pin_python_editor(module.encode("utf-8"), editor).decode("utf-8")
        if recall.count(module) != 1:
            raise ValueError("Unexpected Python module in public bundle")
        recall = recall.replace(module, "")
    # teacher.html only exists in the class build. The entry is already
    # guarded by window.ClassCloud, which the offline file never defines,
    # but its literal href would trip the external-reference check below;
    # stub it out like the Python modules above.
    study = read("study.js")
    teacher_entry = """  function teacherEntry(panel){
    // teacher.html only exists in the class build; the guest bundle has no
    // ClassCloud, so guests never see a dead link.
    if(!window.ClassCloud)return;
    const a=add(panel,'a','exit','Teacher sign in');
    a.href='teacher.html';
  }
"""
    if study.count(teacher_entry) != 1:
        raise ValueError("Unexpected teacher entry in public bundle")
    study = study.replace(teacher_entry, "  function teacherEntry(){}\n")
    script = ("window.GuestArt=" + json.dumps(art) + ";\n"
              + recall + "\n" + study)
    if "</style" in style.lower() or "</script" in script.lower() or "offline-bank" not in script:
        raise ValueError("The study client cannot be inlined safely")
    # Do not let a literal '<' in an exercise terminate the inert data block.
    bank = read("bank.json").replace("<", r"\u003c")
    footer = ('<script type="application/json" id="offline-bank">' + bank + '</script>\n'
              '<script>' + script + '</script>\n</body>')
    policy = (f"default-src 'none'; script-src {_hash(script)}; style-src {_hash(style)}; "
              "img-src data:; connect-src 'none'; base-uri 'none'; form-action 'none'")
    template, changes = re.subn(r'<meta http-equiv="Content-Security-Policy" content="[^"]+">',
                                f'<meta http-equiv="Content-Security-Policy" content="{policy}">', template)
    if changes != 1:
        raise ValueError("Expected one content security policy")

    for old, new in (
        ('href="/bit-stack.svg"', 'href="' + icon("bit-stack") + '"'),
        ('<link rel="stylesheet" href="/study.css">', '<style>' + style + '</style>'),
        ('<script src="/recall.js" defer></script>', ''),
        ('<script src="/study.js" defer></script>', ''),
        ('<a href="/park-sample.html?example=1">Class park</a>', ''),
        ('class="brand" href="/"', 'class="brand" href="#"'),
        ('</header>', '</header>\n' + notes),
        ('</body>', footer),
    ):
        if template.count(old) != 1:
            raise ValueError("Review the updated public template before exporting offline")
        template = template.replace(old, new)
    template = template.replace('href="/notes.html"', 'href="#notes"')
    if re.search(r"""\b(?:href|src)\s*=\s*["'](?!#|data:)""", template, re.I):
        raise ValueError("Unexpected external reference in the offline HTML")
    return template


def build(out):
    path = Path(out).expanduser()
    target = path.resolve()
    if (target.suffix.lower() != ".html" or target.is_relative_to(ROOT)
            or target.exists() or path.is_symlink()):
        raise ValueError("--out must be a new .html file outside the repository")
    target.parent.mkdir(parents=True, exist_ok=True)
    with TemporaryDirectory(dir=target.parent) as temporary:
        index = build_vercel.build(Path(temporary) / "public")
        page = _render(index.parent)
    # Binary output preserves the exact newlines covered by the browser hashes.
    with target.open("xb") as stream:
        stream.write(page.encode("utf-8"))
    return target


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--out", type=Path, required=True, help="New .html file outside the repository")
    args = parser.parse_args()
    try:
        result = build(args.out)
    except (OSError, ValueError) as exc:
        parser.error(str(exc))
    print(f"Built {result}")
