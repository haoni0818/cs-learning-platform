"""Retired practice topics keep their receipts but have no readable versions."""
from datetime import date
import unittest
from unittest.mock import AsyncMock, patch

import daily_history
import daily_items


DAY = date(2026, 12, 30)
RETIRED = ("Archived A", "Archived B", "Archived C")


class ArchivedHistory(unittest.IsolatedAsyncioTestCase):
    async def read(self, topics, step=None, before=None):
        # Nine rounds per step. The first page contains rounds 2 through 9.
        end = before or 10
        rows = [dict(step_index=i, topic=topic, round_no=n, variant=n-1, passed=n == 9,
                     attempts=1 if n == 9 else 2, last_attempt=min(n*2, 17), guide_code=None)
                for i, topic in enumerate(topics) if step is None or i == step
                for n in range(max(1, end-daily_history.PAGE), end)]
        db = AsyncMock()
        db.fetchval.return_value = DAY
        db.fetch.side_effect = [[dict(day=DAY, attempted=3, completed=3)], rows]
        with patch.object(daily_history, "_locked_stems", return_value=set()), \
                patch.object(daily_history, "_reviews", return_value=({}, set())):
            page = await daily_history._read(db, "fixture", "learner", DAY, step, before)
        self.assertEqual(page["days"], [dict(day=DAY, attempted=3, completed=3, finished=True)])
        self.assertEqual(page["selected"], DAY)
        self.assertNotIn("Archived", str(page))
        return page

    async def test_completed_day_with_only_retired_steps_has_no_pagination(self):
        page = await self.read(RETIRED)
        self.assertEqual(page["items"], [])
        self.assertEqual(page["earlier"], [])
        self.assertEqual(page["omitted"], 0)

    async def test_mixed_day_pages_only_the_step_with_readable_versions(self):
        topics = (RETIRED[0], daily_items.TOPICS[0], RETIRED[2])
        page = await self.read(topics)
        self.assertEqual(page["earlier"], [dict(step_index=1, before_round=2, remaining=1)])
        self.assertEqual(page["omitted"], 1)
        previous = await self.read(topics, 1, 2)
        self.assertEqual(previous["earlier"], [])
        self.assertEqual(previous["omitted"], 0)
        versions = previous["items"] + page["items"]
        self.assertEqual([(v["step_index"], v["round"]) for v in versions],
                         [(1, n) for n in range(1, 10)])
