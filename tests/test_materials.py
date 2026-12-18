"""Synthetic Paper 1 material and permission tests. No archive, credentials or provider required."""
import asyncio
import base64
import io
import os
import struct
import unittest
from unittest.mock import patch
from urllib.parse import urlsplit
from uuid import uuid4
import zlib

from course_materials import MAX_PDF_BYTES, PDF_PREFIX, UPLOAD_BODY_LIMIT, _validate_document


def pdf_data(raw):
    return PDF_PREFIX + base64.b64encode(raw).decode("ascii")


def object_stream_pdf(external=False):
    # A compressed catalog, page tree and page, with optional URI action inside the compressed object.
    action = b" /AA << /O << /S /URI /URI (https://example.invalid/) >> >>" if external else b""
    objects = [b"<< /Type /Catalog /Pages 2 0 R >>", b"<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
               b"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 100 100]" + action + b" >>"]
    index, data = b"", b""
    for i, obj in enumerate(objects, 1):
        index += b"%d %d " % (i, len(data))
        data += obj+b"\n"
    content = zlib.compress(index+data)
    raw = b"%PDF-1.7\n%\xe1\xe2\xe3\xe4\n"
    stream = len(raw)
    raw += (b"4 0 obj\n<< /Type /ObjStm /N 3 /First %d /Filter /FlateDecode /Length %d >>\nstream\n"
            % (len(index),len(content))) + content + b"\nendstream\nendobj\n"
    cross = len(raw)
    entries = [(0,0,65535),(2,4,0),(2,4,1),(2,4,2),(1,stream,0),(1,cross,0)]
    lookup = b"".join(struct.pack(">BIH", *entry) for entry in entries)
    raw += b"5 0 obj\n<< /Type /XRef /Size 6 /Root 1 0 R /W [1 4 2] /Length %d >>\nstream\n" % len(lookup)
    return raw + lookup + b"\nendstream\nendobj\nstartxref\n%d\n%%%%EOF\n" % cross


class DocumentTest(unittest.TestCase):
    def test_compressed_object_streams_are_inspected(self):
        self.assertTrue(_validate_document(object_stream_pdf()))
        self.assertFalse(_validate_document(object_stream_pdf(True)))

    def test_script_link_encrypted_and_embedded_files_rejected(self):
        from pypdf import PdfWriter
        from pypdf.actions import JavaScript
        for feature in ("script", "link", "attachment", "encrypted"):
            with self.subTest(feature=feature):
                writer = PdfWriter()
                writer.add_blank_page(width=100, height=100)
                if feature == "script":
                    writer.add_open_action(JavaScript("void(0)"))
                elif feature == "link":
                    writer.add_uri(0, "https://example.invalid/", [0,0,10,10])
                elif feature == "attachment":
                    writer.add_attachment("note.txt",b"note")
                else:
                    writer.encrypt("synthetic")
                buffer = io.BytesIO()
                writer.write(buffer)
                self.assertFalse(_validate_document(buffer.getvalue()))


@unittest.skipUnless(os.getenv("SCHOOL_TEST_DATABASE_URL") and os.getenv("SCHOOL_TEST_REDIS_URL"),
                     "Use isolated PostgreSQL and Redis test URLs")
