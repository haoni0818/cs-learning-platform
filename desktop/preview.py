"""Private Windows preview entry point. Never loaded by the school deployment."""
import os
import re
import json

from starlette.datastructures import Headers
from starlette.responses import JSONResponse
from production_api import app

HOST = "127.0.0.1:18086"
ORIGIN = "http://" + HOST


def _parse_views(raw):
    """Validate CS_DESKTOP_VIEWS shape before trusting any of it.

    Expected: {slot: [tenant, subject, label, key]}. Anything else --
    non-object JSON, wrong arity, non-string fields, duplicate slots or
    duplicate (tenant, subject) pairs -- is a clear startup error rather
    than a crash or a silently overwritten view/credential.
    """
    def unique(pairs):
        keys = [key for key, _ in pairs]
        if len(set(keys)) != len(keys):
            raise ValueError("Duplicate JSON field")
        return dict(pairs)
    try:
        views = json.loads(raw, object_pairs_hook=unique)
    except (ValueError, RecursionError):
        raise RuntimeError("Invalid local student view") from None
    if not isinstance(views, dict):
        raise RuntimeError("Invalid local student view")
    names, slots, credentials = {}, {}, {}
    for slot, value in views.items():
        if not isinstance(value, list) or len(value) != 4:
            raise RuntimeError("Invalid local student view")
        tenant, subject, label, key = value
        if (not re.fullmatch(r"student|[0-9a-f]{32}", slot)
                or not isinstance(tenant, str) or not tenant
                or not isinstance(subject, str) or not subject
                or not isinstance(label, str)
                or not isinstance(key, str)
                or not re.fullmatch(r"[A-Za-z0-9_-]{43}", key)
                or (tenant, subject) in names):
            raise RuntimeError("Invalid local student view")
        names[tenant, subject] = label
        slots[tenant, subject] = slot
        credentials[slot] = ("Bearer " + key).encode("ascii")
    return names, slots, credentials


class PersonalWorkspace:
    def __init__(self, app):
        self.app = app
        self.credentials = {}
        for role in ("student", "teacher"):
            value = os.environ.pop("CS_DESKTOP_" + role.upper())
            if not re.fullmatch(r"[A-Za-z0-9_-]{43}", value):
                raise RuntimeError("Invalid desktop profile")
            self.credentials[role] = ("Bearer " + value).encode("ascii")
        names,slots,view_credentials=_parse_views(os.environ.pop("CS_DESKTOP_VIEWS","{}"))
        self.credentials.update(view_credentials)
        # FastAPI stores the two local maps only for this workstation.
        from production_api import app as school
        school.state.local_names=names
        school.state.local_slots=slots

    async def __call__(self, scope, receive, send):
        if scope["type"] == "http":
            headers = Headers(scope=scope)
            profiles = headers.getlist("x-cs-workspace")
            if profiles:
                from student_accounts import COOKIE
                if any(item.strip().startswith(COOKIE+"=") for item in headers.get("cookie","").split(";")):
                    return await JSONResponse({"detail":"请先退出学生账号，再使用本机预览。"},403)(scope,receive,send)
                # Only the local UI can request a fixed profile. Never accept a
                # browser-selected tenant, account ID or upstream proxy address.
                if not (
                    scope.get("client") and scope["client"][0] == "127.0.0.1"
                    and scope.get("server") == ("127.0.0.1", 18086)
                    and headers.getlist("host") == [HOST]
                    and headers.getlist("sec-fetch-site") == ["same-origin"]
                    and headers.getlist("origin") in ([], [ORIGIN])
                    and not any(k in headers for k in ("forwarded", "x-forwarded-for", "x-forwarded-host", "authorization"))
                    and scope["path"].startswith("/v1/")
                    and len(profiles) == 1 and profiles[0] in self.credentials
                ):
                    return await JSONResponse({"detail":"本机入口不可用"},403)(scope,receive,send)
                scope = dict(scope, headers=[*scope["headers"], (b"authorization",self.credentials[profiles[0]])])
            elif headers.getlist("host") == [HOST] and scope["path"] in ("/","/v1/voice/"):
                scope.setdefault("state", {})["personal_workspace"] = True
        await self.app(scope,receive,send)


app.add_middleware(PersonalWorkspace)
