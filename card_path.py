"""Personal AS flashcard route, rebuilt from current receipts in one read-only snapshot."""
from collections import defaultdict
from datetime import date
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query, Request

from as_cards import BY_ID, TOPICS
from starter_cards import CONCEPT_CARDS
import card_studio
import due_queue
import community
import class_relay
import learning_links
import skill_progress
import study_growth


# Keep the permanent prompt and its study key intact. A concept is an
# additional face for individual study only. Offer the original example
# when it demonstrates a calculation or a concrete case.
_WORKED = {1, 2, 3, 4, 5, 6, 7, 8, 9, 11, 12, 13, 18, 19, 20, 22, 23}
_CONCEPT = {c["id"]: dict(front=c["front"], back=c["back"],
                          example=int(c["id"].split("-")[1]) in _WORKED)
            for c in CONCEPT_CARDS}


# Same ordering and bounded set as study_growth.DUE_SQL. The path sends no
# questions, responses, private work, card IDs or free-text tags to the client.
SHARED = community.SHARED_CARDS_SQL + """
SELECT p.id::text AS id,p.topic,coalesce(i.saved,false) AS saved,p.author_id<>$2 AS peer
FROM school_community_posts p
LEFT JOIN school_community_interactions i ON i.tenant_id=p.tenant_id
  AND i.learner_id=$2 AND i.item_id=p.id::text
WHERE p.tenant_id=$1 AND p.id IN (SELECT id FROM eligible)
ORDER BY coalesce(i.saved,false) DESC,p.featured DESC,p.created_at DESC,p.id
"""
OTHER = "Other cards"


def overview(ids,state,today):
    rows=[state[q] for q in ids if q in state]
    return dict(total=len(ids),seen=len(rows),known=sum(r["stage"]>0 for r in rows),
                retained=sum(r["stage"]>=2 for r in rows),
                due=sum(r["due_on"]<=today for r in rows),
                missed=sum(r["stage"]==0 for r in rows),
                next_on=min((r["due_on"] for r in rows if r["due_on"]>today),default=None))


def priorities(rows,misses):
    """Only return reasons that are meaningful to this learner, never a mark or answer."""
    reasons={}
    for p in rows if isinstance(rows,(list,tuple)) else ():
        if not isinstance(p,dict) or not isinstance(p.get("topic"),str):
            continue
        if p.get("stage")=="retry":
            reasons[p["topic"]]=(0,"Review the key steps before correcting the exam question.")
        elif p.get("stage")=="history" and isinstance(p.get("history"),dict) and p["history"].get("weak"):
            reasons[p["topic"]]=(2,"Start with a topic that cost you marks.")
    for r in misses if isinstance(misses,(list,tuple)) else ():
        if isinstance(r,dict) and r.get("source")=="daily" and isinstance(r.get("topic"),str):
            topic=r["topic"]
            reasons[topic]=min(reasons.get(topic,(9,"")),(1,"Try a new example of a daily challenge you missed."))
    return reasons


