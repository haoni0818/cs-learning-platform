"""School practice service. Keep question content, model credentials and answers off the client API logs."""
from __future__ import annotations

from contextlib import closing, contextmanager
import hashlib
import hmac
import json
import re
import secrets
import sqlite3
import time

import httpx

import past_assist
from openai_responses import ASTRA_MODEL
from paper_assist import AssistError
from scripts.build_class_pages import PROJECT
from scripts.provision_paper_homework import QUESTIONS


SOL = 'gpt-6.2-sol'
BASE = f'https://firestore.googleapis.com/v1/projects/{PROJECT}/databases/(default)/documents'
BANK = '/paperBanks/9618-v1'
UID = re.compile(r'[a-zA-Z0-9_-]{1,128}')
TOKEN = re.compile(r'Bearer [a-zA-Z0-9_.-]{20,4096}')
MICRO_USD = {SOL: (2, 10), ASTRA_MODEL: (8, 40)}
ERROR_CODES = {
    'blocked': 'privacy', 'invalid': 'invalid', 'unverified': 'invalid', 'materials': 'invalid',
    'locked': 'invalid', 'quota': 'limit', 'rate_limited': 'busy',
    'busy': 'busy', 'limit': 'limit', 'forbidden': 'forbidden',
}


def check_input(action, body):
    fields = {'id'} if action == 'last' else {'id', 'answer'}
    if action not in ('hint', 'mark', 'last') or not isinstance(body, dict) or set(body) != fields:
        raise AssistError('invalid')
    qid = body['id']
    if not isinstance(qid, str) or not past_assist.bank_grading.QUESTION_ID.fullmatch(qid) or qid in QUESTIONS:
        raise AssistError('locked')
    return qid


async def authorize(client, uid, auth, action, qid):
    """The class rules check the ID token and the exact account and question.

    Even for a hint, check that the caller is the owner of the specified UID.
    A permitted read of an absent receipt never creates an attempt.
    """
    if not UID.fullmatch(uid) or not TOKEN.fullmatch(auth):
        raise AssistError('forbidden')
    receipt = f'{BANK}/attempts/{uid}/questions/{qid}'
    try:
        res = await client.get(BASE + receipt, headers={'Authorization': auth}, follow_redirects=False)
        if res.status_code == 200:
            doc = res.json()
            if doc.get('name') == BASE.split('/v1/')[1] + receipt and doc['fields']['received']['timestampValue']:
                return True
        elif res.status_code == 404 and action in ('hint', 'last'):
            # Rules allow this get only to the enrolled student, and only
            # on an existing, unlocked question. Require a Firestore miss.
            if res.json()['error']['status'] == 'NOT_FOUND':
                question = f'{BANK}/questions/{qid}'
                check = await client.get(BASE + question, params={'mask.fieldPaths': 'locked'},
                                         headers={'Authorization': auth}, follow_redirects=False)
                if check.status_code == 200:
                    doc = check.json()
                    if (doc.get('name') == BASE.split('/v1/')[1] + question
                            and doc['fields']['locked']['booleanValue'] is False):
                        return False
        elif res.status_code in (429, 500, 502, 503, 504):
            raise AssistError('unavailable')
    except (httpx.HTTPError, KeyError, ValueError, TypeError, AttributeError, RecursionError):
        raise AssistError('unavailable') from None
    raise AssistError('forbidden')


def model_for(qid, material, answer):
    paper = qid.split('_')[2][0]
    complex_task = (paper == '4' or material['images'] or len(answer) > 800
                    or len(material['parts']) > 4 or material['max_marks'] > 6
                    or paper == '2' and material['max_marks'] > 3)
    return ASTRA_MODEL if complex_task else SOL


def estimate(model, usage, fallback):
    # Standard short-context rates in microdollars, conservatively ignoring cached discounts.
    if not isinstance(usage, dict):
        return fallback
    inputs, outputs = usage.get('input'), usage.get('output')
    if (type(inputs) is not int or type(outputs) is not int
            or min(inputs, outputs) <= 0 or max(inputs, outputs) > 2_000_000):
        return fallback
    a, b = MICRO_USD[model]
    return inputs*a + outputs*b


def coach(qid, answer, names):
    from past_hint import hint
    return hint(qid, answer, names)


