/* K-FreePass — UI language runtime (zero-cost, no build step)
 *
 * English is the source of truth and lives in index.html / app.js.
 * The dictionaries in lang/*.js are matched against the *exact* English
 * string of a text node or attribute, so nothing has to be duplicated or
 * re-rendered: a string with no entry simply stays English.
 *
 * - Choice is saved in localStorage (kpass.lang.v1) and never leaves the device.
 * - <html lang> follows the choice so screen readers and the browser agree.
 * - New content rendered later by app.js is translated through a MutationObserver.
 * - Korean output of the Action Cards (기사님, …) is never touched: Korean text
 *   is not an English key.
 */
(function () {
  'use strict';

  var STORE_KEY = 'kpass.lang.v1';
  var LANGS = ['en', 'ko', 'ja', 'zh'];
  var DICT = window.KPASS_I18N_DICT || {};
  var ATTRS = ['placeholder', 'aria-label', 'title', 'alt', 'content'];

  /* v1.1.35 — offline reference exchange rates (Korea Eximbank base rate,
     18 Dec 2026): 1 USD = 1,350 KRW · 100 JPY = 836 KRW · 1 CNY = 201 KRW.
     English adds (≈ $…), Japanese (≈ ¥…), Chinese (≈ …元); Korean is the base
     currency and stays as it is. Action-card output, tel:/mailto: links,
     code/pre and anything marked data-no-currency are never touched. */
  var KRW_PER_USD = 1350;
  var KRW_PER_JPY = 8.36;
  var KRW_PER_CNY = 201;
  var KRW_PATTERN = /₩\s?((?:[0-9]{1,3}(?:,[0-9]{3})+|[0-9]+))(\+)?(?:\s*[–—~〜～\-]\s*₩?\s?((?:[0-9]{1,3}(?:,[0-9]{3})+|[0-9]+))(\+)?)?/g;
  var CURRENCY_SKIP_IDS = {
    cardKo: 1, cardRo: 1, cardEn: 1, biKo: 1, biEn: 1, biRo: 1,
    fsKo: 1, fsRo: 1, fsEn: 1, fsPair: 1
  };

  function groupNum(n) {
    return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }

  function krwToUsd(krw) {
    var v = krw / KRW_PER_USD;
    if (Math.round(v) >= 10) return '$' + groupNum(Math.round(v));
    return '$' + (Math.round(v * 10) / 10).toFixed(1);
  }

  function krwToJpy(krw) {
    var v = krw / KRW_PER_JPY;
    if (v >= 1000) return '¥' + groupNum(Math.round(v / 100) * 100);
    return '¥' + groupNum(Math.round(v / 10) * 10);
  }

  function krwToCny(krw) {
    return groupNum(Math.round(krw / KRW_PER_CNY));
  }

  function convertKrw(text, lang) {
    if (lang !== 'en' && lang !== 'ja' && lang !== 'zh') return text;
    if (text.indexOf('₩') === -1) return text;
    return text.replace(KRW_PATTERN, function (whole, a, plusA, b, plusB) {
      var lo = parseInt(String(a).replace(/,/g, ''), 10);
      if (b == null) {
        if (lang === 'en') return whole + ' (≈ ' + krwToUsd(lo) + (plusA || '') + ')';
        if (lang === 'ja') return whole + ' (≈ ' + krwToJpy(lo) + (plusA || '') + ')';
        return whole + ' (≈ ' + krwToCny(lo) + (plusA || '') + '元)';
      }
      var hi = parseInt(String(b).replace(/,/g, ''), 10);
      var out;
      if (lang === 'en') out = krwToUsd(lo) + '–' + krwToUsd(hi) + (plusB || '');
      else if (lang === 'ja') out = krwToJpy(lo) + '–' + krwToJpy(hi) + (plusB || '');
      else out = krwToCny(lo) + '–' + krwToCny(hi) + (plusB || '') + '元';
      return whole + ' (≈ ' + out + ')';
    });
  }

  function skipKrw(node) {
    for (var p = node.parentNode; p && p.nodeType === 1; p = p.parentNode) {
      var tag = p.tagName;
      if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'TEXTAREA' || tag === 'CODE' || tag === 'PRE' || tag === 'SVG') return true;
      if (p.id && CURRENCY_SKIP_IDS[p.id]) return true;
      if (p.getAttribute('data-no-currency') != null) return true;
      if (p.getAttribute('translate') === 'no') return true;
      if (tag === 'A') {
        var href = p.getAttribute('href') || '';
        if (/^(tel:|mailto:)/i.test(href)) return true;
      }
    }
    return false;
  }

  var current = 'en';
  var observer = null;
  var applying = false;
  var pending = false;

  /* Text nodes we changed, with the English they had before we touched them. */
  var touched = [];
  var touchedSet = new WeakSet();
  var attrTouched = [];
  /* v1.1.42 — track every (element, attribute) pair, not one per element:
     #langSwitch and #btnTheme each carry BOTH aria-label and title, and the old
     WeakSet-of-elements recorded only the first attribute it saw, so the other
     one was never restored to English and stayed frozen in the previous
     language (zh “语言” / “深色模式” left behind after switching to ko). */
  var attrTracked = new WeakMap();

  function dict() {
    return current === 'en' ? null : DICT[current] || null;
  }

  function rules() {
    if (current === 'en') return null;
    var all = window.KPASS_I18N_RULES || {};
    return all[current] || null;
  }

  /* Split an English sentence group into sentences, so composed lines such as
     "Driver, please take me to X. A receipt, please." can be translated part by
     part. Written without look-behind so older Safari parses it. */
  function sentences(text) {
    var out = [], start = 0;
    for (var i = 0; i < text.length - 1; i++) {
      var c = text.charAt(i);
      if (c !== '.' && c !== '!' && c !== '?') continue;
      var next = text.charAt(i + 1);
      var after = text.charAt(i + 2);
      if (next !== ' ') continue;
      if (c === '.' && /[a-z0-9]/.test(after)) continue; /* e.g. “no. 5”, “1.5” */
      out.push(text.slice(start, i + 1));
      start = i + 2;
        i++;
      while (text.charAt(start) === ' ') start++;
    }
    if (start < text.length) out.push(text.slice(start));
    return out.length > 1 ? out : null;
  }

  function applyRules(text, ruleList, dictTable) {
    if (!ruleList) return null;
    for (var i = 0; i < ruleList.length; i++) {
      var m = ruleList[i].re.exec(text);
      if (m) {
        var rep = ruleList[i].rep;
        /* Fill $n from the highest index down so $1 never eats $10. A captured
           value that has its own dictionary entry is translated too (airport
           names, for example). */
        for (var j = m.length - 1; j >= 1; j--) {
          var val = m[j];
          if (dictTable && val && dictTable[val] != null) val = dictTable[val];
          while (rep.indexOf('$' + j) !== -1) rep = rep.replace('$' + j, val);
        }
        return rep;
      }
    }
    return null;
  }

  /* English text (a whole node) → translated text, or null when we cannot fully
     translate it (then the English is left untouched).

     Composed lines (a base sentence plus optional modifier sentences, e.g.
     "Driver, please take me to X. A receipt, please.") are handled by taking
     known sentences off the end first, so a period inside the typed place
     ("Exit 6. A receipt") can never be mistaken for a sentence boundary. */
  function translateValue(text, table, ruleList) {
    var direct = table[text];
    if (direct != null) return direct;

    var tails = [];
    var head = text;
    var guard = 0;
    while (head.length > 12 && guard++ < 8) {
      var cut = tailMatch(head, table);
      if (!cut) break;
      tails.unshift(table[cut.key]);
      head = head.slice(0, head.length - cut.key.length - 1).replace(/\s+$/, '');
    }
    if (tails.length) {
      var headTr = table[head];
      if (headTr == null) headTr = applyRules(head, ruleList, table);
      if (headTr == null) headTr = applyRules(head + '.', ruleList, table);
      if (headTr != null) return [headTr].concat(tails).join(' ');
    }

    var byRule = applyRules(text, ruleList, table);
    if (byRule != null) return byRule;

    var parts = sentences(text);
    if (!parts) return null;
    var done = [], ok = true;
    for (var i = 0; i < parts.length; i++) {
      var part = parts[i];
      var t = table[part];
      if (t == null) t = applyRules(part, ruleList, table);
      if (t == null) {
        ok = false;
        break;
      }
      done.push(t);
    }
    return ok ? done.join(' ') : null;
  }

  /* Longest known sentence that ends `head`, where a sentence end comes just before it. */
  function tailMatch(head, table) {
    var best = null;
    for (var key in table) {
      if (key.length < 14) continue;
      if (head.length <= key.length + 1) continue;
      if (head.slice(-key.length) !== key) continue;
      var before = head.slice(0, head.length - key.length - 1);
      if (head.charAt(head.length - key.length - 1) !== ' ') continue;
      if (!/[.!?]$/.test(before)) continue;
      if (!best || key.length > best.key.length) best = { key: key };
    }
    return best;
  }

  function norm(str) {
    return String(str).replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').trim();
  }

  function rememberText(node) {
    if (touchedSet.has(node)) return;
    touchedSet.add(node);
    touched.push(node);
  }

  function restoreAll() {
    var i;
    for (i = 0; i < touched.length; i++) {
      var node = touched[i];
      if (node.isConnected && node.__kpassEn != null) node.nodeValue = node.__kpassEn;
    }
    touched.length = 0;
    touchedSet = new WeakSet();
    for (i = 0; i < attrTouched.length; i++) {
      var rec = attrTouched[i];
      if (rec.el.isConnected && rec.el.__kpassEnAttrs && rec.el.__kpassEnAttrs[rec.attr] != null) {
        rec.el.setAttribute(rec.attr, rec.el.__kpassEnAttrs[rec.attr]);
      }
    }
    attrTouched.length = 0;
    attrTracked = new WeakMap();
  }

  function translateNode(node, table) {
    var stored = node.__kpassEn;
    var raw = stored != null ? stored : node.nodeValue;
    if (raw == null || raw === '') return;
    var out = raw;

    if (table && /[A-Za-z]/.test(raw)) {
      var key = norm(raw);
      if (key) {
        var value = translateValue(key, table, rules());
        if (value != null) {
          var lead = raw.match(/^\s*/)[0];
          var trail = raw.match(/\s*$/)[0];
          out = lead + value + trail;
        }
      }
    }

    /* v1.1.35 — currency parenthetical after translation, so every language
       shows its own symbol; Korean keeps the original ₩ figures. */
    if (current !== 'ko' && out.indexOf('₩') !== -1 && !skipKrw(node)) {
      out = convertKrw(out, current);
    }

    if (out !== raw) {
      if (stored == null) node.__kpassEn = raw;
      rememberText(node);
      if (node.nodeValue !== out) node.nodeValue = out;
    } else if (node.nodeValue !== raw) {
      node.nodeValue = raw;
    }
  }

  function translateAttr(el, attr, table) {
    if (!table) return;
    var raw = el.getAttribute(attr);
    if (!raw || !/[A-Za-z]/.test(raw)) return;
    var value = table[norm(raw)];
    if (value == null) return;
    if (!el.__kpassEnAttrs) el.__kpassEnAttrs = {};
    if (!el.__kpassLastAttrs) el.__kpassLastAttrs = {};
    /* A value different from the one we last wrote is fresh source text from
       app.js (e.g. #btnTheme title after applyTheme), so remember it as the
       new English original for restoreAll(). */
    if (el.__kpassEnAttrs[attr] == null || el.__kpassLastAttrs[attr] !== raw) {
      el.__kpassEnAttrs[attr] = raw;
    }
    el.__kpassLastAttrs[attr] = value;
    var seen = attrTracked.get(el);
    if (!seen) { seen = {}; attrTracked.set(el, seen); }
    if (!seen[attr]) {
      seen[attr] = true;
      attrTouched.push({ el: el, attr: attr });
    }
    if (raw !== value) el.setAttribute(attr, value);
  }

  function walk(root, table) {
    if (!root) return;
    if (root.nodeType === 3) {
      translateNode(root, table);
      return;
    }
    if (root.nodeType !== 1 && root.nodeType !== 9 && root.nodeType !== 11) return;

    var i, a;
    if (root.nodeType === 1) {
      for (i = 0; i < ATTRS.length; i++) translateAttr(root, ATTRS[i], table);
    }
    var walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT, {
      acceptNode: function (node) {
        if (node.nodeType === 1 && (node.tagName === 'SCRIPT' || node.tagName === 'STYLE' || node.tagName === 'SVG')) {
          return NodeFilter.FILTER_REJECT;
        }
        /* v1.1.16 — country-aware card text (e.g. an English card in a Korean UI)
           is content, not UI: translate="no" keeps it as the card language. */
        if (node.nodeType === 1 && node.getAttribute && node.getAttribute('translate') === 'no') {
          return NodeFilter.FILTER_REJECT;
        }
        return NodeFilter.FILTER_ACCEPT;
      }
    });
    var node = walker.nextNode();
    while (node) {
      if (node.nodeType === 3) translateNode(node, table);
      else {
        for (a = 0; a < ATTRS.length; a++) translateAttr(node, ATTRS[a], table);
      }
      node = walker.nextNode();
    }
  }

  function syncChrome() {
    var html = document.documentElement;
    html.setAttribute('lang', current === 'zh' ? 'zh-Hans' : current);
    var table = dict();
    var title = document.title;
    if (title && /[A-Za-z]/.test(title)) {
      if (html.__kpassEnTitle == null) html.__kpassEnTitle = title;
      var titleKey = norm(html.__kpassEnTitle);
      if (table && table[titleKey]) document.title = table[titleKey];
      else document.title = html.__kpassEnTitle;
    }
    var select = document.getElementById('langSwitch');
    if (select && select.value !== current) select.value = current;
    document.dispatchEvent(new CustomEvent('kpass:lang', { detail: { lang: current } }));
  }

  function apply() {
    var table = current === 'en' ? null : dict();
    if (current !== 'en' && !table) return;
    applying = true;
    try {
      walk(document.body, table);
      /* The modal and fullscreen overlay live in the body, the title is outside it. */
      if (table) syncChrome();
    } finally {
      applying = false;
    }
  }

  function schedule() {
    if (pending) return;
    pending = true;
    (window.requestAnimationFrame || window.setTimeout)(function () {
      pending = false;
      apply();
    }, 0);
  }

  function setLang(lang, opts) {
    if (LANGS.indexOf(lang) < 0) lang = 'en';
    var changed = lang !== current;
    current = lang;
    try {
      window.localStorage.setItem(STORE_KEY, lang);
    } catch (e) {}
    restoreAll();
    apply();
    syncChrome();
    /* v1.1.42 — announce by default. The #langSwitch change handler calls
       setLang(value) with no opts (opts === undefined), so the old
       `opts && opts.announce !== false` test swallowed every dropdown switch:
       app.js labels that are redrawn on kpass:langchange (#installHintBtnLabel
       “Make it an app →”, #heroShareLabel, snap share preview) stayed in the
       previous language. Only an explicit { announce: false } (first load)
       stays silent. */
    if (changed && (!opts || opts.announce !== false)) {
      document.dispatchEvent(new CustomEvent('kpass:langchange', { detail: { lang: lang } }));
    }
    return current;
  }

  function t(key, fallback) {
    var table = dict();
    if (table && table[key] != null) return table[key];
    return fallback != null ? fallback : key;
  }

  /* v1.1.19 — ?lang=en|ko|ja|zh in the URL wins over the saved choice, so a
     shared link such as /?lang=ja opens in Japanese on the very first load.
     Returns null when the parameter is absent or not one of our languages. */
  function urlLang() {
    var query = window.location.search || '';
    var m = /[?&]lang=([^&#]*)/.exec(query);
    if (!m) return null;
    var value = m[1];
    try {
      value = decodeURIComponent(value);
    } catch (e) {}
    value = String(value).toLowerCase().replace(/[_-].*$/, '');
    return LANGS.indexOf(value) >= 0 ? value : null;
  }

  function init() {
    var saved = null;
    try {
      saved = window.localStorage.getItem(STORE_KEY);
    } catch (e) {}
    if (LANGS.indexOf(saved) < 0) saved = 'en';

    /* A language in the URL (from a shared Japanese/Korean/Chinese link) is
       used now and becomes the saved choice; without it the saved choice wins. */
    var fromUrl = urlLang();
    if (fromUrl) saved = fromUrl;

    var select = document.getElementById('langSwitch');
    if (select) {
      select.addEventListener('change', function () {
        setLang(select.value || 'en');
      });
    }

    /* Translate anything app.js renders after this point (tab switches, card
       updates, checklist redraws) without touching app.js itself. */
    if (window.MutationObserver && document.body) {
      observer = new MutationObserver(function () {
        if (applying) return;
        schedule();
      });
      observer.observe(document.body, { childList: true, subtree: true, characterData: true });
    }

    if (fromUrl) setLang(fromUrl, { announce: false });
    else if (saved !== 'en') setLang(saved, { announce: false });
    else {
      /* v1.1.35 — English needs the currency pass too. */
      apply();
      syncChrome();
    }
  }

  window.KPassI18n = {
    get lang() {
      return current;
    },
    set: setLang,
    t: t,
    languages: LANGS.slice()
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