class MaterialsTest(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        import asyncpg
        import httpx
        from redis.asyncio import Redis
        from starlette.datastructures import State
        import student_presence
        from production_api import app
        from production_store import issue_token, migrate

        pg = urlsplit(os.environ["SCHOOL_TEST_DATABASE_URL"])
        redis = urlsplit(os.environ["SCHOOL_TEST_REDIS_URL"])
        if (pg.path != "/cs_validation_v023" or redis.path != "/11" or pg.query or redis.query
                or any(u.hostname not in ("localhost","127.0.0.1","::1") for u in (pg,redis))):
            self.skipTest("Requires the local validation database and Redis DB 11")
        schema = "materials_" + uuid4().hex
        dsn = pg._replace(query="search_path="+schema).geturl()
        self.db = await asyncpg.connect(dsn)
        self.addAsyncCleanup(self.db.close)
        await self.db.execute("CREATE SCHEMA " + schema)
        self.addAsyncCleanup(self.db.execute,"DROP SCHEMA " + schema + " CASCADE")
        await migrate(self.db)
        pool = await asyncpg.create_pool(dsn,min_size=1,max_size=6)
        self.addAsyncCleanup(pool.close)
        cache = Redis.from_url(redis.geturl())
        self.addAsyncCleanup(cache.aclose)
        self.enterContext(patch.object(app,"state",State(dict(pool=pool,redis=cache))))
        self.client = await self.enterAsyncContext(httpx.AsyncClient(transport=httpx.ASGITransport(app=app),
                                                 base_url="http://localhost",trust_env=False))
        async def cleanup(tenant,subject,role):
            if role=="student":
                await student_presence.leave(cache,student_presence.scope_id(tenant,subject))
            await cache.delete(*(f"school:rate:{lane}:{tenant}:{subject}"
                                 for lane in ("materials","material-read","material-download","material-publication")))
        self.auth = {}
        group, other, subject = (str(uuid4()) for _ in range(3))
        for name, tenant, learner in (("teacher",group,str(uuid4())), ("outside_teacher",other,str(uuid4())),
                                      ("me",group,subject), ("peer",group,str(uuid4())), ("outside",other,subject)):
            role = "teacher" if name.endswith("teacher") else "student"
            self.auth[name] = {"Authorization":"Bearer "+await issue_token(self.db,tenant,learner,role,1)}
            self.addAsyncCleanup(cleanup,tenant,learner,role)
        self.payload = dict(request_id=str(uuid4()),chapter=2,title="Routing and addresses",
                            body="Example only: https://example.invalid/\nRead the network diagram.",published=False)
        self.staff = "/v1/teacher/materials"
        self.student = "/v1/materials"

    async def call(self, account, path, method="GET", status=200, **kw):
        resp = await self.client.request(method,path,headers=self.auth.get(account,{}),**kw)
        self.assertEqual(resp.status_code,status)
        if status==200:
            self.assertIn("no-store",resp.headers["cache-control"])
        return resp

    async def test_publication_receipts_withdrawal_and_tenant_scope(self):
        saved = await self.call("teacher",self.staff,"POST",json=self.payload)
        item = "/"+saved.json()["id"]
        staff,student = self.staff+item,self.student+item
        await self.call(None,self.student+"?chapter=2",status=401)
        await self.call("me",self.staff,"POST",403,json=self.payload)
        await self.call("me",student,status=404)
        await self.call("me",student+"/read","PUT",404)
        self.assertEqual((await self.call("me",self.student+"?chapter=2")).json()["counts"],{})
        self.assertEqual((await self.call("teacher",staff)).json()["body"],self.payload["body"])
        await self.call("outside_teacher",staff+"/publication","PUT",404,json={"published":True})
        await self.call("teacher",staff+"/publication","PUT",json={"published":True})
        await self.call("outside",student,status=404)
        await self.call("outside",student+"/read","PUT",404)
        await self.call("outside_teacher",staff,status=404)
        await self.call("me",staff,status=403)
        await self.call("teacher",student+"/read","PUT",403)
        self.assertFalse((await self.call("me",student)).json()["is_read"])
        self.assertEqual((await self.call("me",self.student+"?chapter=1")).json()["items"],[])
        summary=(await self.call("me",self.student+"?chapter=2")).json()
        self.assertEqual(summary["counts"],{"2":1})
        self.assertNotIn("body",summary["items"][0])
        self.assertNotIn("readers",summary["items"][0])
        self.assertEqual((await self.call("teacher",staff)).json()["readers"],0)
        await asyncio.gather(*(self.call("me",student+"/read","PUT") for _ in range(5)))
        self.assertEqual((await self.call("teacher",staff)).json()["readers"],1)
        self.assertTrue((await self.call("me",student)).json()["is_read"])
        self.assertFalse((await self.call("peer",student)).json()["is_read"])
        await self.call("peer",student+"/read","PUT")
        self.assertEqual((await self.call("teacher",staff)).json()["readers"],2)
        await self.call("teacher",staff+"/publication","PUT",json={"published":False})
        await self.call("me",student,status=404)
        await self.call("me",student+"/read","PUT",404)
        self.assertEqual((await self.call("me",self.student+"?chapter=2")).json()["items"],[])

    async def test_idempotency_and_input_contract(self):
        replies = await asyncio.gather(*(self.call("teacher",self.staff,"POST",json=self.payload) for _ in range(4)))
        self.assertEqual(len({res.json()["id"] for res in replies}),1)
        await self.call("teacher",self.staff,"POST",409,json={**self.payload,"title":"Other"})
        for patch_fields in ({"chapter":True},{"chapter":9},{"chapter":0},{"title":" "},{"body":" "},
                             {"pdf_url":"https://example.invalid/file.pdf"},{"pdf":"https://example.invalid/"},
                             {"pdf":"data:text/plain;base64,YQ=="},{"pdf":pdf_data(b"%PDF-1.4\ntruncated\n%%EOF")},
                             {"pdf":pdf_data(object_stream_pdf(True))}):
            await self.call("teacher",self.staff,"POST",422,json={**self.payload,**patch_fields})
        self.assertEqual(await self.db.fetchval("SELECT count(*) FROM school_materials"),1)

    async def test_pdf_is_authorized_and_download_only(self):
        raw=object_stream_pdf()
        # Add a valid PDF comment before the startxref footer, exceeding the generic request limit.
        raw=raw.replace(b"startxref",b"%PAD"+b"0"*70000+b"\nstartxref")
        result=await self.call("teacher",self.staff,"POST",json={**self.payload,"pdf":pdf_data(raw),"published":True})
        path="/"+result.json()["id"]
        for account,base in (("teacher",self.staff),("me",self.student)):
            res=await self.call(account,base+path+"/pdf")
            self.assertEqual(res.content,raw)
            self.assertEqual(res.headers["content-type"],"application/octet-stream")
            self.assertTrue(res.headers["content-disposition"].startswith("attachment;"))
            self.assertIn("sandbox",res.headers["content-security-policy"])
            self.assertEqual(res.headers["x-content-type-options"],"nosniff")
        await self.call("outside",self.student+path+"/pdf",status=404)
        await self.call("outside_teacher",self.staff+path+"/pdf",status=404)
        await self.call("teacher",self.staff+path+"/publication","PUT",json={"published":False})
        await self.call("me",self.student+path+"/pdf",status=404)
        await self.call("teacher",self.staff,"POST",413,content=b"x"*(UPLOAD_BODY_LIMIT+1))
        await self.call("teacher",self.staff+path+"/publication","PUT",413,content=b"x"*65537)
        await self.call("teacher",self.staff,"POST",422,json={**self.payload,"pdf":pdf_data(b"0"*(MAX_PDF_BYTES+1))})
