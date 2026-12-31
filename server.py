"""Loopback HTTP service. Legacy demo or authenticated synthetic pilot; no public deployment."""
import argparse,json,math,sqlite3
from http.server import BaseHTTPRequestHandler,ThreadingHTTPServer
from pathlib import Path
from http.cookies import SimpleCookie
from urllib.parse import urlsplit,parse_qs
from platform_core import init,student_view,teacher_view,submit,review
from tutor import ask,history,question_ask,question_history,live_context,register_live,save_live
from model_gateway import OpenAIGateway,GatewayError
from learning_memory import plan,set_preferences
from class_dashboard import overview
from lesson_plan import draft as lesson_draft
import activity,drafts,study_planner,teacher_knowledge,misconception_mining,adaptive_teaching
from platform_core import db
from threading import Lock,RLock
from collections import defaultdict
from contextlib import nullcontext
ROOT=Path(__file__).parent
ROLES={'student-a','student-b','teacher'}

def _loads_no_duplicates(data):
    # Match production: duplicate keys are ambiguous, never silently last-wins.
    def unique(pairs):
        keys=[key for key,_ in pairs]
        if len(set(keys))!=len(keys):raise ValueError('Duplicate JSON field')
        return dict(pairs)
    return json.loads(data,object_pairs_hook=unique)

def _json_safe(value,_depth=0):
    # Corrupt rows can carry inf/NaN, BLOBs, lone surrogates or absurd
    # nesting; degrade those fields to null/replacement text instead of
    # invalid JSON or a TypeError/RecursionError that 503s the whole view.
    if _depth>100:return None
    if isinstance(value,float):return value if math.isfinite(value) else None
    if isinstance(value,bytes):return None
    if isinstance(value,str):
        try:value.encode('utf-8')
        except UnicodeEncodeError:return value.encode('utf-8','replace').decode('utf-8')
        return value
    if isinstance(value,dict):
        out={}
        for k,v in value.items():
            if isinstance(k,str):key=_json_safe(k,_depth+1)
            elif isinstance(k,bytes):key=k.decode('utf-8','replace')
            elif isinstance(k,float) and not math.isfinite(k):key='null'
            elif k is None or isinstance(k,(int,bool,float)):key=k
            else:key=str(k)
            out[key]=_json_safe(v,_depth+1)
        return out
    if isinstance(value,(list,tuple)):return [_json_safe(v,_depth+1) for v in value]
    if value is None or isinstance(value,(int,bool)):return value
    return str(value)

