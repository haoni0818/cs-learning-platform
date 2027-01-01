"""Build the class site with an explicit public Firebase Web configuration."""
import argparse
from hashlib import sha256
import json
from pathlib import Path
import re
import sys

if not __package__:
    sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from scripts import build_class_board, build_cloud_teacher, build_pages, exam_review, paper_card_pack, p3_round_pack

PUBLISHED = build_pages.PUBLISHED | {'cloud.js', 'teacher.html', 'board.html'}
PROJECT = 'cs9618-feedback-7i6ef1'
SITE = 'learn9618'
CONNECT = ('https://identitytoolkit.googleapis.com https://firestore.googleapis.com '
           'https://securetoken.googleapis.com')


def asset_url(site, name):
    # A teacher-only edit must not invalidate the student question bank.
    fingerprint = sha256((site / name).read_bytes()).hexdigest()[:12]
    return f'./{name}?v={fingerprint}'


def build(out, config, *, school_marking=False):
    if set(config) != {'project', 'key'} or config['project'] != PROJECT or not re.fullmatch(
            r'AIza[0-9a-zA-Z_-]{35}', config['key']):
        raise ValueError('Expected only the class project ID and public Firebase Web API key')
    exam_review.verify()
    source = build_pages.ROOT / 'deploy/vercel'
    public = (source / 'cloud.js').read_text('utf-8')
    public = public.replace('__PUBLIC_PROJECT__', PROJECT).replace('__PUBLIC_BROWSER_KEY__', config['key'])
    if school_marking:
        public = build_pages._replace(public, '/*SCHOOL_MARKING*/null',
                                      (source / 'practice-assist.js').read_text('utf-8').strip())
    public = build_pages._replace(public, '/*CLASS_WEEKS*/null',
                                  (source / 'weekly-cloud.js').read_text('utf-8').strip())
    modules = ['g11-plan', 'g11-daily', 'g11-revision', 'clean-profile', 'student-login', 'student-password', 'import-profile', 'goal-sync', 'weekly-goal', 'cloud-progress',
               'weekly', 'weekly-examples', 'weekly-practice', 'weekly-python', 'weekly-process', 'weekly-editor', 'weekly-student',
               'g12-week', 'g12-focus', 'g12-logic', 'g12-trace', 'g12-assembly',
               'homework-parts', 'paper-parts', 'paper-scheme', 'past-review', 'past-papers', 'learning-dashboard', 'homework-workspace', 'g12-checks', 'g12-recall-oop', 'g12-recall-logic', 'g12-recall-assembly',
               'g12-recall', 'g12-pending', 'g12-homework', 'paper-card-shelf', 'p3-practice', 'p3-pairs', 'p3-round', 'class-profile', 'class-garden', 'contributors']
    code = p3_round_pack.client() + ';\n' + paper_card_pack.client() + ';\n' + ';\n'.join(
        build_cloud_teacher.past_papers() if name == 'past-papers' else
        (source / (name + '.js')).read_text('utf-8') for name in modules)
    styles = '\n'.join((source / (name + '.css')).read_text('utf-8')
                       for name in ('learning-dashboard', 'g11-revision', 'student-login', 'student-password', 'import-profile', 'weekly-goal', 'g12-homework',
                                    'g12-recall', 'paper-card-shelf', 'paper-scheme', 'past-papers', 'p3-round', 'weekly', 'homework-workspace', 'class-profile', 'class-garden'))
    teacher = build_cloud_teacher.render()
    board = build_class_board.render()
    index = build_pages.build(out)
    site = index.parent
    notes = site / 'notes.html'
    notes.write_bytes(build_pages._replace(notes.read_text('utf-8'), 'href="./park-sample.html?example=1"',
                                           'href="./#class-park"').encode())
    html = index.read_text('utf-8')
    client = (site / 'study.js').read_text('utf-8')
    original = re.search(r'recall\.js\?v=([a-f0-9]{12})', html)[1]
    html = build_pages._replace(html, "connect-src 'self'", "img-src 'self' data:; connect-src 'self' " + CONNECT)
    html = build_pages._replace(html, '<script src="./study.js',
                                '<script src="./cloud.js?v=' + original + '" defer></script>\n<script src="./study.js')
    # Fingerprint only static public files. Authenticated reads bypass this path.
    bank = asset_url(site, 'bank.json')
    html = build_pages._replace(html, '<script src="./recall.js',
                                f'<link rel="preload" href="{bank}" as="fetch" crossorigin="anonymous">\n'
                                '<link rel="preload" href="./meadow.svg" as="image" fetchpriority="low">\n'
                                '<script src="./recall.js')
    client = build_pages._replace(client, "fetch('./bank.json?v=" + original + "',{cache:'no-cache'})",
                                  f"fetch('{bank}')")
    (site / 'cloud.js').write_bytes(public.encode())
    # The class site has no /school-ui route. Reuse the student timer in
    # the existing versioned bundle, after the class profile is available.
    shared = build_pages.ROOT / 'web/school-ui'
    # Reuse the school catalogue. Scans remain behind the class paper API.
    catalogue = (shared / 'paper-filter-data.js').read_text('utf-8')
    code += ';\n' + catalogue + ';\n' + (source / 'student-navigation.js').read_text('utf-8')
    styles += '\n' + (source / 'student-navigation.css').read_text('utf-8')
    timer = (shared / 'focus.js').read_text('utf-8')
    styles += '\n' + (shared / 'focus.css').read_text('utf-8')
    (site / 'study.js').write_bytes((code + ';\n' + client + '\n;\n' + timer).encode())
    (site / 'study.css').write_bytes((site / 'study.css').read_bytes() + b'\n' + styles.encode())
    for name in ('recall.js', 'study.css', 'study.js', 'cloud.js'):
        html = build_pages._replace(html, f'"./{name}?v={original}"', f'"{asset_url(site, name)}"')
    teacher = build_pages._replace(teacher, '"./cloud.js"', '"' + asset_url(site, 'cloud.js') + '"')
    (site / 'teacher.html').write_bytes(teacher.encode())
    (site / 'board.html').write_bytes(board.encode())
    index.write_bytes(html.encode())
    if {p.name for p in site.iterdir()} != PUBLISHED:
        raise ValueError('Unexpected public files')
    return index


if __name__ == '__main__':
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument('--out', type=Path, required=True)
    cli.add_argument('--web-config', type=Path, required=True)
    args = cli.parse_args()
    print(build(args.out, json.loads(args.web_config.read_text('utf-8-sig'))))
