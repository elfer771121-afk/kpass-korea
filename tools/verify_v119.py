#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""v1.1.19 verification — ?lang=en|ko|ja|zh in the URL wins over the saved choice.

Checks, in headless Chromium (Playwright), serving projects/kpass-web on 127.0.0.1:8771:
  * index.html / i18n.js carry the URL-language code and sw.js is v1.1.19, in the project
    and in deploy/kpass-korea (byte-identical).
  * Fresh browser (no saved choice), first load:
      /                     -> English (unchanged default)
      /?lang=ja             -> Japanese UI, <html lang="ja">, #langSwitch = ja
      /?lang=ko             -> Korean UI
      /?lang=zh             -> Chinese UI, <html lang="zh-Hans">
      /?lang=en             -> English UI
      /?lang=JA             -> Japanese (case-insensitive)
      /?lang=fr             -> English (unknown value ignored)
      /?lang=ja&tab=survival, /?tab=survival&lang=ja -> Japanese and the survival tab open
  * Saved choice vs URL:
      saved ko + ?lang=ja   -> ja (URL wins)
      saved ja + ?lang=en   -> en (URL wins)
      saved ja + (no param) -> ja (saved choice still works)
      saved ko + ?lang=fr   -> ko (unknown value ignored, saved kept)
  * After a ?lang=ja load the choice is saved as ja, the header select shows 日本語,
    the Japanese UI is applied to title/hero/cards, no console errors and no
    horizontal overflow at 390 px.

