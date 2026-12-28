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

from scripts.build_class_pages import PUBLISHED, asset_url


FILES = PUBLISHED - {'.nojekyll'}
ASSETS = {'study.css', 'recall.js', 'study.js', 'cloud.js'}
LIMIT = 8 * 1024 * 1024


def compare(build, name, query=''):
    path = build / name
    if name not in FILES or not path.is_file() or path.is_symlink() or path.stat().st_size > LIMIT:
        raise ValueError(f'{name}: missing or invalid build file')
    expected = path.read_bytes()
    target = '/cs-learning-platform/' + ('' if name == 'index.html' else name) + query
    # No redirects, credentials, request body or local paths.
    try:
        with closing(HTTPSConnection('haoni0818.github.io', timeout=12)) as connection:
            connection.request('GET', target, headers={'Cache-Control': 'no-cache'})
            with connection.getresponse() as response:
                if response.status != 200:
                    raise ValueError(f'{name}: HTTP {response.status}')
                actual = response.read(len(expected) + 1)
    except (HTTPException, OSError) as exc:
        raise ValueError(f'{name}: {type(exc).__name__}') from exc
    if actual != expected:
        raise ValueError(f'{name}: live bytes differ from build')
    return actual


def verify(build):
    # Construct the expected query from the local bytes of each public asset.
    home = compare(build, 'index.html').decode('utf-8')
    versions = {name: asset_url(build, name) for name in ASSETS | {'bank.json'}}
    if any(f'"{url}"' not in home for url in versions.values()):
        raise ValueError('index.html: missing or inconsistent asset versions')
    runner = '?v=' + sha256((build / 'python-runner.html').read_bytes()).hexdigest()[:12]

    def check(name):
        query = versions[name].removeprefix('./' + name) if name in versions else ''
        if name == 'park-sample.html':
            query = '?example=1'
        if name == 'python-runner.html':
            query = runner
        body = compare(build, name, query)
        if name == 'recall.js' and f'./python-runner.html{runner}'.encode() not in body:
            raise ValueError('recall.js: inconsistent Python checker version')
        if name == 'teacher.html' and f'src="{versions["cloud.js"]}"'.encode() not in body:
            raise ValueError('teacher.html: inconsistent cloud.js version')
        if name == 'study.js' and f"fetch('{versions['bank.json']}'".encode() not in body:
            raise ValueError('study.js: inconsistent bank.json version')

    with ThreadPoolExecutor(max_workers=5) as pool:
        list(pool.map(check, sorted(FILES - {'index.html'})))
    print(f'Verified {len(FILES)} live files including the root URL and all content-versioned assets')


if __name__ == '__main__':
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument('--build', type=Path, required=True)
    try:
        verify(cli.parse_args().build)
    except (ValueError, OSError) as exc:
        cli.exit(1, f'Pages verification failed: {exc}\n')
