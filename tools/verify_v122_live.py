#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""v1.1.22 LIVE verification — $1 coffee support note in the feedback card on GitHub Pages.

Checks, against https://elfer771121-afk.github.io/kpass-korea/ (cache-busted
requests, so a CDN copy cannot pass for the deployed file):
  * every deployed file answers HTTP 200, live sw.js reports v1.1.22, the live
    index.html carries the feedbackSupport block + English note/button copy and
    the Gumroad href wiring, live config.js carries supportUrl, live lang/ko|ja|zh.js
    carry the new translations, live styles.css carries the coffee styles;
  * in live headless Chromium with a fresh profile:
      - the Survival tab's Feedback & Update Requests card shows the warm note
        and the "☕ Buy Koko a $1 coffee" button under the feedback button;
      - the button links to https://elferspark.gumroad.com/coffee in a new tab
        with rel="noopener noreferrer" and a >= 44 px tap target;
      - ?lang=ko|ja|zh render the translated note and button;
      - zero console errors, no horizontal overflow at 390 px, live service
        worker cache is kpass-v1.1.22.

Writes docs/verification-v122-live-2026-12-18.txt and live screenshots to
../kpass-web-screens/v122/ (kept out of the app folder so the preview
mini-app's 80-file quota keeps the app shell files).
Exit code 0 = every check passed.
"""
import io
import os
import sys
import time
import urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..'))
DOCS = os.path.join(ROOT, 'docs')
SHOTS = os.path.abspath(os.path.join(ROOT, '..', 'kpass-web-screens', 'v122'))
STAMP = '2026-12-18'
LOG = os.path.join(DOCS, 'verification-v122-live-%s.txt' % STAMP)
BASE = 'https://elfer771121-afk.github.io/kpass-korea/'
SUPPORT_URL = 'https://elferspark.gumroad.com/coffee'

NOTE_EN = ('If K-FreePass helped your trip or you’d like to request a new feature, '
           'consider buying Koko a $1 coffee ☕ — every tiny tip keeps updates coming!')
BTN_EN = 'Buy Koko a $1 coffee'

expect = {
    'ko': {
        'note': '앱이 도움이 되셨거나 새 기능을 요청하신다면, 코코(Koko)에게 $1 커피 한 잔만 보태 주세요 ☕ (작은 응원이 다음 업데이트를 이어가는 힘이 돼요!)',
        'btn': '$1 커피 후원하기',
    },
    'ja': {
        'note': '旅のお役に立てたり新機能のリクエストがあるときは、Kokoに$1のコーヒーを1杯おごってもらえると嬉しいです ☕（小さな応援がアップデートの力になります！）',
        'btn': 'Kokoに$1コーヒーをおごる',
    },
    'zh': {
        'note': '如果 K-FreePass 帮到了您，或想许愿新功能，欢迎请 Koko 喝一杯 $1 咖啡 ☕——每一份小心意都是持续更新的动力！',
        'btn': '请 Koko 喝 $1 咖啡',
    },
}

PROBE_JS = r"""() => {
  const box = document.getElementById('feedbackSupport');
  const note = box ? box.querySelector('.feedback-support-note') : null;
  const a = document.getElementById('feedbackSupportLink');
  const sec = document.getElementById('feedback');
  const openBtn = sec ? sec.querySelector('[data-open-feedback]') : null;
  return {
    boxFound: !!box,
    boxHidden: box ? box.hidden : null,
    noteText: note ? note.textContent.replace(/\s+/g, ' ').trim() : null,
    linkFound: !!a,
    linkHidden: a ? a.hidden : null,
    linkVisible: a ? (a.getBoundingClientRect().height > 0 && getComputedStyle(a).display !== 'none') : null,
    btnHeight: a ? a.getBoundingClientRect().height : null,
    href: a ? a.getAttribute('href') : null,
    rel: a ? a.getAttribute('rel') : null,
    target: a ? a.getAttribute('target') : null,
    btnText: a ? a.textContent.replace(/\s+/g, ' ').trim() : null,
    aboveOpenBtn: !!(a && openBtn && a.getBoundingClientRect().top > openBtn.getBoundingClientRect().top),
    feedbackOpen: !!sec && !sec.hidden && getComputedStyle(sec).display !== 'none',
    footerHidden: (document.getElementById('supportLink') || {}).hidden,
    scrollW: document.documentElement.scrollWidth,
    innerW: window.innerWidth,
    htmlLang: document.documentElement.lang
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
                                               'User-Agent': 'kpass-verify/1.1.22-live'})
    with urllib.request.urlopen(req, timeout=30) as r:
        return r.status, r.read().decode('utf-8', 'replace')


def open_live(browser, query='', width=390, height=844):
    ctx = browser.new_context(viewport={'width': width, 'height': height},
                              device_scale_factor=2, locale='en-US')
    msgs = []
    page = ctx.new_page()
    page.on('console', lambda m: msgs.append((m.type, m.text)))
    page.on('pageerror', lambda e: page_errors.append(str(e)))
    page.goto(BASE + query, wait_until='domcontentloaded')
    page.wait_for_function('!document.getElementById("kpassIntro")', timeout=15000)
    page.wait_for_timeout(500)
    page.add_style_tag(content='html { scroll-behavior: auto !important; }')
    return ctx, page, msgs


def show_survival(page):
    page.evaluate("""() => {
        document.querySelectorAll('.panel').forEach(p => p.hidden = p.id !== 'panel-survival');
        const tab = document.getElementById('tab-survival');
        if (tab) tab.click();
    }""")
    page.wait_for_timeout(300)


def shot_block(page, name):
    page.locator('#feedbackSupport').evaluate("n => n.scrollIntoView({block: 'center'})")
    page.wait_for_timeout(400)
    page.screenshot(path=os.path.join(SHOTS, name + '-390.png'))
    page.locator('#feedbackSupport').screenshot(path=os.path.join(SHOTS, name + '-element.png'))


def main():
    os.makedirs(SHOTS, exist_ok=True)

    # ---------- 1. HTTP + live files ----------
    bodies = {}
    for path in ('', 'index.html', 'sw.js', 'config.js', 'app.js', 'styles.css',
                 'lang/ko.js', 'lang/ja.js', 'lang/zh.js', 'README.md',
                 'docs/verification-v122-2026-12-18.txt'):
        try:
            status, body = fetch(path)
        except Exception as exc:  # noqa: BLE001 - report the failure text
            check('live %s answers HTTP 200' % (path or '/'), False, repr(exc))
            continue
        bodies[path] = body
        check('live %s answers HTTP 200' % (path or '/'), status == 200, status)

    html = bodies.get('index.html') or bodies.get('', '')
    sw = bodies.get('sw.js', '')
    cfg = bodies.get('config.js', '')
    css = bodies.get('styles.css', '')
    readme = bodies.get('README.md', '')

    check('live sw.js reports v1.1.22', "const VERSION = 'v1.1.22';" in sw)
    check('live index.html has the feedbackSupport block', 'id="feedbackSupport"' in html)
    check('live index.html has the feedbackSupportLink anchor', 'id="feedbackSupportLink"' in html)
    check('live index.html carries the English coffee note', NOTE_EN in html)
    check('live index.html carries the English coffee button label', ('<span>%s</span>' % BTN_EN) in html)
    check('live config.js carries the Gumroad supportUrl',
          ('supportUrl: "%s"' % SUPPORT_URL) in cfg)
    check('live styles.css carries the coffee styles', '.feedback-support-btn' in css)
    check('live README describes the v1.1.22 coffee note', 'v1.1.22' in readme and 'feedbackSupportLink' in readme)
    for lang, table in expect.items():
        src = bodies.get('lang/%s.js' % lang, '')
        check('live lang/%s.js translates the coffee note' % lang, table['note'] in src)
        check('live lang/%s.js translates the coffee button' % lang,
              ('"%s": "%s"' % (BTN_EN, table['btn'])) in src)

    # ---------- 2. rendered ----------
    from playwright.sync_api import sync_playwright
    with sync_playwright() as pw:
        browser = pw.chromium.launch()

        ctx, page, msgs = open_live(browser, '?tab=survival')
        tag = '[live /]'
        data = page.evaluate(PROBE_JS)
        check(tag + ' feedback card is visible in the survival tab', data['feedbackOpen'], data)
        check(tag + ' coffee support box is shown', data['boxFound'] and not data['boxHidden'])
        check(tag + ' coffee note is the English copy', (data['noteText'] or '') == NOTE_EN, data['noteText'])
        check(tag + ' coffee button is rendered',
              data['linkFound'] and not data['linkHidden'] and data['linkVisible'], data)
        check(tag + ' coffee button href is the Gumroad coffee page',
              data['href'] == SUPPORT_URL, data['href'])
        check(tag + ' coffee button target is _blank', data['target'] == '_blank', data['target'])
        check(tag + ' coffee button rel is noopener noreferrer',
              data['rel'] == 'noopener noreferrer', data['rel'])
        check(tag + ' coffee button text reads "☕ Buy Koko a $1 coffee"',
              (data['btnText'] or '') == ('☕ ' + BTN_EN), data['btnText'])
        check(tag + ' coffee button tap target is >= 44 px tall',
              data['btnHeight'] and data['btnHeight'] >= 44, data['btnHeight'])
        check(tag + ' coffee button sits below the Open feedback button', data['aboveOpenBtn'])
        check(tag + ' footer support pill stays visible', data['footerHidden'] is False)
        check(tag + ' no horizontal overflow at 390 px', data['scrollW'] <= data['innerW'] + 1,
              '%s > %s' % (data['scrollW'], data['innerW']))
        errs = app_errors(msgs)
        check(tag + ' zero console errors', not errs, errs[:3])

        shot_block(page, 'live-feedback-card-en')

        page.locator('#feedback [data-open-feedback]').first.click()
        page.wait_for_timeout(400)
        modal_open = page.evaluate(
            "() => { const m = document.getElementById('feedbackModal'); return !!m && !m.hidden; }")
        check(tag + ' Open feedback & update requests still opens the form', modal_open)
        page.keyboard.press('Escape')
        page.wait_for_timeout(300)

        page.wait_for_timeout(800)  # let the service worker install/activate
        caches = page.evaluate("async () => { try { return await caches.keys(); } catch (e) { return []; } }")
        check(tag + ' live service worker cache is kpass-v1.1.22', 'kpass-v1.1.22' in caches, caches)
        ctx.close()

        # ---------- ?lang=ko|ja|zh ----------
        for lang, table in expect.items():
            ctx, page, msgs = open_live(browser, '?tab=survival&lang=%s' % lang)
            tag = '[live ?lang=%s]' % lang
            d = page.evaluate(PROBE_JS)
            check(tag + ' coffee note is translated', (d['noteText'] or '') == table['note'], d['noteText'])
            check(tag + ' coffee button is translated',
                  (d['btnText'] or '') == ('☕ ' + table['btn']), d['btnText'])
            check(tag + ' html lang follows the choice', d['htmlLang'].startswith(lang), d['htmlLang'])
            check(tag + ' no horizontal overflow', d['scrollW'] <= d['innerW'] + 1,
                  '%s > %s' % (d['scrollW'], d['innerW']))
            errs = app_errors(msgs)
            check(tag + ' zero console errors', not errs, errs[:3])
            shot_block(page, 'live-feedback-card-%s' % lang)
            ctx.close()

        browser.close()

    # ---------- log ----------
    lines = []
    lines.append('K-FreePass v1.1.22 — LIVE verification of the $1 coffee support note in the feedback card')
    lines.append('(%s, %s, Playwright Chromium headless, fresh profile per page)' % (BASE, STAMP))
    lines.append('Command: python3 tools/verify_v122_live.py')
    lines.append('Coverage: cache-busted HTTP fetch of the live shell, config, lang files and QA log;')
    lines.append('          live sw.js v1.1.22 + service-worker cache; Survival tab feedback card shows')
    lines.append('          the warm note + "☕ Buy Koko a $1 coffee" button linked to the Gumroad coffee')
    lines.append('          page (new tab, noopener noreferrer, >= 44 px); feedback modal still opens;')
    lines.append('          ?lang=ko|ja|zh translated note and button; 390 px layout; zero console errors.')
    lines.append('Screenshots: projects/kpass-web-screens/v122/live-feedback-card-*.png')
    lines.append('')
    fails = sum(1 for ok, _, _ in results if not ok)
    for ok, name, detail in results:
        lines.append(('PASS ' if ok else 'FAIL ') + name + ((' | ' + str(detail)) if detail and not ok else ''))
    lines.append('')
    lines.append('%d checks, %d failed' % (len(results), fails))
    if page_errors:
        lines.append('')
        lines.append('Uncaught page errors: %d' % len(page_errors))
        for e in page_errors[:10]:
            lines.append('  ' + e)
    io.open(LOG, 'w', encoding='utf-8').write('\n'.join(lines) + '\n')
    print('log:', LOG)
    print('%d checks, %d failed' % (len(results), fails))
    return 0 if not fails and not page_errors else 1


if __name__ == '__main__':
    sys.exit(main())
