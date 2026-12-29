"""One practice attempt in a disposable, network-isolated browser worker."""
import ast
import builtins
import json
import re


# This restricts lesson features and gives friendly errors. The boundary is
# the opaque iframe and its fresh worker, not a claim of sandboxing via AST.
NAMES = """
__build_class__ object super property staticmethod classmethod
abs all any bool chr dict enumerate filter float int isinstance issubclass type
len list map max min ord pow range reversed round set slice sorted str sum
tuple zip Exception ValueError TypeError IndexError KeyError AssertionError
NotImplementedError RuntimeError
""".split()
ALLOWED = {name: getattr(builtins, name) for name in NAMES}


def plain(text):
    """Keep a source excerpt on one line, without markup or control codes."""
    text = "".join(ch if ch.isprintable() else " " for ch in text)
    return re.sub(r"<(?=[!/?a-zA-Z][^<>]*>)", r"\\x3c", text)


def excerpt(text, offset=None):
    # SyntaxError.offset is one-based in the original (indented) line.
    expanded = text.expandtabs()
    line = expanded.lstrip()
    col = 0
    if offset is not None:
        pos = len(text[:max(0, offset - 1)].expandtabs())
        col = max(0, min(len(line), pos - (len(expanded) - len(line))))
    start = max(0, col - 110)
    prefix = "…" if start else ""
    snippet = line[start:start + 150]
    row = "    " + prefix + plain(snippet)[:160] + ("…" if len(line) > start + 150 else "")
    if offset is not None:
        caret = len(prefix) + len(plain(snippet[:col - start])[:160])
        row += "\n    " + " " * caret + "^"
    return row


def error(exc, source):
    """Format only solution.py frames using this attempt's source.

    Do not inspect locals, read files, format chained exceptions or invoke a
    learner's __str__ or __repr__ while reporting an error.
    """
    kind = type(exc)
    name = type.__getattribute__(kind, "__name__")
    syntax = kind in (SyntaxError, IndentationError, TabError)
    detail = ""
    if syntax:
        detail = exc.msg
    elif vars(builtins).get(name) is kind:
        args = BaseException.args.__get__(exc)
        if len(args) <= 4 and all(type(a) in (str, int, bool, float, type(None)) for a in args):
            try:
                detail = str(exc)
            except BaseException:
                pass
    message = plain((name + (": " + detail if detail else ""))[:320])[:320]
    result = dict(line=None, message=message)
    lines = source.replace("\r\n", "\n").replace("\r", "\n").split("\n")
    if syntax and exc.filename == "solution.py" and exc.lineno and 1 <= exc.lineno <= len(lines):
        result["line"] = exc.lineno
        trace = [f'  File "solution.py", line {exc.lineno}', excerpt(lines[exc.lineno - 1], exc.offset or 1)]
    else:
        frames, omitted = [], False
        tb = BaseException.__traceback__.__get__(exc)
        while tb:
            code, n = tb.tb_frame.f_code, tb.tb_lineno
            if code.co_filename == "solution.py" and n and 1 <= n <= len(lines):
                if len(frames) == 5:
                    frames.pop(0)
                    omitted = True
                frames.append((n, code.co_name[:56]))
            tb = tb.tb_next
        if not frames:
            return result  # A task assertion is not an exception in the student's code.
        result["line"] = frames[-1][0]
        # An exception can contain an evaluated local value or a checker's
        # argument. Keep explicit literal explanations, never echo such values.
        failed = lines[result["line"] - 1]
        if detail and detail not in failed and (
            kind in (KeyError, ValueError, AssertionError) or re.search(r"\braise\b", failed)
        ):
            result["message"] = name[:320]
        trace = ["Traceback (most recent call last):"]
        if omitted:
            trace.append("  … earlier calls omitted …")
        for n, function in frames:
            trace.extend([f'  File "solution.py", line {n}, in {function}', excerpt(lines[n - 1])])
    trace.append(result["message"])
    result["trace"] = "\n".join(trace)[:1800]
    return result


def bounded(text):
    return text if len(text) <= 96 else text[:95] + "…"


