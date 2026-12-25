/* ==========================================================================
 * K-FreePass — Korea Travel Companion
 * Vanilla JS. No dependencies, no backend, no tracking. Works offline.
 * ========================================================================== */
(function () {
  'use strict';

  /* ------------------------------------------------------------------------
   * 1. Tiny DOM helpers
   * ---------------------------------------------------------------------- */
  function $(selector, root) {
    return (root || document).querySelector(selector);
  }
  function $$(selector, root) {
    return Array.prototype.slice.call((root || document).querySelectorAll(selector));
  }
  function el(tag, attrs, children) {
    var node = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (key) {
        var val = attrs[key];
        if (val === null || val === undefined || val === false) return;
        if (key === 'class') node.className = val;
        else if (key === 'text') node.textContent = val;
        else if (key === 'dataset') {
          Object.keys(val).forEach(function (k) { node.dataset[k] = val[k]; });
        } else if (key.indexOf('on') === 0 && typeof val === 'function') {
          node.addEventListener(key.slice(2), val);
        } else if (val === true) node.setAttribute(key, '');
        else node.setAttribute(key, val);
      });
    }
    (children || []).forEach(function (child) {
      if (child === null || child === undefined || child === false) return;
      node.appendChild(typeof child === 'object' ? child : document.createTextNode(String(child)));
    });
    return node;
  }
  /* v1.1.38 — Korean output that is shown to locals (action card body and
     romanization, fullscreen card, emergency / police / passport / restroom /
     hospital quick cards, diet phrase) must survive Chrome / Google page
     auto-translate. Mark those nodes with both translate="no" and the
     .notranslate class; everything else stays translatable when a traveller
     translates the UI into their own language. */
  function keepOriginal(node) {
    if (!node) return;
    node.setAttribute('translate', 'no');
    node.classList.add('notranslate');
  }
  function releaseOriginal(node) {
    if (!node) return;
    node.removeAttribute('translate');
    node.classList.remove('notranslate');
  }
  /* v1.1.27 (#7154) — the big, labelled fold button used by every <details>
     card and guide: a pill with a 17 px arrow and a short label that swaps
     between “Open” and “Collapse”. Both labels sit in the DOM so the i18n
     runtime translates them like any other text; styles.css shows only the
     one for the current state. */
  function foldPill() {
    return el('span', { class: 'fold-pill' }, [
      el('span', { class: 'fold-pill-arrow', 'aria-hidden': 'true', text: '▾' }),
      el('span', { class: 'fold-pill-label fold-label-closed', text: 'Open' }),
      el('span', { class: 'fold-pill-label fold-label-expanded', text: 'Collapse' })
    ]);
  }
  function clear(node) {
    while (node && node.firstChild) node.removeChild(node.firstChild);
    return node;
  }

  /* Safe localStorage (private mode / blocked storage never breaks the app) */
  var storage = {
    get: function (key, fallback) {
      try {
        var raw = window.localStorage.getItem(key);
        return raw === null ? fallback : JSON.parse(raw);
      } catch (e) { return fallback; }
    },
    set: function (key, value) {
      try { window.localStorage.setItem(key, JSON.stringify(value)); } catch (e) { /* ignore */ }
    },
    remove: function (key) {
      try { window.localStorage.removeItem(key); } catch (e) { /* ignore */ }
    }
  };

  var KEYS = {
    theme: 'kpass.theme.v1',
    checklist: 'kpass.checklist.v1',
    airport: 'kpass.airport.v1',
    country: 'kpass.country.v1'
  };

  /* Toast */
  var toastTimer = null;
  function toast(message) {
    var t = $('#toast');
    if (!t) return;
    t.textContent = message;
    t.classList.add('show');
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(function () { t.classList.remove('show'); }, 2600);
  }

  /* ------------------------------------------------------------------------
   * 2. Korean text helpers
   * ---------------------------------------------------------------------- */
  var HANGUL_START = 0xAC00;
  var HANGUL_END = 0xD7A3;

  function lastChar(word) {
    var s = String(word || '').trim().replace(/[\s.,!?'"’”)\]}]+$/u, '');
    return s ? s.charAt(s.length - 1) : '';
  }
  /* True when the word takes 으로 (has a final consonant, except ㄹ). */
  function takesEuro(word) {
    var ch = lastChar(word);
    if (!ch) return false;
    var code = ch.charCodeAt(0);
    if (code >= HANGUL_START && code <= HANGUL_END) {
      var jong = (code - HANGUL_START) % 28;
      return jong !== 0 && jong !== 8; /* 8 = ㄹ → uses 로 */
    }
    if (/[0-9]/.test(ch)) return /[013678]/.test(ch); /* 영 일 삼 육 칠 팔 have batchim */
    if (/[A-Za-z]/.test(ch)) return !/[aeiouywAEIOUYW]/.test(ch);
    return false;
  }
  function koParticle(word) { return takesEuro(word) ? '으로' : '로'; }
  function roParticle(word) { return takesEuro(word) ? 'euro' : 'ro'; }

  /* ------------------------------------------------------------------------
   * 3. Offline lexicon + localisation (English → Korean)
   * ---------------------------------------------------------------------- */
  var LEXICON = [
    /* ---- Places: areas, stations, landmarks, hotels, useful spots (tag: place) ---- */
    { tag: 'place', en: 'Myeongdong', short: 'Myeongdong', ko: '명동', ro: 'Myeongdong', aliases: ['Myeong-dong'] },
    { tag: 'place', en: 'Myeongdong Station', short: 'Myeongdong Stn', ko: '명동역', ro: 'Myeongdong-yeok', aliases: ['Myeongdong Stn'] },
    { tag: 'place', en: 'Myeongdong Cathedral', short: 'Myeongdong Cathedral', ko: '명동성당', ro: 'Myeongdong seongdang', aliases: [] },
    { tag: 'place', en: 'Seoul Station', short: 'Seoul Station', ko: '서울역', ro: 'Seoul-yeok', aliases: ['Seoul Stn'] },
    { tag: 'place', en: 'Hongdae', short: 'Hongdae', ko: '홍대입구', ro: 'Hongdae-ipgu', aliases: ['Hongdae area'] },
    { tag: 'place', en: 'Hongik Univ. Station', short: 'Hongdae Stn', ko: '홍대입구역', ro: 'Hongdae-ipgu-yeok', aliases: ['Hongik Univ. Station', 'Hongik University Station', 'Hongik Univ', 'Hongdae Station', 'Hongdae Stn'] },
    { tag: 'place', en: 'Gangnam Station', short: 'Gangnam', ko: '강남역', ro: 'Gangnam-yeok', aliases: ['Gangnam', 'Gangnam Stn'] },
    { tag: 'place', en: 'Sinsa Station', short: 'Sinsa', ko: '신사역', ro: 'Sinsa-yeok', aliases: ['Sinsa', 'Sinsa Stn'] },
    { tag: 'place', en: 'Garosu-gil', short: 'Garosu-gil', ko: '가로수길', ro: 'Garosu-gil', aliases: ['Garosugil'] },
    { tag: 'place', en: 'Apgujeong Station', short: 'Apgujeong', ko: '압구정역', ro: 'Apgujeong-yeok', aliases: ['Apgujeong', 'Apgujeong Stn'] },
    { tag: 'place', en: 'Seongsu Station', short: 'Seongsu', ko: '성수역', ro: 'Seongsu-yeok', aliases: ['Seongsu', 'Seongsu Stn'] },
    { tag: 'place', en: 'Yeonnam-dong', short: 'Yeonnam-dong', ko: '연남동', ro: 'Yeonnam-dong', aliases: ['Yeonnam'] },
    { tag: 'place', en: 'Itaewon Station', short: 'Itaewon', ko: '이태원역', ro: 'Itaewon-yeok', aliases: ['Itaewon', 'Itaewon Stn'] },
    { tag: 'place', en: 'Noksapyeong Station', short: 'Noksapyeong', ko: '녹사평역', ro: 'Noksapyeong-yeok', aliases: ['Noksapyeong'] },
    { tag: 'place', en: 'Hangangjin Station', short: 'Hangangjin', ko: '한강진역', ro: 'Hangangjin-yeok', aliases: ['Hangangjin'] },
    { tag: 'place', en: 'City Hall Station', short: 'City Hall', ko: '시청역', ro: 'Sicheong-yeok', aliases: ['City Hall', 'City Hall Stn'] },
    { tag: 'place', en: 'Gwanghwamun Station', short: 'Gwanghwamun', ko: '광화문역', ro: 'Gwanghwamun-yeok', aliases: ['Gwanghwamun', 'Gwanghwamun Stn'] },
    { tag: 'place', en: 'Gyeongbokgung Palace', short: 'Gyeongbokgung', ko: '경복궁', ro: 'Gyeongbokgung', aliases: ['Gyeongbokgung', 'Gyeongbokgung Palace'] },
    { tag: 'place', en: 'Gyeongbokgung Station', short: 'Gyeongbokgung Stn', ko: '경복궁역', ro: 'Gyeongbokgung-yeok', aliases: ['Gyeongbokgung Station', 'Gyeongbokgung Stn'] },
    { tag: 'place', en: 'Anguk Station', short: 'Anguk (Insadong)', ko: '안국역', ro: 'Anguk-yeok', aliases: ['Anguk', 'Anguk Stn'] },
    { tag: 'place', en: 'Insadong', short: 'Insadong', ko: '인사동', ro: 'Insadong', aliases: ['Insa-dong'] },
    { tag: 'place', en: 'Bukchon Hanok Village', short: 'Bukchon', ko: '북촌한옥마을', ro: 'Bukchon hanok maeul', aliases: ['Bukchon', 'Bukchon Hanok Village', 'Bukchon Village'] },
    { tag: 'place', en: 'Changdeokgung Palace', short: 'Changdeokgung', ko: '창덕궁', ro: 'Changdeokgung', aliases: ['Changdeokgung', 'Changdeokgung Palace'] },
    { tag: 'place', en: 'Deoksugung Palace', short: 'Deoksugung', ko: '덕수궁', ro: 'Deoksugung', aliases: ['Deoksugung', 'Deoksugung Palace'] },
    { tag: 'place', en: 'Dongdaemun Design Plaza (DDP)', short: 'DDP', ko: '동대문디자인플라자', ro: 'Dongdaemun dijain peullaja', aliases: ['DDP', 'Dongdaemun Design Plaza'] },
    { tag: 'place', en: 'Dongdaemun Station', short: 'Dongdaemun', ko: '동대문역', ro: 'Dongdaemun-yeok', aliases: ['Dongdaemun', 'Dongdaemun Station', 'Dongdaemun Stn'] },
    { tag: 'place', en: 'Gwangjang Market', short: 'Gwangjang Market', ko: '광장시장', ro: 'Gwangjang sijang', aliases: ['Gwangjang', 'Gwangjang Market'] },
    { tag: 'place', en: 'Namdaemun Market', short: 'Namdaemun Market', ko: '남대문시장', ro: 'Namdaemun sijang', aliases: ['Namdaemun', 'Namdaemun Market'] },
    { tag: 'place', en: 'N Seoul Tower', short: 'N Seoul Tower', ko: '남산서울타워', ro: 'Namsan Seoul Tawo', aliases: ['Namsan Seoul Tower', 'Namsan Tower', 'N Seoul Tower'] },
    { tag: 'place', en: 'Jamsil Station', short: 'Jamsil', ko: '잠실역', ro: 'Jamsil-yeok', aliases: ['Jamsil', 'Jamsil Station', 'Jamsil Stn'] },
    { tag: 'place', en: 'Lotte World', short: 'Lotte World', ko: '롯데월드', ro: 'Lotte Woldeu', aliases: ['Lotte World Adventure'] },
    { tag: 'place', en: 'Lotte World Tower', short: 'Lotte World Tower', ko: '롯데월드타워', ro: 'Lotte Woldeu Tawo', aliases: [] },
    { tag: 'place', en: 'COEX', short: 'COEX', ko: '코엑스', ro: 'Koseukseu', aliases: ['COEX', 'Samseong Station', 'Samseong', 'Samseong Stn'] },
    { tag: 'place', en: 'Starfield Library', short: 'Starfield Library', ko: '별마당 도서관', ro: 'Byeolmajang doseogwan', aliases: [] },
    { tag: 'place', en: 'Banpo Hangang Park', short: 'Banpo Hangang Park', ko: '반포한강공원', ro: 'Banpo Hangang gongwon', aliases: ['Banpo Hangang Park', 'Banpo Park'] },
    { tag: 'place', en: 'Yeouido Hangang Park', short: 'Yeouido Hangang Park', ko: '여의도한강공원', ro: 'Yeouido Hangang gongwon', aliases: ['Yeouido Hangang Park', 'Yeouido Park'] },
    { tag: 'place', en: 'Yeouido Station', short: 'Yeouido', ko: '여의도역', ro: 'Yeouido-yeok', aliases: ['Yeouido', 'Yeouido Stn'] },
    { tag: 'place', en: 'Sinchon Station', short: 'Sinchon', ko: '신촌역', ro: 'Sinchon-yeok', aliases: ['Sinchon', 'Sinchon Stn'] },
    { tag: 'place', en: 'Ewha Womans Univ. Station', short: 'Ewha Univ.', ko: '이대역', ro: 'Idae-yeok', aliases: ['Ewha', 'Ewha Womans University', 'Ewha Womans Univ. Station', 'Ewha Station', 'Idae'] },
    { tag: 'place', en: 'Hyehwa Station', short: 'Hyehwa', ko: '혜화역', ro: 'Hyehwa-yeok', aliases: ['Hyehwa', 'Hyehwa Stn'] },
    { tag: 'place', en: 'Chungmuro Station', short: 'Chungmuro', ko: '충무로역', ro: 'Chungmuro-yeok', aliases: ['Chungmuro', 'Chungmuro Stn'] },
    { tag: 'place', en: 'Jongno 3-ga Station', short: 'Jongno 3-ga', ko: '종로3가역', ro: 'Jongno samga-yeok', aliases: ['Jongno 3-ga', 'Jongno 3-ga Station', 'Jongno 3ga', 'Jongno 3-ga Stn'] },
    { tag: 'place', en: 'Yongsan Station', short: 'Yongsan', ko: '용산역', ro: 'Yongsan-yeok', aliases: ['Yongsan', 'Yongsan Station', 'Yongsan Stn'] },
    { tag: 'place', en: 'Suseo Station', short: 'Suseo', ko: '수서역', ro: 'Suseo-yeok', aliases: ['Suseo', 'Suseo Station', 'Suseo Stn'] },
    { tag: 'place', en: 'Express Bus Terminal', short: 'Express Bus Terminal', ko: '고속터미널역', ro: 'Gosok teomineol-yeok', aliases: ['Express Bus Terminal Station', 'Gosok Terminal'] },
    { tag: 'place', en: 'Konkuk Univ. Station', short: 'Konkuk Univ.', ko: '건대입구역', ro: 'Geondae-ipgu-yeok', aliases: ['Konkuk Univ. Station', 'Konkuk University Station', 'Konkuk University', 'Konkuk Univ', 'Kondae'] },
    { tag: 'place', en: 'Incheon Airport', short: 'Incheon Airport', ko: '인천공항', ro: 'Incheon-gonghang', aliases: ['Incheon Intl Airport', 'Incheon International Airport', 'ICN'] },
    { tag: 'place', en: 'Incheon Airport T1/T2', short: 'Incheon T1/T2', ko: '인천공항 1·2터미널', ro: 'Incheon-gonghang 1·2 teomineol', aliases: ['Incheon Airport T1/T2', 'Incheon Airport T1 & T2', 'Incheon Airport T1 and T2', 'Incheon Airport both terminals', 'Incheon Airport 1·2'] },
    { tag: 'place', en: 'Incheon Airport T1', short: 'Incheon T1', ko: '인천공항 1터미널', ro: 'Incheon-gonghang 1-teomineol', aliases: ['Incheon Airport Terminal 1', 'Incheon Intl Airport T1', 'Incheon Intl Airport Terminal 1', 'ICN T1', 'Incheon Airport 1'] },
    { tag: 'place', en: 'Incheon Airport T2', short: 'Incheon T2', ko: '인천공항 2터미널', ro: 'Incheon-gonghang 2-teomineol', aliases: ['Incheon Airport Terminal 2', 'Incheon Intl Airport T2', 'Incheon Intl Airport Terminal 2', 'ICN T2', 'Incheon Airport 2'] },
    { tag: 'place', en: 'Gimpo Airport', short: 'Gimpo Airport', ko: '김포공항', ro: 'Gimpogonghang', aliases: ['Gimpo Intl Airport', 'Gimpo International Airport', 'GMP'] },
    { tag: 'place', en: 'Gimpo Airport Station', short: 'Gimpo Airport Stn', ko: '김포공항역', ro: 'Gimpogonghang-yeok', aliases: ['Gimpo Airport Stn'] },
    { tag: 'place', en: 'Busan Station', short: 'Busan Station', ko: '부산역', ro: 'Busan-yeok', aliases: ['Busan', 'Busan Station', 'Busan Stn'] },
    { tag: 'place', en: 'Haeundae Beach', short: 'Haeundae Beach', ko: '해운대해수욕장', ro: 'Haeundae haesuyokjang', aliases: ['Haeundae', 'Haeundae Beach'] },
    { tag: 'place', en: 'Gwangalli Beach', short: 'Gwangalli Beach', ko: '광안리해수욕장', ro: 'Gwangalli haesuyokjang', aliases: ['Gwangalli', 'Gwangalli Beach'] },
    { tag: 'place', en: 'Gamcheon Culture Village', short: 'Gamcheon Village', ko: '감천문화마을', ro: 'Gamcheon munhwa maeul', aliases: ['Gamcheon', 'Gamcheon Culture Village'] },
    { tag: 'place', en: 'Jeju Airport', short: 'Jeju Airport', ko: '제주공항', ro: 'Jeju gonghang', aliases: ['Jeju Airport', 'Jeju International Airport', 'Jeju Intl Airport'] },
    { tag: 'place', en: 'Everland', short: 'Everland', ko: '에버랜드', ro: 'Ebeoraendeu', aliases: [] },

    /* ---- Popular hotels (tag: place) ---- */
    { tag: 'place', en: 'L7 Myeongdong', short: 'L7 Myeongdong', ko: 'L7 명동', ro: 'L7 Myeongdong', aliases: ['L7 Myeongdong', 'L7 Hotel Myeongdong', 'L7'] },
    { tag: 'place', en: 'Nine Tree Hotel Myeongdong', short: 'Nine Tree Myeongdong', ko: '나인트리 호텔 명동', ro: 'Nainteuri hotel Myeongdong', aliases: ['Nine Tree Hotel Myeongdong', 'Nine Tree Myeongdong', 'Nine Tree Hotel'] },
    { tag: 'place', en: 'Hotel Skypark Myeongdong', short: 'Skypark Myeongdong', ko: '호텔 스카이파크 명동', ro: 'Hotel Seukaipakeu Myeongdong', aliases: ['Hotel Skypark Myeongdong', 'Skypark Myeongdong', 'Skypark Hotel'] },
    { tag: 'place', en: 'Ibis Ambassador Seoul Myeongdong', short: 'Ibis Myeongdong', ko: '이비스 앰배서더 서울 명동', ro: 'Ibiseu Ambaeseodeo Seoul Myeongdong', aliases: ['Ibis Ambassador Seoul Myeongdong', 'Ibis Myeongdong', 'Ibis Ambassador Myeongdong', 'Ibis Hotel Myeongdong'] },
    { tag: 'place', en: 'Lotte Hotel Seoul', short: 'Lotte Hotel Seoul', ko: '롯데호텔 서울', ro: 'Lotte Hotel Seoul', aliases: ['Lotte Hotel Seoul', 'Lotte Hotel'] },
    { tag: 'place', en: 'The Shilla Seoul', short: 'The Shilla Seoul', ko: '호텔 신라 서울', ro: 'Hotel Silla Seoul', aliases: ['The Shilla Seoul', 'Shilla Seoul', 'Hotel Shilla Seoul', 'Shilla Hotel'] },
    { tag: 'place', en: 'Josun Palace Seoul Gangnam', short: 'Josun Palace', ko: '조선 팰리스 서울 강남', ro: 'Joseon Paelliseu Seoul Gangnam', aliases: ['Josun Palace Seoul Gangnam', 'Josun Palace'] },
    { tag: 'place', en: 'Signiel Seoul', short: 'Signiel Seoul', ko: '시그니엘 서울', ro: 'Signiel Seoul', aliases: ['Signiel Seoul', 'Signiel'] },
    { tag: 'place', en: 'Park Hyatt Seoul', short: 'Park Hyatt Seoul', ko: '파크 하얏트 서울', ro: 'Park Hyatt Seoul', aliases: ['Park Hyatt Seoul'] },
    { tag: 'place', en: 'Four Seasons Hotel Seoul', short: 'Four Seasons Seoul', ko: '포시즌스 호텔 서울', ro: 'Posionseu Hotel Seoul', aliases: ['Four Seasons Hotel Seoul', 'Four Seasons Seoul'] },
    { tag: 'place', en: 'Fairmont Ambassador Seoul', short: 'Fairmont Seoul', ko: '페어몬트 앰배서더 서울', ro: 'Peomonteu Ambaeseodeo Seoul', aliases: ['Fairmont Ambassador Seoul', 'Fairmont Seoul'] },
    { tag: 'place', en: 'The Plaza Hotel Seoul', short: 'The Plaza Seoul', ko: '더 플라자 호텔 서울', ro: 'Deo Peullaja Hotel Seoul', aliases: ['The Plaza Hotel Seoul', 'Plaza Hotel Seoul'] },

    /* ---- Everyday words (tag: place) ---- */
    { tag: 'place', en: 'Restroom', short: 'Restroom', ko: '화장실', ro: 'hwajangsil', aliases: ['Toilet', 'Bathroom', 'Public restroom', 'Public toilet'] },
    { tag: 'place', en: 'Convenience store', short: 'Convenience store', ko: '편의점', ro: 'pyeonuijeom', aliases: ['CVS', '24h convenience store'] },
    { tag: 'place', en: 'Pharmacy', short: 'Pharmacy', ko: '약국', ro: 'yakguk', aliases: ['Drugstore'] },
    { tag: 'place', en: 'Subway station', short: 'Subway station', ko: '지하철역', ro: 'jihacheol-yeok', aliases: ['Subway', 'Metro station'] },
    { tag: 'place', en: 'Taxi stand', short: 'Taxi stand', ko: '택시 승강장', ro: 'taeksi seunggangjang', aliases: ['Taxi rank'] },
    { tag: 'place', en: 'Bus stop', short: 'Bus stop', ko: '버스 정류장', ro: 'beoseu jeongnyujang', aliases: [] },
    { tag: 'place', en: 'ATM', short: 'ATM', ko: '현금인출기', ro: 'hyeongeum inchoolgi', aliases: ['Cash machine'] },
    { tag: 'place', en: 'Luggage locker', short: 'Luggage locker', ko: '물품보관함', ro: 'mulpum bogwanham', aliases: ['Locker'] },

    /* ---- Dishes & drinks (tag: dish) ---- */
    { tag: 'dish', en: 'Bibimbap', ko: '비빔밥', ro: 'bibimbap', aliases: [] },
    { tag: 'dish', en: 'Kimchi Jjigae', short: 'Kimchi Jjigae', ko: '김치찌개', ro: 'gimchi-jjigae', aliases: ['Kimchi stew', 'Kimchi-jjigae'] },
    { tag: 'dish', en: 'Bulgogi', ko: '불고기', ro: 'bulgogi', aliases: [] },
    { tag: 'dish', en: 'Samgyeopsal', short: 'Samgyeopsal', ko: '삼겹살', ro: 'samgyeopsal', aliases: ['Samgyeopsal', 'Grilled pork belly', 'Pork belly'] },
    { tag: 'dish', en: 'Korean Fried Chicken', short: 'Fried chicken', ko: '치킨', ro: 'chikin', aliases: ['Fried chicken', 'Korean fried chicken', 'Chicken'] },
    { tag: 'dish', en: 'Tteokbokki', ko: '떡볶이', ro: 'tteokbokki', aliases: [] },
    { tag: 'dish', en: 'Japchae', ko: '잡채', ro: 'japchae', aliases: [] },
    { tag: 'dish', en: 'Naengmyeon (cold noodles)', short: 'Naengmyeon', ko: '냉면', ro: 'naengmyeon', aliases: ['Naengmyeon', 'Cold noodles', 'Cold noodle'] },
    { tag: 'dish', en: 'Galbi (beef ribs)', short: 'Galbi', ko: '갈비', ro: 'galbi', aliases: ['Galbi', 'Beef ribs'] },
    { tag: 'dish', en: 'Doenjang Jjigae', short: 'Doenjang Jjigae', ko: '된장찌개', ro: 'doenjang-jjigae', aliases: ['Doenjang stew'] },
    { tag: 'dish', en: 'Sundubu Jjigae', short: 'Sundubu Jjigae', ko: '순두부찌개', ro: 'sundubu-jjigae', aliases: ['Soft tofu stew'] },
    { tag: 'dish', en: 'Budae Jjigae', short: 'Budae Jjigae', ko: '부대찌개', ro: 'budae-jjigae', aliases: ['Army stew'] },
    { tag: 'dish', en: 'Samgyetang', short: 'Samgyetang', ko: '삼계탕', ro: 'samgyetang', aliases: ['Ginseng chicken soup'] },
    { tag: 'dish', en: 'Kimbap', short: 'Kimbap', ko: '김밥', ro: 'gimbap', aliases: ['Gimbap', 'Seaweed rice roll'] },
    { tag: 'dish', en: 'Mandu', short: 'Mandu', ko: '만두', ro: 'mandu', aliases: ['Dumplings', 'Dumpling'] },
    { tag: 'dish', en: 'Pajeon', short: 'Pajeon', ko: '파전', ro: 'pajeon', aliases: ['Haemul pajeon', 'Seafood pancake', 'Korean pancake'] },
    { tag: 'dish', en: 'Bossam', short: 'Bossam', ko: '보쌈', ro: 'bossam', aliases: [] },
    { tag: 'dish', en: 'Jokbal', short: 'Jokbal', ko: '족발', ro: 'jokbal', aliases: [] },
    { tag: 'dish', en: 'Ramyeon (instant noodles)', short: 'Ramyeon', ko: '라면', ro: 'ramyeon', aliases: ['Ramen', 'Ramyeon', 'Instant noodles'] },
    { tag: 'dish', en: 'Bingsu', short: 'Bingsu', ko: '빙수', ro: 'bingsu', aliases: ['Shaved ice'] },
    { tag: 'dish', en: 'Hotteok', short: 'Hotteok', ko: '호떡', ro: 'hotteok', aliases: [] },
    { tag: 'dish', en: 'Kimchi', ko: '김치', ro: 'gimchi', aliases: [] },
    { tag: 'dish', en: 'Soju', ko: '소주', ro: 'soju', aliases: [] },
    { tag: 'dish', en: 'Makgeolli', ko: '막걸리', ro: 'makgeolli', aliases: ['Rice wine'] },
    { tag: 'dish', en: 'Americano', ko: '아메리카노', ro: 'amerikano', aliases: [] },
    { tag: 'dish', en: 'Iced Americano', ko: '아이스 아메리카노', ro: 'aiseu amerikano', aliases: ['Ice Americano'] },
    { tag: 'dish', en: 'Banana milk', ko: '바나나맛 우유', ro: 'bananamat uyu', aliases: [] },

    /* ---- Shopping items (tag: shop) ---- */
    { tag: 'shop', en: 'Cosmetics', ko: '화장품', ro: 'hwajangpum', aliases: ['Makeup'] },
    { tag: 'shop', en: 'Skincare', ko: '스킨케어', ro: 'seukinkeeo', aliases: ['Skin care'] },
    { tag: 'shop', en: 'Olive Young', ko: '올리브영', ro: 'Ollibeu-yeong', aliases: ['Oliveyoung'] },
    { tag: 'shop', en: 'Daiso', ko: '다이소', ro: 'Daiso', aliases: [] },
    { tag: 'shop', en: 'Clothes', ko: '옷', ro: 'ot', aliases: ['Clothing'] },
    { tag: 'shop', en: 'Shoes', ko: '신발', ro: 'sinbal', aliases: [] },
    { tag: 'shop', en: 'K-beauty', ko: '케이뷰티', ro: 'Keibyuti', aliases: ['Kbeauty'] },
    { tag: 'shop', en: 'Ginseng', ko: '홍삼', ro: 'hongsam', aliases: ['Red ginseng'] },
    { tag: 'shop', en: 'K-pop merch', ko: '케이팝 굿즈', ro: 'Keipap gutjeu', aliases: ['Kpop merch', 'K-pop goods', 'Kpop goods'] },
    { tag: 'shop', en: 'Perfume', ko: '향수', ro: 'hyangsu', aliases: [] },
    { tag: 'shop', en: 'Souvenirs', ko: '기념품', ro: 'ginyeompum', aliases: ['Souvenir'] },
    { tag: 'shop', en: 'Snacks', ko: '과자', ro: 'gwaja', aliases: [] },

    /* ---- Symptoms (tag: symptom) ---- */
    { tag: 'symptom', en: 'Fever', ko: '열이 나요', ro: 'yeori nayo', aliases: ['High temperature'] },
    { tag: 'symptom', en: 'Sore throat', ko: '목이 아파요', ro: 'mogi apayo', aliases: [] },
    { tag: 'symptom', en: 'Cough', ko: '기침이 나요', ro: 'gichimi nayo', aliases: [] },
    { tag: 'symptom', en: 'Headache', ko: '두통이 있어요', ro: 'dutongi isseoyo', aliases: [] },
    { tag: 'symptom', en: 'Stomach ache', ko: '복통이 있어요', ro: 'boktongi isseoyo', aliases: ['Stomachache', 'Upset stomach', 'Abdominal pain'] },
    { tag: 'symptom', en: 'Diarrhea', ko: '설사해요', ro: 'seolsahaeyo', aliases: ['Diarrhoea'] },
    { tag: 'symptom', en: 'Runny nose', ko: '콧물이 나요', ro: 'konmuri nayo', aliases: [] },
    { tag: 'symptom', en: 'Allergy', ko: '알레르기 증상이 있어요', ro: 'allereugi jeungsangi isseoyo', aliases: ['Allergic reaction'] },
    { tag: 'symptom', en: 'Toothache', ko: '이가 아파요', ro: 'iga apayo', aliases: [] },
    { tag: 'symptom', en: 'Hangover', ko: '숙취가 있어요', ro: 'sukchwiga isseoyo', aliases: [] },
    { tag: 'symptom', en: 'Dizziness', ko: '어지러워요', ro: 'eojireowoyo', aliases: ['Dizzy'] },
    { tag: 'symptom', en: 'Nausea', ko: '메스꺼워요', ro: 'meseukkeowoyo', aliases: ['Feeling sick'] },

    /* ---- Emergency phrases (tag: emergency) ---- */
    { tag: 'emergency', en: 'Call an ambulance', ko: '도와주세요! 119 불러주세요!', ro: 'Dowaijuseyo! 119 bulleo juseyo!', aliases: ['Ambulance'] },
    { tag: 'emergency', en: 'Call the police', ko: '경찰을 불러주세요!', ro: 'Gyeongchareul bulleo juseyo!', aliases: ['Police'] },
    { tag: 'emergency', en: 'Where is the nearest hospital?', short: 'Nearest hospital', ko: '가장 가까운 병원이 어디예요?', ro: 'Gajang gakkaun byeongwoni eodiyeyo?', aliases: ['Nearest hospital', 'Hospital'] },
    { tag: 'emergency', en: "I'm lost", ko: '길을 잃었어요. 도와주세요.', ro: 'Gireul ireosseoyo. Dowaijuseyo.', aliases: ['Lost'] },
    { tag: 'emergency', en: 'Do you speak English?', ko: '영어 할 수 있는 분 계세요?', ro: 'Yeongeo hal su inneun bun gyeseyo?', aliases: ['English speaker'] },
    { tag: 'emergency', en: "I'm sick / injured", ko: '아파요. 도와주세요.', ro: 'Apayo. Dowaijuseyo.', aliases: ["I'm sick", "I'm injured", 'Injured', 'Sick'] },
    { tag: 'emergency', en: 'Where is a pharmacy?', ko: '약국이 어디예요?', ro: 'Yakgugi eodiyeyo?', aliases: ['Where is a pharmacy'] },
    { tag: 'emergency', en: 'Help me!', ko: '도와주세요!', ro: 'Dowaijuseyo!', aliases: ['Help'] },

    /* ---- Police & lost items (v1.1.16) ---- */
    { tag: 'emergency', en: 'Take me to the nearest police station', short: 'Police station', ko: '가장 가까운 경찰서로 가 주세요.', ro: 'Gajang gakkaun gyeongchalseoro ga juseyo.', aliases: ['Nearest police station', 'Police station'] },
    { tag: 'emergency', en: 'I lost my passport', short: 'Lost passport', ko: '여권을 잃어버렸어요. 도와주세요.', ro: 'Yeogwoneul ireobeoryeosseoyo. Dowaijuseyo.', aliases: ['Lost passport', 'Passport lost'] },
    { tag: 'emergency', en: 'I lost my wallet', short: 'Lost wallet', ko: '지갑을 잃어버렸어요. 도와주세요.', ro: 'Jigabeul ireobeoryeosseoyo. Dowaijuseyo.', aliases: ['Lost wallet', 'Wallet lost'] },
    { tag: 'emergency', en: 'I lost my phone', short: 'Lost phone', ko: '휴대폰을 잃어버렸어요. 도와주세요.', ro: 'Hyudaeponeul ireobeoryeosseoyo. Dowaijuseyo.', aliases: ['Lost phone', 'Phone lost'] },
    { tag: 'emergency', en: 'I was robbed', short: 'Robbed', ko: '강도를 당했어요. 도와주세요.', ro: 'Gangdoreul danghaesseoyo. Dowaijuseyo.', aliases: ['Robbed', 'Theft', 'Stolen'] },
    { tag: 'emergency', en: 'Where is the nearest police station?', short: 'Nearest police station', ko: '가장 가까운 경찰서가 어디예요?', ro: 'Gajang gakkaun gyeongchalseoga eodiyeyo?', aliases: ['Nearest police station'] },
    { tag: 'emergency', en: 'I need a police report', ko: '경찰 신고서가 필요해요.', ro: 'Gyeongchal singoseoga piryohaeyo.', aliases: ['Police report'] },
    { tag: 'emergency', en: 'I need help from my embassy', ko: '대사관의 도움이 필요해요.', ro: 'Daesagwan-ui doumi piryohaeyo.', aliases: ['Embassy'] }
  ];

  /* ------------------------------------------------------------------------
   * 3b. Japanese & Simplified Chinese input
   * Japanese and Chinese visitors — and the voice button, which fills the box
   * in the language picked in the header — type place, dish and symptom names
   * in their own script. Every entry above answers to those spellings too: the
   * Latin keys live in `aliases`, the Japanese (ja) and Simplified Chinese (zh)
   * ones here, keyed by the entry's English name. Kanji are shared with
   * traditional Chinese, so the same string often sits on both sides.
   * ---------------------------------------------------------------------- */
  var CJK_ALIASES = {
    /* ---- Places ---- */
    'Myeongdong': { ja: ['明洞', 'ミョンドン'], zh: ['明洞'] },
    'Myeongdong Station': { ja: ['明洞駅', '明洞駅前'], zh: ['明洞站', '明洞地铁站'] },
    'Myeongdong Cathedral': { ja: ['明洞聖堂', '明洞大聖堂'], zh: ['明洞圣堂', '明洞天主教堂'] },
    'Seoul Station': { ja: ['ソウル駅', 'ソウル駅前'], zh: ['首尔站', '首尔火车站'] },
    'Hongdae': { ja: ['弘大', 'ホンデ'], zh: ['弘大'] },
    'Hongik Univ. Station': { ja: ['弘大入口駅', '弘大入口', 'ホンデイック駅'], zh: ['弘大入口站', '弘大入口'] },
    'Gangnam Station': { ja: ['江南', '江南駅', 'カンナム駅'], zh: ['江南', '江南站', '江南地铁站'] },
    'Sinsa Station': { ja: ['新沙', '新沙駅', 'シンサ駅'], zh: ['新沙', '新沙站'] },
    'Garosu-gil': { ja: ['カロスキル', '街路樹通り'], zh: ['林荫道', '新沙洞林荫道'] },
    'Apgujeong Station': { ja: ['狎鴎亭', '狎鴎亭駅', 'アックジョン駅'], zh: ['狎鸥亭', '狎鸥亭站'] },
    'Seongsu Station': { ja: ['聖水', '聖水駅', 'ソンス駅'], zh: ['圣水', '圣水洞', '圣水站', '圣水洞站'] },
    'Yeonnam-dong': { ja: ['延南洞', 'ヨンナム洞'], zh: ['延南洞'] },
    'Itaewon Station': { ja: ['梨泰院', '梨泰院駅', 'イテウォン駅'], zh: ['梨泰院', '梨泰院站'] },
    'Noksapyeong Station': { ja: ['緑莎坪駅', 'ノクサピョン駅'], zh: ['绿莎坪站'] },
    'Hangangjin Station': { ja: ['ハンガンジン駅', '漢江鎮駅'], zh: ['汉江镇站'] },
    'City Hall Station': { ja: ['市庁駅', 'シチョン駅'], zh: ['市厅站', '市政府站'] },
    'Gwanghwamun Station': { ja: ['光化門駅', 'クァンファムン駅'], zh: ['光化门站'] },
    'Gyeongbokgung Palace': { ja: ['景福宮', 'キョンボックン'], zh: ['景福宫'] },
    'Gyeongbokgung Station': { ja: ['景福宮駅', 'キョンボックン駅'], zh: ['景福宫站'] },
    'Anguk Station': { ja: ['安国駅', 'アングク駅'], zh: ['安国站'] },
    'Insadong': { ja: ['仁寺洞', 'インサ洞'], zh: ['仁寺洞'] },
    'Bukchon Hanok Village': { ja: ['北村', '北村韓屋村'], zh: ['北村', '北村韩屋村'] },
    'Changdeokgung Palace': { ja: ['昌徳宮', 'チャンドク宮'], zh: ['昌德宫'] },
    'Deoksugung Palace': { ja: ['徳寿宮', 'トクス宮'], zh: ['德寿宫'] },
    'Dongdaemun Design Plaza (DDP)': { ja: ['東大門デザインプラザ', 'トンデムンデザインプラザ', 'DDP'], zh: ['东大门设计广场', 'DDP'] },
    'Dongdaemun Station': { ja: ['東大門', '東大門駅', 'トンデムン駅'], zh: ['东大门', '东大门站'] },
    'Gwangjang Market': { ja: ['広蔵市場', 'クァンジャン市場'], zh: ['广藏市场'] },
    'Namdaemun Market': { ja: ['南大門市場', 'ナムデムン市場'], zh: ['南大门市场'] },
    'N Seoul Tower': { ja: ['南山タワー', 'Nソウルタワー', '南山ソウルタワー', 'ソウルタワー'], zh: ['南山塔', 'N首尔塔', '首尔塔'] },
    'Jamsil Station': { ja: ['蚕室', '蚕室駅', 'チャムシル駅'], zh: ['蚕室', '蚕室站'] },
    'Lotte World': { ja: ['ロッテワールド'], zh: ['乐天世界'] },
    'Lotte World Tower': { ja: ['ロッテワールドタワー'], zh: ['乐天世界塔'] },
    'COEX': { ja: ['コエックス', '三成', '三成駅', 'サムソン駅'], zh: ['三成', '三成站'] },
    'Starfield Library': { ja: ['ピョルマダン図書館', '別マダン図書館'], zh: ['星空图书馆', '别马当图书馆'] },
    'Banpo Hangang Park': { ja: ['盤浦漢江公園', '盤浦'], zh: ['盘浦汉江公园', '盘浦'] },
    'Yeouido Hangang Park': { ja: ['汝矣島漢江公園', '汝矣島'], zh: ['汝矣岛汉江公园', '汝矣岛'] },
    'Yeouido Station': { ja: ['汝矣島駅'], zh: ['汝矣岛站'] },
    'Sinchon Station': { ja: ['新村駅', 'シンチョン駅'], zh: ['新村站'] },
    'Ewha Womans Univ. Station': { ja: ['梨花女子大駅', '梨大駅', 'イデ駅'], zh: ['梨花女子大学站', '梨大站'] },
    'Hyehwa Station': { ja: ['恵化駅', 'ヘファ駅'], zh: ['惠化站'] },
    'Chungmuro Station': { ja: ['忠武路駅'], zh: ['忠武路站'] },
    'Jongno 3-ga Station': { ja: ['鐘路3街駅', '鍾路3街駅', 'チョンノ3街駅'], zh: ['钟路3街站', '钟路三街站'] },
    'Yongsan Station': { ja: ['龍山駅', 'ヨンサン駅'], zh: ['龙山站'] },
    'Suseo Station': { ja: ['水西駅', 'スソ駅'], zh: ['水西站'] },
    'Express Bus Terminal': { ja: ['高速ターミナル駅', '高速バスターミナル'], zh: ['高速客运站', '高速巴士客运站'] },
    'Konkuk Univ. Station': { ja: ['建国大駅', 'コンドク駅'], zh: ['建国大学站', '建大站'] },
    'Incheon Airport': { ja: ['仁川空港', '仁川国際空港'], zh: ['仁川机场', '仁川国际机场'] },
    'Incheon Airport T1/T2': { ja: ['仁川空港第1第2ターミナル', '仁川空港T1T2'], zh: ['仁川机场T1T2', '仁川机场1号和2号航站楼'] },
    'Incheon Airport T1': { ja: ['仁川空港第1ターミナル', '仁川空港1ターミナル', '仁川空港T1'], zh: ['仁川机场1号航站楼', '仁川机场T1', '仁川机场1号'] },
    'Incheon Airport T2': { ja: ['仁川空港第2ターミナル', '仁川空港2ターミナル', '仁川空港T2'], zh: ['仁川机场2号航站楼', '仁川机场T2', '仁川机场2号'] },
    'Gimpo Airport': { ja: ['金浦空港', '金浦国際空港'], zh: ['金浦机场', '金浦国际机场'] },
    'Gimpo Airport Station': { ja: ['金浦空港駅'], zh: ['金浦机场站'] },
    'Busan Station': { ja: ['釜山', '釜山駅', 'プサン駅'], zh: ['釜山', '釜山站'] },
    'Haeundae Beach': { ja: ['海雲台', '海雲台ビーチ'], zh: ['海云台', '海云台海水浴场'] },
    'Gwangalli Beach': { ja: ['広安里', '広安里ビーチ'], zh: ['广安里', '广安里海水浴场'] },
    'Gamcheon Culture Village': { ja: ['甘川文化村', 'カムチョン文化村'], zh: ['甘川文化村'] },
    'Jeju Airport': { ja: ['済州空港', '済州国際空港'], zh: ['济州机场', '济州国际机场'] },
    'Everland': { ja: ['エバーランド'], zh: ['爱宝乐园'] },
    'L7 Myeongdong': { ja: ['L7明洞', 'L7ホテル明洞'], zh: ['L7明洞酒店', 'L7明洞'] },
    'Nine Tree Hotel Myeongdong': { ja: ['ナインツリーホテル明洞'], zh: ['九树酒店明洞', '明洞九树酒店'] },
    'Hotel Skypark Myeongdong': { ja: ['スカイパークホテル明洞'], zh: ['天空花园酒店明洞', '明洞天空花园酒店'] },
    'Ibis Ambassador Seoul Myeongdong': { ja: ['イビスアンバサダーソウル明洞', 'イビス明洞'], zh: ['宜必思大使首尔明洞', '宜必思明洞'] },
    'Lotte Hotel Seoul': { ja: ['ロッテホテルソウル', 'ロッテホテル'], zh: ['乐天酒店首尔', '乐天酒店'] },
    'The Shilla Seoul': { ja: ['ホテル新羅', '新羅ホテル'], zh: ['新罗酒店'] },
    'Josun Palace Seoul Gangnam': { ja: ['朝鮮パレスソウル江南', 'ジョソンパレス'], zh: ['朝鲜皇宫酒店首尔江南', '首尔江南朝鲜皇宫'] },
    'Signiel Seoul': { ja: ['シグニエルソウル'], zh: ['西格尼尔首尔'] },
    'Park Hyatt Seoul': { ja: ['パークハイアットソウル'], zh: ['首尔柏悦酒店'] },
    'Four Seasons Hotel Seoul': { ja: ['フォーシーズンズホテルソウル'], zh: ['首尔四季酒店'] },
    'Fairmont Ambassador Seoul': { ja: ['フェアモントアンバサダーソウル'], zh: ['费尔蒙大使首尔'] },
    'The Plaza Hotel Seoul': { ja: ['ザプラザホテルソウル', 'プラザホテル'], zh: ['广场酒店首尔'] },
    'Restroom': { ja: ['トイレ', 'お手洗い', '化粧室'], zh: ['洗手间', '厕所', '卫生间'] },
    'Convenience store': { ja: ['コンビニ', 'コンビニエンスストア'], zh: ['便利店'] },
    'Pharmacy': { ja: ['薬局', 'ドラッグストア', '薬屋'], zh: ['药店', '药房', '药局'] },
    'Subway station': { ja: ['地下鉄駅', '地下鉄'], zh: ['地铁站', '地铁'] },
    'Taxi stand': { ja: ['タクシー乗り場', 'タクシー'], zh: ['出租车站', '出租车', '的士站'] },
    'Bus stop': { ja: ['バス停'], zh: ['公交车站', '巴士站', '公交站'] },
    'ATM': { ja: ['ATM', '現金自動預払機'], zh: ['自动取款机', '取款机', 'ATM机'] },
    'Luggage locker': { ja: ['ロッカー', 'コインロッカー', '荷物預かり'], zh: ['储物柜', '行李寄存柜', '行李寄存'] },

    /* ---- Food ---- */
    'Bibimbap': { ja: ['ビビンバ'], zh: ['石锅拌饭', '拌饭'] },
    'Kimchi Jjigae': { ja: ['キムチチゲ', 'キムチ鍋'], zh: ['泡菜汤', '泡菜锅'] },
    'Bulgogi': { ja: ['プルコギ'], zh: ['烤牛肉', '韩式烤牛肉'] },
    'Samgyeopsal': { ja: ['サムギョプサル'], zh: ['烤五花肉', '五花肉'] },
    'Korean Fried Chicken': { ja: ['チキン', 'フライドチキン', '韓国チキン'], zh: ['炸鸡', '韩式炸鸡'] },
    'Tteokbokki': { ja: ['トッポッキ'], zh: ['炒年糕'] },
    'Japchae': { ja: ['チャプチェ'], zh: ['杂菜', '韩式粉丝'] },
    'Naengmyeon (cold noodles)': { ja: ['冷麺', '冷めん'], zh: ['冷面', '朝鲜冷面'] },
    'Galbi (beef ribs)': { ja: ['カルビ'], zh: ['排骨', '烤排骨'] },
    'Doenjang Jjigae': { ja: ['テンジャンチゲ', '味噌チゲ'], zh: ['大酱汤'] },
    'Sundubu Jjigae': { ja: ['スンドゥブチゲ', '純豆腐チゲ', 'スンドゥブ'], zh: ['嫩豆腐汤', '豆腐汤'] },
    'Budae Jjigae': { ja: ['プデチゲ', '部隊チゲ'], zh: ['部队汤', '部队锅'] },
    'Samgyetang': { ja: ['サムゲタン', '参鶏湯'], zh: ['参鸡汤', '人参鸡汤'] },
    'Kimbap': { ja: ['キンパ', '海苔巻き'], zh: ['紫菜包饭', '海苔卷'] },
    'Mandu': { ja: ['マンドゥ', '餃子'], zh: ['饺子', '韩式饺子'] },
    'Pajeon': { ja: ['チヂミ', '海鮮チヂミ', 'ネギチヂミ'], zh: ['煎饼', '海鲜煎饼', '葱饼'] },
    'Bossam': { ja: ['ポッサム'], zh: ['菜包肉'] },
    'Jokbal': { ja: ['チョッパル'], zh: ['猪蹄'] },
    'Ramyeon (instant noodles)': { ja: ['ラーメン', 'ラミョン', 'インスタントラーメン'], zh: ['拉面', '方便面', '泡面'] },
    'Bingsu': { ja: ['ピンス', 'かき氷'], zh: ['刨冰', '冰沙'] },
    'Hotteok': { ja: ['ホットク'], zh: ['糖饼', '甜饼'] },
    'Kimchi': { ja: ['キムチ'], zh: ['泡菜'] },
    'Soju': { ja: ['焼酎', 'ソジュ'], zh: ['烧酒'] },
    'Makgeolli': { ja: ['マッコリ'], zh: ['米酒', '马格利酒', '马格利'] },
    'Americano': { ja: ['アメリカーノ', 'アメリカンコーヒー'], zh: ['美式咖啡', '美式'] },
    'Iced Americano': { ja: ['アイスアメリカーノ', 'アイスコーヒー'], zh: ['冰美式', '冰美式咖啡'] },
    'Banana milk': { ja: ['バナナ牛乳', 'バナナミルク'], zh: ['香蕉牛奶'] },

    /* ---- Shopping ---- */
    'Cosmetics': { ja: ['化粧品', 'コスメ'], zh: ['化妆品'] },
    'Skincare': { ja: ['スキンケア', '基礎化粧品'], zh: ['护肤品', '护肤'] },
    'Olive Young': { ja: ['オリーブヤング'], zh: ['欧利芙洋', '奥利芙洋'] },
    'Daiso': { ja: ['ダイソー'], zh: ['大创', '大创百货'] },
    'Clothes': { ja: ['服', '衣類', '洋服'], zh: ['衣服', '服装'] },
    'Shoes': { ja: ['靴', 'シューズ'], zh: ['鞋', '鞋子'] },
    'K-beauty': { ja: ['Kビューティー', '韓国コスメ'], zh: ['韩妆', '韩国化妆品'] },
    'Ginseng': { ja: ['高麗人参', '紅参', '人参'], zh: ['红参', '人参', '高丽参'] },
    'K-pop merch': { ja: ['K-POPグッズ', '韓流グッズ', 'アイドルグッズ'], zh: ['K-pop周边', '韩流周边', '应援棒'] },
    'Perfume': { ja: ['香水'], zh: ['香水'] },
    'Souvenirs': { ja: ['お土産', '土産'], zh: ['纪念品', '伴手礼'] },
    'Snacks': { ja: ['お菓子', 'スナック'], zh: ['零食', '小吃'] },

    /* ---- Symptoms ---- */
    'Fever': { ja: ['熱', '発熱', '熱がある', '高熱'], zh: ['发烧', '发热', '高烧'] },
    'Sore throat': { ja: ['喉の痛み', 'のどの痛み', '喉が痛い'], zh: ['喉咙痛', '嗓子疼', '咽痛'] },
    'Cough': { ja: ['咳', 'せき'], zh: ['咳嗽', '咳'] },
    'Headache': { ja: ['頭痛', '頭が痛い'], zh: ['头痛', '头疼'] },
    'Stomach ache': { ja: ['腹痛', 'お腹が痛い', 'おなかが痛い'], zh: ['肚子痛', '腹痛', '胃痛'] },
    'Diarrhea': { ja: ['下痢'], zh: ['腹泻', '拉肚子'] },
    'Runny nose': { ja: ['鼻水', '鼻水が出る'], zh: ['流鼻涕'] },
    'Allergy': { ja: ['アレルギー'], zh: ['过敏'] },
    'Toothache': { ja: ['歯痛', '歯が痛い'], zh: ['牙痛'] },
    'Hangover': { ja: ['二日酔い'], zh: ['宿醉'] },
    'Dizziness': { ja: ['めまい', 'ふらふらする'], zh: ['头晕', '眩晕'] },
    'Nausea': { ja: ['吐き気', '気持ち悪い', 'むかつき'], zh: ['恶心', '想吐'] },

    /* ---- Emergency ---- */
    'Call an ambulance': { ja: ['救急車', '救急車を呼んでください'], zh: ['救护车', '叫救护车'] },
    'Call the police': { ja: ['警察', '警察を呼んでください'], zh: ['警察', '报警'] },
    'Where is the nearest hospital?': { ja: ['病院', '一番近い病院', '近くの病院'], zh: ['医院', '最近的医院'] },
    "I'm lost": { ja: ['道に迷いました', '迷子'], zh: ['迷路了', '我迷路了'] },
    'Do you speak English?': { ja: ['英語を話せますか'], zh: ['你会说英语吗'] },
    "I'm sick / injured": { ja: ['体調不良', 'けが', '病気'], zh: ['生病', '受伤'] },
    'Where is a pharmacy?': { ja: ['薬局はどこ', '薬局を探しています'], zh: ['药店在哪里', '药房在哪里'] },
    'Help me!': { ja: ['助けて'], zh: ['救命', '帮帮我'] },
    'Take me to the nearest police station': { ja: ['一番近い警察署', '近くの警察署', '警察署まで'], zh: ['去最近的警察局', '最近的警察局'] },
    'I lost my passport': { ja: ['パスポートをなくしました', 'パスポート紛失'], zh: ['护照丢了', '我丢了护照', '护照遗失'] },
    'I lost my wallet': { ja: ['財布をなくしました', '財布紛失'], zh: ['钱包丢了', '我丢了钱包', '钱包遗失'] },
    'I lost my phone': { ja: ['携帯をなくしました', 'スマホをなくしました', '携帯紛失'], zh: ['手机丢了', '我丢了手机', '手机遗失'] },
    'I was robbed': { ja: ['盗まれました', '強盗', '泥棒'], zh: ['我被偷了', '遭抢劫', '被抢了'] },
    'Where is the nearest police station?': { ja: ['警察署はどこ', '交番はどこ', '近くの警察署'], zh: ['警察局在哪里', '最近的警察局在哪里'] },
    'I need a police report': { ja: ['警察の証明書', '被害届'], zh: ['报警回执', '报案证明'] },
    'I need help from my embassy': { ja: ['大使館', '大使館の助け'], zh: ['大使馆', '大使馆的帮助'] }
  };

  function normKey(s) {
    return String(s || '').toLowerCase().replace(/[’']/g, '').replace(/[^0-9a-z\uAC00-\uD7A3]+/g, ' ').trim();
  }
  function escapeRegExp(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }

  var EXACT_INDEX = new Map();
  var PARTIAL_KEYS = [];
  (function buildLexiconIndex() {
    var seenPartial = new Set();
    LEXICON.forEach(function (entry) {
      var keys = [entry.en, entry.ko].concat(entry.aliases || []);
      keys.forEach(function (k) {
        var nk = normKey(k);
        if (!nk) return;
        if (!EXACT_INDEX.has(nk)) EXACT_INDEX.set(nk, entry);
        if (/^[a-z0-9 ]+$/.test(nk) && nk.length >= 3) {
          var sig = nk + '|' + entry.ko;
          if (!seenPartial.has(sig)) {
            seenPartial.add(sig);
            PARTIAL_KEYS.push({ key: nk, entry: entry });
          }
        }
      });
    });
    PARTIAL_KEYS.sort(function (a, b) { return b.key.length - a.key.length; });
  })();

  /* Japanese / Chinese key: full-width forms folded to half-width (６ → 6), then
     everything but letters, digits, kana and Han characters dropped, so
     “明洞駅 6番出口” and “明洞駅6番出口” are the same key. */
  function normCjk(s) {
    var t = String(s || '');
    if (t.normalize) {
      try { t = t.normalize('NFKC'); } catch (e) { /* older engines keep the text as typed */ }
    }
    return t.toLowerCase().replace(/[^0-9a-z\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff]/g, '');
  }
  /* Leftover kana of a word we do not know (明洞のホテル → 明洞). */
  function dropKana(s) {
    return String(s).replace(/[\u3040-\u30ff\u30fc]+/g, ' ').replace(/\s+/g, ' ').trim();
  }

  /* One index serves both scripts: a Japanese word and a Chinese word almost
     never collide, and Han characters are shared anyway. */
  var CJK_INDEX = new Map();
  var CJK_PARTIAL = [];
  (function buildCjkIndex() {
    var byEn = {};
    LEXICON.forEach(function (entry) { if (!byEn[entry.en]) byEn[entry.en] = entry; });
    var seen = new Set();
    Object.keys(CJK_ALIASES).forEach(function (en) {
      var entry = byEn[en];
      if (!entry) return; /* a table line with no matching entry never breaks a lookup */
      var spec = CJK_ALIASES[en];
      (spec.ja || []).concat(spec.zh || []).forEach(function (alias) {
        var nk = normCjk(alias);
        if (!nk) return;
        if (!CJK_INDEX.has(nk)) CJK_INDEX.set(nk, entry);
        var sig = nk + '|' + entry.ko;
        /* A single character only counts as a whole word: 熱はい as in 熱い is not a symptom. */
        if (nk.length >= 2 && !seen.has(sig)) {
          seen.add(sig);
          CJK_PARTIAL.push({ key: nk, entry: entry });
        }
      });
    });
    CJK_PARTIAL.sort(function (a, b) { return b.key.length - a.key.length; });
  })();

  /* 明洞駅6番出口 / 明洞站6号出口, also written with the number in front. */
  var CJK_EXIT_NO = /^(.+?)(\d{1,2})(?:番出口|番の出口|番口|号出口|号口|号出入口|號出口|號口|出口)$/;
  var CJK_EXIT_HEAD = /^(\d{1,2})(?:番出口|番の出口|番口|号出口|号口|号出入口|號出口|號口)(.+)$/;
  var CJK_EXIT_PLAIN = /^(.+?)(?:出口|口)$/;
  /* 熱と喉の痛み · 明洞、弘大 · 明洞 弘大 */
  var CJK_SEPARATORS = /[と、和及，,\/・\s]+/;

  function cjkEntryFor(text) {
    var nk = normCjk(text);
    if (!nk) return null;
    var hit = CJK_INDEX.get(nk);
    if (hit) return hit;
    /* 弘大駅 / 弘大站 → 홍대입구역, even when only the bare name is in the list */
    var station = /(駅|站)$/.exec(nk);
    if (station) {
      hit = CJK_INDEX.get(nk.slice(0, -station[1].length));
      if (hit) {
        if (/역$/.test(hit.ko)) return hit;
        return { ko: hit.ko + '역', ro: hit.ro + '-yeok', en: hit.en };
      }
    }
    return null;
  }

  function cjkLocalize(raw) {
    var text = String(raw || '');
    if (!/[\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff]/.test(text)) return null;
    var n = normCjk(text);
    if (!n) return null;

    var m = CJK_EXIT_NO.exec(n) || CJK_EXIT_HEAD.exec(n);
    if (m) {
      var num = /^\d+$/.test(m[1]) ? m[1] : m[2];
      var placeText = /^\d+$/.test(m[1]) ? m[2] : m[1];
      var place = cjkEntryFor(placeText);
      if (place) {
        return {
          ko: place.ko + ' ' + num + '번 출구',
          ro: place.ro + ' ' + num + '-beon chulgu',
          en: text, kind: 'composed', matched: true, src: 'cjk'
        };
      }
    }

    var exact = cjkEntryFor(n);
    if (exact) return { ko: exact.ko, ro: exact.ro, en: text, kind: 'exact', matched: true, src: 'cjk' };

    /* 明洞駅出口 — an exit without a number */
    m = CJK_EXIT_PLAIN.exec(n);
    if (m) {
      var exitPlace = cjkEntryFor(m[1]);
      if (exitPlace) {
        return {
          ko: exitPlace.ko + ' 출구',
          ro: exitPlace.ro + ' chulgu',
          en: text, kind: 'composed', matched: true, src: 'cjk'
        };
      }
    }

    /* Several names in one line: 熱と喉の痛み, 明洞、弘大 */
    var pieces = [];
    var everyExact = true;
    text.split(CJK_SEPARATORS).forEach(function (seg) {
      var piece = cjkEntryFor(seg);
      if (piece) {
        pieces.push({ ko: piece.ko, ro: piece.ro });
        return;
      }
      var nk = normCjk(seg);
      if (!nk) return;
      var ko = nk, ro = nk, hit = false;
      for (var i = 0; i < CJK_PARTIAL.length; i++) {
        var item = CJK_PARTIAL[i];
        if (ko.indexOf(item.key) === -1) continue;
        ko = ko.split(item.key).join(item.entry.ko);
        ro = ro.split(item.key).join(item.entry.ro);
        hit = true;
      }
      if (hit) {
        pieces.push({ ko: dropKana(ko), ro: dropKana(ro) });
        everyExact = false;
      }
      /* a word we do not know is left out; the bilingual line still shows what was typed */
    });
    if (!pieces.length) return null;

    var koText = pieces.map(function (p) { return p.ko; }).join(' 그리고 ');
    var roText = pieces.map(function (p) { return p.ro; }).join(' geurigo ');
    return {
      ko: cleanKo(koText),
      ro: cleanRo(roText),
      en: text,
      kind: everyExact && pieces.length > 1 ? 'composed' : 'mixed',
      matched: true,
      src: 'cjk'
    };
  }

  function keyRegex(key) {
    var body = key.split(' ').map(escapeRegExp).join('[\\s\\-\\/&]+');
    return new RegExp('(^|[^0-9A-Za-z\uAC00-\uD7A3])(' + body + ')(?=$|[^0-9A-Za-z\uAC00-\uD7A3])', 'gi');
  }
  function cleanKo(s) {
    return s.replace(/[ \t]{2,}/g, ' ').replace(/\s+([,.!?])/g, '$1').trim();
  }
  function cleanRo(s) {
    return s.replace(/[ \t]{2,}/g, ' ').replace(/\s+([,.!?])/g, '$1').trim();
  }

  var EXIT_TAIL = /^(.*?)(?:\s+station|\s+stn\.?)?\s*[,\s]*exit\s*#?\s*(\d{1,2})\s*$/i;
  var EXIT_HEAD = /^exit\s*#?\s*(\d{1,2})\s*[,\s]+(.+)$/i;

  /* Approximate Revised-Romanization-style transliteration for Korean typed by hand.
     A study hint only — Latin letters, digits and punctuation pass through unchanged. */
  var ROM_INITIAL = ['g', 'kk', 'n', 'd', 'tt', 'r', 'm', 'b', 'pp', 's', 'ss', '', 'j', 'jj', 'ch', 'k', 't', 'p', 'h'];
  var ROM_MEDIAL = ['a', 'ae', 'ya', 'yae', 'eo', 'e', 'yeo', 'ye', 'o', 'wa', 'wae', 'oe', 'yo', 'u', 'wo', 'we', 'wi', 'yu', 'eu', 'ui', 'i'];
  var ROM_FINAL = ['', 'k', 'kk', 'ks', 'n', 'nj', 'nh', 't', 'l', 'lk', 'lm', 'lb', 'ls', 'lt', 'lp', 'lh', 'm', 'p', 'ps', 't', 't', 'ng', 't', 't', 'k', 't', 'p', 't'];
  function romanizeHangul(text) {
    var out = '';
    for (var i = 0; i < text.length; i++) {
      var ch = text.charCodeAt(i);
      if (ch >= 0xAC00 && ch <= 0xD7A3) {
        var idx = ch - 0xAC00;
        var initial = Math.floor(idx / 588);
        var medial = Math.floor((idx % 588) / 28);
        var finalIdx = idx % 28;
        out += ROM_INITIAL[initial] + ROM_MEDIAL[medial] + ROM_FINAL[finalIdx];
      } else {
        out += text.charAt(i);
      }
    }
    return out.replace(/\s+/g, ' ').trim();
  }

  function localize(rawInput) {
    var raw = String(rawInput || '').trim();
    if (!raw) return { ko: '', ro: '', en: '', kind: 'empty', matched: false };

    /* Already Korean: use as typed, with an approximate pronunciation hint */
    if (/[\uAC00-\uD7A3]/.test(raw)) {
      return { ko: raw, ro: romanizeHangul(raw), en: '', kind: 'korean', matched: true };
    }

    /* Japanese / Simplified Chinese: 明洞駅6番出口, 首尔站, 熱と喉の痛み */
    var cjk = cjkLocalize(raw);
    if (cjk) return cjk;

    /* "Myeongdong Station Exit 6" / "Exit 6, Myeongdong Station" */
    var m = EXIT_TAIL.exec(raw) || EXIT_HEAD.exec(raw);
    if (m) {
      var num = /^\d+$/.test(m[1]) ? m[1] : m[2];
      var placeRaw = /^\d+$/.test(m[1]) ? m[2] : m[1];
      var placeCandidates = [EXACT_INDEX.get(normKey(placeRaw)), EXACT_INDEX.get(normKey(placeRaw + ' station')), EXACT_INDEX.get(normKey(placeRaw + ' stn'))];
      var place = null;
      for (var c = 0; c < placeCandidates.length; c++) {
        if (placeCandidates[c] && /역$/.test(placeCandidates[c].ko)) { place = placeCandidates[c]; break; }
      }
      if (place) {
        return { ko: place.ko + ' ' + num + '번 출구', ro: place.ro + ' ' + num + '-beon chulgu', en: raw, kind: 'composed', matched: true };
      }
    }

    var exact = EXACT_INDEX.get(normKey(raw));
    if (exact) return { ko: exact.ko, ro: exact.ro, en: raw, kind: 'exact', matched: true };

    /* Mixed input: swap every known English phrase (longest first) */
    var koText = raw;
    var roText = raw;
    var changed = false;
    for (var i = 0; i < PARTIAL_KEYS.length; i++) {
      var item = PARTIAL_KEYS[i];
      var re = keyRegex(item.key);
      if (koText.search(re) !== -1) {
        koText = koText.replace(re, function (match, pre) { return pre + item.entry.ko; });
        var re2 = keyRegex(item.key);
        roText = roText.replace(re2, function (match, pre) { return pre + item.entry.ro; });
        changed = true;
      }
    }
    if (changed) {
      koText = cleanKo(koText.replace(/\s+and\s+/gi, ' 그리고 '));
      roText = cleanRo(roText.replace(/\s+and\s+/gi, ' geurigo '));
      return { ko: koText, ro: roText, en: raw, kind: 'mixed', matched: true };
    }

    /* Unknown English: keep it, but flag it honestly in the UI */
    return { ko: '“' + raw + '”', ro: '', en: raw, kind: 'raw', matched: false };
  }

  function tagSuggestions(tag, onlyList) {
    if (onlyList && onlyList.length) {
      var lookup = new Map();
      LEXICON.forEach(function (e) { if (e.tag === tag) lookup.set(e.en, e); });
      return onlyList.map(function (en) { return lookup.get(en); }).filter(Boolean);
    }
    return LEXICON.filter(function (e) { return e.tag === tag; });
  }

  /* ------------------------------------------------------------------------
   * 4. Action Card presets
   * ---------------------------------------------------------------------- */
  function joinSentence(base, mods) {
    var ko = base.ko, ro = base.ro, en = base.en;
    (mods || []).forEach(function (m) {
      ko += ' ' + m.ko;
      ro += ' ' + m.ro;
      en += ' ' + m.en;
    });
    return { ko: cleanKo(ko), ro: cleanRo(ro), en: cleanRo(en) };
  }

  var PRESETS = [
    {
      id: 'taxi',
      icon: '🚕',
      name: 'Taxi',
      koLabel: '기사님',
      kicker: 'TAXI · SHOW THIS TO THE DRIVER',
      inputLabel: 'Where to?',
      defaultValue: 'Myeongdong Station Exit 6',
      defaultValues: { ko: '명동역 6번 출구', ja: '明洞駅6番出口', zh: '明洞站6号出口' },
      placeholder: 'e.g. Myeongdong Station Exit 6',
      inputHint: 'Type a place in English — well-known spots become Korean automatically. “Exit 6” works too.',
      suggestionTag: 'place',
      suggestions: ['Myeongdong Station', 'Hongdae', 'Seoul Station', 'Gangnam Station', 'Itaewon Station', 'N Seoul Tower', 'Gyeongbokgung Palace', 'Dongdaemun Design Plaza (DDP)', 'Incheon Airport T1', 'Incheon Airport T2', 'Incheon Airport T1/T2', 'L7 Myeongdong', 'Lotte Hotel Seoul', 'Nine Tree Hotel Myeongdong'],
      mapLookup: true,
      mapHint: 'Look up this place on NAVER Map',
      mods: [
        { id: 'card', label: '💳 Foreign card', ko: '해외 카드로 결제할게요.', ro: 'Haeoe kadeuro gyeoljehalgeyo.', en: "I'll pay with my foreign card." },
        { id: 'receipt', label: '🧾 Receipt', ko: '영수증 주세요.', ro: 'Yeongsujeung juseyo.', en: 'A receipt, please.' },
        { id: 'door', label: '🚪 Stop at entrance', ko: '입구 앞에 세워주세요.', ro: 'Ipgu ape sewojuseyo.', en: 'Please stop right at the entrance.' },
        { id: 'trunk', label: '🧳 Trunk', ko: '트렁크 열어 주세요.', ro: 'Teureongkeu yeoreo juseyo.', en: 'Please open the trunk.' }
      ],
      defaultMods: [],
      note: 'Tipping is not expected — pay what the meter shows. At the airport, use the official taxi stands only.',
      build: function (v, mods) {
        return joinSentence({
          ko: '기사님, ' + v.ko + koParticle(v.ko) + ' 가주세요.',
          ro: 'Gisanim, ' + v.ro + '-' + roParticle(v.ko) + ' gajuseyo.',
          en: v.en ? 'Driver, please take me to ' + v.en + '.' : ''
        }, mods);
      }
    },
    {
      id: 'food',
      icon: '🍲',
      name: 'Restaurant',
      koLabel: '식당',
      kicker: 'RESTAURANT · SHOW THIS TO THE STAFF',
      inputLabel: 'What would you like to order?',
      defaultValue: 'Bibimbap',
      defaultValues: { ko: '비빔밥', ja: 'ビビンバ', zh: '石锅拌饭' },
      placeholder: 'e.g. Bibimbap',
      inputHint: 'Pick a dish below or type your own. Add spice and allergy notes with the pills.',
      suggestionTag: 'dish',
      suggestions: ['Bibimbap', 'Kimchi Jjigae', 'Bulgogi', 'Samgyeopsal', 'Korean Fried Chicken', 'Tteokbokki', 'Japchae', 'Naengmyeon (cold noodles)', 'Kimbap', 'Samgyetang', 'Sundubu Jjigae', 'Mandu'],
      mapLookup: false,
      mods: [
        { id: 'mild', label: '🌶️ Not spicy', ko: '안 맵게 해주세요.', ro: 'An maepge haejuseyo.', en: 'Not spicy, please.' },
        { id: 'nopork', label: '🐷 No pork', ko: '돼지고기는 빼주세요.', ro: 'Dwaejigogineun ppaejuseyo.', en: 'No pork, please.' },
        { id: 'nut', label: '🥜 Nut allergy', ko: '견과류 알레르기가 있어요.', ro: 'Gyeongwaryu allereugiga isseoyo.', en: 'I have a nut allergy.' },
        { id: 'shellfish', label: '🦐 Shellfish allergy', ko: '갑각류 알레르기가 있어요.', ro: 'Gapgangnyu allereugiga isseoyo.', en: 'I have a shellfish allergy.' },
        { id: 'veg', label: '🥦 Vegetarian', ko: '채식으로 주문할 수 있을까요?', ro: 'Chaesigeuro jumunhal su isseulkkayo?', en: 'Can I order a vegetarian option?' },
        { id: 'water', label: '💧 Water & plates', ko: '물이랑 앞접시 주세요.', ro: 'Murirang apjeopsi juseyo.', en: 'Water and extra plates, please.' }
      ],
      defaultMods: [],
      note: 'For a severe allergy, also show the allergy sentence on screen — orders can get lost in translation.',
      build: function (v, mods) {
        return joinSentence({
          ko: '저기요, ' + v.ko + ' 하나 주문할게요.',
          ro: 'Jeogiyo, ' + v.ro + ' hana jumunhalgeyo.',
          en: v.en ? "Excuse me, I'd like to order " + v.en + ', please.' : ''
        }, mods);
      }
    },
    {
      id: 'delivery',
      icon: '🛵',
      name: 'Delivery',
      koLabel: '배달',
      kicker: 'DELIVERY · SHOW THIS TO THE RIDER',
      inputLabel: 'Delivery address or building details',
      defaultValue: 'My Hotel, Room 504',
      defaultValues: { ko: '호텔 504호', ja: 'ホテル 504号室', zh: '酒店 504号房' },
      placeholder: 'e.g. Hotel name, Room 504',
      inputHint: 'A Korean road-name address works best — copy it from your booking, then add the room number.',
      suggestionTag: null,
      suggestions: [],
      mapLookup: true,
      mapHint: 'Look up this address on NAVER Map',
      mods: [
        { id: 'lobby', label: '🏨 Leave at lobby', ko: '1층 로비에 맡겨주세요. 도착하면 연락 주세요.', ro: 'Ilcheung robie matgyeojuseyo. Dochakhamyeon yeollak juseyo.', en: 'Please leave it at the 1st-floor lobby and call me when you arrive.' },
        { id: 'door', label: '🚪 Leave at door', ko: '문 앞에 두고 벨 눌러주세요.', ro: 'Mun ape dugo bel nulleojuseyo.', en: 'Please leave it at the door and ring the bell.' },
        { id: 'desk', label: '🛎️ Front desk', ko: '프런트 데스크에 맡겨주세요.', ro: 'Peureonteu deseu-e matgyeojuseyo.', en: 'Please leave it with the front desk.' },
        { id: 'call', label: '📞 Call on arrival', ko: '도착하시면 전화 주세요.', ro: 'Dochakhasimyeon jeonhwa juseyo.', en: 'Please call me when you arrive.' }
      ],
      defaultMods: ['lobby'],
      note: 'Baemin guest orders have no in-app chat — the rider may call the number you verified, so keep it reachable.',
      build: function (v, mods) {
        return joinSentence({
          ko: '배달 주소는 ' + v.ko + '입니다.',
          ro: 'Baedal juseoneun ' + v.ro + 'imnida.',
          en: v.en ? 'Delivery address: ' + v.en + '.' : ''
        }, mods);
      }
    },
    {
      id: 'shop',
      icon: '🛍️',
      name: 'Tax-Free & Shopping',
      koLabel: '결제·면세',
      kicker: 'CHECKOUT · SHOW THIS AT THE COUNTER',
      inputLabel: 'Item or store (optional)',
      defaultValue: 'Cosmetics',
      defaultValues: { ko: '화장품', ja: '化粧品', zh: '化妆品' },
      placeholder: 'e.g. Cosmetics / Olive Young',
      inputHint: 'Type what you are buying or the store name — common items turn into Korean.',
      suggestionTag: 'shop',
      suggestions: ['Cosmetics', 'Skincare', 'Olive Young', 'Daiso', 'Clothes', 'Shoes', 'K-beauty', 'Ginseng', 'K-pop merch', 'Perfume', 'Souvenirs'],
      mapLookup: true,
      mapHint: 'Find the store on NAVER Map',
      mods: [
        { id: 'tax', label: '🛂 Tax refund', ko: '즉시 면세 환급 되나요? 여권 여기 있습니다.', ro: 'Jeuksi myeonse hwanggeup doemnayo? Yeogwon yeogi isseumnida.', en: "Can I get an instant tax refund? Here's my passport." },
        { id: 'card', label: '💳 Foreign card', ko: '해외 카드로 결제할 수 있나요?', ro: 'Haeoe kadeuro gyeoljehal su innayo?', en: 'Can I pay with a foreign card?' },
        { id: 'bag', label: '🛍️ Bag, please', ko: '쇼핑백 하나 주세요.', ro: 'Syopingbaek hana juseyo.', en: 'A shopping bag, please.' },
        { id: 'receipt', label: '🧾 Receipt', ko: '영수증 주세요.', ro: 'Yeongsujeung juseyo.', en: 'A receipt, please.' }
      ],
      defaultMods: ['tax'],
      note: 'Spend ₩15,000+ at a shop with a “Tax Free” sign and bring your passport. Not every store offers instant refunds.',
      build: function (v, mods) {
        return joinSentence({
          ko: '안녕하세요, ' + v.ko + ' 계산할게요.',
          ro: 'Annyeonghaseyo, ' + v.ro + ' gyesanhalgeyo.',
          en: v.en ? "Hello, I'd like to pay for " + v.en + '.' : ''
        }, mods);
      }
    },
    {
      id: 'pharmacy',
      icon: '💊',
      name: 'Pharmacy & Emergency',
      koLabel: '약국·비상',
      kicker: 'PHARMACY · SHOW THIS TO THE PHARMACIST',
      modes: [
        {
          id: 'pharmacy',
          label: '💊 At the pharmacy',
          kicker: 'PHARMACY · SHOW THIS TO THE PHARMACIST',
          medical: true,
          inputLabel: 'Symptom or request',
          defaultValue: 'Fever and sore throat',
          defaultValues: { ko: '열이 나고 목이 아파요', ja: '熱とのどの痛み', zh: '发烧和喉咙痛' },
          placeholder: 'e.g. Fever and sore throat',
          inputHint: 'Combine symptoms with “and” — common ones are translated. Pick suggestions below.',
          suggestionTag: 'symptom',
          suggestions: ['Fever', 'Sore throat', 'Cough', 'Headache', 'Stomach ache', 'Diarrhea', 'Runny nose', 'Allergy'],
          mods: [
            { id: 'recommend', label: '💊 Recommend medicine', ko: '이 증상에 맞는 약을 추천해 주세요.', ro: 'I jeungsange manneun yageul chucheonhae juseyo.', en: 'Please recommend something for these symptoms.', defaultOn: true },
            { id: 'noallergy', label: '✅ No medicine allergies', ko: '약 알레르기는 없어요.', ro: 'Yak allereugineun eopseoyo.', en: 'I have no medicine allergies.' },
            { id: 'english', label: '🗣️ English, please', ko: '영어 할 수 있으세요?', ro: 'Yeongeo hal su isseuseyo?', en: 'Do you speak English?' }
          ],
          defaultMods: ['recommend'],
          note: 'This only helps you talk to a pharmacist — it is not medical advice. In an emergency, switch to Emergency and call 119.',
          build: function (v, mods) {
            return joinSentence({
              ko: '약사님, ' + v.ko + '.',
              ro: 'Yaksanim, ' + v.ro + '.',
              en: v.en ? 'To the pharmacist — ' + v.en + '.' : ''
            }, mods);
          }
        },
        {
          id: 'emergency',
          label: '🚨 Emergency',
          kicker: 'EMERGENCY · SHOW THIS TO ANYONE NEARBY',
          inputLabel: 'Situation',
          defaultValue: 'Call an ambulance',
          defaultValues: { ko: '119 구급차를 불러주세요', ja: '救急車を呼んでください', zh: '叫救护车' },
          placeholder: 'e.g. Call an ambulance',
          inputHint: 'Choose a phrase below, or type a short request. Emergency calls are free.',
          suggestionTag: 'emergency',
          suggestions: ['Call an ambulance', 'Call the police', 'Where is the nearest hospital?', "I'm lost", 'Do you speak English?', "I'm sick / injured", 'Where is a pharmacy?'],
          mods: [
            { id: 'police', label: '🚓 Call the police', ko: '경찰을 불러주세요!', ro: 'Gyeongchareul bulleo juseyo!', en: 'Please call the police!' },
            { id: 'hospital', label: '🏥 Nearest hospital', ko: '가장 가까운 병원이 어디예요?', ro: 'Gajang gakkaun byeongwoni eodiyeyo?', en: 'Where is the nearest hospital?' },
            { id: 'injury', label: '🩹 I am injured', ko: '다쳤어요. 도와주세요.', ro: 'Dacheosseoyo. Dowaijuseyo.', en: "I'm injured — please help." },
            { id: 'lost', label: '🧭 I am lost', ko: '길을 잃었어요. 도와주세요.', ro: 'Gireul ireosseoyo. Dowaijuseyo.', en: "I'm lost — please help." }
          ],
          defaultMods: [],
          emergency: true,
          medical: true,
          note: 'Call 119 for an ambulance or fire, 112 for police. 1330 is the 24/7 travel hotline with free English interpretation.',
          build: function (v, mods) {
            return joinSentence({
              ko: v.ko,
              ro: v.ro,
              en: v.en ? v.en : ''
            }, mods);
          }
        }
      ]
    },
    {
      id: 'hospital',
      icon: '🏥',
      name: 'Hospital & Clinic',
      koLabel: '병원',
      kicker: 'CLINIC · SHOW THIS AT THE RECEPTION DESK',
      medical: true,
      inputLabel: 'Main symptom (optional)',
      defaultValue: 'Fever and sore throat',
      defaultValues: { ko: '열이 나고 목이 아파요', ja: '熱とのどの痛み', zh: '发烧和喉咙痛' },
      placeholder: 'e.g. Fever and sore throat',
      inputHint: 'Describe the symptom — common ones are translated. Add your insurance and receipt requests with the pills.',
      suggestionTag: 'symptom',
      suggestions: ['Fever', 'Sore throat', 'Cough', 'Headache', 'Stomach ache', 'Diarrhea', 'Allergy', 'Hangover'],
      mapLookup: false,
      mods: [
        { id: 'insurance', label: '🛡️ Passport & insurance', ko: '여권과 여행자 보험이 있습니다.', ro: 'Yeogwon-gwa yeohaengja boheomi isseumnida.', en: 'I have my passport and travel insurance.' },
        { id: 'english', label: '🗣️ English-speaking doctor', ko: '영어를 하실 수 있는 의사 선생님을 만나고 싶습니다.', ro: 'Yeongeoreul hasil su inneun uisa seonsaengnimeul mannago sipseumnida.', en: 'I would like to see a doctor who speaks English.' },
        { id: 'receipt', label: '🧾 Receipt & breakdown', ko: '진료비 영수증과 세부내역서를 주세요.', ro: 'Jinryobi yeongsujeunggwa sebunnaeyeokseoreul juseyo.', en: 'Please give me the receipt and the itemized statement.' },
        { id: 'cash', label: '💳 Can I pay by card?', ko: '해외 카드로 결제할 수 있나요?', ro: 'Haeoe kadeuro gyeoljehal su innayo?', en: 'Can I pay with a foreign card?' }
      ],
      defaultMods: ['insurance'],
      note: 'For anything serious call 119 (ambulance, free) or 1339 (24h medical advice; English via 1330). Bring your passport and insurance details.',
      build: function (v, mods) {
        var koBase = v.matched ? '안녕하세요, ' + v.ko + '. 진료 받으러 왔습니다.' : '안녕하세요, 몸이 아파서 진료 받으러 왔습니다.';
        var roBase = v.matched ? 'Annyeonghaseyo, ' + v.ro + '. Jinryo badeureo wasseumnida.' : 'Annyeonghaseyo, momi apaseo jinryo badeureo wasseumnida.';
        var enBase = v.en ? 'Hello, ' + v.en + '. I’m here to see a doctor.' : 'Hello, I’m sick and need to see a doctor.';
        return joinSentence({ ko: koBase, ro: roBase, en: enBase }, mods);
      }
    },
    {
      id: 'police',
      icon: '🚓',
      name: 'Police & Lost',
      koLabel: '경찰·분실',
      kicker: 'POLICE · SHOW THIS TO ANYONE NEARBY',
      inputLabel: 'What happened?',
      defaultValue: 'Call the police',
      defaultValues: { ko: '경찰을 불러주세요!', ja: '警察を呼んでください', zh: '报警' },
      placeholder: 'e.g. I lost my passport',
      inputHint: 'Choose a phrase below, or type a short request. Police calls are free.',
      suggestionTag: 'emergency',
      suggestions: ['Call the police', 'Take me to the nearest police station', 'I lost my passport', 'I lost my wallet', 'I lost my phone', 'I was robbed', 'Where is the nearest police station?', "I'm lost"],
      mapLookup: false,
      mods: [
        { id: 'report', label: '📄 Police report', ko: '경찰 신고서가 필요해요.', ro: 'Gyeongchal singoseoga piryohaeyo.', en: 'I need a police report.' },
        { id: 'embassy', label: '🛂 My embassy', ko: '대사관의 도움이 필요해요.', ro: 'Daesagwan-ui doumi piryohaeyo.', en: 'I need help from my embassy.' },
        { id: 'english', label: '🗣️ English, please', ko: '영어 할 수 있으세요?', ro: 'Yeongeo hal su isseuseyo?', en: 'Do you speak English?' }
      ],
      defaultMods: [],
      emergency: true,
      callKind: 'police',
      medical: true,
      note: 'Police number: 112. For an ambulance or fire, call 119. 1330 is the 24/7 travel hotline with free English interpretation.',
      build: function (v, mods) {
        return joinSentence({
          ko: v.ko,
          ro: v.ro,
          en: v.en ? v.en : ''
        }, mods);
      }
    },
    {
      id: 'restroom',
      icon: '🚻',
      name: 'Restroom',
      koLabel: '화장실',
      kicker: 'RESTROOM · SHOW THIS TO STAFF OR PASSERSBY',
      inputLabel: 'What do you need?',
      defaultValue: 'Nearest restroom',
      defaultValues: { ko: '가장 가까운 화장실', ja: 'トイレ', zh: '洗手间' },
      placeholder: 'e.g. Nearest restroom',
      inputHint: 'Show this to cafe staff, shop clerks, or station attendants. Many Korean building restrooms use a door keypad code.',
      suggestionTag: 'restroom',
      suggestions: ['Nearest restroom', 'Door code', 'Subway restroom', 'Baby changing'],
      mapLookup: true,
      mods: [
        { id: 'code', label: '🔑 Door code?', ko: '혹시 화장실 비밀번호가 있나요?', ro: 'Hoksi hwajangsil bimilbeonhoga innayo?', en: 'Is there a restroom door code?' },
        { id: 'key', label: '🗝️ Need a key?', ko: '화장실 열쇠가 필요한가요?', ro: 'Hwajangsil yeolsoega piryohangayo?', en: 'Do I need a key for the restroom?' },
        { id: 'accessible', label: '♿ Accessible', ko: '장애인 화장실은 어디 있나요?', ro: 'Jangaein hwajangsireun eodi innayo?', en: 'Where is the accessible restroom?' },
        { id: 'tissue', label: '🧻 Need tissue', ko: '휴지가 없는데 혹시 받을 수 있을까요?', ro: 'Hyujiga eomneunde hoksi badeul su isseulkkayo?', en: 'There is no toilet paper—could I get some?' }
      ],
      defaultMods: ['code'],
      note: 'Subway stations and department stores in Korea have clean, free restrooms. Cafe receipts often print the restroom door code at the bottom.',
      build: function (_v, mods) {
        return joinSentence({
          ko: '실례지만 화장실이 어디에 있나요?',
          ro: 'Sillyejiman hwajangsiri eodie innayo?',
          en: 'Excuse me, where is the restroom?'
        }, mods);
      }
    },
    {
      id: 'walking',
      icon: '🚶',
      name: 'Walking',
      koLabel: '걸어가기',
      kicker: 'WALKING · ASK FOR DIRECTIONS ON FOOT',
      inputLabel: 'Where are you walking to?',
      defaultValue: 'Myeongdong Station Exit 6',
      defaultValues: { ko: '명동역 6번 출구', ja: '明洞駅6番出口', zh: '明洞站6号出口' },
      placeholder: 'e.g. Hongdae, Subway exit, Olive Young',
      inputHint: 'Ask someone nearby or tap the NAVER Map button below for walking directions (Google Maps walking does not work in Korea).',
      suggestionTag: 'place',
      suggestions: ['Myeongdong Station Exit 6', 'Hongdae', 'Seoul Station', 'Olive Young', 'Gyeongbokgung'],
      mapLookup: true,
      mods: [
        { id: 'minutes', label: '⏱️ How many mins?', ko: '걸어서 몇 분 정도 걸리나요?', ro: 'Georeoseo myeot bun jeongdo geollina-yo?', en: 'About how many minutes on foot?' },
        { id: 'point', label: '👉 Point on map', ko: '지도에서 방향만 가리켜 주시겠어요?', ro: 'Jidoeseo banghyangman garikyeo jusigesseoyo?', en: 'Could you point the direction on the map?' },
        { id: 'subway', label: '🚇 Subway entrance', ko: '가장 가까운 지하철 출구가 어디인가요?', ro: 'Gajang gakkaun jihacheol chulguga eodi-ingayo?', en: 'Where is the nearest subway entrance?' },
        { id: 'busstop', label: '🚌 Bus stop', ko: '버스 정류장은 어디에 있나요?', ro: 'Beoseu jeongnyujangeun eodie innayo?', en: 'Where is the bus stop?' }
      ],
      defaultMods: ['minutes'],
      note: 'Google Maps walking routes are disabled in Korea. Tap "Look up this place on NAVER Map" below for turn-by-turn walking directions.',
      build: function (v, mods) {
        var koBase = v.matched ? '실례지만 ' + v.ko + ' 쪽으로 걸어가려면 어느 방향인가요?' : '실례지만 여기로 걸어가려면 어느 방향인가요?';
        var roBase = v.matched ? 'Sillyejiman ' + v.ro + ' jjogeuro georeogaryeomyeon eoneu banghyang-ingayo?' : 'Sillyejiman yeogiro georeogaryeomyeon eoneu banghyang-ingayo?';
        var enBase = v.en ? 'Excuse me, which way do I walk to get to ' + v.en + '?' : 'Excuse me, which way do I walk to get here?';
        return joinSentence({ ko: koBase, ro: roBase, en: enBase }, mods);
      }
    }
  ];

  /* ------------------------------------------------------------------------
   * 5. App directory data (checked December 2026)
   * ---------------------------------------------------------------------- */
  var APP_CATEGORIES = [
    { id: 'all', label: 'All' },
    { id: 'transit', label: 'Getting around' },
    { id: 'food', label: 'Food & booking' },
    { id: 'money', label: 'Money & shopping' },
    { id: 'tools', label: 'Essentials' }
  ];

  var APPS = [
    {
      id: 'naver-map',
      icon: '🗺️',
      name: 'NAVER Map',
      ko: '네이버 지도',
      category: 'transit',
      categoryLabel: 'Getting around',
      verdict: 'Your #1 map in Korea — Google Maps walking directions are unreliable here.',
      badges: [
        { tone: 'ok', text: 'English UI' },
        { tone: 'ok', text: 'No Korean number needed' },
        { tone: 'ok', text: 'Passport verification (Jun 2026)' }
      ],
      caveat: 'Maps, search and directions work with no login. To book, order or pay through NAVER Map, verify your identity with your passport (photo of the passport + face check) — no Korean phone needed. The shop must also allow foreign bookings.',
      steps: [
        'Install “NAVER Map” (NAVER Corp.) — no account is needed for maps and directions.',
        'Open the menu (≡) → Settings → Language → English.',
        'Search places in English, or paste a Korean address copied from your booking.',
        'Star your hotel and daily stops to save them (needs a NAVER login).',
        'To book or pay in-app: Profile → Passport Verification → photograph your passport and complete the face check.'
      ],
      links: {
        ios: 'https://apps.apple.com/app/id311867728',
        android: 'https://play.google.com/store/apps/details?id=com.nhn.android.nmap',
        web: 'https://map.naver.com'
      }
    },
    {
      id: 'k-ride',
      icon: '🚕',
      name: 'k.ride',
      ko: '케이라이드',
      category: 'transit',
      categoryLabel: 'Getting around',
      verdict: 'The taxi app built for visitors — no Kakao account, no Korean number.',
      badges: [
        { tone: 'ok', text: 'English UI (+ JP / CN)' },
        { tone: 'ok', text: 'No Korean number' },
        { tone: 'ok', text: 'Foreign cards · Alipay+ · WeChat Pay' }
      ],
      caveat: 'Kakao Mobility’s global app. Sign up with Google, Apple or email and your home phone number; add a foreign credit/debit card or mobile wallet. Destination search and driver chat translate 133 languages automatically.',
      steps: [
        'Install k.ride (developer: Kakao Mobility Corp.).',
        'Sign up with Google, Apple or email — a Kakao account is not needed.',
        'Add a foreign credit/debit card, Alipay+ or WeChat Pay.',
        'Enter your destination in English; the request and chat are translated for the driver.',
        'Check the estimated fare before calling, then pay automatically when the ride ends.'
      ],
      links: {
        ios: 'https://apps.apple.com/app/id6474654222',
        android: 'https://play.google.com/store/apps/details?id=com.kakaomobility.kride',
        web: 'https://kride.kakaomobility.com/'
      }
    },
    {
      id: 'baemin',
      icon: '🍜',
      name: 'Baemin',
      ko: '배달의민족',
      category: 'food',
      categoryLabel: 'Food & booking',
      verdict: 'Korea’s biggest food delivery app — now in English, with foreign cards.',
      badges: [
        { tone: 'ok', text: 'English / 中文 / 日本語 UI (Feb 2026)' },
        { tone: 'ok', text: 'Foreign cards · Apple Pay (Jun 2026)' },
        { tone: 'warn', text: 'Guest order: SMS code to your home number' }
      ],
      caveat: 'Foreigners order as a guest: verify by SMS with your home number (use a SIM that can receive texts — data-only eSIMs cannot). In-app chat is not available to guests, so use the Delivery action card for lobby or door instructions.',
      steps: [
        'Install Baemin (developer: WoowaBrothers).',
        'Set the language to English — it follows your phone language, or set it per app in phone settings.',
        'Enter your hotel’s Korean road-name address + room number.',
        'Add items, then close the login popup and continue as a guest — verify the SMS sent to your home number.',
        'Pay with a foreign card, Apple Pay (foreign Visa / Mastercard / JCB / Amex), Alipay+ or WeChat Pay.',
        'Keep your phone reachable — the rider may call you.'
      ],
      links: {
        ios: 'https://apps.apple.com/app/id378084485',
        android: 'https://play.google.com/store/apps/details?id=com.sampleapp',
        web: 'https://www.baemin.com/global'
      }
    },
    {
      id: 'catchtable',
      icon: '🍽️',
      name: 'CATCHTABLE: Book Restaurants',
      ko: '캐치테이블 글로벌',
      category: 'food',
      categoryLabel: 'Food & booking',
      verdict: 'Reserve or join the waitlist at hot restaurants — no Korean phone number.',
      badges: [
        { tone: 'ok', text: '20 languages' },
        { tone: 'ok', text: 'No Korean number' },
        { tone: 'ok', text: 'Foreign-card deposits' },
        { tone: 'warn', text: 'Install “CATCHTABLE: Book Restaurants” — not the Korean-only app' }
      ],
      caveat: 'The visitor version is listed as “CATCHTABLE: Book Restaurants” by WAD corp. The Korean-language “캐치테이블” app needs Korean identity verification. Some restaurants only run on-site waitlists; deposits and cancellation terms are set by each restaurant.',
      steps: [
        'Install “CATCHTABLE: Book Restaurants” (developer: WAD corp) — not the Korean-only app.',
        'Sign up with email, Google, Apple or LINE; enter your name as written in your passport.',
        'Search restaurants in English and check whether the venue takes reservations or a remote waitlist.',
        'Reserve (deposit by foreign card if required) or join the remote waitlist.',
        'Arrive on time and show your booking from “My Dining”.'
      ],
      links: {
        ios: 'https://apps.apple.com/app/id1639046576',
        android: 'https://play.google.com/store/apps/details?id=kr.co.catchtable.global.catchtable_global',
        web: 'https://www.catchtable.net/'
      }
    },
    {
      id: 'wowpass',
      icon: '💳',
      name: 'WOWPASS',
      ko: '와우패스',
      category: 'money',
      categoryLabel: 'Money & shopping',
      verdict: 'Prepaid card + T-money in one — top up with foreign cards, use it almost anywhere.',
      badges: [
        { tone: 'ok', text: 'English UI' },
        { tone: 'ok', text: 'No Korean number (passport kiosk)' },
        { tone: 'ok', text: 'Foreign-card top-ups' },
        { tone: 'warn', text: 'T-money balance is separate — transfer it in the app' }
      ],
      caveat: 'A prepaid KRW card for foreign visitors with a T-money transit balance built in (topped up separately). Get the card at a WOW Exchange kiosk with your passport, then top it up with a foreign card in the app or KRW cash at a kiosk. Machines at Incheon Airport take KRW cash only — no exchange or withdrawal there.',
      steps: [
        'Find a WOW Exchange kiosk (airports, subway stations, hotels, convenience stores).',
        'Scan your passport at the kiosk to issue the card.',
        'Install the WOWPASS app and register your card (passport needed).',
        'Top up the WOWPASS balance with a foreign card in the app — or KRW cash at a kiosk.',
        'For subways and buses, top up or transfer money into the separate T-money balance.'
      ],
      links: {
        ios: 'https://apps.apple.com/app/id1626691440',
        android: 'https://play.google.com/store/apps/details?id=com.wow.wowpass',
        web: 'https://www.wowpass.io/en'
      }
    },
    {
      id: 'papago',
      icon: '🈯',
      name: 'Papago',
      ko: '파파고',
      category: 'tools',
      categoryLabel: 'Essentials',
      verdict: 'Korea’s best free translator — download the offline Korean pack before you fly.',
      badges: [
        { tone: 'ok', text: '14 languages' },
        { tone: 'ok', text: 'No Korean number' },
        { tone: 'ok', text: 'Offline text & voice' }
      ],
      caveat: 'Offline mode covers text and voice only — not camera, conversation or website translation. On Android, download the voice pack too. Offline languages: Korean ↔ English, Japanese and Chinese (Simplified).',
      steps: [
        'Install Papago (developer: NAVER Corp.).',
        'Open the menu (≡) → Offline translation → download Korean + your language.',
        'On Android, also download the voice pack for offline voice translation.',
        'Use Camera for menus and signs, and Conversation for face-to-face talks.',
        'Online extras: copy text to translate from any app, or paste a URL to translate a page.'
      ],
      links: {
        ios: 'https://apps.apple.com/app/id1147874819',
        android: 'https://play.google.com/store/apps/details?id=com.naver.labs.translator',
        web: 'https://papago.naver.com'
      }
    },
    {
      id: 'korailplus',
      icon: '🚄',
      name: 'Korail+',
      ko: '코레일+',
      category: 'transit',
      categoryLabel: 'Getting around',
      verdict: 'Book KTX trains (SRT is merged in). If the app blocks you, use the English website.',
      badges: [
        { tone: 'ok', text: '7 languages incl. English' },
        { tone: 'ok', text: 'KTX + SRT in one app (Sep 2026)' },
        { tone: 'warn', text: 'App sign-up may ask for a Korean number' },
        { tone: 'warn', text: 'Foreign cards declined sometimes — have a backup' }
      ],
      caveat: 'KorailTalk became Korail+ on 3 Aug 2026. If the app asks for a Korean mobile number, book on the English website (korail.com/global/eng) as a non-member with email + a 6–13 digit password and pay by Visa / Mastercard / JCB. Tickets open 2 months before departure at 07:00 KST. If a card fails twice, use the station counter or a third-party seller.',
      steps: [
        'Install Korail+ (old KorailTalk updates to it) — or skip the app and open korail.com/global/eng.',
        'Search route, date and time (Seoul, Yongsan and Suseo are separate stations).',
        'Prefer the website if the app asks for a Korean mobile number.',
        'Pay with a foreign Visa / Mastercard / JCB card.',
        'Keep your ticket in the app or “My Ticket” — screenshots are not valid tickets.'
      ],
      links: {
        ios: 'https://apps.apple.com/app/id1000558562',
        android: 'https://play.google.com/store/apps/details?id=com.korail.talk',
        web: 'https://www.korail.com/global/eng'
      }
    },
    {
      id: 'coupang',
      icon: '📦',
      name: 'Coupang',
      ko: '쿠팡',
      category: 'money',
      categoryLabel: 'Money & shopping',
      verdict: 'Rocket delivery — handy for long stays; short-term visitors can skip it.',
      badges: [
        { tone: 'ok', text: 'English UI (since 2025)' },
        { tone: 'warn', text: 'Phone verification often trips up visitors' },
        { tone: 'warn', text: 'Foreign cards — mixed results' }
      ],
      caveat: 'Coupang says short-term visitors can sign up without a Korean number, pay with an overseas card and deliver to a hotel (from Aug 2026) — but guides still report phone-verification failures. If it does not work, shop at Olive Young or Daiso in person. Residents with an ARC and a phone in their own name can use Coupay and WOW membership.',
      steps: [
        'Install Coupang (developer: Coupang Corp.).',
        'My Coupang → Settings → Country/Region & Language → English.',
        'Sign up with email + phone number; try your home number for the SMS code (data-only eSIMs cannot receive SMS).',
        'Ask your hotel first whether the front desk accepts parcels; add the Korean address + room number + door code.',
        'Pay with a foreign Visa / Mastercard — if declined, check your bank app for a fraud alert.'
      ],
      links: {
        ios: 'https://apps.apple.com/app/id454434967',
        android: 'https://play.google.com/store/apps/details?id=com.coupang.mobile',
        web: 'https://www.coupang.com'
      }
    }
  ];

  /* ------------------------------------------------------------------------
   * 6. 10-minute arrival checklist
   * ---------------------------------------------------------------------- */
  var CHECKLIST = [
    { id: 'esim', icon: '📶', title: 'Get data that can receive SMS', time: '2 min', desc: 'Install your travel eSIM or roaming plan before landing. Pick one that can receive texts — Korean apps send verification codes by SMS. Data-only eSIMs cannot.', appId: null },
    { id: 'wowpass', icon: '💳', title: 'Get WOWPASS — or a Climate Card / T-money', time: '3 min', desc: 'WOWPASS: prepaid card + T-money, issued by passport at airport kiosks. Or buy a T-money card at any convenience store and top up with KRW cash.', appId: 'wowpass' },
    { id: 'naver-map', icon: '🗺️', title: 'Set NAVER Map to English', time: '2 min', desc: 'Install it, switch the language to English, star your hotel and first stops. Do the passport verification if you want to book or pay in-app.', appId: 'naver-map' },
    { id: 'kride', icon: '🚕', title: 'Install k.ride and add a card', time: '2 min', desc: 'Sign up with Google, Apple or email and add a foreign card before you need a taxi from the airport.', appId: 'k-ride' },
    { id: 'catchtable', icon: '🍽️', title: 'Set up CATCHTABLE (Book Restaurants)', time: '2 min', desc: 'Get the “Book Restaurants” version — not the Korean-only app. Sign up with email and save one restaurant you want to try.', appId: 'catchtable' },
    { id: 'papago', icon: '🈯', title: 'Download Papago’s offline Korean pack', time: '1 min', desc: 'Menu (≡) → Offline translation → download Korean + your language. Works in subway dead zones.', appId: 'papago' }
  ];

  /* ------------------------------------------------------------------------
   * 7. Airport Mode data (checked December 2026 — confirm signs on site)
   * ---------------------------------------------------------------------- */
  var AIRPORTS = {
    icn1: {
      id: 'icn1',
      pickerLabel: 'ICN Terminal 1',
      name: 'Incheon Airport Terminal 1',
      shortName: 'Incheon T1',
      lat: 37.44957,
      lng: 126.45212,
      radiusKm: 1.8,
      groups: [
        {
          id: 'money', icon: '💱', title: 'Currency exchange & WOWPASS',
          items: [
            { name: 'WOWPASS kiosk — CU T1 Store 1', where: '1F Arrival Hall, near Exit 2 (toward Hall A)', hours: '06:00–23:59', note: 'Issue, reissue or top up a WOWPASS card with KRW cash only — no exchange or cash withdrawal here.', mapQuery: '인천공항 제1여객터미널 CU 1호점' },
            { name: 'WOWPASS voucher pickup — CU stores #2, #3, #4', where: 'CU convenience stores in the 1F Arrival Hall', hours: '24h', note: 'Pre-ordered WOWPASS card vouchers are collected here with the barcode. Register the card in the app with your passport.', mapQuery: '인천공항 제1여객터미널 CU' },
            { name: 'Currency exchange — 1F Arrival Hall', where: 'KB near Arrival Hall B (24h) and near Exit 9 · Hana Bank near Exit 4 and at Baggage Claim E', hours: 'KB at Hall B: 24h · others vary', note: 'On the departure level (3F) there is also a 24h KB exchange near Check-in Counter F.', mapQuery: '인천공항 제1여객터미널 환전소' },
            { name: 'T-money card', where: 'CU & GS25 stores on the 1F Arrival Hall', hours: '24h', note: 'Blank card ≈ ₩3,000–5,000. Top up with KRW cash at the store or a station machine.', mapQuery: '인천공항 제1여객터미널 편의점' }
          ]
        },
        {
          id: 'sim', icon: '📱', title: 'eSIM / SIM pickup & roaming',
          items: [
            { name: '24h roaming centers — Arrival Hall F (west), 1F', where: 'SK Telecom · KT · LG U+ desks near Arrival Hall F', hours: '24h', note: 'Prepaid SIM, eSIM setup and Wi-Fi routers. Bring your passport.', mapQuery: '인천공항 제1여객터미널 로밍센터' },
            { name: 'Roaming centers — Arrival Hall A (east), 1F', where: 'SKT · KT · LG U+ near Hall A · Wifi Dosirak', hours: '06:00–22:00', note: 'Often shorter queues than Hall F. SIM/eSIM stock can vary by desk.', mapQuery: '인천공항 제1여객터미널 A입국장 로밍센터' },
            { name: 'Departure level counters — 3F', where: 'LG U+ near Departure Hall 3 (east) · KT and SKT near Halls 3–4', hours: '06:00–22:00', note: 'Handy for returning a Wi-Fi router. Prepaid SIM/eSIM is listed at the LG U+ desk.', mapQuery: '인천공항 제1여객터미널 3층 로밍센터' }
          ]
        },
        {
          id: 'transit', icon: '🚆', title: 'Transit — AREX, limousine bus & taxis',
          items: [
            { name: 'AREX train — Transportation Center, B1 (platforms B4)', where: 'Follow “Airport Railroad” signs from 1F to the Transportation Center B1. Ticket counters, machines and the Express desk are on B1; platforms on B4.', hours: 'Express 05:24–22:48 · last all-stop to Seoul Station 23:38', note: 'Express: ₩13,000, 43 min, non-stop to Seoul Station, reserved seat. All-stop: ₩4,750 with T-money, ~59 min, stops at Hongdae and Gimpo Airport. Buy an Express ticket before boarding; later all-stop trains may end at Digital Media City.', mapQuery: '인천공항 제1여객터미널 교통센터' },
            { name: 'Airport limousine bus — 1F curbside (exits 3–7)', where: 'Outside 1F arrivals. Ticket booths inside near exits 4 & 9, and outside. Stops are marked by door + lane, e.g. 4A, 5B, 6A.', hours: 'Varies by route · night buses run to Seoul', note: 'Seoul limousine fare ₩16,000–18,000. Examples: 6015 Myeongdong (5B) · 6001 Dongdaemun (5B) · 6500 Gangnam (4A) · 6705A Jamsil (4A).', mapQuery: '인천공항 제1여객터미널 리무진버스' },
            { name: 'Taxi stands — 1F arrivals', where: 'Regular 5C, 6C, 6D · Deluxe 7C · Jumbo 8C · International Taxi (English) 4C · Pre-booked / app taxis 1C, 14C', hours: '24h', note: 'Use only the official stands — ignore anyone offering a ride inside the hall. Ask for the meter and card payment.', mapQuery: '인천공항 제1여객터미널 택시 승강장' },
            { name: 'Information desks', where: '1F Arrival Hall near exits 5 and 10', hours: '24h', note: 'English-speaking staff, free maps and transit directions. A free shuttle train links T1 ↔ T2.', mapQuery: '인천공항 제1여객터미널 안내소' }
          ]
        },
        {
          id: 'stores', icon: '🏪', title: '24h convenience stores & tax refund',
          items: [
            { name: '24h convenience stores — 1F Arrivals', where: 'CU near Entrance 2 · CU near Arrival Hall B · CU near Arrival Hall E · CU near Entrance 13', hours: '24h', note: 'Snacks, drinks, T-money cash top-ups.', mapQuery: '인천공항 제1여객터미널 CU' },
            { name: '24h convenience stores — 3F Departures', where: 'CU near Check-in Counter H (before security) · CU near Gate 10 & GS25 near Gate 45 (after security)', hours: '24h', note: 'Late flights: the airside stores stay open 24h in the airport facility data.', mapQuery: '인천공항 제1여객터미널 3층 GS25' },
            { name: 'Tax refund — before security (3F departure hall)', where: 'Tax refund kiosks near check-in areas B, D, J and L, 3F public departure hall', hours: 'Kiosks', note: 'Scan your passport at a kiosk (and see customs if the screen asks) BEFORE handing over any checked bag containing refund items.', mapQuery: '인천공항 제1여객터미널 세금환급' },
            { name: 'Tax refund — after security (3F duty-free zone)', where: 'Staffed desk near Gate 28 · 24h kiosks near Gate 28 and at Concourse 3F beside the central pharmacy', hours: 'Desk 07:00–22:00 · kiosks 24h', note: 'Bring your passport, refund voucher, receipt and the unopened goods. Refund operators deduct a fee.', mapQuery: '인천공항 제1여객터미널 28번 게이트 세금환급' }
          ]
        }
      ]
    },
    icn2: {
      id: 'icn2',
      pickerLabel: 'ICN Terminal 2',
      name: 'Incheon Airport Terminal 2',
      shortName: 'Incheon T2',
      lat: 37.46847,
      lng: 126.43474,
      radiusKm: 1.8,
      groups: [
        {
          id: 'money', icon: '💱', title: 'Currency exchange & WOWPASS',
          items: [
            { name: 'WOWPASS kiosk — CU T2 Store 3', where: 'CU convenience store, 1F (Terminal 2 arrival area)', hours: '06:00–23:59', note: 'Issue, reissue or top up a WOWPASS card with KRW cash only — no exchange or withdrawal.', mapQuery: '인천공항 제2여객터미널 CU 3호점' },
            { name: 'WOWPASS voucher pickup — CU T2 Store 2', where: '1F Arrival Hall, left of Arrival Floor A', hours: '24h', note: 'Collect a pre-ordered card with the barcode; register it in the app with your passport.', mapQuery: '인천공항 제2여객터미널 CU 2호점' },
            { name: 'Currency exchange — 1F Arrival Hall', where: 'Hana Bank near Exit 4 and Exit 10 · KB Bank between Exits 1–2 and near Hall B · Woori Bank near Hall A', hours: 'Varies · 3F KB near Exit 4: 24h', note: 'Departure level 3F also has KB exchanges near Departure Hall 1 (public area) and Check-in Counter L.', mapQuery: '인천공항 제2여객터미널 환전소' },
            { name: 'T-money card', where: 'CU & GS25 stores on the 1F Arrival Hall', hours: '24h', note: 'Blank card ≈ ₩3,000–5,000. Top up with KRW cash.', mapQuery: '인천공항 제2여객터미널 편의점' }
          ]
        },
        {
          id: 'sim', icon: '📱', title: 'eSIM / SIM pickup & roaming',
          items: [
            { name: '24h roaming center — near Exit 4, 1F', where: 'KT and LG U+ desks near Exit 4', hours: '24h', note: 'Prepaid SIM, eSIM and Wi-Fi routers. Bring your passport.', mapQuery: '인천공항 제2여객터미널 KT 로밍센터' },
            { name: '24h roaming center — near Exit 7, 1F', where: 'SK Telecom near Exit 7 · LG U+ near Exit 7 (06:00–22:00) · Wifi Dosirak near Exit 3 (06:00–22:00)', hours: 'SKT 24h', note: 'Backup if the Exit 4 counters are busy.', mapQuery: '인천공항 제2여객터미널 SKT 로밍센터' },
            { name: 'Departure level counters — 3F', where: 'KT · LG U+ · SKT between Check-in Counters F and G', hours: '06:00–22:00', note: 'Roaming and Wi-Fi router desks — prepaid SIM is not listed there, so use 1F for a visitor SIM.', mapQuery: '인천공항 제2여객터미널 로밍센터' }
          ]
        },
        {
          id: 'transit', icon: '🚆', title: 'Transit — AREX, limousine bus & taxis',
          items: [
            { name: 'AREX train — Transportation Center, B1 (platforms B3)', where: 'Follow “Airport Railroad” signs from 1F to the Transportation Center B1. Ticket hall and Express desk on B1; platforms on B3.', hours: 'Express 05:16–22:40 · last all-stop to Seoul Station 23:32', note: 'Express: ₩13,000, 51 min, non-stop to Seoul Station. All-stop: ₩5,350 to Seoul Station (~66 min) with T-money. Buy Express tickets before boarding.', mapQuery: '인천공항 제2여객터미널 교통센터' },
            { name: 'Airport limousine bus — Transportation Center, B1', where: 'Bus platforms 11–35 in the B1 Transportation Center', hours: 'Varies by route · late-night buses exist', note: 'Examples: 6015 Myeongdong & 6005 City Hall → platform 28 · 6701 City Hall → 18 · 6500 Gangnam → 15 · 6705A Jamsil → 19 · 6001 Dongdaemun → 29. Fare ₩16,000–18,000.', mapQuery: '인천공항 제2여객터미널 버스터미널' },
            { name: 'Taxi stands — 1F arrivals', where: 'Seoul regular 7C · Incheon 5D · Gyeonggi 6D · Other cities 5C · Yeongjong Island 4D · Deluxe & large 7D · International Taxi 3C · Pre-booked 1C, 10C', hours: '24h', note: 'Use only the official stands; pay by meter or card.', mapQuery: '인천공항 제2여객터미널 택시 승강장' },
            { name: 'Information desks', where: '1F Arrival Hall near exits 4 and 9', hours: '24h', note: 'English-speaking help. A free shuttle train links T2 ↔ T1.', mapQuery: '인천공항 제2여객터미널 안내소' }
          ]
        },
        {
          id: 'stores', icon: '🏪', title: '24h convenience stores & tax refund',
          items: [
            { name: '24h convenience stores — 1F Arrivals', where: 'GS25 near Arrival Hall A · CU at the center of the 1F public area · CU near Entrance 10', hours: '24h', note: 'Snacks, drinks, T-money cash top-ups.', mapQuery: '인천공항 제2여객터미널 GS25' },
            { name: '24h convenience stores — B1 & 3F', where: 'CU at the center of the B1 Transportation Center · GS25 near Gate 232 & at the 3F center · CU near Gate 254', hours: '24h', note: 'Handy while waiting for a train, bus or a late flight.', mapQuery: '인천공항 제2여객터미널 3층 편의점' },
            { name: 'Tax refund — before security (3F departure hall)', where: 'Tax refund kiosks near check-in areas F and G, 3F public departure hall', hours: 'Kiosks', note: 'Scan your passport + voucher and see customs if asked BEFORE checking bags that hold refund items.', mapQuery: '인천공항 제2여객터미널 세금환급' },
            { name: 'Tax refund — after security (3F duty-free zone)', where: 'Staffed desk near Gate 253, across from Gate 250 · 24h kiosks near Gate 253', hours: 'Desk 07:00–21:30 · kiosks 24h', note: 'Bring your passport, refund voucher, receipt and the unopened goods.', mapQuery: '인천공항 제2여객터미널 253번 게이트 세금환급' }
          ]
        }
      ]
    },
    gmp: {
      id: 'gmp',
      pickerLabel: 'Gimpo (GMP)',
      name: 'Gimpo Airport (International Terminal)',
      shortName: 'Gimpo',
      lat: 37.56606,
      lng: 126.80102,
      radiusKm: 2.2,
      groups: [
        {
          id: 'money', icon: '💱', title: 'Currency exchange & WOWPASS',
          items: [
            { name: 'Currency exchange — International Terminal 1F', where: 'Exchange booth in the 1F arrival lobby (another on 2F between Exits 2–3)', hours: 'When flights operate', note: 'Airport rates are usually worse than in the city — change only what you need for the first day.', mapQuery: '김포국제공항 국제선 환전소' },
            { name: 'WOWPASS / WOW Exchange kiosk', where: 'Inside the International Terminal 1F arrival lobby, near the arrival exit', hours: 'Varies', note: 'Unmanned kiosk: exchange foreign cash onto a WOWPASS card. Pre-ordered WOWPASS packages can be collected at the SKT counter near Door 1, 1F.', mapQuery: '김포국제공항 WOWPASS' },
            { name: 'T-money card', where: 'CU on 3F of the International Terminal public area (07:00–23:00); convenience stores near Gimpo Airport Station', hours: '07:00–23:00', note: 'Stock varies — ask before paying. Top up with KRW cash. A NAMANE kiosk is at the 7-Eleven in Gimpo Airport Station B2.', mapQuery: '김포국제공항 CU' }
          ]
        },
        {
          id: 'sim', icon: '📱', title: 'eSIM / SIM pickup & roaming',
          items: [
            { name: 'SIM & roaming counters — 1F near Door 1', where: 'KT next to Door 1 · LG U+ between Door 1 and the subway escalator', hours: 'LG U+ 06:30–23:00 · KT when flights operate', note: 'Bring your passport and booking confirmation. Test your data before leaving the counter.', mapQuery: '김포국제공항 국제선 로밍센터' },
            { name: 'Pre-ordered eSIM / SIM pickup', where: 'At the carrier counter named in your booking (usually 1F near Door 1)', hours: 'Check your voucher', note: 'Need Wi-Fi to activate? Free “Gimpo_Airport” Wi-Fi is available in the terminal.', mapQuery: '김포국제공항 1번 출입구' }
          ]
        },
        {
          id: 'transit', icon: '🚆', title: 'Transit — AREX, bus & taxis',
          items: [
            { name: 'AREX all-stop & subway — Gimpo Airport Station', where: 'From the west end of International Terminal 1F, follow subway signs down to Gimpo Airport Station B1 (gates); Seoul-bound platforms on B3', hours: 'First ~05:30 · last ~23:30', note: 'Only the all-stop train stops here (the Express does not). Gimpo Airport → Hongdae ₩1,650 (~14 min) · → Seoul Station ₩1,750 (~22 min) with T-money. Lines 5 and 9 also stop here.', mapQuery: '김포공항역' },
            { name: 'Buses & limousine — 1F stands', where: 'City buses: Stand 4 · City-bound limousine 6003/6014/6101: Stand 6 · Incheon Airport-bound 6003/6014: Stand 7 · Intercity buses: 2F Stands 1–3', hours: 'Varies by route', note: 'No downtown Myeongdong/Seoul Station limousine from Gimpo — take the subway or a city bus (₩1,500). Limousine to southwest Seoul ₩8,000.', mapQuery: '김포국제공항 국제선 버스승강장' },
            { name: 'Taxi stand — 1F arrivals', where: 'Right outside the 1F arrival exit', hours: '24h', note: 'Check the meter; cards are usually accepted. To central Seoul, the subway or a taxi takes 25–50 min depending on traffic.', mapQuery: '김포국제공항 국제선 택시승강장' },
            { name: 'Domestic Terminal', where: 'Separate building next door — follow the signs / short walk via the station', hours: '—', note: 'If you arrive on a domestic flight, use the Domestic Terminal for SIM, T-money and taxis; the International Terminal is next door.', mapQuery: '김포국제공항 국내선터미널' }
          ]
        },
        {
          id: 'stores', icon: '🏪', title: 'Convenience stores & tax refund',
          items: [
            { name: 'Convenience stores', where: 'CU on 3F of the International Terminal public area · 7-Eleven at Gimpo Airport Station B2', hours: '07:00–23:00', note: 'Late night: look for convenience stores around the station.', mapQuery: '김포공항역 편의점' },
            { name: 'Tax refund — 2F departure hall', where: 'Customs declaration desk / tax refund kiosk near Exit 3, 2F', hours: 'When flights operate', note: 'Scan your passport and refund voucher before check-in; customs may inspect the goods.', mapQuery: '김포국제공항 국제선 세관' },
            { name: 'Information desk', where: '1F arrival lobby', hours: 'When flights operate', note: 'Ask for directions in English; free airport Wi-Fi.', mapQuery: '김포국제공항 안내소' }
          ]
        }
      ]
    }
  };
  var AIRPORT_ORDER = ['icn1', 'icn2', 'gmp'];

  /* ------------------------------------------------------------------------
   * 8. Nearby Essentials (GPS) — $0: NAVER Map search URLs only
   * ---------------------------------------------------------------------- */
  var NEARBY = [
    { id: 'restroom', icon: '🚻', label: 'Public restrooms', hint: 'Public & open restrooms', ko: '화장실', query: '공중화장실 개방화장실' },
    { id: 'pharmacy', icon: '💊', label: 'Pharmacy', hint: 'Open pharmacies', ko: '약국', query: '약국' },
    { id: 'er', icon: '🏥', label: 'Hospital / ER', hint: 'Emergency rooms', ko: '응급실', query: '병원 응급실' },
    { id: 'clinic', icon: '🩺', label: 'English-friendly clinic', hint: 'Foreign patient clinics', ko: '외국인 진료', query: '외국인 진료 병원' },
    { id: 'cvs', icon: '🏪', label: '24h convenience store', hint: 'CU · GS25 · 7-Eleven', ko: '편의점', query: '편의점' },
    { id: 'locker', icon: '🧳', label: 'Luggage locker', hint: 'Stations & malls', ko: '물품보관함', query: '물품보관함' },
    { id: 'atm', icon: '🏧', label: 'Global ATM / exchange', hint: 'Foreign-card ATMs & money exchange', ko: 'ATM · 환전', query: '글로벌 ATM 환전소' },
    { id: 'cafe', icon: '☕', label: 'Cafe', hint: 'Coffee & a seat', ko: '카페', query: '카페' }
  ];
  var RESTROOM_CARD = {
    ko: '실례지만 화장실이 어디예요?',
    ro: 'Sillyejiman hwajangsiri eodiyeyo?',
    en: 'Excuse me, where is the restroom?',
    kicker: 'RESTROOM · SHOW THIS TO ANYONE'
  };
  var HOSPITAL_CARD = {
    ko: '안녕하세요, 몸이 아파서 진료 받으러 왔습니다. 여권과 여행자 보험이 있습니다.',
    ro: 'Annyeonghaseyo, momi apaseo jinryo badeureo wasseumnida. Yeogwon-gwa yeohaengja boheomi isseumnida.',
    en: 'Hello, I’m sick and need to see a doctor. I have my passport and travel insurance.',
    kicker: 'HOSPITAL · SHOW THIS AT THE RECEPTION DESK'
  };
  var NEARBY_ZOOM = '16.00';

  /* ------------------------------------------------------------------------
   * 9. NAVER Map links (free: web search URL + optional nmap:// scheme)
   * ---------------------------------------------------------------------- */
  function naverWebUrl(query, center, zoom) {
    var base = 'https://map.naver.com/p/search/' + encodeURIComponent(query);
    if (center) {
      return base + '?c=' + (zoom || NEARBY_ZOOM) + ',' + center.lng.toFixed(5) + ',' + center.lat.toFixed(5) + ',0,dh';
    }
    return base;
  }

  function openNaverMap(anchor) {
    var query = anchor.dataset.mapQuery;
    if (!query) return;
    var lat = parseFloat(anchor.dataset.mapLat);
    var lng = parseFloat(anchor.dataset.mapLng);
    var zoom = anchor.dataset.mapZoom || NEARBY_ZOOM;
    var hasCenter = isFinite(lat) && isFinite(lng);
    var web = naverWebUrl(query, hasCenter ? { lat: lat, lng: lng } : null, zoom);
    var isAndroid = /Android/i.test(navigator.userAgent || '');

    if (isAndroid) {
      /* Try the NAVER Map app first, fall back to the web search after ~1.2 s. */
      var nmap = 'nmap://search?query=' + encodeURIComponent(query) + '&appname=com.kpass.pwa';
      var openedApp = false;
      var onHide = function () { openedApp = true; };
      document.addEventListener('visibilitychange', onHide, { once: true });
      window.setTimeout(function () {
        document.removeEventListener('visibilitychange', onHide);
        if (!openedApp && !document.hidden) window.open(web, '_blank', 'noopener');
      }, 1200);
      try { window.location.href = nmap; } catch (e) { window.open(web, '_blank', 'noopener'); }
      return;
    }
    window.open(web, '_blank', 'noopener');
  }

  /* ------------------------------------------------------------------------
   * 10. App state
   * ---------------------------------------------------------------------- */
  var state = {
    tab: 'cards',
    presetId: 'taxi',
    modeByPreset: { pharmacy: 'pharmacy' },
    mods: new Set(),
    drafts: {},
    current: { ko: '', ro: '', en: '', kicker: '', emergency: false },
    appFilter: 'all',
    checks: {},
    airport: null,          /* selected/detected terminal id */
    country: 'kr',          /* emergency directory country id */
    position: null,         /* { lat, lng, accuracy } */
    locating: false,
    overlay: null
  };

  /* ========================================================================
   * 11. Theme
   * ====================================================================== */
  function applyTheme(mode) {
    var root = document.documentElement;
    root.setAttribute('data-theme', mode);
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', mode === 'dark' ? '#0B0F17' : '#1F45D6');
    var btn = $('#btnTheme');
    if (btn) {
      btn.setAttribute('aria-label', mode === 'dark' ? 'Switch to light theme' : 'Switch to dark theme');
      btn.setAttribute('title', mode === 'dark' ? 'Light mode' : 'Dark mode');
      btn.dataset.theme = mode;
    }
  }
  function initTheme() {
    var mode = document.documentElement.getAttribute('data-theme');
    if (mode !== 'light' && mode !== 'dark') {
      mode = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    }
    applyTheme(mode);
    var btn = $('#btnTheme');
    if (btn) {
      btn.addEventListener('click', function () {
        var next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
        applyTheme(next);
        try { window.localStorage.setItem(KEYS.theme, next); } catch (e) { /* ignore */ }
      });
    }
    if (window.matchMedia) {
      var mq = window.matchMedia('(prefers-color-scheme: dark)');
      var onChange = function (e) {
        var stored = null;
        try { stored = window.localStorage.getItem(KEYS.theme); } catch (err) { /* ignore */ }
        if (stored !== 'light' && stored !== 'dark') applyTheme(e.matches ? 'dark' : 'light');
      };
      if (mq.addEventListener) mq.addEventListener('change', onChange);
      else if (mq.addListener) mq.addListener(onChange);
    }
  }

  /* ========================================================================
   * 12. Main tabs
   * ====================================================================== */
  var TABS = ['cards', 'apps', 'checklist', 'survival', 'snap'];
  function activateTab(tab, opts) {
    opts = opts || {};
    if (TABS.indexOf(tab) === -1) tab = 'cards';
    state.tab = tab;
    $$('.tabbar [role="tab"]').forEach(function (btn) {
      var on = btn.getAttribute('data-tab') === tab;
      btn.setAttribute('aria-selected', on ? 'true' : 'false');
      btn.tabIndex = on ? 0 : -1;
      btn.classList.toggle('is-active', on);
    });
    $$('.panel').forEach(function (panel) {
      var on = panel.id === 'panel-' + tab;
      panel.hidden = !on;
      panel.classList.toggle('is-active', on);
    });
    if (opts.updateUrl !== false) {
      try {
        var url = new URL(window.location.href);
        if (tab === 'cards') url.searchParams.delete('tab'); else url.searchParams.set('tab', tab);
        window.history.replaceState(null, '', url.toString());
      } catch (e) { /* ignore */ }
    }
    if (opts.focus) {
      var panel = document.getElementById('panel-' + tab);
      if (panel) panel.focus({ preventScroll: true });
    }
    /* Switching away from Snap must not leave the camera running. */
    if (tab !== 'snap') snapCamStop();
    if (opts.scroll) window.scrollTo({ top: 0, behavior: 'smooth' });
  }
  function initTabs() {
    var tabs = $$('.tabbar [role="tab"]');
    tabs.forEach(function (btn) {
      btn.addEventListener('click', function () {
        activateTab(btn.getAttribute('data-tab'), { scroll: true });
      });
      btn.addEventListener('keydown', function (ev) {
        var idx = tabs.indexOf(btn);
        var next = null;
        if (ev.key === 'ArrowRight') next = tabs[(idx + 1) % tabs.length];
        if (ev.key === 'ArrowLeft') next = tabs[(idx - 1 + tabs.length) % tabs.length];
        if (ev.key === 'Home') next = tabs[0];
        if (ev.key === 'End') next = tabs[tabs.length - 1];
        if (next) {
          ev.preventDefault();
          next.focus();
          activateTab(next.getAttribute('data-tab'));
        }
      });
    });
    var params = new URLSearchParams(window.location.search);
    var fromUrl = params.get('tab');
    activateTab(TABS.indexOf(fromUrl) !== -1 ? fromUrl : 'cards', { updateUrl: false });
  }

  /* ========================================================================
   * 13. Speech, copy, fullscreen overlay
   * ====================================================================== */
  var voiceCache = [];
  var speakingTimer = null;
  var speakingBtn = null;
  function refreshVoices() {
    if (!('speechSynthesis' in window)) return;
    try { voiceCache = window.speechSynthesis.getVoices() || []; } catch (e) { voiceCache = []; }
  }
  function normLang(tag) {
    return String(tag || '').toLowerCase().replace(/_/g, '-');
  }
  function findVoiceFor(tags) {
    if (!tags || !tags.length) return null;
    if (!voiceCache.length) refreshVoices();
    var voices = voiceCache;
    if (!voices.length) return null;
    var i, j;
    for (i = 0; i < tags.length; i++) {
      var want = normLang(tags[i]);
      for (j = 0; j < voices.length; j++) {
        if (normLang(voices[j].lang) === want) return voices[j];
      }
    }
    for (i = 0; i < tags.length; i++) {
      var base = normLang(tags[i]).split('-')[0];
      for (j = 0; j < voices.length; j++) {
        if (normLang(voices[j].lang).split('-')[0] === base) return voices[j];
      }
    }
    return null;
  }
  function setSpeaking(btn, on) {
    if (!btn) return;
    if (on) {
      if (!btn.dataset.label) btn.dataset.label = btn.textContent;
      btn.textContent = '🔊 Speaking…';
      btn.classList.add('is-speaking');
    } else {
      if (btn.dataset.label) btn.textContent = btn.dataset.label;
      btn.classList.remove('is-speaking');
    }
  }
  /* Country-aware speech (v1.1.16): Korean inside Korea, the local language
     outside it. opts = { speech: ['ja-JP'], fallbackText, fallbackSpeech, korean }. */
  function speakText(text, btn, rate, opts) {
    if (!text) return;
    opts = opts || {};
    var speed = (typeof rate === 'number' && rate > 0) ? rate : 1;
    if (!('speechSynthesis' in window) || typeof window.SpeechSynthesisUtterance !== 'function') {
      toast('Speech is not supported on this browser. Copy or show the card, or use the pronunciation hint to practice.');
      return;
    }
    var tags = (opts.speech && opts.speech.length) ? opts.speech.slice() : ['ko-KR'];
    var korean = opts.korean === true;
    try {
      window.speechSynthesis.cancel();
      if (speakingBtn && speakingBtn !== btn) setSpeaking(speakingBtn, false);
      refreshVoices();
      var voices = voiceCache;
      var voice = findVoiceFor(tags);
      var speakValue = text;
      var speakTag = tags[0];
      var fallbackUsed = false;
      if (voices.length && !voice) {
        if (opts.fallbackText && opts.fallbackSpeech && opts.fallbackSpeech.length) {
          var fbVoice = findVoiceFor(opts.fallbackSpeech);
          if (fbVoice) {
            voice = fbVoice;
            speakValue = opts.fallbackText;
            speakTag = fbVoice.lang || opts.fallbackSpeech[0];
            fallbackUsed = true;
          }
        }
        if (!voice) {
          if (speakingBtn) { setSpeaking(speakingBtn, false); speakingBtn = null; }
          toast(korean
            ? 'No Korean voice is installed on this device. Add Korean text-to-speech in your phone settings — for now, use the pronunciation hint to practice.'
            : 'No voice is installed for this language on this device. Copy or show the card, or add a text-to-speech voice in your phone settings.');
          return;
        }
      }
      var utter = new window.SpeechSynthesisUtterance(speakValue);
      utter.lang = speakTag;
      utter.rate = speed;
      utter.pitch = 1;
      if (voice) utter.voice = voice;
      speakingBtn = btn || null;
      setSpeaking(btn, true);
      window.clearTimeout(speakingTimer);
      var reset = function () { setSpeaking(btn, false); if (speakingBtn === btn) speakingBtn = null; };
      utter.onend = reset;
      utter.onerror = function (ev) {
        if (!fallbackUsed && opts.fallbackText && opts.fallbackSpeech && ev && (ev.error === 'language-unavailable' || ev.error === 'voice-unavailable')) {
          reset();
          speakText(opts.fallbackText, btn, rate, { speech: opts.fallbackSpeech, korean: false });
          return;
        }
        reset();
        if (ev && (ev.error === 'language-unavailable' || ev.error === 'voice-unavailable' || ev.error === 'synthesis-unavailable' || ev.error === 'not-allowed')) {
          toast(korean
            ? 'No Korean voice is available on this device. Copy or show the card, or use the pronunciation hint to practice.'
            : 'No voice is available for this language on this device. Copy or show the card.');
          return;
        }
      };
      if (fallbackUsed) toast('No voice is installed for this language — playing the English text instead.');
      speakingTimer = window.setTimeout(reset, Math.max(14000, speakValue.length * 450));
      window.speechSynthesis.speak(utter);
    } catch (e) {
      setSpeaking(btn, false);
      if (speakingBtn === btn) speakingBtn = null;
      toast('Could not play speech. Copy or show the card, or use the pronunciation hint to practice.');
    }
  }
  function speakCurrent(payload, btn, rate) {
    if (!payload) return;
    speakText(payload.ko, btn, rate, {
      speech: payload.speech || ['ko-KR'],
      fallbackText: payload.fallbackText || '',
      fallbackSpeech: payload.fallbackSpeech || null,
      korean: !payload.localized
    });
  }
  function speakKorean(text, btn, rate) {
    speakText(text, btn, rate, { speech: ['ko-KR'], korean: true });
  }
  function legacyCopy(text) {
    try {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.top = '-1000px';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      ta.setSelectionRange(0, ta.value.length);
      var ok = document.execCommand('copy');
      document.body.removeChild(ta);
      return ok;
    } catch (e) { return false; }
  }
  function copyText(text, okMessage, failMessage) {
    if (!text) return;
    var ok = okMessage || 'Korean copied — paste it anywhere.';
    var fail = failMessage || 'Could not copy automatically. Long-press the Korean text to copy.';
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () {
        toast(ok);
      }).catch(function () {
        if (legacyCopy(text)) toast(ok);
        else toast(fail);
      });
    } else if (legacyCopy(text)) {
      toast(ok);
    } else {
      toast(fail);
    }
  }
  function copyCurrent(payload) {
    if (!payload) return;
    if (payload.localized) copyrightLocalized(payload.ko);
    else copyText(payload.ko);
  }
  function copyrightLocalized(text) {
    copyText(text, 'Copied — paste it anywhere.', 'Could not copy automatically. Long-press the text to copy.');
  }

  var wakeLock = null;
  function requestWakeLock() {
    try {
      if (navigator.wakeLock && navigator.wakeLock.request) {
        navigator.wakeLock.request('screen').then(function (lock) { wakeLock = lock; }).catch(function () { /* ignore */ });
      }
    } catch (e) { /* ignore */ }
  }
  function releaseWakeLock() {
    try { if (wakeLock && wakeLock.release) wakeLock.release(); } catch (e) { /* ignore */ }
    wakeLock = null;
  }
  function openFullscreen(payload) {
    var overlay = $('#fsOverlay');
    if (!overlay) return;
    state.overlay = payload;
    $('#fsKicker').textContent = payload.kicker || 'SHOW THIS SCREEN';
    var fsKo = $('#fsKo');
    var fsRo = $('#fsRo');
    var fsEn = $('#fsEn');
    var localized = !!payload.localized;
    /* v1.1.38 — Korean card text, romanization and the ko (en) pair line are
       what the traveller shows to locals: never auto-translate them. The
       English help line (fsEn) stays translatable for Korean cards. */
    [fsKo, fsRo, $('#fsPair')].forEach(keepOriginal);
    if (fsEn) {
      if (localized) keepOriginal(fsEn);
      else releaseOriginal(fsEn);
    }
    if (fsKo) {
      fsKo.textContent = payload.ko;
      fsKo.setAttribute('lang', payload.lang || 'ko');
    }
    var fsLang = $('#fsLangChip');
    if (fsLang) {
      fsLang.textContent = payload.localized && payload.chip ? payload.chip : '';
      fsLang.hidden = !(payload.localized && payload.chip);
    }
    var fsCall = $('#fsCall');
    if (fsCall) {
      if (payload.callNumber) {
        fsCall.setAttribute('href', 'tel:' + payload.callNumber);
        var fsCallLabel = $('#fsCallLabel');
        if (fsCallLabel) fsCallLabel.textContent = payload.callLabel || ('Call ' + payload.callNumber + ' now');
        fsCall.hidden = false;
      } else {
        fsCall.hidden = true;
      }
    }
    var fsCopy = $('#fsCopy');
    if (fsCopy) fsCopy.textContent = localized ? '📋 Copy card text' : '📋 Copy Korean';
    var pairEl = $('#fsPair');
    if (pairEl) {
      if (payload.pair && payload.pair.ko) {
        pairEl.textContent = payload.pair.ko + ' (' + payload.pair.en + ')';
        pairEl.hidden = false;
      } else {
        pairEl.textContent = '';
        pairEl.hidden = true;
      }
    }
    var roEl = $('#fsRo');
    roEl.textContent = payload.ro || '';
    roEl.hidden = !payload.ro;
    var enEl = $('#fsEn');
    enEl.textContent = payload.en || '';
    enEl.hidden = !payload.en;
    enEl.setAttribute('lang', 'en');
    overlay.hidden = false;
    window.requestAnimationFrame(function () { overlay.classList.add('is-open'); });
    document.body.classList.add('no-scroll');
    requestWakeLock();
    try { if (overlay.requestFullscreen) overlay.requestFullscreen().catch(function () { /* ignore */ }); } catch (e) { /* ignore */ }
    var closeBtn = $('#fsClose');
    if (closeBtn) window.setTimeout(function () { closeBtn.focus(); }, 60);
  }
  function closeFullscreen() {
    var overlay = $('#fsOverlay');
    if (!overlay) return;
    overlay.classList.remove('is-open');
    overlay.hidden = true;
    document.body.classList.remove('no-scroll');
    releaseWakeLock();
    try { if (document.fullscreenElement && document.exitFullscreen) document.exitFullscreen().catch(function () { /* ignore */ }); } catch (e) { /* ignore */ }
  }
  function initOverlay() {
    var overlay = $('#fsOverlay');
    if (!overlay) return;
    $('#fsClose').addEventListener('click', closeFullscreen);
    $('#fsSpeak').addEventListener('click', function () {
      if (state.overlay) speakCurrent(state.overlay, this, 1.0);
    });
    var fsSlow = $('#fsSlow');
    if (fsSlow) {
      fsSlow.addEventListener('click', function () {
        if (state.overlay) speakCurrent(state.overlay, this, 0.7);
      });
    }
    $('#fsCopy').addEventListener('click', function () {
      if (state.overlay) copyCurrent(state.overlay);
    });
    document.addEventListener('keydown', function (ev) {
      if (ev.key === 'Escape' && !overlay.hidden) closeFullscreen();
    });
    document.addEventListener('fullscreenchange', function () {
      if (!document.fullscreenElement && !overlay.hidden && overlay.classList.contains('is-open')) {
        /* user left fullscreen via Esc — keep the overlay usable; Esc handler closes it */
      }
    });
  }

  /* ========================================================================
   * 13b. Country-aware Emergency / Medical / Police cards (v1.1.16)
   * ------------------------------------------------------------------------
   * Inside South Korea every card stays Korean exactly as before. Outside Korea
   * the Emergency, Police, Hospital and Pharmacy cards switch to the local
   * language and voice (speechSynthesis lang) of the active country, and the
   * call buttons use that country's ambulance / police number.
   * ====================================================================== */
  var CARD_COUNTRY = {
    kr: null, /* Korean — unchanged default */
    jp: { locale: 'ja', htmlLang: 'ja', speech: ['ja-JP'], label: '🇯🇵 Japanese' },
    us: { locale: 'en', htmlLang: 'en', speech: ['en-US', 'en-GB'], label: '🇺🇸 English' },
    gb: { locale: 'en', htmlLang: 'en', speech: ['en-GB', 'en-US'], label: '🇬🇧 English' },
    au: { locale: 'en', htmlLang: 'en', speech: ['en-AU', 'en-GB', 'en-US'], label: '🇦🇺 English' },
    eu: { locale: 'en', htmlLang: 'en', speech: ['en-GB', 'en-US'], label: '🇪🇺 English' },
    cn: { locale: 'zh-Hans', htmlLang: 'zh-Hans', speech: ['zh-CN'], label: '🇨🇳 Simplified Chinese' },
    tw: { locale: 'zh-Hant', htmlLang: 'zh-Hant', speech: ['zh-TW'], label: '🇹🇼 Traditional Chinese' },
    th: { locale: 'th', htmlLang: 'th', speech: ['th-TH'], label: '🇹🇭 Thai + English' }
  };

  /* Ambulance / fire and police numbers per country (checked December 2026). */
  var CALL_NUMBERS = {
    kr: { medical: { dial: '119', what: 'ambulance / fire' }, police: { dial: '112', what: 'police' } },
    jp: { medical: { dial: '119', what: 'ambulance / fire' }, police: { dial: '110', what: 'police' } },
    us: { medical: { dial: '911', what: 'police / fire / ambulance' }, police: { dial: '911', what: 'police / fire / ambulance' } },
    gb: { medical: { dial: '999', what: 'police / fire / ambulance' }, police: { dial: '999', what: 'police / fire / ambulance' } },
    eu: { medical: { dial: '112', what: 'emergency' }, police: { dial: '112', what: 'emergency' } },
    cn: { medical: { dial: '120', what: 'ambulance' }, police: { dial: '110', what: 'police' } },
    tw: { medical: { dial: '119', what: 'ambulance / fire' }, police: { dial: '110', what: 'police' } },
    th: { medical: { dial: '1669', what: 'ambulance' }, police: { dial: '191', what: 'police' } },
    au: { medical: { dial: '000', what: 'police / fire / ambulance' }, police: { dial: '000', what: 'police / fire / ambulance' } }
  };

  var MED_L10N = {
    en: {
      code: 'en', htmlLang: 'en', sep: ' ',
      symptoms: {
        'Fever': 'a fever', 'Sore throat': 'a sore throat', 'Cough': 'a cough', 'Headache': 'a headache',
        'Stomach ache': 'a stomach ache', 'Diarrhea': 'diarrhea', 'Runny nose': 'a runny nose', 'Allergy': 'an allergy',
        'Toothache': 'a toothache', 'Hangover': 'a hangover', 'Dizziness': 'dizziness', 'Nausea': 'nausea'
      },
      phrases: {
        'Call an ambulance': 'Help! Please call an ambulance!',
        'Call the police': 'Please call the police!',
        'Where is the nearest hospital?': 'Where is the nearest hospital?',
        "I'm lost": 'I’m lost. Please help me.',
        'Do you speak English?': 'Do you speak English?',
        "I'm sick / injured": 'I’m sick or injured. Please help me.',
        'Where is a pharmacy?': 'Where is a pharmacy?',
        'Help me!': 'Please help me!',
        'Take me to the nearest police station': 'Please take me to the nearest police station.',
        'I lost my passport': 'I lost my passport. Please help me.',
        'I lost my wallet': 'I lost my wallet. Please help me.',
        'I lost my phone': 'I lost my phone. Please help me.',
        'I was robbed': 'I was robbed. Please help me.',
        'Where is the nearest police station?': 'Where is the nearest police station?',
        'I need a police report': 'I need a police report.',
        'I need help from my embassy': 'I need help from my embassy.'
      },
      mods: {
        pharmacy: {
          recommend: 'Please recommend something for these symptoms.',
          noallergy: 'I have no medicine allergies.',
          english: 'Do you speak English?'
        },
        emergency: {
          police: 'Please call the police!',
          hospital: 'Please take me to the nearest hospital.',
          injury: 'I’m injured. Please help me.',
          lost: 'I’m lost. Please help me.'
        },
        hospital: {
          insurance: 'I have my passport and travel insurance.',
          english: 'I would like to see a doctor who speaks English.',
          receipt: 'Please give me the receipt and the itemized statement.',
          cash: 'Can I pay with a foreign card?'
        },
        police: {
          report: 'I need a police report.',
          embassy: 'I need help from my embassy.',
          english: 'Do you speak English?'
        }
      },
      pharmacy: function (sym) {
        return sym ? 'Pharmacist, I have ' + sym + '.' : 'Pharmacist, I’m not feeling well and would like to ask about medicine.';
      },
      pharmacyRaw: function (text) { return 'Pharmacist, ' + text + '.'; },
      hospital: function (sym) {
        return sym ? 'Hello, I have ' + sym + '. I’m here to see a doctor.' : 'Hello, I’m sick and need to see a doctor.';
      },
      hospitalRaw: function (text) { return 'Hello, ' + text + '. I’m here to see a doctor.'; },
      hospitalCard: 'Hello, I’m sick and need to see a doctor. I have my passport and travel insurance.'
    },

    ja: {
      code: 'ja', htmlLang: 'ja', sep: '',
      symptoms: {
        'Fever': '熱', 'Sore throat': '喉の痛み', 'Cough': '咳', 'Headache': '頭痛',
        'Stomach ache': '腹痛', 'Diarrhea': '下痢', 'Runny nose': '鼻水', 'Allergy': 'アレルギー',
        'Toothache': '歯痛', 'Hangover': '二日酔い', 'Dizziness': 'めまい', 'Nausea': '吐き気'
      },
      phrases: {
        'Call an ambulance': '助けてください！救急車を呼んでください！',
        'Call the police': '警察を呼んでください！',
        'Where is the nearest hospital?': '一番近い病院はどこですか？',
        "I'm lost": '道に迷いました。助けてください。',
        'Do you speak English?': '英語を話せますか？',
        "I'm sick / injured": '体調が悪いです。助けてください。',
        'Where is a pharmacy?': '薬局はどこですか？',
        'Help me!': '助けてください！',
        'Take me to the nearest police station': '一番近い警察署までお願いします。',
        'I lost my passport': 'パスポートをなくしました。助けてください。',
        'I lost my wallet': '財布をなくしました。助けてください。',
        'I lost my phone': '携帯電話をなくしました。助けてください。',
        'I was robbed': '泥棒に盗まれました。助けてください。',
        'Where is the nearest police station?': '一番近い警察署はどこですか？',
        'I need a police report': '警察の証明書（被害届）が必要です。',
        'I need help from my embassy': '大使館の助けが必要です。'
      },
      mods: {
        pharmacy: {
          recommend: 'この症状に効く薬を勧めてください。',
          noallergy: '薬のアレルギーはありません。',
          english: '英語を話せますか？'
        },
        emergency: {
          police: '警察を呼んでください！',
          hospital: '近くの病院までお願いします。',
          injury: 'けがをしました。助けてください。',
          lost: '道に迷いました。助けてください。'
        },
        hospital: {
          insurance: 'パスポートと海外旅行保険があります。',
          english: '英語を話せる医師に診てもらいたいです。',
          receipt: '診療費の領収書と明細書をください。',
          cash: '海外のカードで支払えますか？'
        },
        police: {
          report: '警察の証明書（被害届）が必要です。',
          embassy: '大使館の助けが必要です。',
          english: '英語を話せますか？'
        }
      },
      pharmacy: function (sym) {
        return sym ? '薬剤師さん、' + sym + 'があります。' : '体調が悪いです。薬局で薬を相談したいです。';
      },
      pharmacyRaw: function (text) { return '薬剤師さん、' + text + '。'; },
      hospital: function (sym) {
        return sym ? 'こんにちは、' + sym + 'があります。診察を受けに来ました。' : 'こんにちは、体調が悪いです。診察を受けに来ました。';
      },
      hospitalRaw: function (text) { return 'こんにちは、' + text + '。診察を受けに来ました。'; },
      hospitalCard: 'こんにちは、体調が悪いです。診察を受けに来ました。パスポートと海外旅行保険があります。'
    },

    'zh-Hans': {
      code: 'zh-Hans', htmlLang: 'zh-Hans', sep: '',
      symptoms: {
        'Fever': '发烧', 'Sore throat': '喉咙痛', 'Cough': '咳嗽', 'Headache': '头痛',
        'Stomach ache': '肚子痛', 'Diarrhea': '腹泻', 'Runny nose': '流鼻涕', 'Allergy': '过敏',
        'Toothache': '牙痛', 'Hangover': '宿醉', 'Dizziness': '头晕', 'Nausea': '恶心'
      },
      phrases: {
        'Call an ambulance': '请帮帮我！请叫救护车！',
        'Call the police': '请叫警察！',
        'Where is the nearest hospital?': '最近的医院在哪里？',
        "I'm lost": '我迷路了，请帮帮我。',
        'Do you speak English?': '您会说英语吗？',
        "I'm sick / injured": '我生病了／受伤了，请帮帮我。',
        'Where is a pharmacy?': '药店在哪里？',
        'Help me!': '请帮帮我！',
        'Take me to the nearest police station': '请带我去最近的警察局。',
        'I lost my passport': '我的护照丢了，请帮帮我。',
        'I lost my wallet': '我的钱包丢了，请帮帮我。',
        'I lost my phone': '我的手机丢了，请帮帮我。',
        'I was robbed': '我被抢了，请帮帮我。',
        'Where is the nearest police station?': '最近的警察局在哪里？',
        'I need a police report': '我需要报警回执。',
        'I need help from my embassy': '我需要大使馆的帮助。'
      },
      mods: {
        pharmacy: {
          recommend: '请推荐适合这些症状的药。',
          noallergy: '我没有药物过敏。',
          english: '您会说英语吗？'
        },
        emergency: {
          police: '请叫警察！',
          hospital: '请带我去最近的医院。',
          injury: '我受伤了，请帮帮我。',
          lost: '我迷路了，请帮帮我。'
        },
        hospital: {
          insurance: '我有护照和旅行保险。',
          english: '我想看会说英语的医生。',
          receipt: '请给我医疗费收据和费用明细。',
          cash: '可以用外国信用卡支付吗？'
        },
        police: {
          report: '我需要报警回执。',
          embassy: '我需要大使馆的帮助。',
          english: '您会说英语吗？'
        }
      },
      pharmacy: function (sym) {
        return sym ? '药剂师，我' + sym + '。' : '我身体不舒服。想在药店咨询用药。';
      },
      pharmacyRaw: function (text) { return '药剂师，' + text + '。'; },
      hospital: function (sym) {
        return sym ? '您好，我' + sym + '。我是来看病的。' : '您好，我身体不舒服，想来看病。';
      },
      hospitalRaw: function (text) { return '您好，' + text + '。我是来看病的。'; },
      hospitalCard: '您好，我身体不舒服，想来看病。我有护照和旅行保险。'
    },

    'zh-Hant': {
      code: 'zh-Hant', htmlLang: 'zh-Hant', sep: '',
      symptoms: {
        'Fever': '發燒', 'Sore throat': '喉嚨痛', 'Cough': '咳嗽', 'Headache': '頭痛',
        'Stomach ache': '肚子痛', 'Diarrhea': '腹瀉', 'Runny nose': '流鼻水', 'Allergy': '過敏',
        'Toothache': '牙痛', 'Hangover': '宿醉', 'Dizziness': '頭暈', 'Nausea': '噁心'
      },
      phrases: {
        'Call an ambulance': '請幫幫我！請叫救護車！',
        'Call the police': '請叫警察！',
        'Where is the nearest hospital?': '最近的醫院在哪裡？',
        "I'm lost": '我迷路了，請幫幫我。',
        'Do you speak English?': '您會說英語嗎？',
        "I'm sick / injured": '我生病了／受傷了，請幫幫我。',
        'Where is a pharmacy?': '藥局在哪裡？',
        'Help me!': '請幫幫我！',
        'Take me to the nearest police station': '請帶我去最近的警察局。',
        'I lost my passport': '我的護照丟了，請幫幫我。',
        'I lost my wallet': '我的錢包丟了，請幫幫我。',
        'I lost my phone': '我的手機丟了，請幫幫我。',
        'I was robbed': '我被搶了，請幫幫我。',
        'Where is the nearest police station?': '最近的警察局在哪裡？',
        'I need a police report': '我需要報案證明。',
        'I need help from my embassy': '我需要大使館的幫助。'
      },
      mods: {
        pharmacy: {
          recommend: '請推薦適合這些症狀的藥。',
          noallergy: '我沒有藥物過敏。',
          english: '您會說英語嗎？'
        },
        emergency: {
          police: '請叫警察！',
          hospital: '請帶我去最近的醫院。',
          injury: '我受傷了，請幫幫我。',
          lost: '我迷路了，請幫幫我。'
        },
        hospital: {
          insurance: '我有護照和旅行保險。',
          english: '我想看會說英語的醫生。',
          receipt: '請給我醫療費用收據和明細。',
          cash: '可以用外國信用卡付款嗎？'
        },
        police: {
          report: '我需要報案證明。',
          embassy: '我需要大使館的幫助。',
          english: '您會說英語嗎？'
        }
      },
      pharmacy: function (sym) {
        return sym ? '藥劑師，我' + sym + '。' : '我身體不舒服。想在藥局諮詢用藥。';
      },
      pharmacyRaw: function (text) { return '藥劑師，' + text + '。'; },
      hospital: function (sym) {
        return sym ? '您好，我' + sym + '。我是來看病的。' : '您好，我身體不舒服，想來看診。';
      },
      hospitalRaw: function (text) { return '您好，' + text + '。我是來看病的。'; },
      hospitalCard: '您好，我身體不舒服，想來看診。我有護照和旅行保險。'
    },

    th: {
      code: 'th', htmlLang: 'th', sep: ' ',
      symptoms: {
        'Fever': 'มีไข้', 'Sore throat': 'เจ็บคอ', 'Cough': 'ไอ', 'Headache': 'ปวดหัว',
        'Stomach ache': 'ปวดท้อง', 'Diarrhea': 'ท้องเสีย', 'Runny nose': 'มีน้ำมูก', 'Allergy': 'แพ้',
        'Toothache': 'ปวดฟัน', 'Hangover': 'เมาค้าง', 'Dizziness': 'เวียนหัว', 'Nausea': 'คลื่นไส้'
      },
      phrases: {
        'Call an ambulance': 'ช่วยด้วย! ช่วยเรียกรถพยาบาลด้วย!',
        'Call the police': 'ช่วยเรียกตำรวจด้วย!',
        'Where is the nearest hospital?': 'โรงพยาบาลที่ใกล้ที่สุดอยู่ที่ไหน',
        "I'm lost": 'หลงทางแล้ว ช่วยด้วย',
        'Do you speak English?': 'พูดภาษาอังกฤษได้ไหม',
        "I'm sick / injured": 'ไม่สบายหรือบาดเจ็บ ช่วยด้วย',
        'Where is a pharmacy?': 'ร้านขายยาอยู่ที่ไหน',
        'Help me!': 'ช่วยด้วย!',
        'Take me to the nearest police station': 'ช่วยพาไปสถานีตำรวจที่ใกล้ที่สุดด้วย',
        'I lost my passport': 'ทำหนังสือเดินทางหาย ช่วยด้วย',
        'I lost my wallet': 'ทำกระเป๋าสตางค์หาย ช่วยด้วย',
        'I lost my phone': 'ทำโทรศัพท์มือถือหาย ช่วยด้วย',
        'I was robbed': 'ถูกขโมย ช่วยด้วย',
        'Where is the nearest police station?': 'สถานีตำรวจที่ใกล้ที่สุดอยู่ที่ไหน',
        'I need a police report': 'ต้องการใบแจ้งความจากตำรวจ',
        'I need help from my embassy': 'ต้องการความช่วยเหลือจากสถานทูต'
      },
      mods: {
        pharmacy: {
          recommend: 'ช่วยแนะนำยาที่เหมาะกับอาการนี้ด้วย',
          noallergy: 'ไม่มีประวัติแพ้ยา',
          english: 'พูดภาษาอังกฤษได้ไหม'
        },
        emergency: {
          police: 'ช่วยเรียกตำรวจด้วย!',
          hospital: 'ช่วยพาไปโรงพยาบาลที่ใกล้ที่สุดด้วย',
          injury: 'บาดเจ็บ ช่วยด้วย',
          lost: 'หลงทางแล้ว ช่วยด้วย'
        },
        hospital: {
          insurance: 'มีหนังสือเดินทางและประกันการเดินทาง',
          english: 'อยากพบแพทย์ที่พูดภาษาอังกฤษได้',
          receipt: 'ขอใบเสร็จและใบรายละเอียดค่ารักษาด้วย',
          cash: 'จ่ายด้วยบัตรต่างประเทศได้ไหม'
        },
        police: {
          report: 'ต้องการใบแจ้งความจากตำรวจ',
          embassy: 'ต้องการความช่วยเหลือจากสถานทูต',
          english: 'พูดภาษาอังกฤษได้ไหม'
        }
      },
      pharmacy: function (sym) {
        return sym ? 'เภสัชกรครับ/ค่ะ ' + sym : 'รู้สึกไม่สบาย อยากปรึกษาเรื่องยาที่ร้านขายยา';
      },
      pharmacyRaw: function (text) { return 'เภสัชกรครับ/ค่ะ ' + text; },
      hospital: function (sym) {
        return sym ? 'สวัสดีครับ/ค่ะ ' + sym + ' ขอพบแพทย์' : 'สวัสดีครับ/ค่ะ รู้สึกไม่สบาย ขอพบแพทย์';
      },
      hospitalRaw: function (text) { return 'สวัสดีครับ/ค่ะ ' + text + ' ขอพบแพทย์'; },
      hospitalCard: 'สวัสดีครับ/ค่ะ รู้สึกไม่สบาย ขอพบแพทย์ มีหนังสือเดินทางและประกันการเดินทาง'
    }
  };

  /* Korean phrase / symptom → lexicon entry, for re-translating what the user typed. */
  var MED_ENTRY_BY_KO = {};
  var MED_ENTRY_BY_EN = {};
  (function () {
    LEXICON.forEach(function (e) {
      if (e.tag === 'symptom' || e.tag === 'emergency') {
        MED_ENTRY_BY_KO[e.ko] = e;
        MED_ENTRY_BY_EN[e.en] = e;
      }
    });
  })();

  function cardLocaleFor(countryId) {
    return CARD_COUNTRY[countryId] || null;
  }
  function callInfo(countryId, kind) {
    var c = CALL_NUMBERS[countryId] || CALL_NUMBERS.kr;
    return c[kind] || c.medical;
  }
  function callLabelText(info) {
    return 'Call ' + info.dial + ' now (' + info.what + ')';
  }
  function medChipText(countryId) {
    var cc = CARD_COUNTRY[countryId];
    if (!cc) return '';
    return 'Card language: ' + cc.label + ' (auto)';
  }
  function medInputInfo(value, raw) {
    var ko = (value && value.ko) || '';
    if (value && value.matched && ko) {
      var exact = MED_ENTRY_BY_KO[ko];
      if (exact) {
        if (exact.tag === 'symptom') return { type: 'symptoms', keys: [exact.en] };
        return { type: 'phrase', key: exact.en };
      }
      var parts = ko.split(' 그리고 ');
      var keys = [];
      var allSym = parts.length > 0;
      for (var i = 0; i < parts.length; i++) {
        var ent = MED_ENTRY_BY_KO[parts[i].trim()];
        if (ent && ent.tag === 'symptom') keys.push(ent.en);
        else { allSym = false; break; }
      }
      if (allSym && keys.length) return { type: 'symptoms', keys: keys };
    }
    return { type: 'raw', text: String(raw || '').trim() };
  }
  function joinSymptoms(items, loc) {
    if (!items.length) return '';
    if (loc.code === 'en') {
      if (items.length === 1) return items[0];
      if (items.length === 2) return items[0] + ' and ' + items[1];
      return items.slice(0, -1).join(', ') + ' and ' + items[items.length - 1];
    }
    return items.join(loc.code === 'ja' ? 'と' : (loc.code === 'th' ? 'และ' : '和'));
  }
  function buildLocalizedCard(config, value, mods, raw, loc) {
    var info = medInputInfo(value, raw);
    var sym = '';
    if (info.type === 'symptoms') {
      sym = joinSymptoms(info.keys.map(function (k) { return loc.symptoms[k] || k; }), loc);
    }
    var base = '';
    if (config.id === 'pharmacy') base = (info.type === 'raw' && info.text) ? loc.pharmacyRaw(info.text) : loc.pharmacy(sym || null);
    else if (config.id === 'hospital') base = (info.type === 'raw' && info.text) ? loc.hospitalRaw(info.text) : loc.hospital(sym || null);
    else if (info.type === 'phrase') base = loc.phrases[info.key] || info.text || '';
    else if (info.type === 'symptoms') base = sym;
    else base = info.text || '';
    var out = base || '';
    var modMap = (loc.mods && loc.mods[config.id]) || {};
    (mods || []).forEach(function (m) {
      var piece = modMap[m.id];
      if (!piece) return;
      out = out ? (out + (loc.sep || '') + piece) : piece;
    });
    return out.replace(/\s{2,}/g, ' ').trim();
  }

  /* ---- Survival & fullscreen quick cards (hospital + police / lost items) ---- */
  var QUICK_CARDS = [
    { id: 'btnHospitalCard', type: 'hospital', icon: '🏥', kicker: 'HOSPITAL · SHOW THIS AT THE RECEPTION DESK' },
    { id: 'btnPoliceCard', type: 'phrase', key: 'Call the police', icon: '🚓', kicker: 'POLICE · SHOW THIS TO ANYONE NEARBY' },
    { id: 'btnPoliceStationCard', type: 'phrase', key: 'Take me to the nearest police station', icon: '🏢', kicker: 'POLICE · SHOW THIS TO ANYONE NEARBY' },
    { id: 'btnLostPassportCard', type: 'phrase', key: 'I lost my passport', icon: '🛂', kicker: 'POLICE · SHOW THIS TO ANYONE NEARBY' },
    { id: 'btnLostWalletCard', type: 'phrase', key: 'I lost my wallet', icon: '👛', kicker: 'POLICE · SHOW THIS TO ANYONE NEARBY' }
  ];
  var QUICK_KO_EN = {
    'Call the police': 'Please call the police!',
    'Take me to the nearest police station': 'Please take me to the nearest police station.',
    'I lost my passport': 'I lost my passport. Please help me.',
    'I lost my wallet': 'I lost my wallet. Please help me.'
  };
  function quickCardTexts(def) {
    var cc = cardLocaleFor(state.country);
    if (!cc) {
      if (def.type === 'hospital') {
        return { ko: HOSPITAL_CARD.ko, en: '“' + HOSPITAL_CARD.en + '” · tap to show big', localized: false, lang: 'ko' };
      }
      var ent = MED_ENTRY_BY_EN[def.key];
      return { ko: ent ? ent.ko : '', en: '“' + QUICK_KO_EN[def.key] + '” · tap to show big', localized: false, lang: 'ko' };
    }
    var loc = MED_L10N[cc.locale];
    var text = def.type === 'hospital' ? loc.hospitalCard : (loc.phrases[def.key] || '');
    var sub = loc.code === 'en' ? '' : (def.type === 'hospital' ? MED_L10N.en.hospitalCard : (MED_L10N.en.phrases[def.key] || ''));
    return { ko: text, en: sub, localized: true, lang: cc.htmlLang || loc.htmlLang, chip: medChipText(state.country) };
  }
  function renderQuickCards() {
    QUICK_CARDS.forEach(function (def) {
      var btn = document.getElementById(def.id);
      if (!btn) return;
      var t = quickCardTexts(def);
      var koEl = btn.querySelector('.quick-ko');
      var enEl = btn.querySelector('.quick-en');
      var langEl = btn.querySelector('.quick-lang');
      if (koEl) {
        koEl.textContent = t.ko;
        koEl.setAttribute('lang', t.lang);
        /* v1.1.38 — the big card line shown to police / hospital staff is
           never auto-translated (Korean in Korea, local language abroad). */
        keepOriginal(koEl);
      }
      if (enEl) {
        enEl.textContent = t.en;
        enEl.hidden = !t.en;
        if (t.localized) keepOriginal(enEl); else releaseOriginal(enEl);
      }
      if (langEl) {
        langEl.textContent = t.chip || '';
        langEl.hidden = !t.chip;
      }
    });
    var rowChip = document.getElementById('policeQuickLang');
    if (rowChip) {
      rowChip.textContent = medChipText(state.country);
      rowChip.hidden = !medChipText(state.country);
    }
  }
  function buildQuickPayload(def) {
    var cc = cardLocaleFor(state.country);
    var kind = def.type === 'hospital' ? 'medical' : 'police';
    var ci = callInfo(state.country, kind);
    var t = quickCardTexts(def);
    if (!cc) {
      if (def.type === 'hospital') {
        return {
          ko: HOSPITAL_CARD.ko, ro: HOSPITAL_CARD.ro, en: HOSPITAL_CARD.en, kicker: HOSPITAL_CARD.kicker,
          localized: false, lang: 'ko', speech: ['ko-KR'],
          callNumber: ci.dial, callLabel: callLabelText(ci)
        };
      }
      var ent = MED_ENTRY_BY_EN[def.key];
      return {
        ko: ent ? ent.ko : '', ro: ent ? ent.ro : '', en: QUICK_KO_EN[def.key] || '', kicker: def.kicker,
        localized: false, lang: 'ko', speech: ['ko-KR'],
        callNumber: ci.dial, callLabel: callLabelText(ci)
      };
    }
    var loc = MED_L10N[cc.locale];
    return {
      ko: t.ko, ro: '', en: t.en, kicker: def.kicker,
      localized: true, lang: t.lang, speech: cc.speech, chip: t.chip,
      fallbackText: loc.code === 'th' ? t.en : '',
      fallbackSpeech: loc.code === 'th' ? ['en-US', 'en-GB'] : null,
      callNumber: ci.dial, callLabel: callLabelText(ci)
    };
  }
  function initQuickCards() {
    QUICK_CARDS.forEach(function (def) {
      var btn = document.getElementById(def.id);
      if (!btn) return;
      btn.addEventListener('click', function () { openFullscreen(buildQuickPayload(def)); });
    });
  }
  function updateEmergencyCallUi(config) {
    var bar = $('#emergencyBar');
    if (!bar) return;
    var show = !!(config && config.emergency);
    bar.hidden = !show;
    if (!show) return;
    var ci = callInfo(state.country, config.callKind || 'medical');
    var link = $('#emergencyCall');
    if (link) {
      link.setAttribute('href', 'tel:' + ci.dial);
      var lab = $('#emergencyCallLabel');
      if (lab) lab.textContent = callLabelText(ci);
    }
  }
  function updateMedicalEmergencyLinks() {
    var ci = callInfo(state.country, 'medical');
    var a = $('#medicalEmergencyCall');
    if (a) {
      a.setAttribute('href', 'tel:' + ci.dial);
      var s = $('#medicalEmergencyCallLabel');
      if (s) s.textContent = callLabelText(ci);
    }
    var lin = $('#medicalEmergencyLink');
    if (lin) {
      lin.setAttribute('href', 'tel:' + ci.dial);
      lin.textContent = ci.dial;
    }
    var pci = callInfo(state.country, 'police');
    var pa = $('#policeCall');
    if (pa) {
      pa.setAttribute('href', 'tel:' + pci.dial);
      var ps = $('#policeCallLabel');
      if (ps) ps.textContent = callLabelText(pci);
    }
  }
  function presetNoteText(config) {
    if (!config || !config.note) return '';
    if (!config.medical || state.country === 'kr' || !cardLocaleFor(state.country)) return config.note;
    var kind = config.id === 'police' ? 'police' : 'medical';
    var ci = callInfo(state.country, kind);
    var tail = ci.dial + ' (' + ci.what + ')';
    if (config.id === 'pharmacy') return 'This only helps you talk to a pharmacist — it is not medical advice. In an emergency, call ' + tail + '.';
    if (config.id === 'emergency') return 'Emergency number here: ' + tail + '. Say where you are and what happened.';
    if (config.id === 'hospital') return 'For anything serious, call ' + tail + '. Bring your passport and insurance details.';
    if (config.id === 'police') return 'Police number here: ' + tail + '. Say where you are and what happened.';
    return config.note;
  }
  function updatePresetNote() {
    var note = $('#presetNote');
    if (!note) return;
    var config = getMode(getPreset());
    var text = presetNoteText(config);
    note.textContent = text;
    note.hidden = !text;
  }
  function refreshCountryCards() {
    updatePresetNote();
    updateCard();
    renderQuickCards();
    updateMedicalEmergencyLinks();
  }

  /* ========================================================================
   * 14. Korean Action Cards
   * ====================================================================== */
  /* v1.1.39 — the example sitting in the input box follows the UI language
     (?lang=en|ko|ja|zh). English is the base; the other three reuse spellings
     that the lexicon / CJK alias tables already know, so the Korean sentence,
     romanization and translation come out the same as before. */
  function uiLang() {
    return (window.KPassI18n && window.KPassI18n.lang) || 'en';
  }
  function defaultValueFor(config) {
    var lang = uiLang();
    if (config && config.defaultValues && typeof config.defaultValues[lang] === 'string') {
      return config.defaultValues[lang];
    }
    return (config && config.defaultValue) || '';
  }
  function configDefaultVariants(config) {
    if (!config) return [];
    var out = [];
    if (config.defaultValue) out.push(config.defaultValue);
    var dv = config.defaultValues || {};
    Object.keys(dv).forEach(function (k) { if (dv[k]) out.push(dv[k]); });
    return out;
  }
  function presetDefaultVariants(preset) {
    if (!preset) return [];
    if (preset.modes) {
      var out = [];
      preset.modes.forEach(function (m) { out = out.concat(configDefaultVariants(m)); });
      return out;
    }
    return configDefaultVariants(preset);
  }
  function isPresetDefaultValue(preset, value) {
    if (typeof value !== 'string') return false;
    var v = value.trim();
    if (!v) return false;
    return presetDefaultVariants(preset).some(function (d) { return d.trim() === v; });
  }
  /* Chip label and value for the current UI language. Japanese / Chinese take
     the first alias the CJK index knows for the entry, so tapping a chip also
     goes straight back to Korean. */
  function localizedEntryText(entry, lang) {
    if (!entry) return '';
    lang = lang || uiLang();
    if (lang === 'ko') return entry.ko || entry.en || '';
    if (lang === 'ja' || lang === 'zh') {
      var spec = CJK_ALIASES[entry.en];
      if (spec && spec[lang] && spec[lang].length) return spec[lang][0];
    }
    return entry.short || entry.en || '';
  }
  function getPreset() {
    return PRESETS.find(function (p) { return p.id === state.presetId; }) || PRESETS[0];
  }
  function getMode(preset) {
    if (!preset.modes) return preset;
    var modeId = state.modeByPreset[preset.id] || preset.modes[0].id;
    return preset.modes.find(function (m) { return m.id === modeId; }) || preset.modes[0];
  }
  function renderPresetStrip() {
    var strip = $('#presetStrip');
    if (!strip) return;
    clear(strip);
    PRESETS.forEach(function (p) {
      var btn = el('button', {
        type: 'button',
        class: 'preset' + (p.id === state.presetId ? ' is-active' : ''),
        'aria-pressed': p.id === state.presetId ? 'true' : 'false',
        dataset: { preset: p.id },
        onclick: function () { selectPreset(p.id); }
      }, [
        el('span', { class: 'preset-icon', 'aria-hidden': 'true', text: p.icon }),
        el('span', { class: 'preset-text' }, [
          el('span', { class: 'preset-name', text: p.name }),
          el('span', { class: 'preset-ko notranslate', lang: 'ko', translate: 'no', text: p.koLabel })
        ])
      ]);
      strip.appendChild(btn);
    });
  }
  function selectPreset(id) {
    if (state.presetId === id) return;
    /* remember what was typed for the old preset */
    var input = $('#cardInput');
    if (input) state.drafts[state.presetId] = input.value;
    state.presetId = id;
    var preset = getPreset();
    var config = getMode(preset);
    state.mods = new Set(config.defaultMods || []);
    renderPresetStrip();
    renderPresetFields({ restoreDraft: true });
    renderMods();
    updateCard();
  }
  function renderModeToggle(preset) {
    var wrap = $('#modeToggle');
    if (!wrap) return;
    clear(wrap);
    if (!preset.modes) { wrap.hidden = true; return; }
    wrap.hidden = false;
    var active = getMode(preset).id;
    preset.modes.forEach(function (m) {
      wrap.appendChild(el('button', {
        type: 'button',
        class: 'mode-btn' + (m.id === active ? ' is-active' : ''),
        'aria-pressed': m.id === active ? 'true' : 'false',
        text: m.label,
        onclick: function () {
          if (state.modeByPreset[preset.id] === m.id) return;
          state.modeByPreset[preset.id] = m.id;
          state.mods = new Set(m.defaultMods || []);
          renderPresetFields({ restoreDraft: false });
          renderMods();
          updateCard();
        }
      }));
    });
  }
  function renderPresetFields(opts) {
    opts = opts || {};
    var preset = getPreset();
    var config = getMode(preset);
    var input = $('#cardInput');
    var label = $('#cardInputLabel');
    var hint = $('#cardInputHint');
    var note = $('#presetNote');
    var kicker = $('#cardKicker');
    var kickerIcon = $('#cardKickerIcon');

    if (label) label.textContent = config.inputLabel;
    if (input) {
      input.placeholder = config.placeholder;
      var draft = state.drafts[preset.id];
      var useDraft = opts.restoreDraft && typeof draft === 'string' && !isPresetDefaultValue(preset, draft);
      input.value = useDraft ? draft : defaultValueFor(config);
      if (!useDraft) delete state.drafts[preset.id];
      input.setAttribute('aria-label', config.inputLabel);
    }
    if (hint) hint.textContent = config.inputHint;
    var noteText = typeof presetNoteText === 'function' ? presetNoteText(config) : (config.note || '');
    if (note) note.textContent = noteText;
    if (note) note.hidden = !noteText;
    if (kicker) kicker.textContent = config.kicker;
    if (kickerIcon) kickerIcon.textContent = preset.icon;

    renderModeToggle(preset);

    /* suggestion chips */
    var chips = $('#suggestionChips');
    if (chips) {
      clear(chips);
      var items = tagSuggestions(config.suggestionTag, config.suggestions).filter(function (e) {
        return config.suggestions.length === 0 ? false : config.suggestions.indexOf(e.en) !== -1;
      });
      if (config.suggestionTag && items.length) {
        chips.hidden = false;
        var chipLang = uiLang();
        items.forEach(function (entry) {
          var chipText = localizedEntryText(entry, chipLang);
          chips.appendChild(el('button', {
            type: 'button',
            class: 'chip',
            'aria-label': 'Use ' + chipText,
            text: chipText,
            onclick: function () {
              input.value = chipText;
              state.drafts[preset.id] = input.value;
              updateCard();
              input.focus();
            }
          }));
        });
      } else {
        chips.hidden = true;
      }
    }

    /* NAVER Map lookup under the input */
    var mapLink = $('#mapLookup');
    if (mapLink) {
      mapLink.hidden = !preset.mapLookup;
      if (preset.mapLookup) mapLink.dataset.mapZoom = '16.00';
    }
    var emergencyBar = $('#emergencyBar');
    if (emergencyBar) emergencyBar.hidden = !config.emergency;

    /* v1.1.24 — while the 🍲 Restaurant (식당) preset is chosen, the shortcut
       banner right below the preset strip is highlighted (it points to the
       diet & allergy card + AI photo check at the top of the Snap tab). */
    var dietShortcut = $('#dietShortcut');
    if (dietShortcut) dietShortcut.classList.toggle('is-food', preset.id === 'food');
  }
  function renderMods() {
    var row = $('#modifierPills');
    if (!row) return;
    clear(row);
    var config = getMode(getPreset());
    (config.mods || []).forEach(function (m) {
      var on = state.mods.has(m.id);
      row.appendChild(el('button', {
        type: 'button',
        class: 'pill' + (on ? ' is-on' : ''),
        'aria-pressed': on ? 'true' : 'false',
        text: m.label,
        onclick: function () {
          if (state.mods.has(m.id)) state.mods.delete(m.id); else state.mods.add(m.id);
          renderMods();
          updateCard();
        }
      }));
    });
  }
  function updateCard() {
    var preset = getPreset();
    var config = getMode(preset);
    var input = $('#cardInput');
    var raw = (input && input.value.trim()) || defaultValueFor(config) || '';
    var value = localize(raw);
    var mods = (config.mods || []).filter(function (m) { return state.mods.has(m.id); });

    var koEl = $('#cardKo');
    var roEl = $('#cardRo');
    var enEl = $('#cardEn');
    var hintEl = $('#cardHint');
    var mapLink = $('#mapLookup');
    var pronBlock = $('#pronBlock');
    var bi = $('#bilingual');
    var chipEl = $('#cardLangChip');
    var copyBtn = $('#btnCopy');
    var studyTip = $('#studyTip');

    var cc = cardLocaleFor(state.country);
    var loc = (config.medical && cc) ? MED_L10N[cc.locale] : null;

    if (loc) {
      /* v1.1.16 — outside Korea: Emergency / Police / Hospital / Pharmacy cards
         switch to the active country's language and voice. */
      var text = buildLocalizedCard(config, value, mods, raw, loc);
      var sub = loc.code === 'en' ? '' : buildLocalizedCard(config, value, mods, raw, MED_L10N.en);
      if (koEl) {
        koEl.textContent = text;
        koEl.setAttribute('lang', cc.htmlLang || loc.htmlLang);
        keepOriginal(koEl);
      }
      if (roEl) roEl.textContent = '';
      if (pronBlock) pronBlock.hidden = true;
      if (enEl) {
        enEl.textContent = sub;
        enEl.hidden = !sub;
        enEl.setAttribute('lang', 'en');
        if (sub) keepOriginal(enEl); else releaseOriginal(enEl);
      }
      if (bi) bi.hidden = true;
      if (hintEl) { hintEl.textContent = ''; hintEl.hidden = true; }
      if (chipEl) { chipEl.textContent = medChipText(state.country); chipEl.hidden = false; }
      if (studyTip) studyTip.hidden = true;
      if (copyBtn) copyBtn.textContent = '📋 Copy card text';

      var lKind = config.id === 'police' ? 'police' : (config.callKind || 'medical');
      var lci = config.medical ? callInfo(state.country, lKind) : null;
      state.current = {
        ko: text, ro: '', en: sub, kicker: config.kicker,
        emergency: !!config.emergency, raw: raw, pair: null,
        localized: true, lang: cc.htmlLang || loc.htmlLang,
        speech: cc.speech, localeCode: loc.code,
        chip: medChipText(state.country),
        fallbackText: loc.code === 'th' ? sub : '',
        fallbackSpeech: loc.code === 'th' ? ['en-US', 'en-GB'] : null,
        callNumber: lci ? lci.dial : '',
        callLabel: lci ? callLabelText(lci) : ''
      };
      updateEmergencyCallUi(config);
      if (mapLink && preset.mapLookup) {
        mapLink.dataset.mapQuery = raw;
        mapLink.setAttribute('href', naverWebUrl(raw));
        var mapLabelL = $('#mapLookupLabel');
        if (mapLabelL) mapLabelL.textContent = preset.mapHint || 'Look up on NAVER Map';
      }
      return;
    }

    /* Korean default — unchanged inside Korea (and for non-medical presets). */
    var built = config.build(value, mods);
    if (value.kind === 'korean' || value.src === 'cjk') built.en = '';
    if (value.kind === 'empty') { built.ko = ''; built.ro = ''; built.en = ''; }

    if (koEl) {
      koEl.textContent = built.ko;
      koEl.setAttribute('lang', 'ko');
      /* v1.1.38 — the Korean sentence and its romanization are shown to the
         driver / staff: keep them out of auto-translate on every UI language. */
      keepOriginal(koEl);
    }
    if (roEl) {
      roEl.textContent = built.ro;
      keepOriginal(roEl);
    }
    if (pronBlock) pronBlock.hidden = !built.ro;
    if (enEl) {
      enEl.textContent = built.en;
      enEl.hidden = !built.en;
      enEl.removeAttribute('lang');
      releaseOriginal(enEl);
    }
    if (chipEl) { chipEl.textContent = ''; chipEl.hidden = true; }
    if (studyTip) studyTip.hidden = false;
    if (copyBtn) copyBtn.textContent = '📋 Copy Korean';

    /* Bilingual pair: the English the user typed + its Korean translation side by side */
    var showPair = value.matched && (value.kind === 'exact' || value.kind === 'composed' || value.kind === 'mixed');
    if (bi) {
      bi.hidden = !showPair;
      if (showPair) {
        var biLabel = $('.bilingual-label', bi);
        if (biLabel) biLabel.textContent = value.src === 'cjk' ? 'Japanese / Chinese → Korean' : 'English → Korean';
        $('#biKo').textContent = value.ko;
        $('#biEn').textContent = '(' + raw + ')';
        keepOriginal($('#biKo'));
        var biRo = $('#biRo');
        if (biRo) {
          biRo.textContent = value.ro ? '🗣 ' + value.ro : '';
          biRo.hidden = !value.ro;
          keepOriginal(biRo);
        }
      } else {
        /* v1.1.42 — clear the hidden pair so an earlier language’s original
           (e.g. “(明洞站6号出口)” left after switching zh → ko) never lingers
           in the DOM once the card no longer shows a pair. */
        var biKoEl = $('#biKo'), biEnEl = $('#biEn'), biRoEl = $('#biRo');
        if (biKoEl) biKoEl.textContent = '';
        if (biEnEl) biEnEl.textContent = '';
        if (biRoEl) { biRoEl.textContent = ''; biRoEl.hidden = true; }
      }
    }
    var pair = showPair ? { ko: value.ko, en: raw } : null;

    var hint = '';
    if (value.kind === 'raw') hint = 'No Korean name found for that text, so it stays as you typed it. Try a suggestion, or search it on NAVER Map and paste the Korean name.';
    else if (value.kind === 'korean') hint = 'You typed Korean — using your text as typed. The pronunciation hint is approximate.';
    else if (value.kind === 'mixed') hint = value.src === 'cjk'
      ? 'Translated the Japanese or Chinese words it knows — check the Korean before showing it.'
      : 'Some words were translated from your English. Check the Korean name before showing it.';
    if (hintEl) { hintEl.textContent = hint; hintEl.hidden = !hint; }

    var kKind = config.id === 'police' ? 'police' : (config.callKind || 'medical');
    var kci = config.medical ? callInfo('kr', kKind) : null;
    state.current = {
      ko: built.ko, ro: built.ro, en: built.en, kicker: config.kicker,
      emergency: !!config.emergency, raw: raw, pair: pair,
      localized: false, lang: 'ko', speech: ['ko-KR'],
      callNumber: kci ? kci.dial : '', callLabel: kci ? callLabelText(kci) : ''
    };
    updateEmergencyCallUi(config);

    if (mapLink && preset.mapLookup) {
      mapLink.dataset.mapQuery = raw;
      mapLink.setAttribute('href', naverWebUrl(raw));
      var mapLabel = $('#mapLookupLabel');
      if (mapLabel) mapLabel.textContent = preset.mapHint || 'Look up on NAVER Map';
    }
  }
  /* v1.1.39 — when the UI language changes, an untouched example swaps to the
     new language's example; anything the traveller typed (or tapped from a
     chip) is left exactly as it is. i18n fires kpass:lang on every re-applied
     translation, so remember the language we last drew for and act only when
     it actually changes. */
  var lastCardLang = null;
  function handleCardLangChange() {
    var lang = uiLang();
    if (lang === lastCardLang) return;
    lastCardLang = lang;
    var input = $('#cardInput');
    if (!input) return;
    var preset = getPreset();
    var draft = state.drafts[preset.id];
    var edited = typeof draft === 'string'
      ? !isPresetDefaultValue(preset, draft)
      : (input.value.trim() !== '' && !isPresetDefaultValue(preset, input.value));
    if (!edited) {
      delete state.drafts[preset.id];
      renderPresetFields({ restoreDraft: false });
    } else {
      renderPresetFields({ restoreDraft: true });
    }
    updateCard();
  }
  function initCards() {
    var input = $('#cardInput');
    if (!input) return;
    var preset = getPreset();
    var config = getMode(preset);
    state.mods = new Set(config.defaultMods || []);
    renderPresetStrip();
    renderPresetFields({ restoreDraft: false });
    renderMods();
    updateCard();
    lastCardLang = uiLang();

    input.addEventListener('input', function () {
      var p = getPreset();
      state.drafts[p.id] = input.value;
      updateCard();
    });
    document.addEventListener('kpass:lang', handleCardLangChange);
    input.addEventListener('keydown', function (ev) {
      if (ev.key === 'Enter' && state.current.ko) {
        ev.preventDefault();
        openFullscreen(state.current);
      }
    });

    $('#btnCopy').addEventListener('click', function () { copyCurrent(state.current); });
    $('#btnListen').addEventListener('click', function () { speakCurrent(state.current, this, 1.0); });
    $('#btnSlow').addEventListener('click', function () { speakCurrent(state.current, this, 0.7); });
    $('#btnFullscreen').addEventListener('click', function () { openFullscreen(state.current); });
    $('#btnEmergencyFullscreen').addEventListener('click', function () { openFullscreen(state.current); });

    /* v1.1.24 — the banner under the preset strip jumps to the Snap tab and
       scrolls smoothly to the diet & allergy card (#dietCard) at its top. */
    var dietShortcutBtn = $('#dietShortcutBtn');
    if (dietShortcutBtn) {
      dietShortcutBtn.addEventListener('click', function () {
        activateTab('snap', { scroll: false });
        var dietCard = $('#dietCard');
        if (!dietCard) return;
        /* v1.1.28 (#7195) — the diet card is a <details> folded by default;
           coming from the Cards-tab shortcut always opens it before scrolling. */
        if (dietCard.tagName === 'DETAILS') dietCard.open = true;
        window.requestAnimationFrame(function () {
          dietCard.scrollIntoView({ behavior: 'smooth', block: 'start' });
          dietCard.classList.add('is-flash');
          window.setTimeout(function () { dietCard.classList.remove('is-flash'); }, 1600);
        });
      });
    }

    if ('speechSynthesis' in window) {
      refreshVoices();
      if (window.speechSynthesis.addEventListener) {
        window.speechSynthesis.addEventListener('voiceschanged', refreshVoices);
      } else {
        window.speechSynthesis.onvoiceschanged = refreshVoices;
      }
    }
  }

  /* ========================================================================
   * 16. Travel Snap — polaroid photo corner
   * “Take Photo” opens a live viewfinder through getUserMedia (rear camera when
   * the device has one) and falls back to the phone's own camera app through a
   * file input with capture="environment" when the browser has no camera API,
   * the permission is denied, or the page runs inside a WebView. “From Gallery”
   * is a plain photo picker. Either way the photo is redrawn on a canvas at
   * 720px and kept as a JPEG data URL in IndexedDB (kpass-db → snaps, up to
   * 100 polaroids) — nothing is uploaded. When IndexedDB is unavailable (some
   * restricted WebViews) it falls back to localStorage (kpass.photos.v1), and
   * polaroids saved there by older versions are migrated on first load.
   * ====================================================================== */
  var SNAP_KEY = 'kpass.photos.v1'; /* legacy localStorage store + fallback */
  var SNAP_DB_NAME = 'kpass-db';
  var SNAP_STORE = 'snaps';
  var SNAP_MAX = 100; /* MAX_PHOTOS */
  var SNAP_SIDE = 720;
  var SNAP_QUALITY = 0.78;
  var snapPhotos = [];
  var snapStream = null; /* MediaStream while the live viewfinder is open */
  var snapDb = null; /* IDBDatabase when IndexedDB is available */
  var snapQueue = Promise.resolve(); /* serialises the initial load and writes */

  function snapRun(task) {
    var next = snapQueue.then(task, task);
    snapQueue = next.then(function () {}, function () {});
    return next;
  }

  function snapNormalize(p) {
    if (!p || typeof p.data !== 'string' || !/^data:image\//.test(p.data)) return null;
    return {
      id: String(p.id || 'p' + p.ts),
      ts: Number(p.ts) || Date.now(),
      data: p.data,
      note: typeof p.note === 'string' ? p.note : ''
    };
  }

  function snapSort(list) {
    return list.sort(function (a, b) { return b.ts - a.ts; });
  }

  /* ---- IndexedDB store: kpass-db / objectStore “snaps”, keyed by id ---- */

  function snapIdbOpen() {
    return new Promise(function (resolve) {
      if (!window.indexedDB) { resolve(null); return; }
      var req;
      try { req = window.indexedDB.open(SNAP_DB_NAME, 1); } catch (e) { resolve(null); return; }
      req.onupgradeneeded = function () {
        try {
          var db = req.result;
          if (db && !db.objectStoreNames.contains(SNAP_STORE)) {
            db.createObjectStore(SNAP_STORE, { keyPath: 'id' });
          }
        } catch (e) { /* handled by the request's error event */ }
      };
      req.onsuccess = function () { resolve(req.result || null); };
      req.onerror = function () { resolve(null); };
      req.onblocked = function () { resolve(null); };
    });
  }

  function snapIdbAll() {
    return new Promise(function (resolve, reject) {
      if (!snapDb) { reject(new Error('idb-unavailable')); return; }
      var rows = [];
      var tx;
      try {
        tx = snapDb.transaction(SNAP_STORE, 'readonly');
        var req = tx.objectStore(SNAP_STORE).openCursor();
        req.onsuccess = function () {
          var cursor = req.result;
          if (cursor) { rows.push(cursor.value); cursor.continue(); }
        };
        req.onerror = function () { reject(req.error || new Error('idb-read')); };
        tx.oncomplete = function () { resolve(rows); };
        tx.onerror = function () { reject(tx.error || new Error('idb-read')); };
        tx.onabort = function () { reject(tx.error || new Error('idb-abort')); };
      } catch (e) { reject(e); }
    });
  }

  function snapIdbWrite(puts, deletes) {
    return new Promise(function (resolve, reject) {
      if (!snapDb) { reject(new Error('idb-unavailable')); return; }
      var tx;
      try { tx = snapDb.transaction(SNAP_STORE, 'readwrite'); } catch (e) { reject(e); return; }
      try {
        var store = tx.objectStore(SNAP_STORE);
        (puts || []).forEach(function (p) { store.put(p); });
        (deletes || []).forEach(function (id) { store.delete(id); });
      } catch (e) {
        try { tx.abort(); } catch (e2) { /* ignore */ }
        reject(e);
        return;
      }
      tx.oncomplete = function () { resolve(true); };
      tx.onerror = function () { reject(tx.error || new Error('idb-write')); };
      tx.onabort = function () { reject(tx.error || new Error('idb-abort')); };
    });
  }

  /* ---- localStorage fallback (restricted WebViews without IndexedDB) ---- */

  function snapLocalRead() {
    var raw = storage.get(SNAP_KEY, []);
    if (!Array.isArray(raw)) return [];
    return snapSort(raw.map(snapNormalize).filter(Boolean)).slice(0, SNAP_MAX);
  }

  function snapLocalWrite(list) {
    try {
      window.localStorage.setItem(SNAP_KEY, JSON.stringify(list));
      return true;
    } catch (e) {
      return false; /* private mode or the quota is full */
    }
  }

  /* Move polaroids saved by v1.1.10 and earlier (localStorage) into IndexedDB. */
  function snapMigrateLegacy() {
    var raw;
    try { raw = window.localStorage.getItem(SNAP_KEY); } catch (e) { return Promise.resolve(false); }
    if (raw === null) return Promise.resolve(false);
    var parsed;
    try { parsed = JSON.parse(raw); } catch (e) { parsed = null; }
    var legacy = Array.isArray(parsed) ? parsed.map(snapNormalize).filter(Boolean) : [];
    if (!legacy.length) {
      try { window.localStorage.removeItem(SNAP_KEY); } catch (e) { /* ignore */ }
      return Promise.resolve(false);
    }
    return snapIdbAll().then(function (rows) {
      var seen = {};
      var merged = [];
      rows.map(snapNormalize).filter(Boolean).forEach(function (p) {
        if (!seen[p.id]) { seen[p.id] = true; merged.push(p); }
      });
      legacy.forEach(function (p) {
        if (!seen[p.id]) { seen[p.id] = true; merged.push(p); }
      });
      merged = snapSort(merged).slice(0, SNAP_MAX);
      return snapIdbWrite(merged, []).then(function () {
        /* Only drop the old key once the IndexedDB transaction committed. */
        try { window.localStorage.removeItem(SNAP_KEY); } catch (e) { /* ignore */ }
        return true;
      });
    }).catch(function () { return false; });
  }

  function snapLoadAll() {
    if (!snapDb) return Promise.resolve(snapLocalRead());
    return snapIdbAll().then(function (rows) {
      return snapSort(rows.map(snapNormalize).filter(Boolean)).slice(0, SNAP_MAX);
    });
  }

  /* Save the new list, dropping the oldest polaroids if the quota is full. */
  function snapPersistCandidate(candidate) {
    if (!snapDb) {
      var list = candidate.slice();
      while (list.length) {
        if (snapLocalWrite(list)) return Promise.resolve(list);
        if (list.length === 1) return Promise.resolve(null);
        list.pop();
      }
      return Promise.resolve(null);
    }
    var attempt = function (target) {
      var prevIds = {};
      snapPhotos.forEach(function (p) { prevIds[p.id] = true; });
      var keep = {};
      target.forEach(function (p) { keep[p.id] = true; });
      var puts = target.filter(function (p) { return !prevIds[p.id]; });
      var deletes = snapPhotos.filter(function (p) { return !keep[p.id]; })
        .map(function (p) { return p.id; });
      return snapIdbWrite(puts, deletes).then(function () {
        return target;
      }).catch(function () {
        if (target.length <= 1) return null;
        var dropped = target[target.length - 1];
        return snapIdbWrite([], [dropped.id]).catch(function () {}).then(function () {
          return attempt(target.slice(0, -1));
        });
      });
    };
    return attempt(candidate);
  }

  function snapPad(n) { return (n < 10 ? '0' : '') + n; }

  /* 2026.12.16 14:07 — the same in every UI language. */
  function snapStamp(ts) {
    var d = new Date(ts);
    return d.getFullYear() + '.' + snapPad(d.getMonth() + 1) + '.' + snapPad(d.getDate()) +
      ' ' + snapPad(d.getHours()) + ':' + snapPad(d.getMinutes());
  }

  function snapFileStamp(ts) {
    var d = new Date(ts);
    return d.getFullYear() + snapPad(d.getMonth() + 1) + snapPad(d.getDate()) + '-' + snapPad(d.getHours()) + snapPad(d.getMinutes());
  }

  /* Square-cornered Koko badge, the same tiger as the hero. */
  function snapKokoBadge() {
    var svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 220 220');
    svg.setAttribute('aria-hidden', 'true');
    var use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
    use.setAttribute('href', '#koko');
    svg.appendChild(use);
    return el('span', { class: 'polaroid-koko' }, [svg]);
  }

  /* ---- v1.1.14 — “📤 Share” Polaroid quiz card (📍 Where / ❓ What) ----
   * A 1080×1320 white polaroid is drawn on a canvas (photo, big localized
   * headline, date stamp, memo or comment prompt, Koko badge + footer), turned
   * into k-freepass-guess-where.jpg and handed to the native share sheet with
   * the quiz caption. A tiny 2-pill toggle picks the question: 「📍 Where?」
   * (default) or 「❓ What?」. Where file sharing is unavailable (desktop /
   * WebView) the image is downloaded and the caption copied instead.
   * Nothing is uploaded: the share sheet and clipboard are the only exits. */
  /* v1.1.40 — share captions and the polaroid footer now use the custom domain. */
  var SNAP_SHARE_URL = 'https://k-freepass.com/';
  var SNAP_SHARE_BRAND = 'K-FreePass · k-freepass.com';
  var SNAP_SHARE_FILE = 'k-freepass-guess-where.jpg';
  var SNAP_SHARE_FONT = '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", "Apple SD Gothic Neo", "Noto Sans KR", "Noto Sans CJK KR", "Hiragino Sans", "PingFang SC", "Microsoft YaHei", Arial, "Liberation Sans", sans-serif';
  var SNAP_SHARE_TEXT = {
    en: {
      where: {
        headline: '📍 Guess where in Korea?!',
        prompt: 'Drop your guess in the comments! 👇',
        title: 'Guess where in Korea?!',
        caption: '📍 Guess where in Korea?! Drop your answer below 👇 #KoreaTravel #KFreePass ' + SNAP_SHARE_URL
      },
      what: {
        headline: '❓ Guess what this is in Korea?!',
        prompt: 'Drop your guess in the comments! 👇',
        title: 'Guess what this is in Korea?!',
        caption: '❓ Guess what this is in Korea?! Drop your answer below 👇 #KoreaTravel #KFreePass ' + SNAP_SHARE_URL
      },
      downloaded: 'Polaroid image downloaded — caption copied. Post it and see who can guess! 📤',
      downloadedNoCopy: 'Polaroid image downloaded as k-freepass-guess-where.jpg — attach it to your post!',
      failed: 'Could not create the share image. Try again in a moment.'
    },
    ko: {
      where: {
        headline: '📍 여기 한국의 어디일까요?',
        prompt: '이게 어디일지 댓글로 맞혀보세요! 👇',
        title: '여기 한국의 어디일까요?',
        caption: '📍 여기 한국의 어디일까요? 댓글로 정답을 남겨주세요 👇 #한국여행 #KFreePass ' + SNAP_SHARE_URL
      },
      what: {
        headline: '❓ 한국의 이게 무엇일까요?',
        prompt: '이게 무엇일지 댓글로 맞혀보세요! 👇',
        title: '한국의 이게 무엇일까요?',
        caption: '❓ 한국의 이게 무엇일까요? 댓글로 정답을 남겨주세요 👇 #한국여행 #KFreePass ' + SNAP_SHARE_URL
      },
      downloaded: '폴라로이드 이미지를 내려받았어요 — 캡션도 복사했어요. 올려서 친구들에게 퀴즈를 내보세요! 📤',
      downloadedNoCopy: '폴라로이드 이미지를 내려받았어요(k-freepass-guess-where.jpg) — 게시물에 첨부해 보세요!',
      failed: '공유 이미지를 만들지 못했어요. 잠시 후 다시 시도해 주세요.'
    },
    ja: {
      where: {
        headline: '📍 ここ韓国のどこでしょう？',
        prompt: 'コメントで場所を当ててみてね！ 👇',
        title: 'ここ韓国のどこでしょう？',
        caption: '📍 ここ韓国のどこでしょう？ コメントで予想を書いてね 👇 #韓国旅行 #KFreePass ' + SNAP_SHARE_URL
      },
      what: {
        headline: '❓ これ韓国の何でしょう？',
        prompt: 'コメントで正体を当ててみてね！ 👇',
        title: 'これ韓国の何でしょう？',
        caption: '❓ これ韓国の何でしょう？ コメントで予想を書いてね 👇 #韓国旅行 #KFreePass ' + SNAP_SHARE_URL
      },
      downloaded: 'ポラロイド画像を保存しました — キャプションもコピーしました。投稿して友だちに出題しよう！ 📤',
      downloadedNoCopy: 'ポラロイド画像を保存しました（k-freepass-guess-where.jpg）— 投稿に添付してね！',
      failed: '共有画像を作れませんでした。少し時間をおいてもう一度お試しください。'
    },
    zh: {
      where: {
        headline: '📍 猜猜这是韩国哪里？',
        prompt: '在评论区写下你猜的地方吧！ 👇',
        title: '猜猜这是韩国哪里？',
        caption: '📍 猜猜这是韩国哪里？ 在评论区留下你的答案吧 👇 #韩国旅行 #KFreePass ' + SNAP_SHARE_URL
      },
      what: {
        headline: '❓ 猜猜这是韩国什么？',
        prompt: '在评论区写下你猜的东西吧！ 👇',
        title: '猜猜这是韩国什么？',
        caption: '❓ 猜猜这是韩国什么？ 在评论区留下你的答案吧 👇 #韩国旅行 #KFreePass ' + SNAP_SHARE_URL
      },
      downloaded: '拍立得图片已下载 — 文案也已复制。发出去让大家猜猜看吧！ 📤',
      downloadedNoCopy: '拍立得图片已下载（k-freepass-guess-where.jpg）— 把它附在你的帖子里吧！',
      failed: '无法生成分享图片，请稍后再试。'
    }
  };

  /* mode: 'where' (default) or 'what'; returns the headline/prompt/title/caption + toasts. */
  function snapShareStrings(mode) {
    var lang = (window.KPassI18n && window.KPassI18n.lang) || 'en';
    var pack = SNAP_SHARE_TEXT[lang] || SNAP_SHARE_TEXT.en;
    var m = (mode === 'what' ? pack.what : pack.where) || pack.where;
    return {
      headline: m.headline,
      prompt: m.prompt,
      title: m.title,
      caption: m.caption,
      downloaded: pack.downloaded,
      downloadedNoCopy: pack.downloadedNoCopy,
      failed: pack.failed
    };
  }

  /* 2026.12.16 — YYYY.MM.DD for the shared polaroid's date stamp. */
  function snapDateStamp(ts) {
    var d = new Date(ts);
    return d.getFullYear() + '.' + snapPad(d.getMonth() + 1) + '.' + snapPad(d.getDate());
  }

  function snapRoundRect(ctx, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  /* Word-wrap a line into at most maxLines lines, breaking very long tokens by character. */
  function snapWrapLines(ctx, text, maxWidth, maxLines) {
    var raw = String(text || '').replace(/\s+/g, ' ').trim();
    if (!raw) return [];
    var lines = [];
    var cur = '';
    var pushWord = function (word) {
      if (cur && ctx.measureText(cur + ' ' + word).width > maxWidth) { lines.push(cur); cur = word; }
      else cur = cur ? cur + ' ' + word : word;
    };
    raw.split(' ').forEach(function (word) {
      if (ctx.measureText(word).width <= maxWidth) { pushWord(word); return; }
      var part = '';
      for (var i = 0; i < word.length; i++) {
        var ch = word.charAt(i);
        if (part && ctx.measureText(part + ch).width > maxWidth) {
          if (cur) { lines.push(cur); cur = ''; }
          lines.push(part);
          part = ch;
        } else {
          part += ch;
        }
      }
      if (part) pushWord(part);
    });
    if (cur) lines.push(cur);
    if (lines.length > maxLines) {
      lines = lines.slice(0, maxLines);
      var last = lines[maxLines - 1];
      while (last.length > 1 && ctx.measureText(last + '…').width > maxWidth) last = last.slice(0, -1);
      lines[maxLines - 1] = last + '…';
    }
    return lines;
  }

  /* The Koko mascot sprite as a standalone SVG image (gradients kept, CSS animation dropped). */
  function snapKokoShareImage(done) {
    try {
      var sym = document.getElementById('koko');
      if (!sym || !window.Image) { done(null); return; }
      var defs = '';
      ['kokoFur', 'kokoCap'].forEach(function (id) {
        var g = document.getElementById(id);
        if (g && g.outerHTML) defs += g.outerHTML;
      });
      var body = sym.innerHTML.replace(/<style[\s\S]*?<\/style>/g, '');
      var svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 220 220"><defs>' + defs + '</defs>' + body + '</svg>';
      var img = new window.Image();
      img.onload = function () { done(img); };
      img.onerror = function () { done(null); };
      img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
    } catch (e) { done(null); }
  }

  /* Draw the 1080×1320 quiz polaroid for one saved photo. mode: 'where' | 'what'. */
  function snapBuildShareCanvas(photo, mode, done) {
    var T = snapShareStrings(mode);
    snapKokoShareImage(function (koko) {
      var img = new window.Image();
      img.onerror = function () { done(null); };
      img.onload = function () {
        try {
          var W = 1080, H = 1320;
          var canvas = document.createElement('canvas');
          canvas.width = W;
          canvas.height = H;
          var ctx = canvas.getContext ? canvas.getContext('2d') : null;
          if (!ctx) { done(null); return; }
          var FONT = SNAP_SHARE_FONT;
          var maxW = W - 112;

          /* white polaroid paper */
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, W, H);

          /* photo frame: 968×700 with soft rounded corners and a gentle shadow */
          var PX = 56, PY = 56, PW = 968, PH = 700, PR = 26;
          ctx.save();
          ctx.shadowColor = 'rgba(20, 24, 33, 0.16)';
          ctx.shadowBlur = 26;
          ctx.shadowOffsetY = 10;
          ctx.fillStyle = '#FFFFFF';
          snapRoundRect(ctx, PX, PY, PW, PH, PR);
          ctx.fill();
          ctx.restore();

          var iw = img.naturalWidth || img.width;
          var ih = img.naturalHeight || img.height;
          if (iw && ih) {
            var frameRatio = PW / PH;
            var srcRatio = iw / ih;
            var sw, sh, sx, sy;
            if (srcRatio > frameRatio) { sh = ih; sw = ih * frameRatio; sx = (iw - sw) / 2; sy = 0; }
            else { sw = iw; sh = iw / frameRatio; sx = 0; sy = (ih - sh) / 2; }
            ctx.save();
            snapRoundRect(ctx, PX, PY, PW, PH, PR);
            ctx.clip();
            ctx.fillStyle = '#F2F0EA';
            ctx.fillRect(PX, PY, PW, PH);
            ctx.drawImage(img, sx, sy, sw, sh, PX, PY, PW, PH);
            ctx.restore();
          }
          ctx.save();
          snapRoundRect(ctx, PX, PY, PW, PH, PR);
          ctx.strokeStyle = 'rgba(20, 24, 33, 0.08)';
          ctx.lineWidth = 2;
          ctx.stroke();
          ctx.restore();

          ctx.textAlign = 'center';
          ctx.textBaseline = 'alphabetic';

          /* big bold headline in the active UI language (shrunk to fit one line).
             ❓ gets VS16 so canvas picks the colour emoji font, like 📍 does. */
          var headText = String(T.headline).replace(/\u2753(?!\uFE0F)/g, '\u2753\uFE0F');
          var hSize = 76;
          do {
            ctx.font = '800 ' + hSize + 'px ' + FONT;
            if (ctx.measureText(headText).width <= maxW) break;
            hSize -= 2;
          } while (hSize > 40);
          ctx.fillStyle = '#141821';
          ctx.fillText(headText, W / 2, 862);

          /* date stamp YYYY.MM.DD */
          ctx.font = '700 30px ' + FONT;
          ctx.fillStyle = '#7C8494';
          try { ctx.letterSpacing = '3px'; } catch (e) { /* older browsers */ }
          ctx.fillText(snapDateStamp(photo.ts), W / 2, 926);
          try { ctx.letterSpacing = '0px'; } catch (e) { /* ignore */ }

          /* memo, or the comment-game prompt when the note is empty */
          var note = String(photo.note || '').replace(/\s+/g, ' ').trim();
          if (note) {
            ctx.font = '700 42px ' + FONT;
            ctx.fillStyle = '#1E2534';
            var lines = snapWrapLines(ctx, note, maxW, 2);
            for (var li = 0; li < lines.length; li++) {
              ctx.fillText(lines[li], W / 2, 1004 + li * 56);
            }
          } else {
            ctx.font = '800 40px ' + FONT;
            var pw = Math.min(maxW - 48, ctx.measureText(T.prompt).width);
            var pillW = pw + 64;
            var pillX = (W - pillW) / 2;
            var pillY = 966;
            ctx.fillStyle = '#EEF2FF';
            snapRoundRect(ctx, pillX, pillY, pillW, 76, 38);
            ctx.fill();
            ctx.save();
            ctx.strokeStyle = 'rgba(31, 69, 214, 0.22)';
            ctx.lineWidth = 2;
            snapRoundRect(ctx, pillX, pillY, pillW, 76, 38);
            ctx.stroke();
            ctx.restore();
            ctx.fillStyle = '#1F45D6';
            ctx.fillText(T.prompt, W / 2, pillY + 51, pw);
          }

          /* subtle divider + Koko badge and footer */
          ctx.strokeStyle = '#ECE8DC';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(56, 1168);
          ctx.lineTo(W - 56, 1168);
          ctx.stroke();

          var fSize = 25;
          ctx.font = '600 ' + fSize + 'px ' + FONT;
          var tw = ctx.measureText(SNAP_SHARE_BRAND).width;
          var badge = 52;
          var gap = 14;
          if (tw + badge + gap > maxW) {
            fSize = 21;
            ctx.font = '600 ' + fSize + 'px ' + FONT;
            tw = ctx.measureText(SNAP_SHARE_BRAND).width;
          }
          var total = badge + gap + tw;
          var startX = (W - total) / 2;
          var cy = 1246;
          var cx = startX + badge / 2;
          ctx.fillStyle = '#F4EFE3';
          ctx.beginPath();
          ctx.arc(cx, cy, badge / 2, 0, Math.PI * 2);
          ctx.fill();
          if (koko) {
            ctx.save();
            ctx.beginPath();
            ctx.arc(cx, cy, badge / 2, 0, Math.PI * 2);
            ctx.clip();
            ctx.drawImage(koko, cx - 24, cy - 24, 48, 48);
            ctx.restore();
          } else {
            ctx.font = '26px ' + FONT;
            ctx.textAlign = 'center';
            ctx.fillStyle = '#1F45D6';
            ctx.fillText('K', cx, cy + 9);
          }
          ctx.textAlign = 'left';
          ctx.textBaseline = 'middle';
          ctx.font = '600 ' + fSize + 'px ' + FONT;
          ctx.fillStyle = '#7A8190';
          ctx.fillText(SNAP_SHARE_BRAND, startX + badge + gap, cy + 1);
          ctx.textAlign = 'center';
          ctx.textBaseline = 'alphabetic';

          done(canvas);
        } catch (e) { done(null); }
      };
      img.src = photo.data;
    });
  }

  function snapDataUrlToBlob(dataUrl) {
    try {
      var parts = String(dataUrl).split(',');
      var bin = window.atob(parts[1] || '');
      var bytes = new Uint8Array(bin.length);
      for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      return new Blob([bytes], { type: 'image/jpeg' });
    } catch (e) { return null; }
  }

  function snapCopyCaption(text, done) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () { done(true); }, function () {
        done(legacyCopy(text));
      });
    } else {
      done(legacyCopy(text));
    }
  }

  /* Desktop / WebView fallback: download the JPEG and copy the caption. */
  function snapShareDownload(blob, T) {
    var url = null;
    try {
      url = URL.createObjectURL(blob);
      var a = el('a', { href: url, download: SNAP_SHARE_FILE });
      a.style.display = 'none';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    } catch (e) { /* ignore — the toast below still tells the visitor */ }
    window.setTimeout(function () {
      if (url) { try { URL.revokeObjectURL(url); } catch (e) { /* ignore */ } }
    }, 5000);
    snapCopyCaption(T.caption, function (copied) {
      toast(copied ? T.downloaded : T.downloadedNoCopy);
    });
  }

  /* ---- Share dialog: 📍 Where / ❓ What toggle + live preview ---- */
  var snapShareBusy = false;
  var snapSharePhoto = null;
  var snapShareMode = 'where';
  var snapShareCanvas = null;
  var snapShareCanvasMode = '';
  var snapShareSeq = 0;

  function snapShareEls() {
    return {
      overlay: $('#snapShare'),
      preview: $('#snapSharePreview'),
      where: $('#snapModeWhere'),
      what: $('#snapModeWhat'),
      go: $('#snapShareGo'),
      cancel: $('#snapShareCancel')
    };
  }

  function snapRenderSharePreview() {
    var parts = snapShareEls();
    var photo = snapSharePhoto;
    if (!photo || !parts.overlay || parts.overlay.hidden) return;
    var mode = snapShareMode;
    var seq = ++snapShareSeq;
    snapShareCanvas = null;
    snapShareCanvasMode = '';
    if (parts.preview) {
      parts.preview.dataset.mode = mode;
      parts.preview.dataset.ready = '0';
    }
    snapBuildShareCanvas(photo, mode, function (canvas) {
      if (seq !== snapShareSeq || !snapSharePhoto) return;
      if (!canvas) {
        toast(snapShareStrings(mode).failed);
        return;
      }
      snapShareCanvas = canvas;
      snapShareCanvasMode = mode;
      var preview = snapShareEls().preview;
      var pctx = preview && preview.getContext ? preview.getContext('2d') : null;
      if (preview && pctx) {
        preview.width = canvas.width;
        preview.height = canvas.height;
        pctx.drawImage(canvas, 0, 0);
        preview.dataset.mode = mode;
        preview.dataset.ready = '1';
      }
    });
  }

  function snapShareSetMode(mode) {
    snapShareMode = mode === 'what' ? 'what' : 'where';
    var parts = snapShareEls();
    if (parts.where) {
      parts.where.classList.toggle('is-active', snapShareMode === 'where');
      parts.where.setAttribute('aria-pressed', snapShareMode === 'where' ? 'true' : 'false');
    }
    if (parts.what) {
      parts.what.classList.toggle('is-active', snapShareMode === 'what');
      parts.what.setAttribute('aria-pressed', snapShareMode === 'what' ? 'true' : 'false');
    }
    snapRenderSharePreview();
  }

  function snapShareOpen(photo) {
    var parts = snapShareEls();
    if (!parts.overlay) return;
    snapSharePhoto = photo;
    snapShareCanvas = null;
    snapShareCanvasMode = '';
    snapShareMode = 'where';
    parts.overlay.hidden = false;
    parts.overlay.classList.add('is-open');
    document.body.classList.add('snap-share-open');
    snapShareSetMode('where');
    if (parts.go) {
      try { parts.go.focus(); } catch (e) { /* ignore */ }
    }
  }

  function snapShareClose() {
    var parts = snapShareEls();
    snapShareSeq++;
    snapSharePhoto = null;
    snapShareCanvas = null;
    snapShareCanvasMode = '';
    if (parts.overlay) {
      parts.overlay.classList.remove('is-open');
      parts.overlay.hidden = true;
    }
    document.body.classList.remove('snap-share-open');
  }

  function snapShareGo() {
    var photo = snapSharePhoto;
    if (!photo || snapShareBusy) return;
    var mode = snapShareMode;
    var T = snapShareStrings(mode);
    snapShareBusy = true;
    var proceed = function (canvas) {
      if (!canvas) {
        snapShareBusy = false;
        toast(T.failed);
        return;
      }
      var finish = function (blob) {
        snapShareBusy = false;
        if (!blob) { toast(T.failed); return; }
        var file = null;
        try {
          if (typeof window.File === 'function') {
            file = new window.File([blob], SNAP_SHARE_FILE, { type: 'image/jpeg' });
          }
        } catch (e) { file = null; }
        var canShare = false;
        if (file && navigator.share && navigator.canShare) {
          try { canShare = navigator.canShare({ files: [file] }); } catch (e) { canShare = false; }
        }
        if (canShare) {
          navigator.share({ files: [file], title: T.title, text: T.caption }).then(function () {
            snapShareClose();
          }).catch(function (err) {
            if (err && err.name === 'AbortError') return; /* the visitor closed the share sheet */
            snapShareClose();
            snapShareDownload(blob, T);
          });
        } else {
          snapShareClose();
          snapShareDownload(blob, T);
        }
      };
      try {
        if (canvas.toBlob) {
          canvas.toBlob(function (blob) { finish(blob); }, 'image/jpeg', 0.92);
        } else {
          finish(snapDataUrlToBlob(canvas.toDataURL('image/jpeg', 0.92)));
        }
      } catch (e) { finish(null); }
    };
    if (snapShareCanvas && snapShareCanvasMode === mode) {
      proceed(snapShareCanvas);
    } else {
      snapBuildShareCanvas(photo, mode, function (canvas) {
        if (canvas) { snapShareCanvas = canvas; snapShareCanvasMode = mode; }
        proceed(canvas);
      });
    }
  }

  /* Phone photo → canvas at max 720px on the long side → JPEG data URL. */
  function snapCompress(file, done) {
    if (!window.FileReader || !window.Image) { done(null); return; }
    var reader = new FileReader();
    reader.onload = function () {
      var img = new window.Image();
      img.onload = function () {
        var w = img.naturalWidth || img.width;
        var h = img.naturalHeight || img.height;
        if (!w || !h) { done(null); return; }
        var scale = Math.min(1, SNAP_SIDE / Math.max(w, h));
        var cw = Math.max(1, Math.round(w * scale));
        var ch = Math.max(1, Math.round(h * scale));
        var canvas = document.createElement('canvas');
        canvas.width = cw;
        canvas.height = ch;
        var ctx = canvas.getContext ? canvas.getContext('2d') : null;
        if (!ctx) { done(null); return; }
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, cw, ch);
        ctx.drawImage(img, 0, 0, cw, ch);
        var data = null;
        try { data = canvas.toDataURL('image/jpeg', SNAP_QUALITY); } catch (e) { data = null; }
        done(data && data.indexOf('data:image') === 0 ? data : null);
      };
      img.onerror = function () { done(null); };
      img.src = reader.result;
    };
    reader.onerror = function () { done(null); };
    reader.readAsDataURL(file);
  }

  function renderSnap() {
    var grid = $('#snapGrid');
    if (!grid) return;
    var count = $('#snapCount');
    var empty = $('#snapEmpty');
    clear(grid);
    if (count) count.textContent = snapPhotos.length ? snapPhotos.length + ' of ' + SNAP_MAX + ' photos' : '';
    if (empty) empty.hidden = snapPhotos.length > 0;

    snapPhotos.forEach(function (photo) {
      var fig = el('figure', { class: 'polaroid' });
      var frame = el('div', { class: 'polaroid-photo' });
      frame.appendChild(el('img', {
        src: photo.data,
        alt: 'Travel snap from ' + snapStamp(photo.ts),
        decoding: 'async'
      }));
      fig.appendChild(frame);

      var cap = el('figcaption', { class: 'polaroid-cap' });
      var meta = el('div', { class: 'polaroid-meta' });
      meta.appendChild(el('span', { class: 'polaroid-date', text: snapStamp(photo.ts) }));
      meta.appendChild(snapKokoBadge());
      cap.appendChild(meta);

      var note = el('input', {
        class: 'polaroid-note',
        type: 'text',
        maxlength: '60',
        placeholder: 'One-line note',
        'aria-label': 'Note for this polaroid'
      });
      note.value = photo.note || '';
      var noteTimer = null;
      note.addEventListener('input', function () {
        photo.note = note.value;
        window.clearTimeout(noteTimer);
        noteTimer = window.setTimeout(function () {
          snapRun(function () {
            if (snapPhotos.indexOf(photo) === -1) return Promise.resolve();
            if (snapDb) return snapIdbWrite([photo], []).catch(function () {});
            snapLocalWrite(snapPhotos);
            return Promise.resolve();
          });
        }, 500);
      });
      cap.appendChild(note);

      var actions = el('div', { class: 'polaroid-actions' });
      actions.appendChild(el('button', {
        class: 'snap-btn snap-btn-share',
        type: 'button',
        text: '📤 Share',
        onclick: function () { snapShareOpen(photo); }
      }));
      actions.appendChild(el('a', {
        class: 'snap-btn',
        href: photo.data,
        download: 'k-pass-snap-' + snapFileStamp(photo.ts) + '.jpg',
        text: 'Save'
      }));
      actions.appendChild(el('button', {
        class: 'snap-btn snap-btn-danger',
        type: 'button',
        text: 'Delete',
        onclick: function () { deleteSnap(photo.id); }
      }));
      cap.appendChild(actions);
      fig.appendChild(cap);
      grid.appendChild(fig);
    });
  }

  function addSnap(dataUrl) {
    var item = {
      id: 'p' + Date.now() + '-' + Math.floor(Math.random() * 1000),
      ts: Date.now(),
      data: dataUrl,
      note: ''
    };
    snapRun(function () {
      var merged = [item].concat(snapPhotos);
      var overflow = merged.length > SNAP_MAX;
      var candidate = overflow ? merged.slice(0, SNAP_MAX) : merged;
      return snapPersistCandidate(candidate).then(function (stored) {
        if (!stored) {
          toast('Storage is full — delete a polaroid and try again.');
          return;
        }
        var dropped = overflow || stored.length < candidate.length;
        snapPhotos = stored;
        renderSnap();
        toast(dropped ? 'Saved — the oldest polaroid was removed to make room.' : 'Polaroid saved');
      });
    });
  }

  function deleteSnap(id) {
    snapRun(function () {
      var next = snapPhotos.filter(function (p) { return p.id !== id; });
      if (next.length === snapPhotos.length) return Promise.resolve();
      var remove = function () {
        if (snapDb) return snapIdbWrite([], [id]).catch(function () {});
        snapLocalWrite(next);
        return Promise.resolve();
      };
      return remove().then(function () {
        snapPhotos = next;
        renderSnap();
        toast('Polaroid deleted');
      });
    });
  }

  /* ========================================================================
   * 14b. v1.1.23 — Diet & allergy check (Snap tab): chips → Korean sentence,
   *      optional AI photo check with a free Gemini key, Pickle invite box.
   * ====================================================================== */
  var DIET_STORE_KEY = 'kpass.diet.v1';
  var DIET_KEY_STORE = 'kpass.gemini.key.v1';
  var DIET_GEMINI_MODEL = 'gemini-2.5-flash';
  var DIET_GEMINI_ENDPOINT = 'https://generativelanguage.googleapis.com/v1beta/models/' + DIET_GEMINI_MODEL + ':generateContent';

  /* id → Korean staff sentence + wording for the AI prompt. Array order is sentence order. */
  var DIET_DEFS = [
    { id: 'vegetarian', ko: '저는 채식합니다. 고기·생선·해산물·육수를 빼 주세요.', prompt: '채식 (고기·생선·해산물·육수 제외)' },
    { id: 'vegan', ko: '저는 비건(완전 채식)입니다. 고기·생선·해산물·달걀·유제품·꿀을 빼 주세요.', prompt: '비건 (고기·생선·해산물·달걀·유제품·꿀 제외)' },
    { id: 'pork', ko: '돼지고기(삼겹살·햄·베이컨·육수 포함)를 빼 주세요.', prompt: '돼지고기 제외 (삼겹살·햄·베이컨·육수 포함)' },
    { id: 'beef', ko: '소고기(육수 포함)를 빼 주세요.', prompt: '소고기 제외 (육수 포함)' },
    { id: 'shellfish', ko: '해산물·갑각류(새우·게·조개·굴·오징어)와 해물 육수를 빼 주세요.', prompt: '해산물·갑각류 제외 (새우·게·조개·굴·오징어·해물 육수)' },
    { id: 'nuts', ko: '견과류·땅콩 알레르기가 있어요. 빼 주세요.', prompt: '견과류·땅콩 알레르기 (빼 주세요)' },
    { id: 'dairy', ko: '유제품(우유·치즈·버터)과 달걀 알레르기가 있어요. 빼 주세요.', prompt: '유제품·달걀 알레르기 (우유·치즈·버터·달걀 빼 주세요)' },
    { id: 'gluten', ko: '글루텐(밀가루·면·빵·간장) 알레르기가 있어요. 빼 주세요.', prompt: '글루텐 알레르기 (밀가루·면·빵·간장 빼 주세요)' },
    { id: 'spicy', ko: '맵지 않게 해 주세요. 고춧가루·고추장·매운 양념을 빼 주세요.', prompt: '매운맛 제외 (고춧가루·고추장·매운 양념 빼 주세요)' }
  ];

  var dietSelected = []; /* selected ids, in chip order */
  var dietPhoto = { dataUrl: '', mime: 'image/jpeg', busy: false };

  function dietDef(id) {
    for (var i = 0; i < DIET_DEFS.length; i++) if (DIET_DEFS[i].id === id) return DIET_DEFS[i];
    return null;
  }

  function dietOrderIds() {
    return DIET_DEFS.map(function (d) { return d.id; });
  }

  /* Auto-composed Korean sentence to show staff — works fully offline. */
  function dietKoreanSentence(ids) {
    if (!ids || !ids.length) return '';
    var hasVegan = ids.indexOf('vegan') !== -1;
    var lines = DIET_DEFS.filter(function (d) {
      if (ids.indexOf(d.id) === -1) return false;
      if (hasVegan && d.id === 'vegetarian') return false; /* vegan already covers it */
      return true;
    }).map(function (d) { return d.ko; });
    return lines.join(' ');
  }

  function dietLoadSelection() {
    var saved = storage.get(DIET_STORE_KEY, []);
    if (!Array.isArray(saved)) return [];
    return dietOrderIds().filter(function (id) { return saved.indexOf(id) !== -1; });
  }

  function dietSaveSelection() {
    storage.set(DIET_STORE_KEY, dietSelected.slice());
  }

  function dietRenderPhrase() {
    var ko = $('#dietPhraseKo');
    var box = $('#dietPhraseBox');
    var empty = $('#dietEmpty');
    if (!ko || !box) return;
    var sentence = dietKoreanSentence(dietSelected);
    ko.textContent = sentence;
    box.hidden = !sentence;
    if (empty) empty.hidden = !!sentence;
  }

  function dietToggleChip(btn) {
    var id = btn.getAttribute('data-diet');
    if (!dietDef(id)) return;
    var on = btn.getAttribute('aria-pressed') !== 'true';
    btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    btn.classList.toggle('is-on', on);
    var idx = dietSelected.indexOf(id);
    if (on && idx === -1) dietSelected.push(id);
    if (!on && idx !== -1) dietSelected.splice(idx, 1);
    dietSelected = dietOrderIds().filter(function (x) { return dietSelected.indexOf(x) !== -1; });
    dietSaveSelection();
    dietRenderPhrase();
  }

  function dietStatus(msg, kind) {
    var node = $('#dietAiStatus');
    if (!node) return;
    node.textContent = msg || '';
    node.className = 'diet-status' + (kind ? ' is-' + kind : '');
  }

  function dietReadFile(file) {
    return new Promise(function (resolve, reject) {
      var fr = new FileReader();
      fr.onload = function () { resolve(String(fr.result)); };
      fr.onerror = function () { reject(new Error('read failed')); };
      fr.readAsDataURL(file);
    });
  }

  function dietShrink(dataUrl) {
    return new Promise(function (resolve) {
      var img = new Image();
      img.onload = function () {
        try {
          var max = 1600;
          var k = Math.min(1, max / Math.max(img.width, img.height));
          var cv = document.createElement('canvas');
          cv.width = Math.max(1, Math.round(img.width * k));
          cv.height = Math.max(1, Math.round(img.height * k));
          var g = cv.getContext('2d');
          g.drawImage(img, 0, 0, cv.width, cv.height);
          resolve(cv.toDataURL('image/jpeg', 0.85));
        } catch (e) { resolve(dataUrl); }
      };
      img.onerror = function () { resolve(dataUrl); };
      img.src = dataUrl;
    });
  }

  function dietParseJson(text) {
    if (!text) return null;
    var t = String(text).trim().replace(/^```(?:json)?/i, '').replace(/```$/, '').trim();
    var a = t.indexOf('{');
    var b = t.lastIndexOf('}');
    if (a >= 0 && b > a) t = t.slice(a, b + 1);
    try { return JSON.parse(t); } catch (e) { return null; }
  }

  function dietPrompt() {
    var lang = (window.KPassI18n && window.KPassI18n.lang) || 'en';
    var langName = lang === 'ko' ? '한국어' : lang === 'ja' ? '일본어(日本語)' : lang === 'zh' ? '중국어 간체(简体中文)' : '영어(English)';
    var picked = DIET_DEFS.filter(function (d) { return dietSelected.indexOf(d.id) !== -1; }).map(function (d) { return d.prompt; });
    var restrictions = picked.length ? picked.join(', ') : '지정 없음 (특별한 제한 없이 사진 속 음식·메뉴를 설명)';
    return '너는 한국을 여행하는 외국인의 식단·알레르기 판독 보조다. 첨부한 사진(음식, 메뉴판, 포장지, 성분표)을 보고 사용자가 피하는 항목에 비추어 판독하라.\n' +
      '사용자가 피하는 항목: ' + restrictions + '\n' +
      '규칙:\n' +
      '- 사진에서 읽히지 않거나 불확실한 부분은 추측하지 말고 summary에 그렇다고 적어라.\n' +
      '- verdict는 조건과 비교한 안전 여부: "safe"(안전) / "caution"(주의·직원 확인 필요) / "avoid"(불가·해당 재료가 들어 있음). 지정한 항목이 없으면 ""(빈 문자열).\n' +
      '- suspects: 조건에 걸릴 수 있는 의심 재료 목록 (없으면 []).\n' +
      '- recommended: 이 조건에서 주문할 만한 메뉴나 대안 (최대 4개).\n' +
      '- order_ko: 직원에게 보여줄 자연스러운 한국어 주문·확인 문장 (반드시 한국어, 한두 문장).\n' +
      '- summary, suspects, recommended는 ' + langName + '로 작성하라. order_ko만 한국어.\n' +
      'JSON만 출력: {"verdict":"safe|caution|avoid","summary":"...","suspects":["..."],"recommended":["..."],"order_ko":"..."}';
  }

  function dietRenderResult(parsed) {
    var box = $('#dietAiResult');
    if (!box) return;
    clear(box);
    var verdict = String(parsed.verdict || '').toLowerCase();
    if (verdict === 'safe' || verdict === 'caution' || verdict === 'avoid') {
      var label = verdict === 'safe' ? '✅ Safe' : verdict === 'caution' ? '⚠️ Caution' : '⛔ Avoid';
      box.appendChild(el('p', { class: 'diet-verdict is-' + verdict, text: label }));
    }
    var summary = parsed.summary ? String(parsed.summary) : '';
    if (summary) box.appendChild(el('p', { class: 'diet-summary', text: summary }));

    var suspects = (Array.isArray(parsed.suspects) ? parsed.suspects : []).map(String).filter(Boolean);
    box.appendChild(el('div', { class: 'diet-result-block' }, [
      el('h4', { class: 'diet-result-head', text: 'Suspected ingredients' }),
      suspects.length
        ? el('ul', { class: 'diet-result-list' }, suspects.map(function (s) { return el('li', { text: s }); }))
        : el('p', { class: 'diet-result-none', text: 'None spotted' })
    ]));

    var recs = (Array.isArray(parsed.recommended) ? parsed.recommended : []).map(String).filter(Boolean);
    if (recs.length) {
      box.appendChild(el('div', { class: 'diet-result-block' }, [
        el('h4', { class: 'diet-result-head', text: 'Recommended menu' }),
        el('ul', { class: 'diet-result-list' }, recs.map(function (s) { return el('li', { text: s }); }))
      ]));
    }

    var order = parsed.order_ko ? String(parsed.order_ko) : '';
    if (order) {
      box.appendChild(el('div', { class: 'diet-order' }, [
        el('h4', { class: 'diet-result-head', text: 'Korean order phrase' }),
        el('p', { class: 'diet-order-ko notranslate', lang: 'ko', translate: 'no', text: order }),
        el('div', { class: 'diet-phrase-actions' }, [
          el('button', { class: 'btn btn-secondary diet-phrase-btn', type: 'button', id: 'dietOrderSpeak', text: '🔊 Listen' }),
          el('button', { class: 'btn btn-secondary diet-phrase-btn', type: 'button', id: 'dietOrderCopy', text: '📋 Copy Korean' })
        ])
      ]));
    }

    box.hidden = false;
    var speakBtn = $('#dietOrderSpeak');
    var copyBtn = $('#dietOrderCopy');
    if (speakBtn && order) speakBtn.addEventListener('click', function () { speakKorean(order, speakBtn); });
    if (copyBtn && order) copyBtn.addEventListener('click', function () { copyText(order); });
  }

  function dietRunGemini() {
    if (dietPhoto.busy) return;
    var keyEl = $('#dietGemKey');
    var runBtn = $('#dietAiRun');
    var key = keyEl ? keyEl.value.trim() : '';

    /* v1.1.23 — AI photo check needs the internet and uses data; say so when offline. */
    if (navigator.onLine === false) {
      dietStatus('You’re offline — the AI photo check needs an internet connection (Wi-Fi or mobile data). The diet & allergy card still works offline.', 'warn');
      return;
    }
    if (!key) {
      dietStatus('Enter your free Gemini API key first.', 'warn');
      if (keyEl) keyEl.focus();
      return;
    }
    if (!dietPhoto.dataUrl) {
      dietStatus('Choose a food photo first.', 'warn');
      return;
    }

    dietPhoto.busy = true;
    if (runBtn) { runBtn.disabled = true; runBtn.setAttribute('aria-busy', 'true'); }
    var resultBox = $('#dietAiResult');
    if (resultBox) resultBox.hidden = true;
    dietStatus('Reading the photo…');
    try { window.localStorage.setItem(DIET_KEY_STORE, key); } catch (e) { /* ignore */ }

    dietShrink(dietPhoto.dataUrl).then(function (dataUrl) {
      var comma = dataUrl.indexOf(',');
      var b64 = comma >= 0 ? dataUrl.slice(comma + 1) : '';
      var mime = (dataUrl.match(/^data:([^;]+);/) || [])[1] || 'image/jpeg';
      return fetch(DIET_GEMINI_ENDPOINT + '?key=' + encodeURIComponent(key), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: dietPrompt() }, { inline_data: { mime_type: mime, data: b64 } }] }],
          generationConfig: { temperature: 0, responseMimeType: 'application/json' }
        })
      });
    }).then(function (res) {
      if (!res.ok) {
        if (res.status === 400 || res.status === 403) {
          dietStatus('The API key isn’t valid or can’t be used — please check it and try again.', 'warn');
        } else if (res.status === 429) {
          dietStatus('You reached the free usage limit — wait a moment and try again.', 'warn');
        } else {
          dietStatus('AI service error (HTTP ' + res.status + ')', 'warn');
        }
        return null;
      }
      return res.text().then(function (body) {
        var json = null;
        try { json = JSON.parse(body); } catch (e) { json = null; }
        var cand = json && json.candidates && json.candidates[0];
        var parts = (cand && cand.content && cand.content.parts) || [];
        var text = parts.map(function (p) { return p.text || ''; }).join('');
        var parsed = dietParseJson(text);
        if (!parsed) {
          dietStatus('Couldn’t read the photo. Try a clearer, straight-on shot.', 'warn');
          return;
        }
        dietRenderResult(parsed);
        dietStatus('');
      });
    }).catch(function () {
      dietStatus('Couldn’t reach the AI service. If you opened this app inside Pickle, it blocks outside connections — attach the photo in the Pickle chat instead (see the Pickle box below).', 'warn');
    }).then(function () {
      dietPhoto.busy = false;
      if (runBtn) { runBtn.disabled = false; runBtn.removeAttribute('aria-busy'); }
    });
  }

  function dietTakeFile(input) {
    var picked = input && input.files && input.files[0];
    if (!picked) return;
    if (picked.type && picked.type.indexOf('image/') !== 0) {
      dietStatus('That file is not a photo.', 'warn');
      return;
    }
    var img = $('#dietPreviewImg');
    var prev = $('#dietPreview');
    var runBtn = $('#dietAiRun');
    dietReadFile(picked).then(function (dataUrl) {
      dietPhoto.dataUrl = dataUrl;
      var m = /^data:([^;]+);/.exec(dataUrl);
      dietPhoto.mime = (m && m[1]) || picked.type || 'image/jpeg';
      if (img) img.src = dataUrl;
      if (prev) prev.hidden = false;
      if (runBtn) runBtn.disabled = false;
      dietStatus('Photo ready — tap “Check this photo”.');
    }).catch(function () {
      dietPhoto.dataUrl = '';
      dietStatus('Could not read that photo. Try another one.', 'warn');
    });
  }

  function initDiet() {
    var card = $('#dietCard');
    if (!card) return;

    dietSelected = dietLoadSelection();
    $$('.diet-chip', card).forEach(function (btn) {
      var id = btn.getAttribute('data-diet');
      var on = dietSelected.indexOf(id) !== -1;
      btn.setAttribute('aria-pressed', on ? 'true' : 'false');
      btn.classList.toggle('is-on', on);
      btn.addEventListener('click', function () { dietToggleChip(btn); });
    });
    dietRenderPhrase();

    var speakBtn = $('#dietPhraseSpeak');
    if (speakBtn) speakBtn.addEventListener('click', function () {
      var ko = $('#dietPhraseKo');
      if (ko && ko.textContent) speakKorean(ko.textContent, speakBtn);
    });
    var copyBtn = $('#dietPhraseCopy');
    if (copyBtn) copyBtn.addEventListener('click', function () {
      var ko = $('#dietPhraseKo');
      if (ko && ko.textContent) copyText(ko.textContent);
    });

    /* Free Gemini key — stays in this browser only. */
    var keyEl = $('#dietGemKey');
    if (keyEl) {
      try {
        var savedKey = window.localStorage.getItem(DIET_KEY_STORE);
        if (savedKey) keyEl.value = savedKey;
      } catch (e) { /* ignore */ }
      keyEl.addEventListener('change', function () {
        var v = keyEl.value.trim();
        try {
          if (v) window.localStorage.setItem(DIET_KEY_STORE, v);
          else window.localStorage.removeItem(DIET_KEY_STORE);
        } catch (e) { /* ignore */ }
      });
    }

    /* Pickle invite button — config.js → pickleInviteUrl (https only).
       v1.1.46 — on Android, open the Pickle app directly when installed via an
       intent:// link (browser_fallback_url opens the invite page if not installed). */
    var invite = $('#dietPickleInvite');
    if (invite) {
      var cfg = window.KPASS_CONFIG || {};
      var url = typeof cfg.pickleInviteUrl === 'string' ? cfg.pickleInviteUrl.trim() : '';
      var inviteNote = $('#dietPickleNote');
      if (/^https:\/\/[^\s]+$/i.test(url)) {
        var isAndroid = /Android/i.test(navigator.userAgent || '');
        if (isAndroid) {
          try {
            var inviteUrl = new URL(url);
            invite.href = 'intent://' + inviteUrl.host + inviteUrl.pathname + inviteUrl.search + inviteUrl.hash +
              '#Intent;scheme=' + inviteUrl.protocol.replace(':', '') +
              ';package=com.pickle.client;S.browser_fallback_url=' + encodeURIComponent(url) + ';end';
            invite.removeAttribute('target');
          } catch (e) {
            invite.href = url;
            invite.setAttribute('target', '_blank');
            invite.setAttribute('rel', 'noopener noreferrer');
          }
        } else {
          invite.href = url;
          invite.setAttribute('target', '_blank');
          invite.setAttribute('rel', 'noopener noreferrer');
        }
        invite.hidden = false;
        if (inviteNote) inviteNote.hidden = false;
      } else {
        invite.hidden = true;
        if (inviteNote) inviteNote.hidden = true;
      }
    }

    var fileEl = $('#dietPhotoFile');
    if (fileEl) fileEl.addEventListener('change', function () { dietTakeFile(fileEl); });
    var runBtn = $('#dietAiRun');
    if (runBtn) runBtn.addEventListener('click', dietRunGemini);
  }

  function initSnap() {
    var grid = $('#snapGrid');
    if (!grid) return;
    renderSnap();

    /* Open IndexedDB, migrate any v1 localStorage polaroids, then show them. */
    snapQueue = snapIdbOpen().then(function (db) {
      snapDb = db;
      if (!db) return snapLocalRead();
      return snapMigrateLegacy().then(function () { return snapLoadAll(); });
    }).then(function (list) {
      snapPhotos = list;
      renderSnap();
    }).catch(function () {
      snapDb = null;
      snapPhotos = snapLocalRead();
      renderSnap();
    });

    var camBtn = $('#snapCameraBtn');
    var galleryBtn = $('#snapGalleryBtn');
    var fileGallery = $('#snapFile');
    var fileCamera = $('#snapFileCamera');

    function takeFile(input) {
      var picked = input && input.files && input.files[0];
      if (!picked) return;
      if (picked.type && picked.type.indexOf('image/') !== 0) {
        toast('That file is not a photo.');
        return;
      }
      snapCompress(picked, function (dataUrl) {
        if (!dataUrl) {
          toast('Could not read that photo. Try another one.');
          return;
        }
        addSnap(dataUrl);
      });
    }

    if (camBtn) camBtn.addEventListener('click', snapCamOpen);
    if (galleryBtn && fileGallery) {
      galleryBtn.addEventListener('click', function () {
        fileGallery.value = ''; /* so the same photo can be added twice */
        fileGallery.click();
      });
    }
    if (fileGallery) fileGallery.addEventListener('change', function () { takeFile(fileGallery); });
    if (fileCamera) fileCamera.addEventListener('change', function () { takeFile(fileCamera); });

    var parts = snapCamEls();
    if (parts.shoot) parts.shoot.addEventListener('click', snapCamCapture);
    if (parts.cancel) parts.cancel.addEventListener('click', snapCamStop);
    if (parts.overlay) {
      /* Tapping the dimmed background closes the viewfinder; the card itself does not. */
      parts.overlay.addEventListener('click', function (event) {
        if (event.target === parts.overlay) snapCamStop();
      });
    }
    document.addEventListener('keydown', function (event) {
      if (event.key === 'Escape' && snapStream) snapCamStop();
      if (event.key === 'Escape' && snapSharePhoto) snapShareClose();
    });
    /* Leaving the page must not leave the camera light on. */
    window.addEventListener('pagehide', snapCamStop);
    window.addEventListener('pagehide', snapShareClose);

    /* v1.1.14 — share dialog: 📍 Where / ❓ What pills, preview and Share. */
    var shareOverlay = $('#snapShare');
    if (shareOverlay) {
      shareOverlay.addEventListener('click', function (event) {
        if (event.target === shareOverlay) snapShareClose();
      });
      var modeWhere = $('#snapModeWhere');
      var modeWhat = $('#snapModeWhat');
      var shareGo = $('#snapShareGo');
      var shareCancel = $('#snapShareCancel');
      if (modeWhere) modeWhere.addEventListener('click', function () { snapShareSetMode('where'); });
      if (modeWhat) modeWhat.addEventListener('click', function () { snapShareSetMode('what'); });
      if (shareGo) shareGo.addEventListener('click', snapShareGo);
      if (shareCancel) shareCancel.addEventListener('click', snapShareClose);
    }
    /* Switching the UI language while the dialog is open redraws its preview. */
    document.addEventListener('kpass:langchange', function () {
      if (snapSharePhoto) snapRenderSharePreview();
    });
  }

  /* ---- Live camera viewfinder (optional — the file input is the fallback) ---- */

  function snapCamEls() {
    return {
      overlay: $('#snapCam'),
      video: $('#snapCamVideo'),
      status: $('#snapCamStatus'),
      shoot: $('#snapCamShoot'),
      cancel: $('#snapCamCancel'),
      file: $('#snapFileCamera')
    };
  }

  function snapCamStop() {
    var parts = snapCamEls();
    if (snapStream) {
      try {
        snapStream.getTracks().forEach(function (track) {
          try { track.stop(); } catch (e) { /* ignore */ }
        });
      } catch (e) { /* ignore */ }
      snapStream = null;
    }
    if (parts.video) {
      try { parts.video.pause(); } catch (e) { /* ignore */ }
      try { parts.video.srcObject = null; } catch (e) { /* ignore */ }
    }
    if (parts.overlay) {
      parts.overlay.classList.remove('is-open');
      parts.overlay.hidden = true;
    }
    document.body.classList.remove('snap-cam-open');
  }

  /* No camera API, no permission or no device: hand over to the phone's camera app. */
  function snapCamFallback() {
    var parts = snapCamEls();
    toast('Camera preview isn’t available here — opening your camera instead.');
    if (parts.file) {
      parts.file.value = '';
      parts.file.click();
    }
  }

  function snapCamOpen() {
    var parts = snapCamEls();
    var media = navigator.mediaDevices;
    if (!parts.overlay || !parts.video || !media || typeof media.getUserMedia !== 'function') {
      snapCamFallback();
      return;
    }
    var constraints = {
      video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 960 } },
      audio: false
    };
    var request;
    try { request = media.getUserMedia(constraints); } catch (e) { request = null; }
    if (!request || typeof request.then !== 'function') {
      snapCamFallback();
      return;
    }
    request.then(function (stream) {
      var overlay = parts.overlay;
      var video = parts.video;
      if (!overlay || !video) {
        stream.getTracks().forEach(function (track) { track.stop(); });
        return;
      }
      snapStream = stream;
      try { video.srcObject = stream; } catch (e) { /* Safari uses srcObject too */ }
      overlay.hidden = false;
      overlay.classList.add('is-open');
      document.body.classList.add('snap-cam-open');
      if (parts.status) parts.status.textContent = 'Point at what you want to keep, then tap Capture.';
      var playing = video.play();
      if (playing && typeof playing.catch === 'function') playing.catch(function () { /* a tap on Capture retries */ });
      if (parts.shoot) parts.shoot.focus();
    }).catch(function () {
      snapCamFallback();
    });
  }

  function snapCamCapture() {
    var parts = snapCamEls();
    var video = parts.video;
    if (!video) return;
    var w = video.videoWidth || 0;
    var h = video.videoHeight || 0;
    if (!w || !h) {
      if (parts.status) parts.status.textContent = 'The camera is still starting — try again in a second.';
      return;
    }
    var scale = Math.min(1, SNAP_SIDE / Math.max(w, h));
    var cw = Math.max(1, Math.round(w * scale));
    var ch = Math.max(1, Math.round(h * scale));
    var canvas = document.createElement('canvas');
    canvas.width = cw;
    canvas.height = ch;
    var ctx = canvas.getContext ? canvas.getContext('2d') : null;
    if (!ctx) {
      snapCamStop();
      toast('Could not read that photo. Try another one.');
      return;
    }
    ctx.drawImage(video, 0, 0, cw, ch);
    var data = null;
    try { data = canvas.toDataURL('image/jpeg', SNAP_QUALITY); } catch (e) { data = null; }
    snapCamStop();
    if (!data || data.indexOf('data:image') !== 0) {
      toast('Could not read that photo. Try another one.');
      return;
    }
    addSnap(data);
  }

  /* ========================================================================
   * 15. Essential Korea Apps directory
   * ====================================================================== */
  function linkButton(href, label, ariaLabel, extraClass) {
    return el('a', {
      class: 'btn-link' + (extraClass ? ' ' + extraClass : ''),
      href: href,
      target: '_blank',
      rel: 'noopener noreferrer',
      'aria-label': ariaLabel,
      text: label
    });
  }
  function buildAppCard(app) {
    var badges = el('div', { class: 'badges' }, app.badges.map(function (b) {
      return el('span', { class: 'badge badge-' + b.tone, text: b.text });
    }));
    var steps = el('ol', { class: 'app-steps' }, app.steps.map(function (s) { return el('li', { text: s }); }));

    var links = el('div', { class: 'app-links' }, [
      app.links.ios ? linkButton(app.links.ios, 'App Store ↗', app.name + ' on the App Store (opens in a new tab)') : null,
      app.links.android ? linkButton(app.links.android, 'Google Play ↗', app.name + ' on Google Play (opens in a new tab)') : null,
      app.links.web ? linkButton(app.links.web, 'Website ↗', app.name + ' website (opens in a new tab)', 'btn-link-ghost') : null
    ]);

    var details = el('details', { class: 'app-guide', dataset: { appGuide: app.id } }, [
      el('summary', { class: 'app-guide-summary' }, [
        el('span', { text: 'Step-by-step setup' }),
        foldPill()
      ]),
      steps
    ]);

    /* v1.1.26 (#7046) — each app card folds into a <details> card: the summary
       row keeps the icon, name, category and one-line verdict, and the badges,
       caveat, setup guide, links and checked note open on tap. */
    var card = el('details', { class: 'app-card app-fold', dataset: { app: app.id }, 'aria-labelledby': 'app-title-' + app.id }, [
      el('summary', { class: 'app-summary' }, [
        el('div', { class: 'app-summary-top' }, [
          el('div', { class: 'app-head' }, [
            el('span', { class: 'app-icon', 'aria-hidden': 'true', text: app.icon }),
            el('div', { class: 'app-heading' }, [
              el('h3', { class: 'app-name', id: 'app-title-' + app.id, text: app.name }),
              el('p', { class: 'app-ko' }, [
                el('span', { class: 'notranslate', lang: 'ko', translate: 'no', text: app.ko }),
                el('span', { class: 'dot', 'aria-hidden': 'true', text: ' · ' }),
                el('span', { text: app.categoryLabel })
              ])
            ])
          ]),
          foldPill()
        ]),
        el('p', { class: 'app-verdict', text: app.verdict })
      ]),
      badges,
      el('p', { class: 'app-caveat', text: app.caveat }),
      details,
      links,
      el('p', { class: 'app-checked' }, [
        el('span', { class: 'checked-dot', 'aria-hidden': 'true', text: '✓' }),
        ' Checked December 2026 — app rules change; confirm in the store listing before you rely on it.'
      ])
    ]);
    return card;
  }
  function renderApps() {
    var grid = $('#appGrid');
    if (!grid) return;
    clear(grid);
    var list = APPS.filter(function (a) { return state.appFilter === 'all' || a.category === state.appFilter; });
    list.forEach(function (app) { grid.appendChild(buildAppCard(app)); });
    var count = $('#appCount');
    if (count) count.textContent = 'Showing ' + list.length + ' of ' + APPS.length + ' apps';
    var empty = $('#appEmpty');
    if (empty) empty.hidden = list.length !== 0;
  }
  function initApps() {
    var filters = $('#appFilters');
    if (!filters) return;
    clear(filters);
    APP_CATEGORIES.forEach(function (cat) {
      var count = cat.id === 'all' ? APPS.length : APPS.filter(function (a) { return a.category === cat.id; }).length;
      filters.appendChild(el('button', {
        type: 'button',
        class: 'chip chip-filter' + (cat.id === state.appFilter ? ' is-active' : ''),
        'aria-pressed': cat.id === state.appFilter ? 'true' : 'false',
        dataset: { filter: cat.id },
        onclick: function () {
          state.appFilter = cat.id;
          $$('#appFilters .chip').forEach(function (b) {
            var on = b.getAttribute('data-filter') === cat.id;
            b.classList.toggle('is-active', on);
            b.setAttribute('aria-pressed', on ? 'true' : 'false');
          });
          renderApps();
        }
      }, [cat.label + ' ', el('span', { class: 'chip-count', text: String(count) })]));
    });
    renderApps();
  }
  function openAppGuide(appId) {
    var app = APPS.find(function (a) { return a.id === appId; });
    if (!app) return;
    if (state.appFilter !== 'all' && app.category !== state.appFilter) {
      state.appFilter = 'all';
      $$('#appFilters .chip').forEach(function (b) {
        var on = b.getAttribute('data-filter') === 'all';
        b.classList.toggle('is-active', on);
        b.setAttribute('aria-pressed', on ? 'true' : 'false');
      });
      renderApps();
    }
    activateTab('apps', { updateUrl: true });
    var card = document.querySelector('.app-card[data-app="' + appId + '"]');
    if (!card) return;
    /* v1.1.26 — the card itself folds (details); open it before its guide. */
    if (card.tagName === 'DETAILS') card.open = true;
    var details = card.querySelector('.app-guide');
    if (details) details.open = true;
    window.requestAnimationFrame(function () {
      card.scrollIntoView({ behavior: 'smooth', block: 'center' });
      card.classList.add('is-flash');
      window.setTimeout(function () { card.classList.remove('is-flash'); }, 1600);
    });
  }

  /* ========================================================================
   * 16. 10-Minute Arrival Checklist
   * ====================================================================== */
  function loadChecklist() {
    var saved = storage.get(KEYS.checklist, {});
    var checks = {};
    CHECKLIST.forEach(function (item) { checks[item.id] = !!(saved && saved[item.id]); });
    return checks;
  }
  function updateChecklistProgress() {
    var done = CHECKLIST.filter(function (i) { return state.checks[i.id]; }).length;
    var total = CHECKLIST.length;
    var pct = Math.round((done / total) * 100);
    var count = $('#checkCount');
    var fill = $('#checkFill');
    var bar = $('#checkProgress');
    var status = $('#checkStatus');
    var doneMsg = $('#checkDone');
    if (count) count.textContent = done + ' of ' + total + ' done';
    if (fill) fill.style.width = pct + '%';
    if (bar) bar.setAttribute('aria-valuenow', String(done));
    if (status) {
      if (done === 0) status.textContent = 'Start with data that can receive SMS.';
      else if (done === total) status.textContent = 'All set — you’re ready for Korea!';
      else if (done >= total - 2) status.textContent = 'Almost there — ' + (total - done) + ' to go.';
      else status.textContent = 'Nice start — ' + (total - done) + ' to go.';
    }
    if (doneMsg) doneMsg.hidden = done !== total;
    return done;
  }
  function renderChecklist() {
    var list = $('#checkList');
    if (!list) return;
    clear(list);
    CHECKLIST.forEach(function (item) {
      var input = el('input', {
        type: 'checkbox',
        class: 'check-input',
        id: 'check-' + item.id,
        checked: state.checks[item.id] ? true : false
      });
      input.addEventListener('change', function () {
        state.checks[item.id] = input.checked;
        storage.set(KEYS.checklist, state.checks);
        li.classList.toggle('is-done', input.checked);
        updateChecklistProgress();
      });
      var label = el('label', { class: 'check-main', for: 'check-' + item.id }, [
        el('span', { class: 'check-icon', 'aria-hidden': 'true', text: item.icon }),
        el('span', { class: 'check-text' }, [
          el('span', { class: 'check-titleline' }, [
            el('span', { class: 'check-title', text: item.title }),
            el('span', { class: 'check-time', text: item.time })
          ]),
          el('span', { class: 'check-desc', text: item.desc })
        ])
      ]);
      var li = el('li', { class: 'check-item' + (state.checks[item.id] ? ' is-done' : ''), dataset: { check: item.id } }, [
        input,
        label,
        item.appId ? el('button', {
          type: 'button',
          class: 'check-link',
          'aria-label': 'Open the ' + item.title + ' guide',
          text: 'Guide →',
          onclick: function () { openAppGuide(item.appId); }
        }) : null
      ]);
      list.appendChild(li);
    });
    updateChecklistProgress();
  }
  function initChecklist() {
    if (!$('#checkList')) return;
    state.checks = loadChecklist();
    renderChecklist();
    var reset = $('#checkReset');
    if (reset) {
      reset.addEventListener('click', function () {
        state.checks = {};
        storage.remove(KEYS.checklist);
        renderChecklist();
        toast('Checklist reset.');
      });
    }
  }

  /* ========================================================================
   * 17. Airport Mode (location-based)
   * ====================================================================== */
  function haversineKm(a, b) {
    var R = 6371;
    var toRad = function (d) { return (d * Math.PI) / 180; };
    var dLat = toRad(b.lat - a.lat);
    var dLng = toRad(b.lng - a.lng);
    var lat1 = toRad(a.lat);
    var lat2 = toRad(b.lat);
    var h = Math.sin(dLat / 2) * Math.sin(dLat / 2) + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
    return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
  }
  function fmtKm(km) {
    if (km < 1) return Math.round(km * 1000) + ' m';
    if (km < 10) return km.toFixed(1) + ' km';
    return Math.round(km) + ' km';
  }

  function renderTerminalPicker() {
    var picker = $('#terminalPicker');
    if (!picker) return;
    clear(picker);
    AIRPORT_ORDER.forEach(function (id) {
      var ap = AIRPORTS[id];
      var on = state.airport === id;
      picker.appendChild(el('button', {
        type: 'button',
        class: 'terminal-btn' + (on ? ' is-active' : ''),
        'aria-pressed': on ? 'true' : 'false',
        dataset: { terminal: id },
        onclick: function () { selectAirport(id, { manual: true }); }
      }, [
        el('span', { class: 'terminal-code', text: id === 'gmp' ? 'GMP' : id.toUpperCase().replace('ICN', 'ICN ') }),
        el('span', { class: 'terminal-name', text: ap.pickerLabel })
      ]));
    });
  }
  function selectAirport(id, opts) {
    if (!AIRPORTS[id]) return;
    state.airport = id;
    storage.set(KEYS.airport, id);
    renderTerminalPicker();
    renderAirportGroups();
    if (opts && opts.manual) setAirportStatus('Showing ' + AIRPORTS[id].name + ' — tap a spot to open it in NAVER Map.', false);
  }
  function setAirportStatus(text, isDetected) {
    var elStatus = $('#airportStatus');
    if (!elStatus) return;
    elStatus.textContent = text;
    elStatus.classList.toggle('is-detected', !!isDetected);
  }
  function renderAirportGroups() {
    var wrap = $('#airportGroups');
    if (!wrap) return;
    clear(wrap);
    var ap = state.airport ? AIRPORTS[state.airport] : null;
    if (!ap) {
      wrap.appendChild(el('div', { class: 'airport-empty' }, [
        el('p', { text: 'Pick a terminal above (or tap “Use my location” when you land) to see currency exchange, SIM counters, transit and tax-refund spots.' })
      ]));
      return;
    }
    var center = { lat: ap.lat, lng: ap.lng };
    var summary = el('p', { class: 'airport-summary' }, [
      el('strong', { text: ap.name }),
      ' — ' + ap.groups.reduce(function (n, g) { return n + g.items.length; }, 0) + ' spots shown. Locations checked December 2026; follow the signs on the day.'
    ]);
    wrap.appendChild(summary);
    ap.groups.forEach(function (group) {
      var items = group.items.map(function (item) {
        var web = naverWebUrl(item.mapQuery, center, '17.00');
        var mapLink = el('a', {
          class: 'spot-map',
          href: web,
          target: '_blank',
          rel: 'noopener noreferrer',
          dataset: { mapQuery: item.mapQuery, mapLat: String(ap.lat), mapLng: String(ap.lng), mapZoom: '17.00' },
          'aria-label': 'Open ' + item.name + ' in NAVER Map (opens in a new tab)'
        }, ['Open in NAVER Map ', el('span', { 'aria-hidden': 'true', text: '↗' })]);
        return el('li', { class: 'spot' }, [
          el('div', { class: 'spot-head' }, [
            el('h5', { class: 'spot-name', text: item.name }),
            mapLink
          ]),
          el('p', { class: 'spot-where' }, [el('span', { class: 'spot-pin', 'aria-hidden': 'true', text: '📍' }), ' ' + item.where]),
          item.hours ? el('p', { class: 'spot-hours' }, [el('span', { 'aria-hidden': 'true', text: '🕒' }), ' ' + item.hours]) : null,
          item.note ? el('p', { class: 'spot-note', text: item.note }) : null
        ]);
      });
      wrap.appendChild(el('section', { class: 'airport-group', 'aria-label': group.title }, [
        el('h4', { class: 'airport-group-title' }, [
          el('span', { class: 'group-icon', 'aria-hidden': 'true', text: group.icon }),
          group.title,
          el('span', { class: 'group-count', text: String(group.items.length) })
        ]),
        el('ul', { class: 'spot-list' }, items)
      ]));
    });
  }
  function applyAirportFromPosition(pos) {
    var nearest = null;
    AIRPORT_ORDER.forEach(function (id) {
      var ap = AIRPORTS[id];
      var d = haversineKm(pos, { lat: ap.lat, lng: ap.lng });
      if (!nearest || d < nearest.dist) nearest = { id: id, ap: ap, dist: d };
    });
    if (!nearest) return;
    if (nearest.dist <= nearest.ap.radiusKm) {
      state.airport = nearest.id;
      storage.set(KEYS.airport, nearest.id);
      renderTerminalPicker();
      renderAirportGroups();
      setAirportStatus('You’re at ' + nearest.ap.name + ' (about ' + fmtKm(nearest.dist) + ' away). Showing this terminal’s spots.', true);
    } else {
      setAirportStatus('You don’t seem to be at ICN or Gimpo — nearest is ' + nearest.ap.pickerLabel + ' (~' + fmtKm(nearest.dist) + '). Pick a terminal above to browse.', false);
    }
  }
  function initAirport() {
    if (!$('#airport')) return;
    var saved = storage.get(KEYS.airport, null);
    state.airport = (saved && AIRPORTS[saved]) ? saved : null;
    renderTerminalPicker();
    renderAirportGroups();
    if (state.airport) {
      setAirportStatus('Showing ' + AIRPORTS[state.airport].name + ' (saved choice). Tap “Use my location” when you land to auto-detect.', false);
    }
    var locateBtn = $('#btnLocate');
    if (locateBtn) locateBtn.addEventListener('click', function () { requestLocation(); });
  }

  /* ========================================================================
   * 18. Nearby Essentials (GPS)
   * ====================================================================== */
  function renderNearby() {
    var grid = $('#nearbyGrid');
    if (!grid) return;
    clear(grid);
    var pos = state.position;
    NEARBY.forEach(function (item) {
      var web = naverWebUrl(item.query, pos || null, NEARBY_ZOOM);
      var attrs = {
        class: 'nearby-item' + (pos ? ' is-centered' : ''),
        href: web,
        target: '_blank',
        rel: 'noopener noreferrer',
        dataset: { mapQuery: item.query, nearby: item.id },
        'aria-label': item.label + ' (' + item.ko + ') — open NAVER Map search' + (pos ? ' centred on your location' : '')
      };
      if (pos) {
        attrs.dataset.mapLat = String(pos.lat);
        attrs.dataset.mapLng = String(pos.lng);
        attrs.dataset.mapZoom = NEARBY_ZOOM;
      }
      grid.appendChild(el('a', attrs, [
        el('span', { class: 'nearby-icon', 'aria-hidden': 'true', text: item.icon }),
        el('span', { class: 'nearby-text' }, [
          el('span', { class: 'nearby-label', text: item.label }),
          el('span', { class: 'nearby-hint', text: item.hint }),
          el('span', { class: 'nearby-ko notranslate', lang: 'ko', translate: 'no', text: item.ko })
        ]),
        el('span', { class: 'nearby-arrow', 'aria-hidden': 'true', text: '↗' })
      ]));
    });

    /* “Nearby restaurants” banner: NAVER Map (맛집) centred on the user */
    var food = $('#nearbyFoodLink');
    if (food) {
      food.setAttribute('href', naverWebUrl('맛집', pos || null, NEARBY_ZOOM));
      food.dataset.mapQuery = '맛집';
      food.dataset.mapZoom = NEARBY_ZOOM;
      if (pos) {
        food.dataset.mapLat = String(pos.lat);
        food.dataset.mapLng = String(pos.lng);
        food.classList.add('is-centered');
      } else {
        delete food.dataset.mapLat;
        delete food.dataset.mapLng;
        food.classList.remove('is-centered');
      }
    }
  }
  function setNearbyStatus(text, isActive) {
    var s = $('#nearbyStatus');
    if (!s) return;
    s.textContent = text;
    s.classList.toggle('is-active', !!isActive);
  }
  function applyNearbyFromPosition(pos) {
    renderNearby();
    var acc = Math.round(pos.accuracy || 0);
    setNearbyStatus(
      'Centred on you: ' + pos.lat.toFixed(5) + ', ' + pos.lng.toFixed(5) + (acc ? ' (±' + acc + ' m)' : '') + '. Tap a category to open NAVER Map right around you.',
      true
    );
  }
  function initNearby() {
    if (!$('#nearby')) return;
    renderNearby();
    var btn = $('#btnNearbyLocate');
    if (btn) btn.addEventListener('click', function () { requestLocation(); });
    var restroomBtn = $('#btnRestroomCard');
    if (restroomBtn) {
      restroomBtn.addEventListener('click', function () {
        openFullscreen({
          ko: RESTROOM_CARD.ko,
          ro: RESTROOM_CARD.ro,
          en: RESTROOM_CARD.en,
          kicker: RESTROOM_CARD.kicker,
          localized: false, lang: 'ko', speech: ['ko-KR']
        });
      });
    }
  }

  /* ========================================================================
   * 18b. Emergency numbers by country ($0, 100% offline)
   * ------------------------------------------------------------------------
   * The directory below lives inside app.js, so it is precached with the shell
   * and works with no network and no external API. Country matching is a plain
   * lat/lon bounding-box scan over GEO_BOXES — no geocoding service is called.
   * South Korea keeps the hand-written cards in index.html (they carry the
   * Korean hotlines and their translations); every other country is rendered
   * from COUNTRIES. A wrong guess is never silent: the status line always says
   * which country is showing, and the dropdown right beside 📍 overrides it.
   * ====================================================================== */
  var COUNTRIES = {
    kr: { flag: '🇰🇷', name: 'South Korea', staticGrid: true, numbers: [] },
    jp: {
      flag: '🇯🇵', name: 'Japan',
      numbers: [
        {
          icon: '🚓', dial: '110', title: 'Police',
          desc: 'Crime, accidents or lost property. Say where you are and the nearest station name.',
          meta: 'Free · 24/7'
        },
        {
          icon: '🚑', dial: '119', title: 'Fire & Ambulance', hot: true,
          desc: 'Fire, rescue or a medical emergency — one number for both. English is often available; stay on the line.',
          meta: 'Free · 24/7'
        },
        {
          icon: '☎️', dial: '050-3816-2787', tel: '+815038162787', title: 'JNTO Visitor Hotline',
          desc: 'Japan’s tourist help line in English, Chinese and Korean: travel trouble, hospital referrals and disaster information.',
          meta: '24/7 · free from Japan · from abroad +81-50-3816-2787'
        }
      ]
    },
    us: {
      flag: '🇺🇸🇨🇦', name: 'USA & Canada',
      numbers: [
        {
          icon: '🚨', dial: '911', title: 'Police, fire & ambulance', hot: true,
          desc: 'One number for all three across the USA and Canada. Say where you are and which service you need.',
          meta: 'Free · 24/7 · text to 911 only where the service exists'
        }
      ]
    },
    gb: {
      flag: '🇬🇧', name: 'United Kingdom',
      numbers: [
        {
          icon: '🚨', dial: '999', title: 'Emergency', hot: true,
          desc: 'Police, fire or ambulance — one number for all three. 112 works exactly the same, including from a locked mobile.',
          meta: 'Free · 24/7'
        },
        {
          icon: '🩺', dial: '111', title: 'NHS 111 medical advice',
          desc: 'Urgent medical help that is not a life-threatening emergency — 24/7, free, with a nurse or doctor calling you back.',
          meta: 'Free · 24/7 · in a real emergency call 999'
        }
      ]
    },
    eu: {
      flag: '🇪🇺', name: 'Europe (EU)',
      numbers: [
        {
          icon: '🚨', dial: '112', title: 'Emergency in the EU', hot: true,
          desc: 'Police, fire or ambulance anywhere in the European Union — one number, free, 24/7. English is usually spoken.',
          meta: 'Free · 24/7 · works on any phone across the EU'
        }
      ]
    },
    cn: {
      flag: '🇨🇳', name: 'China',
      numbers: [
        {
          icon: '🚓', dial: '110', title: 'Police',
          desc: 'Crime, theft or an accident. Say where you are and the nearest landmark.',
          meta: 'Free · 24/7'
        },
        {
          icon: '🚑', dial: '120', title: 'Ambulance', hot: true,
          desc: 'Medical emergency. English is limited — have your hotel or a translation app ready.',
          meta: 'Free · 24/7'
        },
        {
          icon: '🚒', dial: '119', title: 'Fire',
          desc: 'Fire and rescue. For a medical emergency the number is 120.',
          meta: 'Free · 24/7'
        }
      ]
    },
    tw: {
      flag: '🇹🇼', name: 'Taiwan',
      numbers: [
        {
          icon: '🚓', dial: '110', title: 'Police',
          desc: 'Crime, theft or lost property. Officers in the cities usually speak some English.',
          meta: 'Free · 24/7'
        },
        {
          icon: '🚑', dial: '119', title: 'Fire & Ambulance', hot: true,
          desc: 'Fire, rescue or a medical emergency — one number for both.',
          meta: 'Free · 24/7'
        }
      ]
    },
    th: {
      flag: '🇹🇭', name: 'Thailand',
      numbers: [
        {
          icon: '🚓', dial: '191', title: 'Police', hot: true,
          desc: 'Crime, accidents and emergencies — the main police line.',
          meta: 'Free · 24/7'
        },
        {
          icon: '🚑', dial: '1669', title: 'Medical emergency',
          desc: 'Ambulance and emergency medical help, with English-speaking staff.',
          meta: 'Free · 24/7'
        },
        {
          icon: '🛂', dial: '1155', title: 'Tourist Police',
          desc: 'English-speaking tourist police for scams, theft and disputes — a good first call for visitors.',
          meta: 'Free · 24/7'
        }
      ]
    },
    au: {
      flag: '🇦🇺', name: 'Australia',
      numbers: [
        {
          icon: '🚨', dial: '000', title: 'Emergency', hot: true,
          desc: 'Police, fire or ambulance — one number for all three. Say which service you need.',
          meta: 'Free · 24/7'
        },
        {
          icon: '📱', dial: '112', title: 'Emergency from a mobile',
          desc: 'Reaches the same operator from any mobile phone — useful when the keypad is locked.',
          meta: 'Free · 24/7'
        }
      ]
    }
  };

  var COUNTRY_ORDER = ['kr', 'jp', 'us', 'gb', 'eu', 'cn', 'tw', 'th', 'au'];

  /* Rough lat/lon boxes, scanned top to bottom and first hit wins, so the
     tighter boxes (Korea, Taiwan, Ireland) sit above the big regional ones.
     A box is [country, latMin, latMax, lngMin, lngMax] and is only as precise
     as it needs to be: the dropdown is one tap away and the status line always
     names the country on screen. */
  var GEO_BOXES = [
    /* South Korea — mainland, Jeju, Ulleungdo/Dokdo */
    ['kr', 34.2, 38.65, 124.3, 129.55],
    ['kr', 33.0, 33.7, 126.0, 127.2],
    ['kr', 37.0, 37.8, 130.6, 132.1],
    /* Japan — Kyushu/Tsushima, Honshu/Shikoku, Hokkaido, Okinawa/Amami, Ogasawara */
    ['jp', 30.9, 34.8, 128.9, 132.4],
    ['jp', 32.5, 41.6, 130.8, 142.3],
    ['jp', 41.2, 45.7, 139.2, 146.3],
    ['jp', 23.5, 30.9, 122.5, 131.5],
    ['jp', 26.0, 27.5, 141.5, 142.5],
    /* Taiwan */
    ['tw', 21.8, 25.4, 119.3, 122.1],
    /* Ireland (EU) before the UK box */
    ['eu', 51.3, 55.4, -10.8, -6.0],
    /* United Kingdom */
    ['gb', 49.8, 61.0, -8.4, 2.1],
    /* Thailand */
    ['th', 5.5, 20.6, 97.2, 105.7],
    /* Australia (incl. Tasmania) */
    ['au', -44.2, -10.5, 112.8, 153.8],
    /* Europe (EU) — major destinations */
    ['eu', 41.3, 51.2, -5.2, 9.6],      /* France */
    ['eu', 35.8, 43.9, -9.5, 4.5],      /* Spain */
    ['eu', 27.5, 29.6, -18.3, -13.3],   /* Canary Islands */
    ['eu', 36.8, 42.2, -9.7, -6.1],     /* Portugal */
    ['eu', 47.2, 55.1, 5.8, 15.2],      /* Germany */
    ['eu', 36.5, 47.2, 6.5, 18.6],      /* Italy */
    ['eu', 50.7, 53.7, 3.3, 7.3],       /* Netherlands */
    ['eu', 49.4, 51.6, 2.5, 6.5],       /* Belgium */
    ['eu', 49.4, 50.2, 5.7, 6.6],       /* Luxembourg */
    ['eu', 46.3, 49.1, 9.5, 17.2],      /* Austria */
    ['eu', 45.8, 47.9, 5.9, 10.6],      /* Switzerland (112) */
    ['eu', 34.7, 41.8, 19.3, 29.8],     /* Greece */
    ['eu', 48.9, 55.0, 14.1, 24.3],     /* Poland */
    ['eu', 48.5, 51.1, 12.0, 18.9],     /* Czechia */
    ['eu', 47.7, 49.6, 16.8, 22.6],     /* Slovakia */
    ['eu', 45.7, 48.6, 16.1, 22.9],     /* Hungary */
    ['eu', 45.4, 46.9, 13.3, 16.7],     /* Slovenia */
    ['eu', 42.3, 46.6, 13.4, 19.5],     /* Croatia */
    ['eu', 43.6, 48.3, 20.2, 29.7],     /* Romania */
    ['eu', 41.2, 44.3, 22.3, 28.7],     /* Bulgaria */
    ['eu', 55.3, 69.1, 10.9, 24.3],     /* Sweden */
    ['eu', 57.9, 71.2, 4.4, 31.2],      /* Norway (112) */
    ['eu', 54.5, 57.8, 7.9, 15.3],      /* Denmark */
    ['eu', 59.7, 70.2, 19.4, 31.6],     /* Finland */
    ['eu', 63.2, 66.6, -24.6, -13.4],   /* Iceland (112) */
    ['eu', 57.5, 59.7, 21.7, 28.3],     /* Estonia */
    ['eu', 55.6, 58.1, 20.9, 28.3],     /* Latvia */
    ['eu', 53.8, 56.5, 20.9, 26.9],     /* Lithuania */
    ['eu', 35.7, 36.1, 14.1, 14.6],     /* Malta */
    ['eu', 34.5, 35.8, 32.2, 34.7],     /* Cyprus */
    /* USA & Canada — one entry, one number */
    ['us', 24.4, 49.0, -124.9, -95.2],  /* western USA */
    ['us', 24.4, 47.5, -95.2, -66.9],   /* central & eastern USA */
    ['us', 51.0, 71.6, -170.0, -129.0], /* Alaska */
    ['us', 18.8, 22.4, -160.6, -154.4], /* Hawaii */
    ['us', 17.8, 18.6, -67.4, -65.1],   /* Puerto Rico */
    ['us', 41.6, 83.2, -141.2, -52.5],  /* Canada */
    /* China — east/central, then Xinjiang (avoids catching India) */
    ['cn', 18.0, 53.6, 97.5, 135.1],
    ['cn', 39.0, 49.5, 73.4, 97.5]
  ];

  function countryLabel(id) {
    var c = COUNTRIES[id] || COUNTRIES.kr;
    return c.flag + ' ' + c.name;
  }
  function countryFromPosition(pos) {
    if (!pos || typeof pos.lat !== 'number' || typeof pos.lng !== 'number') return null;
    for (var i = 0; i < GEO_BOXES.length; i++) {
      var b = GEO_BOXES[i];
      if (pos.lat >= b[1] && pos.lat <= b[2] && pos.lng >= b[3] && pos.lng <= b[4]) return b[0];
    }
    return null;
  }
  function countryStatusText(kind) {
    var label = countryLabel(state.country);
    if (kind === 'auto') return 'Detected by GPS: ' + label + ' — tap to change if you’re near a border.';
    if (kind === 'nomatch') return 'GPS didn’t match a country in our list — showing ' + label + '. Pick yours above.';
    if (kind === 'denied') return 'Location is blocked or unavailable — pick your country above.';
    if (kind === 'saved') return 'Showing ' + label + ' (saved choice) — tap 📍 to detect where you are.';
    return 'Showing ' + label + ' — tap 📍 to detect where you are.';
  }
  function setCountryStatus(text, active) {
    var s = $('#countryStatus');
    if (!s) return;
    s.textContent = text;
    s.classList.toggle('is-active', !!active);
  }
  function renderCountrySelect() {
    var select = $('#countrySelect');
    if (!select) return;
    clear(select);
    COUNTRY_ORDER.forEach(function (id) {
      if (!COUNTRIES[id]) return;
      select.appendChild(el('option', { value: id, text: countryLabel(id) }));
    });
    select.value = state.country;
  }
  function renderEmergencyNumbers() {
    var c = COUNTRIES[state.country] || COUNTRIES.kr;
    var krGrid = $('#numberGridKr');
    var grid = $('#numberGrid');
    var isKr = state.country === 'kr' && c.staticGrid;
    if (krGrid) krGrid.hidden = !isKr;
    if (!grid) return;
    grid.hidden = isKr;
    clear(grid);
    if (isKr) return;
    c.numbers.forEach(function (n) {
      var dial = String(n.dial);
      grid.appendChild(el('article', { class: 'number-card' + (n.hot ? ' number-card-hot' : '') }, [
        el('div', { class: 'number-top' }, [
          el('span', { class: 'number-icon', 'aria-hidden': 'true', text: n.icon }),
          el('a', {
            class: 'number-dial' + (dial.length > 6 ? ' is-long' : ''),
            href: 'tel:' + (n.tel || dial.replace(/[^\d+]/g, '')),
            text: dial
          })
        ]),
        el('h3', { text: n.title }),
        el('p', { text: n.desc }),
        n.meta ? el('p', { class: 'number-meta', text: n.meta }) : null
      ]));
    });
  }
  function setCountry(id, opts) {
    opts = opts || {};
    state.country = COUNTRIES[id] ? id : 'kr';
    storage.set(KEYS.country, state.country);
    var select = $('#countrySelect');
    if (select && select.value !== state.country) select.value = state.country;
    renderEmergencyNumbers();
    setCountryStatus(countryStatusText(opts.status || 'default'), !!opts.active);
    refreshCountryCards();
  }
  function applyEmergencyFromPosition(pos) {
    var id = countryFromPosition(pos);
    if (id) setCountry(id, { status: 'auto', active: true });
    else setCountry(state.country, { status: 'nomatch', active: false });
  }
  function initEmergency() {
    if (!$('#emergency-numbers')) return;
    var saved = storage.get(KEYS.country, null);
    state.country = (typeof saved === 'string' && COUNTRIES[saved]) ? saved : 'kr';
    renderCountrySelect();
    renderEmergencyNumbers();
    setCountryStatus(countryStatusText(saved ? 'saved' : 'default'), false);
    var select = $('#countrySelect');
    if (select) {
      select.addEventListener('change', function () {
        setCountry(select.value, { status: 'default' });
      });
    }
    var btn = $('#btnDetectCountry');
    if (btn) btn.addEventListener('click', function () { requestLocation(); });
    refreshCountryCards();
  }

  /* ========================================================================
   * 19. Shared geolocation (only on tap; nothing leaves the device)
   * ====================================================================== */
  function setLocateBusy(busy) {
    $$('#btnLocate, #btnNearbyLocate, #btnDetectCountry').forEach(function (b) {
      if (busy) {
        if (!b.dataset.label) b.dataset.label = b.textContent;
        b.textContent = '📍 Locating…';
        b.disabled = true;
        b.classList.add('is-busy');
      } else {
        if (b.dataset.label) b.textContent = b.dataset.label;
        b.disabled = false;
        b.classList.remove('is-busy');
      }
    });
  }
  function locationFailed(reason) {
    setAirportStatus(reason + '. You can still pick your terminal above.', false);
    setNearbyStatus(reason + '. The buttons below still open NAVER Map — it will use your current map area.', false);
    setCountryStatus(countryStatusText('denied'), false);
    toast(reason + '. Check your browser’s location permission and try again.');
  }
  function requestLocation() {
    if (state.locating) return;
    if (!('geolocation' in navigator)) {
      locationFailed('This browser cannot share location');
      return;
    }
    state.locating = true;
    setLocateBusy(true);
    setNearbyStatus('Getting your location…', false);
    try {
      navigator.geolocation.getCurrentPosition(
        function (geo) {
          state.locating = false;
          setLocateBusy(false);
          state.position = { lat: geo.coords.latitude, lng: geo.coords.longitude, accuracy: geo.coords.accuracy };
          applyNearbyFromPosition(state.position);
          applyAirportFromPosition(state.position);
          applyEmergencyFromPosition(state.position);
        },
        function (err) {
          state.locating = false;
          setLocateBusy(false);
          var reason = 'Location is unavailable';
          if (err && err.code === 1) reason = 'Location permission was blocked';
          else if (err && err.code === 2) reason = 'Your location is unavailable right now';
          else if (err && err.code === 3) reason = 'Location timed out';
          locationFailed(reason);
        },
        { enableHighAccuracy: true, timeout: 12000, maximumAge: 60000 }
      );
    } catch (e) {
      state.locating = false;
      setLocateBusy(false);
      locationFailed('Location is unavailable');
    }
  }

  /* ========================================================================
   * 20. Delegated NAVER Map link handler
   * ====================================================================== */
  function initMapLinks() {
    document.addEventListener('click', function (ev) {
      var target = ev.target && ev.target.closest ? ev.target.closest('a[data-map-query], span[data-map-query]') : null;
      if (!target) return;
      ev.preventDefault();
      openNaverMap(target);
    });
    document.addEventListener('click', function (ev) {
      var goto = ev.target && ev.target.closest ? ev.target.closest('[data-goto-app]') : null;
      if (!goto) return;
      ev.preventDefault();
      openAppGuide(goto.getAttribute('data-goto-app'));
    });
  }

  /* ========================================================================
   * 20b. Feedback & Update Requests — privacy-safe, no backend
   * ====================================================================== */
  var FEEDBACK_CATEGORIES = [
    {
      id: 'bug',
      label: '🐛 Bug / Broken Link',
      placeholder: 'What broke? Paste the link or name the section — e.g. “Airport Mode → T1 taxi stand link opens an error”.'
    },
    {
      id: 'status',
      label: '📱 App Status Changed',
      placeholder: 'Which app or rule changed, and where did you see it? — e.g. “CATCHTABLE now takes English bookings without a Korean number (checked on their site)”.'
    },
    {
      id: 'feature',
      label: '✨ Feature Request',
      placeholder: 'What would help you in Korea? — e.g. “A Korean card for asking for a taxi receipt”.'
    }
  ];
  var feedback = {
    category: 'bug',
    lastTrigger: null
  };

  function feedbackCategory(id) {
    return FEEDBACK_CATEGORIES.find(function (c) { return c.id === id; }) || FEEDBACK_CATEGORIES[0];
  }
  /* Only http(s) URLs from config.js are accepted; anything else = not configured. */
  function getFeedbackUrl() {
    var cfg = window.KPASS_CONFIG || {};
    var raw = typeof cfg.feedbackUrl === 'string' ? cfg.feedbackUrl.trim() : '';
    if (!raw) return '';
    try {
      var u = new URL(raw, window.location.href);
      if (u.protocol !== 'https:' && u.protocol !== 'http:') return '';
      return u.href;
    } catch (e) { return ''; }
  }
  function isGitHubIssueUrl(href) {
    try {
      var u = new URL(href);
      return /(^|\.)github\.com$/i.test(u.hostname) && /\/issues\/new\/?$/i.test(u.pathname);
    } catch (e) { return false; }
  }
  function feedbackInputs() {
    var sectionEl = $('#feedbackSection');
    var messageEl = $('#feedbackMessage');
    return {
      section: sectionEl ? sectionEl.value.trim() : '',
      message: messageEl ? messageEl.value.trim() : ''
    };
  }
  function feedbackTitle(cat, section) {
    return '[K-FreePass] ' + cat.label + (section ? ' — ' + section : '');
  }
  function buildFeedbackSummary() {
    var cat = feedbackCategory(feedback.category);
    var input = feedbackInputs();
    var lines = [];
    lines.push('[K-FreePass feedback] ' + cat.label + (input.section ? ' — ' + input.section : ''));
    lines.push('');
    if (input.section) lines.push('App / section: ' + input.section);
    lines.push('Message:');
    lines.push(input.message || '(Describe the bug, status change or feature request here.)');
    lines.push('');
    lines.push('— Sent from K-FreePass (no account, no personal details included).');
    return lines.join('\n');
  }
  /* GitHub Issues URLs get title + body prefilled. A form URL is opened as-is
   * (the summary is copied to the clipboard first so the visitor can paste it). */
  function buildFeedbackSubmitUrl() {
    var base = getFeedbackUrl();
    if (!base) return '';
    if (!isGitHubIssueUrl(base)) return base;
    var cat = feedbackCategory(feedback.category);
    var input = feedbackInputs();
    try {
      var u = new URL(base);
      u.searchParams.set('title', feedbackTitle(cat, input.section));
      u.searchParams.set('body', buildFeedbackSummary());
      return u.href;
    } catch (e) { return base; }
  }
  function refreshFeedbackSummary() {
    var cat = feedbackCategory(feedback.category);
    var messageEl = $('#feedbackMessage');
    if (messageEl) messageEl.placeholder = cat.placeholder;
    var summaryEl = $('#feedbackSummary');
    if (summaryEl) {
      var summary = buildFeedbackSummary();
      summaryEl.value = summary;
      /* Grow the read-only box to fit the summary (capped so huge messages still scroll). */
      var rows = summary.split('\n').reduce(function (n, line) {
        return n + Math.max(1, Math.ceil(line.length / 48));
      }, 0) + 1;
      summaryEl.rows = Math.max(6, Math.min(18, rows));
    }
    var sendBtn = $('#feedbackSend');
    if (sendBtn && !sendBtn.hidden) {
      sendBtn.textContent = isGitHubIssueUrl(getFeedbackUrl())
        ? 'Open GitHub issue (prefilled) ↗'
        : 'Open feedback form ↗';
    }
  }
  function selectFeedbackCategory(id) {
    feedback.category = feedbackCategory(id).id;
    $$('#feedbackPills [data-feedback-category]').forEach(function (btn) {
      var on = btn.getAttribute('data-feedback-category') === feedback.category;
      btn.classList.toggle('is-on', on);
      btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    refreshFeedbackSummary();
  }
  function syncFeedbackMode() {
    var url = getFeedbackUrl();
    var sendBtn = $('#feedbackSend');
    var fallback = $('#feedbackFallback');
    var fallbackNote = $('#feedbackFallbackNote');
    var sendNote = $('#feedbackSendNote');
    if (url && isGitHubIssueUrl(url)) {
      if (sendBtn) sendBtn.hidden = false;
      if (fallback) fallback.hidden = true;
      if (sendNote) {
        sendNote.textContent = 'Nothing is sent until you press GitHub’s green “Submit new issue” button in the new tab. Issues are public — remove anything personal first.';
      }
      if (sendBtn) sendBtn.textContent = 'Open GitHub issue (prefilled) ↗';
    } else if (url) {
      if (sendBtn) sendBtn.hidden = false;
      if (fallback) fallback.hidden = true;
      if (sendNote) {
        sendNote.textContent = 'The form opens in a new tab and your summary is copied so you can paste it in. Please don’t add personal details.';
      }
      if (sendBtn) sendBtn.textContent = 'Open feedback form ↗';
    } else {
      if (sendBtn) sendBtn.hidden = true;
      if (sendNote) sendNote.textContent = '';
      if (fallback) fallback.hidden = false;
      if (fallbackNote) {
        fallbackNote.textContent = 'Online sending isn’t set up yet (config.js → feedbackUrl). Copy your summary below and share it with us in the chat where you received K-FreePass.';
      }
    }
    refreshFeedbackSummary();
  }
  function openFeedback(trigger) {
    var modal = $('#feedbackModal');
    if (!modal) return;
    feedback.lastTrigger = trigger || document.activeElement;
    syncFeedbackMode();
    modal.hidden = false;
    window.requestAnimationFrame(function () { modal.classList.add('is-open'); });
    document.body.classList.add('no-scroll');
    var dialog = $('#feedbackDialog');
    if (dialog) window.setTimeout(function () { dialog.focus(); }, 60);
  }
  function closeFeedback() {
    var modal = $('#feedbackModal');
    if (!modal || modal.hidden) return;
    modal.classList.remove('is-open');
    modal.hidden = true;
    document.body.classList.remove('no-scroll');
    var back = feedback.lastTrigger;
    feedback.lastTrigger = null;
    if (back && typeof back.focus === 'function' && document.contains(back)) {
      try { back.focus(); } catch (e) { /* ignore */ }
    }
  }
  function onFeedbackSend() {
    var url = buildFeedbackSubmitUrl();
    if (!url) return;
    var summary = buildFeedbackSummary();
    if (isGitHubIssueUrl(url)) {
      window.open(url, '_blank', 'noopener,noreferrer');
      toast('Opening a prefilled GitHub issue — review it, then press Submit.');
    } else {
      copyText(summary, 'Summary copied — paste it into the form in the new tab.', 'Could not copy automatically. Use “Copy feedback summary” before pasting.');
      window.open(url, '_blank', 'noopener,noreferrer');
    }
  }
  function trapFeedbackFocus(ev) {
    if (ev.key !== 'Tab') return;
    var modal = $('#feedbackModal');
    if (!modal || modal.hidden) return;
    var dialog = $('#feedbackDialog');
    if (!dialog) return;
    var nodes = $$('button, [href], input, textarea, select, [tabindex]:not([tabindex="-1"])', dialog).filter(function (node) {
      if (node.disabled || node.hidden) return false;
      if (node.closest('[hidden]')) return false;
      return node.offsetParent !== null || node === document.activeElement;
    });
    if (!nodes.length) return;
    var first = nodes[0];
    var last = nodes[nodes.length - 1];
    if (ev.shiftKey && (document.activeElement === first || document.activeElement === dialog)) {
      ev.preventDefault();
      last.focus();
    } else if (!ev.shiftKey && document.activeElement === last) {
      ev.preventDefault();
      first.focus();
    }
  }
  function initFeedback() {
    var modal = $('#feedbackModal');
    if (!modal) return;
    document.addEventListener('click', function (ev) {
      var target = ev.target && ev.target.closest ? ev.target : null;
      if (!target) return;
      var opener = target.closest('[data-open-feedback]');
      if (opener) {
        ev.preventDefault();
        openFeedback(opener);
        return;
      }
      if (target.closest('[data-close-feedback]')) {
        ev.preventDefault();
        closeFeedback();
      }
    });
    var closeBtn = $('#feedbackClose');
    if (closeBtn) closeBtn.addEventListener('click', closeFeedback);
    $$('#feedbackPills [data-feedback-category]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        selectFeedbackCategory(btn.getAttribute('data-feedback-category'));
      });
    });
    ['#feedbackSection', '#feedbackMessage'].forEach(function (sel) {
      var node = $(sel);
      if (node) node.addEventListener('input', refreshFeedbackSummary);
    });
    var sendBtn = $('#feedbackSend');
    if (sendBtn) sendBtn.addEventListener('click', onFeedbackSend);
    var copyBtn = $('#feedbackCopy');
    if (copyBtn) {
      copyBtn.addEventListener('click', function () {
        refreshFeedbackSummary();
        copyText(buildFeedbackSummary(), 'Feedback summary copied — paste it wherever you send feedback.', 'Could not copy automatically. Select the summary text in the box and copy it.');
      });
    }
    document.addEventListener('keydown', function (ev) {
      if (modal.hidden) return;
      if (ev.key === 'Escape') {
        ev.preventDefault();
        closeFeedback();
      } else if (ev.key === 'Tab') {
        trapFeedbackFocus(ev);
      }
    });
    syncFeedbackMode();
  }

  /* ========================================================================
   * 21. Share K-FreePass — native share, copy link, offline QR
   *     The QR is a pre-built Q matrix (tools/make-share-qr.py; v3-Q, 29 modules
   *     since v1.1.40, pointing at https://k-freepass.com/) painted as
   *     inline SVG: no QR API, no network, crisp at any size and on print.
   * ====================================================================== */
  var share = { lastTrigger: null };

  /* SHARE_URL + SHARE_QR_MATRIX are written by tools/make-share-qr.py between the
     markers below — keep the URL in sync with index.html / manifest.json. */
  /* SHARE_QR_MATRIX_START — do not edit by hand: python3 tools/make-share-qr.py */
  /* ---- Share QR (v3-Q, 29 modules) ---- */
  var SHARE_URL = 'https://k-freepass.com/';
  var SHARE_QR_MATRIX = [
    '11111110111110101111001111111',
    '10000010100011101101001000001',
    '10111010011111100011101011101',
    '10111010000010010101101011101',
    '10111010001101100001101011101',
    '10000010010000010010101000001',
    '11111110101010101010101111111',
    '00000000000001101000100000000',
    '01000011101101110011110000011',
    '00010001011001011000100010110',
    '00001111011111111110111111100',
    '11011001100100100010001100000',
    '11110010000010010001111001010',
    '11011101100001100111001011011',
    '01000110001100010100101100000',
    '11011101100001000111110011110',
    '00011010000001011001010001110',
    '11001101010111100010100111101',
    '11001010101001110100100001001',
    '10100100101111000001111101011',
    '10100110110100110101111110100',
    '00000000111110110010100011110',
    '11111110101101110011101010000',
    '10000010011100100001100011010',
    '10111010001010011111111110011',
    '10111010010101001001100100010',
    '10111010000001100001111111110',
    '10000010101100110000101011101',
    '11111110010001101100010010100'
  ];
