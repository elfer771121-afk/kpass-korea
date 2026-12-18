#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""v1.1.21 LIVE verification — GetYourGuide partner cards on GitHub Pages.

Checks, against https://elfer771121-afk.github.io/kpass-korea/ (cache-busted
requests, so a CDN copy cannot pass for the deployed file):
  * every deployed file answers HTTP 200, live sw.js reports v1.1.21, the live
    index.html carries the three ad slots + the affiliate disclosure + the
    corrected privacy sentence, the live config.js carries exactly two
    GetYourGuide links (partner_id=SSL59JP), the live lang/ko|ja|zh.js carry the
    new translations;
  * in live headless Chromium with a fresh profile:
      - Airport Mode renders exactly one partner card under the terminal
        results, Transit exactly one under the cheat sheet, both with
        rel="sponsored noopener noreferrer", target="_blank" and the tracked
        href; the reserved checklist slot stays hidden;
      - the footer shows the affiliate disclosure;
      - ?lang=ko|ja|zh render the translated card, CTA and disclosure;
      - zero console errors, no horizontal overflow at 390 px, live service
        worker cache is kpass-v1.1.21.

Writes docs/verification-v121-live-2026-12-18.txt and docs/v121/live-*.png.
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
SHOTS = os.path.join(DOCS, 'v121')
STAMP = '2026-12-18'
LOG = os.path.join(DOCS, 'verification-v121-live-%s.txt' % STAMP)
BASE = 'https://elfer771121-afk.github.io/kpass-korea/'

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
    affiliateInFooter: footer ? footer.innerText.indexOf(%s) !== -1 : false,
    configEntries: (window.KPASS_CONFIG && window.KPASS_CONFIG.affiliate)
      ? window.KPASS_CONFIG.affiliate.length : null
  };
}""" % repr(DISCLOSURE).replace("'", '"')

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
                                               'User-Agent': 'kpass-verify/1.1.21-live'})
    with urllib.request.urlopen(req, timeout=30) as r:
        return r.status, r.read().decode('utf-8', 'replace')


def open_live(browser, query='', width=390, height=844):
    ctx = browser.new_context(viewport={'width': width, 'height': height},
                              device_scale_factor=1, locale='en-US')
    msgs = []
    page = ctx.new_page()
    page.on('console', lambda m: msgs.append((m.type, m.text)))
    page.on('pageerror', lambda e: page_errors.append(str(e)))
    page.goto(BASE + query, wait_until='domcontentloaded')
    page.wait_for_function('!document.getElementById("kpassIntro")', timeout=15000)
    page.wait_for_timeout(500)
    return ctx, page, msgs


def show_survival(page):
    page.evaluate("""() => {
        document.querySelectorAll('.panel').forEach(p => p.hidden = p.id !== 'panel-survival');
        const tab = document.getElementById('tab-survival');
        if (tab) tab.click();
    }""")
    page.wait_for_timeout(300)


def main():
    os.makedirs(SHOTS, exist_ok=True)

    # ---------- 1. HTTP + live files ----------
    bodies = {}
    for path in ('', 'index.html', 'sw.js', 'config.js', 'app.js', 'styles.css',
                 'lang/ko.js', 'lang/ja.js', 'lang/zh.js', 'README.md',
                 'docs/verification-v121-2026-12-18.txt'):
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
    readme = bodies.get('README.md', '')

    check('live sw.js reports v1.1.21', "const VERSION = 'v1.1.21';" in sw)
    for slot in ('airport-tools', 'transit-tools', 'checklist-top'):
        check('live index.html has the %s slot' % slot,
              'class="ad-slot" data-ad-slot="%s"' % slot in html)
    check('live config.js has exactly two partner links', cfg.count('partner_id=SSL59JP') == 2,
          cfg.count('partner_id=SSL59JP'))
    check('live config.js uses the GetYourGuide airport link', GYG_AIRPORT in cfg)
    check('live config.js uses the GetYourGuide Seoul link', GYG_TRANSIT in cfg)
    check('live index.html carries the affiliate-disclosure point', DISCLOSURE in html)
    check('live privacy sentence no longer claims "no ads"', 'no ads, no profiles' not in html)
    check('live privacy sentence says "no ad networks, no profiles"', 'no ad networks, no profiles' in html)
    check('live README describes the two live partner cards', 'Live partner cards (v1.1.21)' in readme)
    for lang, table in expect.items():
        src = bodies.get('lang/%s.js' % lang, '')
        check('live lang/%s.js translates the airport card' % lang, table['airport'] in src)
        check('live lang/%s.js translates the disclosure' % lang, table['disclosure'] in src)

    # ---------- 2. rendered ----------
    from playwright.sync_api import sync_playwright
    with sync_playwright() as pw:
        browser = pw.chromium.launch()

        ctx, page, msgs = open_live(browser, '')
        tag = '[live /]'
        data = page.evaluate(PROBE_JS)
        check(tag + ' config.js loaded with two affiliate entries', data['configEntries'] == 2,
              data['configEntries'])
        check(tag + ' Airport Mode renders the partner card',
              data['airport']['found'] and not data['airport']['hidden'],
              {k: data['airport'][k] for k in ('found', 'hidden', 'count')})
        check(tag + ' Airport Mode shows exactly one card', data['airport']['count'] == 1)
        check(tag + ' Airport card href is the tracked transfer link',
              data['airport']['href'] == GYG_AIRPORT, data['airport']['href'])
        check(tag + ' Airport card carries partner_id=SSL59JP',
              'partner_id=SSL59JP' in (data['airport']['href'] or ''))
        check(tag + ' Airport card rel is sponsored noopener noreferrer',
              data['airport']['rel'] == 'sponsored noopener noreferrer', data['airport']['rel'])
        check(tag + ' Airport card opens in a new tab', data['airport']['target'] == '_blank')
        check(tag + ' Airport card label is Partner', (data['airport']['label'] or '').strip() == 'Partner')
        check(tag + ' Airport card text is the English copy',
              (data['airport']['text'] or '').strip() == AIRPORT_TEXT, data['airport']['text'])
        check(tag + ' Airport card CTA reads "See transfers ↗"',
              (data['airport']['cta'] or '').strip() == 'See transfers ↗', data['airport']['cta'])

        check(tag + ' Transit renders the partner card',
              data['transit']['found'] and not data['transit']['hidden'])
        check(tag + ' Transit shows exactly one card', data['transit']['count'] == 1)
        check(tag + ' Transit card href is the tracked Seoul link',
              data['transit']['href'] == GYG_TRANSIT, data['transit']['href'])
        check(tag + ' Transit card carries partner_id=SSL59JP',
              'partner_id=SSL59JP' in (data['transit']['href'] or ''))
        check(tag + ' Transit card rel is sponsored noopener noreferrer',
              data['transit']['rel'] == 'sponsored noopener noreferrer', data['transit']['rel'])
        check(tag + ' Transit card text is the English copy',
              (data['transit']['text'] or '').strip() == TRANSIT_TEXT, data['transit']['text'])
        check(tag + ' Transit card CTA reads "See Seoul tours ↗"',
              (data['transit']['cta'] or '').strip() == 'See Seoul tours ↗', data['transit']['cta'])

        check(tag + ' reserved checklist slot stays hidden',
              data['checklist']['found'] and data['checklist']['count'] == 0
              and (data['checklist']['hidden'] or data['checklist']['display'] == 'none'),
              data['checklist'])
        check(tag + ' no panel shows more than one partner card',
              all(v is None or v <= 1 for v in data['perPanel'].values()), data['perPanel'])
        check(tag + ' footer shows the affiliate disclosure', data['affiliateInFooter'])
        check(tag + ' no horizontal overflow at 390 px', data['scrollW'] <= data['innerW'] + 1,
              '%s > %s' % (data['scrollW'], data['innerW']))
        errs = app_errors(msgs)
        check(tag + ' zero console errors', not errs, errs[:3])

        show_survival(page)
        page.locator('.ad-slot[data-ad-slot="airport-tools"]').evaluate(
            "n => n.scrollIntoView({block: 'center'})")
        page.wait_for_timeout(400)
        page.locator('.ad-slot[data-ad-slot="airport-tools"]').screenshot(
            path=os.path.join(SHOTS, 'live-airport-partner-card-element.png'))
        page.screenshot(path=os.path.join(SHOTS, 'live-airport-partner-card-390.png'))
        page.locator('.ad-slot[data-ad-slot="transit-tools"]').evaluate(
            "n => n.scrollIntoView({block: 'center'})")
        page.wait_for_timeout(400)
        page.locator('.ad-slot[data-ad-slot="transit-tools"]').screenshot(
            path=os.path.join(SHOTS, 'live-transit-partner-card-element.png'))
        page.screenshot(path=os.path.join(SHOTS, 'live-transit-partner-card-390.png'))
        page.locator('.footer-legal').evaluate("n => n.scrollIntoView({block: 'center'})")
        page.wait_for_timeout(400)
        page.screenshot(path=os.path.join(SHOTS, 'live-footer-disclosure-390.png'))
        page.wait_for_timeout(800)  # let the service worker install/activate
        caches = page.evaluate("async () => { try { return await caches.keys(); } catch (e) { return []; } }")
        check(tag + ' live service worker cache is kpass-v1.1.21', 'kpass-v1.1.21' in caches, caches)
        ctx.close()

        # ---------- ?lang=ko|ja|zh ----------
        for lang, table in expect.items():
            ctx, page, msgs = open_live(browser, '?lang=%s' % lang)
            tag = '[live ?lang=%s]' % lang
            d = page.evaluate(PROBE_JS)
            check(tag + ' card text is translated',
                  (d['airport']['text'] or '').strip() == table['airport'], d['airport']['text'])
            check(tag + ' card CTA is translated',
                  (d['airport']['cta'] or '').strip() == table['airport_cta'], d['airport']['cta'])
            check(tag + ' footer disclosure is translated',
                  table['disclosure'] in (d['footerText'] or ''), (d['footerText'] or '')[-100:])
            check(tag + ' html lang follows the choice', d['htmlLang'].startswith(lang), d['htmlLang'])
            check(tag + ' Partner label is translated',
                  (d['airport']['label'] or '').strip() == {'ko': '제휴', 'ja': '提携', 'zh': '合作'}[lang],
                  d['airport']['label'])
            check(tag + ' no horizontal overflow', d['scrollW'] <= d['innerW'] + 1,
                  '%s > %s' % (d['scrollW'], d['innerW']))
            errs = app_errors(msgs)
            check(tag + ' zero console errors', not errs, errs[:3])
            show_survival(page)
            page.locator('.ad-slot[data-ad-slot="airport-tools"]').evaluate(
                "n => n.scrollIntoView({block: 'center'})")
            page.wait_for_timeout(400)
            page.screenshot(path=os.path.join(SHOTS, 'live-airport-partner-card-%s-390.png' % lang))
            ctx.close()

        browser.close()

    # ---------- log ----------
    lines = []
    lines.append('K-FreePass v1.1.21 — LIVE verification of the GetYourGuide partner cards')
    lines.append('(%s, %s, Playwright Chromium headless, fresh profile per page)' % (BASE, STAMP))
    lines.append('Command: python3 tools/verify_v121_live.py')
    lines.append('Coverage: cache-busted HTTP fetch of the live shell, config, lang files and QA log;')
    lines.append('          live sw.js v1.1.21 + service-worker cache; Airport Mode and Transit cards')
    lines.append('          (href with partner_id=SSL59JP, rel=sponsored noopener noreferrer, new tab,')
    lines.append('          label, copy, CTA), reserved checklist slot hidden, one card per panel, footer')
    lines.append('          affiliate disclosure, ?lang=ko|ja|zh translations, 390 px layout, zero')
    lines.append('          console errors.')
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
