"""Render the public, self-contained classroom board from a closed list of examples."""

import base64
import json
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parents[1]
if not __package__:
    sys.path.insert(0, str(ROOT))
from scripts.build_week_reader import digest

ASSETS = ROOT / 'deploy' / 'vercel'
CODES = ASSETS / 'board-codes.json'
PREFIX = 'https://haoni0818.github.io/cs-learning-platform/#warmup/1/'
LINKS = tuple(f'{PREFIX}{q}/{v}' for q in range(1, 9) for v in range(1, 5))
SIZE = 37


def generate():
    """Maintainers only. Regenerate the public link images using segno==1.6.6."""
    import segno

    def bitmap(link):
        qr = segno.make_qr(link, version=5, error='m', mode='byte', boost_error=False)
        if len(qr.matrix) != SIZE:
            raise ValueError('Unexpected QR dimensions')
        bits = ''.join(str(bit) for row in qr.matrix for bit in row)
        encoded = int(bits.ljust((len(bits)+7)//8*8, '0'), 2).to_bytes((len(bits)+7)//8, 'big')
        return base64.b64encode(encoded).decode('ascii')

    data = {link: bitmap(link) for link in LINKS}
    CODES.write_text(json.dumps(data, indent=2)+'\n', encoding='utf-8', newline='\n')


def render():
    codes = json.loads(CODES.read_text('utf-8'))
    if set(codes) != set(LINKS) or any(len(base64.b64decode(s, validate=True)) != (SIZE*SIZE+7)//8
                                       for s in codes.values()):
        raise ValueError('Unexpected public board link or invalid bitmap')
    script = '\n'.join(["(() => { 'use strict';", f'const qrSize = {SIZE};',
                         'const qrCodes = '+json.dumps(codes, separators=(',', ':'))+';',
                         *((ASSETS / name).read_text('utf-8') for name in
                           ('exam-layout.js', 'warmup.js', 'board.js', 'board-route.js')), '})();'])
    style = (ASSETS / 'board.css').read_text('utf-8') + '\n' + (ASSETS / 'board-route.css').read_text('utf-8')
    style += '\n' + (ASSETS / 'exam-layout.css').read_text('utf-8')
    if '</script' in script.lower() or '</style' in style.lower():
        raise ValueError('Unexpected inline markup')
    return f"""<!doctype html>
<html lang="en-GB">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src '{digest(script)}'; style-src '{digest(style)}'; img-src data:; connect-src 'none'; form-action 'none'; base-uri 'none'; object-src 'none'; frame-src 'none'">
<meta name="referrer" content="no-referrer">
<meta name="viewport" content="width=device-width,initial-scale=1">
<link rel="icon" href="data:,">
<title>Class board · Chapter 1</title>
<style>{style}</style>
</head>
<body>
<main id="board"><noscript>Enable JavaScript to view the class board.</noscript></main>
<script>{script}</script>
</body>
</html>
"""


if __name__ == '__main__':
    if sys.argv[1:] != ['--generate-codes']:
        sys.exit('Use --generate-codes to regenerate the public board images.')
    generate()
