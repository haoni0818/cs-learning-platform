"""Disposable loopback UI. Use synthetic identities and an optional approved read-only bank."""
import argparse
import asyncio
import importlib.util
import json
import os
from pathlib import Path
import re
import secrets
import shutil
import socket
import subprocess
import sys
import tempfile
from uuid import uuid4
import webbrowser
from contextlib import ExitStack

HERE = Path(__file__).resolve()
ROOT = HERE.parent
HOST = "127.0.0.1:18050"
EMPTY = False
OPEN_BROWSER = True
HIDDEN = getattr(subprocess, "CREATE_NO_WINDOW", 0)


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


def resolve_binary(name, path=None):
    exe = shutil.which(str(path) if path else name)
    if not exe:
        raise SystemExit(f"Missing {name}. Check PATH or supply --pg-bin and --redis-server.")
    return Path(exe).resolve()


def ephemeral_port():
    with socket.socket() as probe:
        probe.bind(("127.0.0.1", 0))
        return probe.getsockname()[1]


def stop_cache(proc):
    if proc.poll() is None:
        proc.terminate()
        try:
            proc.wait(5)
        except subprocess.TimeoutExpired:
            proc.kill()
            proc.wait()


def local_services(stack, args, pg, rd):
    """Only use installed executables. No connection to an existing cluster or cache."""
    init = resolve_binary("initdb", args.pg_bin / "initdb" if args.pg_bin else None)
    ctl = resolve_binary("pg_ctl", init.with_name("pg_ctl"))
    redis = resolve_binary("redis-server", args.redis_server)
    home = Path(stack.enter_context(tempfile.TemporaryDirectory(prefix="cs-home-"))).resolve()
    cache_port = ephemeral_port()
    config = home / "redis.conf"
    config.write_text(f'bind 127.0.0.1\nprotected-mode yes\nport {cache_port}\n'
                      f'requirepass {rd}\nsave ""\nappendonly no\nloglevel warning\n', encoding="ascii")
    proc = subprocess.Popen([redis, "redis.conf"], cwd=home, stdin=subprocess.DEVNULL,
                            stdout=subprocess.DEVNULL, creationflags=HIDDEN, start_new_session=True)
    stack.callback(stop_cache, proc)
    pw = home / "pg.pass"
    pw.write_text(pg+"\n", encoding="ascii")
    cluster = home / "pg"

    def run(*args):
        subprocess.run(args, cwd=home, check=True, timeout=90, creationflags=HIDDEN,
                       stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL)

    run(init, "-D", cluster, "-U", "postgres", "--no-locale", "-E", "UTF8",
        "-A", "scram-sha-256", "--pwfile", pw, "-N")
    pw.unlink()
    port = ephemeral_port()
    if port == cache_port or proc.poll() is not None:
        raise SystemExit("The temporary Redis process could not start.")
    (cluster/"postgresql.auto.conf").write_text(
        f"listen_addresses = '127.0.0.1'\nport = {port}\nunix_socket_directories = ''\n",
        encoding="ascii")
    pgctl = [ctl, "-D", cluster, "-w", "-t", "45"]

    def stop_pg():
        if (cluster/"postmaster.pid").is_file():
            run(*pgctl, "-m", "fast", "stop")

    stack.callback(stop_pg)
    run(*pgctl, "-l", home/"pg.log", "start")
    return f"127.0.0.1:{port}", f"127.0.0.1:{cache_port}"


async def wait_cache():
    from redis.asyncio import Redis
    from redis.exceptions import ConnectionError, TimeoutError, AuthenticationError

    async with Redis.from_url(os.environ["REDIS_URL"], socket_connect_timeout=2,
                              socket_timeout=2) as cache:
        async with asyncio.timeout(40):
            while True:
                try:
                    if await cache.dbsize():
                        raise RuntimeError("Refusing nonempty Redis")
                    return
                except AuthenticationError:
                    raise RuntimeError("Temporary Redis failed to authenticate") from None
                except (ConnectionError, TimeoutError):
                    await asyncio.sleep(.25)


