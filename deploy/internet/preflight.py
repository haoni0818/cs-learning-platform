"""Render and check the public edge without opening sockets or reading secrets."""
import argparse
import json
from pathlib import Path
import re
import sys

HERE = Path(__file__).resolve().parent
# Every verb is an explicit review decision, including new application paths.
ROUTES = """
GET /school-catalog.js
GET /v1/questions/{question_id}/image
GET /v1/revision
GET /v1/revision/progress
POST /v1/revision/check
PUT /v1/revision/items/{item}
GET /v1/community/quest
GET /v1/community/relay
GET,POST /v1/community
POST /v1/community/rating
GET /v1/community/by-topic
GET /v1/community/active-cards
GET /v1/community/creator
GET /v1/community/card-retention
GET /v1/community/contributions
PUT /v1/community/{item}/action
GET /v1/study-week
GET /v1/study-growth
POST /v1/study-growth/cards/{card_id}
GET /v1/card-path
GET /v1/card-session
GET,POST /v1/community/checkpoint
GET /v1/community/checkpoint/first
GET /v1/community/lesson
GET /v1/community/impact
GET /v1/community/drafts/examples
GET /v1/community/drafts
GET,PUT,DELETE /v1/community/drafts/{draft_id}
POST /v1/community/drafts/{draft_id}/submit
GET /v1/daily-path
GET /v1/daily-path/history
POST /v1/daily-path/check
GET /v1/timed
POST /v1/timed/start
GET /v1/timed/{id}
POST /v1/timed/{id}/save
POST /v1/timed/{id}/finish
GET,POST /v1/timed/{session_id}/results
GET /v1/paper-drill
POST /v1/paper-drill/check
GET /v1/chapter-run/summary
GET /v1/chapter-run
POST /v1/chapter-run/check
GET /v1/chapters/2
POST /v1/chapters/2/check
GET /v1/recall
GET /v1/recall/summary
GET /v1/recall/item
GET,POST /v1/recall/practice
POST /v1/recall/check
GET /v1/followups
PUT /v1/feedback-read
GET,POST /v1/feedback-check
GET,PUT /v1/homework-draft
PUT /v1/homework-edit
GET,PUT /v1/question-flags
GET /v1/question-flags/review
GET /v1/quick-checks/current
GET /v1/quick-checks/{id}
POST /v1/quick-checks/{id}/answer
GET /v1/student-path
GET /v1/study-map
GET /v1/transfer
GET /v1/exam-badges
GET /v1/study-links
GET /school.js
GET /ui/{asset}
GET /v1/card-topics
GET,DELETE /v1/session
GET /v1/attempt-events
GET /v1/questions
GET /v1/questions/{question_id}
GET,POST /v1/attempts
GET /v1/attempts/overview
GET /v1/attempts/history
POST /v1/attempts/{attempt_id}/tutor
POST /v1/auth/register
POST /v1/auth/login
PUT /v1/materials/{material_id}/read
GET /v1/materials
GET /v1/materials/{material_id}
GET /v1/materials/{material_id}/pdf
"""
PAIRS = {(m, path) for line in ROUTES.strip().splitlines()
         for methods, path in [line.split()] for m in methods.split(',')} | {('GET', '/')}
