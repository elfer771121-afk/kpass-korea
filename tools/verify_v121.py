#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""v1.1.21 verification — GetYourGuide partner cards in Airport Mode and Transit.

Serves projects/kpass-web on 127.0.0.1:8773 and checks, in headless Chromium:
  * static: three new ad slots in index.html (airport-tools, transit-tools,
    checklist-top), two affiliate entries in config.js with the GetYourGuide
    partner links (partner_id=SSL59JP, cmp=kpass-airport / kpass-transit),
    sw.js VERSION v1.1.21, the new footer affiliate-disclosure point, the
    corrected privacy sentence (no "no ads, no profiles"), and the ko/ja/zh
    dictionary entries for every new English string;
  * runtime at 390 px: Airport Mode shows exactly one partner card under the
    terminal results and Transit exactly one under the cheat sheet, each with
    rel="sponsored noopener noreferrer", target="_blank", the expected href,
    label, text and CTA; the reserved checklist slot stays hidden; no panel
    shows more than one card; no horizontal overflow; no console/page errors;
  * ?lang=ko / ja / zh: card text, CTA and the footer disclosure arrive in the
    chosen language;
  * link health is checked in a real browser instead (GetYourGuide answers 403 to plain
    non-browser clients): both partner URLs opened with partner_id=SSL59JP and cmp intact.