async def seed(catalog=None, *, class_examples=False, daily_examples=False, homework_examples=False):
    if homework_examples:
        from urllib.parse import urlsplit
        target = urlsplit(os.environ.get("DATABASE_URL", ""))
        if (catalog is None or not class_examples or daily_examples or EMPTY
                or target.hostname != "127.0.0.1" or target.path != "/postgres" or target.query):
            raise RuntimeError("Homework examples require a fresh local class and the approved catalog.")
    if daily_examples:
        from urllib.parse import urlsplit
        target = urlsplit(os.environ.get("DATABASE_URL", ""))
        if (catalog is not None or EMPTY or not class_examples or os.getenv("SCHOOL_CATALOG")
                or target.hostname != "127.0.0.1" or target.path != "/postgres" or target.query):
            raise RuntimeError("Daily examples require a fresh local sample class.")
    import asyncpg
    import park_ideas
    import park_membership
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
        # Pilot tables belong only in the new, disposable preview cluster.
        await db.execute(park_membership.SCHEMA + park_ideas.SCHEMA)
        if catalog is None:
            await import_questions(db,json.loads((ROOT/"demo_questions.json").read_text("utf8")))
            print("Sample mode: four exercises only. Use --catalog for past papers.", flush=True)
        else:
            # Publish exclusively to the fresh, local database above. The approved
            # snapshot, original images and marking materials remain read-only.
            from scripts.publish_full_bank import Catalog, EXPECTED, inspect_bank, reconcile
            items, manifest, report = await asyncio.to_thread(inspect_bank, Catalog(catalog), EXPECTED)
            verified = await reconcile(db, items, manifest, publish=True)
            print(f"Past papers: {report['questions']} questions, "
                  f"{verified['verified_student_images']} verified images.", flush=True)
        group,student,teacher = (str(uuid4()) for _ in range(3))
        await save_snapshot(db,group,student,dict(records=[],topics=[],materials=0))
        if not EMPTY and catalog is None:
            from home_examples import add_examples
            await add_examples(db,group,student)
        if class_examples:
            from home_class_examples import add_class_examples
            classmates = await add_class_examples(db, group, student, teacher)
            print("Sample class: three Chapter 1 memory cards and two Helpful votes.", flush=True)
            if homework_examples:
                from home_class_examples import add_homework_examples
                await add_homework_examples(db, group, student, teacher, classmates)
                print("Sample homework: Chapter 1 to submit or edit and Chapter 2 feedback with discussion.", flush=True)
            if daily_examples:
                from home_daily_examples import add_daily_examples
                await add_daily_examples(db, group, student, classmates)
                print("Daily examples: seven sample learners. Today's challenge is ready to play.", flush=True)
        return {role:("Bearer "+await issue_token(db,group,who,role,8)).encode("ascii")
                for role,who in [("student",student),("teacher",teacher)]}
    finally:
        try:
            await db.close()
        except Exception:
            pass


async def serve(catalog=None, *, class_examples=False, daily_examples=False, homework_examples=False):
    import uvicorn
    import park_ideas
    import park_pilot
    from production_api import app, student, teacher, budget, principal
    from starlette.datastructures import Headers
    from starlette.responses import FileResponse, Response
    await wait_cache()
    credentials = await seed(catalog, class_examples=class_examples, daily_examples=daily_examples,
                             homework_examples=homework_examples)
    park_pilot.mount(app, student, teacher, budget, principal=principal)

    @app.get("/park", include_in_schema=False)
    async def class_park():
        return FileResponse(ROOT / "docs" / "class-park.html", media_type="text/html", headers={
            "Content-Security-Policy":
                "default-src 'none'; connect-src 'self' blob:; img-src 'self' data: blob:; "
                "script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; "
                "object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'",
            "X-Content-Type-Options": "nosniff",
            "Referrer-Policy": "no-referrer",
        })

    async def local(scope,receive,send):
        if scope["type"]=="http":
            h = Headers(scope=scope)
            if (scope["client"][0]!="127.0.0.1" or h.getlist("host")!=[HOST]
                    or h.getlist("origin") not in ([],["http://"+HOST])):
                return await Response(status_code=403)(scope,receive,send)
            if scope["path"]=="/":
                scope.setdefault("state",{}).update(personal_workspace=True, park_pilot=True,
                                                    class_examples=class_examples)
            role = h.get("x-cs-workspace")
            if role in credentials and scope["path"].startswith("/v1/"):
                if h.get("sec-fetch-site")!="same-origin" or "authorization" in h:
                    return await Response(status_code=403)(scope,receive,send)
                if (role=="teacher" and scope["method"]=="POST"
                        and park_ideas.PUBLISH_PATH.fullmatch(scope["path"])):
                    scope.setdefault("state",{})["park_upload"]=True
                scope = dict(scope,headers=[*scope["headers"],(b"authorization",credentials[role])])
        await app(scope,receive,send)

    server = uvicorn.Server(uvicorn.Config(local,host="127.0.0.1",port=int(HOST.rsplit(":",1)[1]),
                            proxy_headers=False,access_log=False,ws="none"))
    async def show():
        while not server.started:
            await asyncio.sleep(.1)
        print("Local preview: http://"+HOST+"/  Stop with Ctrl+C",flush=True)
        if OPEN_BROWSER:
            webbrowser.open("http://"+HOST+"/")
    task = asyncio.create_task(show())
    try:
        await server.serve()
    finally:
        task.cancel()


