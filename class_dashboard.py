"""Teacher-only class diagnosis for the synthetic local demo.

Roster is explicit; no-data learners are included. Never equate missing evidence
with low marks or derive a personality, emotion, or ability rank.
"""
from collections import Counter
from platform_core import db
from learning_memory import plan

DEMO_ROSTER=('student-a','student-b')
STATES=('needs_practice','verify_independence','awaiting_review','not_assessed','independent_target_met','no_questions')


def overview(path, roster=DEMO_ROSTER):
    # A string/dict is not a roster, and a generator must be materialized
    # once instead of being consumed by the uniqueness check.
    if isinstance(roster,(str,bytes,dict)):
        raise ValueError('An explicit unique roster is required')
    try:roster=list(roster)
    except TypeError:raise ValueError('An explicit unique roster is required') from None
    if not roster or len(set(roster))!=len(roster) or any(not isinstance(x,str) or not x for x in roster):
        raise ValueError('An explicit unique roster is required')
    # One read transaction: teacher review and class cells represent the same snapshot.
    with db(path) as c:
        c.execute('BEGIN')
        plans=[plan(path,s,connection=c) for s in roster]
        marks=','.join('?' for _ in roster)
        work=c.execute(f'''SELECT COUNT(*) AS submissions, COALESCE(SUM(r.score IS NULL),0) AS pending
            FROM attempts a LEFT JOIN reviews r ON a.id=r.attempt_id WHERE a.learner IN ({marks})''',roster).fetchone()
    rows=[]
    for index,first in enumerate(plans[0]['types']):
        cells=[]
        for student,p in zip(roster,plans):
            t=p['types'][index]
            if t['type_id']!=first['type_id']:raise RuntimeError('Inconsistent catalog')
            cells.append({'learner':student,**{k:t[k] for k in ('state','reviewed_variants','independent_variants','unseen_variants','pending_variants')},'inventory_gap':t.get('inventory_gap',False),'review_due':t['retention']['due']})
        counts=Counter(x['state'] for x in cells)
        assessed=sum(x['reviewed_variants']>0 for x in cells)
        rows.append({'type_id':first['type_id'],'topic':first['topic'],'title':first['title'],'available_variants':first['available_variants'],
            'assessed':assessed,'counts':{s:counts[s] for s in STATES},'inventory_gaps':sum(x['inventory_gap'] for x in cells),'review_due':sum(x['review_due'] for x in cells),'students':cells})
    # Prioritize actual weak evidence; never sort missing evidence as if it were failure.
    priorities=[r['type_id'] for r in sorted(rows,key=lambda r:(-r['counts']['needs_practice'], -r['assessed'],r['type_id'])) if r['counts']['needs_practice']]
    return {'roster':list(roster),'types':rows,'reteach_priorities':priorities,'submissions':work['submissions'],'pending_reviews':work['pending'],
            'note':'Teacher-reviewed evidence only. Unassessed is not incorrect. Independent targets are provisional; this is not a student ranking.'}