def display(value, names, depth=0):
    """Format plain values only. Never invoke a learner's repr or iterator."""
    kind = type(value)
    if value is None or kind is bool or kind is float:
        return repr(value)
    if kind is int:
        return repr(value) if value.bit_length() <= 300 else "An integer over 90 digits"
    if kind is str:
        return bounded(repr(value[:96]))
    if kind is list or kind is tuple:
        if depth >= 2:
            return "…"
        entries = [display(v, names, depth + 1) for v in value[:5]]
        if len(value) > 5:
            entries.append("…")
        body = ", ".join(entries)
        if kind is tuple:
            return bounded("(" + body + ("," if len(value) == 1 else "") + ")")
        return bounded("[" + body + "]")
    # Identity checks refer to objects named by the published example.
    for name, obj in names.items():
        if obj is value:
            return name
        if type(obj) is list:
            for i, item in enumerate(obj[:8]):
                if item is value:
                    return f"{name}[{i}]"
    return "A different object"


def definition(body, kind, name):
    matches = [item for item in body if isinstance(item, kind) and item.name == name]
    if len(matches) == 1 and not matches[0].decorator_list:
        return matches[0]


def call_site(expr, bindings, source):
    """Link a direct call to its declaration, without inferring a faulty line."""
    def resolve(node):
        return bindings.get(node.id, node) if isinstance(node, ast.Name) else node

    call = resolve(expr)
    if not isinstance(call, ast.Call):
        return ast.unparse(expr), None
    label = ast.unparse(call)
    func = call.func
    if isinstance(func, ast.Attribute):
        obj, method = resolve(func.value), func.attr
    elif (isinstance(func, ast.Name) and func.id == "issubclass" and call.args
          and isinstance(call.args[0], ast.Name)):
        cls = definition(source.body, ast.ClassDef, call.args[0].id)
        return label, cls and cls.lineno
    elif isinstance(func, ast.Name) and func.id == "getattr" and len(call.args) >= 2:
        obj, method = resolve(call.args[0]), "__init__"
        private = call.args[1]
        if isinstance(private, ast.Constant) and isinstance(private.value, str) and "__" in private.value:
            owner, field = private.value.split("__", 1)
            label = owner.lstrip("_") + " · self.__" + field
    else:
        fn = definition(source.body, ast.FunctionDef, func.id) if isinstance(func, ast.Name) else None
        return label, fn and fn.lineno
    if isinstance(obj, ast.Call) and isinstance(obj.func, ast.Name):
        cls = definition(source.body, ast.ClassDef, obj.func.id)
        fn = cls and definition(cls.body, ast.FunctionDef, method)
        return label, fn and fn.lineno
    return label, None


def instrument(test):
    """Save the compared operand as it is evaluated, only in the check scope.

    For example, assert log.set_page(0) is True becomes
    assert (_checked_0 := log.set_page(0)) is True. Short-circuiting and the
    original comparison are preserved, even for methods that change state.
    """
    tree = ast.parse(test, "checks.py")
    bindings, probes = {}, []
    for step in tree.body:
        if isinstance(step, ast.Assign) and len(step.targets) == 1 and isinstance(step.targets[0], ast.Name):
            bindings[step.targets[0].id] = step.value
        if not isinstance(step, ast.Assert):
            continue
        expr = step.test
        parts = expr.values if isinstance(expr, ast.BoolOp) and isinstance(expr.op, ast.And) else [expr]
        checks = []
        for i, term in enumerate(parts):
            if isinstance(term, ast.Compare) and len(term.ops) == 1 and isinstance(term.ops[0], (ast.Eq, ast.Is)):
                checks.append((term, "left", term.left, term.comparators[0]))
            elif (isinstance(term, ast.Call) and isinstance(term.func, ast.Name)
                  and term.func.id == "isinstance" and len(term.args) == 2):
                # A guard can short-circuit before year == 1984. The operand
                # and the literal goal are already present in this assertion.
                following = parts[i + 1] if i + 1 < len(parts) else None
                if not (isinstance(following, ast.Compare) and isinstance(following.ops[0], ast.Eq)
                        and isinstance(term.args[0], ast.Name) and isinstance(following.left, ast.Name)
                        and term.args[0].id == following.left.id and isinstance(following.comparators[0], ast.Constant)):
                    break
                checks.append((term.args, 0, term.args[0], following.comparators[0]))
            elif (term is expr and isinstance(term, ast.Call) and isinstance(term.func, ast.Name)
                  and term.func.id == "issubclass"):
                checks.append((step, "test", term, ast.Constant(True)))
            else:
                break
        else:
            # Leave unsupported assertions alone. A successful first operand
            # must never be shown as evidence for a later failing condition.
            for parent, key, operand, expected in checks:
                name = "_checked_" + str(len(probes))
                probes.append((step.lineno, name, operand, ast.unparse(expected), bindings.copy()))
                watch = ast.copy_location(ast.NamedExpr(ast.Name(name, ast.Store()), operand), operand)
                if isinstance(parent, list):
                    parent[key] = watch
                else:
                    setattr(parent, key, watch)
    return compile(ast.fix_missing_locations(tree), "checks.py", "exec", optimize=0), probes


