"""Compare the live class site with a build_class_pages.py output directory."""

import argparse
from concurrent.futures import ThreadPoolExecutor
from contextlib import closing
from hashlib import sha256
from http.client import HTTPException, HTTPSConnection
from pathlib import Path
import sys

if not __package__:
    sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from scripts.build_class_pages import SITE, PUBLISHED, asset_url, integrity


FILES = PUBLISHED - {'.nojekyll'}
ASSETS = {'study.css', 'course.js', 'recall.js', 'study.js', 'cloud.js'}
LIMIT = 8 * 1024 * 1024


def asset_limit(name):
    # The lazy-loaded browser language service is ~17 MiB after unpacking.
    return 20 * 1024 * 1024 if name == 'pyright-1403.js' else LIMIT


def compare(build, name, query='', *, hosting=False):
    path = build / name
    if name not in FILES or not path.is_file() or path.is_symlink() or path.stat().st_size > asset_limit(name):
        raise ValueError(f'{name}: missing or invalid build file')
    expected = path.read_bytes()
    target = ('/' if hosting else '/cs-learning-platform/') + ('' if name == 'index.html' else name) + query
    host = f'{SITE}.web.app' if hosting else 'haoni0818.github.io'
    # No redirects, credentials, request body or local paths.
    try:
        with closing(HTTPSConnection(host, timeout=20)) as connection:
            connection.request('GET', target, headers={'Cache-Control': 'no-cache'})
            with connection.getresponse() as response:
                if response.status != 200:
                    raise ValueError(f'{name}: HTTP {response.status}')
                if hosting and response.getheader('X-Content-Type-Options') != 'nosniff':
                    raise ValueError(f'{name}: missing hosting policies')
                actual = response.read(len(expected) + 1)
    except (HTTPException, OSError) as exc:
        raise ValueError(f'{name}: {type(exc).__name__}') from exc
    if actual != expected:
        raise ValueError(f'{name}: live bytes differ from build')
    return actual


def verify(build, *, hosting=False):
    # Construct the expected query from the local bytes of each public asset.
    home = compare(build, 'index.html', hosting=hosting).decode('utf-8')
    versions = {name: asset_url(build, name) for name in ASSETS | {'bank.json'}}
    if any(f'"{url}"' not in home for url in versions.values()):
        raise ValueError('index.html: missing or inconsistent asset versions')
    pins = {name: integrity((build / name).read_bytes()) for name in ('course.js', 'recall.js', 'bank.json')}
    for name, pin in pins.items():
        line = next((line for line in home.splitlines() if f'"{versions[name]}"' in line), '')
        if f'integrity="{pin}"' not in line:
            raise ValueError(f'{name}: mismatched integrity metadata')
    runner = '?v=' + sha256((build / 'python-runner.html').read_bytes()).hexdigest()[:12]
    checks = asset_url(build, 'choice-checks.json')

    def check(name):
        query = versions[name].removeprefix('./' + name) if name in versions else ''
        if name == 'park-sample.html':
            query = '?example=1'
        if name == 'python-runner.html':
            query = runner
        if name == 'choice-checks.json':
            query = checks.removeprefix('./choice-checks.json')
        body = compare(build, name, query, hosting=hosting)
        if name == 'recall.js' and checks.encode() not in body:
            raise ValueError('recall.js: inconsistent quick check version')
        if name == 'recall.js' and f'./python-runner.html{runner}'.encode() not in body:
            raise ValueError('recall.js: inconsistent Python checker version')
        if name == 'teacher.html' and f'src="{versions["cloud.js"]}"'.encode() not in body:
            raise ValueError('teacher.html: inconsistent cloud.js version')
        if name == 'study.js':
            # The release minifier can shorten the loader name and change quoting.
            bank = versions['bank.json']
            if not any(f'({q}{bank}{q},{q}{pins["bank.json"]}{q})'.encode() in body for q in ["'", '"']):
                raise ValueError('study.js: inconsistent bank.json version')

    with ThreadPoolExecutor(max_workers=5) as pool:
        list(pool.map(check, sorted(FILES - {'index.html'})))
    print(f'Verified {len(FILES)} live files including the root URL and all content-versioned assets')


if __name__ == '__main__':
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument('--build', type=Path, required=True)
    cli.add_argument('--hosting', action='store_true', help='Check the dedicated Firebase site')
    try:
        args = cli.parse_args()
        verify(args.build, hosting=args.hosting)
    except (ValueError, OSError) as exc:
        cli.exit(1, f'Pages verification failed: {exc}\n')
