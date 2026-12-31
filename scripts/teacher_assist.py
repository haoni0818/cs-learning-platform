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
import class_assist
from openai_settings import _windows_secret, api_key
from paper_assist import (AssistError, _model, grade, manual_review, preview,
                          review_choices, review_without_suggestion)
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


def _loads_no_duplicates(text):
    """Reject duplicate object keys instead of silently keeping the last.

    A repeated field in a request body, web config or roster file is
    ambiguous; callers already treat ValueError as invalid input.
    """
    def unique(pairs):
        keys = [key for key, _ in pairs]
        if len(set(keys)) != len(keys):
            raise ValueError('Duplicate JSON field')
        return dict(pairs)
    return json.loads(text, object_pairs_hook=unique)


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
    task: class_assist.Task | None = None
    fixed: bool = False
    redacted: bool = False


def _preview_rows(body):
    """Accept one paper or one question. Slots are local display positions only."""
    rows = body.get('rows')
    if set(body) != {'rows'} or not isinstance(rows, list) or not 1 <= len(rows) <= MAX_PREVIEWS:
        raise AssistError('invalid')
    by_question = isinstance(rows[0], dict) and 'slot' in rows[0]
    fields = {'id', 'answer', 'slot'} if by_question else {'id', 'answer'}
    if not by_question and isinstance(rows[0], dict) and 'material' in rows[0]:
        fields.add('material')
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
    def __init__(self, names, *, now=time.monotonic, whole_class=False, guides=None, max_calls=56):
        self.names = tuple(names)
        self.now = now
        self.tickets = {}
        self.lock = Lock()
        self.calls = 0
        self.whole_class = whole_class
        self.guides = guides or {}
        self.max_calls = max_calls

    def expire(self):
        with self.lock:
            self.tickets = {k: t for k, t in self.tickets.items() if t.expires > self.now()}

    def process(self, uid, action, body):
        if not isinstance(body, dict):
            raise AssistError('invalid')
        self.expire()
        if action == 'preview':
            answers, pending = [], {}
            kind = None
            for r in _preview_rows(body):
                qid = r['id']
                item = None
                if 'material' in r:
                    item = class_assist.task(qid, r['material'], self.guides)
                    course = r['material']['course']
                    if course != 'g11' and not self.whole_class:
                        raise AssistError('materials')
                    if kind and kind != (course, item.library):
                        raise AssistError('invalid')
                    kind = course, item.library
                    checked = class_assist.preview(item, r['answer'], self.names)
                else:
                    checked = preview(qid, r['answer'], self.names)
                result = dict(checked, id=qid)
                if 'slot' in r:
                    result['slot'] = r['slot']
                if not checked['blocked']:
                    key = secrets.token_urlsafe(32)
                    pending[key] = Ticket(uid, qid, checked['answer'], self.now()+TICKET_SECONDS,
                                          checked['model'], item, checked.get('fixed') is True,
                                          checked.get('redacted') is True)
                    result['ticket'] = key
                answers.append(result)
            with self.lock:
                # Editing any preview revokes all tickets from the previous batch.
                self.tickets = pending
            return {'rows': answers}
        triage = body.get('triage') is True
        fields = {'ticket', 'confirmed', 'triage'} if triage else {'ticket', 'confirmed'}
        if (action != 'grade' or set(body) != fields or body['confirmed'] is not True or
                not isinstance(body['ticket'], str)):
            raise AssistError('invalid')
        with self.lock:
            entry = self.tickets.get(body['ticket'])
            if not entry or entry.uid != uid or entry.expires <= self.now():
                raise AssistError('expired')
            if entry.model != _model():
                del self.tickets[body['ticket']]
                raise AssistError('expired')
            if not entry.fixed and self.calls >= self.max_calls:
                raise AssistError('rate_limited')
            # Consume before the model call. A timeout cannot double-charge
            # through an automatic retry, double-click or stale browser tab.
            del self.tickets[body['ticket']]
            if not entry.fixed:
                self.calls += 1
        try:
            if entry.task is not None:
                result = class_assist.grade(entry.task, entry.text, self.names)
                if triage:
                    result['review'] = review_choices(dict.fromkeys(entry.task.labels, 1))
                return result
            if entry.fixed:
                return grade(entry.qid, entry.text, self.names, fixed_only=True)
            if entry.redacted:
                return grade(entry.qid, entry.text, self.names, allow_fixed=False)
            return grade(entry.qid, entry.text, self.names)
        except AssistError as error:
            if not triage or error.code != 'unverified':
                raise
            if entry.task is not None:
                return manual_review(dict.fromkeys(entry.task.labels, 1), entry.model)
            return review_without_suggestion(entry.qid, entry.text, allow_fixed=not entry.redacted)


