"""Read the packaged, fixed synthetic baseline only. No classroom outcome claim."""
import json
from pathlib import Path

def summary():
    r=json.loads((Path(__file__).parent/'eval_data'/'offline_v019.json').read_text(encoding='utf-8'))
    if not isinstance(r,dict) or not isinstance(r.get('memory'),dict) or not isinstance(r.get('grading'),dict):
        raise ValueError('Invalid evaluation summary')
    return {'label':r['label'],'evidence_scope':r['evidence_scope'],'release':r['release'],
            'fixture_fingerprint':r['fixture_fingerprint'],'source_fingerprint':r['source_fingerprint'],
            'tutor':r['tutor'],'memory':{'passed':sum(v is True for v in r['memory'].values()),'total':len(r['memory'])},
            'grading':r['grading']['overall'],'grading_groups':r['grading']['groups'],
            'notes':r['notes']+['Packaged v0.19 offline report; not a live evaluation of this running server.']}