def handler(default_db, port, gateway=None, identity=None):
    if identity is not None and gateway is not None:raise ValueError('External API disabled in authenticated pilot')
    class_locks={};class_locks_guard=Lock()
    def class_lock(class_id):
        with class_locks_guard:
            return class_locks.setdefault(class_id,RLock())
    demo_locks={role:RLock() for role in ROLES}
    class Handler(BaseHTTPRequestHandler):
        # A stalled client must not pin a thread (and the class/role lock
        # held while responding) forever; processing time is unaffected.
        timeout=30
        def allowed(self):return self.headers.get('Host','').lower() in {f'127.0.0.1:{port}',f'localhost:{port}'}
        def respond(self,code,payload,ctype='application/json; charset=utf-8',extra=()):
            b=payload if isinstance(payload,bytes) else json.dumps(_json_safe(payload),ensure_ascii=False,allow_nan=False).encode()
            self.send_response(code);self.send_header('Content-Type',ctype);self.send_header('Content-Length',str(len(b)));self.send_header('Cache-Control','no-store');self.send_header('X-Content-Type-Options','nosniff');self.send_header('Referrer-Policy','no-referrer');self.send_header('Content-Security-Policy',"default-src 'self'; script-src 'self'; style-src 'self'; frame-ancestors 'none'; base-uri 'none'")
            for k,v in extra:self.send_header(k,v)
            self.end_headers();self.wfile.write(b)
        def cookie(self,name):
            try:return SimpleCookie(self.headers.get('Cookie',''))[name].value
            except (KeyError,ValueError):return None
        def identify(self):
            self.principal=identity.session(self.cookie('pilot_session')) if identity else None
            self.roster=identity.roster(self.principal['class_id']) if self.principal else (() if identity else ('student-a','student-b'))
            self.db_path=identity.class_path(self.principal['class_id']) if self.principal else default_db
            # Serialize class mutations across teacher/student requests; demo preserves per-user locks.
            self.locks={role:class_lock(self.principal['class_id']) for role in (*self.roster,'teacher')} if self.principal else ({} if identity else demo_locks)
        def role(self):
            if identity:return ('teacher' if self.principal['kind']=='teacher' else self.principal['username']) if self.principal else None
            try:
                cookies=SimpleCookie(self.headers.get('Cookie','')); role=cookies['demo_role'].value
                return role if role in ROLES else None
            except (KeyError,ValueError):return None
        def do_GET(self):
            try:self._get()
            except (OSError,sqlite3.Error,RecursionError,ValueError,TypeError,KeyError,AttributeError,IndexError,ZeroDivisionError):
                try:self.respond(503,{'error':'Local service unavailable'})
                except OSError:pass
        def do_POST(self):
            try:self._post()
            except (OSError,sqlite3.Error,RecursionError,AttributeError,IndexError,ZeroDivisionError):
                try:self.respond(503,{'error':'Local service unavailable'})
                except OSError:pass
        def _get(self):
            if not self.allowed():return self.respond(403,{'error':'Local demo only'})
            path=urlsplit(self.path).path
            self.identify();db_path=self.db_path;locks=self.locks
            if not identity and path.startswith('/demo/') and path.split('/')[-1] in ROLES:
                return self.respond(303,b'',extra=[('Location','/'),('Set-Cookie',f'demo_role={path.split("/")[-1]}; HttpOnly; SameSite=Strict; Path=/')])
            assets={'/':('index.html','text/html; charset=utf-8'),'/app.js':('app.js','application/javascript; charset=utf-8'),'/workspace.js':('workspace.js','application/javascript; charset=utf-8'),'/knowledge.js':('knowledge.js','application/javascript; charset=utf-8'),'/editors.js':('editors.js','application/javascript; charset=utf-8'),'/live.js':('live.js','application/javascript; charset=utf-8'),'/style.css':('style.css','text/css; charset=utf-8'),'/favicon.svg':('school-ui/bit-stack.svg','image/svg+xml')}
            if identity and path=='/':return self.respond(200,(ROOT/'web'/'pilot.html').read_bytes(),'text/html; charset=utf-8')
            if path=='/pilot.js':return self.respond(200,(ROOT/'web'/'pilot.js').read_bytes(),'application/javascript; charset=utf-8')
            if path in assets:
                f,t=assets[path];return self.respond(200,(ROOT/'web'/f).read_bytes(),t)
            with locks.get(self.role(),nullcontext()):
                if path=='/api/session':return self.respond(200,{'authenticated':self.principal is not None,'account':self.principal})
                if path=='/api/view':
                    role=self.role()
                    if role=='teacher':
                        with db(db_path) as c:questions=[dict(r) for r in c.execute('SELECT id,prompt FROM questions ORDER BY id')]
                        return self.respond(200,{'role':role,'attempts':teacher_view(db_path),'questions':questions,'activities':activity.teacher_list(db_path),'activities_available':gateway is None,'roster':list(identity.active_roster(self.principal['class_id']) if identity else self.roster),'authenticated_pilot':identity is not None})
                    if role in self.roster:
                        with locks[role]:
                            a=activity.view(db_path,role);v=student_view(db_path,role)
                            if a:
                                ids={q['question_id'] for q in a['questions']}
                                v={'learner':role,'questions':[q for q in v['questions'] if q['id'] in ids] if a['started'] is not None else [],'attempts':[],'topics':[],'untagged_count':0}
                            return self.respond(200,{'role':role,'activity':a,'live_available':gateway is not None,'tutor_mode':'openai_synthetic_demo' if gateway else 'scripted_demo','drafts':drafts.get(db_path,role,a['id'] if a else None) if not a or a['started'] is not None else {},**v})
                    return self.respond(200,{'role':None})
                if path=='/api/teaching-strategies':
                    if self.role()!='teacher':return self.respond(403,{'error':'Teacher only'})
                    return self.respond(200,adaptive_teaching.dashboard(db_path,self.roster))
                if path=='/api/teacher-knowledge':
                    if self.role()!='teacher':return self.respond(403,{'error':'Teacher only'})
                    return self.respond(200,teacher_knowledge.dashboard(db_path))
                if path=='/api/class-overview':
                    if self.role()!='teacher':return self.respond(403,{'error':'Teacher only'})
                    data=overview(db_path,self.roster) if self.roster else {'roster':[],'types':[],'reteach_priorities':[],'submissions':0,'pending_reviews':0,'note':'No students enrolled.'};return self.respond(200,{**data,'lesson_plan':lesson_draft(data)})
                if path=='/api/runtime-summary' and self.role()=='teacher':
                    return self.respond(200,{**gateway.runtime.report(),'tool_calling_enabled':gateway.tool_calling,'tool_activity':gateway.tool_stats.report()} if gateway else {'scope':'disabled','notes':['External model calls disabled in this mode. No provider usage measured.']})
                if path=='/api/eval-summary' and self.role()=='teacher':
                    from eval_dashboard import summary
                    try:payload=summary()
                    except (OSError,ValueError,KeyError,TypeError):return self.respond(503,{'error':'Evaluation summary unavailable'})
                    return self.respond(200,payload)
                if path=='/api/study-summary' and self.role()=='teacher':
                    return self.respond(200,study_planner.class_summary(db_path,self.roster))
                if path=='/api/study-session' and self.role() in self.roster:
                    if activity.view(db_path,self.role()):return self.respond(403,{'error':'Finish the assigned activity first'})
                    return self.respond(200,study_planner.view(db_path,self.role()))
                if path=='/api/learning-plan' and self.role() in self.roster:
                    if activity.view(db_path,self.role()):return self.respond(403,{'error':'Finish the assigned activity first'})
                    return self.respond(200,plan(db_path,self.role()))
                if path=='/api/tutor' and self.role() in self.roster:
                    if activity.view(db_path,self.role()):return self.respond(403,{'error':'Attempt history is locked during an activity'})
                    try:return self.respond(200,{'turns':history(db_path,self.role(),parse_qs(urlsplit(self.path).query).get('attempt_id',[''])[0]),'mode':'scripted_demo'})
                    except ValueError:return self.respond(404,{'error':'Attempt not available'})
                if path=='/api/question-tutor' and self.role() in self.roster:
                    if not activity.allow_help(db_path,self.role(),parse_qs(urlsplit(self.path).query).get('question_id',[''])[0]):return self.respond(403,{'error':'Tutor disabled by teacher'})
                    try:return self.respond(200,{'turns':question_history(db_path,self.role(),parse_qs(urlsplit(self.path).query).get('question_id',[''])[0]),'mode':'openai_synthetic_demo' if gateway else 'scripted_demo'})
                    except ValueError:return self.respond(404,{'error':'Question not available'})
                self.respond(404,{'error':'Not found'})
        def _post(self):
            if not self.allowed() or self.headers.get('Origin') not in {f'http://127.0.0.1:{port}',f'http://localhost:{port}'}:return self.respond(403,{'error':'Local same-origin requests only'})
            if self.headers.get('Content-Type','').split(';')[0]!='application/json':return self.respond(415,{'error':'JSON required'})
            try:
                n=int(self.headers.get('Content-Length','0'))
                if not 0<n<=100000:raise ValueError('Invalid request length')
                self.identify();db_path=self.db_path;locks=self.locks
                d=_loads_no_duplicates(self.rfile.read(n));role=self.role();path=urlsplit(self.path).path
                if not isinstance(d,dict):raise ValueError('Object required')
                if identity and path=='/api/login':
                    token=identity.login(d.get('username'),d.get('password'))
                    if token is None:return self.respond(401,{'error':'Login failed or temporarily rate limited'})
                    identity.logout(self.cookie('pilot_session'))
                    return self.respond(200,{'ok':True},extra=[('Set-Cookie',f'pilot_session={token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=28800')])
                if identity and path=='/api/logout':
                    identity.logout(self.cookie('pilot_session'))
                    return self.respond(200,{'ok':True},extra=[('Set-Cookie','pilot_session=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0')])
                if path=='/api/teaching-strategies':
                    if role!='teacher':return self.respond(403,{'error':'Teacher only'})
                    actor=self.principal['username'] if identity else 'demo-teacher'
                    with locks['teacher']:
                        return self.respond(200,adaptive_teaching.decide(db_path,d.get('episode_id'),d.get('decision'),actor))
                if path=='/api/teacher-knowledge':
                    if role!='teacher':return self.respond(403,{'error':'Teacher only'})
                    actor=self.principal['username'] if identity else 'demo-teacher'
                    op=d.get('op')
                    with locks['teacher']:
                        if op=='publish':return self.respond(200,teacher_knowledge.publish(db_path,d.get('type_id'),d.get('card'),d.get('expected_version'),actor,seed_only=gateway is not None))
                        if op=='withdraw':return self.respond(200,teacher_knowledge.withdraw(db_path,d.get('type_id'),d.get('expected_version'),actor))
                        if gateway is not None:raise ValueError('Historical answer annotations require local-only mode')
                        if op=='mine_scan':return self.respond(200,misconception_mining.scan(db_path,d.get('type_id')))
                        if op=='mine_packet':return self.respond(200,{'packet':misconception_mining.model_packet(db_path,d.get('type_id')),'contract':misconception_mining.MODEL_CONTRACT,'note':'Private local model packet only; may still contain personal information. Do not send to an external service.'})
                        if op=='mine_stage':return self.respond(200,misconception_mining.stage(db_path,d.get('type_id'),d.get('snapshot_id'),actor,candidate_id=d.get('candidate_id'),semantic_response=d.get('semantic_response')))
                        if op=='mine_discard':return self.respond(200,misconception_mining.discard(db_path,d.get('type_id'),d.get('draft_id')))
                        if op=='mine_publish':return self.respond(200,misconception_mining.publish(db_path,d.get('type_id'),d.get('draft_id'),d.get('card'),actor,confirmed=d.get('confirmed')))
                        if op=='annotate':return self.respond(200,teacher_knowledge.annotate(db_path,d.get('attempt_id'),d.get('misconception_id'),d.get('evidence'),d.get('version'),actor))
                        if op=='unannotate':return self.respond(200,teacher_knowledge.unannotate(db_path,d.get('attempt_id'),d.get('type_id'),d.get('version'),d.get('misconception_id')))
                        raise ValueError('Unknown knowledge operation')
                if path=='/api/activities/create' and role=='teacher':
                    if gateway is not None:raise ValueError('Assigned activities require local-only mode')
                    learner=d.get('learner')
                    if learner not in self.roster or (identity and learner not in identity.active_roster(self.principal['class_id'])):raise ValueError('Invalid learner')
                    with locks[learner]:return self.respond(201,{'id':activity.create(db_path,learner,d.get('title'),d.get('mode'),d.get('questions'),d.get('tutor_allowed'),d.get('duration_seconds'))})
                if path in ('/api/activities/start','/api/activities/finish') and role in self.roster:
                    with locks[role]:
                        if path.endswith('/start'):return self.respond(200,activity.start(db_path,role,d.get('id')))
                        return self.respond(200,drafts.finish(db_path,role,d.get('id')))
                with locks.get(role,nullcontext()):
                    if path=='/api/drafts/save' and role in self.roster:
                        return self.respond(200,drafts.save(db_path,role,d.get('question_id'),d.get('activity_id'),d.get('payload'),d.get('revision')))
                    if path=='/api/submit' and role in self.roster:
                        aid=submit(db_path,role,d.get('question_id'),d.get('answer'),d.get('help_report','unknown'),structured=d.get('structured'),activity_id=d.get('activity_id'),draft_revision=d.get('draft_revision'))
                        return self.respond(201,{'id':aid,'draft_revision':drafts.get(db_path,role).get(d.get('question_id'),{}).get('revision',0) if d.get('activity_id') is None else 0})
                    if path=='/api/study-session' and role in self.roster:
                        if activity.view(db_path,role):return self.respond(403,{'error':'Finish the assigned activity first'})
                        if d.get('op')=='start':return self.respond(200,study_planner.start(db_path,role,d.get('minutes',15),d.get('goal','balanced'),d.get('focus_type')))
                        if d.get('op')=='advance':return self.respond(200,study_planner.advance(db_path,role,d.get('session_id'),d.get('step_id'),d.get('command','check')))
                        raise ValueError('Unknown study operation')
                    if path=='/api/learning-preferences' and role in self.roster:
                        return self.respond(200,{'preferences':set_preferences(db_path,role,d.get('preferences'))})
                    if path=='/api/tutor' and role in self.roster:
                        if activity.view(db_path,role):return self.respond(403,{'error':'Attempt tutor locked during activity'})
                        return self.respond(201,ask(db_path,role,d.get('attempt_id'),d.get('message')))
                    if path=='/api/question-tutor' and role in self.roster:
                        if not activity.allow_help(db_path,role,d.get('question_id')):return self.respond(403,{'error':'Tutor disabled by teacher'})
                        if gateway is not None and d.get('synthetic_demo_consent') is not True:raise ValueError('Explicit synthetic demo consent required')
                        return self.respond(201,question_ask(db_path,role,d.get('question_id'),d.get('message'),d.get('draft'),gateway.scoped(role) if gateway else None,structured=d.get('structured')))
                    if path=='/api/live/start' and role in self.roster:
                        if activity.view(db_path,role):return self.respond(403,{'error':'Live API is not available in assigned activities in this demo'})
                        if gateway is None:return self.respond(503,{'error':'External model disabled; local demo remains available'})
                        if d.get('synthetic_demo_consent') is not True:raise ValueError('Explicit synthetic demo consent required')
                        qid=d.get('question_id');context,turns,memory=live_context(db_path,role,qid,d.get('draft'),structured=d.get('structured'))
                        result=gateway.start_live(d.get('sdp'),context,turns,memory,scope=role)
                        register_live(db_path,role,qid,result['session']['id'])
                        return self.respond(201,result)
                    if path=='/api/live/save' and role in self.roster:
                        return self.respond(200,save_live(db_path,role,d.get('session_id'),d.get('transcript'),d.get('closed'),d.get('duration_ms'),d.get('first_caption_ms')))
                    if path=='/api/review' and role=='teacher':
                        review(db_path,d.get('id'),d.get('score'),d.get('feedback',''),d.get('independent',False),actor=self.principal['username'] if identity else None);return self.respond(200,{'saved':True})
                    return self.respond(403,{'error':'Not permitted'})
            except GatewayError as e:return self.respond(503,{'error':str(e)})
            except (ValueError,TypeError,KeyError,OverflowError,RecursionError) as e:return self.respond(400,{'error':'Invalid request fields' if isinstance(e,(OverflowError,RecursionError)) else str(e)})
    return Handler

