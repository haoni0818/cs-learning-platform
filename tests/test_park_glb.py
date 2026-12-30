"""Exercise the park upload validator with in-memory GLB chunks."""
import json
import struct
import unittest

from fastapi import HTTPException

import park_ideas


def model(data, *, stride=None, **fields):
    view = {"buffer": 0, "byteLength": len(data)}
    if stride is not None:
        view["byteStride"] = stride
    doc = {"asset": {"version": "2.0"}, "meshes": [{}],
           "buffers": [{"byteLength": len(data)}], "bufferViews": [view], **fields}
    raw = json.dumps(doc).encode()
    raw += b" " * (-len(raw) % 4)
    data += b"\0" * (-len(data) % 4)
    return (struct.pack("<4sIII4s", b"glTF", 2, 28 + len(raw) + len(data), len(raw), b"JSON")
            + raw + struct.pack("<I4s", len(data), b"BIN\0") + data)


class ParkGlbTest(unittest.TestCase):
    def assert_invalid(self, upload):
        with self.assertRaises(HTTPException) as caught:
            park_ideas.check_glb(upload)
        self.assertEqual(caught.exception.status_code, 422)

    def test_jpeg_cut_off_in_marker_fill(self):
        image = {"bufferView": 0, "mimeType": "image/jpeg"}
        self.assert_invalid(model(b"\xff\xd8" + b"\xff" * 9, images=[image]))

    def test_jpeg_fill_before_frame_header(self):
        image = {"bufferView": 0, "mimeType": "image/jpeg"}
        # APP segment, fill bytes, then a one-component frame header.
        for marker in (0xC0, 0xC2):
            with self.subTest(marker=marker):
                header = (b"\xff\xd8\xff\xe0\x00\x04AB\xff\xff\xff" + bytes([marker])
                          + b"\x00\x0b\x08\x00\x20\x00\x10\x01\x01\x11\x00")
                park_ideas.check_glb(model(header, images=[image]))

    def test_explicit_stride_must_fit_element_and_be_aligned(self):
        position = {"bufferView": 0, "componentType": 5126, "type": "VEC3", "count": 2}
        for stride in (4, 8, 14):
            with self.subTest(stride=stride):
                self.assert_invalid(model(bytes(32), stride=stride, accessors=[position]))

    def test_tightly_packed_indices_and_interleaved_vertices(self):
        indices = {"bufferView": 0, "componentType": 5123, "type": "SCALAR", "count": 3}
        park_ideas.check_glb(model(bytes(6), accessors=[indices]))
        position = {"bufferView": 0, "componentType": 5126, "type": "VEC3", "count": 2}
        park_ideas.check_glb(model(bytes(24), stride=12, accessors=[position]))
        color = {"bufferView": 0, "byteOffset": 12, "componentType": 5121, "type": "VEC4", "count": 2}
        park_ideas.check_glb(model(bytes(32), stride=16, accessors=[position, color]))

    def test_compressed_primitive_has_no_direct_accessor_view(self):
        position = {"componentType": 5126, "type": "VEC3", "count": 3}
        compressed = {"bufferView": 0, "attributes": {"POSITION": 0}}
        primitive = {"attributes": {"POSITION": 0},
                     "extensions": {"KHR_draco_mesh_compression": compressed}}
        park_ideas.check_glb(model(bytes(16), accessors=[position], meshes=[{"primitives": [primitive]}]))
