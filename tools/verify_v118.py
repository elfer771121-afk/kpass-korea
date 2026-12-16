#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""v1.1.18 verification — 120 Dasan Call Center card copy (info & lost-and-found hotline).

Checks, in headless Chromium (Playwright):
  * The 120 card in index.html carries the new English description and meta line
    ("Seoul 24/7 info: directions, transit, lost & found, and complaints. Press 9 for
    foreign languages." / "Within Seoul 120 · outside Seoul 02-120 · local call rate").
  * lang/ko.js, lang/ja.js and lang/zh.js carry the exact matching keys/translations, and
    the old "Seoul city services, transport and complaints." / "Within Seoul · local call
    rate" keys are gone from every dictionary.
  * Rendered in EN / KO / JA / ZH at 390 px and 320 px: heading, description and meta line
    read exactly as specified; KO/JA/ZH show no English words left in the card (digits,
    "120", "02-120" and "24/7" are data, not English); the tel:120 link still dials 120.
  * Switching the header language select to KO / JA / ZH / back to EN re-renders the card
    immediately (dictionary path), with no console or page errors.
  * sw.js VERSION is v1.1.18, the deploy copy matches the project file, and the four
    languages produce zero console errors and no horizontal overflow.

Serves projects/kpass-web on 127.0.0.1:8770. Writes
docs/verification-v118-2026-12-16.txt and docs/v118/*.png.
Exit code 0 = every check passed.
"""
import io
import os
import re
import socket
import subprocess
import sys
import time

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..'))
DEPLOY = os.path.abspath(os.path.join(ROOT, '..', '..', 'deploy', 'kpass-korea'))
DOCS = os.path.join(ROOT, 'docs')
SHOTS = os.path.join(DOCS, 'v118')
STAMP = '2026-12-16'
LOG = os.path.join(DOCS, 'verification-v118-%s.txt' % STAMP)
PORT = 8770
BASE = 'http://127.0.0.1:%d/' % PORT

LANGS = ['en', 'ko', 'ja', 'zh']

EN_DESC = ('Seoul 24/7 info: directions, transit, lost & found, and complaints. '
           'Press 9 for foreign languages.')
EN_META = 'Within Seoul 120 · outside Seoul 02-120 · local call rate'
OLD_DESC = 'Seoul city services, transport and complaints. Press 9 for foreign languages.'
OLD_META = 'Within Seoul · local call rate'

EXPECT = {
    'en': {
        'h3': 'Dasan Call Center (Seoul)',
        'desc': EN_DESC,
        'meta': EN_META,
        'html_lang': 'en',
    },
    'ko': {
        'h3': '다산콜센터 (서울)',
        'desc': '서울 24시간 길 찾기·교통·분실물·생활 안내 및 민원. 외국어 상담은 9번.',
        'meta': '서울 내 120 · 서울 외 02-120 · 시내통화 요금',
        'html_lang': 'ko',
    },
    'ja': {
        'h3': 'ダサンコールセンター（ソウル）',
        'desc': 'ソウル24時間案内：道案内・交通・忘れ物・生活相談。外国語は9番。',
        'meta': 'ソウル市内 120 · 市外 02-120 · 市内通話料金',
        'html_lang': 'ja',
    },
    'zh': {
        'h3': '茶山呼叫中心（首尔）',
        'desc': '首尔24小时综合咨询：问路、交通、失物招领及生活投诉。外语服务请按9。',
        'meta': '首尔市内 120 · 市外 02-120 · 市话资费',
        'html_lang': 'zh-Hans',
    },
}

results = []
page_errors = []

CARD_JS = """() => {
  const cards = [...document.querySelectorAll('#numberGridKr .number-card')];
  const c = cards.find(x => {
    const d = x.querySelector('.number-dial');
    return d && d.textContent.trim() === '120';
  });
  if (!c) return null;
  const g = s => { const e = c.querySelector(s); return e ? e.textContent : null; };
  const dial = c.querySelector('.number-dial');
  return {
    h3: g('h3'),
    desc: g('p:not(.number-meta)'),
    meta: g('.number-meta'),
    dial: dial ? dial.textContent.trim() : null,
    href: dial ? dial.getAttribute('href') : null,
    text: c.textContent,
    htmlLang: document.documentElement.lang,
    scrollW: document.documentElement.scrollWidth,
    innerW: window.innerWidth
  };
}"""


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


def norm(text):
    return ' '.join((text or '').replace('\u00a0', ' ').split())


def open_page(browser, lang='en', width=390, height=844, tab='survival'):
    ctx = browser.new_context(viewport={'width': width, 'height': height},
                              device_scale_factor=1, locale='en-US')
    ctx.add_init_script("try { localStorage.setItem('kpass.lang.v1', '%s'); } catch (e) {}" % lang)
    msgs = []
    page = ctx.new_page()
    page.on('console', lambda m: msgs.append((m.type, m.text)))
    page.on('pageerror', lambda e: page_errors.append(str(e)))
    page.goto(BASE + '?tab=' + tab, wait_until='load')
    page.wait_for_timeout(600)
    page.evaluate("() => { const i = document.getElementById('kpassIntro'); if (i) i.remove(); }")
    page.wait_for_timeout(120)
    return ctx, page, msgs


def app_errors(msgs):
    return [m for m in msgs if m[0] == 'error'
            and 'googletagmanager' not in m[1] and 'google-analytics' not in m[1]]


def english_leaks(text):
    """Words in Latin letters that are not data: 24/7, 120, 02-120, dashes, punctuation."""
    stripped = text
    for token in ('24/7', '02-120', '120', '·'):
        stripped = stripped.replace(token, ' ')
    return re.findall(r'[A-Za-z][A-Za-z\'’-]*', stripped)


# ---------------------------------------------------------------- 1. static
def static_checks():
    html_src = io.open(os.path.join(ROOT, 'index.html'), encoding='utf-8').read()
    sw_src = io.open(os.path.join(ROOT, 'sw.js'), encoding='utf-8').read()

    check('index.html: new 120 description present',
          'Seoul 24/7 info: directions, transit, lost &amp; found, and complaints. '
          'Press 9 for foreign languages.' in html_src)
    check('index.html: new 120 meta line present',
          '<p class="number-meta">' + EN_META + '</p>' in html_src)
    check('index.html: old 120 description gone', OLD_DESC not in html_src)
    check('index.html: old 120 meta line gone', OLD_META not in html_src)
    check('index.html: 120 card still dials tel:120',
          '<a class="number-dial" href="tel:120">120</a>' in html_src)

    for lang in ('ko', 'ja', 'zh'):
        src = io.open(os.path.join(ROOT, 'lang', lang + '.js'), encoding='utf-8').read()
        check('lang/%s.js: new description key + translation' % lang,
              ('"%s": "%s"' % (EN_DESC, EXPECT[lang]['desc'])) in src)
        check('lang/%s.js: new meta key + translation' % lang,
              ('"%s": "%s"' % (EN_META, EXPECT[lang]['meta'])) in src)
        check('lang/%s.js: old description key gone' % lang,
              ('"%s"' % OLD_DESC) not in src)
        check('lang/%s.js: old meta key gone' % lang,
              ('"%s"' % OLD_META) not in src)

    check('sw.js VERSION is v1.1.18', "const VERSION = 'v1.1.18';" in sw_src)
    check('sw.js cache name follows VERSION', '`kpass-${VERSION}`' in sw_src)

    for rel in ('index.html', 'lang/ko.js', 'lang/ja.js', 'lang/zh.js', 'sw.js', 'README.md'):
        a = os.path.join(ROOT, rel)
        b = os.path.join(DEPLOY, rel)
        same = os.path.exists(b) and io.open(a, 'rb').read() == io.open(b, 'rb').read()
        check('deploy/kpass-korea/%s matches the project file' % rel, same)


# ---------------------------------------------------------------- 2. rendered card
def card_checks(browser):
    for lang in LANGS:
        for width in (390, 320):
            ctx, page, msgs = open_page(browser, lang=lang, width=width)
            card = page.evaluate(CARD_JS)
            exp = EXPECT[lang]
            tag = '[%s %d]' % (lang, width)
            check(tag + ' 120 card found', card is not None)
            if card:
                check(tag + ' heading', norm(card['h3']) == exp['h3'], norm(card['h3']))
                check(tag + ' description', norm(card['desc']) == exp['desc'], norm(card['desc']))
                check(tag + ' meta line', norm(card['meta']) == exp['meta'], norm(card['meta']))
                check(tag + ' dial number + href', card['dial'] == '120' and card['href'] == 'tel:120',
                      '%s / %s' % (card['dial'], card['href']))
                check(tag + '<html lang> follows the language', card['htmlLang'] == exp['html_lang'],
                      card['htmlLang'])
                if lang != 'en':
                    leaks = english_leaks(norm(card['text']))
                    check(tag + ' no English words left in the card', not leaks, leaks)
                check(tag + ' no horizontal overflow', card['scrollW'] <= card['innerW'] + 1,
                      '%s > %s' % (card['scrollW'], card['innerW']))
                if width == 390:
                    shot = os.path.join(SHOTS, 'card-120-%s-390.png' % lang)
                    idx = page.evaluate("""() => { const cards = [...document.querySelectorAll('#numberGridKr .number-card')];
                      return cards.findIndex(x => { const d = x.querySelector('.number-dial');
                        return d && d.textContent.trim() === '120'; }); }""")
                    card_loc = page.locator('#numberGridKr .number-card').nth(idx)
                    card_loc.scroll_into_view_if_needed()
                    page.wait_for_timeout(250)
                    card_loc.screenshot(path=shot)
            errs = app_errors(msgs)
            check(tag + ' zero console errors', not errs, errs[:3])
            ctx.close()


# ---------------------------------------------------------------- 3. live language switch
def switch_checks(browser):
    ctx, page, msgs = open_page(browser, lang='en', width=390)
    seq = [('ko', '다산콜센터 (서울)', EXPECT['ko']['desc']),
           ('ja', 'ダサンコールセンター（ソウル）', EXPECT['ja']['desc']),
           ('zh', '茶山呼叫中心（首尔）', EXPECT['zh']['desc']),
           ('en', 'Dasan Call Center (Seoul)', EN_DESC)]
    for lang, h3, desc in seq:
        page.select_option('#langSwitch', lang)
        page.wait_for_timeout(450)
        card = page.evaluate(CARD_JS)
        tag = '[switch %s]' % lang
        check(tag + ' heading re-rendered', card and norm(card['h3']) == h3,
              card and norm(card['h3']))
        check(tag + ' description re-rendered', card and norm(card['desc']) == desc,
              card and norm(card['desc']))
        if lang != 'en' and card:
            check(tag + ' no English words left', not english_leaks(norm(card['text'])),
                  english_leaks(norm(card['text'])))
        if lang == 'ko':
            shot = os.path.join(SHOTS, 'switch-120-ko-390.png')
            idx = page.evaluate("""() => { const cards = [...document.querySelectorAll('#numberGridKr .number-card')];
              return cards.findIndex(x => { const d = x.querySelector('.number-dial');
                return d && d.textContent.trim() === '120'; }); }""")
            card_loc = page.locator('#numberGridKr .number-card').nth(idx)
            card_loc.scroll_into_view_if_needed()
            page.wait_for_timeout(250)
            card_loc.screenshot(path=shot)
    errs = app_errors(msgs)
    check('[switch] zero console errors', not errs, errs[:3])
    ctx.close()


# ---------------------------------------------------------------- log
def write_log():
    lines = []
    lines.append('K-FreePass v1.1.18 — automated verification (%s, Playwright Chromium headless)' % STAMP)
    lines.append('Command: python3 tools/verify_v118.py (static server 127.0.0.1:%d)' % PORT)
    lines.append('Coverage: the 120 Dasan Call Center card copy — new English description and meta line in')
    lines.append('          index.html, matching keys/translations in lang/ko.js, lang/ja.js and lang/zh.js and')
    lines.append('          the old keys gone; rendered heading/description/meta in EN/KO/JA/ZH at 390 and 320 px;')
    lines.append('          no English words left in the translated card (digits and 24/7 are data); tel:120 link;')
    lines.append('          live language switch EN→KO→JA→ZH→EN; deploy copy identical to the project;')
    lines.append('          sw.js v1.1.18 cache; zero console errors, no horizontal overflow.')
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
            card_checks(browser)
            switch_checks(browser)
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