/* SHARE_QR_MATRIX_END */

  /* Paint the matrix as one <path> of 1-module-high runs: tiny DOM, crisp edges. */
  function buildShareQrSvg() {
    var rows = SHARE_QR_MATRIX || [];
    var n = rows.length;
    if (!n) return '';
    var pad = 4;                       /* quiet zone — required by scanners */
    var size = n + pad * 2;
    var runs = [];
    for (var y = 0; y < n; y++) {
      var row = rows[y];
      var x = 0;
      while (x < n) {
        if (row.charAt(x) === '1') {
          var start = x;
          while (x < n && row.charAt(x) === '1') x++;
          runs.push('M' + (start + pad) + ' ' + (y + pad) + 'h' + (x - start) + 'v1h-' + (x - start) + 'z');
        } else {
          x++;
        }
      }
    }
    return '<svg class="share-qr-svg" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + size + ' ' + size + '"' +
      ' shape-rendering="crispEdges" focusable="false" aria-hidden="true">' +
      '<rect width="' + size + '" height="' + size + '" fill="#ffffff"/>' +
      '<path d="' + runs.join('') + '" fill="#141821"/>' +
      '</svg>';
  }

  function renderShareQr() {
    var host = $('#shareQr');
    if (!host || host.getAttribute('data-ready') === '1') return;
    var svg = buildShareQrSvg();
    if (!svg) return;
    host.innerHTML = svg;
    host.setAttribute('data-ready', '1');
  }

  function openShare(trigger) {
    var modal = $('#shareModal');
    if (!modal) return;
    share.lastTrigger = trigger || document.activeElement;
    renderShareQr();
    modal.hidden = false;
    window.requestAnimationFrame(function () { modal.classList.add('is-open'); });
    document.body.classList.add('no-scroll');
    var dialog = $('#shareDialog');
    if (dialog) window.setTimeout(function () { dialog.focus(); }, 60);
  }

  function closeShare() {
    var modal = $('#shareModal');
    if (!modal || modal.hidden) return;
    modal.classList.remove('is-open');
    modal.hidden = true;
    document.body.classList.remove('no-scroll');
    var back = share.lastTrigger;
    share.lastTrigger = null;
    if (back && typeof back.focus === 'function' && document.contains(back)) {
      try { back.focus(); } catch (e) { /* ignore */ }
    }
  }

  /* UI language for text the user will paste or send (falls back to English). */
  function shareT(key, fallback) {
    if (window.KPassI18n && typeof window.KPassI18n.t === 'function') return window.KPassI18n.t(key, fallback);
    return fallback;
  }

  /* v1.1.29 (#7340) — visible label of the compact hero Share chip. It names the
     app (“Share K-FreePass”) so the chip says what it shares, and keeps its own
     four labels instead of the polaroid sheet's generic “Share”. */
  var HERO_SHARE_LABELS = { en: 'Share K-FreePass', ko: 'K-FreePass 공유하기', ja: 'K-FreePassを共有', zh: '分享 K-FreePass' };
  function syncHeroShareLabel() {
    var node = $('#heroShareLabel');
    if (!node) return;
    var lang = (window.KPassI18n && window.KPassI18n.lang) || 'en';
    node.textContent = HERO_SHARE_LABELS[lang] || HERO_SHARE_LABELS.en;
  }

  function onShareNative() {
    var title = shareT('K-FreePass — Korea Travel Companion', 'K-FreePass — Korea Travel Companion');
    var text = shareT(
      'Free offline Korean phrase cards, airport help and emergency numbers for Korea. No account needed.',
      'Free offline Korean phrase cards, airport help and emergency numbers for Korea. No account needed.');
    if (navigator.share) {
      var payload = { title: title, text: text, url: SHARE_URL };
      try {
        var done = navigator.share(payload);
        if (done && typeof done.then === 'function') {
          done.catch(function (err) {
            if (err && err.name === 'AbortError') return;   /* user closed the sheet */
            copyText(SHARE_URL,
              'Link copied — paste it into any chat or note.',
              'Could not share or copy automatically. Long-press the link to copy it.');
          });
        }
      } catch (e) {
        copyText(SHARE_URL,
          'Link copied — paste it into any chat or note.',
          'Could not share or copy automatically. Long-press the link to copy it.');
      }
      return;
    }
    /* No Web Share API (older desktops / some in-app browsers): copy instead. */
    copyText(SHARE_URL,
      'Sharing isn’t available in this browser — the link is copied instead.',
      'Could not copy automatically. Long-press the link to copy it.');
  }

  function onShareCopy() {
    copyText(SHARE_URL,
      'Link copied — paste it into any chat or note.',
      'Could not copy automatically. Long-press the link to copy it.');
  }

  function trapShareFocus(ev) {
    if (ev.key !== 'Tab') return;
    var modal = $('#shareModal');
    if (!modal || modal.hidden) return;
    var dialog = $('#shareDialog');
    if (!dialog) return;
    var nodes = $$('button, [href], input, textarea, select, [tabindex]:not([tabindex="-1"])', dialog).filter(function (node) {
      if (node.disabled || node.hidden) return false;
      if (node.closest('[hidden]')) return false;
      return node.offsetParent !== null || node === document.activeElement;
    });
    if (!nodes.length) return;
    var first = nodes[0];
    var last = nodes[nodes.length - 1];
    if (ev.shiftKey && (document.activeElement === first || document.activeElement === dialog)) {
      ev.preventDefault();
      last.focus();
    } else if (!ev.shiftKey && document.activeElement === last) {
      ev.preventDefault();
      first.focus();
    }
  }

  function initShare() {
    var modal = $('#shareModal');
    if (!modal) return;
    /* v1.1.29 (#7340) — compact 📤 Share K-FreePass chip centred above the
       “Korean Action Cards” row runs the same action as Share…: Web Share API
       when available, otherwise copy the live URL + toast. */
    var heroShare = $('#btnHeroShare');
    if (heroShare) heroShare.addEventListener('click', onShareNative);
    syncHeroShareLabel();
    document.addEventListener('kpass:langchange', syncHeroShareLabel);
    /* One delegated listener: the header pill, the hero pill, the Survival card
       and the footer link all carry data-open-share. */
    document.addEventListener('click', function (ev) {
      var target = ev.target && ev.target.closest ? ev.target : null;
      if (!target) return;
      var opener = target.closest('[data-open-share]');
      if (opener) {
        ev.preventDefault();
        openShare(opener);
        return;
      }
      if (target.closest('[data-close-share]')) {
        ev.preventDefault();
        closeShare();
      }
    });
    var closeBtn = $('#shareClose');
    if (closeBtn) closeBtn.addEventListener('click', closeShare);
    var nativeBtn = $('#shareNative');
    if (nativeBtn) nativeBtn.addEventListener('click', onShareNative);
    var copyBtn = $('#shareCopyLink');
    if (copyBtn) copyBtn.addEventListener('click', onShareCopy);
    var urlField = $('#shareUrlText');
    if (urlField) urlField.textContent = SHARE_URL;
    var absoluteUrl = $('#shareUrlLink');
    if (absoluteUrl) absoluteUrl.setAttribute('href', SHARE_URL);
    document.addEventListener('keydown', function (ev) {
      if (modal.hidden) return;
      if (ev.key === 'Escape') {
        ev.preventDefault();
        closeShare();
      } else if (ev.key === 'Tab') {
        trapShareFocus(ev);
      }
    });
  }

  /* ========================================================================
   * 22. Online / offline status + PWA install + service worker
   * ====================================================================== */
  function initOnlineStatus() {
    var pill = $('#netStatus');
    if (!pill) return;
    var update = function () {
      var online = navigator.onLine !== false;
      pill.classList.toggle('is-offline', !online);
      pill.classList.toggle('is-online', online);
      pill.textContent = online ? 'Online' : 'Offline · still works';
    };
    window.addEventListener('online', update);
    window.addEventListener('offline', update);
    update();
  }
  /* ========================================================================
   * 22a. Home screen install guide (v1.1.41)
   *   · #installHint (Cards tab, first screen) and any [data-open-install]
   *     trigger open the offline how-to sheet #installModal: iPhone (Safari
   *     Share → Add to Home Screen) and Android (Chrome ⋮ → Install app).
   *   · When the browser fires beforeinstallprompt (Android Chrome / desktop
   *     Chrome & Edge) the banner button switches to “Make it an app” and runs
   *     the native prompt; the sheet's primary button does the same.
   *   · Hidden automatically when the app already runs from the home screen.
   * ====================================================================== */
  var installGuide = { lastTrigger: null, deferredPrompt: null };

  function installT(key, fallback) {
    if (window.KPassI18n && typeof window.KPassI18n.t === 'function') return window.KPassI18n.t(key, fallback);
    return fallback != null ? fallback : key;
  }

  function isStandaloneApp() {
    try {
      if (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) return true;
      if (window.navigator.standalone === true) return true;
    } catch (_) {}
    return false;
  }

  function openInstall(trigger) {
    var modal = $('#installModal');
    if (!modal) return;
    installGuide.lastTrigger = trigger || document.activeElement;
    modal.hidden = false;
    window.requestAnimationFrame(function () { modal.classList.add('is-open'); });
    document.body.classList.add('no-scroll');
    var dialog = $('#installDialog');
    if (dialog) window.setTimeout(function () { dialog.focus(); }, 60);
  }

  function closeInstall() {
    var modal = $('#installModal');
    if (!modal || modal.hidden) return;
    modal.classList.remove('is-open');
    modal.hidden = true;
    document.body.classList.remove('no-scroll');
    var back = installGuide.lastTrigger;
    installGuide.lastTrigger = null;
    if (back && typeof back.focus === 'function' && document.contains(back)) {
      try { back.focus(); } catch (e) { /* ignore */ }
    }
  }

  function isHeroCollapsed() {
    var hero = $('#cardsHero');
    return !!(hero && hero.classList.contains('is-collapsed'));
  }

  function syncInstallUi() {
    var standalone = isStandaloneApp();
    var canPrompt = !!installGuide.deferredPrompt;
    var hint = $('#installHint');
    /* v1.1.41 feedback (“접기 할때 같이 접히게 해 잘못눌러서 여러번 깔거 하지 말고”):
       the banner folds together with the Cards intro — hidden while the intro is
       collapsed (and always in standalone mode), back when the intro is shown. */
    if (hint) hint.hidden = standalone || isHeroCollapsed();
    var headerBtn = $('#btnInstall');
    if (headerBtn) headerBtn.hidden = standalone || !canPrompt;
    var nowBtn = $('#installNow');
    if (nowBtn) nowBtn.hidden = standalone || !canPrompt;
    var label = $('#installHintBtnLabel');
    /* “Make it an app” (no arrow) keeps the banner button short in every
       language (KO 앱으로 만들기 · JA アプリにする · ZH 变成应用) so the title
       stays on one line at 360 px when Chrome offers its native prompt. */
    if (label) label.textContent = canPrompt ? installT('Make it an app', 'Make it an app') : installT('Make it an app →', 'Make it an app →');
    var hintBtn = $('#installHintBtn');
    if (hintBtn) {
      hintBtn.setAttribute('aria-label', canPrompt
        ? installT('Make it an app', 'Make it an app')
        : installT('How to make this page an app', 'How to make this page an app'));
    }
  }

  function promptInstall() {
    var ev = installGuide.deferredPrompt;
    if (!ev) return false;
    var done = function () { installGuide.deferredPrompt = null; syncInstallUi(); };
    try {
      ev.prompt();
      if (ev.userChoice && typeof ev.userChoice.then === 'function') {
        ev.userChoice.then(function (choice) {
          if (choice && choice.outcome === 'accepted') {
            toast('K-FreePass is now on your home screen — open it like an app.');
            closeInstall();
          }
          done();
        }).catch(done);
      } else {
        done();
      }
    } catch (e) {
      done();
    }
    return true;
  }

  function trapInstallFocus(ev) {
    if (ev.key !== 'Tab') return;
    var modal = $('#installModal');
    if (!modal || modal.hidden) return;
    var dialog = $('#installDialog');
    if (!dialog) return;
    var nodes = $$('button, [href], input, textarea, select, [tabindex]:not([tabindex="-1"])', dialog).filter(function (node) {
      if (node.disabled || node.hidden) return false;
      if (node.closest('[hidden]')) return false;
      return node.offsetParent !== null || node === document.activeElement;
    });
    if (!nodes.length) return;
    var first = nodes[0];
    var last = nodes[nodes.length - 1];
    if (ev.shiftKey && (document.activeElement === first || document.activeElement === dialog)) {
      ev.preventDefault();
      last.focus();
    } else if (!ev.shiftKey && document.activeElement === last) {
      ev.preventDefault();
      first.focus();
    }
  }

  function initInstallGuide() {
    var modal = $('#installModal');
    if (!modal) return;
    var hintBtn = $('#installHintBtn');
    if (hintBtn) {
      hintBtn.addEventListener('click', function () {
        if (installGuide.deferredPrompt) { promptInstall(); return; }
        openInstall(hintBtn);
      });
    }
    document.addEventListener('click', function (ev) {
      var target = ev.target && ev.target.closest ? ev.target : null;
      if (!target) return;
      var opener = target.closest('[data-open-install]');
      if (opener) { ev.preventDefault(); openInstall(opener); return; }
      if (target.closest('[data-close-install]')) { ev.preventDefault(); closeInstall(); }
    });
    var closeBtn = $('#installClose');
    if (closeBtn) closeBtn.addEventListener('click', closeInstall);
    var nowBtn = $('#installNow');
    if (nowBtn) nowBtn.addEventListener('click', function () { promptInstall(); });
    document.addEventListener('keydown', function (ev) {
      if (modal.hidden) return;
      if (ev.key === 'Escape') { ev.preventDefault(); closeInstall(); }
      else if (ev.key === 'Tab') { trapInstallFocus(ev); }
    });
    document.addEventListener('kpass:langchange', syncInstallUi);
    document.addEventListener('kpass:herotoggle', syncInstallUi);
    window.addEventListener('resize', syncInstallUi);
    syncInstallUi();
  }

  function initPwa() {
    var installBtn = $('#btnInstall');
    /* GA4 (v1.1.34): count launches from an installed home-screen app (iOS Safari + Android/desktop standalone). */
    try {
      var isStandalone = isStandaloneApp();
      if (isStandalone && typeof window.gtag === 'function') {
        window.gtag('event', 'pwa_standalone_open', { platform: window.navigator.standalone ? 'ios' : 'android_or_desktop' });
      }
    } catch (_) {}
    window.addEventListener('beforeinstallprompt', function (ev) {
      ev.preventDefault();
      installGuide.deferredPrompt = ev;
      syncInstallUi();
    });
    if (installBtn) {
      installBtn.addEventListener('click', function () {
        if (installGuide.deferredPrompt) { promptInstall(); return; }
        openInstall(installBtn);
      });
    }
    window.addEventListener('appinstalled', function () {
      installGuide.deferredPrompt = null;
      if (installBtn) installBtn.hidden = true;
      closeInstall();
      syncInstallUi();
      toast('K-FreePass is now on your home screen — open it like an app.');
      /* GA4 (v1.1.34): count completed home-screen installs (Android/Chrome/Edge browser prompt). */
      try {
        if (typeof window.gtag === 'function') {
          window.gtag('event', 'pwa_installed', { method: 'browser_prompt' });
        }
      } catch (_) {}
    });

    if ('serviceWorker' in navigator && /^https?:$/.test(window.location.protocol)) {
      window.addEventListener('load', function () {
        navigator.serviceWorker.register('./sw.js').then(function (reg) {
          var mark = function () {
            var pill = $('#netStatus');
            if (pill && navigator.onLine !== false) pill.title = 'Offline-ready: this app has been cached on your device.';
          };
          if (navigator.serviceWorker.controller) mark();
          reg.addEventListener('updatefound', function () {
            var worker = reg.installing;
            if (!worker) return;
            worker.addEventListener('statechange', function () {
              if (worker.state === 'installed' && navigator.serviceWorker.controller) {
                toast('A new version of K-FreePass is ready — reopen the app to load it.');
              }
            });
          });
        }).catch(function () { /* SW is an enhancement; the app still works without it */ });
      });
    }
  }

  /* ========================================================================
   * 21b. Optional support link — hidden unless config.js → supportUrl is set
   * ====================================================================== */
  function initSupportLink() {
    var links = document.querySelectorAll('#supportLink, #feedbackSupportLink');
    if (!links.length) return;
    var cfg = window.KPASS_CONFIG || {};
    var url = typeof cfg.supportUrl === 'string' ? cfg.supportUrl.trim() : '';
    /* Only a real https link is shown — never a broken or placeholder href. */
    var ok = /^https:\/\/[^\s]+$/i.test(url);
    for (var i = 0; i < links.length; i++) {
      var link = links[i];
      if (!ok) { link.hidden = true; continue; }
      link.href = url;
      link.hidden = false;
    }
  }

  /* ========================================================================
   * 23. Monetization hooks — OFF by default (see config.js + README)
   * ====================================================================== */
  function initMonetization() {
    var cfg = window.KPASS_CONFIG || {};
    var slots = $$('.ad-slot[data-ad-slot]');
    if (!slots.length) return;

    /* --- Travel affiliate / partner banners (simple data-driven, no HTML injection) --- */
    var affiliates = Array.isArray(cfg.affiliate) ? cfg.affiliate : [];
    affiliates.forEach(function (item) {
      if (!item || !item.slot) return;
      var host = document.querySelector('.ad-slot[data-ad-slot="' + item.slot + '"]');
      if (!host) return;
      var link = el('a', {
        class: 'affiliate-card',
        href: item.url || '#',
        target: '_blank',
        rel: 'sponsored noopener noreferrer'
      }, [
        el('span', { class: 'affiliate-label', text: item.label || 'Partner' }),
        el('span', { class: 'affiliate-text', text: item.text || '' }),
        item.cta ? el('span', { class: 'affiliate-cta' }, [
          el('span', { text: item.cta }),
          /* the arrow stays outside the translatable string */
          el('span', { 'aria-hidden': 'true', text: ' ↗' })
        ]) : null
      ]);
      host.appendChild(link);
      host.hidden = false;
    });

    /* --- Google AdSense (loads only when a publisher ID is configured) --- */
    var ads = cfg.adsense || {};
    var client = typeof ads.client === 'string' ? ads.client.trim() : '';
    if (!/^ca-pub-\d{10,}$/.test(client)) return;

    if (!document.querySelector('script[data-kpass-adsense]')) {
      var script = document.createElement('script');
      script.async = true;
      script.crossOrigin = 'anonymous';
      script.dataset.kpassAdsense = '1';
      script.src = 'https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=' + encodeURIComponent(client);
      document.head.appendChild(script);
    }
    slots.forEach(function (host) {
      var slotId = ads.slots && ads.slots[host.dataset.adSlot] ? String(ads.slots[host.dataset.adSlot]).trim() : '';
      if (!/^\d{6,}$/.test(slotId)) return;
      var ins = document.createElement('ins');
      ins.className = 'adsbygoogle';
      ins.style.display = 'block';
      ins.setAttribute('data-ad-client', client);
      ins.setAttribute('data-ad-slot', slotId);
      ins.setAttribute('data-ad-format', 'auto');
      ins.setAttribute('data-full-width-responsive', 'true');
      host.appendChild(ins);
      host.hidden = false;
      try { (window.adsbygoogle = window.adsbygoogle || []).push({}); } catch (e) { /* ignore */ }
    });
  }

  /* ========================================================================
   * 24. Boot
   * ====================================================================== */
  function init() {
    initTheme();
    initTabs();
    initCards();
    initApps();
    initChecklist();
    initAirport();
    initDiet();
    initSnap();
    initNearby();
    initQuickCards();
    initEmergency();
    initOverlay();
    initMapLinks();
    initOnlineStatus();
    initFeedback();
    initShare();
    initInstallGuide();
    initPwa();
    initSupportLink();
    initMonetization();
  }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
