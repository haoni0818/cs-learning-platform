"""Offline only. Synthetic GLB triangles and a fake Meshy transport."""
import json
from pathlib import Path
import struct
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch

from scripts import meshy_asset as tool


PREVIEW = "00000000-0000-4000-8000-000000000001"
REFINE = "00000000-0000-4000-8000-000000000002"
BRIEF = "A sculpted woodland bench with fern leaves."
SIGNED = "https://assets.meshy.ai/private/model.glb?Signature=sensitive-value"


def triangle(**extra):
    binary = struct.pack("<9f", 0, 0, 0, 1, 0, 0, 0, 1, 0)
    asset = dict(asset={"version": "2.0"}, buffers=[dict(byteLength=len(binary))],
                 bufferViews=[dict(buffer=0, byteLength=len(binary))],
                 accessors=[dict(bufferView=0, type="VEC3", componentType=5126, count=3,
                                 min=[0, 0, 0], max=[1, 1, 0])],
                 meshes=[dict(primitives=[dict(attributes={"POSITION": 0})])],
                 scenes=[dict(nodes=[0])], scene=0, nodes=[dict(mesh=0)])
    asset.update(extra)
    raw = json.dumps(asset).encode()
    raw += b" " * (-len(raw) % 4)
    return (struct.pack("<4sIII4s", b"glTF", 2, 28+len(raw)+len(binary), len(raw), b"JSON")
            + raw + struct.pack("<I4s", len(binary), b"BIN\0") + binary)


class MeshyAssetTests(unittest.TestCase):
    def setUp(self):
        tmp = TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.out = Path(tmp.name) / "job"
        self.enterContext(patch.dict(tool.os.environ, MESHY_API_KEY="synthetic-key"))
        self.http = self.enterContext(patch.object(tool, "_http"))
        self.enterContext(patch.object(tool.http.client, "HTTPSConnection",
                                       side_effect=AssertionError("Network forbidden")))

    def create(self, stage="preview"):
        return tool.run(stage, self.out, brief=BRIEF, live=True, approve=True)

    def test_offline_default_and_teacher_approval(self):
        dry = tool.run("preview", self.out, brief=BRIEF)
        self.assertEqual(dry["status"], "DRY_RUN")
        self.assertNotIn(BRIEF, str(dry))
        for text in ("teacher@example.test", "https://example.test/", "phone 111-222-3333"):
            with self.assertRaises(tool.AssetError):
                tool.run("preview", self.out, brief=text, live=True, approve=True)
        with self.assertRaises(tool.AssetError):
            tool.run("preview", self.out, brief=BRIEF, live=True)
        with self.assertRaises(tool.AssetError):
            tool.run("preview", tool.ROOT, brief=BRIEF, live=True, approve=True)
        self.assertFalse(self.out.exists())
        self.http.assert_not_called()

    def test_two_separate_paid_steps_and_private_download(self):
        def transport(host, path, limit, *, key=None, body=None):
            if host == "assets.meshy.ai":
                self.assertIsNone(key)
                self.assertLess(limit, 40*1024*1024)
                return triangle(), 0
            self.assertEqual((host, key), ("api.meshy.ai", "synthetic-key"))
            if body:
                payload = json.loads(body)
                if path.endswith("/text-to-3d"):
                    self.assertIs(payload["should_texture"], False)
                    task_id, kind = PREVIEW, "text-to-3d"
                else:
                    self.assertEqual(path, "/openapi/v2/retexture")
                    self.assertEqual(payload["input_task_id"], PREVIEW)
                    self.assertTrue(payload["enable_pbr"])
                    self.assertEqual(payload["texture_resolution"], "2k")
                    task_id, kind = REFINE, "retexture"
                return json.dumps(dict(id=task_id, type=kind, status="PENDING")).encode(), 8
            task_id = path.removeprefix("/openapi/v2/tasks/")
            kind = {PREVIEW: "text-to-3d", REFINE: "retexture"}[task_id]
            return json.dumps(dict(id=task_id, type=kind, status="SUCCEEDED", input=dict(prompt=BRIEF),
                                   output=dict(model_urls=dict(glb=SIGNED)))).encode(), 0

        self.http.side_effect = transport
        self.assertEqual(self.create()["retry_after"], 8)
        with self.assertRaises(tool.AssetError):
            self.create("refine")
        preview = tool.run("download", self.out, live=True)
        self.assertTrue(preview["downloaded"])
        self.assertEqual(self.create("refine")["task_id"], REFINE)
        final = tool.run("download", self.out, stage="refine", live=True)
        self.assertEqual((self.out / final["filename"]).read_bytes(), triangle())
        self.assertTrue(final["downloaded"])
        local = str([preview, final]).encode() + b"".join(p.read_bytes() for p in self.out.iterdir())
        for secret in (BRIEF, "synthetic-key", "sensitive-value"):
            self.assertNotIn(secret.encode(), local)

    def test_uncertain_submission_fails_closed_and_recovers_by_id(self):
        self.http.side_effect = TimeoutError(SIGNED)
        for _ in range(2):
            with self.assertRaises(tool.AssetError) as caught:
                self.create()
            self.assertNotIn(SIGNED, str(caught.exception))
        self.http.assert_called_once()
        sent = json.loads(self.http.call_args.kwargs["body"])
        record = dict(id=PREVIEW, type="text-to-3d", status="IN_PROGRESS", progress=71)
        self.http.side_effect = None
        self.http.return_value = json.dumps(dict(record, input={})).encode(), 5
        with self.assertRaises(tool.AssetError):
            tool.run("recover", self.out, task_id=PREVIEW, live=True)
        self.http.return_value = json.dumps(dict(record, input=sent)).encode(), 5
        tool.run("recover", self.out, task_id=PREVIEW, live=True)
        self.assertEqual(tool.run("status", self.out, live=True)["progress"], 71)
        self.assertTrue(all(c.kwargs["body"] is None for c in self.http.call_args_list[1:]))

    def test_no_external_dependencies_or_arbitrary_download_hosts(self):
        for url in (SIGNED.replace("https", "http"), SIGNED.replace(".ai/", ".ai.example/"),
                    SIGNED.replace("assets.", "other@assets.")):
            with self.assertRaises(tool.AssetError):
                tool._download(url)
        self.http.assert_not_called()
        for payload in (triangle(images=[{"uri": SIGNED}]), triangle(animations=[{}]),
                        triangle(images=[dict(bufferView=0, mimeType="image/jpeg")]),
                        triangle()[:-1], triangle(asset=dict(version="2.0", generator=BRIEF))):
            with self.assertRaises(tool.AssetError):
                tool._validate_glb(payload, (BRIEF,))