EXCLUDE = ('/v1/teacher/', '/v1/voice/', '/health/')
TEACHER_REVIEW = '/v1/teacher/daily-review'
WARMUP = '/v1/recall?warmup=true'
NETWORKS = '/v1/chapters/2'
NETWORK_CHECK = NETWORKS + '/check'
NETWORK_PATH = '/v1/student-path?view=today&journey=true&networks=true'
NETWORK_QUERY = r'(?:[?]unit=(?:[1-9]|10))?'
FEEDBACK_READ = '/v1/feedback-read'
FEEDBACK_CHECK = '/v1/feedback-check'
FEEDBACK_ID = '11111111-1111-4111-a111-111111111111'
FEEDBACK_URL = FEEDBACK_CHECK + '?attempt_id=' + FEEDBACK_ID + '&revision=1'
FEEDBACK_UUID = r'[0-9A-Fa-f]{8}(?:-[0-9A-Fa-f]{4}){3}-[0-9A-Fa-f]{12}'
# Positive PostgreSQL int4 without leading zeros. NGINX checks the raw URI
# before any URL decoding and forwards both parameter orders unchanged.
FEEDBACK_REV = (r'(?:[1-9][0-9]{0,8}|1[0-9]{9}|20[0-9]{8}|21[0-3][0-9]{7}|214[0-6][0-9]{6}'
                r'|2147[0-3][0-9]{5}|21474[0-7][0-9]{4}|214748[0-2][0-9]{3}|2147483[0-5][0-9]{2}'
                r'|21474836[0-3][0-9]|214748364[0-7])')
FEEDBACK_QUERY = (f'[?](?:attempt_id={FEEDBACK_UUID}&revision={FEEDBACK_REV}'
                  f'|revision={FEEDBACK_REV}&attempt_id={FEEDBACK_UUID})')
DAILY_CHECK = '/v1/daily-path/check'
EDIT = '/v1/homework-edit'
FLAGS = '/v1/question-flags'
FLAG_REVIEW = FLAGS + '/review'
FLAG_REVIEW_URL = FLAG_REVIEW + '?question_id=9618_s24_12_q1'
DRAFT = '/v1/homework-draft'
DRAFT_QUESTION = r'9618_[sw][0-9]{2}_[1-4][1-3]_q[1-9][0-9]?'
DRAFT_READ = DRAFT + '?question_id=9618_s24_12_q1'
RATING = '/v1/community/rating'
PAPER = '/v1/paper-drill'
PAPER_CHECK = PAPER + '/check'
# Keep legacy Chapter 1 links. A missing chapter always means 1.
PAPER_QUERY = (r'(?:[?](?:chapter=1(?:&unit=[0-6])?|chapter=2(?:&unit=[0-9])?'
               r'|unit=[0-6](?:&chapter=1)?|unit=[0-9]&chapter=2))?')
HISTORY = '/v1/daily-path/history'
# No account selector. Validate calendar dates, the 28-day window and cursor
# range in the API. The edge only forwards these three request shapes.
HISTORY_QUERY = (r'(?:[?]day=[0-9]{4}-[0-9]{2}-[0-9]{2}'
                 r'(?:&step=[012]&before_round=[1-9][0-9]{0,9})?)?')
HISTORY_DAY = HISTORY + '?day=2026-11-19'
HISTORY_PAGE = HISTORY_DAY + '&step=0&before_round=9'


def require(ok, message):
    if not ok:
        raise ValueError(message)


def domain(value):
    host = value.lower()
    labels = host.split('.')
    require(len(host) <= 253 and len(labels) >= 2 and
            all(re.fullmatch(r'[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?', part) for part in labels)
            and re.fullmatch(r'[a-z]{2,63}', labels[-1]), 'Use one ASCII DNS name, no port or wildcard')
    return host


def proxy_rules():
    for method, path in sorted(PAIRS):
        require(not path.startswith(EXCLUDE) and method in ('GET', 'POST', 'PUT', 'DELETE'),
                'Unexpected public route')
        if path == '/':
            continue
        kind = 'account'
        if path in ('/school.js', '/school-catalog.js', '/ui/{asset}'):
            kind = 'public'
        elif path in ('/v1/auth/register', '/v1/auth/login'):
            kind = 'auth'
        # Only single-segment application IDs, no percent-encoded or dot segments.
        pattern = '/'.join('[A-Za-z0-9][A-Za-z0-9_.-]*' if part.startswith('{')
                           else part.replace('.', '[.]') for part in path.split('/'))
        query = {HISTORY: HISTORY_QUERY, NETWORKS: NETWORK_QUERY,
                 NETWORK_CHECK: '', PAPER: PAPER_QUERY, PAPER_CHECK: '', RATING: '',
                 DAILY_CHECK: '', EDIT: '', FLAGS: '', FEEDBACK_READ: ''}.get(path, '(?:[?].*)?')
        if path == FEEDBACK_CHECK:
            query = FEEDBACK_QUERY if method == 'GET' else ''
        if path in (DRAFT, FLAG_REVIEW):
            query = '[?]question_id=' + DRAFT_QUESTION if method == 'GET' else ''
        yield f'        "~^{method}:{pattern}{query}$" {kind};'


