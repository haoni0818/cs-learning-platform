#!/usr/bin/env python3
"""Audit Tabler class usage and prune tabler.min.css to the used subset.

The school pages load the full Tabler v1.8.2 stylesheet (764,517 bytes) but
only use a few dozen of its ~4,300 classes. This script

1. scans every HTML/JS file under web/ for class names that Tabler defines
   (HTML class attributes, JS string literals that look like class lists,
   and JS selector literals), plus class selectors in the app's own CSS;
2. adds a small hand-reviewed keep list (MANUAL_KEEP) for state classes
   that component code conventionally toggles from JS;
3. prunes the original stylesheet at rule level: a selector survives when
   every class it *requires* is used (classes inside :not() are negated,
   and :is()/:where()/:has() need only one satisfiable alternative), or
   when it names no class at all (reboot/element/attribute rules). A
   selector requiring an unused class can never match markup the scan
   covers, so dropping it cannot change rendering. Kept selectors
   and declaration blocks are copied verbatim, so the result is a strict
   subset of the original rules. :root/theme variable blocks keep only
   custom properties referenced (transitively) by kept rules or by the
   app's own CSS, and @keyframes survive only when a kept rule or the
   app's own CSS references the animation name. Selectors that require a
   data-* attribute the app never sets (e.g. the data-vc calendar) or a
   class-attribute pattern no used class matches (e.g. [class^=bg-]) can
   likewise never match and are dropped; theme attributes are exempt as
   a safety margin.

Regenerate the committed subset from a pristine copy of the upstream file
(e.g. `git show <pre-subset-rev>:web/school-ui/tabler.min.css`):

    python3 scripts/audit_tabler_usage.py --source /tmp/tabler-full.css \
        --write-subset web/school-ui/tabler.min.css

Without --write-subset it only writes the usage report (docs/tabler-usage.md).
"""
import argparse
import gzip
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
WEB = ROOT / "web"
SUBSET = WEB / "school-ui" / "tabler.min.css"

# Hand-reviewed additions. A manual pass over every dynamic class site in
# web/ (template interpolation, string concatenation, classList, className,
# setAttribute('class', ...); there is no innerHTML anywhere) found that all
# generated names use app prefixes (cc-, dbf-, gp-, mn-, tf-, ti-, ...) or
# literals the scanner already sees, so no Tabler class is assembled at
# runtime today. These conventional JS-toggled state classes are kept
# anyway as a safety margin: they cost little and a missed state class
# would silently break a component's open/valid appearance.
MANUAL_KEEP = {
    "show": "conventional JS-toggled open state (dropdown/modal/collapse)",
    "active": "conventional JS-toggled selected state",
    "disabled": "conventional JS-toggled disabled state",
    "fade": "conventional JS-toggled transition state",
    "collapsing": "conventional JS-toggled collapse transition state",
    "collapsed": "conventional JS-toggled collapse trigger state",
    "was-validated": "form validation state class toggled from JS",
    "is-valid": "form validation state class toggled from JS",
    "is-invalid": "form validation state class toggled from JS",
    "valid-feedback": "form validation companion of is-valid/was-validated",
    "invalid-feedback": "form validation companion of is-invalid/was-validated",
    "hiding": "conventional JS-toggled collapse transition state",
    "theme-dark": "dark-theme scope class; keeps dark variants of used "
                  "components even though no toggle exists today",
    "form-check": "wrapper of the used form-check-input; defines its "
                  "spacing variables",
    "form-check-label": "label companion of the used form-check-input",
}

CLASS_RE = re.compile(r"\.(-?[_a-zA-Z][\w-]*)")
TOKEN_RE = re.compile(r"[A-Za-z][\w-]*")
STRING_RE = re.compile(r"'([^'\\\n]*)'|\"([^\"\\\n]*)\"|`([^`\\]*)`")
CLASS_LIST_RE = re.compile(r"[a-z0-9][\w-]*( [a-z0-9][\w-]*)*")
VAR_RE = re.compile(r"var\(\s*(--[\w-]+)")


def defined_classes(css):
    """Class names appearing in any selector of the stylesheet."""
    names = set()
    for prelude, body in parse_rules(css):
        stripped = re.sub(r"/\*.*?\*/", "", prelude, flags=re.S).strip()
        if stripped.startswith("@"):
            if body and not stripped.startswith("@keyframes"):
                names.update(defined_classes(body))
            continue
        names.update(selector_classes(stripped))
    return names


