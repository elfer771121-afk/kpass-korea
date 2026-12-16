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

  var current = 'en';
  var observer = null;
  var applying = false;
  var pending = false;

  /* Text nodes we changed, with the English they had before we touched them. */
  var touched = [];
  var touchedSet = new WeakSet();
  var attrTouched = [];
  var attrTouchedSet = new WeakSet();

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
    attrTouchedSet = new WeakSet();
  }

  function translateNode(node, table) {
    var raw = node.nodeValue;
    if (!raw || !/[A-Za-z]/.test(raw)) return;
    var key = norm(raw);
    if (!key) return;
    var value = translateValue(key, table, rules());
    if (value == null) return;
    if (node.__kpassEn == null) node.__kpassEn = raw;
    rememberText(node);
    var lead = raw.match(/^\s*/)[0];
    var trail = raw.match(/\s*$/)[0];
    var next = lead + value + trail;
    if (node.nodeValue !== next) node.nodeValue = next;
  }

  function translateAttr(el, attr, table) {
    var raw = el.getAttribute(attr);
    if (!raw || !/[A-Za-z]/.test(raw)) return;
    var value = table[norm(raw)];
    if (value == null) return;
    if (!el.__kpassEnAttrs) el.__kpassEnAttrs = {};
    if (el.__kpassEnAttrs[attr] == null) el.__kpassEnAttrs[attr] = raw;
    if (!attrTouchedSet.has(el)) {
      attrTouchedSet.add(el);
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
    if (current === 'en') return;
    var table = dict();
    if (!table) return;
    applying = true;
    try {
      walk(document.body, table);
      /* The modal and fullscreen overlay live in the body, the title is outside it. */
      syncChrome();
    } finally {
      applying = false;
    }
  }

  function schedule() {
    if (current === 'en' || pending) return;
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
    if (changed && opts && opts.announce !== false) {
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
    else syncChrome();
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
