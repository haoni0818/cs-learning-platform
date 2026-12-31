"""Transparent, replayable review scheduling; no inferred mastery probability."""
import math
from datetime import datetime,timedelta,timezone
DAY=86400
INTERVALS=(3,7,14,30)
SCHOOL_TZ=timezone(timedelta(hours=8))  # fixed demo school timezone


def schedule(events, now):
    """A reviewed weak answer resets the streak. Two distinct independent passes
    start a 3-day interval. Subsequent eligible new variants after the due time
    extend it; early successes cannot push a due date back.
    All events are teacher-reviewed, so pending work never grants credit.
    """
    if type(now) not in (int,float) or not math.isfinite(now):
        raise ValueError('Invalid current time')
    try:
        events=list(events)
    except TypeError:
        raise ValueError('Invalid review events') from None
    seen=set();stage=-1;due=None
    # Corrupt events (non-finite/non-numeric created or ratio, unhashable
    # variant) are skipped, matching daily_progress, instead of crashing
    # the sort or letting a NaN timestamp count as an independent pass.
    def valid(e):
        return isinstance(e,dict) and type(e.get('created')) in (int,float) \
            and type(e.get('ratio')) in (int,float) \
            and math.isfinite(e['created']) and math.isfinite(e['ratio']) and 0<=e['ratio']<=1 \
            and type(e.get('variant_id')) in (str,int)
    def order(e):
        aid=e.get('attempt_id')
        return (e['created'],0,aid) if type(aid) is int else (e['created'],1,str(aid))
    for e in sorted((e for e in events if valid(e)),key=order):
        if not e['ratio']>=.8:  # NaN is not a pass
            seen.clear();stage=-1;due=None;continue
        if not e.get('independent') or e['variant_id'] in seen:continue
        seen.add(e['variant_id'])
        if stage<0 and len(seen)>=2:
            stage=0;due=e['created']+INTERVALS[stage]*DAY
        elif stage>=0 and e['created']>=due:
            stage=min(stage+1,len(INTERVALS)-1);due=e['created']+INTERVALS[stage]*DAY
    return {'stage':stage,'interval_days':INTERVALS[stage] if stage>=0 else None,'due_at':due,'due':due is not None and now>=due}


def daily_progress(events,now,goal=2):
    """Private, reviewed independent successes by attempt day; no points for repetitions."""
    # A non-positive goal would make the streak loop below spin forever.
    if type(goal) is not int or goal<1:
        raise ValueError('Daily goal must be a positive integer')
    if type(now) not in (int,float) or not math.isfinite(now) or abs(now)>=253402300800:
        raise ValueError('Invalid current time')
    try:
        today=datetime.fromtimestamp(now,SCHOOL_TZ).date()
    except (ValueError,OverflowError,OSError):
        raise ValueError('Invalid current time') from None
    try:
        events=list(events)
    except TypeError:
        raise ValueError('Invalid review events') from None
    days={}
    for e in events:
        # Corrupt events (missing keys, text/bool/inf ratio or timestamp,
        # unhashable type/variant) are skipped, matching schedule, instead
        # of crashing or counting as a verified success.
        if isinstance(e,dict) and e.get('independent') \
                and type(e.get('ratio')) in (int,float) and math.isfinite(e['ratio']) and .8<=e['ratio']<=1 \
                and type(e.get('created')) in (int,float) \
                and math.isfinite(e['created']) and abs(e['created'])<253402300800 \
                and type(e.get('type_id')) in (str,int) and type(e.get('variant_id')) in (str,int):
            try:
                date=datetime.fromtimestamp(e['created'],SCHOOL_TZ).date()
            except (ValueError,OverflowError,OSError):
                continue  # unrepresentable attempt day: skip, never crash
            if date<=today:days.setdefault(date,set()).add((e['type_id'],e['variant_id']))
    from datetime import date as _date
    count=len(days.get(today,set()));streak=0
    date=today if count>=goal else today-timedelta(days=1) if today>_date.min else today
    while len(days.get(date,set()))>=goal:
        streak+=1
        if date==_date.min:break
        date-=timedelta(days=1)
    return {'day':today.isoformat(),'timezone':'UTC+08:00','goal':goal,'verified_today':count,'goal_met':count>=goal,'goal_streak_days':streak,
            'note':'Credit appears after teacher review, attributed to the attempt day. No rewards for repeats; no leaderboard.'}
