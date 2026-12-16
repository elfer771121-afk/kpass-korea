#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""v1.1.18 LIVE verification — the deployed 120 Dasan Call Center card on GitHub Pages.

Checks, against https://elfer771121-afk.github.io/kpass-korea/ :
  * Every deployed file answers HTTP 200 (index.html, sw.js, the three dictionaries, README).
  * sw.js on the live site reports v1.1.18, and the live service worker cache is kpass-v1.1.18.
  * The live HTML carries the new 120 description and meta line, and the old strings are gone.
  * In live EN / KO / JA / ZH at 390 px: the 120 card reads exactly as specified, the tel:120
    link is live, the translated card has no English words left, no horizontal overflow,
    zero console errors.

Writes docs/verification-v118-live-2026-12-16.txt and docs/v118/live-*.png.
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
SHOTS = os.path.join(DOCS, 'v118')
STAMP = '2026-12-16'
LOG = os.path.join(DOCS, 'verification-v118-live-%s.txt' % STAMP)
BASE = 'https://elfer771121-afk.github.io/kpass-korea/'

EN_DESC = ('Seoul 24/7 info: directions, transit, lost & found, and complaints. '
           'Press 9 for foreign languages.')
EN_META = 'Within Seoul 120 · outside Seoul 02-120 · local call rate'
OLD_DESC = 'Seoul city services, transport and complaints. Press 9 for foreign languages.'
OLD_META = 'Within Seoul · local call rate'

EXPECT = {
    'en': {'h3': 'Dasan Call Center (Seoul)', 'desc': EN_DESC, 'meta': EN_META, 'html_lang': 'en'},
    'ko': {'h3': '다산콜센터 (서울)',
           'desc': '서울 24시간 길 찾기·교통·분실물·생활 안내 및 민원. 외국어 상담은 9번.',
           'meta': '서울 내 120 · 서울 외 02-120 · 시내통화 요금', 'html_lang': 'ko'},
    'ja': {'h3': 'ダサンコールセンター（ソウル）',
           'desc': 'ソウル24時間案内：道案内・交通・忘れ物・生活相談。外国語は9番。',
           'meta': 'ソウル市内 120 · 市外 02-120 · 市内通話料金', 'html_lang': 'ja'},
    'zh': {'h3': '茶山呼叫中心（首尔）',
           'desc': '首尔24小时综合咨询：问路、交通、失物招领及生活投诉。外语服务请按9。',
           'meta': '首尔市内 120 · 市外 02-120 · 市话资费', 'html_lang': 'zh-Hans'},
}

results = []
page_errors = []

CARD_JS = """() => {
  const cards = [...document.querySelectorAll('#numberGridKr .number-card')];
  const c = cards.find(x => { const d = x.querySelector('.number-dial');
    return d && d.textContent.trim() === '120'; });
  if (!c) return null;
  const g = s => { const e = c.querySelector(s); return e ? e.textContent : null; };
  const dial = c.querySelector('.number-dial');
  return { h3: g('h3'), desc: g('p:not(.number-meta)'), meta: g('.number-meta'),
           dial: dial ? dial.textContent.trim() : null, href: dial ? dial.getAttribute('href') : null,
           text: c.textContent, htmlLang: document.documentElement.lang,
           scrollW: document.documentElement.scrollWidth, innerW: window.innerWidth };
}"""


def check(name, ok, detail=''):
    results.append((bool(ok), name, detail))
    print(('PASS ' if ok else 'FAIL ') + name + ((' | ' + str(detail)) if (detail and not ok) else ''))


def norm(text):
    return ' '.join((text or '').replace('\u00a0', ' ').split())


def fetch(path):
    url = BASE + path + ('&' if '?' in path else '?') + 'cb=%d' % int(time.time() * 1000)
    req = urllib.request.Request(url, headers={'Cache-Control': 'no-cache', 'User-Agent': 'kpass-verify/1.1.18'})
    with urllib.request.urlopen(req, timeout=30) as r:
        return r.status, r.read()


def english_leaks(text):
    stripped = text
    for token in ('24/7', '02-120', '120', '·'):
        stripped = stripped.replace(token, ' ')
    return re.findall(r'[A-Za-z][A-Za-z\'’-]*', stripped)


def open_page(browser, lang='en', width=390, height=844):
    ctx = browser.new_context(viewport={'width': width, 'height': height},
                              device_scale_factor=1, locale='en-US')
    ctx.add_init_script("try { localStorage.setItem('kpass.lang.v1', '%s'); } catch (e) {}" % lang)
    msgs = []
    page = ctx.new_page()
    page.on('console', lambda m: msgs.append((m.type, m.text)))
    page.on('pageerror', lambda e: page_errors.append(str(e)))
    page.goto(BASE + '?tab=survival', wait_until='load')
    page.wait_for_timeout(900)
    page.evaluate("() => { const i = document.getElementById('kpassIntro'); if (i) i.remove(); }")
    page.wait_for_timeout(150)
    return ctx, page, msgs