class Deck:
    def __init__(self,today,state,shared):
        self.today=today
        self.state=state
        self.shared=defaultdict(list)
        self.peers=defaultdict(list)
        self.names={q:card["topic"] for q,card in BY_ID.items()}
        self.saved=set()
        self.class_ids=[]
        self.builtins={t:overview(ids,state,today) for t,ids in TOPICS.items()}
        for card in shared:
            key=card["id"]
            topic=card["topic"] if card["topic"] in TOPICS else OTHER
            self.names[key]=topic
            self.shared[topic].append(key)
            if card.get("peer") and topic in TOPICS:
                self.peers[topic].append(key)
            self.class_ids.append(key)
            if card["saved"]:
                self.saved.add(key)
        self.due=sorted((q for q in self.names if q in state and state[q]["due_on"]<=today),
                        key=lambda q:(state[q]["due_on"],state[q]["stage"],q not in self.saved,q))
        self.fresh=[q for q in self.class_ids if q not in state]

    def order(self,ids):
        def rank(q):
            r=self.state.get(q)
            if not r:
                return (1,date.max,0)
            return (0 if r["due_on"]<=self.today else 2,r["due_on"],r["stage"])
        return sorted(ids,key=rank)

    def recommendation(self,reasons):
        # Stop at the end of the due queue. Do not silently pad with new
        # content. Revisiting an already remembered card never extends its date.
        if self.due:
            batch=self.due[:5]
            topic=self.names[batch[0]] if len({self.names[q] for q in batch})==1 else None
            return "review",topic,"Due cards first. Recall the answer, then flip.",batch
        if self.fresh and self.fresh[0] in self.saved:
            topic=self.names[self.fresh[0]]
            return "shared",topic,"Start with your saved class cards.",[q for q in self.shared[topic]
                if q in self.saved and q not in self.state][:5]
        partial=[t for t,s in self.builtins.items() if 0<s["seen"]<s["total"]]
        if partial:
            topic=max(partial,key=lambda t:max(self.state[q]["seq"] for q in TOPICS[t] if q in self.state))
            return "resume",topic,"Finish your last set.",[q for q in TOPICS[topic] if q not in self.state]
        choices=[t for t,s in self.builtins.items() if not s["seen"]]
        if choices:
            topic=min(choices,key=lambda t:reasons.get(t,(9,""))[0])
            reason=reasons.get(topic,(9,"One topic at a time, in chapter order."))[1]
            return "learn",topic,reason,list(TOPICS[topic])
        if self.fresh:
            topic=self.names[self.fresh[0]]
            return "shared",topic,"Try a different approach with a classmate’s example.",[q for q in self.shared[topic] if q not in self.state][:5]
        return "done",None,"No cards due. Choose any topic.",[]

    def chapter_batch(self,chapter):
        # In a chapter session, never inject overdue cards, recent partial
        # groups, weak topics or peer submissions from a different chapter.
        group = [t for t in TOPICS if learning_links.CHAPTERS[t]==chapter]
        due = [k for k in self.due if k in BY_ID and self.names[k] in group]
        if due:
            topic = self.names[due[0]]
            return "review",topic,"Start with cards due in this chapter.",[k for k in due if self.names[k]==topic]
        partial = [t for t in group if 0<self.builtins[t]["seen"]<len(TOPICS[t])]
        if partial:
            topic = max(partial,key=lambda t:max(self.state[k]["seq"] for k in TOPICS[t] if k in self.state))
            return "resume",topic,"Pick up where you left off.",[k for k in TOPICS[topic] if k not in self.state]
        for topic in group:
            if not self.builtins[topic]["seen"]:
                return "learn",topic,"Think, then flip to check.",list(TOPICS[topic])
        return "done",None,"Chapter cards complete for today. Review this chapter or choose another.",[]

    def choose(self,mode,topic,reasons):
        if mode=="next":
            return self.recommendation(reasons)
        if mode=="topic" and topic in TOPICS:
            return mode,topic,"Try to remember before you flip.",self.order(TOPICS[topic])
        if mode=="shared" and topic in self.shared:
            return mode,topic,"Approved class cards",self.order(self.shared[topic])[:8]
        if mode=="peers" and topic in self.peers:
            return mode,topic,"Class cards on this topic",self.order(self.peers[topic])[:8]
        raise HTTPException(404,"No cards for this topic. Choose another.")

    def report(self,reasons):
        topics=[dict(topic=t,chapter=learning_links.CHAPTERS[t],**stats)
                for t,stats in self.builtins.items()]
        shared=[dict(topic=t,**overview(ids,self.state,self.today)) for t,ids in self.shared.items()]
        kind,topic,reason,keys=self.recommendation(reasons)
        # P0-8: present at most CAPS["card"] due cards today; the rest are
        # paced to later days in presentation only (due dates untouched).
        pacing=due_queue.plan(
            [dict(kind="card",due_on=self.state[q]["due_on"],skill=q) for q in self.due],
            self.today)
        return dict(day=self.today,topics=topics,shared=shared,
                    summary=overview(BY_ID,self.state,self.today),
                    due=len(self.due),due_today=len(pacing["today"]),
                    deferred=pacing["deferred_count"],deferred_from=pacing["next_on"],
                    new=len(self.names)-sum(key in self.state for key in self.names),
                    next=dict(kind=kind,topic=topic,reason=reason,count=len(keys)))


