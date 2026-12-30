"""Authenticated local exam catalogue. No source paths, free-form queries or remote media."""
import json
import os
import re
import sqlite3
from pathlib import Path

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from fastapi.responses import FileResponse, Response
from pydantic import BaseModel, ConfigDict, Field, field_validator
from starlette.concurrency import run_in_threadpool

from question_bank import Catalog
import paper_chapters
from bank_grading import release_text
from scan_cache import accepts_webp, read_webp
from student_memory_exchange import TOPIC


TOPIC_MAPPING_SCHEMA = """
CREATE TABLE IF NOT EXISTS school_question_topics (
    tenant_id text NOT NULL, question_id text NOT NULL REFERENCES school_questions(id),
    topic_refs text[] NOT NULL CHECK(cardinality(topic_refs) <= 12),
    revision integer NOT NULL CHECK(revision > 0), teacher_id text NOT NULL,
    published_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(tenant_id,question_id)
);
"""


async def trusted_topic_refs(conn, tenant_id, question_id):
    """Only an explicit publication by a teacher in the current class grants topic scope."""
    refs = await conn.fetchval("""SELECT topic_refs FROM school_question_topics
        WHERE tenant_id=$1 AND question_id=$2""", tenant_id, question_id)
    return tuple(refs or ())


class TopicPublication(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    topic_refs: list[str] = Field(max_length=12)
    expected_revision: int = Field(ge=0, le=2147483646)

    @field_validator("topic_refs")
    @classmethod
    def syllabus_codes(cls, refs):
        if len(set(refs)) != len(refs) or any(not TOPIC.fullmatch(code) for code in refs):
            raise ValueError("Distinct 9618 syllabus codes required")
        return sorted(refs)


class BankUnavailable(Exception):
    pass


def configured_catalog():
    path = os.getenv("SCHOOL_CATALOG")
    if not path:
        raise BankUnavailable
    return Catalog(path)


async def query_bank(method, *args, **kwargs):
    def read():
        bank = configured_catalog()
        result = getattr(bank, method)(*args, **kwargs)
        if method == "list_questions":
            return [paper_chapters.teacher_row(bank, row) for row in result]
        if method == "get_question":
            return paper_chapters.teacher_row(bank, result)
        return result
    try:
        return await run_in_threadpool(read)
    except (BankUnavailable, OSError, sqlite3.Error, ValueError, KeyError,
            TypeError, AttributeError, IndexError, RecursionError):
        raise HTTPException(503, "Question catalogue unavailable") from None


def require_question_id(question_id):
    if not re.fullmatch(r"9618_[sw][0-9]{2}_[1-4][1-3]_q[1-9][0-9]?", question_id):
        raise HTTPException(404, "Unknown question")


_SCREENSHOT_CACHE = None


def screenshot_reviews():
    global _SCREENSHOT_CACHE
    if _SCREENSHOT_CACHE is None:
        loaded = _load_screenshot_reviews()
        if loaded is not None:
            _SCREENSHOT_CACHE = loaded
            return loaded
        return {}
    return _SCREENSHOT_CACHE


def _clear_screenshot_cache():
    global _SCREENSHOT_CACHE
    _SCREENSHOT_CACHE = None


screenshot_reviews.cache_clear = _clear_screenshot_cache


def _load_screenshot_reviews():
    path = Path(__file__).parent / "bank_data" / "practice_screenshots_v1.json"
    try:
        with path.open("rb") as handle:
            raw = handle.read(1024 * 1024 + 1)
        if len(raw) > 1024 * 1024:
            return None
        data = json.loads(raw.decode("utf8"))
    except (OSError, ValueError, RecursionError):
        data = None
    if not isinstance(data, dict):
        return None
    # A malformed entry stays present with empty fields so callers fail
    # closed (fingerprint mismatch) instead of crashing or falling through
    # to an unreviewed image.
    return {key: value if isinstance(value, dict)
            and isinstance(value.get("question_fingerprint"), str)
            and isinstance(value.get("png_sha256"), str)
            else {"question_fingerprint": "", "png_sha256": ""}
            for key, value in data.items()}


async def practice_image(question_id, fingerprint, published, full_bank=False):
    review = screenshot_reviews().get(question_id)
    if review:
        if review["question_fingerprint"] != fingerprint:
            return None
        return await query_bank("get_image", question_id, reviewed_sha256=review["png_sha256"])
    if full_bank:
        if not published:
            return None
        return await query_bank("full_bank_image", question_id, fingerprint)
    if published:
        return await query_bank("get_image", question_id)
    return None


async def published_image_available(question_id, fingerprint, published, full_bank=False):
    try:
        return await practice_image(question_id, fingerprint, published, full_bank) is not None
    except HTTPException as exc:
        if exc.status_code != 503:
            raise
        # PostgreSQL still has the text of this exercise while the snapshot is offline.
        return False


def make_bank_router(teacher_dependency, student_dependency=None):
    router = APIRouter()
    prefix = "/v1/teacher/catalog"
    teacher_only = [Depends(teacher_dependency)]

    @router.get("/school-catalog.js")
    async def catalog_script():
        return FileResponse(Path(__file__).parent / "web" / "school-catalog.js", media_type="text/javascript")

    @router.get(prefix + "/summary", dependencies=teacher_only)
    async def summary():
        return await query_bank("summary")

    @router.get(prefix, dependencies=teacher_only)
    async def catalogue(paper: int | None = Query(None, ge=1, le=4),
                        task_type: str | None = Query(None, max_length=80),
                        limit: int = Query(50, ge=1, le=200), offset: int = Query(0, ge=0, le=2147483647)):
        return await query_bank("list_questions", paper=paper, task_type=task_type, limit=limit, offset=offset)

    @router.get(prefix + "/{question_id}", dependencies=teacher_only)
    async def detail(question_id: str, request: Request):
        require_question_id(question_id)
        row = await query_bank("get_question", question_id, include_rubric=True)
        if row is None:
            raise HTTPException(404, "Unknown question")
        pool = getattr(request.app.state,"pool",None)
        if pool is not None:
            fingerprint=await pool.fetchval("SELECT fingerprint FROM school_questions WHERE id=$1",question_id)
            if fingerprint:
                row.update(await run_in_threadpool(release_text,question_id,fingerprint,row["max_marks"]))
        return row

    @router.get(prefix + "/{question_id}/topics")
    async def topic_mapping(question_id: str, request: Request, who=Depends(teacher_dependency)):
        require_question_id(question_id)
        row = await request.app.state.pool.fetchrow("""SELECT topic_refs,revision FROM school_question_topics
            WHERE tenant_id=$1 AND question_id=$2""", who["tenant_id"], question_id)
        return dict(row) if row else {"topic_refs": [], "revision": 0}

    @router.put(prefix + "/{question_id}/topics")
    async def publish_topics(question_id: str, body: TopicPublication, request: Request,
                             who=Depends(teacher_dependency)):
        require_question_id(question_id)
        pool = request.app.state.pool
        tenant, teacher = who["tenant_id"], who["subject_id"]
        if body.expected_revision == 0:
            revision = await pool.fetchval("""INSERT INTO school_question_topics
                (tenant_id,question_id,topic_refs,revision,teacher_id)
                SELECT $1,id,$3::text[],1,$4 FROM school_questions WHERE id=$2
                ON CONFLICT DO NOTHING RETURNING revision""", tenant, question_id, body.topic_refs, teacher)
        else:
            revision = await pool.fetchval("""UPDATE school_question_topics SET topic_refs=$3,
                revision=revision+1,teacher_id=$4,published_at=now()
                WHERE tenant_id=$1 AND question_id=$2 AND revision=$5 RETURNING revision""",
                tenant, question_id, body.topic_refs, teacher, body.expected_revision)
        if revision is None:
            # A retried PUT after a lost response is idempotent for the same confirmed revision.
            row = await pool.fetchrow("""SELECT revision,topic_refs FROM school_question_topics
                WHERE tenant_id=$1 AND question_id=$2""", tenant, question_id)
            if row and row["revision"] == body.expected_revision + 1 and row["topic_refs"] == body.topic_refs:
                revision = row["revision"]
            elif not await pool.fetchval("SELECT 1 FROM school_questions WHERE id=$1", question_id):
                raise HTTPException(404, "Unknown published question")
            else:
                raise HTTPException(409, "Topic mapping has changed")
        return {"topic_refs": body.topic_refs, "revision": revision}

    def screenshot(blob, media_type="image/png", *, vary=False):
        if blob is None:
            raise HTTPException(404, "No available image")
        headers = {
            "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff",
            "Referrer-Policy": "no-referrer",
        }
        if vary:
            headers["Vary"] = "Accept"
        return Response(blob, media_type=media_type, headers=headers)

    @router.get(prefix + "/{question_id}/image", dependencies=teacher_only)
    async def preview(question_id: str):
        require_question_id(question_id)
        return screenshot(await query_bank("get_image", question_id, published_only=False))

    if student_dependency is not None:
        @router.get("/v1/questions/{question_id}/image", dependencies=[Depends(student_dependency)])
        async def exercise_image(question_id: str, request: Request):
            require_question_id(question_id)
            row = await request.app.state.pool.fetchrow("""
                SELECT fingerprint, (provenance->'question_image'='true'::jsonb) IS TRUE AS published,
                    (provenance->'full_bank'='true'::jsonb) IS TRUE AS full_bank
                FROM school_questions WHERE id=$1""", question_id)
            if row is None:
                raise HTTPException(404, "No available image")
            png = await practice_image(question_id, row["fingerprint"], row["published"], row["full_bank"])
            if png and accepts_webp(",".join(request.headers.getlist("accept"))):
                webp = await run_in_threadpool(read_webp, os.getenv("SCHOOL_CATALOG"), png)
                if webp:
                    return screenshot(webp, "image/webp", vary=True)
            return screenshot(png, vary=True)

    return router
