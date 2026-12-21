"""Build an offline Chapter 1 sample into a new directory outside the repository.

Only the fixed sample sources and optional self-contained art page are read. There is no application import, database,
question bank, network client, hosting configuration or deployment step.
"""
import argparse
from base64 import b64encode
from hashlib import sha256
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]


def source(relative):
    path = ROOT / relative
    if path.resolve(strict=True) != path or not path.is_file():
        raise ValueError(f"Expected a regular source file at {relative}")
    return path.read_text(encoding="utf-8")


def build(out, with_park=False):
    target = out.expanduser().resolve()
    if target.is_relative_to(ROOT) or target.exists() or out.is_symlink():
        raise ValueError("--out must be a new directory outside the repository")

    template = source("docs/study-sample.html")
    css = source("web/school-ui/skill-lab.css")
    js = source("web/school-ui/skill-lab.js")
    if "</script" in js.lower() or "</style" in css.lower():
        raise ValueError("Unexpected end tag in the lab assets")
    if not with_park:
        template = "\n".join(line for line in template.splitlines() if "park-sample.html?" not in line)
    page = template.replace("/* SKILL_LAB_CSS */", css).replace("/* SKILL_LAB_JS */", js)
    if page.count("<script>") != 1 or page.count("</script>") != 1:
        raise ValueError("Expected a single inline script")
    script = page.split("<script>", 1)[1].split("</script>", 1)[0]
    digest = b64encode(sha256(script.encode("utf-8")).digest()).decode("ascii")
    page = page.replace("SCRIPT_DIGEST", digest)

    target.mkdir(parents=True, exist_ok=False)
    path = target / "index.html"
    with path.open("xb") as stream:
        stream.write(page.encode("utf-8"))
    if with_park:
        park = source("docs/class-park.html")
        if park.count("<script>") != 1 or park.count("</script>") != 1:
            raise ValueError("Expected one embedded park script")
        code = park.split("<script>", 1)[1].split("</script>", 1)[0]
        checksum = b64encode(sha256(code.encode("utf-8")).digest()).decode("ascii")
        policy = (f"default-src 'none'; script-src 'sha256-{checksum}'; "
                  "style-src 'unsafe-inline'; img-src data: blob:; connect-src blob:; "
                  "object-src 'none'; form-action 'none'; base-uri 'none'")
        control = f'<meta http-equiv="Content-Security-Policy" content="{policy}">'
        park = park.replace('<meta charset="utf-8">', '<meta charset="utf-8">' + control, 1)
        with (target / "park-sample.html").open("xb") as stream:
            stream.write(park.encode("utf-8"))
    return path


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--out", type=Path, required=True)
    parser.add_argument("--with-park", action="store_true", help="Include the offline 3D class park")
    args = parser.parse_args()
    try:
        index = build(args.out, args.with_park)
    except (OSError, ValueError) as exc:
        parser.error(str(exc))
    print(f"Built {index}")
    if not args.with_park:
        print("Add --with-park to include park-sample.html.")
