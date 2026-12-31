"""Rule-based revision lesson draft. Uses actual reviewed weakness, not personality or guesses."""

def _valid_row(r):
    if not isinstance(r,dict):return False
    counts=r.get('counts')
    return (all(isinstance(r.get(k),str) for k in ('type_id','title','topic'))
            and type(r.get('available_variants')) is int and r['available_variants']>=0
            and type(r.get('inventory_gaps')) is int and r['inventory_gaps']>=0
            and type(r.get('review_due',0)) is int and r.get('review_due',0)>=0
            and isinstance(counts,dict)
            and all(type(counts.get(k)) is int and counts[k]>=0
                    for k in ('needs_practice','not_assessed')))


def draft(overview, minutes=40):
    if type(minutes) is not int or not 15<=minutes<=120:raise ValueError('Lesson length must be 15–120 minutes')
    if (not isinstance(overview,dict) or not isinstance(overview.get('types'),list)
            or not isinstance(overview.get('reteach_priorities'),list)
            or not isinstance(overview.get('roster'),(list,tuple))
            or any(not _valid_row(r) for r in overview['types'])):
        raise ValueError('Invalid class overview')
    rows=overview['types'];by_id={r['type_id']:r for r in rows}
    if len(by_id)!=len(rows):raise ValueError('Invalid class overview')
    priorities=[]
    for x in overview['reteach_priorities']:
        if not isinstance(x,str) or x not in by_id:raise ValueError('Invalid class overview')
        if x not in priorities:priorities.append(x)
    focus=[by_id[x] for x in priorities[:2]]
    unassessed=sorted((r for r in rows if r['available_variants'] and r['counts']['not_assessed']),key=lambda r:(-r['counts']['not_assessed'],r['type_id']))
    due=sorted((r for r in rows if r.get('review_due')),key=lambda r:(-r['review_due'],r['type_id']))
    warmup=round(minutes*.15);instruction=round(minutes*.35);practice=round(minutes*.35);exit_ticket=minutes-warmup-instruction-practice
    def focus_row(r):return {'type_id':r['type_id'],'title':r['title'],'topic':r['topic'],'needs_practice':r['counts']['needs_practice'],'not_assessed':r['counts']['not_assessed'],'review_due':r.get('review_due',0),'inventory_gaps':r['inventory_gaps'],'roster_size':len(overview['roster'])}
    return {'minutes':minutes,'focus':[focus_row(r) for r in focus],'diagnostic_candidates':[focus_row(r) for r in unassessed[:2]],'spaced_review_candidates':[focus_row(r) for r in due[:2]],'phases':[
        {'minutes':warmup,'title':'Diagnostic starter','task':'Use a fresh, teacher-selected item to collect missing evidence; do not treat unanswered topics as wrong.'},
        {'minutes':instruction,'title':'Targeted reteaching' if focus else 'Evidence collection','task':'Model a worked example for the selected weak types; use short English and exam terms.' if focus else 'Collect a short diagnostic and discuss its reasoning; there is insufficient reviewed weakness to select a reteaching topic.'},
        {'minutes':practice,'title':'Guided then independent practice','task':'Offer a targeted hint, then explain directly if necessary. Follow with a different variant without tutor help.'},
        {'minutes':exit_ticket,'title':'Exit ticket','task':'Assign an independent fresh variant; review answers before updating mastery.'}],
        'note':'Draft only; teacher selects actual questions and checks availability. No claim that a misconception is established.'}
