"""Linux-only smoke test. Local synthetic HTTP and TLS, without DNS or deployment."""
import argparse
from http.client import HTTPResponse
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
import os
import re
from pathlib import Path
import secrets
import shutil
import socket
import ssl
import subprocess
import tempfile
import threading
import time

from preflight import (DAILY_CHECK, EDIT, FLAGS, FLAG_REVIEW, FLAG_REVIEW_URL,
                       DRAFT, DRAFT_READ, FEEDBACK_CHECK, FEEDBACK_ID, FEEDBACK_READ, FEEDBACK_URL,
                       HERE, HISTORY, HISTORY_DAY, HISTORY_PAGE, NETWORK_CHECK, NETWORK_PATH,
                       NETWORKS, PAPER, PAPER_CHECK, RATING, TEACHER_REVIEW, WARMUP, render, require, static_check)

HOST = 'students.invalid'
IP = '127.0.0.1'


class Fixture(BaseHTTPRequestHandler):
    protocol_version = 'HTTP/1.1'

    def log_message(self, *args):
        pass

    def do_GET(self):
        data=self.rfile.read(int(self.headers.get('Content-Length',0)))
        self.server.seen.append((self.command,self.path,self.headers,data))
        if self.path=='/v1/attempt-events':
            self.send_response(200)
            self.send_header('Content-Type','text/event-stream')
            self.send_header('Connection','close')
            self.end_headers()
            self.wfile.write(b'data: first\n\n')
            self.wfile.flush()
            # If proxy buffering delays the first event until the second is
            # released, the TLS client times out and the test fails.
            self.server.release.wait(timeout=6)
            self.wfile.write(b'data: second\n\n')
            self.close_connection=True
            return
        if self.path=='/v1/voice/stream':
            self.send_response(101)
            self.send_header('Connection','Upgrade')
            self.send_header('Upgrade','websocket')
            self.send_header('Sec-WebSocket-Protocol','cs.voice.v2')
            self.end_headers()
            self.close_connection=True
            return
        self.send_response(200)
        self.send_header('Content-Length','2')
        if self.path.startswith('/v1/auth/'):
            self.send_header('Set-Cookie','cs_study=dummy; Secure; HttpOnly; SameSite=Strict; Path=/')
        self.end_headers()
        self.wfile.write(b'ok')

    do_POST=do_PUT=do_DELETE=do_GET


def open_port():
    with socket.socket() as s:
        s.bind((IP,0))
        return s.getsockname()[1]