def selector_classes(selector):
    """Classes named by a selector, ignoring strings and attribute values."""
    selector = re.sub(r'"[^"]*"|\'[^\']*\'', "", selector)
    selector = re.sub(r"\[[^\]]*\]", "", selector)
    return set(CLASS_RE.findall(selector))


def scan_usage(defined, web=WEB):
    """Map each used Tabler class to the files/kinds of evidence for it.

    Deliberately over-approximate: a lowercase string literal that looks
    like a class list counts even when it is really a mode/role/state word
    (e.g. 'calendar', role 'alert'). Keeping a few dead components is
    cheap; dropping a live class is a visual regression.
    """
    used = {}

    def add(token, source):
        if token in defined:
            used.setdefault(token, set()).add(source)

    for path in sorted(web.rglob("*")):
        if not path.is_file() or path.suffix not in (".html", ".js"):
            continue
        rel = str(path.relative_to(web.parent))
        text = path.read_text("utf8", errors="ignore")
        for match in re.finditer(r'class="([^"]*)"', text):
            for token in match.group(1).split():
                add(token, rel + " (class attribute)")
        if path.suffix != ".js":
            continue
        for match in STRING_RE.finditer(text):
            literal = next(g for g in match.groups() if g is not None)
            literal = re.sub(r"\$\{[^}]*\}", " ", literal).strip()
            if CLASS_LIST_RE.fullmatch(literal):
                for token in literal.split():
                    add(token, rel + " (string literal)")
            elif literal[:1] in ".#[" or " ." in literal or ">" in literal:
                for token in CLASS_RE.findall(literal):
                    add(token, rel + " (selector literal)")
    # The app's own stylesheets override some Tabler classes; a class the
    # app styles must keep its Tabler base rule even if markup is dynamic.
    for path in sorted(web.rglob("*.css")):
        if path.name == "tabler.min.css":
            continue
        rel = str(path.relative_to(web.parent))
        text = re.sub(r"/\*.*?\*/", "", path.read_text("utf8", errors="ignore"),
                      flags=re.S)
        text = re.sub(r'"[^"]*"|\'[^\']*\'', "", text)
        for selector in re.findall(r"([^{}]+)\{", text):
            for token in selector_classes(selector):
                add(token, rel + " (own CSS selector)")
    return used


def own_references(web=WEB):
    """Custom properties and animation names the app itself references."""
    variables, animations = set(), set()
    for path in sorted(web.rglob("*")):
        if not path.is_file() or path.suffix not in (".css", ".html", ".js"):
            continue
        if path.name == "tabler.min.css":
            continue
        text = path.read_text("utf8", errors="ignore")
        variables.update(VAR_RE.findall(text))
        if path.suffix == ".css":
            for value in re.findall(r"animation(?:-name)?:([^;}]+)", text):
                animations.update(TOKEN_RE.findall(value))
    return variables, animations


def parse_rules(css):
    """Yield (prelude, body) for top-level rules; body None for statements.

    Preludes and bodies are verbatim slices (comments included), so kept
    rules can be re-emitted byte-for-byte.
    """
    i, n = 0, len(css)
    while i < n:
        start, parens, quote, escaped = i, 0, None, False
        while i < n:
            ch = css[i]
            if quote:
                if escaped:
                    escaped = False
                elif ch == "\\":
                    escaped = True
                elif ch == quote:
                    quote = None
                i += 1
                continue
            if ch in "\"'":
                quote = ch
            elif css.startswith("/*", i):
                end = css.find("*/", i + 2)
                i = n if end < 0 else end + 2
                continue
            elif ch == "(":
                parens += 1
            elif ch == ")":
                parens -= 1
            elif parens == 0 and ch in "{;":
                break
            i += 1
        prelude = css[start:i]
        if i >= n:
            if prelude.strip():
                yield prelude, None
            return
        if css[i] == ";":
            yield prelude + ";", None
            i += 1
            continue
        j, depth, quote, escaped = i + 1, 1, None, False
        while j < n and depth:
            ch = css[j]
            if quote:
                if escaped:
                    escaped = False
                elif ch == "\\":
                    escaped = True
                elif ch == quote:
                    quote = None
            elif ch in "\"'":
                quote = ch
            elif css.startswith("/*", j):
                end = css.find("*/", j + 2)
                j = n if end < 0 else end + 2
                continue
            elif ch == "{":
                depth += 1
            elif ch == "}":
                depth -= 1
            j += 1
        yield prelude, css[i + 1:j - 1]
        i = j


