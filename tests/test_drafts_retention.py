import json,tempfile,unittest
from pathlib import Path
from unittest.mock import patch
from platform_core import init,db,submit,review,teacher_view
import drafts,activity
from retention import schedule,daily_progress,DAY
from learning_memory import plan
ROOT=Path(__file__).resolve().parents[1]

def payload(text='',structured=None,help='none_reported'):
    return {'answer':text,'structured':structured,'help_report':help}

class DraftTests(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory();self.path=Path(self.tmp.name)/'demo.db';init(self.path,ROOT/'demo_questions_editors.json',ROOT/'taxonomy_demo.json')
    def tearDown(self):self.tmp.cleanup()
    def save(self,q,p,rev=0,aid=None):return drafts.save(self.path,'student-a',q,aid,p,rev)
    def exam(self):
        a=activity.create(self.path,'student-a','Mock','exam',['demo-d1','demo-editor-1','demo-editor-2','demo-editor-3'],False,60)
        with patch('activity.time.time',return_value=1000):activity.start(self.path,'student-a',a)
        return a
    def test_practice_draft_revision_conflicts_and_isolation(self):
        self.assertEqual(self.save('demo-d1',payload('10')),{'revision':1})
        self.assertEqual(self.save('demo-d1',payload('10')),{'revision':1})
        with self.assertRaises(ValueError):self.save('demo-d1',payload('11'))
        self.assertEqual(drafts.get(self.path,'student-b'),{})
        self.assertEqual(drafts.get(self.path,'student-a')['demo-d1']['answer'],'10')
        with self.assertRaises(ValueError):submit(self.path,'student-a','demo-d1','10',draft_revision=0)
        submit(self.path,'student-a','demo-d1','10',draft_revision=1)
        self.assertEqual(drafts.get(self.path,'student-a')['demo-d1']['answer'],'')
        with self.assertRaises(ValueError):self.save('demo-d1',payload('stale'),1)
    def test_incompatible_paper_drafts_are_recoverable_and_finish_is_atomic(self):
        aid=self.exam()
        with patch('activity.time.time',return_value=1005):
            self.save('demo-d1',payload('10'),aid=aid)
        broken={
            'demo-editor-1':'{partial',
            'demo-editor-2':json.dumps(payload(structured={'kind':'truth_table','outputs':[[1],[0]]})),
            'demo-editor-3':json.dumps(payload(structured={'kind':'diagram','nodes':[],'edges':[[1,2]]})),
        }
        with db(self.path) as c:
            c.executemany('INSERT INTO answer_drafts VALUES(?,?,?,?,?,?)',
                          [('student-a',aid,q,raw,7,1005) for q,raw in broken.items()])
        self.assertEqual(set(drafts.get(self.path,'student-a',aid)),{'demo-d1'})
        self.assertEqual(drafts.get(self.path,'student-b',aid,include_recovery=True),{})
        saved=drafts.get(self.path,'student-a',aid,include_recovery=True)
        self.assertEqual(saved['demo-d1']['answer'],'10')
        for q,raw in broken.items():
            text=saved[q]['recovery']
            if q=='demo-editor-1':self.assertEqual(text,raw)
            else:self.assertEqual(json.loads(text),json.loads(raw))
        with self.assertRaisesRegex(ValueError,'Review the saved draft'):
            drafts.finish(self.path,'student-a',aid)
        self.assertEqual(teacher_view(self.path),[])
        self.assertEqual(drafts.get(self.path,'student-a',aid,include_recovery=True),saved)
        with db(self.path) as c:
            self.assertIsNone(c.execute('SELECT ended FROM activities WHERE id=?',(aid,)).fetchone()[0])
    def test_unreadable_nested_snapshot_cannot_be_replaced_or_silently_submitted(self):
        aid=self.exam()
        nested="["*20000+"]"*20000
        with patch('activity.time.time',return_value=1005):
            self.save('demo-d1',payload('10'),aid=aid)
        with db(self.path) as c:
            c.execute('INSERT INTO answer_drafts VALUES(?,?,?,?,?,?)',
                      ('student-a',aid,'demo-editor-1',nested,7,1005))
        self.assertEqual(set(drafts.get(self.path,'student-a',aid)),{'demo-d1'})
        with patch('activity.time.time',return_value=1006):
            with self.assertRaisesRegex(ValueError,'cannot be opened'):
                drafts.save(self.path,'student-a','demo-editor-1',aid,payload('10')|{
                    'structured':{'kind':'working','working':'5 + 5','result':'10'}},7,replace_incompatible=True)
            with self.assertRaisesRegex(ValueError,'cannot be opened'):
                drafts.finish(self.path,'student-a',aid)
        self.assertEqual(teacher_view(self.path),[])
        with db(self.path) as c:
            self.assertIsNone(c.execute('SELECT ended FROM activities WHERE id=?',(aid,)).fetchone()[0])
            self.assertEqual(c.execute('SELECT payload FROM answer_drafts WHERE scope=? AND question_id=?',
                                       (aid,'demo-editor-1')).fetchone()[0],nested)

    def test_whole_paper_partial_and_blank_expiry(self):
        aid=self.exam()
        with patch('activity.time.time',return_value=1005):
            self.save('demo-d1',payload('10'),aid=aid)
            self.save('demo-editor-1',payload(structured={'kind':'working','working':'32+16','result':''}),aid=aid)
            self.save('demo-editor-2',payload(structured={'kind':'truth_table','outputs':[[0],[None],[1],[None]]}),aid=aid)
            self.save('demo-editor-3',payload(structured={'kind':'diagram','nodes':[],'edges':[]}),aid=aid)
            self.assertEqual(teacher_view(self.path),[])
            self.assertEqual(len(drafts.get(self.path,'student-a',aid)),4)
        with patch('activity.time.time',return_value=1060):
            with self.assertRaises(ValueError):self.save('demo-d1',payload('late'),1,aid)
            with self.assertRaises(ValueError):drafts.finish(self.path,'student-b',aid)
            self.assertEqual(drafts.finish(self.path,'student-a',aid),{'finished':True,'submitted':3,'blank':1})
            self.assertEqual(drafts.finish(self.path,'student-a',aid)['submitted'],3)
        rows=teacher_view(self.path);self.assertEqual(len(rows),3);self.assertEqual(drafts.get(self.path,'student-a',aid),{})
        self.assertIn('[blank]',next(r['answer'] for r in rows if r['question_id']=='demo-editor-2'))
        self.assertIn('32+16',next(r['answer'] for r in rows if r['question_id']=='demo-editor-1'))
    def test_invalid_and_wrong_scope(self):
        aid=self.exam()
        with patch('activity.time.time',return_value=1001):
            for q,p,a in [('demo-d1',payload('x'),None),('demo-n1',payload('x'),aid),('demo-editor-2',payload(structured={'kind':'truth_table','outputs':[[0],[True],[1],[None]]}),aid)]:
                with self.assertRaises(ValueError):self.save(q,p,aid=a)
        self.assertEqual(drafts.get(self.path,'student-a',aid),{})
    def test_finalize_rolls_back_all_if_bad_saved_payload(self):
        aid=self.exam()
        with patch('activity.time.time',return_value=1005):
            self.save('demo-d1',payload('10'),aid=aid)
            self.save('demo-editor-2',payload(structured={'kind':'truth_table','outputs':[[0],[0],[1],[0]]}),aid=aid)
        with db(self.path) as c:c.execute('UPDATE answer_drafts SET payload=? WHERE question_id=?',('{}','demo-editor-2'))
        with self.assertRaises(ValueError):drafts.finish(self.path,'student-a',aid)
        self.assertEqual(teacher_view(self.path),[]);self.assertIsNotNone(activity.view(self.path,'student-a'))
    def test_practice_draft_not_visible_in_exam(self):
        self.save('demo-d1',payload('practice'))
        aid=self.exam();self.assertEqual(drafts.get(self.path,'student-a',aid),{})
        with patch('activity.time.time',return_value=1005):self.save('demo-d1',payload('exam'),aid=aid);drafts.finish(self.path,'student-a',aid)
        self.assertEqual(drafts.get(self.path,'student-a')['demo-d1']['answer'],'practice')

class RetentionTests(unittest.TestCase):
    def event(self,v,d,ratio=1,ind=True):return {'attempt_id':v+str(d),'variant_id':v,'type_id':'binary','created':d*DAY,'ratio':ratio,'independent':ind}
    def test_spaced_intervals_only_after_due(self):
        ev=[self.event('a',1),self.event('b',2),self.event('c',3)]
        self.assertEqual(schedule(ev,5*DAY)['due_at'],5*DAY);self.assertTrue(schedule(ev,5*DAY)['due'])
        ev+=[self.event('d',5),self.event('e',12),self.event('f',26)]
        self.assertEqual(schedule(ev,26*DAY)['interval_days'],30);self.assertEqual(schedule(ev,26*DAY)['due_at'],56*DAY)
    def test_weakness_resets_and_help_does_not_grant_credit(self):
        ev=[self.event('a',1),self.event('b',2),self.event('c',3,0),self.event('d',4,1,False),self.event('e',5)]
        self.assertIsNone(schedule(ev,6*DAY)['due_at'])
        self.assertEqual(schedule(ev+[self.event('f',6)],6*DAY)['due_at'],9*DAY)
    def test_daily_goal_distinct_and_streak(self):
        ev=[self.event('a',1),self.event('a',1),self.event('b',1),self.event('c',2),self.event('d',2,1,False)]
        p=daily_progress(ev,2*DAY);self.assertEqual(p['verified_today'],1);self.assertEqual(p['goal_streak_days'],1)
        self.assertEqual(daily_progress(ev,4*DAY)['goal_streak_days'],0)
    def test_integration_due_recommendation_and_revocation(self):
        with tempfile.TemporaryDirectory() as tmp:
            path=Path(tmp)/'db';init(path,ROOT/'demo_questions.json',ROOT/'taxonomy_demo.json')
            with db(path) as c:
                for q in ('b','c'):
                    c.execute('INSERT INTO questions VALUES(?,?,?,?,?,?)',(q,'Data representation','Synthetic','1',1,'[]'))
                    c.execute('INSERT INTO question_tags VALUES(?,?,?)',(q,'binary-to-denary',q))
            with patch('platform_core.time.time',return_value=DAY):a=submit(path,'student-a','demo-d1','10','none_reported');review(path,a,1,'ok',True)
            with patch('platform_core.time.time',return_value=2*DAY):b=submit(path,'student-a','b','answer','none_reported');review(path,b,1,'ok',True)
            p=plan(path,'student-a',now=5*DAY);self.assertEqual(p['next']['question_id'],'c');self.assertTrue(p['next']['review_due']);self.assertEqual(p['due_count'],1)
            review(path,b,1,'revoked',False);p=plan(path,'student-a',now=5*DAY);self.assertEqual(p['due_count'],0)