def assets(web_config):
    data = _loads_no_duplicates(Path(web_config).read_text('utf-8-sig'))
    if (not isinstance(data, dict) or set(data) != {'project', 'key'} or data['project'] != PROJECT or
            not isinstance(data['key'], str) or not re.fullmatch(r'AIza[0-9a-zA-Z_-]{35}', data['key'])):
        raise ValueError('Missing public class configuration')
    js = (ROOT/'deploy/vercel/cloud.js').read_text('utf-8')
    js = js.replace('__PUBLIC_PROJECT__', PROJECT).replace('__PUBLIC_BROWSER_KEY__', data['key'])
    if js.count('/*CLASS_WEEKS*/null') != 1:
        raise ValueError('Missing weekly client')
    js = js.replace('/*CLASS_WEEKS*/null', (ROOT/'deploy/vercel/weekly-cloud.js').read_text('utf-8').strip())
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
            body = _loads_no_duplicates(self.rfile.read(int(lengths[0])).decode('utf-8'))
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


def name_filter(path):
    """Use an explicit class list of protected terms or the older G11 file."""
    data = _loads_no_duplicates(_windows_secret(path))
    whole_class = isinstance(data, list)
    if whole_class:
        names = data
    elif isinstance(data, dict) and isinstance(data.get('students'), dict) and len(data['students']) == 7:
        names = list(data['students'])
    else:
        raise ValueError('Missing filter')
    if any(not isinstance(v, str) or not 2 <= len(v.strip()) <= 128 for v in names):
        raise ValueError('Invalid name')
    if whole_class and len({v.strip().casefold() for v in names}) < 9:
        raise ValueError('Incomplete filter')
    return tuple(names), whole_class


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    local = ROOT.parent.parent/'work/local-access'
    parser.add_argument('--web-config', type=Path, default=local/'class-firebase-web.json')
    parser.add_argument('--catalog', type=Path, default=ROOT.parent/'校内数据/catalog.sqlite3')
    parser.add_argument('--protected-key', type=Path, default=local/'openai-project.dpapi')
    protected = local/'class-filter.dpapi'
    parser.add_argument('--protected-roster', type=Path, default=protected if protected.exists() else local/'g11.dpapi')
    parser.add_argument('--library-guide', type=Path, default=local/'library-guide.md')
    parser.add_argument('--max-calls', type=int, choices=range(1, 57), metavar='1-56', default=56)
    parser.add_argument('--include-test', action='store_true')
    parser.add_argument('--check', action='store_true')
    args = parser.parse_args()
    os.environ['SCHOOL_OPENAI_DPAPI_FILE'] = str(args.protected_key.resolve())
    os.environ['SCHOOL_CATALOG'] = str(args.catalog.resolve())
    if not api_key():
        sys.exit('OpenAI key unavailable. Use the secure setup on the teacher computer.')
    try:
        names, whole_class = name_filter(args.protected_roster)
    except (KeyError, ValueError, AttributeError, OSError):
        sys.exit('Local name filter unavailable. Check the protected class settings.')
    guides = {}
    if whole_class:
        try:
            guides = class_assist.library_guides(args.library_guide)
        except AssistError:
            print('G12 Week 1 AI disabled. The local marking guide did not match.')
    else:
        print('G11 assistance only. The G12 name filter is missing.')
    try:
        files = assets(args.web_config)
    except (OSError, ValueError, TypeError):
        sys.exit('Missing class Web configuration on this computer.')
    if args.check:
        from scripts.provision_paper_homework import QUESTIONS
        for qid in QUESTIONS:
            preview(qid, 'A synthetic answer', names)
        print('Ready. Eight G11 marking schemes, local name screening and key configuration checked.')
        if guides:
            print('Six G12 marking guides verified.')
        return
    desk = Desk(names, whole_class=whole_class, guides=guides, max_calls=args.max_calls)
    with Server(desk, files) as server:
        print('Teacher AI is running on this computer. Close this window when finished.')
        query = '?includeTest=1' if args.include_test else ''
        if not webbrowser.open('http://' + server.host + '/teacher.html' + query + '#assist=' + server.capability, new=2):
            sys.exit('Could not launch the default browser.')
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass


if __name__ == '__main__':
    main()
