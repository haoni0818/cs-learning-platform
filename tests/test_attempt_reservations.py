"""Exercise SSE reservations and notifications without a database or real accounts."""
import asyncio
import hashlib
from types import SimpleNamespace
import unittest
from unittest.mock import AsyncMock, patch

from fastapi import HTTPException

import attempt_updates


class AttemptReservations(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        self.now = 100
        self.enterContext(patch.object(
            attempt_updates, 'time', SimpleNamespace(monotonic=lambda: self.now)))
        self.updates = attempt_updates.AttemptUpdates(None)
        self.updates.online = True
        pool = SimpleNamespace(fetchval=AsyncMock(return_value=1))
        self.request = SimpleNamespace(
            headers={'authorization': 'Bearer fixture'},
            app=SimpleNamespace(state=SimpleNamespace(pool=pool)))
        self.teacher = dict(role='teacher', tenant_id='example', subject_id='teacher')
        self.key = hashlib.sha256(b'example').hexdigest()

    def subscribe(self):
        return self.updates.subscribe(self.request, self.teacher)

    def assert_full(self):
        with self.assertRaises(HTTPException) as caught:
            self.subscribe()
        self.assertEqual(caught.exception.status_code, 429)

    async def next_event(self, stream):
        return await asyncio.wait_for(anext(stream.body_iterator), 1)

    async def test_limit_includes_pending_responses_and_releases_exactly_one(self):
        streams = [self.subscribe() for _ in range(16)]
        self.assert_full()
        self.assertEqual(await self.next_event(streams[0]), b'data: sync\n\n')
        self.assert_full()
        await streams[0].body_iterator.aclose()
        streams[0] = self.subscribe()
        self.assert_full()
        for stream in streams:
            await stream.background()
        self.assertFalse(self.updates.watchers)

    async def test_unstarted_background_cleanup_runs_on_the_event_loop(self):
        loop = asyncio.get_running_loop()
        observed = []

        class Watchers(set):
            def discard(self, signal):
                observed.append(asyncio.get_running_loop())
                super().discard(signal)

        self.updates.watchers.default_factory = Watchers
        abandoned = self.subscribe()
        await abandoned.background()
        self.assertTrue(observed)
        self.assertTrue(all(owner is loop for owner in observed))
        self.assertFalse(self.updates.watchers)

    async def test_reclaimed_response_ends_without_displacing_live_subscribers(self):
        live = self.subscribe()
        self.assertEqual(await self.next_event(live), b'data: sync\n\n')
        delayed = self.subscribe()
        self.now += 31
        # The old live stream still counts, the delayed reservation does not.
        replacements = [self.subscribe() for _ in range(15)]
        self.assert_full()
        with self.assertRaises(StopAsyncIteration):
            await self.next_event(delayed)
        await delayed.background()
        self.assert_full()
        self.updates.changed(None, 0, 'school_daily_changed', self.key)
        self.assertEqual(await self.next_event(live), b'data: daily\n\n')
        await live.body_iterator.aclose()
        for stream in replacements:
            await stream.background()
        self.assertFalse(self.updates.watchers)

    async def test_late_cleanup_does_not_remove_second_live_subscription(self):
        first = self.subscribe()
        self.assertEqual(await self.next_event(first), b'data: sync\n\n')
        await first.body_iterator.aclose()
        second = self.subscribe()
        self.assertEqual(await self.next_event(second), b'data: sync\n\n')
        await first.background()
        self.updates.changed(None, 0, 'school_attempt_changed', self.key + ':learner')
        self.assertEqual(await self.next_event(second), b'data: sync\n\n')
        self.updates.changed(None, 0, 'school_daily_changed', self.key)
        self.assertEqual(await self.next_event(second), b'data: daily\n\n')
        await second.body_iterator.aclose()
        await second.background()
        self.assertFalse(self.updates.watchers)