def validate_synthetic_start(db_path,questions,taxonomy):
    allowed={ROOT/'demo_questions.json',ROOT/'demo_questions_editors.json'}
    if Path(questions).resolve() not in allowed:raise ValueError('External demo accepts only bundled synthetic questions')
    if taxonomy is not None and Path(taxonomy).resolve()!=ROOT/'taxonomy_demo.json':raise ValueError('External demo accepts only bundled synthetic taxonomy')
    if Path(db_path).exists():raise ValueError('Use a new, nonexistent synthetic-only database path')

if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('--db',default='learning.db');p.add_argument('--port',type=int,default=8000);p.add_argument('--questions',default=str(ROOT/'demo_questions.json'));p.add_argument('--taxonomy',default=None,help='Explicit taxonomy JSON; demo catalog is used only with the bundled demo questions');p.add_argument('--allow-openai-synthetic-demo',action='store_true',help='Only for authorized adult developer testing with synthetic data in a supported region');a=p.parse_args();taxonomy=a.taxonomy or (str(ROOT/'taxonomy_demo.json') if Path(a.questions).resolve() in (ROOT/'demo_questions.json',ROOT/'demo_questions_editors.json') else None)
    gateway=None
    if a.allow_openai_synthetic_demo:
        try:validate_synthetic_start(a.db,a.questions,taxonomy)
        except ValueError as e:p.error(str(e))
        gateway=OpenAIGateway.configured()
    init(a.db,a.questions,taxonomy)
    print(f'Local demo: http://127.0.0.1:{a.port} — not for real student data; external API {"enabled" if gateway else "disabled"}',flush=True)
    ThreadingHTTPServer(('127.0.0.1',a.port),handler(a.db,a.port,gateway)).serve_forever()