Writes docs/verification-v119-2026-12-16.txt and docs/v119/*.png.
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
SHOTS = os.path.join(DOCS, 'v119')
STAMP = '2026-12-16'
LOG = os.path.join(DOCS, 'verification-v119-%s.txt' % STAMP)
PORT = 8771
BASE = 'http://127.0.0.1:%d/' % PORT

HERO = {
    'en': 'Show it. Say it. Get it done in Korean.',
    'ko': '보여주고, 말하고, 한국어로 해결하세요.',
    'ja': '見せて、話して、韓国語で済ませましょう。',
    'zh': '亮出来、说出来，用韩语把事情办成。',
}
EYEBROW = {
    'en': 'Korean Action Cards',
    'ko': '한국어 액션 카드',
    'ja': '韓国語アクションカード',
    'zh': '韩语行动卡片',
}
HTML_LANG = {'en': 'en', 'ko': 'ko', 'ja': 'ja', 'zh': 'zh-Hans'}

results = []
page_errors = []

PROBE_JS = """() => {
  const q = s => { const e = document.querySelector(s); return e ? e.textContent.trim() : null; };
  const sel = document.getElementById('langSwitch');
  return {
    htmlLang: document.documentElement.lang,
    switchValue: sel ? sel.value : null,
    switchLabel: sel && sel.selectedIndex >= 0 ? sel.options[sel.selectedIndex].text : null,
    eyebrow: q('#cardsHero .eyebrow'),
    hero: q('#cardsHero h1.panel-title'),
    title: document.title,
    saved: (function () { try { return localStorage.getItem('kpass.lang.v1'); } catch (e) { return null; } })(),
    activeTab: (function () {
      const t = document.querySelector('#tab-survival');
      return t ? (t.getAttribute('aria-selected') === 'true' || t.classList.contains('is-active')) : null;
    })(),
    bodyText: document.body ? document.body.innerText : '',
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


def app_errors(msgs):
    return [m for m in msgs if m[0] == 'error'
            and 'googletagmanager' not in m[1] and 'google-analytics' not in m[1]]


def open_page(browser, saved=None, query='', width=390, height=844):
    ctx = browser.new_context(viewport={'width': width, 'height': height},
                              device_scale_factor=1, locale='en-US')
    if saved:
        ctx.add_init_script("try { localStorage.setItem('kpass.lang.v1', '%s'); } catch (e) {}" % saved)
    msgs = []
    page = ctx.new_page()
    page.on('console', lambda m: msgs.append((m.type, m.text)))
    page.on('pageerror', lambda e: page_errors.append(str(e)))
    page.goto(BASE + query, wait_until='load')
    page.wait_for_timeout(700)
    page.evaluate("() => { const i = document.getElementById('kpassIntro'); if (i) i.remove(); }")
    page.wait_for_timeout(150)
    return ctx, page, msgs


def expect_ui(tag, probe, lang):
    check(tag + ' #langSwitch shows the language', probe['switchValue'] == lang,
          probe['switchValue'])
    check(tag + ' <html lang> follows the language', probe['htmlLang'] == HTML_LANG[lang],
          probe['htmlLang'])
    check(tag + ' hero heading translated', norm(probe['hero']) == HERO[lang], norm(probe['hero']))
    check(tag + ' eyebrow translated', norm(probe['eyebrow']) == EYEBROW[lang], norm(probe['eyebrow']))


# ---------------------------------------------------------------- 1. static
def static_checks():
    html_src = io.open(os.path.join(ROOT, 'index.html'), encoding='utf-8').read()
    i18n_src = io.open(os.path.join(ROOT, 'i18n.js'), encoding='utf-8').read()
    sw_src = io.open(os.path.join(ROOT, 'sw.js'), encoding='utf-8').read()

    check('index.html: URL ?lang= read before first paint',
          '/[?&]lang=([^&#]*)/.exec(window.location.search' in html_src)
    check('index.html: URL value accepted for en/ko/ja/zh',
          "langUrl === 'en' || langUrl === 'ko' || langUrl === 'ja' || langUrl === 'zh'" in html_src)
    check('i18n.js: urlLang() reader present', 'function urlLang()' in i18n_src)
    check('i18n.js: URL language passed to setLang on init',
          'if (fromUrl) setLang(fromUrl, { announce: false });' in i18n_src)
    check('i18n.js: saved choice still used without the parameter',
          "else if (saved !== 'en') setLang(saved, { announce: false });" in i18n_src)
    check("sw.js VERSION is v1.1.19", "const VERSION = 'v1.1.19';" in sw_src)
    check('sw.js cache name follows VERSION', '`kpass-${VERSION}`' in sw_src)

    for rel in ('index.html', 'i18n.js', 'sw.js'):
        a = os.path.join(ROOT, rel)
        b = os.path.join(DEPLOY, rel)
        same = os.path.exists(b) and io.open(a, 'rb').read() == io.open(b, 'rb').read()
        check('deploy/kpass-korea/%s matches the project file' % rel, same)


# ---------------------------------------------------------------- 2. fresh browser, first load
def fresh_checks(browser):
    cases = [
        ('', 'en', 'no parameter -> English default'),
        ('?lang=ja', 'ja', '?lang=ja -> Japanese'),
        ('?lang=ko', 'ko', '?lang=ko -> Korean'),
        ('?lang=zh', 'zh', '?lang=zh -> Chinese'),
        ('?lang=en', 'en', '?lang=en -> English'),
        ('?lang=JA', 'ja', '?lang=JA -> Japanese (case-insensitive)'),
        ('?lang=fr', 'en', '?lang=fr -> English (unknown value ignored)'),
        ('?lang=ja&tab=survival', 'ja', '?lang=ja&tab=survival -> Japanese + survival tab'),
        ('?tab=survival&lang=ja', 'ja', '?tab=survival&lang=ja -> Japanese + survival tab'),
    ]
    for query, lang, label in cases:
        ctx, page, msgs = open_page(browser, saved=None, query=query)
        probe = page.evaluate(PROBE_JS)
        tag = '[fresh %s]' % (query or '/')
        expect_ui(tag, probe, lang)
        if 'tab=survival' in query:
            check(tag + ' survival tab is the open panel', probe['activeTab'] is True, probe['activeTab'])
        if query == '?lang=ja':
            check(tag + ' choice saved as ja for next visit', probe['saved'] == 'ja', probe['saved'])
            check(tag + ' header select reads 日本語', norm(probe['switchLabel']) == '日本語',
                  probe['switchLabel'])
            check(tag + ' document title is Japanese',
                  re.search(r'[ぁ-んァ-ヶ]', probe['title'] or '') is not None, probe['title'])
            check(tag + ' Japanese UI text on the page (レストラン/日本語 present)',
                  'レストラン' in probe['bodyText'], 'missing レストラン')
            page.screenshot(path=os.path.join(SHOTS, 'q-lang-ja-390.png'), full_page=False)
            check(tag + ' no horizontal overflow', probe['scrollW'] <= probe['innerW'] + 1,
                  '%s > %s' % (probe['scrollW'], probe['innerW']))
        if query == '?lang=ko':
            page.screenshot(path=os.path.join(SHOTS, 'q-lang-ko-390.png'), full_page=False)
        if query == '?lang=zh':
            page.screenshot(path=os.path.join(SHOTS, 'q-lang-zh-390.png'), full_page=False)
        errs = app_errors(msgs)
        check(tag + ' zero console errors', not errs, errs[:3])
        ctx.close()


# ---------------------------------------------------------------- 3. saved choice vs URL
def saved_checks(browser):
    cases = [
        ('ko', '?lang=ja', 'ja', 'saved ko + ?lang=ja -> URL wins (ja)'),
        ('ja', '?lang=en', 'en', 'saved ja + ?lang=en -> URL wins (en)'),
        ('ja', '', 'ja', 'saved ja + no parameter -> saved ja'),
        ('ko', '?lang=fr', 'ko', 'saved ko + ?lang=fr -> unknown ignored, saved ko'),
    ]
    for saved, query, lang, label in cases:
        ctx, page, msgs = open_page(browser, saved=saved, query=query)
        probe = page.evaluate(PROBE_JS)
        tag = '[saved %s %s]' % (saved, query or '/')
        check(tag + ' ' + label, probe['switchValue'] == lang, probe['switchValue'])
        check(tag + ' <html lang> ' + HTML_LANG[lang], probe['htmlLang'] == HTML_LANG[lang], probe['htmlLang'])
        check(tag + ' hero heading ' + lang, norm(probe['hero']) == HERO[lang], norm(probe['hero']))
        errs = app_errors(msgs)
        check(tag + ' zero console errors', not errs, errs[:3])
        ctx.close()


def write_log():
    lines = []
    lines.append('K-FreePass v1.1.19 — automated verification (%s, Playwright Chromium headless)' % STAMP)
    lines.append('Command: python3 tools/verify_v119.py (static server 127.0.0.1:%d)' % PORT)
    lines.append('Coverage: ?lang=en|ko|ja|zh in the URL taking priority over the saved language on first')
    lines.append('          load — index.html paints <html lang> from the parameter, i18n.js calls setLang;')
    lines.append('          fresh browser for no-param/?lang=ja/ko/zh/en, ?lang=JA, unknown ?lang=fr, the')
    lines.append('          parameter combined with ?tab=survival both ways; saved-choice conflicts (URL')
    lines.append('          wins), saved choice without the parameter, unknown value with a saved choice;')
    lines.append('          sw.js v1.1.19; deploy copy identical; zero console errors, no overflow.')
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
            saved_checks(browser)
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