def app_errors(msgs):
    return [m for m in msgs if m[0] == 'error'
            and 'googletagmanager' not in m[1] and 'google-analytics' not in m[1]]


def main():
    os.makedirs(SHOTS, exist_ok=True)

    # --- 1. HTTP + static ------------------------------------------------
    bodies = {}
    for path in ('', 'index.html', 'sw.js', 'lang/ko.js', 'lang/ja.js', 'lang/zh.js', 'README.md'):
        try:
            status, body = fetch(path)
        except Exception as e:  # noqa: BLE001
            status, body = 0, b''
            check('live %s answers HTTP 200' % (path or '/'), False, repr(e))
            continue
        bodies[path] = body.decode('utf-8', 'replace')
        check('live %s answers HTTP 200' % (path or '/'), status == 200, status)

    html = bodies.get('index.html') or bodies.get('')
    sw = bodies.get('sw.js', '')
    check('live sw.js reports v1.1.18', "const VERSION = 'v1.1.18';" in sw)
    check('live HTML has the new 120 description',
          'Seoul 24/7 info: directions, transit, lost &amp; found, and complaints. '
          'Press 9 for foreign languages.' in html)
    check('live HTML has the new 120 meta line', EN_META in html)
    check('live HTML no longer has the old 120 description', OLD_DESC not in html)
    check('live HTML no longer has the old 120 meta line', OLD_META not in html)
    for lang in ('ko', 'ja', 'zh'):
        src = bodies.get('lang/%s.js' % lang, '')
        check('live lang/%s.js has the new description translation' % lang,
              ('"%s": "%s"' % (EN_DESC, EXPECT[lang]['desc'])) in src)
        check('live lang/%s.js has the new meta translation' % lang,
              ('"%s": "%s"' % (EN_META, EXPECT[lang]['meta'])) in src)
        check('live lang/%s.js has no old keys' % lang,
              ('"%s"' % OLD_DESC) not in src and ('"%s"' % OLD_META) not in src)

    # --- 2. rendered ------------------------------------------------------
    from playwright.sync_api import sync_playwright
    with sync_playwright() as p:
        browser = p.chromium.launch()
        for lang in ('en', 'ko', 'ja', 'zh'):
            ctx, page, msgs = open_page(browser, lang)
            exp = EXPECT[lang]
            tag = '[live %s]' % lang
            # let the page register and install the service worker
            page.wait_for_timeout(1200)
            caches = page.evaluate("async () => { try { return await caches.keys(); } catch (e) { return []; } }")
            if lang == 'en':
                check('[live] service worker cache carries v1.1.18', 'kpass-v1.1.18' in caches, caches)
            card = page.evaluate(CARD_JS)
            check(tag + ' 120 card found', card is not None)
            if card:
                check(tag + ' heading', norm(card['h3']) == exp['h3'], norm(card['h3']))
                check(tag + ' description', norm(card['desc']) == exp['desc'], norm(card['desc']))
                check(tag + ' meta line', norm(card['meta']) == exp['meta'], norm(card['meta']))
                check(tag + ' dial number + href', card['dial'] == '120' and card['href'] == 'tel:120',
                      '%s / %s' % (card['dial'], card['href']))
                check(tag + '<html lang>', card['htmlLang'] == exp['html_lang'], card['htmlLang'])
                if lang != 'en':
                    leaks = english_leaks(norm(card['text']))
                    check(tag + ' no English words left in the card', not leaks, leaks)
                check(tag + ' no horizontal overflow', card['scrollW'] <= card['innerW'] + 1,
                      '%s > %s' % (card['scrollW'], card['innerW']))
                idx = page.evaluate("""() => { const cards = [...document.querySelectorAll('#numberGridKr .number-card')];
                  return cards.findIndex(x => { const d = x.querySelector('.number-dial');
                    return d && d.textContent.trim() === '120'; }); }""")
                loc = page.locator('#numberGridKr .number-card').nth(idx)
                loc.scroll_into_view_if_needed()
                page.wait_for_timeout(300)
                loc.screenshot(path=os.path.join(SHOTS, 'live-card-120-%s-390.png' % lang))
            errs = app_errors(msgs)
            check(tag + ' zero console errors', not errs, errs[:3])
            ctx.close()
        browser.close()

    lines = []
    lines.append('K-FreePass v1.1.18 — LIVE verification of %s (%s, Playwright Chromium headless)' % (BASE, STAMP))
    lines.append('Command: python3 tools/verify_v118_live.py')
    lines.append('Coverage: HTTP 200 for the shell and dictionaries, live sw.js v1.1.18 + cache, the live HTML')
    lines.append('          and dictionaries carrying the new 120 copy with the old strings gone, and the')
    lines.append('          rendered 120 card in live EN/KO/JA/ZH at 390 px (heading, description, meta, tel:120,')
    lines.append('          no English leaks, no overflow, zero console errors).')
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