async def _load(db,who,*,suggest):
    tenant,learner=who["tenant_id"],who["subject_id"]
    day=await db.fetchval("SELECT (current_timestamp AT TIME ZONE 'Asia/Shanghai')::date")
    state={r["card_id"]:r for r in await db.fetch(study_growth.LAST_SQL,tenant,learner)}
    shared=await db.fetch(SHARED,tenant,learner,community.CARD_LIMIT,day)
    deck=Deck(day,state,shared)
    reasons={}
    if suggest and deck.recommendation({})[0]=="learn":
        profile=await skill_progress._read(db,who,None,staff=False)
        misses=await db.fetch(card_studio.MISSES,tenant,learner,day)
        reasons=priorities(profile["topics"],misses)
    return deck,reasons


async def _payload(db,who,mode,topic,chapter=None):
    deck,reasons=await _load(db,who,suggest=mode=="next" and chapter is None)
    kind,chosen,reason,keys=deck.chapter_batch(chapter) if chapter else deck.choose(mode,topic,reasons)
    tenant,learner=who["tenant_id"],who["subject_id"]
    flags={r["item_id"]:r for r in await db.fetch("""SELECT item_id,saved,helpful FROM school_community_interactions
         WHERE tenant_id=$1 AND learner_id=$2 AND item_id=ANY($3::text[])""",tenant,learner,keys)}
    peer_keys=[k for k in keys if k not in BY_ID]
    peers={}
    if peer_keys:
        rows=await db.fetch("""SELECT id::text AS id,title,body FROM school_community_posts
            WHERE tenant_id=$1 AND kind='flashcard' AND state='published' AND id::text=ANY($2::text[])""",
            tenant,peer_keys)
        peers={r["id"]:r for r in rows}
    cards=[]
    for key in keys:
        source=BY_ID.get(key)
        if source:
            title,body=source["front"],source["back"]
        else:
            title,body=peers[key]["title"],peers[key]["body"]
        own=flags.get(key,{})
        card=dict(id=key,topic=deck.names[key],title=title,body=body,
                  starter=bool(source),saved=own.get("saved",False))
        if mode in ("next", "topic") and key in _CONCEPT:
            card["concept"] = dict(_CONCEPT[key])
        if mode=="peers":
            card["helpful"]=own.get("helpful",False)
        cards.append(card)
    return dict(kind=kind,topic=chosen,reason=reason,cards=cards)


def routes(student,budget):
    router=APIRouter()
    chapters=sorted({learning_links.CHAPTERS[t] for t in TOPICS})

    @router.get("/v1/card-path")
    async def path(request:Request,tracks:bool=False,who=Depends(student)):
        await budget(request,who,"card-path",60)
        async with request.app.state.pool.acquire() as db, db.transaction(isolation="repeatable_read",readonly=True):
            deck,reasons=await _load(db,who,suggest=not tracks)
            result=deck.report(reasons)
            if tracks:
                result["tracks"]={}
                for chapter in chapters:
                    kind,topic,reason,keys=deck.chapter_batch(chapter)
                    result["tracks"][str(chapter)]=dict(kind=kind,topic=topic,reason=reason,count=len(keys),chapter=chapter)
                result["next"]=result["tracks"]["1"]
            days=await db.fetch(study_growth.DAILY_SQL,who["tenant_id"],who["subject_id"],
                                study_growth.DAILY_LIMIT,deck.today)
            result["growth"]=study_growth._summary(days,deck.today)
            return result

    @router.get("/v1/card-session")
    async def session(request:Request,mode:Literal["next","topic","shared","peers","relay"]="next",
                      topic:str|None=Query(None,min_length=1,max_length=40),chapter:int|None=Query(None,ge=1,le=max(chapters)),who=Depends(student)):
        await budget(request,who,"card-session",60)
        if (mode=="next")!=(topic is None) or (chapter is not None and mode!="next"):
            raise HTTPException(422,"Choose a topic for this type of practice.")
        async with request.app.state.pool.acquire() as db, db.transaction(isolation="repeatable_read",readonly=True):
            if mode=="relay":
                tenant=who["tenant_id"]
                return await class_relay.cards(db,tenant,who["subject_id"],topic,
                                               class_relay.roster(request.app.state,tenant))
            return await _payload(db,who,mode,topic,chapter)

    return router
