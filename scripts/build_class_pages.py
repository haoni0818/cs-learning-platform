"""Build the class site with an explicit public Firebase Web configuration."""
import argparse
from base64 import b64encode
from hashlib import sha256
import json
from pathlib import Path
import re
import sys

if not __package__:
    sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from scripts import build_class_board, build_cloud_teacher, build_pages, exam_review, paper_card_pack, p3_round_pack

PUBLISHED = build_pages.PUBLISHED | {'cloud.js', 'teacher.html', 'board.html', 'course.js'}
PROJECT = 'cs9618-feedback-7i6ef1'
SITE = 'learn9618'
CONNECT = ('https://identitytoolkit.googleapis.com https://firestore.googleapis.com '
           'https://securetoken.googleapis.com')


def asset_url(site, name):
    # A teacher-only edit must not invalidate the student question bank.
    fingerprint = sha256((site / name).read_bytes()).hexdigest()[:12]
    return f'./{name}?v={fingerprint}'


def separate_course(site):
    script = site / 'recall.js'
    bundle = script.read_bytes()
    marker = build_pages.build_vercel.COURSE_END
    if bundle.count(marker) != 1:
        raise ValueError('Expected a single public lesson bundle')
    course, app = bundle.split(marker)
    if b'window.GuestNetworks=' not in course or b'root.GuestRecall =' not in app:
        raise ValueError('Review lesson and profile initialisation order')
    (site / 'course.js').write_bytes(course)
    # Defer preserves script order. Never restore or rewrite a profile if
    # the lesson identities are missing, even on a failed integrity check.
    script.write_bytes(b"'use strict';\nif(window.GuestNetworks){\n" + app + b"\n}\n")
    integrity = b64encode(sha256(course).digest()).decode('ascii')
    return f'<script src="{asset_url(site, "course.js")}" id="lesson-bank" integrity="sha256-{integrity}" defer></script>'


STARTUP = """'use strict';
if(!window.GuestNetworks||!window.GuestRecall){
  const host=document.getElementById('app');
  document.getElementById('profile').hidden=true;
  document.getElementById('storage').hidden=true;
  const title=document.createElement('h1'),note=document.createElement('p'),retry=document.createElement('button');
  title.textContent='Could not load the practice questions';
  note.textContent='Your saved work is unchanged. Check your connection and try again.';
  retry.textContent='Reload';
  retry.type='button';
  retry.className='primary';
  retry.onclick=async()=>{
    if(retry.disabled)return;
    retry.disabled=true;
    retry.textContent='Reloading…';
    // A regular reload can reuse an invalid response from the HTTP cache.
    // Refresh that one pinned static script. The new page will also get
    // the current manifest if a new version was deployed while offline.
    const bank=document.getElementById('lesson-bank');
    const controller=new AbortController();
    const timer=setTimeout(()=>controller.abort(),10000);
    try{
      if(!window.GuestNetworks&&bank?.integrity){
        const r=await fetch(bank.src,{cache:'reload',mode:'same-origin',integrity:bank.integrity,
          credentials:'same-origin',referrerPolicy:'no-referrer',redirect:'error',signal:controller.signal});
        if(r.ok)await r.arrayBuffer();
      }
    }catch{}finally{
      clearTimeout(timer);
      location.reload();
    }
  };
  host.replaceChildren(title,note,retry);
  host.focus();
}else{
"""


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
               'weekly', 'weekly-examples', 'weekly-practice', 'weekly-python', 'weekly-targets', 'weekly-daily',
               'weekly-process', 'weekly-editor', 'weekly-student',
               'g12-week', 'g12-focus', 'g12-logic', 'g12-trace', 'g12-assembly',
               'homework-parts', 'paper-parts', 'paper-scheme', 'past-papers', 'homework-workspace', 'g12-checks', 'g12-recall-oop', 'g12-recall-logic', 'g12-recall-assembly',
               'g12-recall', 'g12-pending', 'g12-homework', 'paper-card-shelf', 'p3-practice', 'p3-pairs', 'p3-round', 'class-profile', 'class-garden', 'contributors']
    code = p3_round_pack.client() + ';\n' + paper_card_pack.client() + ';\n' + ';\n'.join(
        build_cloud_teacher.past_papers() if name == 'past-papers' else
        (source / (name + '.js')).read_text('utf-8') for name in modules)
    styles = '\n'.join((source / (name + '.css')).read_text('utf-8')
                       for name in ('g11-revision', 'student-login', 'student-password', 'import-profile', 'weekly-goal', 'g12-homework',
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
    course = separate_course(site)
    bank = asset_url(site, 'bank.json')
    html = build_pages._replace(html, '<script src="./recall.js',
                                f'<link rel="preload" href="{bank}" as="fetch" crossorigin="anonymous">\n'
                                '<link rel="preload" href="./meadow.svg" as="image" fetchpriority="low">\n'
                                f'{course}\n'
                                '<script src="./recall.js')
    client = build_pages._replace(client, "fetch('./bank.json?v=" + original + "',{cache:'no-cache'})",
                                  f"fetch('{bank}')")
    (site / 'cloud.js').write_bytes(public.encode())
    # The class site has no /school-ui route. Reuse the student timer in
    # the existing versioned bundle, after the class profile is available.
    shared = build_pages.ROOT / 'web/school-ui'
    timer = (shared / 'focus.js').read_text('utf-8')
    styles += '\n' + (shared / 'focus.css').read_text('utf-8')
    (site / 'study.js').write_bytes((STARTUP + code + ';\n' + client + '\n;\n' + timer + '\n}\n').encode())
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
