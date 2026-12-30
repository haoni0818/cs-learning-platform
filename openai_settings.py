"""Server-side OpenAI defaults and credential lookup."""
import ctypes
import os
from pathlib import Path

DEFAULT_TEXT_MODEL = "gpt-6-luna"
DEFAULT_REALTIME_MODEL = "gpt-realtime-2.1-mini"

def _windows_secret(path):
    from ctypes import wintypes
    class Blob(ctypes.Structure):
        _fields_ = [("size", wintypes.DWORD), ("data", ctypes.c_void_p)]
    with path.open("rb") as f:
        raw = f.read(64 * 1024 + 1)
    if len(raw) > 64 * 1024:
        raise ValueError("Protected OpenAI credential file is oversize")
    source_buf = ctypes.create_string_buffer(raw)
    source = Blob(len(raw), ctypes.cast(source_buf, ctypes.c_void_p))
    output = Blob()
    if not ctypes.windll.crypt32.CryptUnprotectData(ctypes.byref(source), None, None, None,
                                                    None, 1, ctypes.byref(output)):
        raise ValueError("Cannot read protected OpenAI credential")
    try:
        return ctypes.string_at(output.data, output.size).decode("utf-8")
    finally:
        ctypes.memset(output.data, 0, output.size)
        ctypes.windll.kernel32.LocalFree(ctypes.c_void_p(output.data))

def api_key():
    value = os.environ.get("OPENAI_API_KEY", "").strip()
    if not value:
        path = os.environ.get("OPENAI_API_KEY_FILE")
        protected = os.environ.get("SCHOOL_OPENAI_DPAPI_FILE")
        try:
            if path:
                # Bounded read: a mispointed env var must not make every
                # session request swallow a huge file before the length
                # check below rejects it. Legit keys are <=1024 chars.
                with Path(path).open("rb") as f:
                    raw = f.read(64 * 1024 + 1)
                if len(raw) > 64 * 1024:
                    return None
                value = raw.decode("utf-8-sig").strip()
            elif protected and os.name == "nt":
                value = _windows_secret(Path(protected)).strip()
        except (OSError, ValueError):
            return None
    return value if 16 <= len(value) <= 1024 and value.isascii() and not any(c.isspace() for c in value) else None

