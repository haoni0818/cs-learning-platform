"""Structured editor snapshots and anchored tutoring observations.

No image inference, scoring, grade mutation, or arbitrary rubric execution. The
three semantic demo rules are intentionally limited to exact bundled prompts.
All other questions get structure-only observations and the validated snapshot.
"""
from __future__ import annotations
import json,re
import answer_formats,drafts


def finding(kind, target, text):
    return {'kind': kind, 'target': target, 'text': text}


def inspect(cfg, data, prompt):
    out=[]
    def add(kind,target,text):
        if len(out)<16:out.append(finding(kind,target,text))
    if cfg['kind']=='truth_table':
        n=cfg['inputs']; cols=cfg['columns']; rows=data['outputs']
        known=(prompt=='Complete the truth table for X = A AND NOT B.' and n==2 and cols==['A','B','X'])
        for i,row in enumerate(rows):
            bits=format(i,f'0{n}b')
            for j,v in enumerate(row):
                target={'type':'cell','row':i,'column':j}
                if v is None:add('incomplete',target,f'Row {i+1} ({bits}), {cols[n+j]} is blank. Evaluate the expression for these inputs.')
                elif known and v!=int(bits[0]=='1' and bits[1]=='0'):
                    add('check',target,f'Row {i+1} ({bits}), {cols[n+j]}: check NOT B first, then combine with A using AND.')
    elif cfg['kind']=='working':
        if not data['working'].strip():add('incomplete',{'type':'field','field':'working'},'Show how you obtain the result, not just the final answer.')
        if not data['result'].strip():add('incomplete',{'type':'field','field':'result'},'The final answer is blank.')
        elif prompt=='Convert the binary number 110101 to denary. Show your working.' and re.fullmatch(r'[0-9]{1,20}',data['result'].strip()) and int(data['result'].strip())!=53:
            add('check',{'type':'field','field':'result'},'Check the place values from right to left and add the values of the positions containing 1.')
    elif cfg['kind']=='diagram':
        nodes={n['id']:n for n in data['nodes']}; edges=data['edges']; directed=cfg['directed']
        if not nodes:add('incomplete',{'type':'diagram'},'No components yet. Start with the components named in the question.')
        by_node={i:[] for i in nodes}; incoming={i:[] for i in nodes}; outgoing={i:[] for i in nodes}
        for a,b in edges:
            by_node[a].append(b);by_node[b].append(a);incoming[b].append(a);outgoing[a].append(b)
        star=not directed and prompt=='Draw a star network containing one switch and three computers.'
        logic=directed and prompt=='Draw a logic circuit for X = A AND NOT B. Label inputs and output.'
        if star:
            switches=[i for i,n in nodes.items() if n['type']=='Switch']; computers=[i for i,n in nodes.items() if n['type']=='Computer']
            if len(switches)!=1 or len(computers)!=3 or len(nodes)!=4:add('check',{'type':'diagram'},'Check the required number and types of components in the question.')
            for a,b in edges:
                if {nodes[a]['type'],nodes[b]['type']}!={'Switch','Computer'}:
                    add('check',{'type':'edge','from':a,'to':b},f'Connection {a}–{b}: in a star network each computer connects to the central device, not another computer.')
            if len(switches)==1:
                for i in computers:
                    if switches[0] not in by_node[i]:add('check',{'type':'node','id':i},f'Computer {i}: check its connection to the central switch.')
        if logic:
            required={'Input':2,'Output':1,'AND':1,'NOT':1}
            if len(nodes)!=5 or any(sum(n['type']==typ for n in nodes.values())!=count for typ,count in required.items()):add('check',{'type':'diagram'},'Check the number of inputs, outputs and gates needed for the expression.')
            labels={i:n['label'].strip().upper() for i,n in nodes.items()}
            for i,n in nodes.items():
                typ=n['type']; expected={'Input':0,'Output':1,'AND':2,'NOT':1}.get(typ)
                if expected is not None and len(incoming[i])!=expected:add('check',{'type':'node','id':i},f'Component {i} ({typ}): check how many input connections it requires.')
                if typ=='NOT' and len(incoming[i])==1:
                    source=incoming[i][0]
                    if nodes[source]['type']!='Input' or labels[source]!='B':add('check',{'type':'edge','from':source,'to':i},f'Connection {source}→{i}: check which input is negated in the expression.')
                if typ=='Input' and labels[i] not in ('A','B') or typ=='Output' and labels[i]!='X':add('check',{'type':'node','id':i},f'Component {i}: check its label against the expression.')
        for i,neighbors in by_node.items():
            if not neighbors:add('incomplete',{'type':'node','id':i},f'Component {i} has no connections yet. Check whether it needs to connect to another component.')
    return out


def snapshot(c, question_id, prompt, structured):
    if structured is None:return None
    row=c.execute('SELECT config FROM answer_formats WHERE question_id=?',(question_id,)).fetchone()
    if not row:raise ValueError('This question has no structured editor')
    try:cfg=answer_formats.config(json.loads(row['config']))
    except (ValueError,TypeError,KeyError,RecursionError):raise ValueError('Invalid stored answer format')
    # Reuse the draft validator, which accepts partial answers but rejects
    # malformed, oversize, duplicate, dangling, or non-finite diagram data.
    _,clean=drafts.canonical(c,question_id,{'answer':'','structured':structured,'help_report':'unknown'})
    result={'format':cfg,'answer':clean,'observations':inspect(cfg,clean,prompt),
            'source':'unsubmitted student draft; observations are hints, not grades; not an exhaustive correctness check'}
    return result


def public_observations(context):
    snap=context.get('structured_context')
    return snap['observations'] if isinstance(snap,dict) and 'observations' in snap else []


def worked_example(context):
    # An alternate example, never the current question's final answer.
    snap=context.get('structured_context')
    fmt=snap.get('format') if isinstance(snap,dict) else None
    if context.get('prompt')!='Convert the binary number 110101 to denary. Show your working.' or not isinstance(fmt,dict) or fmt.get('kind')!='working':return None
    bits='10110';values=[2**i for i in range(len(bits)-1,-1,-1)]
    return {'title':'Worked example: convert 10110 to denary','bits':list(bits),'place_values':values,
            'contributions':[int(b)*v for b,v in zip(bits,values)],
            'result':int(bits,2),'steps':['Write place values from right to left.','Multiply each bit by its place value.','Add the contributions. Then use the same method for your question.']}
