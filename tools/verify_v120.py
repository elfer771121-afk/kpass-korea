#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""v1.1.20 verification — the K-FreePass intro splash is cut in half (2.3 s -> 1.15 s).

Checks, in headless Chromium (Playwright), serving projects/kpass-web on 127.0.0.1:8772:
  * static: index.html carries the halved timings (close 1150 ms, fade 0.2 s, remove 220 ms,
    progress bar 1.05 s) and none of the old ones (2300 ms, 0.4 s fade, 420 ms, 2.1 s);
    sw.js VERSION is v1.1.20; deploy/kpass-korea matches the project files byte-for-byte.
  * fresh load: the intro exists and covers the whole viewport at DOMContentLoaded
    (opacity 1, visibility visible, z-index 9999, Koko + title + "Tap anywhere to skip",
    progress bar animating kpassLoad at 1.05 s, transition 0.2 s);
  * measured in the real page: closeIntro fires ~1150 ms after the splash appears and the
    node is removed ~1370 ms after it appears (~220 ms fade), i.e. half of the old
    2300 / 2720 ms; nothing overflows at 390 px and no console error;
  * tap anywhere skips: click dismisses at once, node gone well before the 1150 ms timer;
  * ?lang=ja: the Japanese page still shows the intro and afterwards the Japanese UI
    (lang switch ja, <html lang="ja">, Japanese hero) with the same halved timing;
  * 320 px: no horizontal overflow while the intro is up.

