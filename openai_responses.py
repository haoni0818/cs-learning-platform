"""Bounded text-only OpenAI Responses transport shared by tutor, grader and evaluations."""
from __future__ import annotations

import asyncio
import base64
from datetime import datetime, timezone
from email.utils import parsedate_to_datetime
import json
import math
import os
import re
import unicodedata

import httpx

from openai_settings import DEFAULT_TEXT_MODEL


URL = "https://api.openai.com/v1/responses"
REQUEST_BYTES = 65536
RESPONSE_BYTES = 131072
ASTRA_MODEL = "gpt-6.3-astra"


class ProviderError(Exception):
    def __init__(self, code, *, status=None, retry_after=None):
        super().__init__(code)
        self.code = code
        self.status = status
        self.retry_after = retry_after
        self.retryable = code in {"rate_limited", "unavailable"}
        self.ambiguous = code == "unavailable"


class SensitiveText(ValueError):
    def __init__(self):
        super().__init__("Remove identifying or contact details before sharing this text")


# A local screening layer for common identifiers, in addition to a user's explicit
# de-identification acknowledgement and the school's per-learner authorization.
IDENTIFIERS = re.compile(
    r"[\w.+-]+\s*@\s*[\w.-]+\.[a-z]{2,}|(?:https?://|www\.)|"
    r"(?<!\d)(?:\+?86[ -]?)?1[3-9](?:[ -]?\d){9}(?!\d)|"
    r"(?<!\d)(?:\+\d{1,3}[- ().]*)?\(?\d{3}\)?[- .]\d{3}[- .]\d{4}(?!\d)|"
    r"(?<!\d)[1-9]\d{16}[\dX](?!\w)|"
    r"\b[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}\b|"
    r"\b\d{3}-\d{2}-\d{4}\b|"
    r"\b(?:my (?:full )?name is|my name['’]s|i am named|i['’]m named|i live at|"
    r"my (?:phone number|home address|school is))\b|"
    r"\b(?:student[ _-]?(?:id|number)|full name|student name|home address|"
    r"phone number)\s*[:=#]\s*\S|"
    r"\b(?i:i am|i['’]m)\s+(?-i:[A-Z][a-z]+\s+[A-Z][a-z]+)\b|"
    r"(?:我叫|我的(?:姓名|名字|手机号|电话号码|地址|学号|学校)是|学号\s*[:：=]|"
    r"身份证(?:号|号码)?\s*[:：=]|家庭住址\s*[:：=]|微信号\s*[:：=])|"
    r"(?<!\w)sk-[\w-]{12,}|-----BEGIN [A-Z ]*PRIVATE KEY-----", re.I
)


def screen_local_names(value, names):
    """Keep the desktop class directory entirely inside the API process."""
    if not names:
        return
    def compact(s):
        return "".join(unicodedata.normalize("NFKC", s).casefold().split())
    text = compact(value)
    if any(compact(name) in text for name in names if name.strip()):
        raise SensitiveText()


def ensure_deidentified(value):
    if not isinstance(value, str):
        raise SensitiveText()
    norm = unicodedata.normalize("NFKC", value)
    if any(unicodedata.category(c) in ("Cf","Cs") or (ord(c) < 32 and c not in "\r\n\t") for c in norm):
        raise SensitiveText()
    if IDENTIFIERS.search(norm):
        raise SensitiveText()
    return value


def text_model():
    model = os.getenv("OPENAI_TEXT_MODEL", "").strip() or DEFAULT_TEXT_MODEL
    if not re.fullmatch(r"[a-zA-Z0-9][a-zA-Z0-9._:-]{0,127}", model):
        raise ProviderError("unconfigured")
    return model


