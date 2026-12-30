"""An on-demand variant cannot consume or expose a scheduled review."""
import unittest
from datetime import date
from unittest.mock import AsyncMock, patch
from uuid import uuid4

import recall


class ExtraPractice(unittest.IsolatedAsyncioTestCase):
    async def test_corrected_paper_extra_is_private_and_read_only(self):
        today = date(2026,12,18)
        db = AsyncMock()
        db.fetchval.return_value = today
        drill = recall.paper_drills.DRILLS[0]
        topic = recall.PAPER_PREFIX+drill.key
        source = dict(source="paper",day=today,request_id=uuid4())
        state = ({(topic,4):source},{})
        args = (db,"school","student",topic,4)
        with patch.object(recall,"_state",AsyncMock(return_value=state)):
            first = await recall._practice(*args)
            self.assertFalse({"answer","token","worked","source_id"} & first.keys())
            self.assertEqual((first["display_topic"],first["stage"]),(drill.topic,0))
            nonce = first["nonce"]
            original = recall.item_for("school","student",topic,4,today,"extra-v1:"+nonce[:32])
            result = await recall._practice(*args,nonce,original.answer)
            self.assertEqual(result,dict(correct=True,worked=original.explanation))
            other = await recall._practice(*args,nonce)
            self.assertNotEqual(first["prompt"],other["prompt"])
            with self.assertRaises(recall.HTTPException) as denied:
                await recall._practice(db,"school","peer",topic,4,nonce,original.answer)
            self.assertEqual(denied.exception.status_code,409)
            # Natural-week schedule: extra practice stays open until the
            # check falls due on the next week's Monday (2026-12-21).
            db.fetchval.return_value = recall._due(today, 0)
            for params in [(),(nonce,original.answer)]:
                with self.assertRaises(recall.HTTPException) as stale:
                    await recall._practice(*args,*params)
                self.assertEqual(stale.exception.status_code,409)
            scheduled = await recall._item(*args)
            self.assertNotIn(scheduled["prompt"],[first["prompt"],other["prompt"]])
            db.execute.assert_not_called()
