"""Pure boundary coverage 2026-12-31 05:25 (no product-code change).

Modules: home_preview helpers (previously only read as text by a patrol
test; docker/subprocess are faked, nothing is launched), daily_logic
_csv/_truth/_choose helpers, chapter_one grade notation edges not covered
by test_chapter_one. All inputs are synthetic.
"""
import random
import subprocess
import sys
import unittest
from pathlib import Path
from unittest.mock import patch

import daily_logic
import home_preview
from chapter_one import grade


class _Stack:
    def __init__(self):
        self.callbacks = []

    def callback(self, fn, *args, **kwargs):
        self.callbacks.append((fn, args, kwargs))


class _Proc:
    def __init__(self, running=True, hang=False):
        self.running = running
        self.hang = hang
        self.calls = []

    def poll(self):
        return None if self.running else 0

    def terminate(self):
        self.calls.append("terminate")

    def kill(self):
        self.calls.append("kill")
        self.hang = False

    def wait(self, timeout=None):
        self.calls.append(("wait", timeout))
        if self.hang:
            raise subprocess.TimeoutExpired("cache", timeout)
        self.running = False
        return 0


class HomePreviewHelpers(unittest.TestCase):
    def test_resolve_binary_explicit_path_and_missing(self):
        found = home_preview.resolve_binary("python", sys.executable)
        self.assertTrue(found.is_file())
        self.assertTrue(found.name.startswith("python"))
        with self.assertRaises(SystemExit) as ctx:
            home_preview.resolve_binary("cs-missing-binary-0525")
        self.assertIn("cs-missing-binary-0525", str(ctx.exception))

    def test_resolve_binary_prefers_supplied_path_over_name(self):
        # A bogus name still resolves when an explicit path is supplied.
        found = home_preview.resolve_binary("bogus-name", Path(sys.executable))
        self.assertTrue(found.is_file())

    def test_ephemeral_port_is_usable_loopback_port(self):
        port = home_preview.ephemeral_port()
        self.assertIsInstance(port, int)
        self.assertTrue(0 < port < 65536)

    def test_docker_strips_output_and_passes_args(self):
        with patch.object(home_preview.subprocess, "check_output",
                          return_value="  abc123\n") as run:
            self.assertEqual(home_preview.docker("ps", "-q"), "abc123")
        run.assert_called_once_with(["docker", "ps", "-q"], text=True)

    def test_service_happy_path_registers_stop_callback(self):
        ident = "a" * 64
        stack = _Stack()
        with patch.object(home_preview, "docker",
                          side_effect=[ident, "127.0.0.1:49152"]) as docker:
            addr = home_preview.service(stack, "img:1", 5432, "-e", "X=1",
                                        command=("serve",))
        self.assertEqual(addr, "127.0.0.1:49152")
        self.assertEqual(docker.call_args_list[0].args,
                         ("run", "--rm", "-d", "-p", "127.0.0.1::5432",
                          "-e", "X=1", "img:1", "serve"))
        self.assertEqual(len(stack.callbacks), 1)
        fn, args, _ = stack.callbacks[0]
        self.assertEqual(args[0], ["docker", "stop", "--time", "3", ident])

    def test_service_rejects_bad_container_id(self):
        for ident in ("", "xyz", "A" * 64, "a" * 63, "a" * 65):
            with self.subTest(ident=ident), \
                    patch.object(home_preview, "docker", return_value=ident):
                with self.assertRaises(RuntimeError):
                    home_preview.service(_Stack(), "img", 80)

    def test_service_rejects_non_loopback_port_mapping(self):
        stack = _Stack()
        with patch.object(home_preview, "docker",
                          side_effect=["b" * 64, "0.0.0.0:8080"]):
            with self.assertRaises(RuntimeError):
                home_preview.service(stack, "img", 80)
        # The stop callback is still registered so the container is cleaned up.
        self.assertEqual(len(stack.callbacks), 1)

    def test_stop_cache_already_exited_is_noop(self):
        proc = _Proc(running=False)
        home_preview.stop_cache(proc)
        self.assertEqual(proc.calls, [])

    def test_stop_cache_terminates_then_waits(self):
        proc = _Proc()
        home_preview.stop_cache(proc)
        self.assertEqual(proc.calls, ["terminate", ("wait", 5)])

    def test_stop_cache_kills_after_timeout(self):
        proc = _Proc(hang=True)
        home_preview.stop_cache(proc)
        self.assertEqual(proc.calls,
                         ["terminate", ("wait", 5), "kill", ("wait", None)])


class DailyLogicHelpers(unittest.TestCase):
    def test_csv_empty_single_and_mixed(self):
        self.assertEqual(daily_logic._csv([]), "")
        self.assertEqual(daily_logic._csv([7]), "7")
        self.assertEqual(daily_logic._csv(["a", 2, None]), "a, 2, None")

    def test_truth_is_strictly_truthiness(self):
        self.assertEqual(daily_logic._truth(1), "TRUE")
        self.assertEqual(daily_logic._truth("x"), "TRUE")
        for falsy in (0, "", None, [], False):
            self.assertEqual(daily_logic._truth(falsy), "FALSE")

    def test_choose_answer_index_points_at_correct_option(self):
        for seed in range(20):
            item = daily_logic._choose(random.Random(seed), "Pick?", "right",
                                       ["w1", "w2", "w3"], "hint", "work")
            self.assertEqual(sorted(item.options), ["right", "w1", "w2", "w3"])
            self.assertEqual(item.options[int(item.answer) - 1], "right")
            self.assertEqual(item.unit, "option")
            self.assertIn(f"Choose option {item.answer} (right).",
                          item.explanation)

    def test_choose_is_deterministic_for_a_seed(self):
        args = ("Pick?", "right", ["w1", "w2"], "hint", "work")
        self.assertEqual(daily_logic._choose(random.Random(7), *args),
                         daily_logic._choose(random.Random(7), *args))

    def test_choose_prompt_numbers_every_option(self):
        item = daily_logic._choose(random.Random(3), "Stem?", "yes",
                                   ["no"], "hint", "work")
        lines = item.prompt.splitlines()
        self.assertEqual(lines[0], "Stem?")
        self.assertEqual([line.split(". ", 1)[1] for line in lines[1:]],
                         list(item.options))


class ChapterOneEdges(unittest.TestCase):
    def test_sign_and_leading_zeros_normalise(self):
        for key, value in (("ch1-binary", "+182"), ("ch1-signed", "-023"),
                           ("ch1-depth", "06")):
            with self.subTest(key=key, value=value):
                self.assertTrue(grade(key, value)["correct"])

    def test_tabs_are_trimmed_like_spaces(self):
        self.assertTrue(grade("ch1-binary", "\t182\t")["correct"])
        self.assertTrue(grade("ch1-hex", "\tda\t")["correct"])

    def test_newline_is_not_trimmed(self):
        with self.assertRaises(ValueError):
            grade("ch1-binary", "182\n")

    def test_exactly_48_characters_is_accepted(self):
        self.assertTrue(grade("ch1-binary", "0" * 45 + "182")["correct"])


if __name__ == "__main__":
    unittest.main()