def _check_grading_images(payload, content):
    # Only the server's structured grader may attach bounded inline exam crops.
    if (payload.get("text", {}).get("format", {}).get("name") not in ("practice_marks_v2", "practice_recheck_v1")
            or len(payload["input"]) != 1 or not 2 <= len(content) <= 17):
        raise ProviderError("invalid_request")
    first, *figures = content
    try:
        text_bytes = len(first["text"].encode()) if isinstance(first, dict) and isinstance(first.get("text"),str) else None
    except UnicodeError:
        raise ProviderError("invalid_request") from None
    if (not isinstance(first, dict) or set(first) != {"type","text"} or first["type"] != "input_text"
            or text_bytes is None or text_bytes > REQUEST_BYTES):
        raise ProviderError("invalid_request")
    for figure in figures:
        if not isinstance(figure, dict) or set(figure) != {"type","image_url"} or figure["type"] != "input_image":
            raise ProviderError("invalid_request")
        uri = figure["image_url"]
        if not isinstance(uri,str) or len(uri)>2100000:
            raise ProviderError("invalid_request")
        prefix, _, data = uri.partition(",")
        magic = {"data:image/jpeg;base64":b"\xff\xd8\xff", "data:image/png;base64":b"\x89PNG\r\n\x1a\n"}.get(prefix)
        try:
            if not magic or not base64.b64decode(data,validate=True).startswith(magic):
                raise ValueError()
        except ValueError:
            raise ProviderError("invalid_request") from None


def _teacher_astra(payload):
    """Only the two local examiner formats opt in to a larger reasoning budget."""
    if (payload["model"] != ASTRA_MODEL or payload.get("reasoning") != {"effort": "medium"}
            or payload["max_output_tokens"] < 3000 or len(payload["input"]) != 1
            or payload["input"][0]["role"] != "user"):
        return False
    fmt = payload.get("text", {}).get("format", {})
    schema = fmt.get("schema")
    properties = schema.get("properties") if isinstance(schema, dict) else None
    if not isinstance(properties, dict) or not isinstance(properties.get("decisions"), dict):
        return False
    if fmt.get("name") == "class_mark_points":
        return (set(properties) == {"decisions", "comment"}
                and properties["decisions"].get("type") == "object")
    # The shared practice grader also uses practice_marks_v2, but its schema has
    # a total and a list of mark points instead of independent part decisions.
    return (fmt.get("name") == "practice_marks_v2"
            and set(properties) == {"decisions", "study_tip", "student_feedback"}
            and properties["decisions"].get("type") == "array")


def validate_payload(payload):
    fields = {"model", "input", "instructions", "store", "max_output_tokens", "text"}
    if not isinstance(payload, dict) or set(payload) - fields - {"reasoning"} or payload.get("store") is not False:
        raise ProviderError("invalid_request")
    if not isinstance(payload.get("model"), str) or not payload["model"].strip():
        raise ProviderError("invalid_request")
    messages = payload.get("input")
    if not isinstance(messages, list) or not messages or len(messages) > 32:
        raise ProviderError("invalid_request")
    has_images = False
    for msg in messages:
        if (not isinstance(msg, dict) or set(msg) != {"role", "content"}
                or msg["role"] not in ("user", "assistant")):
            raise ProviderError("invalid_request")
        if isinstance(msg["content"],list) and msg["role"]=="user":
            has_images = True
        elif not isinstance(msg["content"],str):
            raise ProviderError("invalid_request")
    limit = payload.get("max_output_tokens")
    if type(limit) is not int or not 16 <= limit <= 4096 or not isinstance(payload.get("instructions"), str):
        raise ProviderError("invalid_request")
    if "text" in payload:
        text = payload["text"]
        if not isinstance(text, dict) or set(text) != {"format"} or not isinstance(text["format"],dict):
            raise ProviderError("invalid_request")
        if text["format"].get("type") != "json_schema" or text["format"].get("strict") is not True:
            raise ProviderError("invalid_request")
    if "reasoning" in payload and not _teacher_astra(payload):
        raise ProviderError("invalid_request")
    # Only structured grading requests include a schema in the text field.
    if payload["model"] == "gpt-6-luna":
        effort = "low" if "text" in payload else "none"
        payload = {**payload, "reasoning": {"effort": effort}}
    elif payload["model"] == "gpt-6.2-sol":
        payload = {**payload, "reasoning": {"effort": "low"}}
    if has_images:
        _check_grading_images(payload,messages[0]["content"])
    try:
        size = len(json.dumps(payload, ensure_ascii=False, allow_nan=False).encode("utf8"))
    except (ValueError, TypeError, UnicodeError, RecursionError):
        raise ProviderError("invalid_request") from None
    if size > (12582912 if has_images else REQUEST_BYTES):
        raise ProviderError("invalid_request")
    return payload


