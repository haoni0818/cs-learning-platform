"""Exercise the exact deployment boundary with a dummy web configuration."""
from pathlib import Path
from base64 import b64encode
from hashlib import sha256
import json
from tempfile import TemporaryDirectory
import re
import unittest
from unittest.mock import patch

from scripts import build_class_pages as release, build_pages, verify_class_pages


class ClassPages(unittest.TestCase):
    def test_release_verifies_final_bytes_and_rejects_a_stale_review_pin(self):
        with TemporaryDirectory() as root:
            site = Path(root) / 'site'
            config = dict(project=release.PROJECT, key='AIza' + 'x' * 35)
            names = set()

            def transform(name, data):
                names.add(name)
                return data + b'\n/* release transform */\n'

            def local(folder, name, query='', *, hosting=False):
                return (folder / name).read_bytes()

            with patch.object(release, 'compact_asset', transform):
                index = release.build(site, config, compact=True)
            self.assertEqual(names, {'recall.js', 'study.js', 'study.css'})
            with patch.object(verify_class_pages, 'compare', local):
                verify_class_pages.verify(site)
                pin = release.integrity((site / 'recall.js').read_bytes())
                index.write_text(index.read_text('utf8').replace(pin, 'sha256-stale'), encoding='utf8')
                with self.assertRaisesRegex(ValueError, 'recall.js'):
                    verify_class_pages.verify(site)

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
                             build_pages.PUBLISHED | {'teacher.html','cloud.js','board.html','course.js'})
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
            for name in ('bank.json','course.js','recall.js','study.css','study.js','cloud.js'):
                digest=sha256((target/name).read_bytes()).hexdigest()[:12]
                self.assertIn(f'"./{name}?v={digest}"',html)
            course=(target/'course.js').read_bytes()
            app=(target/'recall.js').read_bytes()
            pin=b64encode(sha256(course).digest()).decode('ascii')
            self.assertIn(f'id="lesson-bank" integrity="sha256-{pin}" defer',html)
            app_pin=b64encode(sha256(app).digest()).decode('ascii')
            self.assertIn(f'id="review-app" integrity="sha256-{app_pin}" defer',html)
            self.assertLess(html.index('./course.js?'),html.index('./recall.js?'))
            self.assertLess(html.index('./recall.js?'),html.index('./study.js?'))
            self.assertIn('id="profile" hidden disabled', html)
            self.assertIn('id="storage" hidden', html)
            script=(target/'study.js').read_text('utf8')
            self.assertLess(script.index("await loadClassBank("), script.index("profileButton.disabled=storage.hidden=false"))
            self.assertIn(b'window.GuestNetworks=',course)
            self.assertNotIn(b'window.GuestNetworks=',app)
            self.assertNotIn(config['key'].encode(),course)
            self.assertNotIn(b'window.CloudProgress=',course)
            self.assertIn(b'if(window.GuestNetworks)',app)
            self.assertIn('if(!window.GuestNetworks||!window.GuestRecall)',(target/'study.js').read_text('utf8'))
            self.assertNotIn('./course.js?',teacher)
            bank=release.asset_url(target,'bank.json')
            bank_pin=b64encode(sha256((target/'bank.json').read_bytes()).digest()).decode('ascii')
            self.assertIn(f"loadClassBank('{bank}','sha256-{bank_pin}')",(target/'study.js').read_text('utf8'))
            self.assertIn(f'href="{bank}" as="fetch" crossorigin="anonymous" integrity="sha256-{bank_pin}"',html)
            self.assertIn('href="./meadow.svg" as="image"', html)
            self.assertLess(html.index('rel="preload"'), html.index('<script'))
            runner = sha256((target/'python-runner.html').read_bytes()).hexdigest()[:12]
            editor = sha256((target/'python-editor.js').read_bytes()).hexdigest()[:12]
            self.assertIn(f'python-editor.js?v={editor}',(target/'recall.js').read_text('utf8'))
            self.assertNotIn('python-editor.js', (target/'index.html').read_text('utf8'))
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
            pack = release.paper_card_pack
            self.assertEqual(manifest, pack.manifest(pack.read_cards()))
            edits = json.loads((Path(__file__).parents[1] / 'scripts/paper_card_exam.json').read_text('utf8'))
            self.assertTrue(edits)
            self.assertLessEqual(set(edits), set(manifest['digests']))
            reviewed = {**manifest, 'exam': edits}
            pins = release.p3_round_pack.manifest()
            self.assertEqual(sum(key.startswith('f') for key in pins), 305)
            self.assertEqual(sum(key.startswith('d') for key in pins), 55)
            self.assertNotIn('window.P3Pack =', (guest / 'study.js').read_text('utf8'))
            for target_page in (teacher, (target / 'study.js').read_text('utf8')):
                self.assertIn(release.p3_round_pack.compact(pins), target_page)
                self.assertNotIn('/*P3_INDEX*/', target_page)
                self.assertNotIn('G12-Paper3-Pack.json', target_page)
            for page in (teacher, (target/'study.js').read_text('utf8')):
                self.assertIn(json.dumps(reviewed, separators=(',', ':')), page)
                self.assertNotIn('/*PAPER_CARD_MANIFEST*/null', page)
            for asset in guest.iterdir():
                if asset.suffix in {'.js', '.html', '.json'}:
                    text = asset.read_text('utf8')
                    self.assertNotIn(manifest['commit'], text)
                    self.assertNotRegex(text, r'p3-1[3-7]-[0-9]{2}')
                    self.assertNotIn(json.dumps(edits, separators=(',', ':')), text)
            self.assertFalse((guest/'cloud.js').exists())
            student = (target / 'study.js').read_text('utf8')
            self.assertIn('window.FocusBlock=', student)
            self.assertIn('#fb-dock', (target / 'study.css').read_text('utf8'))
            self.assertNotIn('window.FocusBlock=', teacher)
            self.assertIn('Paper 3 topic frequency', student)
            self.assertIn('Paper 3 topic frequency', teacher)
            cloud = (target / 'cloud.js').read_text('utf8')
            self.assertNotIn('/*CLASS_WEEKS*/null', cloud)
            self.assertIn('function weekly(course)', cloud)
            self.assertIn("const root='classWeeks/'+course+'/sheets'", cloud)
            self.assertIn('window.WeeklyStudent=', student)
            self.assertIn('window.WeeklyTeacher=', teacher)
            self.assertIn('window.WeeklyCodeBank=', teacher)
            self.assertIn('window.WeeklyEditor=', student)
            self.assertIn('window.PythonPractice=', (target/'recall.js').read_text('utf8'))
            for content in (teacher, student):
                self.assertIn('window.WeeklyPython=', content)
                self.assertIn('window.WeeklyProcess=', content)
                self.assertIn('Binary search with a trace', content)
            for other in (teacher, board, cloud, (guest/'study.js').read_text('utf8')):
                self.assertNotIn('window.WeeklyEditor=', other)
            for other in (teacher, student, board, cloud):
                self.assertNotIn('const firstDraft=', other)
            self.assertNotIn('window.PythonPractice=', teacher)
            self.assertIn('window.WeeklyBank=', teacher)
            self.assertIn('window.WeeklyVariants=', teacher)
            self.assertIn('window.VerificationPriority=', teacher)
            self.assertIn('window.WeeklyReview=', teacher)
            self.assertIn('window.WeeklyReport=', teacher)
            self.assertIn('window.WeeklyBrief=', teacher)
            self.assertIn('Period report', teacher)
            self.assertIn('Project lesson', teacher)
            for content in (student, teacher):
                self.assertIn('window.WeeklyExamples=', content)
            for content in (student, cloud, board, (guest/'study.js').read_text('utf8')):
                self.assertNotIn('window.WeeklyReview=', content)
                self.assertNotIn('window.VerificationPriority=', content)
                self.assertNotIn('window.WeeklyReport=', content)
                self.assertNotIn('window.WeeklyBrief=', content)
                self.assertNotIn('What to teach next', content)
            for content in (student, teacher, cloud):
                self.assertNotIn('classSample(', content)
                self.assertNotIn('fictional-', content)
            self.assertIn('Send to student', teacher)
            self.assertIn('Share worked answer', teacher)
            self.assertIn('I am stuck', student)
            self.assertIn('window.WeeklyPractice=', student)
            self.assertIn('POSSIBLE PATTERN · TEACHER ONLY', teacher)
            self.assertNotIn('POSSIBLE PATTERN · TEACHER ONLY', student)
            for other in (teacher, cloud, board, (guest / 'study.js').read_text('utf8')):
                self.assertNotIn('window.WeeklyPractice=', other)
            self.assertIn('Submit check', student)
            self.assertNotIn('Share worked answer', student)
            self.assertNotIn('Submit check', (guest / 'study.js').read_text('utf8'))
            self.assertIn("tasks('uid',a.uid)", cloud)
            for content in (student, cloud, board, (guest / 'study.js').read_text('utf8')):
                self.assertNotIn('window.WeeklyCodeBank=', content)
                self.assertNotIn('A circular queue has three slots numbered', content)
                self.assertNotIn('window.WeeklyBank=', content)
                self.assertNotIn('window.WeeklyVariants=', content)
                self.assertNotIn('A recorder saves three files', content)
            self.assertIn('id="weekly-tools"', teacher)
            self.assertNotIn('window.WeeklyTeacher=', student)
            self.assertNotIn('Private follow-ups', student)
            self.assertNotIn('window.WeeklyStudent=', (guest / 'study.js').read_text('utf8'))
            for text in (cloud, student, teacher):
                self.assertNotIn('weeklyFixture', text)
                self.assertNotIn('example-peer', text)
