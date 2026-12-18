"""Small, explicitly hand-authored synthetic pair-screening benchmark.
Not a representative classroom evaluation or a semantic-model benchmark.
"""
import json,sys,tempfile,itertools
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1];sys.path.insert(0,str(ROOT))
from platform_core import init,submit,review
import misconception_mining as m
CASES=[
 ('reordered-wireless', 'A LAN uses wireless connections only.', 'LAN uses only wireless connections.', True),
 ('synonym-storage', 'LAN stores data inside the network.', 'LAN keeps information inside the network.', True),
 ('reverse-negation', 'A LAN uses wireless connections only.', 'A LAN does not use wireless connections only.', False),
 ('different-numbers', 'LAN connects 10 computers only.', 'LAN connects 100 computers only.', False),
 ('different-error', 'WAN requires an internet connection.', 'LAN uses wireless connections only.', False),
 ('distant-paraphrase', 'A LAN must use Wi-Fi.', 'Local networks cannot have Ethernet cables.', True),
 ('same-keyword-different-meaning', 'A LAN uses wired connections only.', 'A LAN uses wireless connections only.', False),
 ('same-pattern-cable', 'WAN always uses cables between networks.', 'WAN always uses wires between networks.', True),
]
# All examples are simulated as reviewed below-full-mark responses; the label
# indicates whether both answers express the same claimed misconception, not marks.
rows=[]
with tempfile.TemporaryDirectory() as d:
    for i,(name,a,b,gold) in enumerate(CASES):
        path=Path(d)/f'{i}.db';init(path,ROOT/'demo_questions.json',ROOT/'taxonomy_demo.json')
        for learner,answer in [('synthetic-a',a),('synthetic-b',b)]:
            aid=submit(path,learner,'demo-n1',answer);review(path,aid,0,'Synthetic review')
        r=m.scan(path,'compare-lan-wan');pred=bool(r['candidates']);rows.append({'case':name,'gold_same_error':gold,'screened_together':pred,'matches_label':pred==gold})
tp=sum(x['gold_same_error'] and x['screened_together'] for x in rows);fp=sum(not x['gold_same_error'] and x['screened_together'] for x in rows);fn=sum(x['gold_same_error'] and not x['screened_together'] for x in rows);tn=sum(not x['gold_same_error'] and not x['screened_together'] for x in rows)
report={'scope':'8 hand-authored synthetic pairs; not held-out, not real students, no LLM calls','cases':rows,'confusion':{'tp':tp,'fp':fp,'fn':fn,'tn':tn},'precision':tp/(tp+fp) if tp+fp else None,'recall':tp/(tp+fn) if tp+fn else None,'note':'Labels are constructed for the screening task; examples are not representative. Lexical similarity must not be used for automatic semantic labeling.'}
print(json.dumps(report,indent=2))