def split_top(text, separator=","):
    """Split on a separator that is not inside (), [] or a string."""
    parts, depth, quote, escaped, current = [], 0, None, False, ""
    for ch in text:
        if quote:
            current += ch
            if escaped:
                escaped = False
            elif ch == "\\":
                escaped = True
            elif ch == quote:
                quote = None
            continue
        if ch in "\"'":
            quote = ch
        elif ch in "([":
            depth += 1
        elif ch in ")]":
            depth -= 1
        elif ch == separator and depth == 0:
            parts.append(current)
            current = ""
            continue
        current += ch
    if current:
        parts.append(current)
    return parts


def _is_variable_scope(selector):
    """True for :root / theme blocks that only define custom properties."""
    return (not selector_classes(selector)
            and (":root" in selector or "data-theme" in selector))


THEME_ATTRIBUTES = {"data-bs-theme", "data-theme", "data-bs-navbar-theme"}


def present_data_attributes(web=WEB):
    """data-* attributes the app sets in markup, literals or dataset."""
    present = set()
    for path in sorted(web.rglob("*")):
        if not path.is_file() or path.suffix not in (".html", ".js"):
            continue
        text = path.read_text("utf8", errors="ignore")
        present.update(re.findall(r"data-[a-z0-9-]+", text))
        for prop in re.findall(r"\.dataset\.([A-Za-z]+)", text):
            present.add("data-" + re.sub(r"(?<!^)(?=[A-Z])", "-", prop).lower())
    return present


_FUNCTIONAL = ("not", "is", "where", "has")


def _functional_groups(selector):
    """Top-level :not()/:is()/:where()/:has() groups as (name, inner, span).

    Balanced-parenthesis scan, so nested groups stay one group; a regex
    strip of :not(...) cannot see through nesting.
    """
    groups, i, n = [], 0, len(selector)
    while i < n:
        match = re.match(r":(not|is|where|has)\(", selector[i:])
        if not match:
            i += 1
            continue
        depth, j, quote = 1, i + match.end(), None
        while j < n and depth:
            ch = selector[j]
            if quote:
                if ch == quote:
                    quote = None
            elif ch in "\"'":
                quote = ch
            elif ch == "(":
                depth += 1
            elif ch == ")":
                depth -= 1
            j += 1
        groups.append((match.group(1), selector[i + match.end():j - 1],
                       (i, j)))
        i = j
    return groups


def _keep_selector(selector, used, present_attributes):
    # Classes/attributes named *outside* functional pseudo-classes are
    # required for a match. Inside them the logic differs:
    #   :not(...)  negation -- an unused class there makes matching
    #              easier, never impossible (.btn:not(.btn-lg) must keep
    #              even when btn-lg is unused);
    #   :is()/:where()/:has(...)  alternatives -- one satisfiable
    #              alternative is enough (.btn:is(.btn-primary,.btn-lg)
    #              matches via btn-primary alone).
    # Requiring every named class to be used (the old rule) pruned live
    # rules of both shapes.
    groups = _functional_groups(selector)
    outside, last = [], 0
    for _name, _inner, (start, end) in groups:
        outside.append(selector[last:start])
        last = end
    outside.append(selector[last:])
    required = "".join(outside)
    # A required data-* attribute the app never sets means the selector
    # can never match, e.g. the data-vc calendar.
    for attribute in re.findall(r"\[(data-[a-z0-9-]+)", required):
        if (attribute not in present_attributes
                and attribute not in THEME_ATTRIBUTES):
            return False
    # Class-attribute patterns must match some used class: [class^=bg-]
    # is dead when no bg-* class is used, however the rest reads.
    for operator, value in re.findall(
            r'\[class([*^$|~]?)=\"?([^\]\"]*)\"?\]', required):
        pattern = value.strip()
        if operator in ("^", "*") and not any(
                name.startswith(pattern) for name in used):
            return False
        if operator == "~" and pattern not in used:
            return False
    if not selector_classes(required) <= used:
        return False
    for name, inner, _span in groups:
        if name == "not":
            continue
        if not any(_keep_selector(alt, used, present_attributes)
                   for alt in split_top(inner)):
            return False
    return True