def setup_before(test, lineno, operand):
    """Copy only published setup expressions. Never read runtime bindings."""
    lines = []
    for step in ast.parse(test).body:
        if step.lineno >= lineno:
            break
        if isinstance(step, ast.Assign) and len(step.targets) == 1 and isinstance(step.targets[0], ast.Name):
            # A temporary such as year = book.get_year() is already expanded
            # to book.get_year() in the call label.
            if (isinstance(operand, ast.Name) and operand.id == step.targets[0].id
                    and isinstance(step.value, ast.Call)):
                continue
        elif isinstance(step, ast.Assert):
            # Include earlier calls even if they look like getters. A first
            # read may cache a value that a later update fails to invalidate.
            if not isinstance(step.test, ast.Compare) or not isinstance(step.test.left, ast.Call):
                continue
            step = step.test.left
        elif not (isinstance(step, ast.Expr) and isinstance(step.value, ast.Call)):
            return None
        lines.append(ast.unparse(step))
    text = "\n".join(lines)
    return text if text and len(lines) <= 8 and len(text) <= 320 else None


def explain(row, exc, probes, scope, source, test):
    if type(exc) is not AssertionError:
        return
    tb = exc.__traceback__
    while tb.tb_next:
        tb = tb.tb_next
    if tb.tb_frame.f_code.co_filename != "checks.py":
        return
    for lineno, name, operand, expected, bindings in reversed(probes):
        if lineno == tb.tb_lineno and name in scope:
            call, row["line"] = call_site(operand, bindings, source)
            names = {key: scope[key] for key in bindings if key in scope}
            row["evidence"] = dict(call=bounded(call), expected=bounded(expected),
                                   actual=display(scope[name], names))
            setup = setup_before(test, lineno, operand)
            if setup:
                row["evidence"]["setup"] = setup
            return


def check(job):
    raw = job["source"]
    if not raw.strip() or len(raw) > 24000:
        return dict(message="Enter between 1 and 24,000 characters.")
    try:
        tree = ast.parse(raw, "solution.py")
        for node in ast.walk(tree):
            if isinstance(node, (ast.Import, ast.ImportFrom)):
                return dict(line=node.lineno, message="Use built-in Python for this exercise. Imports are unavailable.")
            if isinstance(node, ast.Name) and node.id in {"open", "input", "eval", "exec", "compile", "breakpoint", "__import__", "__builtins__"}:
                return dict(line=node.lineno, message=f"{node.id} is unavailable. Use the parameters supplied by the task.")
            if isinstance(node, ast.Attribute) and node.attr.startswith("__") and node.attr.endswith("__") and node.attr not in {"__init__", "__str__", "__repr__", "__len__"}:
                return dict(line=node.lineno, message="Use the public methods and private fields described in the task.")
        program = compile(tree, "solution.py", "exec")
    except BaseException as exc:
        return error(exc, raw)
    output = ""

    def emit(*args, sep=" ", end="\n", **kwargs):
        nonlocal output
        if len(output) < 2000:
            output += (sep.join(map(str, args)) + end)[:2000-len(output)]

    rows = []
    for i, test in enumerate(job["tests"] or [None]):
        # New class definitions and globals for each independent check.
        env = dict(__name__="__main__", __builtins__=dict(ALLOWED, print=emit if not i else lambda *a, **kw: None))
        try:
            exec(program, env)
        except BaseException as exc:
            return {**error(exc, raw), "output": output}
        if test:
            probes = []
            scope = dict(env, getattr=getattr, hasattr=hasattr, type=type, vars=vars)
            try:
                # Only the published checks need these inspection functions.
                checks, probes = instrument(test)
                for _, name, *_ in probes:
                    scope.pop(name, None)
                exec(checks, scope)
                rows.append(dict(ok=True))
            except BaseException as exc:
                row = dict(ok=False, **error(exc, raw))
                explain(row, exc, probes, scope, tree, test)
                rows.append(row)
    return dict(output=output, rows=rows)


json.dumps(check(json.loads(_payload)))