Writes docs/verification-v120-2026-12-16.txt and docs/v120/*.png.
Exit code 0 = every check passed.
"""
import io
import os
import socket
import subprocess
import sys
import time

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..'))
DEPLOY = os.path.abspath(os.path.join(ROOT, '..', '..', 'deploy', 'kpass-korea'))
DOCS = os.path.join(ROOT, 'docs')
SHOTS = os.path.join(DOCS, 'v120')
STAMP = '2026-12-16'
LOG = os.path.join(DOCS, 'verification-v120-%s.txt' % STAMP)
PORT = 8772
BASE = 'http://127.0.0.1:%d/' % PORT

HERO_JA = '見せて、話して、韓国語で済ませましょう。'

# Runs before any page script: records when the splash appears, starts fading and is removed.
INIT_JS = r"""
(function () {
  window.__intro = { seen: null, closed: null, removed: null, click: null };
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
  var obs = new MutationObserver(scan);
  try {
    obs.observe(document, { subtree: true, childList: true, attributes: true,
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
  return {
    exists: !!el,
    opacity: cs ? cs.opacity : null,
    visibility: cs ? cs.visibility : null,
    zIndex: cs ? cs.zIndex : null,
    transitionDuration: cs ? cs.transitionDuration : null,
    transitionProperty: cs ? cs.transitionProperty : null,
    animationName: bcs ? bcs.animationName : null,
    animationDuration: bcs ? bcs.animationDuration : null,
    rect: r ? { x: r.x, y: r.y, w: r.width, h: r.height } : null,
    vw: window.innerWidth,
    vh: window.innerHeight,
    text: el ? el.innerText.replace(/\s+/g, ' ').trim() : null,
    scrollW: document.documentElement.scrollWidth,
    innerW: window.innerWidth,
    title: document.title,
    htmlLang: document.documentElement.lang,
    switchValue: (function () { const s = document.getElementById('langSwitch'); return s ? s.value : null; })(),
    hero: (function () { const h = document.querySelector('#cardsHero h1.panel-title'); return h ? h.textContent.trim() : null; })()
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


def wait_port(port, timeout=15):
    end = time.time() + timeout
    while time.time() < end:
        try:
            s = socket.create_connection(('127.0.0.1', port), 0.4)
            s.close()
            return True
        except OSError:
            time.sleep(0.15)
    return False


def app_errors(msgs):
    return [m for m in msgs if m[0] == 'error'
            and 'googletagmanager' not in m[1] and 'google-analytics' not in m[1]]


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


def static_checks():
    html_src = io.open(os.path.join(ROOT, 'index.html'), encoding='utf-8').read()
    sw_src = io.open(os.path.join(ROOT, 'sw.js'), encoding='utf-8').read()
    readme = io.open(os.path.join(ROOT, 'README.md'), encoding='utf-8').read()

    check('index.html: splash fade transition is 0.2s (was 0.4s)',
          'transition:opacity 0.2s ease,visibility 0.2s ease' in html_src)
    check('index.html: progress bar fills in 1.05s (was 2.1s)',
          'animation:kpassLoad 1.05s cubic-bezier(.22,.61,.36,1) forwards' in html_src)
    check('index.html: closeIntro timer is 1150ms (was 2300ms)',
          'setTimeout(closeIntro, 1150);' in html_src)
    check('index.html: node removal timer is 220ms (was 420ms)',
          'intro.parentNode.removeChild(intro); }, 220);' in html_src)
    check('index.html: no leftovers of the old timings',
          all(s not in html_src for s in ('setTimeout(closeIntro, 2300)', 'kpassLoad 2.1s',
                                           'opacity 0.4s ease', 'removeChild(intro); }, 420)')))
    check('sw.js VERSION is v1.1.20', "const VERSION = 'v1.1.20';" in sw_src)
    check('sw.js cache name follows VERSION', '`kpass-${VERSION}`' in sw_src)
    check('README: Koko intro now says 1.15-second', '1.15-second Koko splash' in readme)
    check("README: updating section says current v1.1.20", '(current: `v1.1.20`)' in readme)

    for rel in ('index.html', 'sw.js', 'README.md'):
        a = os.path.join(ROOT, rel)
        b = os.path.join(DEPLOY, rel)
        same = os.path.exists(b) and io.open(a, 'rb').read() == io.open(b, 'rb').read()
        check('deploy/kpass-korea/%s matches the project file' % rel, same)


def fresh_checks(browser):
    ctx, page, msgs = open_fresh(browser)
    early = page.evaluate(PROBE_INTRO_JS)
    tag = '[fresh /]'
    check(tag + ' intro is present at DOMContentLoaded', early['exists'] is True)
    check(tag + ' intro is fully opaque and visible',
          early['opacity'] == '1' and early['visibility'] == 'visible',
          '%s / %s' % (early['opacity'], early['visibility']))
    check(tag + ' intro sits above everything (z-index 9999)', early['zIndex'] == '9999', early['zIndex'])
    check(tag + ' intro covers the whole viewport',
          early['rect'] is not None and early['rect']['w'] >= early['vw'] and early['rect']['h'] >= early['vh'],
          early['rect'])
    check(tag + ' intro shows K-FreePass + Tap anywhere to skip',
          'K-FreePass' in (early['text'] or '') and 'Tap anywhere to skip' in (early['text'] or ''),
          early['text'])
    check(tag + ' intro transition is 0.2s', early['transitionDuration'] == '0.2s, 0.2s',
          early['transitionDuration'])
    check(tag + ' progress bar animates kpassLoad in 1.05s',
          early['animationName'] == 'kpassLoad' and early['animationDuration'] == '1.05s',
          '%s / %s' % (early['animationName'], early['animationDuration']))
    check(tag + ' no horizontal overflow while intro is up',
          early['scrollW'] <= early['innerW'] + 1, '%s > %s' % (early['scrollW'], early['innerW']))
    page.wait_for_timeout(180)
    page.screenshot(path=os.path.join(SHOTS, 'intro-390.png'), full_page=False)

    # Let the 1150 ms timer fire and the 220 ms fade finish.
    page.wait_for_timeout(1600)
    t = page.evaluate(TIMING_JS)
    seen, closed, removed = t['seen'], t['closed'], t['removed']
    check(tag + ' intro auto-closes at ~1150ms (measured)', closed is not None and seen is not None
          and 1080 <= (closed - seen) <= 1260, None if closed is None or seen is None else round(closed - seen, 1))
    check(tag + ' intro node is removed at ~1370ms (measured)', removed is not None and seen is not None
          and 1300 <= (removed - seen) <= 1500, None if removed is None or seen is None else round(removed - seen, 1))
    if closed is not None and seen is not None:
        check(tag + ' close moment is half the old 2300ms (<= 1300ms)', (closed - seen) <= 1300,
              round(closed - seen, 1))
    if removed is not None and closed is not None:
        check(tag + ' fade-out lasts ~220ms', 180 <= (removed - closed) <= 330,
              round(removed - closed, 1))
    check(tag + ' intro is gone from the DOM afterwards', t['stillThere'] is False)
    after = page.evaluate(PROBE_INTRO_JS)
    check(tag + ' page is interactive after the splash (hero heading present)',
          'Show it. Say it. Get it done in Korean.' in (after['hero'] or ''), after['hero'])
    check(tag + ' no horizontal overflow after the splash',
          after['scrollW'] <= after['innerW'] + 1, '%s > %s' % (after['scrollW'], after['innerW']))
    page.screenshot(path=os.path.join(SHOTS, 'after-intro-390.png'), full_page=False)
    errs = app_errors(msgs)
    check(tag + ' zero console errors', not errs, errs[:3])
    print('    timing ms: seen->closed %.0f, seen->removed %.0f' %
          ((closed or 0) - (seen or 0), (removed or 0) - (seen or 0)))
    ctx.close()


def tap_skip_checks(browser):
    ctx, page, msgs = open_fresh(browser)
    page.wait_for_timeout(150)
    before = page.evaluate("() => ({ t: performance.now(), there: !!document.getElementById('kpassIntro') })")
    check('[tap skip] intro still up before the tap', before['there'] is True)
    page.click('#kpassIntro')
    page.wait_for_timeout(50)
    fading = page.evaluate("() => { const e = document.getElementById('kpassIntro'); return e ? { opacity: e.style.opacity, visibility: e.style.visibility } : null; }")
    check('[tap skip] tap starts the fade at once (opacity 0, hidden)',
          fading is not None and fading['opacity'] == '0' and fading['visibility'] == 'hidden', fading)
    page.wait_for_timeout(350)
    t = page.evaluate(TIMING_JS)
    check('[tap skip] node is removed within ~220ms of the tap',
          t['seen'] is not None and t['removed'] is not None and (t['removed'] - t['seen']) < 900,
          None if t['removed'] is None else round(t['removed'] - t['seen'], 1))
    check('[tap skip] intro gone before the 1150ms auto timer would have fired',
          t['stillThere'] is False)
    errs = app_errors(msgs)
    check('[tap skip] zero console errors', not errs, errs[:3])
    ctx.close()


def ja_checks(browser):
    ctx, page, msgs = open_fresh(browser, query='?lang=ja')
    early = page.evaluate(PROBE_INTRO_JS)
    tag = '[?lang=ja]'
    check(tag + ' intro shows on the Japanese page too', early['exists'] is True)
    check(tag + ' Japanese first paint: <html lang="ja">', early['htmlLang'] == 'ja', early['htmlLang'])
    check(tag + ' intro layout has no horizontal overflow',
          early['scrollW'] <= early['innerW'] + 1, '%s > %s' % (early['scrollW'], early['innerW']))
    check(tag + ' intro still shows K-FreePass', 'K-FreePass' in (early['text'] or ''), early['text'])
    page.wait_for_timeout(180)
    page.screenshot(path=os.path.join(SHOTS, 'intro-ja-390.png'), full_page=False)
    page.wait_for_timeout(1600)
    t = page.evaluate(TIMING_JS)
    seen, closed = t['seen'], t['closed']
    check(tag + ' intro auto-closes at ~1150ms (measured)', closed is not None and seen is not None
          and 1080 <= (closed - seen) <= 1260, None if closed is None else round(closed - seen, 1))
    check(tag + ' intro removed afterwards', t['stillThere'] is False)
    after = page.evaluate(PROBE_INTRO_JS)
    check(tag + ' language switch shows ja', after['switchValue'] == 'ja', after['switchValue'])
    check(tag + ' <html lang> is ja', after['htmlLang'] == 'ja', after['htmlLang'])
    check(tag + ' hero heading is Japanese', after['hero'] == HERO_JA, after['hero'])
    check(tag + ' no horizontal overflow after the splash',
          after['scrollW'] <= after['innerW'] + 1, '%s > %s' % (after['scrollW'], after['innerW']))
    page.screenshot(path=os.path.join(SHOTS, 'after-intro-ja-390.png'), full_page=False)
    errs = app_errors(msgs)
    check(tag + ' zero console errors', not errs, errs[:3])
    ctx.close()


def narrow_checks(browser):
    ctx, page, msgs = open_fresh(browser, width=320, height=640)
    early = page.evaluate(PROBE_INTRO_JS)
    tag = '[320px]'
    check(tag + ' intro covers the 320x640 viewport',
          early['exists'] and early['rect']['w'] >= 320 and early['rect']['h'] >= 640, early['rect'])
    check(tag + ' no horizontal overflow while intro is up',
          early['scrollW'] <= early['innerW'] + 1, '%s > %s' % (early['scrollW'], early['innerW']))
    page.wait_for_timeout(1500)
    t = page.evaluate(TIMING_JS)
    check(tag + ' intro cleared itself in the halved time and is gone', t['stillThere'] is False
          and t['closed'] is not None and (t['closed'] - t['seen']) <= 1300,
          None if t['closed'] is None else round(t['closed'] - t['seen'], 1))
    errs = app_errors(msgs)
    check(tag + ' zero console errors', not errs, errs[:3])
    ctx.close()


def write_log():
    lines = []
    lines.append('K-FreePass v1.1.20 — intro splash halved — automated verification (%s, Playwright Chromium headless)' % STAMP)
    lines.append('Command: python3 tools/verify_v120.py (static server 127.0.0.1:%d)' % PORT)
    lines.append('Coverage: timing constants halved (2.3 s -> 1.15 s close, 0.4 s -> 0.2 s fade,')
    lines.append('          420 -> 220 ms removal, 2.1 s -> 1.05 s progress bar), sw.js v1.1.20, deploy copy')
    lines.append('          identical; fresh load shows the splash covering the viewport, measured auto-close')
    lines.append('          and removal times in the live DOM, tap-anywhere skip, ?lang=ja still Japanese,')
    lines.append('          390 px and 320 px layout, zero console errors.')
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


def main():
    os.makedirs(SHOTS, exist_ok=True)
    server = subprocess.Popen([sys.executable, '-m', 'http.server', str(PORT), '--bind', '127.0.0.1'],
                              cwd=ROOT, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    try:
        if not wait_port(PORT):
            print('server did not start')
            return 2
        from playwright.sync_api import sync_playwright
        with sync_playwright() as p:
            browser = p.chromium.launch()
            static_checks()
            fresh_checks(browser)
            tap_skip_checks(browser)
            ja_checks(browser)
            narrow_checks(browser)
            browser.close()
    finally:
        server.terminate()
        try:
            server.wait(timeout=5)
        except Exception:
            server.kill()
    write_log()
    fails = [r for r in results if not r[0]]
    print('%d checks, %d failures' % (len(results), len(fails)))
    return 0 if not fails and not page_errors else 1


if __name__ == '__main__':
    sys.exit(main())
