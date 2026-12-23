"""One practice attempt in a disposable, network-isolated browser worker."""
import ast
import builtins
import json


# This restricts lesson features and gives friendly errors. The boundary is
# the opaque iframe and its fresh worker, not a claim of sandboxing via AST.
NAMES = """
__build_class__ object super property staticmethod classmethod
abs all any bool chr dict enumerate filter float int isinstance issubclass
len list map max min ord pow range reversed round set slice sorted str sum
tuple zip Exception ValueError TypeError IndexError KeyError AssertionError
NotImplementedError RuntimeError
""".split()
ALLOWED = {name: getattr(builtins, name) for name in NAMES}


def error(exc):
    line = getattr(exc, 'lineno', None)
    tb = exc.__traceback__
    while tb:
        if tb.tb_frame.f_code.co_filename == "solution.py":
            line = tb.tb_lineno
        tb = tb.tb_next
    message = exc.msg if isinstance(exc, SyntaxError) else str(exc)
    return dict(line=line, message=(type(exc).__name__ + (": " + message if message else ""))[:320])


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
        return error(exc)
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
            return {**error(exc), "output": output}
        if test:
            try:
                # Only the published checks need these inspection functions.
                exec(compile(test, "checks.py", "exec"), dict(env, getattr=getattr, hasattr=hasattr, type=type, vars=vars))
                rows.append(dict(ok=True))
            except BaseException as exc:
                rows.append(dict(ok=False, **error(exc)))
    return dict(output=output, rows=rows)


json.dumps(check(json.loads(_payload)))
