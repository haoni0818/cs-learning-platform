"""Student website with same-origin OpenAI practice feedback on a school host."""
from __future__ import annotations

import argparse
import asyncio
from contextlib import asynccontextmanager
from hashlib import sha256
import json
import os
from pathlib import Path
import re
import sys
from tempfile import TemporaryDirectory
from urllib.parse import urlsplit
import webbrowser

if not __package__:
    sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import httpx
import uvicorn
from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse, Response

from openai_settings import api_key
from paper_assist import AssistError
from practice_marking import Practice, ERROR_CODES, authorize, check_input
from scripts.build_class_pages import PUBLISHED, build
from scripts.teacher_assist import name_filter

ROOT = Path(__file__).resolve().parents[1]
LOCAL = ROOT.parent.parent / 'work' / 'local-access'
MIMES = {'.css': 'text/css', '.html': 'text/html', '.js': 'text/javascript',
         '.svg': 'image/svg+xml', '.json': 'application/json', '.png': 'image/png', '.webp': 'image/webp'}
HEADERS = {'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff',
           'X-Frame-Options': 'SAMEORIGIN', 'Cross-Origin-Resource-Policy': 'same-origin',
           'Referrer-Policy': 'no-referrer'}
MAX_BODY = 76000
SHEET = 'core-recall.html'
# Pin only the reviewed, student-facing export. The folder also has a
# separate teacher workflow and must never be exposed as a static directory.
SHEET_HASH = '692cbc3a714148bc0032960398542f8af03e6df923057edf904136608d87a51a'


def _loads_no_duplicates(text):
    """Reject duplicate object keys instead of silently keeping the last.

    A repeated field in a request body, name list or school config is
    ambiguous; callers already treat ValueError as invalid input.
    """
    def unique(pairs):
        keys = [key for key, _ in pairs]
        if len(set(keys)) != len(keys):
            raise ValueError('Duplicate JSON field')
        return dict(pairs)
    return json.loads(text, object_pairs_hook=unique)


def attach_recall(assets, source):
    if not source.is_file():
        return False
    raw = source.read_bytes()
    if sha256(raw).hexdigest() != SHEET_HASH:
        raise ValueError('The student notes differ from the reviewed export.')
    link = b'<a href="./notes.html">Notes</a>'
    if assets['index.html'].count(link) != 1:
        raise ValueError('Could not locate the student Notes link.')
    assets['index.html'] = assets['index.html'].replace(
        link, b'<a data-core-recall href="./core-recall.html">Notes</a>')
    # Switch chapters without building a long history stack on a tablet.
    sheet = raw.decode('utf-8').replace(
        "location.hash='ch'+choose.value", "history.replaceState(null,'','#ch'+choose.value)")
    sheet = sheet.replace('<nav>', '<nav><a href="./">← Practice</a>', 1)
    # The reviewed file is read-only. Add a cross-reference next to the
    # signed-number rules without modifying the source or its checksum.
    marker = '<div class="pair"><dt>Character sets</dt>'
    if sheet.count(marker) != 1:
        raise ValueError('Expected one Chapter 1 character sets entry.')
    shifts = (
        '<div class="pair"><dt>Logical and arithmetic shifts</dt><dd>'
        'Both right shifts discard bits at the right end. '
        '<span class="shift-pair"><span><strong>Logical right shift</strong> fills each gap on the left with 0.</span>'
        '<span><strong>Arithmetic right shift</strong> copies the original sign bit into each gap.</span></span>'
        'Both left shifts discard bits on the left and fill with zeros on the right. '
        'A cyclic shift wraps bits to the opposite end. '
        '<a href="./notes.html#shifts">Compare shifts (4.3)</a></dd></div>'
    )
    sheet = sheet.replace(marker, shifts + marker, 1)
    sheet = sheet.replace('</style>', 'nav a{color:#096451;font-weight:600;white-space:nowrap}'
                          '.shift-pair{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,210px),1fr));'
                          'gap:6px 16px;margin:6px 0}.shift-pair strong,#ch1 .pair a{color:var(--accent)}'
                          '@media print{#ch1 .pair{padding:4px 0}#ch1 .pair a{display:none}.shift-pair{margin:0}}'
                          '@media(max-width:620px){nav a{font-size:14px}nav button{font-size:14px;padding:6px}}'
                          '#ch1[hidden]~.examples{display:none}@media print{.examples{display:none}}'
                          '</style>', 1)
    sheet = sheet.replace('<script>', '<div class="examples" style="text-align:center;margin:18px">'
                          '<a style="color:#096451" href="./notes.html">Chapter 1 worked examples</a></div>'
                          '<script>', 1)
    assets[SHEET] = sheet.encode('utf-8')
    return True


