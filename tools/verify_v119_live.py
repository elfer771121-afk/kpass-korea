#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""v1.1.19 LIVE verification — https://elfer771121-afk.github.io/kpass-korea/?lang=ja

Checks, against GitHub Pages:
  * Every deployed file answers HTTP 200 (/, index.html, sw.js, i18n.js, README.md).
  * Live sw.js reports v1.1.19, the live HTML carries the URL-language code, and the live
    i18n.js carries urlLang() + setLang(fromUrl).
  * In live headless Chromium with a fresh profile (no saved choice):
      /?lang=ja -> Japanese UI straight away (header select 日本語, <html lang="ja">,
                   hero 見せて、話して、韓国語で済ませましょう。, レストラン on the page, Japanese title)
      /?lang=ko -> Korean UI, /?lang=zh -> Chinese UI, /?lang=en -> English UI, / -> English
  * The live service worker cache is kpass-v1.1.19, zero console errors, no horizontal
    overflow at 390 px, and a screenshot of the Japanese page is saved.

Writes docs/verification-v119-live-2026-12-16.txt and docs/v119/live-q-lang-ja-390.png.
Exit code 0 = every check passed.
"""
import io
import os
import re
import sys
import time
import urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..'))
DOCS = os.path.join(ROOT, 'docs')
SHOTS = os.path.join(DOCS, 'v119')
STAMP = '2026-12-16'
LOG = os.path.join(DOCS, 'verification-v119-live-%s.txt' % STAMP)
BASE = 'https://elfer771121-afk.github.io/kpass-korea/'

HERO = {
    'en': 'Show it. Say it. Get it done in Korean.',
    'ko': '보여주고, 말하고, 한국어로 해결하세요.',
    'ja': '見せて、話して、韓国語で済ませましょう。',
    'zh': '亮出来、说出来，用韩语把事情办成。',
}
HTML_LANG = {'en': 'en', 'ko': 'ko', 'ja': 'ja', 'zh': 'zh-Hans'}
SWITCH_LABEL = {'en': 'English', 'ko': '한국어', 'ja': '日本語', 'zh': '中文'}

results = []
page_errors = []

PROBE_JS = """() => {
  const q = s => { const e = document.querySelector(s); return e ? e.textContent.trim() : null; };
  const sel = document.getElementById('langSwitch');
  return {
    htmlLang: document.documentElement.lang,
    switchValue: sel ? sel.value : null,
    switchLabel: sel && sel.selectedIndex >= 0 ? sel.options[sel.selectedIndex].text : null,
    hero: q('#cardsHero h1.panel-title'),
    title: document.title,
    bodyText: document.body ? document.body.innerText : '',
    scrollW: document.documentElement.scrollWidth,
    innerW: window.innerWidth
  };
}"""


def check(name, ok, detail=''):
    results.append((bool(ok), name, detail))
    print(('PASS ' if ok else 'FAIL ') + name + ((' | ' + str(detail)) if (detail and not ok) else ''))


def norm(text):
    return ' '.join((text or '').replace('\u00a0', ' ').split())


def app_errors(msgs):
    return [m for m in msgs if m[0] == 'error'
            and 'googletagmanager' not in m[1] and 'google-analytics' not in m[1]]


def fetch(path):
    url = BASE + path
    url += ('&' if '?' in url else '?') + 'cb=%d' % int(time.time() * 1000)
    req = urllib.request.Request(url, headers={'Cache-Control': 'no-cache',
                                               'User-Agent': 'kpass-verify/1.1.19'})
    with urllib.request.urlopen(req, timeout=30) as r:
        return r.status, r.read()


def open_page(browser, query='', width=390, height=844):
    ctx = browser.new_context(viewport={'width': width, 'height': height},
                              device_scale_factor=1, locale='en-US')
    msgs = []
    page = ctx.new_page()
    page.on('console', lambda m: msgs.append((m.type, m.text)))
    page.on('pageerror', lambda e: page_errors.append(str(e)))
    page.goto(BASE + query, wait_until='load')
    page.wait_for_timeout(1200)
    page.evaluate("() => { const i = document.getElementById('kpassIntro'); if (i) i.remove(); }")
    page.wait_for_timeout(200)
    return ctx, page, msgs


def main():
    os.makedirs(SHOTS, exist_ok=True)

    # --- 1. HTTP + static ------------------------------------------------
    bodies = {}
    for path in ('', 'index.html', 'sw.js', 'i18n.js', 'README.md'):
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
    i18n = bodies.get('i18n.js', '')
    check("live sw.js reports v1.1.19", "const VERSION = 'v1.1.19';" in sw)
    check('live HTML reads ?lang= before first paint',
          '/[?&]lang=([^&#]*)/.exec(window.location.search' in html)
    check('live i18n.js has urlLang()', 'function urlLang()' in i18n)
    check('live i18n.js calls setLang(fromUrl) on init',
          'if (fromUrl) setLang(fromUrl, { announce: false });' in i18n)

    # --- 2. rendered ------------------------------------------------------
    from playwright.sync_api import sync_playwright
    with sync_playwright() as p:
        browser = p.chromium.launch()
        cases = [
            ('?lang=ja', 'ja', '?lang=ja opens directly in Japanese'),
            ('?lang=ko', 'ko', '?lang=ko opens directly in Korean'),
            ('?lang=zh', 'zh', '?lang=zh opens directly in Chinese'),
            ('?lang=en', 'en', '?lang=en opens in English'),
            ('', 'en', '/ (no parameter) opens in English'),
        ]
        for query, lang, label in cases:
            ctx, page, msgs = open_page(browser, query)
            probe = page.evaluate(PROBE_JS)
            tag = '[live %s]' % (query or '/')
            check(tag + ' ' + label, probe['switchValue'] == lang, probe['switchValue'])
            check(tag + ' <html lang> ' + HTML_LANG[lang], probe['htmlLang'] == HTML_LANG[lang],
                  probe['htmlLang'])
            check(tag + ' header select shows ' + SWITCH_LABEL[lang],
                  norm(probe['switchLabel']) == SWITCH_LABEL[lang], probe['switchLabel'])
            check(tag + ' hero heading ' + lang, norm(probe['hero']) == HERO[lang],
                  norm(probe['hero']))
            caches = page.evaluate("async () => { try { return await caches.keys(); } catch (e) { return []; } }")
            check(tag + ' service worker cache is kpass-v1.1.19', 'kpass-v1.1.19' in caches, caches)
            if lang == 'ja':
                check(tag + ' Japanese UI text on the page (レストラン and 日本語 present)',
                      'レストラン' in probe['bodyText'] and '日本語' in probe['bodyText'],
                      'missing レストラン/日本語')
                check(tag + ' document title is Japanese',
                      re.search(r'[ぁ-んァ-ヶ]', probe['title'] or '') is not None, probe['title'])
                check(tag + ' no horizontal overflow', probe['scrollW'] <= probe['innerW'] + 1,
                      '%s > %s' % (probe['scrollW'], probe['innerW']))
                page.screenshot(path=os.path.join(SHOTS, 'live-q-lang-ja-390.png'), full_page=False)
            errs = app_errors(msgs)
            check(tag + ' zero console errors', not errs, errs[:3])
            ctx.close()
        browser.close()

    lines = []
    lines.append('K-FreePass v1.1.19 — LIVE verification of %s?lang=ja (%s, Playwright Chromium headless)'
                 % (BASE, STAMP))
    lines.append('Command: python3 tools/verify_v119_live.py')
    lines.append('Coverage: HTTP 200 for the shell and dictionaries, live sw.js v1.1.19 + cache, the live')
    lines.append('          index.html/i18n.js carrying the ?lang= code, and the rendered UI in live')
    lines.append('          ?lang=ja / ko / zh / en and with no parameter at 390 px (header select,')
    lines.append('          <html lang>, hero heading, Japanese page text and title, no overflow, zero')
    lines.append('          console errors).')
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
