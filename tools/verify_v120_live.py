#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""v1.1.20 LIVE verification — the halved intro splash on GitHub Pages.

Checks, against https://elfer771121-afk.github.io/kpass-korea/:
  * Every deployed file answers HTTP 200, live sw.js reports v1.1.20 and the live
    index.html carries the halved timings (1150 ms close, 0.2 s fade, 220 ms remove,
    1.05 s progress bar).
  * In live headless Chromium with a fresh profile:
      - the intro splash appears and covers the viewport at DOMContentLoaded,
      - it auto-closes at ~1150 ms and is removed at ~1370 ms (measured in the page),
      - tap-to-skip dismisses it at once,
      - /?lang=ja shows the splash and then the Japanese UI (header select 日本語,
        <html lang="ja">, Japanese hero), no horizontal overflow at 390 px,
      - zero console errors, live service worker cache is kpass-v1.1.20.

Writes docs/verification-v120-live-2026-12-16.txt and docs/v120/live-*.png.
Exit code 0 = every check passed.
"""
import io
import os
import socket
import sys
import time
import urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..'))
DOCS = os.path.join(ROOT, 'docs')
SHOTS = os.path.join(DOCS, 'v120')
STAMP = '2026-12-16'
LOG = os.path.join(DOCS, 'verification-v120-live-%s.txt' % STAMP)
BASE = 'https://elfer771121-afk.github.io/kpass-korea/'
HERO_JA = '見せて、話して、韓国語で済ませましょう。'

INIT_JS = r"""
(function () {
  window.__intro = { seen: null, closed: null, removed: null };
  function scan() {
    var el = document.getElementById('kpassIntro');
    if (el && window.__intro.seen === null) window.__intro.seen = performance.now();
    if (el && el.style && el.style.opacity === '0' && window.__intro.closed === null) {
      window.__intro.closed = performance.now();
    }
    if (!el && window.__intro.seen !== null && window.__intro.removed === null) {
      window.__intro.removed = performance.now();
    }
  }
  try {
    new MutationObserver(scan).observe(document, { subtree: true, childList: true, attributes: true,
                                                    attributeFilter: ['style'] });
  } catch (e) { window.__intro.err = String(e); }
  document.addEventListener('DOMContentLoaded', scan);
  setInterval(scan, 5);
})();
"""

PROBE_INTRO_JS = r"""() => {
  const el = document.getElementById('kpassIntro');
  const bar = el ? el.querySelector('div[style*="kpassLoad"]') : null;
  const cs = el ? getComputedStyle(el) : null;
  const bcs = bar ? getComputedStyle(bar) : null;
  const r = el ? el.getBoundingClientRect() : null;
  const sel = document.getElementById('langSwitch');
  const hero = document.querySelector('#cardsHero h1.panel-title');
  return {
    exists: !!el,
    opacity: cs ? cs.opacity : null,
    visibility: cs ? cs.visibility : null,
    zIndex: cs ? cs.zIndex : null,
    transitionDuration: cs ? cs.transitionDuration : null,
    animationName: bcs ? bcs.animationName : null,
    animationDuration: bcs ? bcs.animationDuration : null,
    rect: r ? { x: r.x, y: r.y, w: r.width, h: r.height } : null,
    vw: window.innerWidth,
    vh: window.innerHeight,
    text: el ? el.innerText.replace(/\s+/g, ' ').trim() : null,
    scrollW: document.documentElement.scrollWidth,
    innerW: window.innerWidth,
    htmlLang: document.documentElement.lang,
    switchValue: sel ? sel.value : null,
    hero: hero ? hero.textContent.trim() : null
  };
}"""

TIMING_JS = r"""() => {
  const t = window.__intro || {};
  return {
    seen: t.seen, closed: t.closed, removed: t.removed,
    stillThere: !!document.getElementById('kpassIntro'),
    scrollW: document.documentElement.scrollWidth,
    innerW: window.innerWidth
  };
}"""

results = []
page_errors = []


def check(name, ok, detail=''):
    results.append((bool(ok), name, detail))
    print(('PASS ' if ok else 'FAIL ') + name + ((' | ' + str(detail)) if (detail and not ok) else ''))


def app_errors(msgs):
    return [m for m in msgs if m[0] == 'error'
            and 'googletagmanager' not in m[1] and 'google-analytics' not in m[1]]


def fetch(path):
    url = BASE + path
    url += ('&' if '?' in url else '?') + 'cb=%d' % int(time.time() * 1000)
    req = urllib.request.Request(url, headers={'Cache-Control': 'no-cache',
                                               'User-Agent': 'kpass-verify/1.1.20'})
    with urllib.request.urlopen(req, timeout=30) as r:
        return r.status, r.read()


def open_fresh(browser, query='', width=390, height=844):
    ctx = browser.new_context(viewport={'width': width, 'height': height},
                              device_scale_factor=1, locale='en-US')
    ctx.add_init_script(INIT_JS)
    msgs = []
    page = ctx.new_page()
    page.on('console', lambda m: msgs.append((m.type, m.text)))
    page.on('pageerror', lambda e: page_errors.append(str(e)))
    page.goto(BASE + query, wait_until='domcontentloaded')
    return ctx, page, msgs


def main():
    os.makedirs(SHOTS, exist_ok=True)

    # --- 1. HTTP + static ------------------------------------------------
    bodies = {}
    for path in ('', 'index.html', 'sw.js', 'README.md'):
        try:
            status, body = fetch(path)
        except Exception as e:  # noqa: BLE001
            status, body = 0, b''
            check('live %s answers HTTP 200' % (path or '/'), False, repr(e))
            continue
        bodies[path] = body.decode('utf-8', 'replace')
        check('live %s answers HTTP 200' % (path or '/'), status == 200, status)

    html = bodies.get('index.html') or bodies.get('', '')
    sw = bodies.get('sw.js', '')
    readme = bodies.get('README.md', '')
    check('live sw.js reports v1.1.20', "const VERSION = 'v1.1.20';" in sw)
    check('live HTML carries the 1150ms close timer', 'setTimeout(closeIntro, 1150);' in html)
    check('live HTML carries the 0.2s fade', 'transition:opacity 0.2s ease,visibility 0.2s ease' in html)
    check('live HTML carries the 220ms removal timer',
          'intro.parentNode.removeChild(intro); }, 220);' in html)
    check('live HTML carries the 1.05s progress bar',
          'animation:kpassLoad 1.05s cubic-bezier(.22,.61,.36,1) forwards' in html)
    check('live README describes the 1.15-second splash', '1.15-second Koko splash' in readme)

    # --- 2. rendered ------------------------------------------------------
    from playwright.sync_api import sync_playwright
    with sync_playwright() as p:
        browser = p.chromium.launch()

        # 2a. default URL: splash timing + tap skip + cache
        ctx, page, msgs = open_fresh(browser, '')
        tag = '[live /]'
        early = page.evaluate(PROBE_INTRO_JS)
        check(tag + ' intro is present at DOMContentLoaded', early['exists'] is True)
        check(tag + ' intro is opaque, visible, z-index 9999',
              early['opacity'] == '1' and early['visibility'] == 'visible' and early['zIndex'] == '9999',
              '%s / %s / %s' % (early['opacity'], early['visibility'], early['zIndex']))
        check(tag + ' intro covers the whole viewport',
              early['rect'] is not None and early['rect']['w'] >= early['vw']
              and early['rect']['h'] >= early['vh'], early['rect'])
        check(tag + ' intro shows K-FreePass + Tap anywhere to skip',
              'K-FreePass' in (early['text'] or '') and 'Tap anywhere to skip' in (early['text'] or ''),
              early['text'])
        check(tag + ' transition is 0.2s', early['transitionDuration'] == '0.2s, 0.2s',
              early['transitionDuration'])
        check(tag + ' progress bar animates kpassLoad in 1.05s',
              early['animationName'] == 'kpassLoad' and early['animationDuration'] == '1.05s',
              '%s / %s' % (early['animationName'], early['animationDuration']))
        check(tag + ' no horizontal overflow while intro is up',
              early['scrollW'] <= early['innerW'] + 1, '%s > %s' % (early['scrollW'], early['innerW']))
        page.wait_for_timeout(180)
        page.screenshot(path=os.path.join(SHOTS, 'live-intro-390.png'), full_page=False)
        page.wait_for_timeout(1700)
        t = page.evaluate(TIMING_JS)
        seen, closed, removed = t['seen'], t['closed'], t['removed']
        check(tag + ' intro auto-closes at ~1150ms (measured)',
              closed is not None and seen is not None and 1080 <= (closed - seen) <= 1260,
              None if closed is None or seen is None else round(closed - seen, 1))
        check(tag + ' intro node is removed at ~1370ms (measured)',
              removed is not None and seen is not None and 1300 <= (removed - seen) <= 1500,
              None if removed is None or seen is None else round(removed - seen, 1))
        check(tag + ' intro is gone from the DOM afterwards', t['stillThere'] is False)
        after = page.evaluate(PROBE_INTRO_JS)
        check(tag + ' page is interactive after the splash (English hero)',
              'Show it. Say it. Get it done in Korean.' in (after['hero'] or ''), after['hero'])
        check(tag + ' no horizontal overflow after the splash',
              after['scrollW'] <= after['innerW'] + 1, '%s > %s' % (after['scrollW'], after['innerW']))
        page.wait_for_timeout(600)  # let the service worker install/activate
        caches = page.evaluate("async () => { try { return await caches.keys(); } catch (e) { return []; } }")
        check(tag + ' service worker cache is kpass-v1.1.20', 'kpass-v1.1.20' in caches, caches)
        page.screenshot(path=os.path.join(SHOTS, 'live-after-intro-390.png'), full_page=False)
        errs = app_errors(msgs)
        check(tag + ' zero console errors', not errs, errs[:3])
        print('    live timing ms: seen->closed %.0f, seen->removed %.0f' %
              ((closed or 0) - (seen or 0), (removed or 0) - (seen or 0)))
        ctx.close()

        # 2b. tap skip
        ctx, page, msgs = open_fresh(browser, '')
        page.wait_for_timeout(180)
        page.click('#kpassIntro')
        page.wait_for_timeout(50)
        fading = page.evaluate("() => { const e = document.getElementById('kpassIntro'); return e ? { opacity: e.style.opacity, visibility: e.style.visibility } : null; }")
        check('[live tap skip] tap starts the fade at once (opacity 0, hidden)',
              fading is not None and fading['opacity'] == '0' and fading['visibility'] == 'hidden', fading)
        page.wait_for_timeout(350)
        t = page.evaluate(TIMING_JS)
        check('[live tap skip] node is removed within ~220ms of the tap',
              t['seen'] is not None and t['removed'] is not None and (t['removed'] - t['seen']) < 900,
              None if t['removed'] is None else round(t['removed'] - t['seen'], 1))
        check('[live tap skip] intro gone before the 1150ms auto timer would have fired',
              t['stillThere'] is False)
        errs = app_errors(msgs)
        check('[live tap skip] zero console errors', not errs, errs[:3])
        ctx.close()

        # 2c. ?lang=ja still works with the halved splash
        ctx, page, msgs = open_fresh(browser, '?lang=ja')
        tag = '[live ?lang=ja]'
        early = page.evaluate(PROBE_INTRO_JS)
        check(tag + ' intro shows on the Japanese page too', early['exists'] is True)
        check(tag + ' Japanese first paint: <html lang="ja">', early['htmlLang'] == 'ja', early['htmlLang'])
        check(tag + ' no horizontal overflow while intro is up',
              early['scrollW'] <= early['innerW'] + 1, '%s > %s' % (early['scrollW'], early['innerW']))
        page.wait_for_timeout(180)
        page.screenshot(path=os.path.join(SHOTS, 'live-intro-ja-390.png'), full_page=False)
        page.wait_for_timeout(1700)
        t = page.evaluate(TIMING_JS)
        seen, closed = t['seen'], t['closed']
        check(tag + ' intro auto-closes at ~1150ms (measured)',
              closed is not None and seen is not None and 1080 <= (closed - seen) <= 1260,
              None if closed is None else round(closed - seen, 1))
        check(tag + ' intro removed afterwards', t['stillThere'] is False)
        after = page.evaluate(PROBE_INTRO_JS)
        check(tag + ' language switch shows ja', after['switchValue'] == 'ja', after['switchValue'])
        check(tag + ' <html lang> is ja', after['htmlLang'] == 'ja', after['htmlLang'])
        check(tag + ' hero heading is Japanese', after['hero'] == HERO_JA, after['hero'])
        check(tag + ' no horizontal overflow after the splash',
              after['scrollW'] <= after['innerW'] + 1, '%s > %s' % (after['scrollW'], after['innerW']))
        page.screenshot(path=os.path.join(SHOTS, 'live-after-intro-ja-390.png'), full_page=False)
        errs = app_errors(msgs)
        check(tag + ' zero console errors', not errs, errs[:3])
        ctx.close()

        browser.close()

    lines = []
    lines.append('K-FreePass v1.1.20 — LIVE verification of the halved intro splash on %s (%s, Playwright Chromium headless)' % (BASE, STAMP))
    lines.append('Command: python3 tools/verify_v120_live.py')
    lines.append('Coverage: HTTP 200 for the live shell and README, live sw.js v1.1.20 + cache, the live')
    lines.append('          index.html carrying the halved timings; rendered splash at launch, measured')
    lines.append('          auto-close (~1150 ms) and removal (~1370 ms), tap-anywhere skip, ?lang=ja still')
    lines.append('          Japanese, 390 px layout, zero console errors.')
    lines.append('')
    fails = 0
    for ok, name, detail in results:
        if not ok:
            fails += 1
        lines.append(('PASS ' if ok else 'FAIL ') + name + ((' | ' + str(detail)) if (detail and not ok) else ''))
    lines.append('')
    lines.append('%d checks, %d failures' % (len(results), fails))
    if page_errors:
        lines.append('')
        lines.append('Uncaught page errors: %d' % len(page_errors))
        for e in page_errors[:10]:
            lines.append('  ' + e)
    io.open(LOG, 'w', encoding='utf-8').write('\n'.join(lines) + '\n')
    print('log:', LOG)
    print('%d checks, %d failures' % (len(results), fails))
    return 0 if not fails and not page_errors else 1


if __name__ == '__main__':
    sys.exit(main())
