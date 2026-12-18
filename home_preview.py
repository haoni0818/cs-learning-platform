"""One-use synthetic school UI. Python 3.13 + local Docker Desktop, no school settings."""
import asyncio
import importlib.util
import json
import os
from pathlib import Path
import re
import secrets
import subprocess
import sys
import tempfile
from uuid import uuid4
import webbrowser
from contextlib import ExitStack

HERE = Path(__file__).resolve()
ROOT = HERE.parent
HOST = "127.0.0.1:18050"


def docker(*args):
    return subprocess.check_output(["docker", *args], text=True).strip()


def service(stack, image, port, *opts, command=()):
    ident = docker("run","--rm","-d","-p",f"127.0.0.1::{port}",*opts,image,*command)
    if not re.fullmatch("[0-9a-f]{64}",ident):
        raise RuntimeError("Docker failed to create a temporary container")
    stack.callback(subprocess.run, ["docker","stop","--time","3",ident], stdout=subprocess.DEVNULL)
    addr = docker("port",ident,f"{port}/tcp")
    if not re.fullmatch(r"127\.0\.0\.1:[0-9]+",addr):
        raise RuntimeError("Unexpected Docker port")
    return addr


async def seed():
    import asyncpg
    from production_store import migrate, import_questions, issue_token
    from revision import save_snapshot
    async with asyncio.timeout(90):
        while True:
            try:
                db = await asyncpg.connect(os.environ["DATABASE_URL"],timeout=3)
                break
            except (OSError,asyncpg.PostgresConnectionError,asyncpg.CannotConnectNowError):
                await asyncio.sleep(.5)
    try:
        if await db.fetchval("SELECT EXISTS(SELECT FROM pg_class WHERE relnamespace='public'::regnamespace)"):
            raise RuntimeError("Refusing nonempty database")
        await migrate(db)
        await import_questions(db,json.loads((ROOT/"demo_questions.json").read_text("utf8")))
        group,student,teacher = (str(uuid4()) for _ in range(3))
        await save_snapshot(db,group,student,dict(records=[],topics=[],materials=0))
        return {role:("Bearer "+await issue_token(db,group,who,role,8)).encode("ascii")
                for role,who in [("student",student),("teacher",teacher)]}
    finally:
        await db.close()


async def serve():
    import uvicorn
    from production_api import app
    from starlette.datastructures import Headers
    from starlette.responses import Response
    credentials = await seed()

    async def local(scope,receive,send):
        if scope["type"]=="http":
            h = Headers(scope=scope)
            if (scope["client"][0]!="127.0.0.1" or h.getlist("host")!=[HOST]
                    or h.getlist("origin") not in ([],["http://"+HOST])):
                return await Response(status_code=403)(scope,receive,send)
            if scope["path"]=="/":
                scope.setdefault("state",{})["personal_workspace"]=True
            role = h.get("x-cs-workspace")
            if role in credentials and scope["path"].startswith("/v1/"):
                if h.get("sec-fetch-site")!="same-origin" or "authorization" in h:
                    return await Response(status_code=403)(scope,receive,send)
                scope = dict(scope,headers=[*scope["headers"],(b"authorization",credentials[role])])
        await app(scope,receive,send)

    server = uvicorn.Server(uvicorn.Config(local,host="127.0.0.1",port=18050,
                            proxy_headers=False,access_log=False,ws="none"))
    async def show():
        while not server.started:
            await asyncio.sleep(.1)
        print("Synthetic preview: http://"+HOST+"/  Stop with Ctrl+C",flush=True)
        webbrowser.open("http://"+HOST+"/")
    task = asyncio.create_task(show())
    try:
        await server.serve()
    finally:
        task.cancel()


def main():
    sys.dont_write_bytecode = True
    for name in tuple(os.environ):
        if name.startswith(("PG","SCHOOL_","OPENAI_","CS_","REDIS","DATABASE_URL")):
            del os.environ[name]
    if not docker("context","inspect","--format","{{.Endpoints.docker.Host}}").startswith(("npipe://","unix://")) or os.getenv("DOCKER_HOST"):
        raise RuntimeError("Select a local Docker Desktop context")
    with ExitStack() as stack:
        if not all(importlib.util.find_spec(m) for m in ("asyncpg","redis","fastapi","uvicorn","httpx","pypdf")):
            path = stack.enter_context(tempfile.TemporaryDirectory(prefix="cs-preview-",ignore_cleanup_errors=True))
            subprocess.run([sys.executable,"-m","pip","install","--target",path,
                            "-r",str(ROOT/"requirements-production.txt")],check=True)
            sys.path.insert(0,path)
        sys.path.insert(0,str(ROOT))
        pg,rd = secrets.token_hex(24),secrets.token_hex(24)
        addr = service(stack,"postgres:17-bookworm",5432,"--tmpfs","/var/lib/postgresql/data",
                       "-e","POSTGRES_PASSWORD="+pg)
        redis = service(stack,"redis:8-bookworm",6379,"--tmpfs","/data",
                        command=("redis-server","--requirepass",rd,"--appendonly","no","--save",""))
        os.environ.update(DATABASE_URL=f"postgresql://postgres:{pg}@{addr}/postgres",
                          REDIS_URL=f"redis://:{rd}@{redis}/0")
        asyncio.run(serve())


if __name__=="__main__":
    main()
