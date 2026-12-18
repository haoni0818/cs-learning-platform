"""Private Windows preview entry point. Never loaded by the school deployment."""
import os
import re
import json

from starlette.datastructures import Headers
from starlette.responses import JSONResponse
from production_api import app

HOST = "127.0.0.1:18086"
ORIGIN = "http://" + HOST


class PersonalWorkspace:
    def __init__(self, app):
        self.app = app
        self.credentials = {}
        for role in ("student", "teacher"):
            value = os.environ.pop("CS_DESKTOP_" + role.upper())
            if not re.fullmatch(r"[A-Za-z0-9_-]{43}", value):
                raise RuntimeError("Invalid desktop profile")
            self.credentials[role] = ("Bearer " + value).encode("ascii")
        views=json.loads(os.environ.pop("CS_DESKTOP_VIEWS","{}"))
        names,slots={},{}
        for slot,(tenant,subject,label,key) in views.items():
            if not re.fullmatch(r"student|[0-9a-f]{32}",slot) or not re.fullmatch(r"[A-Za-z0-9_-]{43}",key):
                raise RuntimeError("Invalid local student view")
            names[tenant,subject]=label
            slots[tenant,subject]=slot
            self.credentials[slot]=("Bearer "+key).encode("ascii")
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
