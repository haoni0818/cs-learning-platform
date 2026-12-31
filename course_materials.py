"""Class-scoped Paper 1 reading, with local static PDF attachments and explicit read receipts."""
import asyncio
import base64
import binascii
import hashlib
import io
import os
from pathlib import Path
import re
import subprocess
import sys
from uuid import UUID, uuid4

MAX_PDF_BYTES = 6 * 1024 * 1024
PDF_PREFIX = "data:application/pdf;base64,"
MAX_PDF_FIELD = len(PDF_PREFIX) + 4 * ((MAX_PDF_BYTES + 2) // 3)
UPLOAD_BODY_LIMIT = 8 * 1024 * 1024 + 65536


def _validate_document(raw):
    """Visit the PDF object graph, including compressed objects, without rendering any content."""
    from pypdf import PdfReader
    from pypdf.generic import IndirectObject, NameObject, StreamObject

    forbidden = {
        "/AA", "/JS", "/JavaScript", "/URI", "/Launch", "/GoToR", "/GoToE", "/SubmitForm",
        "/ImportData", "/XFA", "/EmbeddedFiles", "/EmbeddedFile", "/FileAttachment", "/Filespec",
        "/RichMedia", "/Movie", "/Sound", "/Rendition", "/3D", "/GoToDp", "/GoTo3DView",
    }
    reader = PdfReader(io.BytesIO(raw), strict=True, xref_stream_maximum_entries=100000,
                       xref_rebuild_maximum_entries=100000)
    try:
        if reader.is_encrypted or reader.root_object.get("/Type") != "/Catalog" or not len(reader.pages):
            return False
        stack, seen = [reader.trailer], set()
        visited = 0
        while stack:
            visited += 1
            if visited > 500000:
                return False
            item = stack.pop()
            if isinstance(item, IndirectObject):
                key = item.idnum, item.generation
                if key not in seen:
                    seen.add(key)
                    obj = item.get_object()
                    if obj is None:
                        return False
                    stack.append(obj)
            elif isinstance(item, dict):
                if forbidden.intersection(item) or (isinstance(item, StreamObject) and "/F" in item):
                    return False
                # Bound before extending: one huge container must not
                # amplify memory far beyond the input before counting.
                if len(stack) + len(item) > 500000:
                    return False
                stack.extend(item.values())
            elif isinstance(item, list):
                if len(stack) + len(item) > 500000:
                    return False
                stack.extend(item)
            elif isinstance(item, NameObject) and item in forbidden:
                return False
        return True
    finally:
        reader.close()


if __name__ == "__main__":
    # Isolate the parser from the API process. Only the PDF bytes are supplied on stdin.
    if sys.platform == "linux":
        import resource
        resource.setrlimit(resource.RLIMIT_AS, (512 << 20, 512 << 20))
    try:
        ok = _validate_document(sys.stdin.buffer.read(MAX_PDF_BYTES + 1))
    except Exception:
        ok = False
    raise SystemExit(0 if ok else 1)


from fastapi import APIRouter, Depends, HTTPException, Query, Request, Response
from pydantic import BaseModel, ConfigDict, Field, field_validator


SCHEMA = """
CREATE TABLE school_materials(
    tenant_id text NOT NULL,
    id uuid NOT NULL,
    teacher_id text NOT NULL,
    request_id uuid NOT NULL,
    digest bytea NOT NULL,
    chapter smallint NOT NULL CHECK (chapter BETWEEN 1 AND 8),
    title text NOT NULL CHECK (length(title) BETWEEN 1 AND 120),
    body text NOT NULL CHECK (length(body) BETWEEN 1 AND 12000),
    pdf bytea CHECK (octet_length(pdf) BETWEEN 1 AND 6291456),
    published boolean NOT NULL,
    changed_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY(tenant_id,id),
    UNIQUE(tenant_id,teacher_id,request_id)
);
CREATE INDEX school_materials_chapter ON school_materials(tenant_id,chapter,changed_at DESC,id);
CREATE TABLE school_material_reads(
    tenant_id text NOT NULL,
    material_id uuid NOT NULL,
    learner_id text NOT NULL,
    read_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY(tenant_id,material_id,learner_id),
    FOREIGN KEY(tenant_id,material_id) REFERENCES school_materials(tenant_id,id)
);
"""


class NewMaterial(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    request_id: UUID
    chapter: int = Field(strict=True, ge=1, le=8)
    title: str = Field(min_length=1, max_length=120)
    body: str = Field(min_length=1, max_length=12000)
    pdf: str | None = Field(default=None, max_length=MAX_PDF_FIELD)
    published: bool = Field(default=True, strict=True)

    @field_validator("title", "body")
    @classmethod
    def plain_text(cls, value):
        if re.search(r"[\x00-\x08\x0b\x0c\x0e-\x1f\ud800-\udfff]", value):
            raise ValueError("Invalid text")
        return value


class Publication(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    published: bool


def _pdf(raw):
    if not raw.startswith(PDF_PREFIX):
        raise HTTPException(422, "Choose a local PDF.")
    try:
        data = base64.b64decode(raw[len(PDF_PREFIX):], validate=True)
    except (ValueError, binascii.Error):
        raise HTTPException(422, "Could not read this PDF.") from None
    if not 0 < len(data) <= MAX_PDF_BYTES:
        raise HTTPException(413, "PDFs must be 6 MiB or smaller.")
    if not re.match(rb"%PDF-(?:1\.[0-7]|2\.0)\s", data) or not data.rstrip().endswith(b"%%EOF"):
        raise HTTPException(422, "Invalid PDF.")
    try:
        # Do not give the PDF parser the service's database or provider credentials.
        environment = {k: os.environ[k] for k in ("SYSTEMROOT", "WINDIR", "TEMP", "TMP", "LANG") if k in os.environ}
        result = subprocess.run([sys.executable, "-I", "-B", str(Path(__file__).resolve())], input=data,
                                timeout=12, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
                                env=environment, check=False)
    except subprocess.TimeoutExpired:
        raise HTTPException(422, "PDF check timed out. Try a smaller file.") from None
    except OSError:
        raise HTTPException(503, "PDF checks unavailable.") from None
    if result.returncode:
        raise HTTPException(422, "Use an unprotected PDF without scripts, external links or embedded files.")
    return data


def make_materials_router(student, teacher, budget):
    router = APIRouter()

    @router.post("/v1/teacher/materials")
    async def create(request: Request, material: NewMaterial, who=Depends(teacher)):
        await budget(request, who, "materials", 20)
        file = None
        if material.pdf is not None:
            if not hasattr(request.app.state, "pdf_slots"):
                request.app.state.pdf_slots = asyncio.Semaphore(2)
            slots = request.app.state.pdf_slots
            await slots.acquire()
            task = asyncio.ensure_future(asyncio.to_thread(_pdf, material.pdf))
            try:
                file = await asyncio.shield(task)
            finally:
                # Cancellation does not stop the PDF subprocess thread;
                # hold the slot until it actually finishes.
                if task.done(): slots.release()
                else: task.add_done_callback(lambda _: slots.release())
        digest = hashlib.sha256(material.model_dump_json().encode()).digest()
        key = who["tenant_id"], who["subject_id"], material.request_id
        async with request.app.state.pool.acquire() as db, db.transaction():
            row = await db.fetchrow("""INSERT INTO school_materials
                (tenant_id,teacher_id,request_id,id,digest,chapter,title,body,pdf,published)
                VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
                ON CONFLICT (tenant_id,teacher_id,request_id) DO NOTHING RETURNING id,published""",
                *key, uuid4(), digest, material.chapter, material.title, material.body, file, material.published)
            if not row:
                row = await db.fetchrow("""SELECT id,published FROM school_materials
                    WHERE tenant_id=$1 AND teacher_id=$2 AND request_id=$3 AND digest=$4""", *key, digest)
                if not row:
                    raise HTTPException(409, "This resource changed. Submit again.")
        return dict(row)

    @router.put("/v1/teacher/materials/{material_id}/publication")
    async def publish(material_id: UUID, state: Publication, request: Request, who=Depends(teacher)):
        await budget(request, who, "material-publication", 60)
        row = await request.app.state.pool.fetchrow("""UPDATE school_materials
            SET changed_at=CASE WHEN published<>$3 THEN now() ELSE changed_at END, published=$3
            WHERE tenant_id=$1 AND id=$2 RETURNING id,published""",
            who["tenant_id"], material_id, state.published)
        if not row:
            raise HTTPException(404, "Resource not found.")
        return dict(row)

    @router.put("/v1/materials/{material_id}/read")
    async def mark_read(material_id: UUID, request: Request, who=Depends(student)):
        await budget(request, who, "material-read", 90)
        tenant = who["tenant_id"]
        async with request.app.state.pool.acquire() as db, db.transaction():
            # Serialize an acknowledgement with a concurrent withdrawal.
            if not await db.fetchval("""SELECT 1 FROM school_materials
                    WHERE tenant_id=$1 AND id=$2 AND published FOR SHARE""", tenant, material_id):
                raise HTTPException(404, "Resource unpublished or withdrawn.")
            await db.execute("""INSERT INTO school_material_reads(tenant_id,material_id,learner_id)
                VALUES ($1,$2,$3) ON CONFLICT DO NOTHING""", tenant, material_id, who["subject_id"])
        return {"read": True}

    def views(prefix, dependency, staff):
        # Only fixed SQL fragments depend on the router. The tenant always comes from the session.
        visible = "" if staff else " AND m.published"
        readers = ("(SELECT count(*) FROM school_material_reads r "
                   "WHERE r.tenant_id=m.tenant_id AND r.material_id=m.id) AS readers" if staff else
                   "EXISTS(SELECT 1 FROM school_material_reads r WHERE r.tenant_id=m.tenant_id "
                   "AND r.material_id=m.id AND r.learner_id=$3) AS is_read")
        columns = "m.id,m.title,m.chapter,m.changed_at,m.published,coalesce(octet_length(m.pdf),0) AS pdf_bytes," + readers

        @router.get(prefix)
        async def materials(request: Request, chapter: int = Query(ge=1, le=8),
                            offset: int = Query(0, ge=0, le=2147483647), who=Depends(dependency)):
            params = [who["tenant_id"], chapter]
            if not staff:
                params.append(who["subject_id"])
            rows = await request.app.state.pool.fetch(f"""SELECT {columns}
                FROM school_materials m WHERE m.tenant_id=$1 AND m.chapter=$2{visible}
                ORDER BY m.changed_at DESC,m.id LIMIT 31 OFFSET ${len(params)+1}""", *params, offset)
            counts = await request.app.state.pool.fetch(f"""SELECT chapter,count(*) AS n
                FROM school_materials m WHERE m.tenant_id=$1{visible} GROUP BY chapter""", who["tenant_id"])
            return {"items": [dict(row) for row in rows[:30]], "more": len(rows)>30,
                    "counts": {str(row["chapter"]): row["n"] for row in counts}}

        @router.get(prefix + "/{material_id}")
        async def detail(material_id: UUID, request: Request, who=Depends(dependency)):
            params = [who["tenant_id"], material_id]
            if not staff:
                params.append(who["subject_id"])
            row = await request.app.state.pool.fetchrow(f"""SELECT {columns},m.body
                FROM school_materials m WHERE m.tenant_id=$1 AND m.id=$2{visible}""", *params)
            if not row:
                raise HTTPException(404, "Resource missing or withdrawn.")
            return dict(row)

        @router.get(prefix + "/{material_id}/pdf")
        async def download(material_id: UUID, request: Request, who=Depends(dependency)):
            await budget(request, who, "material-download", 30)
            row = await request.app.state.pool.fetchrow(f"""SELECT m.chapter,m.pdf
                FROM school_materials m WHERE m.tenant_id=$1 AND m.id=$2{visible} AND m.pdf IS NOT NULL""",
                who["tenant_id"], material_id)
            if not row:
                raise HTTPException(404, "Attachment unavailable.")
            return Response(row["pdf"], media_type="application/octet-stream", headers={
                "Content-Disposition": f'attachment; filename="paper1-ch{row["chapter"]}-{material_id}.pdf"',
                "Content-Security-Policy": "sandbox; default-src 'none'",
                "Cross-Origin-Resource-Policy": "same-origin",
                "X-Content-Type-Options": "nosniff",
                "Referrer-Policy": "no-referrer",
            })

    views("/v1/materials", student, False)
    views("/v1/teacher/materials", teacher, True)
    return router
