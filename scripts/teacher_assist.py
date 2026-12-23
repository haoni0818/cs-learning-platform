"""Run the signed-in teacher page with a same-origin, loopback-only marking helper.

The public dashboard never has access to this channel. No local progress store,
student exports, service account or OpenAI credentials in the page are needed.
"""
from __future__ import annotations

import argparse
from dataclasses import dataclass
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
import os
from pathlib import Path
import re
import secrets
import sys
from threading import Lock
import time
from urllib.parse import urlsplit
import webbrowser

if not __package__:
    sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import httpx
from openai_settings import _windows_secret, api_key
from paper_assist import AssistError, preview, grade
from scripts.build_class_pages import PROJECT
from scripts.build_cloud_teacher import render

ROOT = Path(__file__).resolve().parents[1]
MEMBERS = f'https://firestore.googleapis.com/v1/projects/{PROJECT}/databases/(default)/documents/members/'
PAGES = 'https://haoni0818.github.io/cs-learning-platform/'
MAX_BODY = 256 * 1024
MAX_PREVIEWS = 8
MAX_SLOTS = 7
TICKET_SECONDS = 600
USER = re.compile(r'[\w-]{1,128}', re.ASCII)
TOKEN = re.compile(r'Bearer [A-Za-z0-9._-]{20,4096}')


def check_teacher(uid, authorization):
    """Use the teacher's existing Firebase identity, never a privileged project key."""
    if not USER.fullmatch(uid) or not TOKEN.fullmatch(authorization):
        raise AssistError('forbidden')
    try:
        # The member rule limits this read to the account itself or a teacher.
        # Request only the role. There is no roster lookup or progress read.
        with httpx.Client(trust_env=False, follow_redirects=False, timeout=8) as client:
            response = client.get(MEMBERS + uid + '?mask.fieldPaths=role',
                                  headers={'Authorization': authorization})
            if response.status_code == 200 and response.json()['fields']['role']['stringValue'] == 'teacher':
                return
    except (httpx.HTTPError, ValueError, KeyError, TypeError):
        raise AssistError('unavailable') from None
    raise AssistError('forbidden')


@dataclass(frozen=True, repr=False)
class Ticket:
    uid: str
    qid: str
    text: str
    expires: float
    model: str


def _preview_rows(body):
    """Accept one paper or one question. Slots are local display positions only."""
    rows = body.get('rows')
    if set(body) != {'rows'} or not isinstance(rows, list) or not 1 <= len(rows) <= MAX_PREVIEWS:
        raise AssistError('invalid')
    by_question = isinstance(rows[0], dict) and 'slot' in rows[0]
    fields = {'id', 'answer', 'slot'} if by_question else {'id', 'answer'}
    seen = set()
    for row in rows:
        if not isinstance(row, dict) or set(row) != fields or not isinstance(row['id'], str):
            raise AssistError('invalid')
        if by_question:
            key = row['slot']
            if type(key) is not int or not 1 <= key <= MAX_SLOTS or row['id'] != rows[0]['id']:
                raise AssistError('invalid')
        else:
            key = row['id']
        if key in seen:
            raise AssistError('invalid')
        seen.add(key)
    return rows


class Desk:
    """One teacher workstation. Keep only screened text, briefly, in memory."""
    def __init__(self, names, *, now=time.monotonic):
        self.names = tuple(names)
        self.now = now
        self.tickets = {}
        self.lock = Lock()
        self.calls = 0

    def expire(self):
        with self.lock:
            self.tickets = {k: t for k, t in self.tickets.items() if t.expires > self.now()}

    def process(self, uid, action, body):
        if not isinstance(body, dict):
            raise AssistError('invalid')
        self.expire()
        if action == 'preview':
            answers, pending = [], {}
            for r in _preview_rows(body):
                qid = r['id']
                checked = preview(qid, r['answer'], self.names)
                result = dict(checked, id=qid)
                if 'slot' in r:
                    result['slot'] = r['slot']
                if not checked['blocked']:
                    key = secrets.token_urlsafe(32)
                    pending[key] = Ticket(uid, qid, checked['answer'], self.now()+TICKET_SECONDS, checked['model'])
                    result['ticket'] = key
                answers.append(result)
            with self.lock:
                # Editing any preview revokes all tickets from the previous batch.
                self.tickets = pending
            return {'rows': answers}
        if (action != 'grade' or set(body) != {'ticket', 'confirmed'} or body['confirmed'] is not True or
                not isinstance(body['ticket'], str)):
            raise AssistError('invalid')
        with self.lock:
            entry = self.tickets.get(body['ticket'])
            if not entry or entry.uid != uid or entry.expires <= self.now():
                raise AssistError('expired')
            if self.calls >= 56:
                raise AssistError('rate_limited')
            # Consume before the model call. A timeout cannot double-charge
            # through an automatic retry, double-click or stale browser tab.
            del self.tickets[body['ticket']]
            self.calls += 1
        if entry.model != (os.getenv('OPENAI_GRADING_MODEL', '').strip() or 'gpt-4.1-mini'):
            raise AssistError('expired')
        return grade(entry.qid, entry.text, self.names)


