#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Regenerate the offline QR code used by the “🔗 Share K-FreePass” modal (v1.1.17).
(v1.1.40 — QR target is the custom domain https://k-freepass.com/.)

The QR is **not** fetched from any QR API and is **not** generated at runtime from a
308-line encoder: the module matrix is baked into `app.js` once, and the app paints it
as a crisp inline SVG (`shape-rendering: crispEdges`) that scales to any screen size
and prints cleanly. This script is the only thing that writes that matrix.

    python3 tools/make-share-qr.py                # rewrite the matrix in app.js
    python3 tools/make-share-qr.py --check        # fail if app.js is out of date
    python3 tools/make-share-qr.py --url https://… # different target (not needed now)

Requires `segno` (pure-Python, no network at run time):  pip install segno
`opencv-python` (cv2) is optional — when present the freshly built matrix is decoded
back and compared with the URL, so a broken matrix can never be committed.
"""
import argparse
import io
import os
import re
import sys

URL = 'https://k-freepass.com/'
ERROR = 'q'          # 25 % recovery — survives a phone camera at an angle / screen glare
BORDER = 4           # quiet zone, in modules (embedded in the SVG viewBox by app.js)

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..'))
APP_JS = os.path.join(ROOT, 'app.js')

START = '/* SHARE_QR_MATRIX_START'
END = '/* SHARE_QR_MATRIX_END */'


def build_matrix(url):
    try:
        import segno
    except ImportError:
        sys.exit('segno is missing: pip install segno')
    qr = segno.make(url, error=ERROR, boost_error=False)
    rows = [''.join('1' if bit else '0' for bit in row) for row in qr.matrix]
    return qr, rows


def decode(rows):
    """Decode the matrix back (no quiet zone in the array, 4-module border added)."""
    try:
        import cv2
        import numpy as np
    except ImportError:
        return None, 'cv2/numpy not installed — decode check skipped'
    n = len(rows)
    size = n + BORDER * 2
    img = np.full((size * 8, size * 8), 255, dtype=np.uint8)
    for y, row in enumerate(rows):
        for x, bit in enumerate(row):
            if bit == '1':
                img[(y + BORDER) * 8:(y + BORDER + 1) * 8, (x + BORDER) * 8:(x + BORDER + 1) * 8] = 0
    data, _pts, _ = cv2.QRCodeDetector().detectAndDecode(cv2.cvtColor(img, cv2.COLOR_GRAY2BGR))
    return data, ''


def block(url, rows, qr):
    lines = [
        START + ' — do not edit by hand: python3 tools/make-share-qr.py */',
        '  /* ---- Share QR (%s-%s, %d modules) ---- */' % ('v%d' % qr.version, qr.error, len(rows)),
        '  var SHARE_URL = %s;' % js_str(url),
        '  var SHARE_QR_MATRIX = [',
    ]
    for i, row in enumerate(rows):
        comma = ',' if i < len(rows) - 1 else ''
        lines.append("    '%s'%s" % (row, comma))
    lines.append('  ];')
    lines.append(END)
    return '\n'.join(lines)


def js_str(text):
    return "'" + text.replace('\\', '\\\\').replace("'", "\\'") + "'"


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--url', default=URL)
    ap.add_argument('--check', action='store_true', help='verify only, write nothing')
    args = ap.parse_args()

    qr, rows = build_matrix(args.url)
    data, note = decode(rows)
    if data is not None and data != args.url:
        sys.exit('decoded QR does not match the URL: %r' % data)
    print('QR: version %d, error %s, %dx%d modules, decoded=%r %s'
          % (qr.version, qr.error, len(rows), len(rows[0]), data, ('(' + note + ')') if note else ''))

    src = io.open(APP_JS, encoding='utf-8').read()
    pattern = re.compile(re.escape(START) + r'.*?' + re.escape(END), re.S)
    found = pattern.search(src)
    if not found:
        sys.exit('markers %r … %r not found in app.js' % (START, END))
    if args.check:
        if found.group(0) != block(args.url, rows, qr):
            sys.exit('app.js QR matrix is OUT OF DATE — run python3 tools/make-share-qr.py')
        print('app.js QR matrix is up to date')
        return 0
    src = src[:found.start()] + block(args.url, rows, qr) + src[found.end():]
    io.open(APP_JS, 'w', encoding='utf-8').write(src)
    print('app.js updated:', APP_JS)
    return 0


if __name__ == '__main__':
    sys.exit(main())