def render(host, *, test_ports=None):
    host = domain(host)
    config = (HERE / 'student.conf.in').read_text('utf8')
    values = dict(HOST=host, AUTH=host, ROUTES='\n'.join(proxy_rules()), LISTEN='443',
                  INGRESS='8000', CERT='/etc/school/tls/fullchain.pem', KEY='/etc/school/tls/private.key')
    if test_ports is not None:
        local, api = test_ports
        require(all(type(p) is int and 1024 < p <= 65535 and p not in {8000, 18086}
                    for p in (local, api)) and local != api, 'Invalid local test ports')
        values.update(LISTEN=f'127.0.0.1:{local}', AUTH=f'{host}:{local}', INGRESS=str(api),
                      CERT='test.pem', KEY='test.key')
    for name, value in values.items():
        marker = '@' + name + '@'
        require(marker in config, f'Missing {marker}')
        config = config.replace(marker, value)
    require(not re.search(r'@[A-Z]+@', config), 'Unexpanded template')
    return config


def required_json(contract, path, method, keys, *, optional=frozenset()):
    """Check a strict JSON-only submission with no alternate URL parameters."""
    operation = contract['paths'].get(path, {}).get(method, {})
    body = operation.get('requestBody', {})
    require(body.get('required') and not any(p.get('in') == 'query' for p in operation.get('parameters', [])),
            f'{path} requires a body and no query on {method.upper()}')
    schema = body.get('content', {}).get('application/json', {}).get('schema', {})
    if '$ref' in schema:
        schema = contract['components']['schemas'].get(schema['$ref'].rsplit('/',1)[-1], {})
    fields = schema.get('properties', {})
    require(set(fields) == keys | optional and set(schema.get('required', [])) == keys
            and schema.get('additionalProperties') is False,
            f'Review the allowed fields for {path}')
    return fields


