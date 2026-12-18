#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""v1.1.22 verification — gentle $1 coffee support note in the feedback card.

Serves projects/kpass-web on 127.0.0.1:8774 and checks, in headless Chromium:
  * static: feedbackSupport block in index.html (note + button, placed after
    the feedback CTA row), config.js supportUrl, sw.js VERSION v1.1.22, and the
    ko/ja/zh dictionary entries for the new English strings;
  * runtime at 390 px: the note and ☕ button render in the Survival tab's
    Feedback & Update Requests card, the button links to the Gumroad tip page
    in a new tab (rel="noopener noreferrer"), tap target >= 44 px, it sits
    below the “Open feedback & update requests” button, and the feedback form
    still opens from that button;
  * ?lang=ko / ja / zh: note and button arrive in the chosen language;
  * supportUrl empty / non-https → both support links stay hidden;
  * 390 / 320 px layouts (light + dark) with no horizontal overflow and zero
    console / page errors.

Writes docs/verification-v122-2026-12-18.txt and docs/v122/*.png.
Exit code 0 = every check passed.
"""
import os
import socket
import subprocess
import sys
import time

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..'))
DOCS = os.path.join(ROOT, 'docs')
SHOTS = os.path.join(DOCS, 'v122')
STAMP = '2026-12-18'
LOG = os.path.join(DOCS, 'verification-v122-%s.txt' % STAMP)
PORT = 8774
BASE = 'http://127.0.0.1:%d/' % PORT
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
  const sec = document.getElementById('feedback');
  const box = document.getElementById('feedbackSupport');
  const note = box ? box.querySelector('.feedback-support-note') : null;
  const a = document.getElementById('feedbackSupportLink');
  const openBtn = sec ? sec.querySelector('[data-open-feedback]') : null;
  const ctaRow = sec ? sec.querySelector('.feedback-cta-row') : null;
  const footerLink = document.getElementById('supportLink');
  function rect(n) { if (!n) return null; const r = n.getBoundingClientRect(); return { w: r.width, h: r.height }; }
  return {
    boxFound: !!box,
    boxHidden: box ? box.hidden : null,
    noteText: note ? note.textContent.replace(/\s+/g, ' ').trim() : null,
    linkFound: !!a,
    linkHidden: a ? a.hidden : null,
    linkVisible: a ? (a.getBoundingClientRect().height > 0 && getComputedStyle(a).display !== 'none') : null,
    href: a ? a.getAttribute('href') : null,
    rel: a ? a.getAttribute('rel') : null,
    target: a ? a.getAttribute('target') : null,
    btnText: a ? a.textContent.replace(/\s+/g, ' ').trim() : null,
    btnBox: rect(a),
    noteBox: rect(note),
    afterCta: !!(box && ctaRow && (ctaRow.compareDocumentPosition(box) & Node.DOCUMENT_POSITION_FOLLOWING)),
    aboveOpenBtn: !!(a && openBtn && (a.getBoundingClientRect().top > openBtn.getBoundingClientRect().top)),
    feedbackOpen: !!sec && !sec.hidden && getComputedStyle(sec).display !== 'none',
    footerHidden: footerLink ? footerLink.hidden : null,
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


def read(*parts):
    with open(os.path.join(ROOT, *parts), encoding='utf-8') as fh:
        return fh.read()


def main():
    html = read('index.html')
    cfg = read('config.js')
    sw = read('sw.js')

    # ---------- static ----------
    check('index.html has the feedbackSupport block', 'id="feedbackSupport"' in html)
    check('index.html has the feedbackSupportLink anchor', 'id="feedbackSupportLink"' in html)
    check('index.html carries the English note copy', NOTE_EN in html)
    check('index.html carries the English button label', ('<span>%s</span>' % BTN_EN) in html)
    check('support block sits below the feedback CTA row in the source',
          html.index('class="feedback-cta-row"') < html.index('id="feedbackSupport"') <
          html.find('class="micro-note"', html.index('id="feedbackSupport"')))
    check('config.js supportUrl is the Gumroad coffee page',
          ('supportUrl: "%s"' % SUPPORT_URL) in cfg)
    check('sw.js VERSION is v1.1.22', "const VERSION = 'v1.1.22';" in sw)
    check('support link anchor uses target=_blank + noopener noreferrer',
          'id="feedbackSupportLink" href="#" target="_blank" rel="noopener noreferrer" hidden' in html)

    for lang, table in expect.items():
        src = read('lang', '%s.js' % lang)
        check('%s.js translates the coffee note' % lang, table['note'] in src)
        check('%s.js translates the coffee button' % lang, ('"%s": "%s"' % (BTN_EN, table['btn'])) in src)

    # ---------- runtime ----------
    os.makedirs(SHOTS, exist_ok=True)
    server = subprocess.Popen([sys.executable, '-m', 'http.server', str(PORT), '--bind', '127.0.0.1'],
                              cwd=ROOT, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    if not wait_port(PORT):
        print('FAIL static server did not start')
        return 1

    from playwright.sync_api import sync_playwright

    try:
        with sync_playwright() as pw:
            browser = pw.chromium.launch(args=['--no-sandbox'])

            def open_page(query='', width=390, height=844, dark=False, block_config=False):
                ctx = browser.new_context(viewport={'width': width, 'height': height},
                                          device_scale_factor=2, locale='en-US')
                if dark:
                    ctx.add_init_script("try { localStorage.setItem('kpass.theme.v1', 'dark'); } catch (e) {}")
                msgs = []
                page = ctx.new_page()
                page.on('console', lambda m: msgs.append((m.type, m.text)))
                page.on('pageerror', lambda e: page_errors.append(str(e)))
                if block_config:
                    def handle(route):
                        route.fulfill(status=200, content_type='application/javascript',
                                      body='window.KPASS_CONFIG = { supportUrl: "%s" };' % query)
                    page.route('**/config.js', handle)
                    page.goto(BASE, wait_until='domcontentloaded')
                else:
                    page.goto(BASE + query, wait_until='domcontentloaded')
                page.wait_for_function('!document.getElementById("kpassIntro")', timeout=8000)
                page.wait_for_timeout(400)
                # instant scrolling so screenshots are never taken mid smooth-scroll
                page.add_style_tag(content='html { scroll-behavior: auto !important; }')
                return ctx, page, msgs

            # English at 390 px — Survival tab (feedback card lives there)
            ctx, page, msgs = open_page('?tab=survival')
            d = page.evaluate(PROBE_JS)
            check('feedback card is visible in the survival tab', d['feedbackOpen'], d)
            check('coffee support box exists and is shown', d['boxFound'] and not d['boxHidden'])
            check('coffee note text is the English copy', (d['noteText'] or '') == NOTE_EN, d['noteText'])
            check('coffee button is rendered', d['linkFound'] and not d['linkHidden'] and d['linkVisible'])
            check('coffee button href is the Gumroad coffee page', d['href'] == SUPPORT_URL, d['href'])
            check('coffee button opens in a new tab', d['target'] == '_blank', d['target'])
            check('coffee button rel is noopener noreferrer', d['rel'] == 'noopener noreferrer', d['rel'])
            check('coffee button text reads "☕ Buy Koko a $1 coffee"',
                  (d['btnText'] or '') == ('☕ ' + BTN_EN), d['btnText'])
            check('coffee button tap target is at least 44 px tall',
                  d['btnBox'] and d['btnBox']['h'] >= 44, d['btnBox'])
            check('coffee block comes right after the feedback CTA row', d['afterCta'])
            check('coffee button sits below (not above) the Open feedback button', d['aboveOpenBtn'])
            check('footer support pill stays in place and visible', d['footerHidden'] is False)
            check('no horizontal overflow at 390 px', d['scrollW'] <= d['innerW'],
                  '%s > %s' % (d['scrollW'], d['innerW']))
            check('no console errors on load',
                  not [m for m in msgs if m[0] == 'error' and 'googletagmanager' not in m[1]
                       and 'google-analytics' not in m[1]], [m for m in msgs if m[0] == 'error'][:3])
            check('no uncaught page errors', not page_errors, page_errors[:2])

            # the feedback modal still opens from the Open button next to it
            page.locator('#feedback [data-open-feedback]').first.click()
            page.wait_for_timeout(350)
            modal_open = page.evaluate("() => { const m = document.getElementById('feedbackModal'); return !!m && !m.hidden; }")
            check('Open feedback & update requests still opens the form', modal_open)
            page.keyboard.press('Escape')
            page.wait_for_timeout(250)

            # screenshot: coffee block in the Survival tab (mobile)
            page.locator('#feedbackSupport').evaluate("n => n.scrollIntoView({block: 'center'})")
            page.wait_for_timeout(350)
            page.screenshot(path=os.path.join(SHOTS, 'mobile-feedback-card-en.png'))
            page.locator('#feedbackSupport').screenshot(
                path=os.path.join(SHOTS, 'mobile-coffee-support-element-en.png'))
            page.locator('#feedback').screenshot(
                path=os.path.join(SHOTS, 'mobile-feedback-section-en.png'))
            ctx.close()

            # ---------- languages ----------
            for lang, table in expect.items():
                ctx, page, msgs = open_page('?tab=survival&lang=%s' % lang)
                d = page.evaluate(PROBE_JS)
                check('[%s] coffee note is translated' % lang, (d['noteText'] or '') == table['note'], d['noteText'])
                check('[%s] coffee button is translated' % lang,
                      (d['btnText'] or '') == ('☕ ' + table['btn']), d['btnText'])
                check('[%s] html lang follows the choice' % lang, d['htmlLang'].startswith(lang), d['htmlLang'])
                check('[%s] no horizontal overflow at 390 px' % lang, d['scrollW'] <= d['innerW'],
                      '%s > %s' % (d['scrollW'], d['innerW']))
                page.locator('#feedbackSupport').evaluate("n => n.scrollIntoView({block: 'center'})")
                page.wait_for_timeout(350)
                page.screenshot(path=os.path.join(SHOTS, 'mobile-feedback-card-%s.png' % lang))
                page.locator('#feedbackSupport').screenshot(
                    path=os.path.join(SHOTS, 'mobile-coffee-support-element-%s.png' % lang))
                ctx.close()

            # ---------- dark theme ----------
            ctx, page, msgs = open_page('?tab=survival', dark=True)
            page.locator('#feedbackSupport').evaluate("n => n.scrollIntoView({block: 'center'})")
            page.wait_for_timeout(350)
            page.screenshot(path=os.path.join(SHOTS, 'mobile-feedback-card-en-dark.png'))
            page.locator('#feedbackSupport').screenshot(
                path=os.path.join(SHOTS, 'mobile-coffee-support-element-en-dark.png'))
            ctx.close()

            # ---------- desktop ----------
            ctx, page, msgs = open_page('?tab=survival', width=1280, height=900)
            d = page.evaluate(PROBE_JS)
            check('no horizontal overflow at 1280 px', d['scrollW'] <= d['innerW'],
                  '%s > %s' % (d['scrollW'], d['innerW']))
            page.locator('#feedbackSupport').evaluate("n => n.scrollIntoView({block: 'center'})")
            page.wait_for_timeout(350)
            page.screenshot(path=os.path.join(SHOTS, 'desktop-feedback-card-en.png'))
            page.locator('#feedbackSupport').screenshot(
                path=os.path.join(SHOTS, 'desktop-coffee-support-element-en.png'))
            ctx.close()

            # ---------- narrow screen ----------
            ctx, page, msgs = open_page('?tab=survival', width=320, height=720)
            d = page.evaluate(PROBE_JS)
            check('no horizontal overflow at 320 px', d['scrollW'] <= d['innerW'],
                  '%s > %s' % (d['scrollW'], d['innerW']))
            check('coffee button still renders at 320 px',
                  d['linkFound'] and not d['linkHidden'] and d['linkVisible'], d)
            check('coffee button stays >= 44 px tall at 320 px',
                  d['btnBox'] and d['btnBox']['h'] >= 44, d['btnBox'])
            page.locator('#feedbackSupport').evaluate("n => n.scrollIntoView({block: 'center'})")
            page.wait_for_timeout(350)
            page.screenshot(path=os.path.join(SHOTS, 'mobile-feedback-card-en-320.png'))
            ctx.close()

            # ---------- guard: empty / invalid supportUrl hides both links ----------
            for bad in ('', 'http://insecure.example/coffee', 'javascript:alert(1)'):
                ctx, page, msgs = open_page(bad, block_config=True)
                d = page.evaluate(PROBE_JS)
                check('supportUrl %r hides the feedback coffee button' % bad, d['linkHidden'] is True, d['linkHidden'])
                check('supportUrl %r hides the footer support pill' % bad, d['footerHidden'] is True, d['footerHidden'])
                ctx.close()

            browser.close()
    finally:
        server.terminate()

    failed = [r for r in results if not r[0]]
    with open(LOG, 'w', encoding='utf-8') as fh:
        fh.write('K-FreePass v1.1.22 — $1 coffee support note in the feedback card — automated verification\n')
        fh.write('(%s, Playwright Chromium headless; static server 127.0.0.1:%d)\n' % (STAMP, PORT))
        fh.write('Coverage: feedbackSupport block (note + ☕ button) under the feedback CTA row,\n'
                 '          Gumroad href / target=_blank / rel=noopener noreferrer, 44 px tap target,\n'
                 '          feedback modal still opens, ko/ja/zh translations, dark theme, 390/320/1280 px\n'
                 '          layouts, footer pill unchanged, supportUrl guard (empty / http / javascript),\n'
                 '          zero console errors.\n\n')
        for ok, name, detail in results:
            fh.write(('PASS ' if ok else 'FAIL ') + name + ((' | ' + str(detail)) if detail and not ok else '') + '\n')
        fh.write('\n%d checks, %d failed\n' % (len(results), len(failed)))
    print('\n%d checks, %d failed -> %s' % (len(results), len(failed), LOG))
    return 0 if not failed else 1


if __name__ == '__main__':
    sys.exit(main())