def trial(tmp, nginx, openssl, api):
    # No production paths or credentials are referenced by the test process.
    public,private=open_port(),open_port()
    require(public!=private and private not in (8000,18086),'Retry to allocate local ports')
    upstream=api.server_port
    conf=render(HOST,test_ports=(public,upstream))
    identity=''
    if os.geteuid()==0:
        import pwd,grp
        user=pwd.getpwnam('nobody')
        identity=f'user nobody {grp.getgrgid(user.pw_gid).gr_name};\n'
    private_conf=(HERE/'private-voice.inc').read_text('utf8').replace('127.0.0.1:8000',f'{IP}:{upstream}')
    test_only=f'''
    server {{
        listen {IP}:{private} ssl;
        server_name {HOST};
        ssl_certificate test.pem;
        ssl_certificate_key test.key;
        {private_conf}
        location / {{ return 404; }}
    }}
}}
'''
    cfg=identity+conf.rstrip()[:-1]+test_only
    require(all(x.strip().startswith('listen 127.0.0.1:') for x in cfg.splitlines()
                if x.strip().startswith('listen ')), 'Non-loopback listener')
    require(cfg.count('proxy_pass http://127.0.0.1:'+str(upstream)+';')==2,'Invalid test upstream')
    (tmp/'fixture.conf').write_text(cfg,'utf8')
    subprocess.run([openssl,'req','-x509','-newkey','rsa:2048','-nodes','-days','1',
                    '-subj','/CN='+HOST,'-addext','subjectAltName=DNS:'+HOST,
                    '-keyout','test.key','-out','test.pem'],cwd=tmp,check=True,timeout=15,capture_output=True)
    cmd=[nginx,'-p',str(tmp)+'/', '-e','stderr','-c',str(tmp/'fixture.conf')]
    check=subprocess.run(cmd+['-t'],cwd=tmp,capture_output=True,text=True,timeout=10)
    require(check.returncode==0,check.stderr)
    ctx=ssl.SSLContext(ssl.PROTOCOL_TLS_CLIENT)
    ctx.load_verify_locations(cafile=str(tmp/'test.pem'))
    auth=f'{HOST}:{public}'
    origin=f'https://{auth}'
    counts={}
    cookie='cs_study='+secrets.token_urlsafe(32)
    private_protocol='cs.voice.v2, ticket.'+secrets.token_urlsafe(32)
    def connect(port=public,name=HOST):
        raw=socket.create_connection((IP,port),timeout=3)
        return ctx.wrap_socket(raw,server_hostname=name)

    def request(path,code,method='GET',headers=None,body=b'',port=public):
        host=f'{HOST}:{port}'
        before=len(api.seen)
        standard={'Host':host,'Connection':'close','Content-Length':str(len(body))}
        standard.update(headers or {})
        head=''.join(f'{key}: {value}\r\n' for key,value in standard.items())
        with connect(port) as c:
            c.sendall(f'{method} {path} HTTP/1.1\r\n{head}\r\n'.encode('ascii')+body)
            reply=HTTPResponse(c)
            reply.begin()
            require(reply.status in (code if isinstance(code,tuple) else (code,)),
                    f'{method} {path.split("?")[0]} expected {code}, got {reply.status}')
            code=reply.status
            if path=='/v1/attempt-events' and code==200:
                require(reply.readline()==b'data: first\n','First event withheld')
                api.release.set()
                require(b'data: second' in reply.read(),'Second event missing')
            elif code!=101:
                reply.read()
            if port==public and code==200:
                bundle=bool(re.fullmatch(r'/ui/bundle\.[a-f0-9]{12}\.(?:css|js)',path))
                require(reply.getheader('Cache-Control')==
                        ('public, max-age=31536000, immutable' if bundle else 'no-store'),
                        'Caching enabled')
                require(reply.getheader('Strict-Transport-Security'),'HSTS missing')
                if path.startswith('/v1/auth/'):
                    require('Secure; HttpOnly; SameSite=Strict' in reply.getheader('Set-Cookie',''),'Cookie changed')
            if code==302:
                require(reply.getheader('Location')=='/?login=1','Unexpected redirect')
            reply.close()
        require(len(api.seen)==before+int(code in (200,101)), 'Unexpected upstream request')
        counts[code]=counts.get(code,0)+1
        return code

    proc=subprocess.Popen(cmd+['-g','daemon off;'],cwd=tmp,stderr=subprocess.PIPE)
    try:
        deadline=time.monotonic()+5
        while True:
            if proc.poll() is not None:
                raise RuntimeError('Local nginx startup failed')
            try:
                with connect() as client:
                    tls=client.version()
                break
            except ConnectionRefusedError:
                if time.monotonic()>deadline:raise
                time.sleep(.04)
        try:
            with connect(name='outside.invalid'):
                raise RuntimeError('Unknown SNI accepted')
        except ssl.SSLCertVerificationError:
            raise RuntimeError('Wrong-host TLS negotiation reached certificate verification')
        except ssl.SSLError:
            pass
        request('/',302)
        request('/?login=1',200)
        request('/ui/accounts.js',200)
        request('/ui/homework-editor.css',200)
        request('/ui/homework-editor.js',200)
        request('/ui/feedback-check.css',200)
        request('/ui/feedback-check.js',200)
        request('/ui/flag-review.css',200)
        request('/ui/flag-review.js',200)
        request('/school.js',421,headers={'Host':'outside.invalid'})
        for path in ('/?view=teacher','/?view=student','/health/ready','/v1/teacher/queue',
                     '/v1/voice/stream','/v1/new','/v1/%74eacher/queue'):
            request(path,404,headers={'Cookie':cookie})
        request('/v1/teacher/invites',404,'POST',{'Cookie':cookie,'Origin':origin})
        request('/v1/voice/tickets',404,'POST',{'Cookie':cookie,'Origin':origin})
        request('/v1/session',401)
        request('/v1/session',401,headers={'Cookie':'cs_study=short'})
        request(NETWORKS,401)
        for uri in (NETWORK_PATH, NETWORKS, NETWORKS+'?unit=1', NETWORKS+'?unit=10'):
            request(uri,200,headers={'Cookie':cookie})
            require(api.seen[-1][1]==uri, 'Chapter 2 query changed')
        headers={'Cookie':cookie,'Origin':origin,'Content-Type':'application/json'}
        payload=b'{"unit":1,"step":0,"tries":0,"answer":2,"request_id":"11111111-1111-4111-a111-111111111111"}'
        request(NETWORK_CHECK,401,'POST',{'Origin':origin})
        request(NETWORK_CHECK,403,'POST',{'Cookie':cookie})
        request(NETWORK_CHECK,200,'POST',headers,payload)
        method,uri,_,sent=api.seen[-1]
        require((method,uri,sent)==('POST',NETWORK_CHECK,payload),'Chapter 2 submission changed')
        for uri in (NETWORKS+'?unit=11', NETWORKS+'?unit=1&unit=2', NETWORKS+'?learner_id=other',
                    NETWORK_CHECK, '/v1/chapters/3'):
            request(uri,404,headers={'Cookie':cookie})
        for uri in (NETWORKS, NETWORK_CHECK+'?unit=1', NETWORK_CHECK+'?tenant_id=other'):
            request(uri,404,'POST',headers)
        request(PAPER+'?chapter=2&unit=1',401)
        for uri in (PAPER, PAPER+'?unit=6', PAPER+'?chapter=2&unit=0', PAPER+'?chapter=2&unit=9'):
            request(uri,200,headers={'Cookie':cookie})
            require(api.seen[-1][1]==uri, 'Paper practice query changed')
        payload=(b'{"chapter":2,"unit":1,"key":"sample","tries":0,"answer":"abc",'
                 b'"request_id":"11111111-1111-4111-a111-111111111111"}')
        request(PAPER_CHECK,401,'POST',{'Origin':origin})
        request(PAPER_CHECK,403,'POST',{'Cookie':cookie})
        request(PAPER_CHECK,200,'POST',headers,payload)
        method,uri,_,sent=api.seen[-1]
        require((method,uri,sent)==('POST',PAPER_CHECK,payload),'Paper submission changed')
        for suffix in ('?chapter=1&unit=7','?unit=9','?chapter=2&unit=101','?chapter=2&unit=10',
                       '?chapter=2&unit=2&learner_id=other','?chapter=2&chapter=1','?unit=1&unit=2'):
            request(PAPER+suffix,404,headers={'Cookie':cookie})
        request(PAPER_CHECK+'?chapter=2',404,'POST',headers)
        payload=b'{"question_id":"synthetic","stars":4}'
        request(RATING,401,'POST',{'Origin':origin})
        request(RATING,403,'POST',{'Cookie':cookie})
        request(RATING,404,headers={'Cookie':cookie})
        request(RATING+'?stars=5',404,'POST',headers)
        request(RATING+'?learner_id=other',404,'POST',headers)
        request(RATING,200,'POST',headers,payload)
        method,uri,_,sent=api.seen[-1]
        require((method,uri,sent)==('POST',RATING,payload),'Rating submission changed')
        request(DRAFT_READ,401)
        request(DRAFT_READ,200,headers={'Cookie':cookie})
        require(api.seen[-1][1]==DRAFT_READ, 'Draft question selector changed')
        request(DRAFT,401,'PUT',{'Origin':origin})
        request(DRAFT,403,'PUT',{'Cookie':cookie})
        request(DRAFT,404,headers={'Cookie':cookie})
        request(DRAFT_READ+'&learner_id=other',404,headers={'Cookie':cookie})
        request(DRAFT_READ+'&question_id=9618_s24_12_q2',404,headers={'Cookie':cookie})
        request(DRAFT_READ,404,'PUT',headers)
        request(DRAFT+'?answer=synthetic',404,'PUT',headers)
        request(DRAFT,404,'DELETE',headers)
        payload=json.dumps(dict(question_id='9618_s24_12_q1',version='a'*64,
                                answer='\U0001f4dd'*12000),ensure_ascii=False).encode()
        request(DRAFT,200,'PUT',headers,payload)
        method,uri,_,sent=api.seen[-1]
        require((method,uri,sent)==('PUT',DRAFT,payload),'Homework draft changed')
        uri='/v1/followups?checks=true'
        request(uri,401)
        request(uri,200,headers={'Cookie':cookie})
        require(api.seen[-1][1]==uri, 'Follow-up query changed')
        daily=dict(day='2026-12-14',index=0,topic='Synthetic',tries=0,answer='1',
                   request_id=FEEDBACK_ID,quick=True,start_variant=1073741824)
        edit=dict(attempt_id=FEEDBACK_ID,revision=0,request_id=FEEDBACK_ID,answer='\U0001f4dd'*12000)
        flag=dict(question_id='9618_s24_12_q1',flagged=True)
        for endpoint,verb,body in ((DAILY_CHECK,'POST',daily),(EDIT,'PUT',edit),(FLAGS,'PUT',flag)):
            request(endpoint,401,verb,{'Origin':origin})
            request(endpoint,403,verb,{'Cookie':cookie})
            request(endpoint+'?answer=1',404,verb,headers)
            payload=json.dumps(body,ensure_ascii=False).encode()
            request(endpoint,200,verb,headers,payload)
            method,uri,_,sent=api.seen[-1]
            require((method,uri,sent)==(verb,endpoint,payload),'Private student write changed')
        request(FLAGS,401)
        request(FLAGS+'?learner_id=other',404,headers={'Cookie':cookie})
        request(FLAGS,200,headers={'Cookie':cookie})
        require(api.seen[-1][1]==FLAGS, 'Private question flags route changed')
        request(FLAG_REVIEW_URL,401)
        request(FLAG_REVIEW_URL,403,headers={'Cookie':cookie,'Origin':'https://outside.invalid'})
        for uri in (FLAG_REVIEW, FLAG_REVIEW_URL+'&learner_id=other',
                    FLAG_REVIEW_URL+'&question_id=9618_w24_43_q9', FLAG_REVIEW_URL+'&answer=synthetic'):
            request(uri,404,headers={'Cookie':cookie})
        request(FLAG_REVIEW_URL,404,'POST',headers)
        request(FLAG_REVIEW_URL,404,'PUT',headers)
        request(FLAG_REVIEW_URL,200,headers={'Cookie':cookie})
        method,uri,_,sent=api.seen[-1]
        require((method,uri,sent)==('GET',FLAG_REVIEW_URL,b''), 'Flag comparison request changed')
        request(FEEDBACK_READ,401,'PUT',{'Origin':origin})
        request(FEEDBACK_READ,403,'PUT',{'Cookie':cookie})
        request(FEEDBACK_READ,404,headers={'Cookie':cookie})
        request(FEEDBACK_READ,404,'POST',headers)
        request(FEEDBACK_READ+'?revision=1',404,'PUT',headers)
        request(FEEDBACK_READ+'?learner_id=other',404,'PUT',headers)
        payload=b'{"attempt_id":"11111111-1111-4111-a111-111111111111","revision":2}'
        request(FEEDBACK_READ,200,'PUT',headers,payload)
        method,uri,_,sent=api.seen[-1]
        require((method,uri,sent)==('PUT',FEEDBACK_READ,payload),'Feedback acknowledgement changed')
        request(FEEDBACK_URL,401)
        for uri in (FEEDBACK_URL, FEEDBACK_CHECK+'?revision=2147483647&attempt_id='+FEEDBACK_ID.upper()):
            request(uri,200,headers={'Cookie':cookie})
            require(api.seen[-1][1]==uri, 'Feedback check revision changed')
        for uri in (FEEDBACK_CHECK, FEEDBACK_URL+'&revision=2', FEEDBACK_URL+'&learner_id=other',
                    FEEDBACK_URL[:-1]+'2147483648', FEEDBACK_URL[:-1]+'01'):
            request(uri,404,headers={'Cookie':cookie})
        request(FEEDBACK_CHECK,401,'POST',{'Origin':origin})
        request(FEEDBACK_CHECK,403,'POST',{'Cookie':cookie})
        request(FEEDBACK_CHECK,404,'PUT',headers)
        request(FEEDBACK_CHECK+'?answer=1',404,'POST',headers)
        request(FEEDBACK_URL,404,'POST',headers)
        payload=json.dumps(dict(attempt_id=FEEDBACK_ID,revision=1,token='a'*64,answer='1',
                                request_id='22222222-2222-4222-a222-222222222222')).encode()
        request(FEEDBACK_CHECK,200,'POST',headers,payload)
        method,uri,_,sent=api.seen[-1]
        require((method,uri,sent)==('POST',FEEDBACK_CHECK,payload),'Feedback check body changed')
        request(WARMUP,401)
        request(WARMUP,404,'POST',{'Cookie':cookie,'Origin':origin})
        request(WARMUP,200,headers={'Cookie':cookie})
        require(api.seen[-1][1]==WARMUP, 'Warm-up query changed')
        request(HISTORY,401)
        for uri in (HISTORY, HISTORY_DAY, HISTORY_PAGE):
            request(uri,200,headers={'Cookie':cookie})
            require(api.seen[-1][1]==uri,'Daily history query changed')
        for uri in (TEACHER_REVIEW, '/v1/teacher/daily-path/history', HISTORY_DAY+'&learner_id=other',
                    HISTORY_DAY+'&step=0', HISTORY_PAGE+'&before_round=3'):
            request(uri,404,headers={'Cookie':cookie})
        for method in ('POST','PUT','PATCH','DELETE'):
            request(HISTORY_PAGE,404,method,{'Cookie':cookie,'Origin':origin})
        for key,value in (('Authorization','Bearer dummy'),('X-CS-Workspace','teacher'),
                          ('Upgrade','websocket'),('Origin','https://outside.invalid')):
            request('/v1/session',403,headers={'Cookie':cookie,key:value})
        request('/v1/auth/login',403,'POST')
        request('/v1/auth/register',403,'POST',{'Origin':'https://outside.invalid'})
        request('/v1/auth/register',200,'POST',{'Origin':origin,'Content-Type':'application/json'},b'{}')
        require(api.seen[-1][3]==b'{}','Body changed')
        request('/v1/auth/login',200,'POST',{'Origin':origin},b'{}')
        request('/v1/attempts',413,'POST',{'Origin':origin,'Cookie':cookie},b'x'*65537)
        request('/v1/attempts',200,'POST',{'Origin':origin,'Cookie':cookie},b'y'*65536)
        require(len(api.seen[-1][3])==65536,'Body length mismatch')
        uri='/v1/community/active-cards?ids=a&ids=b'
        request(uri,200,headers={'Cookie':'other=private; '+cookie,'X-CS-Session-Tag':'demo',
                                 'X-Forwarded-For':'untrusted','X-Original-URL':'/v1/teacher/queue'})
        _,seen,h,_=api.seen[-1]
        require(seen==uri and h['Host']==auth and h['Cookie']==cookie and h['X-CS-Session-Tag']=='demo',
                'Authority, session or repeated query changed')
        require(not h['X-Forwarded-For'] and not h['X-Original-URL'],'Untrusted headers forwarded')
        request('/v1/attempt-events',200,headers={'Cookie':cookie,'Accept':'text/event-stream'})
        request('/v1/session',200,'DELETE',{'Cookie':cookie,'Origin':origin})
        for _ in range(12):
            # A short login burst must eventually be limited at the edge.
            if request('/v1/auth/login',(200,429),'POST',{'Origin':origin},b'{}')==429:
                break
        else:
            raise RuntimeError('No login throttling')
        ws={'Connection':'Upgrade','Upgrade':'websocket','Origin':f'https://{HOST}:{private}',
            'Sec-WebSocket-Protocol':private_protocol,'Cookie':cookie}
        request('/v1/voice/stream',403,headers=dict(ws,Origin='https://outside.invalid'),port=private)
        request('/v1/voice/stream',101,headers=ws,port=private)
        h=api.seen[-1][2]
        require(h['Sec-WebSocket-Protocol']==private_protocol and not h['Cookie'] and
                h['Upgrade']=='websocket','Private WebSocket header handling')
    finally:
        api.release.set()
        if proc.poll() is None:
            proc.terminate()
            proc.wait(8)
        proc.stderr.close()
    return dict(syntax_ok=True,student_https=tls,foreign_sni_rejected=True,login_limit=True,
                network_query_and_body=True,paper_query_and_body=True,rating_body=True,private_upgrade_headers=True,
                homework_query_and_body=True,homework_assets=True,feedback_read_body=True,
                homework_edit_body=True,question_flags_verified=True,daily_variant_body=True,
                flag_review_assets=True,flag_review_query=True,
                feedback_check_assets=True,feedback_check_query_and_body=True,
                sse_unbuffered=True,observed_statuses=counts,
                synthetic_upstream=True,non_loopback_connections=0)


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--nginx',default='nginx')
    parser.add_argument('--openssl',default='openssl')
    args=parser.parse_args()
    paths=[shutil.which(x) for x in (args.nginx,args.openssl)]
    require(all(paths),'Install nginx and openssl locally before testing')
    static_check()
    with tempfile.TemporaryDirectory(prefix='cs-edge-') as folder, ThreadingHTTPServer((IP,0),Fixture) as api:
        api.seen=[]
        api.release=threading.Event()
        t=threading.Thread(target=api.serve_forever,daemon=True)
        t.start()
        try:
            print(json.dumps(trial(Path(folder),*paths,api)))
        finally:
            api.shutdown()
            t.join(5)


if __name__=='__main__':
    main()