def main():
    global EMPTY, OPEN_BROWSER, HOST
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--local-services", action="store_true",
                        help="Run installed PostgreSQL and Redis binaries in a fresh directory, without Docker")
    parser.add_argument("--pg-bin", type=Path, help="PostgreSQL bin directory containing initdb and pg_ctl")
    parser.add_argument("--redis-server", type=Path, help="Redis server executable")
    parser.add_argument("--catalog", type=Path,
                        help="Read an approved local 9618 catalog.sqlite3 and its adjacent supplements")
    parser.add_argument("--empty", action="store_true", help="Skip the synthetic learning history")
    parser.add_argument("--class-examples", action="store_true",
                        help="Add three sample Chapter 1 posts and two Helpful votes to this temporary class")
    parser.add_argument("--homework-examples", action="store_true",
                        help="Add an assignment, an editable submission, teacher feedback and discussion to --class-examples with --catalog")
    parser.add_argument("--daily-examples", action="store_true",
                        help="Add synthetic Daily three history to --class-examples in sample mode only")
    parser.add_argument("--no-browser", action="store_true", help="Print the preview URL without opening a browser")
    parser.add_argument("--port", type=int, default=18050, help="Local HTTP port (default 18050)")
    args = parser.parse_args()
    if args.homework_examples and (not args.class_examples or args.catalog is None or args.empty):
        parser.error("--homework-examples requires --class-examples and --catalog without --empty")
    if args.daily_examples and (not args.class_examples or args.catalog is not None or args.empty):
        parser.error("--daily-examples requires --class-examples without --catalog or --empty")
    if not 1024 <= args.port <= 65535:
        parser.error("--port must be between 1024 and 65535")
    HOST = f"127.0.0.1:{args.port}"
    if not args.local_services and (args.pg_bin or args.redis_server):
        parser.error("--pg-bin and --redis-server require --local-services")
    EMPTY, OPEN_BROWSER = args.empty, not args.no_browser
    sys.dont_write_bytecode = True
    for name in tuple(os.environ):
        if name.startswith(("PG","SCHOOL_","OPENAI_","CS_","REDIS","DATABASE_URL")):
            del os.environ[name]
    if args.catalog is not None:
        args.catalog = args.catalog.resolve(strict=True)
        if not args.catalog.is_file() or args.catalog.is_relative_to(ROOT):
            parser.error("Keep the licensed 9618 catalog outside the application source tree.")
        os.environ["SCHOOL_CATALOG"] = str(args.catalog)
    if not args.local_services:
        if not shutil.which("docker"):
            parser.error("Install Docker Desktop or run with --local-services and installed PostgreSQL + Redis binaries.")
        if os.getenv("DOCKER_HOST") or not docker("context","inspect","--format","{{.Endpoints.docker.Host}}").startswith(("npipe://","unix://")):
            raise RuntimeError("Select a local Docker Desktop context")
    with ExitStack() as stack:
        if not all(importlib.util.find_spec(m) for m in ("asyncpg","redis","fastapi","uvicorn","httpx","pypdf")):
            path = stack.enter_context(tempfile.TemporaryDirectory(prefix="cs-preview-",ignore_cleanup_errors=True))
            subprocess.run([sys.executable,"-m","pip","install","--target",path,
                            "-r",str(ROOT/"requirements-production.txt")],check=True)
            sys.path.insert(0,path)
        sys.path.insert(0,str(ROOT))
        pg,rd = secrets.token_hex(24),secrets.token_hex(24)
        if args.local_services:
            addr,redis=local_services(stack,args,pg,rd)
        else:
            addr = service(stack,"postgres:17-bookworm",5432,"--tmpfs","/var/lib/postgresql/data",
                           "-e","POSTGRES_PASSWORD="+pg)
            redis = service(stack,"redis:8-bookworm",6379,"--tmpfs","/data",
                            command=("redis-server","--requirepass",rd,"--appendonly","no","--save",""))
        os.environ.update(DATABASE_URL=f"postgresql://postgres:{pg}@{addr}/postgres",
                          REDIS_URL=f"redis://:{rd}@{redis}/0")
        asyncio.run(serve(args.catalog, class_examples=args.class_examples, daily_examples=args.daily_examples,
                          homework_examples=args.homework_examples))


if __name__=="__main__":
    try:
        main()
    except KeyboardInterrupt:
        pass