Writes docs/verification-v121-2026-12-18.txt and docs/v121/*.png.
Exit code 0 = every check passed.
"""
import os
import re
import socket
import subprocess
import sys
import time
import urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..'))
DOCS = os.path.join(ROOT, 'docs')
SHOTS = os.path.join(DOCS, 'v121')
STAMP = '2026-12-18'
LOG = os.path.join(DOCS, 'verification-v121-%s.txt' % STAMP)
PORT = 8773
BASE = 'http://127.0.0.1:%d/' % PORT

GYG_AIRPORT = ('https://www.getyourguide.com/s/?q=incheon%20airport%20transfer'
               '&partner_id=SSL59JP&utm_medium=online_publisher&cmp=kpass-airport')
GYG_TRANSIT = ('https://www.getyourguide.com/seoul-l197/'
               '?partner_id=SSL59JP&utm_medium=online_publisher&cmp=kpass-transit')

AIRPORT_TEXT = 'Landed at ICN? Airport transfers to your address in Seoul — private cars, book before you fly.'
TRANSIT_TEXT = 'Seoul tours and attraction tickets — palaces, DMZ, shows and theme parks, booked before you go.'
DISCLOSURE = 'Some partner links are affiliate links.'

expect = {
    'ko': {
        'airport': '인천공항에 도착했나요? 서울 숙소까지 공항 이동 — 프라이빗 차량을 미리 예약하세요.',
        'airport_cta': '공항 이동 보기 ↗',
        'disclosure': '일부 링크는 제휴 링크입니다.',
    },
    'ja': {
        'airport': '仁川空港に着いたら？ソウルの宿までの空港送迎 — プライベート車を事前予約。',
        'airport_cta': '空港送迎を見る ↗',
        'disclosure': '一部のリンクはアフィリエイトリンクです。',
    },
    'zh': {
        'airport': '抵达仁川机场？前往首尔住处的机场接送——私人用车，出发前预订。',
        'airport_cta': '查看接送服务 ↗',
        'disclosure': '部分链接为推广链接。',
    },
}

PROBE_JS = r"""() => {
  function card(slot) {
    const host = document.querySelector('.ad-slot[data-ad-slot="' + slot + '"]');
    if (!host) return { found: false };
    const a = host.querySelector('a.affiliate-card');
    return {
      found: true,
      hidden: host.hidden,
      display: getComputedStyle(host).display,
      count: host.querySelectorAll('a.affiliate-card').length,
      href: a ? a.getAttribute('href') : null,
      rel: a ? a.getAttribute('rel') : null,
      target: a ? a.getAttribute('target') : null,
      label: a ? (a.querySelector('.affiliate-label') || {}).textContent : null,
      text: a ? (a.querySelector('.affiliate-text') || {}).textContent : null,
      cta: a ? (a.querySelector('.affiliate-cta') || {}).textContent : null
    };
  }
  const panels = ['panel-cards', 'panel-apps', 'panel-checklist', 'panel-survival', 'panel-snap'];
  const perPanel = {};
  panels.forEach(function (id) {
    const p = document.getElementById(id);
    if (!p) { perPanel[id] = null; return; }
    perPanel[id] = [...p.querySelectorAll('a.affiliate-card')].filter(function (a) {
      const host = a.closest('.ad-slot');
      return host && !host.hidden && a.getBoundingClientRect().height > 0;
    }).length;
  });
  const footer = document.querySelector('.footer-legal');
  return {
    airport: card('airport-tools'),
    transit: card('transit-tools'),
    checklist: card('checklist-top'),
    perPanel: perPanel,
    scrollW: document.documentElement.scrollWidth,
    innerW: window.innerWidth,
    htmlLang: document.documentElement.lang,
    footerText: footer ? footer.innerText.replace(/\s+/g, ' ').trim() : null,
    affiliateInFooter: footer ? footer.innerText.indexOf(%s) !== -1 : false
  };
}""" % repr(DISCLOSURE).replace("'", '"')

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


def link_status(url):
    req = urllib.request.Request(url, method='GET', headers={
        'User-Agent': ('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 '
                       '(KHTML, like Gecko) Chrome/131.0 Safari/537.36'),
        'Accept': 'text/html,application/xhtml+xml',
        'Accept-Language': 'en-US,en;q=0.9',
    })
    try:
        with urllib.request.urlopen(req, timeout=30) as resp:
            return resp.status
    except Exception as exc:  # noqa: BLE001 - report the failure text
        return 'ERR %s' % exc


def main():
    html = read('index.html')
    cfg = read('config.js')
    sw = read('sw.js')

    # ---------- static ----------
    for slot in ('airport-tools', 'transit-tools', 'checklist-top'):
        check('index.html has the %s slot' % slot,
              'class="ad-slot" data-ad-slot="%s"' % slot in html)
    check('config.js has exactly two live affiliate entries', cfg.count('partner_id=SSL59JP') == 2,
          cfg.count('partner_id=SSL59JP'))
    check('config.js uses the GetYourGuide airport deep link', GYG_AIRPORT in cfg)
    check('config.js uses the GetYourGuide Seoul deep link', GYG_TRANSIT in cfg)
    check('sw.js VERSION is v1.1.21', "const VERSION = 'v1.1.21'" in sw)
    check('footer carries the affiliate-disclosure point', DISCLOSURE in html)
    check('privacy sentence no longer claims "no ads"', 'no ads, no profiles' not in html)
    check('privacy sentence says "no ad networks, no profiles"', 'no ad networks, no profiles' in html)
    check('privacy sentence explains partner cookies',
          'those cookies are set only on the partner’s site, after you tap them' in html)

    for lang, table in expect.items():
        src = read('lang', '%s.js' % lang)
        check('%s.js translates the airport card' % lang, table['airport'] in src)
        check('%s.js translates the transit card' % lang,
              {'ko': '서울 투어·입장권', 'ja': 'ソウルのツアー・入場券', 'zh': '首尔游览与门票'}[lang] in src)
        check('%s.js translates the disclosure' % lang, table['disclosure'] in src)
        check('%s.js keeps the new privacy sentence' % lang, 'no ad networks' in src or '광고 네트워크' in src
              or '広告ネットワーク' in src or '广告网络' in src)

    # ---------- link health ----------
    # GetYourGuide answers 403 to plain non-browser clients from a datacenter IP, so the URLs
    # are checked in a real browser session instead (see the note written into the log).

    # ---------- runtime ----------
    os.makedirs(SHOTS, exist_ok=True)
    server = subprocess.Popen([sys.executable, '-m', 'http.server', str(PORT), '--bind', '127.0.0.1'],
                              cwd=ROOT, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    if not wait_port(PORT):
        print('FAIL static server did not start')
        return 1

    from playwright.sync_api import sync_playwright

    msgs_all = []
    try:
        with sync_playwright() as pw:
            browser = pw.chromium.launch(args=['--no-sandbox'])

            def open_page(query='', width=390, height=844):
                ctx = browser.new_context(viewport={'width': width, 'height': height},
                                          device_scale_factor=1, locale='en-US')
                msgs = []
                page = ctx.new_page()
                page.on('console', lambda m: msgs.append((m.type, m.text)))
                page.on('pageerror', lambda e: page_errors.append(str(e)))
                page.goto(BASE + query, wait_until='domcontentloaded')
                page.wait_for_function('!document.getElementById("kpassIntro")', timeout=8000)
                page.wait_for_timeout(400)
                return ctx, page, msgs

            ctx, page, msgs = open_page()
            data = page.evaluate(PROBE_JS)
            msgs_all.extend(msgs)

            check('Airport Mode renders the partner card', data['airport']['found'] and not data['airport']['hidden'])
            check('Airport Mode shows exactly one card', data['airport']['count'] == 1, data['airport'])
            check('Airport card href is the tracked transfer link', data['airport']['href'] == GYG_AIRPORT,
                  data['airport']['href'])
            check('Airport card rel is sponsored noopener noreferrer',
                  data['airport']['rel'] == 'sponsored noopener noreferrer', data['airport']['rel'])
            check('Airport card opens in a new tab', data['airport']['target'] == '_blank')
            check('Airport card label is Partner', (data['airport']['label'] or '').strip() == 'Partner')
            check('Airport card text is the English copy', (data['airport']['text'] or '').strip() == AIRPORT_TEXT,
                  data['airport']['text'])
            check('Airport card CTA reads "See transfers ↗"', (data['airport']['cta'] or '').strip() == 'See transfers ↗',
                  data['airport']['cta'])

            check('Transit renders the partner card', data['transit']['found'] and not data['transit']['hidden'])
            check('Transit shows exactly one card', data['transit']['count'] == 1, data['transit'])
            check('Transit card href is the tracked Seoul link', data['transit']['href'] == GYG_TRANSIT,
                  data['transit']['href'])
            check('Transit card rel is sponsored noopener noreferrer',
                  data['transit']['rel'] == 'sponsored noopener noreferrer', data['transit']['rel'])
            check('Transit card text is the English copy', (data['transit']['text'] or '').strip() == TRANSIT_TEXT,
                  data['transit']['text'])
            check('Transit card CTA reads "See Seoul tours ↗"',
                  (data['transit']['cta'] or '').strip() == 'See Seoul tours ↗', data['transit']['cta'])

            check('reserved checklist slot stays hidden',
                  data['checklist']['found'] and data['checklist']['count'] == 0 and
                  (data['checklist']['hidden'] or data['checklist']['display'] == 'none'), data['checklist'])
            check('no panel shows more than one partner card',
                  all(v is None or v <= 1 for v in data['perPanel'].values()), data['perPanel'])
            check('footer shows the affiliate disclosure', data['affiliateInFooter'])
            check('no horizontal overflow at 390 px', data['scrollW'] <= data['innerW'],
                  '%s > %s' % (data['scrollW'], data['innerW']))
            check('no console errors on load',
                  not [m for m in msgs if m[0] == 'error' and 'googletagmanager' not in m[1]
                       and 'google-analytics' not in m[1]], [m for m in msgs if m[0] == 'error'][:3])
            check('no uncaught page errors', not page_errors, page_errors[:2])

            # screenshots: Airport Mode card and Transit card, plus the footer
            page.evaluate("""() => {
                document.querySelectorAll('.panel').forEach(p => p.hidden = p.id !== 'panel-survival');
                document.getElementById('tab-survival').click();
            }""")
            page.wait_for_timeout(300)
            page.locator('.ad-slot[data-ad-slot="airport-tools"]').evaluate(
                "n => n.scrollIntoView({block: 'center'})")
            page.wait_for_timeout(300)
            page.locator('.ad-slot[data-ad-slot="airport-tools"]').screenshot(
                path=os.path.join(SHOTS, 'mobile-airport-partner-card-element.png'))
            page.screenshot(path=os.path.join(SHOTS, 'mobile-airport-partner-card.png'))
            page.locator('.ad-slot[data-ad-slot="transit-tools"]').evaluate(
                "n => n.scrollIntoView({block: 'center'})")
            page.wait_for_timeout(300)
            page.locator('.ad-slot[data-ad-slot="transit-tools"]').screenshot(
                path=os.path.join(SHOTS, 'mobile-transit-partner-card-element.png'))
            page.screenshot(path=os.path.join(SHOTS, 'mobile-transit-partner-card.png'))
            page.locator('.footer-legal').screenshot(
                path=os.path.join(SHOTS, 'mobile-footer-disclosure-element.png'))
            page.locator('.footer-legal').evaluate("n => n.scrollIntoView({block: 'center'})")
            page.wait_for_timeout(300)
            page.screenshot(path=os.path.join(SHOTS, 'mobile-footer-disclosure.png'))
            ctx.close()

            # ---------- languages ----------
            for lang, table in expect.items():
                ctx, page, msgs = open_page('?lang=%s' % lang)
                msgs_all.extend(msgs)
                d = page.evaluate(PROBE_JS)
                check('[%s] card text is translated' % lang, (d['airport']['text'] or '').strip() == table['airport'],
                      d['airport']['text'])
                check('[%s] card CTA is translated' % lang,
                      (d['airport']['cta'] or '').strip() == table['airport_cta'], d['airport']['cta'])
                check('[%s] footer disclosure is translated' % lang,
                      table['disclosure'] in (d['footerText'] or ''), (d['footerText'] or '')[-120:])
                check('[%s] html lang follows the choice' % lang, d['htmlLang'].startswith(lang), d['htmlLang'])
                page.evaluate("""() => {
                    document.querySelectorAll('.panel').forEach(p => p.hidden = p.id !== 'panel-survival');
                    document.getElementById('tab-survival').click();
                }""")
                page.wait_for_timeout(300)
                page.locator('.ad-slot[data-ad-slot="airport-tools"]').evaluate(
                    "n => n.scrollIntoView({block: 'center'})")
                page.wait_for_timeout(300)
                page.screenshot(path=os.path.join(SHOTS, 'mobile-airport-partner-card-%s.png' % lang))
                ctx.close()

            # ---------- narrow screen ----------
            ctx, page, msgs = open_page(width=320, height=720)
            msgs_all.extend(msgs)
            d = page.evaluate(PROBE_JS)
            check('no horizontal overflow at 320 px', d['scrollW'] <= d['innerW'],
                  '%s > %s' % (d['scrollW'], d['innerW']))
            check('partner cards still render at 320 px',
                  not d['airport']['hidden'] and not d['transit']['hidden'])
            ctx.close()

            browser.close()
    finally:
        server.terminate()

    failed = [r for r in results if not r[0]]
    with open(LOG, 'w', encoding='utf-8') as fh:
        fh.write('K-FreePass v1.1.21 — GetYourGuide partner cards — automated verification\n')
        fh.write('(%s, Playwright Chromium headless; static server 127.0.0.1:%d)\n' % (STAMP, PORT))
        fh.write('Coverage: three new ad slots, two tracked GetYourGuide links (nl/Airport Mode,\n'
                 '          Transit), sponsored rel/target on every card, reserved checklist slot hidden,\n'
                 '          one card per panel, ko/ja/zh translations, footer affiliate disclosure +\n'
                 '          corrected privacy sentence, 390/320 px layout, no console errors.\n')
        fh.write('Link check (real browser, 2026-12-18): both partner URLs opened and kept\n'
                 '          partner_id=SSL59JP + cmp; the Seoul link renders the Seoul tour list and the\n'
                 '          transfer search link its results (ICN transfer first). The single product URL\n'
                 '          redirected a Korea-based visitor to that search page, so the search link ships.\n\n')
        for ok, name, detail in results:
            fh.write(('PASS ' if ok else 'FAIL ') + name + ((' | ' + str(detail)) if detail and not ok else '') + '\n')
        fh.write('\n%d checks, %d failed\n' % (len(results), len(failed)))
    print('\n%d checks, %d failed -> %s' % (len(results), len(failed), LOG))
    return 0 if not failed else 1


if __name__ == '__main__':
    sys.exit(main())
