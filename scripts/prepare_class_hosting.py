"""Stage only the public release verified on GitHub Pages for Firebase Hosting."""
from pathlib import Path
import argparse
import json
import sys

if not __package__:
    sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from scripts.build_class_pages import PROJECT, PUBLISHED, SITE
from scripts.verify_class_pages import FILES, asset_limit, verify


def prepare(build, out):
    root = Path(__file__).resolve().parents[1]
    if out.exists() or out.resolve().is_relative_to(root):
        raise ValueError('Choose a new output directory outside the repository')
    if build.is_symlink() or {p.name for p in build.iterdir()} != PUBLISHED:
        raise ValueError('Unexpected public file set')
    public = out / 'public'
    public.mkdir(parents=True)
    for name in FILES:
        src = build / name
        if src.is_symlink() or not src.is_file() or src.stat().st_size > asset_limit(name):
            raise ValueError('Expected a regular public asset')
        (public / name).write_bytes(src.read_bytes())
    # Publish only bytes already checked against the public, unauthenticated site.
    verify(public)
    policies = {
        'X-Content-Type-Options': 'nosniff',
        'Content-Security-Policy': "frame-ancestors 'self'",
        'Referrer-Policy': 'no-referrer',
        'Cache-Control': 'no-cache',
    }
    headers = [{'source': '**', 'headers': [{'key': k, 'value': v} for k, v in policies.items()]}]
    for pattern, lifetime in [('**/*.@(css|js|json|svg|webp)', 3600), ('/python-0295.bin', 2592000)]:
        headers.append({'source': pattern, 'headers': [
            {'key': 'Cache-Control', 'value': f'public,max-age={lifetime}'}]})
    config = {'hosting': [{'site': site, 'public': 'public', 'headers': headers,
                           'ignore': ['**/.*', '**/node_modules/**']} for site in [SITE, PROJECT]]}
    (out / 'firebase.json').write_text(json.dumps(config, indent=2)+'\n', encoding='utf-8')


if __name__ == '__main__':
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument('--build', type=Path, required=True)
    cli.add_argument('--out', type=Path, required=True)
    args = cli.parse_args()
    prepare(args.build, args.out)