def _retry_after(value):
    try:
        number = float(value)
        return min(number, 86400.0) if math.isfinite(number) and number >= 0 else None
    except (ValueError, TypeError):
        try:
            when = parsedate_to_datetime(value)
            return min(86400.0,max(0.0,(when-datetime.now(timezone.utc)).total_seconds()))
        except (ValueError,TypeError,OverflowError):
            return None


async def post_response(client, payload, *, key=None):
    payload = validate_payload(payload)
    if key is None:
        from openai_settings import api_key
        key = api_key()
    if not isinstance(key, str) or not key.strip() or not key.isascii() or any(c.isspace() for c in key):
        raise ProviderError("unconfigured")
    try:
        timeout = 90 if _teacher_astra(payload) else 20
        async with asyncio.timeout(timeout + 2), client.stream(
            "POST", URL, headers={"Authorization": "Bearer " + key}, json=payload,
            follow_redirects=False, timeout=timeout
        ) as response:
            status = response.status_code
            raw = bytearray()
            async for chunk in response.aiter_bytes(chunk_size=16384):
                if len(raw) + len(chunk) > RESPONSE_BYTES:
                    raise ProviderError("invalid_response", status=status)
                raw.extend(chunk)
            if status == 429:
                try:
                    error = json.loads(raw).get("error", {})
                    quota = error.get("code") in {"insufficient_quota", "billing_hard_limit_reached"}
                except (TypeError, ValueError, AttributeError, RecursionError):
                    quota = False
                raise ProviderError("quota" if quota else "rate_limited", status=status,
                                    retry_after=_retry_after(response.headers.get("retry-after")))
            if status in (401, 403):
                raise ProviderError("unconfigured", status=status)
            if status == 408 or status >= 500:
                raise ProviderError("unavailable", status=status,
                                    retry_after=_retry_after(response.headers.get("retry-after")))
            if status != 200:
                raise ProviderError("invalid_request", status=status)
    except (httpx.HTTPError, TimeoutError):
        raise ProviderError("unavailable") from None
    try:
        result = json.loads(raw)
    except (ValueError, UnicodeError, RecursionError):
        raise ProviderError("invalid_response") from None
    if not isinstance(result, dict) or not isinstance(result.get("status"), str):
        raise ProviderError("invalid_response")
    return result


def response_text(result, *, max_chars=8000):
    if not isinstance(result, dict) or result.get("status") != "completed":
        raise ProviderError("invalid_response")
    parts = []
    output = result.get("output")
    if not isinstance(output, list):
        raise ProviderError("invalid_response")
    for item in output:
        if not isinstance(item, dict):
            raise ProviderError("invalid_response")
        if item.get("type") != "message" or item.get("role") != "assistant":
            continue
        if not isinstance(item.get("content"), list):
            raise ProviderError("invalid_response")
        for part in item["content"]:
            if not isinstance(part, dict) or part.get("type") != "output_text" or not isinstance(part.get("text"), str):
                raise ProviderError("invalid_response")
            parts.append(part["text"])
    text = "".join(parts).strip()
    if not 0 < len(text) <= max_chars:
        raise ProviderError("invalid_response")
    return text


class SyntheticTransport:
    """Adapter for synchronous v0.21 fixture evaluators. No network until explicitly called."""
    def __init__(self, *, key=None):
        self.key = key

    def __call__(self, endpoint, payload):
        if endpoint != "/v1/responses":
            raise ProviderError("invalid_request")

        async def execute():
            async with httpx.AsyncClient(trust_env=False, follow_redirects=False) as client:
                return await post_response(client, payload, key=self.key)
        return asyncio.run(execute())