def app_for(origin, assets, service, *, verify=authorize):
    host = urlsplit(origin).netloc

    @asynccontextmanager
    async def lifespan(app):
        async with httpx.AsyncClient(timeout=8, trust_env=False, follow_redirects=False) as client:
            app.state.client = client
            yield

    app = FastAPI(docs_url=None, redoc_url=None, openapi_url=None, lifespan=lifespan,
                  redirect_slashes=False)

    def error(status, code):
        return JSONResponse({'code': code}, status, headers=HEADERS)

    @app.get('/')
    @app.get('/{file}')
    async def static(request: Request, file: str = 'index.html'):
        if request.headers.getlist('host') != [host] or file not in assets or file not in PUBLISHED | {SHEET}:
            return error(404, 'missing')
        return Response(assets[file], media_type=MIMES.get(Path(file).suffix, 'application/octet-stream'),
                        headers=HEADERS)

    @app.post('/api/practice/{action}')
    async def practice(request: Request, action: str):
        h = request.headers
        if (h.getlist('host') != [host] or h.getlist('origin') != [origin]
                or h.get('sec-fetch-site', 'same-origin') != 'same-origin'
                or len(h.getlist('authorization')) != 1 or len(h.getlist('x-practice-user')) != 1):
            return error(403, 'forbidden')
        size = h.get('content-length', '')
        if (not re.fullmatch(r'[1-9][0-9]{0,4}', size) or int(size) > MAX_BODY
                or h.get('content-type', '').split(';')[0] != 'application/json' or 'transfer-encoding' in h):
            return error(400, 'invalid')
        try:
            body = _loads_no_duplicates((await request.body()).decode('utf-8'))
            qid = check_input(action, body)
            uid = h['x-practice-user']
            attempted = await verify(app.state.client, uid, h['authorization'], action, qid)
            if not attempted and action == 'last':
                result = None
            elif not attempted and action != 'hint':
                return error(403, 'forbidden')
            else:
                result = await asyncio.to_thread(service.handle, uid, action, body)
            return JSONResponse({'result': result}, headers=HEADERS)
        except AssistError as e:
            code = ERROR_CODES.get(e.code, 'offline')
            return error({'forbidden':403, 'limit':429, 'busy':429, 'offline':503}.get(code, 400), code)
        except (ValueError, RecursionError):
            return error(400, 'invalid')
        except Exception:
            # Never log raw HTTP errors, payloads, credentials or model output.
            return error(503, 'offline')

    return app


def read_names(path):
    if path.suffix == '.dpapi':
        names, complete = name_filter(path)
        if not complete:
            raise ValueError('Incomplete class screening file')
        return names
    names = _loads_no_duplicates(path.read_text('utf-8-sig'))
    if not isinstance(names, list) or not names or not all(isinstance(n,str) and 2 <= len(n.strip()) <= 128 for n in names):
        raise ValueError('Expected a protected list of names')
    return tuple(names)


def school_assets(config):
    with TemporaryDirectory() as tmp:
        site = build(Path(tmp)/'school', _loads_no_duplicates(config.read_text('utf-8-sig')), school_marking=True).parent
        return {k:(site/k).read_bytes() for k in PUBLISHED}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--catalog', type=Path, default=ROOT.parent/'校内数据/catalog.sqlite3')
    parser.add_argument('--web-config', type=Path, default=LOCAL/'class-firebase-web.json')
    parser.add_argument('--names', type=Path, default=LOCAL/'class-filter.dpapi')
    parser.add_argument('--state', type=Path, default=LOCAL/'practice-feedback.sqlite3')
    parser.add_argument('--daily-cents', type=int, default=200)
    parser.add_argument('--per-student', type=int, default=15)
    parser.add_argument('--port', type=int, default=18111)
    parser.add_argument('--origin', help='Exact HTTPS origin on a school reverse proxy')
    parser.add_argument('--open', action='store_true')
    parser.add_argument('--check', action='store_true')
    args = parser.parse_args()
    if not (1 <= args.port <= 65535 and 1 <= args.daily_cents <= 10000 and 1 <= args.per_student <= 100):
        parser.error('Invalid port or budget')
    if args.origin and not re.fullmatch(r'https://[a-z0-9.-]+(?::[0-9]{1,5})?', args.origin):
        parser.error('Specify the exact HTTPS origin without a path')
    origin = args.origin or f'http://127.0.0.1:{args.port}'
    os.environ['SCHOOL_CATALOG'] = str(args.catalog.resolve(strict=True))
    os.environ.setdefault('SCHOOL_OPENAI_DPAPI_FILE', str(LOCAL/'openai-project.dpapi'))
    if not api_key():
        sys.exit('The school OpenAI key is not configured.')
    if any(path.resolve().is_relative_to(ROOT) for path in [args.state, args.names, args.catalog]):
        sys.exit('Keep private files outside the repository.')
    names = read_names(args.names)
    assets = school_assets(args.web_config)
    if not args.origin:
        attach_recall(assets, ROOT.parent / '9618-Revision' / '9618-Core-Recall.html')
    from past_assist import _materials
    import past_hint
    _materials('9618_s24_11_q7')
    if args.check:
        print('School assets, private screening list, marking source and OpenAI key available.')
        return
    if not args.state.parent.is_dir():
        sys.exit('Create a private state directory on the school host.')
    service = Practice(args.state, names, daily_cents=args.daily_cents, per_student=args.per_student)
    app = app_for(origin, assets, service)
    if args.open and not args.origin:
        import threading
        threading.Timer(1.5, webbrowser.open, args=(origin+'/#past-papers',)).start()
    print('Practice ready at '+origin+'/#past-papers', flush=True)
    uvicorn.run(app, host='127.0.0.1', port=args.port, proxy_headers=False, access_log=False,
                log_level='warning', server_header=False, limit_concurrency=48, timeout_keep_alive=5)


if __name__ == '__main__':
    main()