def static_check(compare=False):
    cfg = render('students.invalid')
    private = (HERE / 'private-voice.inc').read_text('utf8')
    expected = [
        'access_log off;', 'error_log /dev/null crit;', 'ssl_reject_handshake on;',
        'ssl_protocols TLSv1.2 TLSv1.3;', 'listen 443 ssl default_server;',
        'client_max_body_size 64k;', 'client_body_buffer_size 128k;', 'proxy_request_buffering on;',
        'proxy_pass http://127.0.0.1:8000;',
        'proxy_pass_request_headers off;', 'proxy_buffering off;', 'proxy_cache off;',
        'add_header Cache-Control $cache_control always;', 'proxy_hide_header Cache-Control;',
        'default "no-store";',
        '"~^GET:/ui/bundle\\.[a-f0-9]{12}\\.(?:css|js)$" "public, max-age=31536000, immutable";',
        'proxy_set_header Authorization "";', 'proxy_set_header X-CS-Workspace "";',
        'proxy_set_header X-CS-Session-Tag $http_x_cs_session_tag;',
        'if ($http_authorization != "") { return 403; }',
        'if ($http_x_cs_workspace != "") { return 403; }',
        'if ($origin_ok = 0) { return 403; }', 'if ($need_login) { return 401; }',
        'if ($student_route = deny) { return 404; }', 'limit_req zone=student_login',
        'if ($http_host != "students.invalid")', 'if ($ssl_server_name != "students.invalid")',
    ]
    for check in expected:
        require(check in cfg, f'Missing guard: {check}')
    require(cfg.count('proxy_pass ') == 1 and cfg.count('listen ') == 2 and
            cfg.count('access_log ') == 1 and cfg.count('error_log ') == 1 and
            'include ' not in cfg and '18086' not in cfg, 'Unexpected upstream or logging')
    rules = [(re.compile(rule), target) for rule, target in
             re.findall(r'"~([^"]+)" (account|public|auth);', cfg)]
    require(len(rules) == len(PAIRS), 'Missing path guards')
    def decision(method, url):
        return next((kind for regex, kind in rules if regex.fullmatch(method+':'+url)), 'deny')
    for method, path in PAIRS:
        sample = re.sub(r'{\w+}', 'abc-123', path)
        expected = ('auth' if path.startswith('/v1/auth/') else
                    'account' if path.startswith('/v1/') else 'public')
        if path in (DRAFT, FLAG_REVIEW) and method == 'GET':
            sample = DRAFT_READ if path == DRAFT else FLAG_REVIEW_URL
        if path == FEEDBACK_CHECK and method == 'GET':
            sample = FEEDBACK_URL
        require(decision(method, sample) == expected, f'Route mismatch: {path}')
    for ext in ('css', 'js'):
        require(decision('GET', '/ui/homework-editor.' + ext) == 'public', 'Homework editor asset blocked')
        require(decision('GET', '/ui/feedback-check.' + ext) == 'public', 'Feedback check asset blocked')
        require(decision('GET', '/ui/flag-review.' + ext) == 'public', 'Flag review asset blocked')
    require(decision('GET', FLAG_REVIEW + '?question_id=9618_w24_43_q99') == 'account',
            'Flag comparison requires a student session')
    for revision in (1, 12, 123456789, 1000000000, 2000000000, 2147483646, 2147483647):
        for query in (f'attempt_id={FEEDBACK_ID}&revision={revision}',
                      f'revision={revision}&attempt_id={FEEDBACK_ID.upper()}'):
            require(decision('GET', FEEDBACK_CHECK + '?' + query) == 'account',
                    'Feedback checks require the learner session')
    require(decision('GET', DRAFT + '?question_id=9618_w24_43_q99') == 'account',
            'Homework drafts require a student session')
    require(decision('GET', '/v1/followups?checks=true') == 'account',
            'Unread feedback requires a student session')
    require(decision('GET', WARMUP) == 'account', 'Warm-up requires the student account route')
    for url in [NETWORK_PATH] + [NETWORKS + f'?unit={n}' for n in range(1, 11)]:
        require(decision('GET', url) == 'account', 'Network lessons must require a student session')
    for chapter, limit in ((1, 6), (2, 9)):
        prefix = PAPER + f'?chapter={chapter}'
        require(decision('GET', prefix) == 'account', 'Drill overview requires a session')
        for unit in range(limit + 1):
            legacy = PAPER + f'?unit={unit}'
            queries = [prefix + f'&unit={unit}', legacy + f'&chapter={chapter}']
            if chapter == 1:
                queries.append(legacy)
            for url in queries:
                require(decision('GET', url) == 'account', 'Paper practice requires a student session')
    for url in (HISTORY, HISTORY_DAY, HISTORY_PAGE, HISTORY_DAY + '&step=1&before_round=1',
                HISTORY_DAY + '&step=2&before_round=2147483647'):
        require(decision('GET', url) == 'account', 'Daily history must require a student session')
    private_paths = ['/?view=teacher', '/?view=student', '/health/ready', '/v1/teacher/queue',
              '/v1/teacher/daily-path/history', TEACHER_REVIEW,
              '/v1/teacher/quick-checks', '/v1/teacher/quick-checks/id/cancel',
              '/v1/teacher/invites', '/v1/voice/stream', '/v1/voice/tickets', '/v1/new',
              '/v1/attempts/../teacher/queue', '/ui/../school.js', '/v1/%74eacher/queue']
    denied = [(method, path) for path in private_paths for method in ('GET','POST','DELETE','PUT')]
    denied.extend((method, path) for path in (HISTORY, HISTORY_PAGE)
                  for method in ('POST', 'PUT', 'PATCH', 'DELETE'))
    denied.extend(('GET', url) for url in (
        HISTORY + '/learner', HISTORY + '?day=', HISTORY + '?day=2026-1-2',
        HISTORY + '?step=0&before_round=9', HISTORY_DAY + '&learner_id=other',
        HISTORY_DAY + '&day=2026-11-18', HISTORY_DAY + '&step=0', HISTORY_DAY + '&before_round=9',
        HISTORY_DAY + '&step=3&before_round=9', HISTORY_DAY + '&step=2&before_round=0',
        HISTORY_DAY + '&step=0&before_round=09', HISTORY_DAY + '&before_round=9&step=0',
        HISTORY_PAGE + '&step=1', HISTORY_PAGE + '&before_round=3',
    ))
    denied.extend((method, path) for path, valid in ((NETWORKS, 'GET'), (NETWORK_CHECK, 'POST'))
                  for method in ('GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD') if method != valid)
    denied.extend(('GET', NETWORKS + suffix) for suffix in (
        '/', '?unit=', '?unit=0', '?unit=11', '?unit=01', '?unit=1&unit=2',
        '?unit=1&learner_id=other', '?tenant_id=other', '/summary', '/check?unit=1',
    ))
    denied.extend(('POST', NETWORK_CHECK + suffix) for suffix in (
        '/', '?unit=1', '?learner_id=other', '?tenant_id=other',
    ))
    denied.extend((method, '/v1/chapters/' + suffix) for method, suffix in (
        ('GET', '1'), ('POST', '1/check'), ('GET', '3'), ('POST', '3/check'),
    ))
    denied.extend((method, path) for path, valid in ((PAPER, 'GET'), (PAPER_CHECK, 'POST'))
                  for method in ('GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD') if method != valid)
    denied.extend(('GET', PAPER + suffix) for suffix in (
        '/', '?chapter=', '?chapter=0', '?chapter=3', '?chapter=02', '?unit=', '?unit=7',
        '?chapter=1&unit=7', '?unit=9&chapter=1', '?chapter=2&unit=10', '?chapter=2&unit=01',
        '?chapter=2&unit=101', '?chapter=2&chapter=1', '?unit=1&unit=2',
        '?chapter=2&unit=1&learner_id=other', '?tenant_id=other',
    ))
    denied.extend(('POST', PAPER_CHECK + suffix) for suffix in (
        '/', '?chapter=2', '?unit=1', '?learner_id=other',
    ))
    denied.extend((method, RATING) for method in ('GET', 'PUT', 'PATCH', 'DELETE', 'HEAD'))
    denied.extend(('POST', RATING + suffix) for suffix in (
        '/', '?stars=5', '?question_id=abc', '?learner_id=other', '?tenant_id=other',
    ))
    denied.extend((method, DRAFT) for method in ('POST','DELETE','PATCH','HEAD'))
    denied.extend((method, FLAG_REVIEW_URL) for method in ('POST','PUT','DELETE','PATCH','HEAD'))
    for endpoint, valid_read in ((DRAFT, DRAFT_READ), (FLAG_REVIEW, FLAG_REVIEW_URL)):
        denied.extend(('GET', endpoint + suffix) for suffix in (
            '', '/', '?question_id=', '?answer=synthetic', '?question_id=unknown',
            '?question_id=9618_m24_12_q1', '?question_id=9618_S24_12_q1',
            '?question_id=9618_s24_14_q1', '?question_id=9618_s24_52_q1',
            '?question_id=9618_s24_12_q0', '?question_id=9618_s24_12_q01', '?question_id=9618_s24_12_q100',
        ))
        denied.extend(('GET', valid_read + suffix) for suffix in (
            '&question_id=9618_w24_43_q9', '&learner_id=other', '&tenant_id=other', '&answer=synthetic',
        ))
    denied.extend(('PUT', DRAFT + suffix) for suffix in (
        '?question_id=9618_s24_12_q1', '?learner_id=other', '?tenant_id=other', '?answer=synthetic',
    ))
    for endpoint, methods in ((DAILY_CHECK, ('GET','PUT','DELETE','PATCH','HEAD')),
                              (EDIT, ('GET','POST','DELETE','PATCH','HEAD')),
                              (FLAGS, ('POST','DELETE','PATCH','HEAD'))):
        denied.extend((method, endpoint) for method in methods)
    for method, endpoint in (('POST',DAILY_CHECK), ('PUT',EDIT), ('GET',FLAGS), ('PUT',FLAGS)):
        denied.extend((method, endpoint + suffix) for suffix in (
            '/', '?learner_id=other', '?tenant_id=other', '?answer=synthetic'))
    denied.extend([('PUT',EDIT+'?revision=0'), ('PUT',EDIT+'?attempt_id='+FEEDBACK_ID),
                   ('GET',FLAGS+'?question_id=9618_s24_12_q1'), ('PUT',FLAGS+'?flagged=true'),
                   ('POST',DAILY_CHECK+'?start_variant=1073741824')])
    denied.extend((method, FEEDBACK_READ) for method in ('GET','POST','DELETE','PATCH','HEAD'))
    denied.extend(('PUT', FEEDBACK_READ + suffix) for suffix in (
        '/', '?attempt_id=11111111-1111-4111-a111-111111111111', '?revision=1',
        '?learner_id=other', '?tenant_id=other',
    ))
    denied.extend((method, FEEDBACK_CHECK) for method in ('PUT','DELETE','PATCH','HEAD'))
    denied.extend(('GET', FEEDBACK_CHECK + suffix) for suffix in (
        '', '/', '?revision=1', '?attempt_id=' + FEEDBACK_ID, '?attempt_id=other&revision=1',
        '?attempt_id=' + FEEDBACK_ID.replace('-', '') + '&revision=1',
    ))
    denied.extend(('GET', FEEDBACK_URL[:-1] + suffix) for suffix in (
        '0', '01', '2147483648', '3000000000', '1&revision=2', '1&attempt_id=' + FEEDBACK_ID,
        '1&learner_id=other', '1&tenant_id=other', '1&answer=1',
    ))
    denied.extend(('POST', FEEDBACK_CHECK + suffix) for suffix in (
        '/', '?attempt_id=' + FEEDBACK_ID, '?revision=1', '?learner_id=other',
        '?tenant_id=other', '?answer=1', '?token=synthetic',
    ))
    for method, path in denied:
        require(decision(method, path) == 'deny', f'Unexpected student route: {method} {path}')
    for token in ('/v1/voice/stream', 'proxy_set_header Connection upgrade;',
                  'proxy_set_header Sec-WebSocket-Protocol $http_sec_websocket_protocol;'):
        require(token in private, 'Incomplete private WebSocket snippet')
    if compare:
        sys.path.insert(0, str(HERE.parents[1]))
        import asyncio
        from production_api import app, ui_asset
        web = HERE.parents[1] / 'web'
        page = (web / 'school.html').read_text('utf8')
        # The wildcard UI route alone cannot prove an asset is in the build
        # or that the application actually allows the browser to load it.
        for ext, mime in (('js','text/javascript'), ('css','text/css')):
            name = 'flag-review.' + ext
            source = web / 'school-ui' / name
            response = asyncio.run(ui_asset(name))
            require(response.path == source and response.media_type == mime and source.is_file()
                    and source.stat().st_size and f'"/ui/{name}"' in page,
                    f'Check the flag review asset and school page reference for {name}')
        contract = app.openapi()
        paths = contract['paths']
        require(set(paths.get(TEACHER_REVIEW, {})) == {'get'},
                'Expected a read-only teacher daily review on the private service')
        params = paths.get('/v1/recall', {}).get('get', {}).get('parameters', [])
        warmup = next((p for p in params if p.get('in') == 'query' and p.get('name') == 'warmup'), {})
        schema = warmup.get('schema', {})
        require(not warmup.get('required') and schema.get('type') == 'boolean' and schema.get('default') is False,
                'Expected opt-in warmup query on the student recall route')
        params = paths.get('/v1/student-path', {}).get('get', {}).get('parameters', [])
        networks = next((p for p in params if p.get('in') == 'query' and p.get('name') == 'networks'), {})
        schema = networks.get('schema', {})
        require(not networks.get('required') and schema.get('type') == 'boolean' and schema.get('default') is False,
                'Expected opt-in networks query on the student path')
        params = [p for p in paths.get(NETWORKS, {}).get('get', {}).get('parameters', []) if p.get('in') == 'query']
        require(len(params) == 1 and params[0]['name'] == 'unit' and not params[0].get('required'),
                'Network lessons accept one optional unit selector')
        schema = params[0]['schema']
        require(any(p.get('type') == 'integer' and p.get('minimum') == 1 and p.get('maximum') == 10
                    for p in schema.get('anyOf', [schema])), 'Check network unit bounds before release')
        check = paths.get(NETWORK_CHECK, {}).get('post', {})
        require(check.get('requestBody', {}).get('required') and
                not any(p.get('in') == 'query' for p in check.get('parameters', [])),
                'Network submissions require a body and no query')
        params = {p['name']:p.get('schema', {}) for p in paths.get(PAPER, {}).get('get', {}).get('parameters', [])
                  if p.get('in') == 'query' and not p.get('required')}
        require(set(params)=={'chapter','unit'}, 'Review the drill selectors')
        for name, low, high, default in (('chapter',1,2,1),('unit',0,9,0)):
            s = params[name]
            require((s.get('type'),s.get('minimum'),s.get('maximum'),s.get('default')) ==
                    ('integer',low,high,default), 'Check paper practice query bounds before release')
        check = paths.get(PAPER_CHECK, {}).get('post', {})
        require(check.get('requestBody', {}).get('required') and
                not any(p.get('in') == 'query' for p in check.get('parameters', [])),
                'Paper submissions require a body and no query')
        rating = paths.get(RATING, {}).get('post', {})
        require(rating.get('requestBody', {}).get('required') and
                not any(p.get('in') == 'query' for p in rating.get('parameters', [])),
                'Ratings require a body and no query')
        require(set(paths.get(FLAG_REVIEW, {})) == {'get'}, 'Flag review must be read-only')
        for path in (DRAFT, FLAG_REVIEW):
            read = paths.get(path, {}).get('get', {})
            params = [p for p in read.get('parameters', []) if p.get('in') == 'query']
            require('requestBody' not in read and len(params) == 1 and params[0]['name'] == 'question_id'
                    and params[0].get('required') and params[0]['schema'].get('pattern') == '^' + DRAFT_QUESTION + '$',
                    f'{path} requires exactly one supported question identifier and no request body')
        fields = required_json(contract, DRAFT, 'put', {'question_id','version','answer'})
        require(fields['question_id'].get('pattern') == '^' + DRAFT_QUESTION + '$'
                and fields['version'].get('pattern') == '^[0-9a-f]{64}$'
                and fields['answer'].get('maxLength') == 12000,
                'Review the private homework save contract and body size before release')
        fields = required_json(contract, DAILY_CHECK, 'post',
                               {'day','index','topic','tries','answer','request_id'},
                               optional={'quick','start_variant'})
        selector = fields['start_variant']
        require(any((p.get('type'), p.get('minimum'), p.get('maximum')) == ('integer',1073741824,1073742847)
                    for p in selector.get('anyOf',[selector])),
                'Review the selected daily variant bounds')
        fields = required_json(contract, EDIT, 'put', {'attempt_id','revision','request_id','answer'})
        require(fields['attempt_id'].get('format') == 'uuid' and fields['request_id'].get('format') == 'uuid'
                and fields['revision'].get('type') == 'integer' and fields['revision'].get('minimum') == 0
                and fields['answer'].get('type') == 'string' and fields['answer'].get('minLength') == 1
                and fields['answer'].get('maxLength') == 12000, 'Review the homework edit contract')
        flags = paths.get(FLAGS,{})
        require(set(flags) == {'get','put'} and not any(p.get('in') == 'query'
                for p in flags['get'].get('parameters', [])), 'Question flags require the current student')
        fields = required_json(contract, FLAGS, 'put', {'question_id','flagged'})
        require(fields['flagged'].get('type') == 'boolean'
                and fields['question_id'].get('pattern') == '^'+DRAFT_QUESTION+'$',
                'Review the private question flag contract')
        fields = required_json(contract, '/v1/teacher/reviews/{attempt_id}', 'put',
                               {'previous_revision','score','feedback'}, optional={'answer_revision','part_scores'})
        require(fields['answer_revision'].get('type') == 'integer'
                and fields['answer_revision'].get('minimum') == fields['answer_revision'].get('default') == 0,
                'Review the marked submission revision guard')
        fields = required_json(contract, FEEDBACK_READ, 'put', {'attempt_id','revision'})
        require(fields['attempt_id'].get('format') == 'uuid'
                and fields['revision'].get('type') == 'integer'
                and fields['revision'].get('minimum') == 1 and fields['revision'].get('maximum') == 2147483647,
                'Review the feedback acknowledgement contract')
        checks = paths.get(FEEDBACK_CHECK, {})
        selectors = {p['name']:p for p in checks.get('get', {}).get('parameters', [])
                     if p.get('in') == 'query'}
        require(set(selectors) == {'attempt_id','revision'} and all(p.get('required') for p in selectors.values()),
                'A feedback check requires an attempt and a revision')
        rev = selectors['revision']['schema']
        require(selectors['attempt_id']['schema'].get('format') == 'uuid'
                and (rev.get('type'),rev.get('minimum'),rev.get('maximum')) == ('integer',1,2147483647),
                'Review feedback check selectors before release')
        fields = required_json(contract, FEEDBACK_CHECK, 'post',
                               {'attempt_id','revision','request_id','token','answer'})
        require(fields['attempt_id'].get('format') == 'uuid'
                and fields['request_id'].get('format') == 'uuid'
                and fields['answer'].get('type') == 'string' and fields['answer'].get('enum') == ['1','2','3']
                and fields['token'].get('pattern') == '^[0-9a-f]{64}$'
                and fields['revision'].get('type') == 'integer'
                and fields['revision'].get('minimum') == 1 and fields['revision'].get('maximum') == 2147483647,
                'Review the feedback check contract')
        known = {(v.upper(), p) for p, verbs in paths.items() if not p.startswith(EXCLUDE) for v in verbs}
        require(known == PAIRS, f'Review route changes before release: {sorted(known ^ PAIRS)}')
    return dict(allowed_methods_and_paths=len(PAIRS), denied_checks=len(denied),
                compared_with_fastapi=compare, rendered_only=True, network_calls=0)


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--routes', action='store_true', help='Compare the checked list with the installed application')
    parser.add_argument('--render', metavar='STUDENT_DNS', help='Write a complete server config to stdout')
    args=parser.parse_args()
    result=static_check(args.routes)
    if args.render:
        print(render(args.render), end='')
    else:
        print(json.dumps(result))


if __name__=='__main__':
    main()