def assets(web_config):
    data = json.loads(Path(web_config).read_text('utf-8-sig'))
    if (set(data) != {'project', 'key'} or data['project'] != PROJECT or
            not re.fullmatch(r'AIza[0-9a-zA-Z_-]{35}', data['key'])):
        raise ValueError('Missing public class configuration')
    js = (ROOT/'deploy/vercel/cloud.js').read_text('utf-8')
    js = js.replace('__PUBLIC_PROJECT__', PROJECT).replace('__PUBLIC_BROWSER_KEY__', data['key'])
    html = render().replace('connect-src https:', "connect-src 'self' https:", 1)
    # Keep ordinary study links on the public site. No identifier is attached.
    return {'/teacher.html': ('text/html', html.encode()), '/cloud.js': ('text/javascript', js.encode())}


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *_):
        pass

    def setup(self):
        super().setup()
        self.connection.settimeout(12)

    def reply(self, status, data, mime='application/json'):
        if not isinstance(data, bytes):
            data = json.dumps(data, ensure_ascii=False, allow_nan=False).encode()
        self.send_response(status)
        self.send_header('Content-Type', mime + '; charset=utf-8')
        self.send_header('Content-Length', str(len(data)))
        self.send_header('Cache-Control', 'no-store')
        self.send_header('X-Frame-Options', 'DENY')
        self.send_header('Content-Security-Policy', "frame-ancestors 'none'")
        self.send_header('X-Content-Type-Options', 'nosniff')
        self.send_header('Cross-Origin-Resource-Policy', 'same-origin')
        self.send_header('Referrer-Policy', 'no-referrer')
        self.end_headers()
        self.wfile.write(data)

    def local(self):
        return self.headers.get_all('Host') == [self.server.host]

    def do_GET(self):
        if not self.local():
            return self.reply(403, {'code': 'forbidden'})
        path = urlsplit(self.path).path
        if path in ('/', '/board.html', '/index.html'):
            self.send_response(302)
            self.send_header('Location', PAGES + ('board.html' if path == '/board.html' else ''))
            self.send_header('Referrer-Policy', 'no-referrer')
            self.end_headers()
            return
        item = self.server.files.get(path)
        if not item:
            return self.reply(404, {})
        return self.reply(200, item[1], item[0])

    def do_POST(self):
        session = self.headers.get('X-Teacher-Session', '')
        if (not self.local() or self.path not in ('/assist/preview', '/assist/grade') or
                self.headers.get_all('Origin') != ['http://' + self.server.host] or
                self.headers.get('Sec-Fetch-Site', 'same-origin') != 'same-origin' or
                not session.isascii() or not secrets.compare_digest(session, self.server.capability)):
            return self.reply(403, {'code': 'forbidden'})
        lengths = self.headers.get_all('Content-Length', [])
        if (len(lengths) != 1 or not re.fullmatch(r'[0-9]{1,6}', lengths[0])
                or not 0 < int(lengths[0]) <= MAX_BODY or self.headers.get('Transfer-Encoding')
                or self.headers.get_content_type() != 'application/json'):
            return self.reply(400, {'code': 'invalid'})
        try:
            body = json.loads(self.rfile.read(int(lengths[0])).decode('utf-8'))
            uid = self.headers.get('X-Teacher-User', '')
            check_teacher(uid, self.headers.get('Authorization', ''))
            result = self.server.desk.process(uid, self.path.split('/')[-1], body)
        except AssistError as exc:
            return self.reply(403 if exc.code == 'forbidden' else 400, {'code': exc.code})
        except (ValueError, UnicodeError, RecursionError):
            return self.reply(400, {'code': 'invalid'})
        except Exception:
            return self.reply(503, {'code': 'unavailable'})
        return self.reply(200, result)


class Server(ThreadingHTTPServer):
    def __init__(self, desk, files):
        super().__init__(('127.0.0.1', 0), Handler)
        self.host = '127.0.0.1:' + str(self.server_port)
        self.capability = secrets.token_urlsafe(32)
        self.files = files
        self.desk = desk

    def service_actions(self):
        self.desk.expire()

    def handle_error(self, *_):
        # Do not echo a partially received answer or network error to stdout.
        pass


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    local = ROOT.parent.parent/'work/local-access'
    parser.add_argument('--web-config', type=Path, default=local/'class-firebase-web.json')
    parser.add_argument('--catalog', type=Path, default=ROOT.parent/'校内数据/catalog.sqlite3')
    parser.add_argument('--protected-key', type=Path, default=local/'openai-project.dpapi')
    parser.add_argument('--protected-roster', type=Path, default=local/'g11.dpapi')
    parser.add_argument('--check', action='store_true')
    args = parser.parse_args()
    os.environ['SCHOOL_OPENAI_DPAPI_FILE'] = str(args.protected_key.resolve())
    os.environ['SCHOOL_CATALOG'] = str(args.catalog.resolve())
    if not api_key():
        sys.exit('OpenAI key unavailable. Use the secure setup on the teacher computer.')
    try:
        names = tuple(json.loads(_windows_secret(args.protected_roster))['students'].keys())
        if len(names) != 7 or any(not isinstance(v, str) or len(v.strip()) < 2 for v in names):
            raise ValueError()
    except (KeyError, ValueError, AttributeError, OSError):
        sys.exit('Local name filter unavailable. Check the protected class settings.')
    try:
        files = assets(args.web_config)
    except (OSError, ValueError, TypeError):
        sys.exit('Missing class Web configuration on this computer.')
    if args.check:
        from scripts.provision_paper_homework import QUESTIONS
        for qid in QUESTIONS:
            preview(qid, 'A synthetic answer', names)
        print('Ready. Eight marking schemes, local name screening and key configuration checked.')
        return
    with Server(Desk(names), files) as server:
        print('Teacher AI is running on this computer. Close this window when finished.')
        if not webbrowser.open('http://' + server.host + '/teacher.html#assist=' + server.capability, new=2):
            sys.exit('Could not launch the default browser.')
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass


if __name__ == '__main__':
    main()