class Practice:
    """Single school host, with a shared SQLite spending ledger across requests.

    A lease is charged before dispatch. A crash or ambiguous response leaves
    its reserve in place. Never retry an uncertain paid request automatically.
    """
    def __init__(self, path, names, *, daily_cents=200, per_student=15,
                 now=time.time, grader=past_assist.grade, tutor=coach):
        self.path, self.names = path, tuple(names)
        self.grader, self.tutor, self.now = grader, tutor, now
        self.daily, self.per_student = daily_cents*10000, per_student
        with closing(sqlite3.connect(path)) as db:
            db.executescript("""
                CREATE TABLE IF NOT EXISTS settings(k INTEGER PRIMARY KEY, salt BLOB NOT NULL);
                CREATE TABLE IF NOT EXISTS ledger(id TEXT PRIMARY KEY,owner TEXT NOT NULL,day INTEGER NOT NULL,
                   action TEXT NOT NULL,cost INTEGER NOT NULL,until REAL NOT NULL);
                CREATE INDEX IF NOT EXISTS spending ON ledger(day,owner);
                CREATE TABLE IF NOT EXISTS feedback(owner TEXT NOT NULL, q TEXT NOT NULL, action TEXT NOT NULL,
                   day INTEGER NOT NULL, stamp TEXT NOT NULL, result TEXT NOT NULL, PRIMARY KEY(owner,q,action));
            """)
            db.execute("INSERT OR IGNORE INTO settings VALUES(1,?)", (secrets.token_bytes(32),))
            self.salt = db.execute("SELECT salt FROM settings WHERE k=1").fetchone()[0]
            db.commit()

    def key(self, *fields):
        return hmac.new(self.salt, json.dumps(fields).encode(), hashlib.sha256).hexdigest()

    @contextmanager
    def locked(self):
        with closing(sqlite3.connect(self.path, timeout=5)) as db, db:
            db.execute("BEGIN IMMEDIATE")
            yield db

    def reserve(self, owner, action, qid, stamp, model, day):
        reserve = 12000 if action == 'hint' else (300000 if model == ASTRA_MODEL else 65000)
        now = self.now()
        with self.locked() as db:
            db.execute('DELETE FROM ledger WHERE day < ?', (day-7,))
            db.execute("DELETE FROM feedback WHERE day < ? OR (action='hint' AND day < ?)", (day-30, day))
            kind = 'mark' if action == 'last' else action
            row = db.execute('SELECT stamp,result,day FROM feedback WHERE owner=? AND q=? AND action=?',
                             (owner, qid, kind)).fetchone()
            if action == 'last' or row and (row[0] == stamp or kind == 'hint' and row[2] == day):
                if not row:
                    return None, None
                try:
                    cached = json.loads(row[1])
                except (ValueError, TypeError, RecursionError):
                    cached = None
                # Corrupt cached feedback (unparseable or wrong shape,
                # e.g. an old-version row) is a miss, never a result:
                # hint must be text, mark a parts/score/max/advice dict.
                def _num(v):
                    return type(v) in (int, float) and v == v and abs(v) != float('inf')
                valid = isinstance(cached, str) if kind == 'hint' else (
                    isinstance(cached, dict) and isinstance(cached.get('parts'), list)
                    and _num(cached.get('score')) and _num(cached.get('max'))
                    and isinstance(cached.get('advice'), str))
                if valid:
                    return None, cached
                if action == 'last':
                    return None, None
            if db.execute('SELECT 1 FROM ledger WHERE owner=? AND until>?', (owner,now)).fetchone():
                raise AssistError('busy')
            if db.execute('SELECT COUNT(*) FROM ledger WHERE until>?', (now,)).fetchone()[0] >= 5:
                raise AssistError('busy')
            spent, calls = db.execute('SELECT coalesce(SUM(cost),0),COUNT(*) FROM ledger WHERE day=?', (day,)).fetchone()
            count = db.execute('SELECT COUNT(*) FROM ledger WHERE day=? AND owner=? AND action=?',
                               (day,owner,action)).fetchone()[0]
            if spent+reserve > self.daily or calls >= 100 or count >= self.per_student:
                raise AssistError('limit')
            ticket = secrets.token_hex(16)
            db.execute('INSERT INTO ledger VALUES (?,?,?,?,?,?)', (ticket, owner, day, action, reserve, now+150))
            return ticket, reserve

    def handle(self, uid, action, body):
        qid = check_input(action, body)
        owner = self.key(uid)
        now = self.now()
        day = int((now+28800)//86400)
        answer, model = '', SOL
        if action != 'last':
            if not isinstance(body['answer'], str):
                raise AssistError('invalid')
            answer = past_assist.screen(body['answer'], self.names)
            if action == 'mark':
                model = model_for(qid, past_assist._materials(qid), answer)
        stamp = self.key(owner, qid, action, answer.replace('\r\n', '\n'))
        ticket, value = self.reserve(owner, action, qid, stamp, model, day)
        if not ticket:
            return value
        cost, published = value, None
        try:
            if action == 'hint':
                response = self.tutor(qid, answer, self.names)
                result = response['hint']
            else:
                response = self.grader(qid, answer, self.names, model=model)
                result = {key: response[key] for key in ('parts','score','max','advice')}
            cost = estimate(model, response['usage'], cost)
            published = json.dumps(result, ensure_ascii=False, allow_nan=False)
            return result
        finally:
            try:
                self._settle(cost, ticket, published, owner, qid, action, day, stamp)
            except sqlite3.Error:
                # Cleanup must not mask the grading result or the original
                # error; the ledger row expires on its own (until=now+150).
                pass

    def _settle(self, cost, ticket, published, owner, qid, action, day, stamp):
        with self.locked() as db:
            changed = db.execute('UPDATE ledger SET until=0,cost=? WHERE id=? AND until>?',
                                 (cost, ticket, self.now())).rowcount
            if changed and published:
                db.execute('INSERT OR REPLACE INTO feedback VALUES(?,?,?,?,?,?)',
                           (owner, qid, action, day, stamp, published))
