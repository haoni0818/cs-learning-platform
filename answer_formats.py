"""Validated structured answers; canonical text is suitable for human review.
Diagrams are never automatically graded by the text assessor.
"""
import json,math
SCHEMA='''CREATE TABLE IF NOT EXISTS answer_formats(question_id TEXT PRIMARY KEY REFERENCES questions(id), config TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS structured_answers(attempt_id TEXT PRIMARY KEY REFERENCES attempts(id), payload TEXT NOT NULL);'''

def _text(s,limit):
    if not isinstance(s,str) or not 1<=len(s)<=limit:return False
    try:s.encode('utf-8')
    except UnicodeEncodeError:return False
    return True

def _encodable(s):
    try:s.encode('utf-8')
    except UnicodeEncodeError:return False
    return True

def config(value):
    if not isinstance(value,dict):raise ValueError('Invalid answer format')
    kind=value.get('kind')
    if kind=='working' and set(value)=={'kind'}:return value
    if kind=='truth_table' and set(value)=={'kind','columns','inputs'}:
        cols=value['columns'];n=value['inputs']
        if isinstance(cols,list) and all(_text(s,20) for s in cols) and len(set(cols))==len(cols) and type(n) is int and 1<=n<=4 and n<len(cols)<=8:return value
    if kind=='diagram' and set(value)=={'kind','node_types','directed'}:
        ns=value['node_types']
        if isinstance(ns,list) and 1<=len(ns)<=20 and all(_text(s,30) for s in ns) and len(set(ns))==len(ns) and type(value['directed']) is bool:return value
    raise ValueError('Invalid answer format')

def normalize(cfg,payload):
    cfg=config(cfg);kind=cfg['kind']
    if not isinstance(payload,dict) or payload.get('kind')!=kind:raise ValueError('Use the configured answer editor')
    if kind=='working':
        if set(payload)!={'kind','working','result'}:raise ValueError('Invalid calculation')
        w,r=payload['working'],payload['result']
        if not isinstance(w,str) or not isinstance(r,str) or len(w)>9000 or not 1<=len(r.strip())<=1000 or not _encodable(w) or not _encodable(r):raise ValueError('Enter a final answer and valid working')
        return f'Working:\n{w}\nFinal answer:\n{r}'
    if kind=='truth_table':
        n=cfg['inputs'];width=len(cfg['columns'])-n;rows=payload.get('outputs')
        if set(payload)!={'kind','outputs'} or not isinstance(rows,list) or len(rows)!=2**n or any(not isinstance(row,list) or len(row)!=width or any(type(x) is not int or x not in (0,1) for x in row) for row in rows):raise ValueError('Complete all truth-table outputs with 0 or 1')
        return '\n'.join([' | '.join(cfg['columns'])]+[' | '.join(list(format(i,f'0{n}b'))+[str(x) for x in row]) for i,row in enumerate(rows)])
    nodes,edges=payload.get('nodes'),payload.get('edges')
    if set(payload)!={'kind','nodes','edges'} or not isinstance(nodes,list) or not 1<=len(nodes)<=30 or not isinstance(edges,list) or len(edges)>100:raise ValueError('Invalid diagram size')
    ids=set();lines=[]
    for node in nodes:
        if not isinstance(node,dict) or set(node)!={'id','type','label','x','y'}:raise ValueError('Invalid node')
        i,t,l,x,y=(node[k] for k in ('id','type','label','x','y'))
        if type(i) is not int or not 1<=i<=9999 or i in ids or t not in cfg['node_types'] or not isinstance(l,str) or len(l)>40 or not _encodable(l) or any(type(v) not in (int,float) or not 0<=v<=1 or not math.isfinite(v) for v in (x,y)):raise ValueError('Invalid node')
        ids.add(i);lines.append(f'Node {i}: {t}, {json.dumps(l,ensure_ascii=False)}, position ({x:.3f}, {y:.3f})')
    seen=set();connector=' -> ' if cfg['directed'] else ' -- '
    for edge in edges:
        if not isinstance(edge,list) or len(edge)!=2 or any(type(x) is not int or x not in ids for x in edge) or edge[0]==edge[1]:raise ValueError('Invalid connection')
        key=tuple(edge if cfg['directed'] else sorted(edge))
        if key in seen:raise ValueError('Duplicate connection')
        seen.add(key);lines.append(f'Connection: {edge[0]}{connector}{edge[1]}')
    return '\n'.join(lines)