def _prune_rules(css, used, present_attributes, stats):
    """First pass: keep/drop selectors; variable blocks kept whole for now.

    Returns a list of (kind, prelude, body) where kind is 'statement',
    'style', 'variables', 'group' (body already pruned), 'keyframes' or
    'property'. Keyframes/property/variable filtering needs the kept set,
    so it happens in prune().
    """
    kept = []
    for prelude, body in parse_rules(css):
        # Comments ride along in the prelude (the MIT license header sits
        # directly before :root); analyse selectors without them, but keep
        # the license comment itself as a statement.
        comments = re.findall(r"/\*.*?\*/", prelude, flags=re.S)
        stripped = re.sub(r"/\*.*?\*/", "", prelude, flags=re.S).strip()
        for comment in comments:
            if "Copyright" in comment:
                kept.append(("statement", comment, None))
        prelude = stripped
        if body is None:
            kept.append(("statement", prelude, None))
            continue
        if stripped.startswith(("@media", "@supports", "@layer",
                                "@container", "@starting-style")):
            inner = _prune_rules(body, used, present_attributes, stats)
            if inner:
                kept.append(("group", prelude, inner))
            continue
        if stripped.startswith("@keyframes"):
            kept.append(("keyframes", prelude, body))
            continue
        if stripped.startswith("@property"):
            kept.append(("property", prelude, body))
            continue
        selectors = split_top(prelude)
        surviving = [s for s in selectors
                     if _keep_selector(s, used, present_attributes)]
        stats["selectors_total"] += len(selectors)
        stats["selectors_kept"] += len(surviving)
        if not surviving:
            stats["rules_dropped"] += 1
            continue
        kind = ("variables" if all(_is_variable_scope(s) for s in surviving)
                else "style")
        kept.append((kind, ",".join(surviving), body))
    return kept


def _render(nodes):
    out = []
    for kind, prelude, body in nodes:
        if kind == "statement":
            out.append(prelude)
        elif kind == "group":
            out.append(prelude + "{" + _render(body) + "}")
        else:
            out.append(prelude + "{" + body + "}")
    return "".join(out)


def _walk(nodes):
    for node in nodes:
        yield node
        if node[0] == "group":
            yield from _walk(node[2])


def prune(css, used, own_variables=(), own_animations=(),
          present_attributes=()):
    """Return (subset_css, stats): verbatim subset of the original rules."""
    stats = {"selectors_total": 0, "selectors_kept": 0, "rules_dropped": 0}
    nodes = _prune_rules(css, used, set(present_attributes), stats)

    # Custom properties referenced by kept rules (outside variable blocks,
    # whose declarations are the definitions being filtered) or by the app.
    referenced = set(own_variables)
    for kind, _prelude, body in _walk(nodes):
        if kind in ("style", "keyframes", "property"):
            referenced.update(VAR_RE.findall(body))
    definitions = {}
    for kind, _prelude, body in _walk(nodes):
        if kind == "variables":
            for declaration in split_top(body, ";"):
                name, _, value = declaration.partition(":")
                if name.strip().startswith("--"):
                    definitions.setdefault(name.strip(), []).append(value)
    queue = list(referenced)
    while queue:  # transitive references through variable values
        for value in definitions.get(queue.pop(), []):
            for name in VAR_RE.findall(value):
                if name not in referenced:
                    referenced.add(name)
                    queue.append(name)

    # Animation names referenced by kept rules or the app's own CSS. A
    # var() in an animation value hides the name, so keep every keyframe.
    animations = set(own_animations)
    keep_all_keyframes = False
    for kind, _prelude, body in _walk(nodes):
        if kind != "style":
            continue
        for value in re.findall(r"animation(?:-name)?:([^;]+)", body):
            if "var(" in value:
                keep_all_keyframes = True
            animations.update(TOKEN_RE.findall(value))

    def finalize(nodes):
        out = []
        for kind, prelude, body in nodes:
            if kind == "group":
                inner = finalize(body)
                if inner:
                    out.append((kind, prelude, inner))
            elif kind == "variables":
                declarations = []
                for declaration in split_top(body, ";"):
                    name = declaration.partition(":")[0].strip()
                    if name in referenced or (
                            kind == "variables"
                            and not name.startswith("--")):
                        declarations.append(declaration)
                stats["variables_kept"] = stats.get("variables_kept", 0) + sum(
                    1 for d in declarations
                    if d.partition(":")[0].strip().startswith("--"))
                if declarations:
                    out.append((kind, prelude, ";".join(declarations)))
            elif kind == "keyframes":
                name = prelude.split()[-1].strip()
                if keep_all_keyframes or name in animations:
                    stats["keyframes_kept"] = stats.get("keyframes_kept", 0) + 1
                    out.append((kind, prelude, body))
            elif kind == "property":
                name = prelude.split()[-1].strip()
                if name in referenced:
                    out.append((kind, prelude, body))
            else:
                out.append((kind, prelude, body))
        return out

    subset = _render(finalize(nodes))
    stats["variables_referenced"] = len(referenced)
    return subset, stats


