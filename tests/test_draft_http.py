"""Exercise the real HTTP handler and database, independent of browser availability."""
import json,tempfile,unittest,threading,urllib.request,urllib.error
from pathlib import Path
from http.server import ThreadingHTTPServer
from platform_core import db,init,teacher_view
from server import handler
ROOT=Path(__file__).resolve().parents[1]
class DraftHTTP(unittest.TestCase):
    def test_draft_save_reload_isolation_whole_paper(self):
        with tempfile.TemporaryDirectory() as tmp:
            path=Path(tmp)/'db';init(path,ROOT/'demo_questions_editors.json',ROOT/'taxonomy_demo.json')
            http=ThreadingHTTPServer(('127.0.0.1',0),handler(path,0));port=http.server_port;http.RequestHandlerClass=handler(path,port)
            thread=threading.Thread(target=http.serve_forever,daemon=True);thread.start();base=f'http://127.0.0.1:{port}'
            def call(url,role,data=None):
                req=urllib.request.Request(base+url,headers={'Cookie':f'demo_role={role}','Origin':base,'Content-Type':'application/json'},data=None if data is None else json.dumps(data).encode())
                try:
                    with urllib.request.urlopen(req,timeout=3) as r:return r.status,json.load(r)
                except urllib.error.HTTPError as e:return e.code,json.load(e)
            try:
                payload={'question_id':'demo-d1','activity_id':None,'revision':0,'payload':{'answer':'10','structured':None,'help_report':'none_reported'}}
                self.assertEqual(call('/api/drafts/save','teacher',payload)[0],403)
                self.assertEqual(call('/api/drafts/save','student-a',payload),(200,{'revision':1}))
                self.assertEqual(call('/api/view','student-a')[1]['drafts']['demo-d1']['answer'],'10')
                self.assertEqual(call('/api/view','student-b')[1]['drafts'],{})
                # A saved paragraph predates the truth-table editor. Even an
                # outdated tab with the right revision may not autosave over it.
                q='demo-editor-2'
                with db(path) as c:
                    c.execute('INSERT INTO answer_drafts VALUES(?,?,?,?,?,?)',
                              ('student-a','',q,json.dumps(payload['payload']),7,1.0))
                def recovered():
                    return call('/api/view','student-a')[1]['drafts'][q]
                empty={'kind':'truth_table','outputs':[[None] for _ in range(4)]}
                update={'question_id':q,'activity_id':None,'revision':7,
                        'payload':{'answer':'','help_report':'used_help','structured':empty}}
                self.assertEqual(recovered(),{'revision':7,'recovery':'10'})
                for flag in ({},{'replace_incompatible':1},{'replace_incompatible':'true'},
                             {'replace_incompatible':True,'revision':6}):
                    self.assertEqual(call('/api/drafts/save','student-a',{**update,**flag})[0],400)
                self.assertEqual(call('/api/submit','student-a',{'question_id':q,'answer':'',
                    'structured':{'kind':'truth_table','outputs':[[0],[1],[1],[0]]},'draft_revision':7})[0],400)
                self.assertEqual(recovered(),{'revision':7,'recovery':'10'})
                self.assertEqual(call('/api/view','student-b')[1]['drafts'],{})
                self.assertEqual(call('/api/drafts/save','student-a',{**update,'replace_incompatible':True}),
                                 (200,{'revision':8}))
                self.assertEqual(recovered(),{'revision':8,**update['payload']})
                self.assertEqual(call('/api/drafts/save','student-a',{**update,'revision':8,
                    'replace_incompatible':True,'payload':{**update['payload'],'help_report':'unknown'}})[0],400)
                s=call('/api/submit','student-a',{'question_id':'demo-d1','answer':'10','draft_revision':1});self.assertEqual(s[0],201);self.assertEqual(s[1]['draft_revision'],2)
                aid=call('/api/activities/create','teacher',{'learner':'student-a','title':'Mock','mode':'exam','questions':['demo-d1','demo-editor-2'],'tutor_allowed':False,'duration_seconds':60})[1]['id']
                self.assertEqual(call('/api/view','student-a')[1]['drafts'],{})
                self.assertEqual(call('/api/activities/start','student-a',{'id':aid})[0],200)
                self.assertEqual(call('/api/drafts/save','student-a',{**payload,'activity_id':aid})[0],200)
                p={'question_id':'demo-editor-2','activity_id':aid,'revision':0,'payload':{'answer':'','structured':{'kind':'truth_table','outputs':[[0],[None],[1],[None]]},'help_report':'none_reported'}}
                self.assertEqual(call('/api/drafts/save','student-a',p)[0],200)
                self.assertEqual(call('/api/view','student-a')[1]['drafts']['demo-editor-2']['structured']['outputs'][1],[None])
                self.assertEqual(call('/api/activities/finish','student-b',{'id':aid})[0],400)
                self.assertEqual(call('/api/activities/finish','student-a',{'id':aid}),(200,{'finished':True,'submitted':2,'blank':0}))
                self.assertEqual(call('/api/activities/finish','student-a',{'id':aid}),(200,{'finished':True,'submitted':2,'blank':0}))
                self.assertEqual(len(teacher_view(path)),3)
                self.assertIn('progress',call('/api/learning-plan','student-a')[1])
            finally:http.shutdown();http.server_close();thread.join(timeout=3)
