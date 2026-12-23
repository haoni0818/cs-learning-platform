"""Exercise the exact deployment boundary with a dummy web configuration."""
from pathlib import Path
from hashlib import sha256
import json
from tempfile import TemporaryDirectory
import re
import unittest

from scripts import build_class_pages as release, build_pages


class ClassPages(unittest.TestCase):
    def test_class_files_are_opt_in_and_scoped(self):
        with TemporaryDirectory() as root:
            target = Path(root) / 'class'
            config = dict(project=release.PROJECT, key='AIza' + 'x' * 35)
            for wrong in [{**config, 'project':'other'}, {**config, 'private_key':'unused'}]:
                with self.assertRaises(ValueError):
                    release.build(target, wrong)
                self.assertFalse(target.exists())
            html = release.build(target, config).read_text('utf8')
            self.assertEqual(set(p.name for p in target.iterdir()),
                             build_pages.PUBLISHED | {'teacher.html','cloud.js','board.html'})
            board = (target / 'board.html').read_text('utf8')
            self.assertIn("connect-src 'none'", board)
            self.assertNotRegex(board, r'cloud\.js|classCloud|ClassCloud|sessionStorage|localStorage|fetch\(|WeekOne\.items|unsafe-inline')
            links = re.findall(r'"https://haoni0818\.github\.io/cs-learning-platform/#warmup/1/(\d+)/(\d+)":', board)
            self.assertCountEqual(links, [(str(q), str(v)) for q in range(1,9) for v in range(1,5)])
            for tag in ('script','style'):
                [source] = re.findall(f"<{tag}>(.*?)</{tag}>", board, re.S)
                self.assertIn("'" + release.build_class_board.digest(source) + "'", board)
            teacher = (target / 'teacher.html').read_text('utf8')
            version, = re.findall(r'src="\./cloud.js\?v=([a-f0-9]{12})"',html)
            self.assertIn(f'src="./cloud.js?v={version}"', teacher)
            self.assertIn(f'bank.json?v={version}',(target/'study.js').read_text('utf8'))
            runner = sha256((target/'python-runner.html').read_bytes()).hexdigest()[:12]
            self.assertIn(f'python-runner.html?v={runner}',(target/'recall.js').read_text('utf8'))
            for page in (html, teacher):
                self.assertIn(release.CONNECT, page)
                self.assertNotIn('unsafe-inline', page)
            for file in target.iterdir():
                self.assertEqual(config['key'].encode() in file.read_bytes(), file.name=='cloud.js')
            self.assertIn('window.CloudProgress', (target/'study.js').read_text('utf8'))
            guest = build_pages.build(Path(root) / 'guest').parent
            self.assertNotIn('window.CloudProgress=', (guest/'study.js').read_text('utf8'))
            manifest = json.loads((Path(__file__).parents[1] / 'scripts/paper_card_digests.json').read_text('utf8'))
            self.assertEqual(len(manifest['digests']), 380)
            for page in (teacher, (target/'study.js').read_text('utf8')):
                self.assertIn(json.dumps(manifest, separators=(',', ':')), page)
                self.assertNotIn('/*PAPER_CARD_MANIFEST*/null', page)
            self.assertNotIn(manifest['commit'], (guest/'study.js').read_text('utf8'))
            self.assertFalse((guest/'cloud.js').exists())