def report(used, defined, source_bytes, subset_bytes):
    lines = [
        "# Tabler usage audit",
        "",
        "Generated by `scripts/audit_tabler_usage.py`; do not edit by hand.",
        "The school pages use the classes below out of "
        f"{len(defined)} classes defined by Tabler v1.8.2. Evidence is "
        "deliberately over-approximate (a lowercase string literal that "
        "looks like a class list counts), so a few entries are mode/role "
        "words rather than real classes; keeping their rules is cheaper "
        "than risking a dropped live class.",
        "",
        f"- Full stylesheet: {source_bytes:,} bytes",
        f"- Pruned subset: {subset_bytes:,} bytes",
        "",
        "## Classes found by scanning web/ HTML, JS and own CSS",
        "",
    ]
    for name in sorted(used):
        sources = "; ".join(sorted(used[name])[:4])
        extra = len(used[name]) - 4
        if extra > 0:
            sources += f"; +{extra} more"
        lines.append(f"- `{name}` — {sources}")
    lines += ["", "## Hand-reviewed keep list (dynamic-class safety margin)", ""]
    for name, reason in sorted(MANUAL_KEEP.items()):
        lines.append(f"- `{name}` — {reason}")
    lines += [
        "",
        "Dynamic class generation was reviewed by hand: template "
        "interpolation, string concatenation, classList, className and "
        "setAttribute('class', ...) sites in web/ only ever assemble "
        "app-prefixed names (cc-, dbf-, gp-, mn-, tf-, ti-, ...) or "
        "literals the scanner already sees. There is no innerHTML in web/.",
        "",
    ]
    return "\n".join(lines)


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source", type=Path, default=SUBSET,
                        help="pristine full Tabler stylesheet to prune")
    parser.add_argument("--write-subset", type=Path,
                        help="write the pruned stylesheet to this path")
    parser.add_argument("--report", type=Path,
                        default=ROOT / "docs" / "tabler-usage.md")
    args = parser.parse_args(argv)

    css = args.source.read_text("utf8")
    defined = defined_classes(css)
    used = scan_usage(defined)
    keep = set(used) | set(MANUAL_KEEP)
    own_variables, own_animations = own_references()
    subset, stats = prune(css, keep, own_variables, own_animations,
                          present_data_attributes())

    args.report.write_text(report(used, defined, len(css.encode()),
                                  len(subset.encode())), "utf8")
    print(f"defined classes: {len(defined)}")
    print(f"used classes: {len(used)} scanned + "
          f"{len(set(MANUAL_KEEP) - set(used))} manual = {len(keep)} kept")
    print(f"selectors kept: {stats['selectors_kept']}/"
          f"{stats['selectors_total']}, rules dropped: {stats['rules_dropped']}")
    print(f"variables referenced: {stats['variables_referenced']}, "
          f"definitions kept: {stats.get('variables_kept', 0)}, "
          f"keyframes kept: {stats.get('keyframes_kept', 0)}")
    print(f"subset: {len(subset.encode()):,} bytes "
          f"(gzip {len(gzip.compress(subset.encode(), 9)):,}) "
          f"from {len(css.encode()):,} bytes "
          f"(gzip {len(gzip.compress(css.encode(), 9)):,})")
    print(f"report: {args.report}")
    if args.write_subset:
        args.write_subset.write_text(subset, "utf8")
        print(f"subset written: {args.write_subset}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
