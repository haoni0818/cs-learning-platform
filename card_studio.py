"""Personal card-writing suggestions. Never copy exam text, notes or student responses."""
from dataclasses import dataclass
from datetime import date

from as_cards import CARDS


SUMMARY = """
SELECT topic,
       bool_or(author_id=$2 AND state='published') AS published,
       bool_or(author_id=$2 AND state IN ('pending','reported')) AS pending,
       count(*) FILTER (WHERE state='published') AS shared
FROM school_community_posts
WHERE tenant_id=$1 AND kind='flashcard' AND topic=ANY($3::text[])
  AND (state='published' OR (author_id=$2 AND state IN ('pending','reported')))
GROUP BY topic
"""
# Only consider the latest outcome for each card and the most recent first
# attempt for each daily challenge topic. Exclude cards no longer visible.
MISSES = """
WITH last_check AS (
    SELECT DISTINCT ON (card_id) card_id,stage,checked_on
    FROM school_card_checks WHERE tenant_id=$1 AND learner_id=$2 AND checked_on<=$3
    ORDER BY card_id,seq DESC
), latest_daily AS (
    SELECT DISTINCT ON (p.topics[c.step_index+1]) p.topics[c.step_index+1] AS topic,
           c.day, c.correct
    FROM school_daily_checks c JOIN school_daily_paths p USING (tenant_id,learner_id,day)
    WHERE c.tenant_id=$1 AND c.learner_id=$2 AND c.attempt=1 AND c.day BETWEEN $3::date-7 AND $3
    ORDER BY p.topics[c.step_index+1], c.day DESC
)
SELECT NULL::text AS card_id,topic,day,'daily' AS source FROM latest_daily WHERE NOT correct
UNION ALL
SELECT c.card_id,p.topic,c.checked_on,'card' FROM last_check c
LEFT JOIN school_community_posts p ON p.tenant_id=$1 AND p.id::text=c.card_id
  AND p.kind='flashcard' AND p.state='published'
WHERE c.stage=0 AND c.checked_on>=$3::date-7
"""
STARTER = {c["id"]:c["topic"] for c in CARDS}


@dataclass(frozen=True,order=True)
class Idea:
    rank:int
    when:int
    index:int
    topic:str
    reason:str


def suggest(topics,progress,misses):
    """Rank a few unstarted topics. Never turn an unresolved submission into a claim."""
    order={t["topic"]:i for i,t in enumerate(topics) if t["state"]=="new"}
    waiting={p["topic"] for p in progress if p["stage"]=="pending"}
    choices={}

    def offer(topic,rank,reason,day=None):
        if topic in order and topic not in waiting:
            opt=Idea(rank,-(day or date.min).toordinal(),order[topic],topic,reason)
            if topic not in choices or opt<choices[topic]:
                choices[topic]=opt

    for p in progress:
        topic=p["topic"]
        stage=p["stage"]
        if stage=="retry":
            offer(topic,0,"Note the step you missed last time.",p["latest"]["day"])
        elif stage=="history" and p["history"]["weak"]:
            offer(topic,3,"Explain why you lost a mark here.")
        elif stage in ("building","verified","retained"):
            offer(topic,4,"Teach the class with a different example.",p["latest"]["day"])
    for m in misses:
        if m["source"]=="card":
            offer(STARTER.get(m["card_id"],m["topic"]),1,"Try asking the card you missed in another way.",m["day"])
        else:
            offer(m["topic"],2,"Write yourself a reminder for the daily challenge.",m["day"])
    for t in topics:
        offer(t["topic"],5,"Explain this topic with one small example.")
    return [dict(topic=i.topic,reason=i.reason) for i in sorted(choices.values())[:3]]


async def read(db,who):
    import card_prompts
    import skill_progress
    personal=await skill_progress._read(db,who,None,staff=False)
    tenant,author=who["tenant_id"],who["subject_id"]
    topics=card_prompts.catalog()
    rows=await db.fetch(SUMMARY,tenant,author,[t["topic"] for t in topics])
    states={row["topic"]:row for row in rows}
    items=[]
    for t in topics:
        row=states.get(t["topic"])
        state="published" if row and row["published"] else "pending" if row and row["pending"] else "new"
        items.append(dict(t,state=state,shared=row["shared"] if row else 0))
    misses=await db.fetch(MISSES,tenant,author,personal["day"])
    published=[t for t in items if t["state"]=="published"]
    return dict(topics=items,suggestions=suggest(items,personal["topics"],misses),
                published=len(published),pending=sum(t["state"]=="pending" for t in items),
                chapters=len({t["chapter"] for t in published}))
