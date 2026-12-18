# K-FreePass — Korea Travel Companion (zero-cost static PWA)

A free, installable, **offline-first Progressive Web App** for foreigners visiting or living in Korea. It is built from the product plan in [`../korea-app-plan/기획서.md`](../korea-app-plan/기획서.md) and runs entirely as static files — **$0 hosting, no backend, no API keys, no accounts** — with only lightweight Google Analytics 4 visitor stats (page views and country & language aggregates; no ads, no profiles).

**UI languages: English (default) · 한국어 · 日本語 · 中文** — the switcher sits in the header (globe icon), the choice is remembered on the device, and the Korean sentence shown to a driver or member of staff stays Korean inside Korea (outside Korea, the Emergency / Hospital / Pharmacy / Police cards switch to the active country's local language — see below).

**Live site:** <https://elfer771121-afk.github.io/kpass-korea/> · **Repo:** <https://github.com/elfer771121-afk/kpass-korea> · **Feedback:** the 💬 button in the footer opens a prefilled GitHub issue (no account, no personal details).

> **Name:** the app is called **K-FreePass** since `v1.1.13` (it was “K-Pass” up to `v1.1.12`, and the name read like Korea’s official K-Pass transit refund program). Only the visible name changed: the Pages URL, the repository and `config.js → feedbackUrl` are untouched, so existing links, QR codes and shares keep working.

| Mobile — Action Cards | Mobile — Korean card | Mobile — Nearby Essentials (GPS) | Desktop |
| --- | --- | --- | --- |
| ![Mobile cards](docs/preview-mobile-cards.png) | ![Korean action card](docs/preview-mobile-card.png) | ![Nearby essentials](docs/preview-mobile-nearby.png) | ![Desktop](docs/preview-desktop-cards.png) |

| 한국어 | 日本語 | 中文 | English |
| --- | --- | --- | --- |
| ![Korean UI](docs/preview-lang-ko-mobile.png) | ![Japanese UI](docs/preview-lang-ja-mobile.png) | ![Chinese UI](docs/preview-lang-zh-mobile.png) | ![English UI](docs/preview-lang-en-mobile.png) |

---

## What's inside

### 1. Korean Action Cards
- **9 presets** in two rows: Taxi (`기사님`), Restaurant (`식당`), Delivery (`배달`), Tax-Free & Shopping (`결제·면세`), Pharmacy & Emergency (`약국·비상` — with a Pharmacy / Emergency mode switch and a one-tap `tel:119` call button), Hospital & Clinic (`병원`), Police & Lost (`경찰·분실`, `v1.1.16`), Restroom (`화장실`) and Walking (`걸어가기` — ask how far it is and get walking directions).
- **🌍 Country-aware Emergency / Medical / Pharmacy / Police cards (`v1.1.16`)** — inside South Korea (the default) every card stays Korean with `ko-KR` speech exactly as before. When the active country (GPS auto-detect or the country dropdown in Survival → Emergency & help numbers, saved in `kpass.country.v1`) is outside Korea, the **Pharmacy & Emergency**, **Hospital & Clinic** and **Police & Lost** preset cards (and their modifiers) switch to that country's language and voice, with a subtle chip `Card language: 🇯🇵 Japanese (auto)` at the top of the card:
  - `JP` Japanese + `ja-JP` · `US` / `GB` / `AU` / `EU` English + `en-US` / `en-GB` / `en-AU` · `CN` Simplified Chinese + `zh-CN` · `TW` Traditional Chinese + `zh-TW` · `TH` Thai **with an English subtitle** + `th-TH` (falls back to the English subtitle with an English voice, with a notice, when no Thai voice is installed)
  - e.g. `助けてください！救急車を呼んでください！` · `薬剤師さん、熱と喉の痛みがあります。この症状に効く薬を勧めてください。` · `体調が悪いです。薬局で薬を相談したいです。` · `近くの病院までお願いします。`
  - Typed/phrase input is translated too: symptom chips and `Fever and sore throat` compose into the local language; the police preset covers `Please call the police!`, `Take me to the nearest police station`, `I lost my passport / wallet / phone`, `I was robbed`, `Where is the nearest police station?` (plus `Police report` / `My embassy` pills). `translate="no"` keeps the card text in its card language even when the UI is Korean / Japanese / Chinese, and non-medical presets (Taxi, Restaurant, Delivery, Shopping, Restroom, Walking) stay Korean.
  - **Call buttons use the active country's number**: ambulance/emergency `119` (KR · JP · TW) · `911` (US) · `999` (GB) · `112` (EU) · `120` (CN) · `1669` (TH) · `000` (AU); police `112` (KR · EU) · `110` (JP · CN · TW) · `911` (US) · `999` (GB) · `191` (TH) · `000` (AU). The action-card emergency bar, the Survival medical quick card and its call link, the new Police & lost items quick cards, and the fullscreen overlay's red call button all follow the country.
- **🎤 Voice input** — the mic button beside the place field dictates in the header language (English · 한국어 · 日本語 · 中文) with the browser's own speech recognition (`SpeechRecognition` / `webkitSpeechRecognition`) and fills the field, so you never have to type on a busy street. Nothing is recorded or uploaded; on a browser without it the button stays out of the way.
- **English · 日本語 · 中文 → Korean live lookup** using a built-in offline dictionary (no paid API): stations, areas, airports, landmarks, popular hotels, dishes/drinks, shopping items, symptoms and emergency phrases + quick-pick chips.
  - e.g. `Myeongdong Station Exit 6` → `명동역 6번 출구` · `Hongdae` → `홍대입구` · `Incheon Airport T1/T2` → `인천공항 1·2터미널` · `Gyeongbokgung` → `경복궁` · `Kimchi Jjigae` → `김치찌개` · `Olive Young` → `올리브영`
  - **Japanese and Simplified Chinese are typed as they are** (`v1.1.8`): `明洞駅6番出口` · `明洞站6号出口` → `명동역 6번 출구`, `首尔站` → `서울역`, `ソウル駅` → `서울역`, `弘大入口` → `홍대입구역`, `仁川机场T1` → `인천공항 1터미널`, `ビビンバ` / `石锅拌饭` → `비빔밥`, `熱と喉の痛み` / `发烧和喉咙痛` → `열이 나요 그리고 목이 아파요`. Every name, dish, shop and symptom in the dictionary carries `ja` + `zh` aliases, the `駅`/`站` + `番出口`/`号出口` patterns compose the Korean exit form, and the connector `と` / `和` becomes 그리고.
- **Bilingual display** — the card shows the Korean sentence *and* an `English → Korean` pair (labelled `Japanese / Chinese → Korean` when you type in those scripts) such as **`명동역 6번 출구 (Myeongdong Station Exit 6)`** with a romanization hint.
- **Quick modifier pills**: No pork, Not spicy, Foreign card, Leave at lobby, Tax refund, allergy notes, receipt, trunk, English-speaking doctor, and more.
- **Even chip grids (`v1.1.26`, #6964 · #6976)** — the quick-example chips under the input (and the add-on pills) are laid out in an even grid on phones instead of ragged wrapping rows: **3 columns** for chips (2 under 360 px) and **2 columns** for pills, with a short last row stretched (one leftover chip spans the row, two split it 50/50). Chips and pills keep a **44 px** tap target and return to inline flex from 560 px; the input card, the Korean output card and its helper blocks (bilingual pair, romanization hint, English line, buttons, study tip) are tighter.
- **Learning controls** — **🔊 Listen · 1.0×** and **🐢 Study slow · 0.7×** via `window.speechSynthesis` (`ko-KR` in Korea; outside Korea the card's local language — `ja-JP`, `en-US`/`en-GB`/`en-AU`, `zh-CN`, `zh-TW`, `th-TH` with English fallback — with a clean notice if the device has no voice for that language) + a **Pronunciation hint** (romanization, including an approximate transliteration for Korean typed by hand).
- **📋 Copy Korean**, **⛶ Show fullscreen** (keeps the screen awake, shows the giant Korean sentence to a driver or staff, with Listen / Study slow / Copy inside).
- **Koko intro** — first visit opens with a 1.15-second Koko splash (`v1.1.20`, half the earlier 2.3 s; fade-out 0.2 s, tap anywhere to skip); the hero intro block can be collapsed with the **▲ 안내 접기 / Hide intro** chubby two-line pill (`v1.1.30`, #7487: 44 px tall, 18 px radius) and the choice is remembered.
- Everything works offline — no network call is made while you type.

### 2. Essential Korea Apps — Feasibility Badges (checked December 2026)
NAVER Map · k.ride · Baemin · CATCHTABLE: Book Restaurants · WOWPASS · Papago · Korail+ · Coupang
- One-line verdict, green/amber compatibility badges (English UI, Korean number needed?, foreign card?), caveats, numbered step-by-step setup (expandable), and real **App Store / Google Play / website** links.
- Category filters (Getting around / Food & booking / Money & shopping / Essentials).
- **Fold cards (`v1.1.26`, #7046)** — each of the eight app cards is a `<details class="app-card app-fold">`: the closed summary shows the icon, name, Korean + category and the one-line verdict; tapping it opens the badges, caveat, step-by-step setup, App Store / Google Play / website links and the “checked” note.
- **Big labelled fold buttons (`v1.1.27`, #7154)** — every fold/expand control in the app is now a **pill button** instead of a tiny `▾`: a 1.5 px blue border, a blue-tinted fill, a **40 px tall** body, a **17 px arrow** that flips when open and a bold **13.5 px label** that swaps **`▾ Open` → `▴ Collapse`** (KO `▾ 펼치기` → `▴ 접기`, JA `▾ 開く` → `▴ 閉じる`, ZH `▾ 展开` → `▴ 收起`). Closed app cards measure **76–84 × 40 px** for the pill (was a **5 × 11 px** chevron) and every summary row stays a ≥ 44 px tap target; the whole row is still tappable, the pill is just visible. Light and dark both keep ≥ 4.5:1 label contrast. Nested guides flip only their own pill, so a step-by-step row inside an open app card still reads “Open”.

### 3. 10-Minute Arrival Checklist
eSIM with SMS · WOWPASS or Climate Card / T-money · NAVER Map in English · k.ride + card · CATCHTABLE (Book Restaurants) · Papago offline pack — with a progress bar, `localStorage` persistence, and “Guide →” links into the app directory.

### 4. Survival & Transit
- **Fold-away guide sections (`v1.1.26`, #7046)** — all ten Survival sections are `<details class="feature feature-fold">` cards: only **✈️ Airport Mode** starts open; Nearby Essentials, Food price guide, Emergency numbers, Police & lost items, Hospital & clinic, Transit, Tipping & tax refunds, Share and Feedback show a compact tag + title row and open on tap (so the tab fits in about two screens instead of ten). **From `v1.1.27` (#7154)** each of those rows carries the big **`▾ Open` / `▴ Collapse` pill** on its tag line (the section title keeps the full card width underneath), so the control is obvious at a glance; the same pill sits on the footer **🛡️ Privacy & disclaimer** card and on the Cards-tab **intro toggle** (`▾ Show intro` / `▴ Hide intro`). The pill adds ~21 px to each closed card (Survival panel 1,755 → 2,026 px at 390 px) — the price of a control the user can actually see.
- **✈️ Airport Mode (GPS or manual terminal)** — Incheon T1, Incheon T2 and Gimpo (GMP). Detects the terminal from `navigator.geolocation` (only on tap) or lets you pick manually; shows terminal-specific **currency exchange & WOWPASS kiosks, eSIM/SIM & roaming counters, AREX trains, limousine bus gates, taxi stands, 24h convenience stores and tax-refund counters**.
  - Every spot has a 1-tap **Open in NAVER Map** link (free: `https://map.naver.com/p/search/…?c=…`; Android also tries `nmap://` first and falls back to web).
- **📍 Nearby Essentials (GPS, $0)** — one-tap NAVER Map searches centred on your exact coordinates, laid out as **compact 2-column tiles** (3 columns from 560 px, 4 from 1000 px): icon, English title, one-line hint and the Korean word you will see on the sign (화장실 · 약국 · 응급실 · 외국인 진료 · 편의점 · 물품보관함 · ATM · 환전 · 카페). Tiles share one height per row, nothing stretches into a wide bar, and a tap opens NAVER Map:
  🚻 Public restrooms (`공중화장실 개방화장실`) · 💊 Pharmacy (`약국`) · 🏥 Hospital / ER (`병원 응급실`) · 🩺 English-friendly clinic (`외국인 진료 병원`) · 🏪 24h convenience store (`편의점`) · 🧳 Luggage locker (`물품보관함`) · 🏧 Global ATM / exchange (`글로벌 ATM 환전소`) · ☕ Cafe (`카페`)
  - **🍽️ Nearby restaurants** (`맛집` — star ratings, reviews and menu photos on NAVER Map) + a **CatchTable** link for rated/waitlisted spots.
  - Quick Korean card: **실례지만 화장실이 어디예요?** (fullscreen + Korean voice).
  - Location-denied fallback: buttons still open NAVER Map without the centre parameter.
- **🍲 Korean Food Fair Price Guide** — Kimchi Jjigae ₩9–11k · Samgyeopsal ₩15–19k/portion · Korean Fried Chicken ₩20–24k · Bibimbap ₩10–13k · Street Tteokbokki ₩4–6k · Americano ₩2–5k.
- **🚨 Emergency & help numbers — country directory, GPS auto-switch (v1.1.15, English · 한국어 · 日本語 · 中文)** — the section now shows the **right emergency number for the country you are in**, with **South Korea as the default** (112 Police, 119 Fire & Ambulance, 1330 Korea Travel Hotline, 1339 Medical advice (KDCA), 1345 Immigration, 120 Dasan Call Center — all tappable `tel:` links).
  - **120 Dasan Call Center copy (`v1.1.18`)** — the card now says what the line is actually good for: *“Seoul 24/7 info: directions, transit, lost & found, and complaints. Press 9 for foreign languages.”* with the meta line *“Within Seoul 120 · outside Seoul 02-120 · local call rate”*, so travellers read it as a 24-hour info and lost-and-found hotline rather than a complaints desk. Translated in all four languages.
  - **📍 Auto-detect my country** runs on `navigator.geolocation` (only on tap) and matches the position against **lat/lon bounding boxes compiled into `app.js` (`GEO_BOXES`) — no geocoding API, no key, no network**, so it works offline and costs nothing. The existing **“Use my location”** button in Airport Mode and Nearby Essentials runs the same match.
  - **Country dropdown right beside it** — 9 destinations: 🇰🇷 South Korea · 🇯🇵 Japan · 🇺🇸🇨🇦 USA & Canada · 🇬🇧 United Kingdom · 🇪🇺 Europe (EU) · 🇨🇳 China · 🇹🇼 Taiwan · 🇹🇭 Thailand · 🇦🇺 Australia. The status line always says which country is showing — *“Detected by GPS: 🇯🇵 Japan — tap to change if you’re near a border.”* — so a border or GPS miss is one tap from fixed. The choice is saved in `localStorage` (`kpass.country.v1`).
  - Numbers per country: Japan 110 / 119 / JNTO 050-3816-2787 (`tel:+815038162787`) · USA & Canada 911 · UK 999 + NHS 111 · EU 112 · China 110 / 120 / 119 · Taiwan 110 / 119 · Thailand 191 / 1669 / 1155 · Australia 000 / 112. Every card is a `tel:` link; matching happens on the device and nothing about the position leaves it.
- **🚓 Police & lost items (`v1.1.16`)** — under Emergency & help numbers: quick cards **🚓 Please call the police**, **🏢 Take me to the nearest police station**, **🛂 I lost my passport** and **👛 I lost my wallet** (tap to show big with speech), a red **Call 112 now (police)** button that switches to the active country's police number, and the `Card language: … (auto)` chip. The cards follow the same country-aware local language + voice as the medical/pharmacy cards (Japanese, English, Simplified/Traditional Chinese, Thai + English subtitle; Korean inside Korea).
- **🏥 Hospital, clinic & costs** — quick card **“안녕하세요, 몸이 아파서 진료 받으러 왔습니다. 여권과 여행자 보험이 있습니다.”** (fullscreen + voice; outside Korea it switches to the local language with a red call button for the local emergency number), plus a **Call 119 now (ambulance / fire)** button in the quick-card row that follows the active country (119 / 911 / 999 / 112 / 120 / 1669 / 000), 119 / 1330 / 1339 English medical-help info, and the **Korea Medical Cost Guide (tourists, without NHIS)**:
  - Local clinic walk-in: ₩20,000–50,000 (≈ $15–$38) · Pharmacy prescription: ₩5,000–20,000 (≈ $4–$15) · University hospital ER: ₩150,000–400,000+ (≈ $110–$300+)
  - Travel-insurance tip: ask for `진료비 영수증` (receipt) + `진료비 세부내역서` (itemized statement). Ranges are ballpark only.
- **🚇 Climate Card vs T-money** — 2026 prices, coverage and exclusions, where to buy/charge, break-even rule.
- **🧾 No tipping · “Tax Free” refund in 4 steps** — ₩15,000 minimum, instant-refund limits (under ₩1,000,000 per purchase / up to ₩5,000,000), airport desks & 24h kiosks.

### 5. Travel Snap — polaroid photo corner
- **📐 Intro pill line-aligned + share chip centred above “Korean Action Cards” (`v1.1.32`, #7651 “앱버전 인트로 위로 살짝 올려서 줄 마추고  공유 는 한국어액션카드 위에 가운데로 정열”)** — the two-line intro toggle `.intro-toggle` (#btnToggleHero) is lifted **2 px** optically (`position: relative; top: -2px`) so its pill outline is centred on the **Korean Action Cards** eyebrow ink instead of hanging ~2 px low; the label gets 2 px back as extra top padding (pt − pb = 4 px) so the words stay on the eyebrow's text line and only the pill outline rises. The eyebrow is padded 4 px on top and pulled back with `margin-top: -4px` (text stays put, its element box centre lands on the ink), so the eyebrow box centre and the toggle box centre agree to **≤ 0.05 px** with the intro open or collapsed at 390 / 320 / 1280 px (brief limit 1.5 px). `.hero-share-top` is explicitly `width: 100%` flex-centred: the 📤 `#btnHeroShare` chip stays **centred above the eyebrow row** (centre offset **0.0 px**), 7.4 px above the eyebrow ink and 11 px below the header bar. No layout reflow: hero height and chip rect unchanged from v1.1.31.
- **📤 One compact share chip, tucked right above the heading (`v1.1.31`, #7552 “공유하기 살짝 줄이고 한국어 액션카드 위로 올리라니까”)** — the big blue `📤 K-FreePass 공유하기` pill inside the intro copy is gone, so the Cards tab has a single share button: the compact chip centred above the **Korean Action Cards** row (the footer link, the header share icon from 480 px and the Survival share card stay). The chip shrinks a step — **27 px tall** (was 30), **11 px** label (11.5 px on desktop, was 12/12.5), 12 px 📤, tighter side padding — and sits **tight right above the heading**: the panel starts 6 px higher (11 px below the top bar) and the row under the chip pulls up 6 px, cutting the chip-to-heading gap from 18.4 px to **7.4 px** at 390 px. The transparent `::after` pad now gives a true **44 px** tall tap target. Heading emphasis and the two-line intro pill on the same line are unchanged.
- **🔵 Bigger, bolder “Korean Action Cards” heading (`v1.1.30`, #7500 “한국어 액션카드 글씨 강조”)** — the Cards-tab eyebrow grows from the 11.5 px tag to **15 px on phones (≤ 400 px) · 16 px up to 767 px · 17 px on desktop**, `font-weight: 800`, brand blue (contrast ≈ 6.5:1 on the light page and ≈ 8:1 in dark), so “KOREAN ACTION CARDS / 한국어 액션 카드 / 韓国語アクションカード / 韩语行动卡片” is the first thing the eye lands on. It stays on one line beside the two-line toggle at 320 / 390 / 1280 px in all four languages with a clear gap (≥ 14 px at 320 px EN, the longest label, even with the intro collapsed).
- **💊 Chubby two-line intro toggle (`v1.1.30`, #7487 “알약형 인데 2줄 먹는 거로”)** — the intro toggle is now an **18 px-radius rounded pill** whose label wraps onto **two short lines**: `▾ Show / intro` · `▾ 안내 / 보기` · `▾ 案内を / 見る` · `▾ 展开 / 简介` (and in the open state `▴ Hide / intro` · `▴ 안내 / 접기` · `▴ 案内を / 閉じる` · `▴ 收起 / 简介`). It is 44 px tall and only 55–69 px wide on phones (was 90–105 px), so the “Korean Action Cards” row has far more air at 320 px and 390 px; the arrow is on the left of the two lines and turns up/down with the state.
- **📤 Share chip above “Korean Action Cards” that names the app (`v1.1.29`, #7340 “공유는 앱이름으로 공유하기로 바꾸고 한국어 액션카드 위 중앙으로”)** — the compact chip reads **`📤 Share K-FreePass`** (KO `📤 K-FreePass 공유하기`, JA `📤 K-FreePassを共有`, ZH `📤 分享 K-FreePass`) and sits **centred** above the **Korean Action Cards** row instead of hanging on the right edge. 27 px visual height (`v1.1.31`) with a 44 px tap pad via `::after`. It runs the same share action as **Share…**: `navigator.share` when the browser offers it (localized title, text and the live URL), otherwise the live URL is copied to the clipboard with the translated toast; a rejected share falls back to copy + toast and a dismissed sheet stays silent. Reconfirmed in `v1.1.30` (#7475): the chip stays centred (offset ≤ 0.1 px) directly above the eyebrow row at 320 / 390 / 1280 px in light and dark. Tightened in `v1.1.31` (#7552): 27 px chip at 11 px, centred **7.4 px** above the eyebrow with an 11 px gap below the header bar, and it is now the only share button in the Cards tab.
- **↕️ Intro toggle on the same line as the tab label (`v1.1.29`, #7340 + #7360)** — the **Korean Action Cards** eyebrow and the `▾ Show intro` / `▴ Hide intro` pill now sit on **one full-width row** (eyebrow left, pill right) that no longer shares its width with the Koko mascot, so the pill stays beside the label at **390 px and 320 px in all four languages**, intro open or collapsed — in `v1.1.28` EN and JA dropped the pill to a second line at 390 px whenever the intro was open, and EN also at 320 px even with the intro collapsed. Header spacing tightened with it (hero bottom 18 → 12 px, note/share margins 11 → 9 px).
- **📐 Phone density pass across all five tabs (`v1.1.29`, #7360 “전체적으로 화면 너무 빈곳 있으면 크기조절 및 정돈 하기”)** — only air was removed, no control lost its 44 px tap target: page frame (`.wrap` 18/36 → 14/26 px, panel-head 18 → 14 px), Apps cards (12/13 → 11/12 px padding, grid 11 → 9 px), Checklist (progress 12/13 → 10/12, item 10/12 → 9/11), Airport & GPS folds (summary 13/13/12 → 11/12/10, card gap 12 → 10), Snap (board gap 14 → 11, **the two photo buttons now share the row 50/50** instead of leaving the right half empty, empty-state box 26 → 15 px padding), footer (14/22 → 10/20). Panels at 390 px: Cards 1,905 → 1,892, Apps 1,283 → 1,249, Checklist 1,114 → 1,074, Airport & GPS 2,026 → 1,956, Snap 607 → 553 px. The quick-example chips lost 1 px of side padding so “Gyeongbokgung” no longer breaks as “Gyeongbokgun / g”.
- **⌨️ Clear edges on the text field and the 🎤 mic (`v1.1.29`, #7414 “글 적는 곳과 마이크 테두리 강조”)** — the “Where to?” box and the mic beside it now read as one obvious pair: a **2 px** border in a new `--field-line` tone (#9AA0AC light ≈ 2.6:1, #6E7A90 dark ≈ 3.4:1 against the field's own fill, was a 1.5 px 0.20-alpha hairline), the same border on the mic's white 46 × 46 button, and both stay **46 px tall** (≥ 44 px tap). Focusing the field turns the border brand-blue and adds the focus ring; the mic does the same on hover/focus. Every other `.text-input` inherits the stronger edge — the feedback message box, the optional “app or section” field and the Gemini key field.
- **🖥️ Desktop typography (`v1.1.29`, #7425 “피시 버전 글 크기 보기좋게 조절”)** — from 768 px up the same page steps one size up for a monitor while the phone layout stays exactly as it was (verified against the v1.1.28 copy at 390 px): body 15 → **16 px** (line-height 1.55), lead 14.5 → **15.5 px**, helper lines 12 → **12.5 px** with 78-character measures, example chips 11.5 → **12.5 px**, preset tiles **13 px** in **even rows of three** (the old 4/4/1 left the last preset stretched across the whole panel), buttons 12.5 → **13.5 px**, tabs **14 px** on the desktop tab pill, and the Korean card sentence `34 → clamp(30px, 3.2vw, 38px)` with romanization 14.5 px and the English line 15 px. Panel titles keep their 38 px so nothing turns top-heavy; no horizontal overflow at 768 / 1024 / 1280 px.
- **📱 Narrow-phone top bar (`v1.1.29`, #7393 “프리패스 이름이 언어 선택 이랑 겹쳐 언어선택이랑 온라인 창 살짝 줄여서 보기 좋게 넣어”)** — at 400 px and below the language switcher (`🌐 English`), the **Online** chip and the brand shrink a little instead of colliding or disappearing: top-bar padding 9/16 → 8/12 px, brand mark 38 → 32 px and name 18 → 16 px (15 px under 360 px) on one line, tool gaps 7 → 5 px, language pill 34 → 32 px tall with a 14 px globe and 11 px (10.5 px under 360 px) select, Online chip 11 → 10 px (9.5 px under 360 px) with tighter padding. Measured at **320 × 640, 360 × 800 and 390 × 844 in EN · KO · JA · ZH**: the brand name stays on one line and unclipped, the gap between the brand and the language pill is **8–87 px (never under 4 px)**, all three tools stay visible and inside the bar, and neither the bar nor the page scrolls sideways. Before this, “K-FreePass” wrapped to two lines under 360 px and was painted over by the language pill.
- **🥗 Foldable diet & allergy card (`v1.1.28`, #7195 “스냅에 알레르기 칸도 접기기능”)** — the top of the Snap tab now starts as a folded `<details class="diet-card diet-fold" id="dietCard">`: 🥗 **Diet & allergy check** title, the one-line lead and the shared **`▾ Open` / `▴ Collapse`** pill (KO `▾ 펼치기` / `▴ 접기`, JA `▾ 開く` / `▴ 閉じる`, ZH `▾ 展开` / `▴ 收起`). Tapping the row opens the 9 chips, Korean staff sentence, amber caution note and AI photo check unchanged. The Cards-tab **Go there → / 바로 가기 →** shortcut sets `open = true` before scrolling so it always lands on the opened card. Collapsed → open at 390 px: EN 105 → 1,047 px (was 1,028 open by default), KO 105 → 975, JA 105 → 1,076, ZH 105 → 959, 320 px 106 → 1,307 px, desktop 87 px.
- **🍲 Cards tab shortcut to the diet & allergy card (v1.1.24, compact one row since v1.1.25, English · 한국어 · 日本語 · 中文)** — right under the **🍲 Restaurant (식당)** preset in the Cards tab sits a highlighted banner in **one compact row**: the 🥗 icon, a short title (*“Allergy & vegetarian guide card”* / *“알레르기·채식 안내카드”*), the location hint as a second, smaller line (*“Food · menu AI check is at the top of the [📷 Snap] tab, bottom right”* / *“음식·메뉴판 AI 판독은 오른쪽 아래 [📷 스냅] 탭 맨 위에 있어요”*) and the **Go there → / 바로 가기 →** button on the right. Tapping it switches straight to the **Snap** tab and smooth-scrolls to `#dietCard` (the card flashes briefly); the banner is highlighted while the Restaurant preset is chosen. Works offline (no network call) and is translated in EN · KO · JA · ZH. `v1.1.25` (#6845 “카드칸 정리해서 빈칸 줄여서 보기좋게해”) cut the banner from 139 px to 67 px at 390 px — the button used to drop to a second row and leave a wide empty block beside it.
- **🥗 Diet & allergy check · AI photo check · Pickle invite (v1.1.23, English · 한국어 · 日本語 · 中文)** — the top of the Snap tab opens with a **diet & allergy card** that works **offline**: nine toggle chips (**Vegetarian · Vegan · No pork · No beef · Shellfish · Nuts · Dairy & egg · Gluten · No spicy**, multi-select, saved in `localStorage` `kpass.diet.v1`) build a **large Korean sentence** to show restaurant staff right away (e.g. `저는 채식합니다. 고기·생선·해산물·육수를 빼 주세요. 돼지고기(삼겹살·햄·베이컨·육수 포함)를 빼 주세요.` — vegan replaces the vegetarian line), with **🔊 Listen** and **📋 Copy Korean** buttons. Below it, **📷 AI check: food · menu · ingredient label** — since `v1.1.24` the **Pickle invite comes first**: *“🤖 Want to use it right away without an API key?”* / KO *“키 발급 없이 바로 쓰려면? AI 비서 피클(Pickle) 앱을 설치하고 음식·메뉴판 사진 한 장만 올리면 알레르기·채식 여부를 바로 판독해 줍니다.”* with the **Open Pickle ↗** button (`config.js → pickleInviteUrl`, default `https://pickle.com/` — installing the app outside the web page does not unlock anything in this page; the button simply opens the Pickle site/app). Under the *“Or check it yourself with a free Gemini API key”* divider, the visitor can still paste their own **free Gemini API key** (password field, stored only in this browser as `kpass.gemini.key.v1`, sent only to `generativelanguage.googleapis.com` when a photo is checked — no backend, $0 to the app owner), pick or take a photo of a dish, menu board or ingredient label, and get a JSON answer judged against the chosen chips: **✅ Safe / ⚠️ Caution / ⛔ Avoid**, suspect ingredients, recommended menu and a Korean order phrase (`order_ko`), together with the warning *“AI checks are for reference only — for a serious allergy, always confirm with restaurant staff in person.”* A clear help line above both routes states that the diet card and basic features work offline, but the AI photo check **needs an internet connection (Wi-Fi or mobile data) and uses data**; tapping Check while offline shows that notice without sending anything. **Realistic caution (`v1.1.26`, #7073 · #7084)** — right under the Korean staff sentence `#dietCard` now carries an amber note (4 languages) explaining that many Korean restaurants pre-make broths, use fermented seafood (jeotgal in kimchi) or share cookware, so **many places cannot or will not customise dishes for allergies or vegan diets** — “Note: Many Korean restaurants pre-make broths, use fermented seafood (jeotgal in kimchi), or share cookware, so many places cannot or will not customize dishes for allergies or vegan diets. Always check directly before ordering if you have a severe allergy.” / KO “참고: 한국 식당은 육수·김치(젓갈)·조리도구를 함께 쓰고 미리 끓여 두는 경우가 많아, 요청해도 재료 분리가 안 되거나 따로 빼 주지 않는 곳이 많습니다. 중증 알레르기는 반드시 주문 전 직접 확인하세요.” + JA/ZH equivalents.
- **📷 Take Photo** opens a **live camera viewfinder** in the page (`navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" } }, audio: false })`): the rear camera fills a `<video>` and one **📸 Capture** tap grabs the frame, with **Cancel**, Escape or a tap on the dimmed background to stop — every track is stopped on capture, cancel and page-hide, so the camera light does not stay on. When the browser has no camera API, the permission is denied, or the page runs inside a WebView, it **falls back to the phone’s own camera app** through `<input type="file" accept="image/*" capture="environment">` and says so in a toast.
- **🖼️ From Gallery** opens a normal photo picker (same input **without** `capture`) for a shot already in the gallery. $0 and offline: the camera feed, the photo and the polaroid all stay on the device — no upload, no account, no storage service.
- **Canvas compression** — the photo is redrawn at **max 720 px** on the long side as a **JPEG (quality 0.78)** data URL, so a camera photo of several megabytes becomes ~50–120 KB; up to **100 polaroids** are kept in the browser’s built-in **IndexedDB** (`kpass-db` → object store `snaps`, keyed by `id`). If IndexedDB is unavailable (some restricted WebViews) the app falls back to `localStorage` (`kpass.photos.v1`), and any polaroids saved there by v1.1.10 or earlier are migrated into IndexedDB automatically on first load.
- **Polaroid cards** — white paper frame, slight paper tilt (straightens on hover), **date + time stamp** (`2026.12.16 14:07`), the **Koko badge**, a **one-line note** saved as you type, and **Save** (`<a download>`) + **Delete** buttons. The grid is responsive and prints cleanly.
- **📤 Share — “Guess where / what in Korea?!” quiz polaroid (v1.1.14, English · 한국어 · 日本語 · 中文)** — every polaroid has a **📤 Share** button beside Save/Delete. It opens a small dialog with a live preview and a **2-pill toggle**: **📍 Where** (default: _Guess where in Korea?!_ / _여기 한국의 어디일까요?_ / _ここ韓国のどこでしょう？_ / _猜猜这是韩国哪里？_) or **❓ What** (_Guess what this is in Korea?!_ / _한국의 이게 무엇일까요?_ / _これ韓国の何でしょう？_ / _猜猜这是韩国什么？_). The card is drawn at **1080×1320** on a `<canvas>`: white polaroid paper, the photo in a rounded 968×700 frame, the bold localized headline, a `YYYY.MM.DD` date stamp, the visitor’s memo (or the localized “drop your guess in the comments! 👇” prompt when the note is empty), and the Koko badge with `K-FreePass · elfer771121-afk.github.io/kpass-korea`. It is exported as **`k-freepass-guess-where.jpg`** (JPEG 0.92). Where `navigator.canShare({ files })` is available (iOS Safari / Android Chrome) it opens `navigator.share({ files, title, text })` with the localized quiz caption (`#KoreaTravel #KFreePass` + the Pages URL); on desktop / WebViews without file sharing the JPEG is downloaded and the caption copied to the clipboard, with a localized toast. Nothing is uploaded — the share sheet and clipboard are the only exits.
- **Graceful quota handling** — when browser storage is full (or blocked in private mode) the oldest polaroid is dropped to make room, and if even one photo cannot be stored you get an honest toast instead of a silent failure. If the browser refuses to decode the file (an odd HEIC, a PDF renamed to .jpg) the app says so and keeps what you had.
- The full-size original stays in the phone gallery; the panel says so, together with the reminder that clearing browser data removes the polaroids.

### Extras
- **🔗 Share K-FreePass (v1.1.17, English · 한국어 · 日本語 · 中文)** — one polished share sheet, opened from four calm entry points: a **share icon in the header** (from 480 px up, so the 320 px top bar keeps its fit), a **compact share chip centred above the Korean Action Cards row** in the Cards hero (the big blue pill inside the intro was removed in `v1.1.31`), a **“Travelling with someone? Send them the app.”** card in Survival, and a **🔗 Share K-FreePass** link in the footer.
  - **📱 Share…** calls `navigator.share({ title, text, url })` with the *localized* title and text, so the OS sheet drops it into KakaoTalk, WhatsApp, Messages or AirDrop. Dismissing the sheet does nothing (no fake success); when sharing fails, or the browser has no Web Share API, the link is copied instead and the toast says exactly that.
  - **📋 Copy link** puts `https://elfer771121-afk.github.io/kpass-korea/` on the clipboard with a confirmation toast, and tells you to long-press the link if the clipboard is blocked.
  - **📷 Offline scannable QR** — a **v4‑Q QR (25 % recovery, 33×33 modules)** painted as **one inline SVG `<path>`** from a matrix baked into `app.js` by **`tools/make-share-qr.py`** (which also re-decodes it with OpenCV; `--check` fails if `app.js` drifts). **No QR service, no network request, no canvas**: crisp at any size and in print, always dark-on-white even in the dark theme, with the 4-module quiet zone scanners need — so a friend can scan it straight off the phone screen at the airport.
  - Escape, the backdrop and ✕ close the sheet, focus returns to the button that opened it, Tab stays inside, and `word-break: keep-all` stops Korean and Chinese lines from splitting mid-word.
- **⚡ Faster Koko intro (`v1.1.20`)** — the first-visit splash is cut in half: it now begins fading out at **1.15 s** (was 2.3 s), the fade takes **0.2 s** (was 0.4 s), the progress bar fills in **1.05 s** (was 2.1 s) and the node is removed at **1.37 s** (was 2.72 s). Tap-to-skip and `prefers-reduced-motion` behave as before.
- **🔗 Open in a language with a link (`v1.1.19`)** — `?lang=ja` (also `en`, `ko`, `zh`) in the address takes priority over the saved choice on the first load, so a shared link such as `https://elfer771121-afk.github.io/kpass-korea/?lang=ja` paints straight into the Japanese UI (header select, tabs, cards) with `<html lang="ja">` set before the first frame. It becomes the saved choice afterwards; an unknown value is ignored and the saved choice stays. Works alongside the other parameters (`?tab=survival&lang=ja`).
- **🌐 UI language switcher** — `English · 한국어 · 日本語 · 中文` in the header. Switching translates the tabs, section titles, buttons, preset and modifier pills, suggestion chips, checklist labels, helper text, the card's explanation line and the whole feedback dialog, then saves the choice in `localStorage` (`kpass.lang.v1`). The big Korean sentence (and its romanization) never changes. English is the source of truth: `i18n.js` matches each rendered English string against the dictionaries in `lang/ko.js`, `lang/ja.js`, `lang/zh.js`, so anything without a translation simply stays English, and content rendered later by `app.js` is translated as it appears. No network calls, no machine translation, no cookie — the dictionaries ship with the app and are precached for offline use.
- **💬 Feedback & Update Requests** — a modal opened from the Survival tab and the footer: category pills (`🐛 Bug / Broken Link`, `📱 App Status Changed`, `✨ Feature Request`), a “What K-FreePass can & cannot do at $0” note, and a privacy-safe submission path via `config.js → feedbackUrl` (GitHub Issues prefill or any https form) with a copyable summary fallback. See [Feedback & update requests](#feedback--update-requests-privacy-safe-0).
- **Koko** — a cute original tiger-cub travel buddy (inline SVG, tiny blue cap + passport badge) in the Action Cards hero and checklist completion message.
- **🛡️ Footer Privacy & disclaimer (v1.1.13, English · 한국어 · 日本語 · 中文)** — one clean callout under the brand line with three plain-language points: (1) **unofficial, independent guide** — not affiliated with, endorsed by or operated by South Korea’s official K-Pass transit refund program, or by NAVER, Kakao Mobility, Woowa Brothers, WAD, Orange Square, KORAIL or Coupang; (2) **reference only** — restaurant prices, medical cost ranges, pharmacy/hospital cards, fares and app statuses are estimates checked in December 2026, not medical or legal advice, and an emergency means calling 119; (3) **privacy & cookies** — GA4 sets the `_ga` cookie for aggregate visit/country counts only (no ads, no profiles), and Snap photos, checklist, cards, theme, language and terminal choice stay in the device’s browser. The strings live in the dictionaries keyed by their exact English text, so the block translates like the rest of the UI. **`v1.1.26` (#7017 “면책 안내 접어 놓고 누르면 보이게”)**: the callout is now a `<details id="footerLegal">` card — **collapsed by default** (46 px title row, a 44 px tap target with a ▾ chevron that flips when open); tapping the title row opens the same four points (EN 542 px · KO 523 · JA 579 · ZH 468 when open). Translated titles: 개인정보 및 면책 안내 / プライバシーと免責事項 / 隐私与免责声明.
- **☕ Support K-FreePass ($1)** — an optional, low-pressure tip pill at the end of the footer (English · 한국어 · 日本語 · 中文), off unless `config.js → supportUrl` is set; it opens the Gumroad tip page in a new tab and touches no third-party service before that tap. Since `v1.1.22` the same setting also adds a soft **☕ $1 coffee for Koko** note and button inside the Feedback & Update Requests card, right under the “Open feedback & update requests” button — warm and never blocking a report.
- Light / dark theme (follows the system, toggle in the header, saved locally), responsive mobile-first + desktop layout, keyboard-accessible tabs, reduced-motion support, install prompt, offline-ready status pill.

---

## File tree

```
projects/kpass-web/
├── index.html          # single page: header, 5 tab panels, fullscreen overlay, feedback modal, Koko SVG symbol
├── styles.css          # design system, light/dark themes, responsive layout
├── app.js              # dictionary (EN + JA + ZH keys), action-card engine, speech/copy/fullscreen, apps, checklist, airport, nearby, travel snap, feedback, monetization
├── config.js           # runtime config — ads OFF, feedbackUrl (GitHub Issues) by default, optional supportUrl
├── i18n.js             # UI language runtime (switcher, persistence, re-translation of rendered content)
├── lang/
│   ├── ko.js · ja.js · zh.js    # UI dictionaries, keyed by the exact English string
├── manifest.json       # PWA manifest (icons, shortcuts, standalone display)
├── sw.js               # service worker: precache + offline fallback
├── README.md
├── icons/
│   ├── icon-192.png · icon-512.png              (purpose: any)
│   ├── icon-maskable-192.png · icon-maskable-512.png
│   ├── apple-touch-icon.png (180) · favicon-64.png
│   └── icon.svg · favicon.svg                    (vector sources / favicon)
└── docs/               # preview screenshots used in this README
```

Total shell payload: **~230 KB** (HTML + CSS + JS) + icons — no external fonts, images or scripts at runtime.

---

## Run locally

Service workers, geolocation and the clipboard need a secure context — `localhost` counts as secure.

```bash
cd projects/kpass-web
python3 -m http.server 8080
# open http://localhost:8080
```

Or `npx serve projects/kpass-web` / VS Code Live Server. Everything is plain static files; there is no build step.

---

## Deploy for $0

All asset paths are relative (`./styles.css`, `./icons/…`, `manifest start_url: "./"`), so the app works at a domain root **or** in a sub-path such as `https://<user>.github.io/<repo>/`.

### GitHub Pages (free)
1. Put the contents of `projects/kpass-web/` in the branch/folder Pages serves.
   - Simplest: copy the folder to a repo as `docs/` (or repo root), then **Settings → Pages → Build and deployment → Deploy from a branch → `main` / `/docs`**.
   - Keeping the monorepo layout? Add a workflow (`.github/workflows/pages.yml`):

     ```yaml
     name: Deploy K-FreePass to Pages
     on:
       push:
         branches: [main]
       workflow_dispatch:
     permissions:
       contents: read
       pages: write
       id-token: write
     jobs:
       deploy:
         runs-on: ubuntu-latest
         environment:
           name: github-pages
         steps:
           - uses: actions/checkout@v4
           - uses: actions/configure-pages@v5
           - uses: actions/upload-pages-artifact@v3
             with:
               path: projects/kpass-web
           - uses: actions/deploy-pages@v4
     ```
2. Wait for the Pages URL (`https://<user>.github.io/<repo>/`). First load → browser menu → **Install app / Add to Home Screen**.

### Cloudflare Pages (free, unlimited bandwidth)
1. Cloudflare dashboard → **Workers & Pages → Create → Pages → Connect to Git** (or **Upload assets** and drop the `projects/kpass-web` folder — no Git needed).
2. Build command: *(leave empty)* · Build output directory: `projects/kpass-web` (or `/` when uploading directly).
3. Deploy → `https://<project>.pages.dev`.

### Vercel (free Hobby)
1. **Add New… → Project → Import** your Git repo.
2. Root Directory: `projects/kpass-web` · Framework Preset: **Other** · Build Command: *(none)* · Output Directory: *(leave default / `.`)*.
3. Deploy → `https://<project>.vercel.app`.

**Updating a deployed app:** after editing any shell file, bump `VERSION` in `sw.js` (current: `v1.1.32`) and redeploy. The new service worker precaches the shell, removes old `kpass-*` caches and takes over immediately (`skipWaiting` + `clients.claim`); the next launch shows a “new version” toast.

## Adding or changing a UI language

English is the source of truth and lives in `index.html`, `app.js` and `config.js`. Each language file is a plain object whose **keys are the exact English text** that the app renders, plus a small `KPASS_I18N_RULES` list for sentences built with a variable (for example `Driver, please take me to X.`):

```js
window.KPASS_I18N_DICT.ko = { "Taxi": "택시", "💳 Foreign card": "💳 해외 카드", ... };
window.KPASS_I18N_RULES.ko = [{ re: /^Driver, please take me to (.+)\.$/, rep: "기사님, $1까지 가주세요." }];
```

- A string that has no entry is simply left in English, so a half-finished language still works.
- Korean output of the action cards (기사님 …, 식당 …, 병원 …) is generated separately and is never translated.
- To add a language: copy `lang/ko.js` to `lang/<code>.js`, translate the values, add an `<option>` to `#langSwitch` in `index.html`, list the file in `sw.js → PRECACHE`, and add the code to `LANGS` in `i18n.js`.

---

## Monetization hooks (OFF by default — $0 until traffic grows)

The user's plan is to monetize later with ads. The app already includes **clean, non-intrusive hooks** that render **nothing** by default:

- Two hidden containers in `index.html`:
  ```html
  <!-- AD SLOT: bottom of the Apps tab. Hidden until enabled in config.js (see README → Monetization hooks). -->
  <aside class="ad-slot" data-ad-slot="apps-bottom" aria-label="Sponsored" hidden></aside>
  ...
  <aside class="ad-slot" data-ad-slot="survival-bottom" aria-label="Sponsored" hidden></aside>
  ```
- `config.js` — the single file to edit.
- `app.js → initMonetization()` — loads Google AdSense **only** when a valid publisher ID is present; renders affiliate cards only when entries are added.

### Enable Google AdSense
1. Publish the site (HTTPS) and get approved at [adsense.google.com](https://adsense.google.com) for the site's domain.
2. Create an **ads.txt** file at the **site root** (same folder as `index.html`):
   ```text
   google.com, pub-XXXXXXXXXXXXXXXX, DIRECT, f08c47fec0942fa0
   ```
   (replace `pub-…` with your publisher ID).
3. Edit `config.js`:
   ```js
   window.KPASS_CONFIG = {
     adsense: {
       client: "ca-pub-1234567890123456",
       slots: {
         "apps-bottom": "1111111111",      // ad unit ID for the bottom of the Apps tab
         "survival-bottom": "2222222222"   // ad unit ID for the bottom of the Survival tab
       }
     },
     affiliate: []
   };
   ```
4. Bump `VERSION` in `sw.js`, redeploy, and verify in an incognito window.
5. With this config the app automatically:
   - injects `<script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=…">` once,
   - fills each matching slot with `<ins class="adsbygoogle" data-ad-client data-ad-slot data-ad-format="auto" data-full-width-responsive="true">` and calls `adsbygoogle.push({})`,
   - un-hides only the configured slots.

Notes:
- Slots sit at the **bottom of the Apps and Survival tabs only** — never sticky, never interstitials, never inside the fullscreen “show to driver” mode. You can leave one slot ID empty to show an ad in only one tab.
- AdSense requires a privacy policy / cookie-consent notice where applicable (e.g. EEA/UK). Before enabling ads, add a short privacy/section link in the footer and a consent banner if you serve those regions. The default build carries **no ads**, and its only automatic third-party request is the **GA4 page-view tag** (`G-HNLZF03KKH`, cookie `_ga`, country/language aggregates — see Privacy) — update the footer privacy note and, for EEA/UK visitors, the consent banner when you turn ads on.
- AdSense also accepts a static verification snippet in `<head>` (`<script async …>` or `<meta name="google-adsense-account">`) if its site-check asks for one; the runtime loader above is sufficient for normal Auto ads/units.

### Travel affiliate / partner banners (optional, same file)
```js
affiliate: [
  {
    slot: "apps-bottom",
    label: "Partner",
    text: "Korea eSIM — data ready before you land.",
    url: "https://example.com/affiliate-link",
    cta: "View eSIM plans"
  }
]
```
Rendered as a labelled card with `rel="sponsored noopener noreferrer"` and `target="_blank"`; no HTML injection (text + URL only).

**Live partner cards (v1.1.21).** Two GetYourGuide partner links (partner ID `SSL59JP`, campaign `kpass-airport` / `kpass-transit`) are configured:

| slot | where it appears | links to |
|---|---|---|
| `airport-tools` | Airport Mode, under the terminal results | [Incheon airport transfers search](https://www.getyourguide.com/s/?q=incheon%20airport%20transfer) — the single product URL redirects a Korea-based visitor to this same search page, so the search link is the one that opens for everyone (its first result is the ICN private transfer) |
| `transit-tools` | Survival → Transit cheat sheet, under Climate Card vs T-money | [Seoul tours & attraction tickets](https://www.getyourguide.com/seoul-l197/) |
| `checklist-top` | Checklist tab, under the six items — **reserved, still empty** | an eSIM partner, once one is approved |

Disclosure: the footer carries a fourth “Privacy & disclaimer” point — *“Some partner links are affiliate links … you pay the same price.”* — in all four languages, and the privacy point was corrected from “no ads” to **“no ad networks, no profiles”** plus a sentence saying partner cookies are set only on the partner’s site after a tap. Keep the two in step: adding a partner card without that notice makes the footer untrue.

Affiliate accounts (as of 2026-12-18): GetYourGuide partner portal `SSL59JP` (8 %, PayPal, no minimum — payment details and mandatory 2FA still to be completed by the account holder). Travelpayouts (one account for eSIM/Klook/Trip.com) is registered but gated behind installing the Travelpayouts Drive script on the live site, which this build deliberately does not do.

### ☕ Support link (optional, same file)

A tip jar for the app itself, shown only when you set it:

```js
supportUrl: "https://elferspark.gumroad.com/coffee"   // empty = no support link
```

- Renders one quiet pill at the end of the footer, next to 💬 Feedback: **☕ Support K-FreePass ($1)** (footer text reads `Support K-FreePass ($1)`; translated in `lang/ko.js` · `lang/ja.js` · `lang/zh.js`).
- Since `v1.1.22` the same `supportUrl` also fills the **☕ $1 coffee for Koko** button inside the Feedback & Update Requests card in the Survival tab (id `feedbackSupportLink`, placed in a dashed warm note right below the “Open feedback & update requests” button). Its note and label are translated in all four languages (`Buy Koko a $1 coffee` → `$1 커피 후원하기` · `Kokoに$1コーヒーをおごる` · `请 Koko 喝 $1 咖啡`), and it stays hidden if `supportUrl` is empty or not `https://`.
- Only a valid `https://` URL is accepted — anything else (or an empty string) keeps the link hidden, so a broken href is never shipped.
- The link opens in a new tab with `rel="noopener noreferrer"`; nothing is loaded from the tip service until the visitor taps it, so the tip link adds no request until it is tapped (the only third-party request on load is the GA4 tag).
- Current tip page: `https://elferspark.gumroad.com/coffee` (Gumroad, “Buy Koko a $1 Coffee — Support K-FreePass”, pay-what-you-want from $1, no file delivery).
- Keep it low-pressure: it is a dashed, muted pill in the footer, never a popup, banner or interstitial, and it never appears inside the fullscreen “show this” mode.

### 🤖 Pickle invite link (optional, same file)

```js
pickleInviteUrl: "https://pickle.com/"   // swap for your personal Pickle invite link
```

- Fills the **Open Pickle ↗** button (id `dietPickleInvite`) in the Snap tab's “Want to use it right away without an API key?” box at the top of the AI check area (above the free Gemini key check since `v1.1.24`).
- Only a valid `https://` URL is shown — empty or non-https hides the button (the box text stays). Opens in a new tab with `rel="noopener noreferrer"`.
- Change this one line to swap in a personal invite or store link; no other file needs editing.

---

## Feedback & update requests (privacy-safe, $0)

The Survival tab and the footer both open the **💬 Feedback & Update Requests** dialog. It has three category pills — `🐛 Bug / Broken Link`, `📱 App Status Changed`, `✨ Feature Request` — an optional “app or section” field, a message box, and a short **“What K-FreePass can & cannot do at $0”** note (offline cards, guides and updates are supported; a live cross-app overlay on iOS, scraped live restaurant prices/menus and in-app booking/payment/logins are not). The note is shown so those already-known infeasible ideas don’t turn into duplicate requests.

Nothing is submitted automatically and no personal email or phone is exposed anywhere in the page. `config.js` has one setting:

```js
feedbackUrl: "",   // empty = copyable summary only
```

### Option A — GitHub Issues (recommended: lets Pickle triage, update and reply)

1. Create a **public** GitHub repo for K-FreePass (the same repo can host GitHub Pages — see above) and turn on **Settings → Features → Issues**.
2. Optional: create a label named `feedback` (Issues → Labels → New label) so reports are easy to find.
3. Set it in `config.js`:
   ```js
   feedbackUrl: "https://github.com/<owner>/<repo>/issues/new?labels=feedback"
   ```
   Use an Issues “new” URL (`…/issues/new`). The app keeps any query parameters you add and prefills `title` (e.g. `[K-FreePass] 🐛 Bug / Broken Link — Airport Mode`) and `body` (the full feedback summary). **The app never posts anything** — the visitor reviews the prefilled form in the new tab and presses GitHub’s own **Submit new issue** button.
4. Bump `VERSION` in `sw.js` and redeploy.

> GitHub Issues are **public**. The dialog warns visitors not to include names, emails, phone numbers, passports or booking details; edit/redact an issue if someone does.

### Option B — anonymous Google Form (or any https form)

1. Create a Google Form with one long-answer question (e.g. “Your K-FreePass feedback”), set **Settings → Responses → Collect email addresses: OFF** and **Limit to 1 response: OFF** (otherwise Google may prompt respondents to sign in), and share it as “Anyone with the link”.
2. Set it in `config.js`:
   ```js
   feedbackUrl: "https://docs.google.com/forms/d/e/<form-id>/viewform"
   ```
3. On submit, the dialog copies the summary to the clipboard and opens the form in a new tab so the visitor can paste it. No prefill entry IDs are needed and the app never touches the form’s fields.

### Fallback when `feedbackUrl` is empty (the default)

The submit button is hidden. The dialog and the `📋 Copy feedback summary` button still produce a plain-text summary in a read-only box:

```text
[K-FreePass feedback] 🐛 Bug / Broken Link — Airport Mode

App / section: Airport Mode
Message:
…

— Sent from K-FreePass (no account, no personal details included).
```

Visitors can paste it into whichever chat or channel gave them K-FreePass. No request leaves the browser.

### Letting Pickle check issues, ship updates and reply

Once `feedbackUrl` points at GitHub Issues and that repo is reachable with Pickle’s GitHub connection (`gh` in the workspace is already signed in), the issues act as a free inbox. A periodic scheduled action (for example weekly) can:

```bash
gh issue list --repo <owner>/<repo> --label feedback --state open \
  --json number,title,body,author,createdAt,labels --limit 50
```

Then triage each new issue:

- **Already known / not possible at $0** (iOS live cross-app overlay, scraped live restaurant prices or menus, in-app booking/payment/third-party logins) → comment with the short explanation from the dialog, label `not-at-0`, and close. This keeps duplicate requests out without ignoring anyone.
- **🐛 Bug / broken link** → verify the link or reproduce it, fix `app.js` / `index.html`, bump `VERSION` in `sw.js`, commit and push (GitHub Pages / the Pages workflow redeploys automatically; installed PWAs show the “new version” toast). Reply with `gh issue comment <number> --repo <owner>/<repo> --body "…"` saying what changed, then close.
- **📱 App status changed** → re-check the official app page or store listing. If confirmed, update that app card (verdict, badges, caveat, steps, links, “checked” date) and any checklist/tip text that repeats it, bump `sw.js`, push, and reply with the source link and the new status. If it can’t be confirmed, reply asking for the link/date and label `needs-verification`.
- **✨ Feature request** → if it fits a static $0 PWA (offline content, a new Korean card, a new guide section), add it and reply when shipped; otherwise explain the $0 limit and label `not-at-0` (or keep it open with `enhancement` if it is feasible but not done yet).
- Keep replies short and link the exact section or source. Never copy personal details from an issue into the app, commits or other issues — ask the reporter to edit their issue if it contains any.

Example reply for a request that isn’t possible at $0:

> Thanks for the idea! A live overlay over other apps isn’t possible for K-FreePass at $0: iOS doesn’t let a web app or another app draw over other apps. K-FreePass stays free and offline, so it links to the official app instead — see the Apps tab for the free workaround.

---

## Data, verification & disclaimers

- App statuses, prices, fares, tax-refund rules, airport facilities and emergency numbers were **checked in December 2026** against official sources and app-store listings (NAVER, Kakao Mobility/k.ride, Woowa Brothers/Baemin global FAQ, WAD/CATCHTABLE listings, WOWPASS/VisitKorea, NAVER Papago Help, KORAIL/Korail+ notices + korail.com/global, Coupang, Seoul Metropolitan Government Climate Card page, VisitKorea tax refund guide, Incheon Airport facility & tax-refund pages, Ministry of the Interior and Safety/KTO for hotlines).
- Rules change often — every app card and footer says “Checked December 2026; confirm before you rely on it.”
- The **medical cost ranges are typical ballpark figures** for visitors without NHIS, not a quote, and nothing in the app is medical advice. For emergencies, call 119.
- The **offline dictionary is intentionally finite**. Unknown English is shown in quotes with a hint to paste the Korean name from NAVER Map — the app never pretends to translate arbitrary text.
- K-FreePass is not affiliated with NAVER, Kakao Mobility, Woowa Brothers, WAD, Orange Square, KORAIL or Coupang, and is **not** the official K-Pass transit refund program or any part of the Korean government’s service — the name and the footer notice say so explicitly (`v1.1.13`).
- App names and trademarks mentioned in the app belong to their owners; the footer notice repeats that.

## Privacy

- No accounts, no ad networks and no profiling. The only analytics is a lightweight **Google Analytics 4** page-view tag (measurement ID `G-HNLZF03KKH`) that sets a cookie (`_ga`) and reports visitor counts plus country & language aggregates to the site owner; GA4 does not store IP addresses. A few partner links are affiliate links (GetYourGuide, partner ID `SSL59JP`): they are labelled *Sponsored*, open in a new tab, and set no cookie until the visitor taps them — the partner’s own site then sets its own. Offline cards, dictionary, checklist and polaroids never leave the device.
- **Footer Privacy & disclaimer (v1.1.13)** is the visitor-facing summary of the points above and is translated into all four languages; keep it in step with the README’s Privacy section when the analytics or storage behaviour changes.
- Everything else — fonts, icons and scripts — is local; the only external requests are that GA4 tag, the optional Gemini call when a visitor taps Check with their own key, and the links you tap yourself.
- Your checklist, theme choice and last airport terminal are stored only in this browser (`localStorage` keys `kpass.checklist.v1`, `kpass.theme.v1`, `kpass.airport.v1`).
- The Snap tab's **diet & allergy chips** are stored as `kpass.diet.v1` and the optional **Gemini API key** as `kpass.gemini.key.v1` — both stay in this browser. The key is sent only when the visitor taps **Check this photo**, directly to Google's Gemini API (`generativelanguage.googleapis.com`); the chosen chips and that one photo go in the same request. The chips, Korean sentence and all other cards work offline and never call that API.
- Travel Snap polaroids are kept only in this browser’s **IndexedDB** (`kpass-db` → object store `snaps`, up to 100 photos); when IndexedDB is unavailable the app falls back to `localStorage` (`kpass.photos.v1`). They are never uploaded.
- **Location** is read only when you tap “Use my location”, used on the device to centre NAVER Map links / detect the airport, and never sent to the app or anyone else.
- Outbound links (NAVER Map, app stores, CatchTable, 1330 etc.) open in a new tab only when you tap them.
- **Feedback & Update Requests** never asks for or stores a name, email or phone number. Nothing is sent until the visitor presses submit in the destination (GitHub Issues, or a form opened in a new tab); with `feedbackUrl` empty, the summary stays in the browser/clipboard only. GitHub issues are public by design.
- Speech uses the browser's built-in TTS voice (`speechSynthesis`): `ko-KR` inside Korea; outside Korea the card's local language (`ja-JP`, `en-US`/`en-GB`/`en-AU`, `zh-CN`, `zh-TW`, `th-TH` with English fallback). If no voice for that language is installed the app says so and falls back to the romanization hint / subtitle.

## Accessibility & QA

Verified in headless Chromium (Playwright) — **179 automated checks, 0 failures**, covering:

- all action-card presets (6 at the time of that run; 8 now, Restroom & Walking added), modifiers, suggestion chips, bilingual pairs and the expanded dictionary (stations, airports, hotels, dishes, items);
- Listen (1.0×) / Study slow (0.7×) speech calls, the no-Korean-voice notice, and the romanization fallback for typed Korean;
- clipboard copy, fullscreen overlay (open / close / pair / speech);
- app directory (8 apps, filters, details, link `rel`/`target`), checklist persistence across reloads + reset;
- Airport Mode (T1/T2/GMP data — 42 spots, centred NAVER Map URLs, GPS auto-detection, saved terminal), Nearby Essentials (8 categories + restaurant banner, centred URLs), geolocation-denied fallback;
- theme toggle + persistence, service-worker precache and **offline reload**, deep links (`?tab=apps`), hidden ad slots by default and the enabled AdSense/affiliate path (intercepted config);
- zero console errors, zero page errors, zero third-party requests in the default build (that run predates the GA4 tag added in v1.1.12);
- Feedback & Update Requests dialog (104 checks, 2026-12-16): category pills + live summary, default copyable fallback, clipboard copy, GitHub Issues prefill (`title`, `body`, preserved `labels`/`template`), form open + copy, invalid-URL guard, Escape/backdrop/focus restore/focus trap, no `mailto:`/`tel:`/email in the UI, modal layout at 320–1440 px — 0 failures (`docs/verification-feedback-2026-12-16.txt`, previews in `docs/preview-feedback-*.png`);
- **UI languages (144 checks, 2026-12-16)**: the four language options and their default, `<html lang>` and the document title, Korean tab labels/checklist count/placeholder, the Korean action card staying Korean, all 6 presets (kicker, every modifier pill, input label, hint, note, meaning line, chips), modifier sentences inside the translated meaning line, the pharmacy/emergency mode switch, Japanese and Chinese spot checks, byte-exact restoration when switching back to English, content translated after the switch (apps, checklist, survival, feedback modal), persistence across reload, offline reload in Korean, header fit and no horizontal overflow at 320–1440 px — 0 failures (`docs/verification-i18n-2026-12-16.txt`, previews in `docs/preview-lang-*.png`) plus a 31-check regression smoke test of the original features;
- **Travel Snap IndexedDB upgrade (53 checks, 2026-12-16, v1.1.11)**: save → reload persistence from IndexedDB (`kpass-db` → object store `snaps`, keyPath `id`), 720 px canvas JPEG (q0.78) compression, one-line memo edit saved and restored, delete persistence across reload, automatic migration of `localStorage kpass.photos.v1` (memos kept, old key cleared once committed, no duplicates after reload), `localStorage` fallback when `indexedDB` is unavailable (save / memo / delete all persist), the 100-photo cap (adding #101 drops the oldest and says so in a toast), and localized count + capacity text (`1 / 100장` · `1 / 100枚` · `1 / 100张`, “Up to 100 photos” hint) — 0 failures, zero console errors (`docs/verification-snap-idb-2026-12-16.txt`);
- **Brand rename + footer Privacy & disclaimer (83 checks, 2026-12-16, v1.1.13)**: `K-FreePass` in the document title, header brand, footer brand and `apple-mobile-web-app-title` with no stray old brand left anywhere in the rendered UI (EN/KO/JA/ZH), the three-point footer notice visible and translated in all four languages (dictionary keys verified, no English leaking into a translated notice, the official-program reference kept as the proper name), `manifest.json` `name`/`short_name`, `sw.js` `VERSION v1.1.13` and its cache name, layout at 320–1440 px (points stacked, ≥11 px text, no horizontal overflow), the dark-theme surface, and the feedback modal still branded K-FreePass — 0 failures (`docs/verification-v113-2026-12-16.txt`, screenshots in `docs/v113/`);
- no horizontal overflow at 320 / 360 / 390 / 768 / 1024 / 1440 px;
- **Country-aware Emergency / Medical / Pharmacy / Police cards (291 checks, 2026-12-16, v1.1.16)**: mocked GPS in Tokyo / Seoul / New York / Beijing / Taipei / Bangkok / London / Paris / Sydney switches the Emergency card text and `speechSynthesis` lang (`ja-JP`, `ko-KR`, `en-US`, `zh-CN`, `zh-TW`, `th-TH`, `en-GB`, `en-AU`), the `Card language: … (auto)` chip, the ambulance/emergency number (119 KR/JP/TW · 911 US · 999 GB · 112 EU · 120 CN · 1669 TH · 000 AU) and the police number (112 KR/EU · 110 JP/CN/TW · 911 US · 999 GB · 191 TH · 000 AU) on the action card, the Survival medical quick card, the new Police & lost items quick cards and the fullscreen overlay; Thai card with English subtitle and English-voice fallback; Korean default unchanged (text, chip hidden, `ko-KR`, `112`/`119`); non-medical presets stay Korean; typed/cjk inputs and suggestion chips; EN/KO/JA/ZH translated labels with `translate="no"` shielding the card text; 390/320 layout, sw.js `v1.1.16` cache, zero console errors — 0 failures (`docs/verification-v116-2026-12-16.txt`).
- **Share K-FreePass modal (138 checks, 2026-12-16, v1.1.17)**: the four entry points (header icon from 480 px, Cards hero pill, Survival card, footer link) open the sheet; ✕ / backdrop / Escape close it with focus restored and a Tab trap; the QR is screenshotted and **decoded with OpenCV back to the live URL** at 320 / 390 / desktop, in light and dark, and with the network off; 📋 Copy link writes the URL and the clipboard-blocked path shows the honest long-press fallback; `navigator.share` receives exactly `{ title, text, url }`, stays silent when the sheet is dismissed (AbortError), copies the link when sharing fails and when there is no Web Share API; EN / KO / JA / ZH strings, toasts and the share payload are translated; 320 / 480 / 768 / 1120 px layout with the top bar keeping its fit and no horizontal overflow; sw.js `v1.1.17` cache; the QR matrix is verified up to date (`tools/make-share-qr.py --check`) and no external QR service is referenced; zero console errors — 0 failures (`docs/verification-v117-2026-12-16.txt`, screenshots in `docs/v117/`).
- **`?lang=` URL language (78 checks, 2026-12-16, v1.1.19)**: a fresh browser opening `?lang=ja` / `ko` / `zh` / `en` gets that UI immediately (`#langSwitch`, `<html lang>`, hero heading and eyebrow in the exact target language), the parameter winning over a saved choice in both directions (saved ko + `?lang=ja` → ja, saved ja + `?lang=en` → en), the saved choice still honoured without the parameter, `?lang=JA` case-insensitive, an unknown `?lang=fr` ignored, `?tab=survival&lang=ja` and `?lang=ja&tab=survival` both opening the survival tab in Japanese, the choice persisted as `kpass.lang.v1`, `sw.js v1.1.19` cache, deploy copy identical to `projects/kpass-web`, zero console errors and no horizontal overflow at 390 px — 0 failures (`docs/verification-v119-2026-12-16.txt`, screenshots in `docs/v119/`).
- **⚡ Halved intro splash (48 checks, 2026-12-16, v1.1.20)**: the first-visit Koko splash is cut in half — auto-close timer 2300 → 1150 ms (measured ~1154 ms in headless Chromium), fade 0.4 → 0.2 s, node removal 420 → 220 ms (gone ~1379 ms after appearing), progress bar animation 2.1 → 1.05 s; the splash still covers the whole viewport at launch (Koko, title, “Tap anywhere to skip”), tap-anywhere skip dismisses at once, `?lang=ja` still paints Japanese before and after the splash, 390 / 320 px no horizontal overflow, sw.js `v1.1.20` cache, deploy copy identical to `projects/kpass-web`, zero console errors — 0 failures (`docs/verification-v120-2026-12-16.txt`, screenshots in `docs/v120/`).
- **GetYourGuide partner cards + affiliate disclosure (57 local + 72 live checks, 2026-12-18, v1.1.21)**: two tracked GetYourGuide links (`partner_id=SSL59JP`, `cmp=kpass-airport` / `cmp=kpass-transit`) render as one labelled *Sponsored* card under the Airport Mode terminal results and one under the Transit cheat sheet — `rel="sponsored noopener noreferrer"`, `target="_blank"`, exact href/copy/CTA, the reserved `checklist-top` slot stays hidden, no panel shows more than one card; the footer gains the affiliate-disclosure point and the privacy point now reads *“no ad networks, no profiles”* with the partner-cookie sentence; card text, CTA, *Partner* label and disclosure translated in KO / JA / ZH; 390 / 320 px layout, sw.js `v1.1.21` cache, zero console errors — 0 failures (`docs/verification-v121-2026-12-18.txt`, `docs/verification-v121-live-2026-12-18.txt`, screenshots in `docs/v121/`). Both partner URLs were opened in a real browser and kept `partner_id=SSL59JP`; the Seoul link shows the Seoul tour list and the transfer search shows Incheon transfers first.
- **Share K-FreePass chip, phone density, narrow-phone top bar, field/mic borders and desktop type (423 local checks, 2026-12-18, v1.1.29)**: #7340 “공유는 앱이름으로 공유하기로 바꾸고 한국어 액션카드 위 중앙으로” + #7360 “전체적으로 화면 너무 빈곳 있으면 크기조절 및 정돈 하기” + #7393 “프리패스 이름이 언어 선택 이랑 겹쳐 언어선택이랑 온라인 창 살짝 줄여서 보기 좋게 넣어” + #7414 “글 적는 곳과 마이크 테두리 강조” + #7425 “피시 버전 글 크기 보기좋게 조절”. The Cards header is now three stacked bands — centred `📤 Share K-FreePass` chip (KO `📤 K-FreePass 공유하기` · JA `📤 K-FreePassを共有` · ZH `📤 分享 K-FreePass`, 30 px tall + 44 px tap pad), then one full-width row holding the **Korean Action Cards** eyebrow (left) and the `▾ Show intro` / `▴ Hide intro` pill (right), then the intro copy with Koko beside it — so the pill stays on the eyebrow's line at **390 px and 320 px in all four languages, intro open or collapsed** (v1.1.28 pushed it to a second line for EN/JA at 390 px with the intro open and for EN at 320 px). Density pass on all five tabs with every 44 px target kept: page frame (`.wrap` 18/36 → 14/26 px, panel-head 18 → 14 px), Apps cards 12/13 → 11/12 px, Checklist progress/item padding, Airport & GPS fold summaries 13/13/12 → 11/12/10 px and card gap 12 → 10 px, Snap board gap 14 → 11 px with the two photo buttons sharing the row **50/50** and the empty-state box 26 → 15 px padding, footer 14/22 → 10/20 px; quick-example chips lost 1 px of side padding so “Gyeongbokgung” no longer breaks as “Gyeongbokgun / g”. Top bar at 400 px and below: language pill, Online chip and brand compacted (brand 32 px mark + 16/15 px name on one line), measured at **320 × 640, 360 × 800 and 390 × 844 in EN · KO · JA · ZH** with a **≥ 4 px (8–87 px) gap between the brand and the language pill**, every tool visible, no bar or page overflow. Panel heights at 390 px, before → after: Cards 1,900 → 1,862, Apps 1,282 → 1,248, Checklist 1,079 → 1,039, Airport & GPS 2,026 → 1,956, Snap 607 → 553; at 320 px: 2,301 → 2,263 · 1,516 → 1,482 · 1,389 → 1,344 · 2,232 → 2,162 · 654 → 590. Verified in headless Chromium at 390 × 844 and 320 × 640 in EN · KO · JA · ZH, light and dark, intro open and collapsed, plus 1280 px: exact chip label and aria-label, chip centred within 1.5 px and fully above the eyebrow row, eyebrow one line with the toggle on its centre line and a ≥ 2 px gap (no overlap), Koko below the bar, zero horizontal overflow, zero console/page errors, share payload/clipboard/toast paths, no interactive control that regressed under 38 px, the top-bar matrix at 320/360/390 px × EN · KO · JA · ZH, the 2 px field/mic border in light and dark with its focus ring, and the desktop type scale at 1280/1024/768 px with the 390 px sizes proven unchanged — **423 local checks, 0 failed** (`projects/kpass-web-screens/v129/verification-v129-2026-12-18.txt`; before/after screenshots in `projects/kpass-web-screens/v129/before|after/`, phone tabs at `v129/shots/audit-*.png`, desktop at `v129/shots/desk-1280|1024|768-*.png`) and **69 live checks, 0 failed** on GitHub Pages (`projects/kpass-web-screens/v129/verification-v129-live-2026-12-18.txt`, live screenshots `v129/live/live-*.png`; live sw.js `v1.1.29`, all ten shell files byte-identical to the local build).
- **Intro pill line-aligned with the eyebrow + share chip centred (1066 local + 783 live checks, 2026-12-18, v1.1.32)**: #7651 “앱버전 인트로 위로 살짝 올려서 줄 마추고 공유 는 한국어액션카드 위에 가운데로 정열”. The intro toggle `.intro-toggle` (#btnToggleHero) is lifted 2 px optically (`position: relative; top: -2px`) with 2 px of top padding given back (pt − pb = 4 px at every width) so its label ink stays on the eyebrow's text line while the pill outline rises; the eyebrow gets `padding: 4px 0 0; margin: -4px 0 0` so its element box centre lands on the ink. Result: eyebrow box centre = toggle box centre (≤ 0.05 px across **390 × 844 · 320 × 640 · 1280 × 900 × EN · KO · JA · ZH × light/dark × intro open/collapsed, 48 combinations**; brief limit 1.5 px) and the pill outline is centred on the eyebrow ink (pixel check 390 KO: 0.25 px after, was 1.75 px in the same pixel scan (DOM border box 2.0 px) in v1.1.31; the two-line label ink stays within 0.5 px of the eyebrow ink). `.hero-share-top` is `width: 100%` flex-centred and `#btnHeroShare` stays centred above the eyebrow row (centre offset ≤ 0.05 px, brief limit 0.5 px), 7.4 px above the eyebrow ink and 11 px below the top bar, with its 44 px tap pad intact. Hero height and chip rect are unchanged from v1.1.31 (no reflow). Zero horizontal overflow, zero console/page errors — **1066 local checks, 0 failed** (`projects/kpass-web-screens/v132/verification-v132-2026-12-18.txt`; before/after screenshots in `v132/before|after/`) and **783 live checks, 0 failed** on GitHub Pages (`projects/kpass-web-screens/v132/verification-v132-live-2026-12-18.txt`, live screenshots `v132/live/live-*.png`; live sw.js `v1.1.32`, all ten shell files byte-identical to the local build).
- **One compact share chip tucked above “Korean Action Cards” (965 local checks, 2026-12-18, v1.1.31)**: #7552 “공유하기 살짝 줄이고 한국어 액션카드 위로 올리라니까”. The big blue `📤 K-FreePass 공유하기` pill inside the hero intro copy is **removed** (`#heroBody` holds no buttons; the footer link, the header share icon from 480 px and the Survival share card stay), so the Cards tab has a single share control — the chip `#btnHeroShare` centred directly above the **Korean Action Cards** row. That chip shrinks a step: **27 px tall** (was 30), **11 px** label (11.5 px on desktop; was 12 / 12.5), 12 px 📤, tighter padding (3/9 px, 7/9 px left) and 3 px gap, same pill radius, with the transparent `::after` pad now a true **44 px** tall tap target. The Cards panel starts **6 px higher** (11 px below the top bar at 390 / 320 px, 19 px at 1280 px; was 16 / 26 px) and the row under the chip pulls up **6 px**, so the chip sits centred **7.4 px** above the eyebrow (was 18.4 px). The eyebrow (15 / 16 / 17 px, weight 800) and the two-line intro pill on the same line are unchanged. Verified in headless Chromium at **390 × 844 · 320 × 640 · 1280 × 900 × EN · KO · JA · ZH × light/dark × intro open/collapsed (48 combinations)**: one visible share button in the Cards tab, chip 27 px at 11 / 11.5 px, centre offset ≤ 0.1 px, 44 px tap pad hits 20 px above and below centre, contrast ≥ 4.5:1, eyebrow–toggle row gap ≥ 4 px with no overlap, zero horizontal overflow, zero console/page errors — **965 local checks, 0 failed** (`projects/kpass-web-screens/v131/verification-v131-2026-12-18.txt`; before/after screenshots in `v131/before|after/`) and **635 live checks, 0 failed** on GitHub Pages (`projects/kpass-web-screens/v131/verification-v131-live-2026-12-18.txt`, live screenshots `v131/live/live-*.png`; live sw.js `v1.1.31`, all ten shell files byte-identical to the local build).
- **Chubby two-line intro pill + bigger “Korean Action Cards” eyebrow (718 local + 443 live checks, 2026-12-18, v1.1.30)**: #7475 “공유는 한국어 액션카드 위로 배치 했어야하고 / 쇼 인트로 네모로 해서 해야 보기좋지” · #7487 “알약형 인데 2줄 먹는 거로” · #7500 “한국어 액션카드 글씨 강조”. `.intro-toggle` (`#btnToggleHero`) is an **18 px-radius chubby pill**, 44 px tall and only 55–69 px wide on phones (was 90–105 px), whose label wraps onto two stacked lines: EN `▾ Show / intro` · `▴ Hide / intro`, KO `▾ 안내 / 보기` · `▴ 안내 / 접기`, JA `▾ 案内を / 見る` · `▴ 案内を / 閉じる`, ZH `▾ 展开 / 简介` · `▴ 收起 / 简介`. The Cards-tab eyebrow grows from 11.5 px to **15 px (≤ 400 px) · 16 px · 17 px (≥ 768 px)**, weight 800, brand blue (≈ 6.5:1 light, ≈ 8:1 dark), still one line beside the pill. The 📤 Share K-FreePass chip stays centred (offset ≤ 0.1 px) directly above the eyebrow row. Verified in headless Chromium at **390 × 844 · 320 × 640 · 1280 × 900 × EN · KO · JA · ZH × light/dark × intro open/collapsed (48 combinations)**: exactly two stacked text lines and no clipping, 18 px radius, 44 px height, same-row alignment with a ≥ 14 px gap at 320 px EN (the longest label, collapsed), chip centred above, zero horizontal overflow, zero console/page errors — **718 local checks, 0 failed** (`projects/kpass-web-screens/v130/verification-v130-2026-12-18.txt`; before/after screenshots in `v130/before|after/`) and **443 live checks, 0 failed** on GitHub Pages (`projects/kpass-web-screens/v130/verification-v130-live-2026-12-18.txt`, live screenshots `v130/live/live-*.png`; live sw.js `v1.1.30`, all ten shell files byte-identical to the local build).
- **Foldable Snap diet card + compact Cards Share chip (245 local checks, 2026-12-18, v1.1.28)**: #7195 “스냅에 알레르기 칸도 접기기능” + #7217 · #7228 “공유 하기를 한국어 액션 카드 위로 작게”. `#dietCard` is now a `<details class="diet-card diet-fold">` folded by default (🥗 title + one-line lead + the shared `▾ Open` / `▴ Collapse` pill — KO 펼치기/접기 · JA 開く/閉じる · ZH 展开/收起) and opens on tap to the unchanged 9 chips, Korean staff sentence, caution note and AI photo check; the Cards-tab “Go there →” shortcut sets `open = true` before scrolling and switching to the Snap tab directly keeps it folded. A compact 📤 Share chip (Share · 공유 · 共有 · 分享, 30 px tall + 44 px tap pad) sits above the “Korean Action Cards” eyebrow row and runs the same share action as Share… (Web Share API or clipboard + toast). Verified in headless Chromium at 390 × 844 and 320 × 640 in EN · KO · JA · ZH, light and dark, plus 1280 px and a mocked Gemini run — zero horizontal overflow, zero console/page errors, **245 local checks, 0 failed** (`projects/kpass-web-screens/v128/verification-v128-2026-12-18.txt`; before/after screenshots in `projects/kpass-web-screens/v128/before|after/`) and **117 live checks, 0 failed** (`projects/kpass-web-screens/v128/verification-v128-live-2026-12-18.txt`, live screenshots `v128/live-*.png`; live sw.js `v1.1.28`, all nine shell files byte-identical to the local copies). Collapsed card 1,028 → 105 px at 390 px (KO 957 → 105, JA 1,057 → 105, ZH 940 → 105, 320 px 1,288 → 106, desktop 689 → 87).
- **Big labelled fold buttons — every `▾` becomes an `Open / Collapse` pill (167 local checks, 2026-12-18, v1.1.27)**: feedback #7154 “여행앱 접기 버튼 작아서 보기 힘들어”. All 28 fold controls — 10 Survival `<details class="feature feature-fold">` sections, 8 Apps cards, 8 step-by-step setup rows, the footer 🛡️ Privacy & disclaimer card and the Cards-tab intro toggle — now use one `.fold-pill` component: 1.5 px brand border on a brand-tinted fill, **76–84 × 40 px** (was a **4 × 22 px** Survival chevron and a **5 × 11 px** app chevron), a 17 px arrow that flips on open and a bold 12.5–13.5 px label that swaps **Open ↔ Collapse** (KO 펼치기 ↔ 접기 · JA 開く ↔ 閉じる · ZH 展开 ↔ 收起 — four new dictionary keys per language). The pill sits on the tag line so the long section titles keep the full card width, the whole summary row stays tappable (≥ 44 px), nested pills flip only for their own `<details>` (a setup row inside an open app card still reads “Open”), and the hero toggle now wraps under the eyebrow instead of squeezing it. Verified in headless Chromium at **390 × 844 and 320 × 640 in EN · KO · JA · ZH, light and dark**: every pill ≥ 68 × 38 px with a real border, fill and translated label, ≥ 4.5:1 label contrast, arrow transform checked on both states, keyboard Space toggling, no clipped pill text, **zero horizontal overflow and zero console/page errors** — **167 local checks, 0 failed** (`projects/kpass-web-screens/v127/verification-v127-2026-12-18.txt`; before/after screenshots in `projects/kpass-web-screens/v127/before|after/`) and **95 live checks on GitHub Pages, 0 failed** (`projects/kpass-web-screens/v127/verification-v127-live-2026-12-18.txt`, live screenshots `v127/live-*.png`; live sw.js `v1.1.27`, all nine shell files byte-identical to the local copies). Cost: each closed Survival card grows ~21 px (panel 1,755 → 2,026 px at 390 px), app cards stay 88 px except one long name that wraps.
- **All example cards tidy-up — even chip grids, tighter cards and fold-away guides (339 local checks, 2026-12-18, v1.1.26)**: feedback #6964 “다른 예시 카드들도 정리” · #6976 “어디로 가세요 나 다른 표현들” · #7017 “면책 안내 접어 놓고 누르면 보이게” · #7046 “공항 정보 탭이나 다른 곳도 스크롤 길면 접을 수 있게”. On the Cards tab all nine situation presets (Taxi · Restaurant · Delivery · Tax-Free & Shopping · Pharmacy & Emergency · Hospital & Clinic · Police & Lost · Restroom · Walking) now lay their quick-example chips (`#suggestionChips`) in an **even 3-column grid** at 390 px (2 columns under 360 px) instead of ragged wrapping rows — a short last row stretches so no empty cell is left (one leftover chip spans the row, two split it 50/50) — and their add-on phrase pills (`#modifierPills`) in an **even 2-column grid** (an odd last pill spans the row; Hospital's four pills used to sit one per line). Chips and pills keep a **44 px** tap target (were 28 / 38 px) and go back to inline flex from 560 px. The “Where to?” input card, the Korean output card (`.action-card` — padding 20/18 → 16/14, kicker · bilingual pair · romanization · English line · buttons · study tip tightened) and the helper blocks are tighter: the nine output cards total **6,477 → 5,913 px (−8.7 %)** and the nine-preset Cards panel total is shorter. Apps, Checklist and Survival cards got the same density as `#dietShortcut` / `#dietCard` (panel heights, footer excluded): the density pass alone took Apps 4,212 → 3,648 px (−13.4 %), Checklist 1,315 → 1,079 px (−17.9 %; “2 min” tag stays on the title line; from 375 px the Guide button — 44 px tall — sits at the card's right edge instead of a half-empty row) and Survival 11,048 → 9,770 px (−11.6 %; terminal picker in 2 even columns with the odd third spanning the row, CatchTable links side by side). **Fold-away guides (#7046):** the ten Survival sections are now `<details class="feature feature-fold">` cards — only **✈️ Airport Mode** starts open, the other nine (Nearby Essentials, Food price guide, Emergency numbers, Police & lost items, Hospital & clinic, Transit, Tipping & tax refunds, Share, Feedback) show a compact tag + title row with a ▾ chevron (91–115 px) and open on tap: **Survival panel 9,770 → 1,755 px (−82 %)**; and each of the eight **Apps** cards is a `<details class="app-card app-fold">` with icon · name · Korean + category · one-line verdict visible and badges, caveat, step-by-step setup, links and checked note opening on tap (114 px closed each; **app grid 3,369 → 986 px, Apps panel 3,648 → 1,265 px**); the Checklist “Guide →” jump now opens the target app card too. **Snap diet card (#7073 · #7084):** an amber caution note (`#dietNote`) under the Korean staff sentence warns — in EN · KO · JA · ZH — that many Korean restaurants pre-make broths, use fermented seafood (jeotgal in kimchi) or share cookware, so many places cannot or will not customise dishes for allergies or vegan diets (EN card 920 → 1,028 px, KO 957, JA 1,057, ZH 940). **Footer 🛡️ Privacy & disclaimer (#7017)** is a collapsed `<details>` (46 px header, 44 px tap target with a ▾ chevron; the four points open on tap — 542 px — in all four languages: 개인정보 및 면책 안내 / プライバシーと免責事項 / 隐私与免责声明). Verified in headless Chromium at 390 × 844 and 320 × 640 in EN · KO · JA · ZH, light and dark, plus 1280 px and offline — zero horizontal overflow, zero console/page errors, **339 local checks, 0 failed** (`projects/kpass-web-screens/v126/verification-v126-2026-12-18.txt`, before/after screenshots in `projects/kpass-web-screens/v126/before|after/`).
- **Card whitespace clean-up — compact banner + 3-column chips (153 local checks, 2026-12-18, v1.1.25)**: feedback #6845 “카드칸 정리해서 빈칸 줄여서 보기좋게해”. The Cards tab banner `#dietShortcut` is now a single flex row (🥗 icon · title · smaller location hint · 44 px button on the right) — **139 → 67 px** tall at 390 px, and its padding/margin were trimmed so the “Where to?” input sits right under the preset strip. In the Snap tab the diet card got tighter padding, gaps and line-heights from the title down through the offline help line, the Pickle box, the “Or check it yourself…” divider, the Gemini key row and the disclaimer: **card 1,122 → 920 px**, **AI area 799 → 630 px** at 390 px (KO 1,038 → 865, JA 1,147 → 932, ZH 1,018 → 849, 320 px 1,347 → 1,146, desktop 711 → 630). The nine chips now sit in a **3-column grid** (2 columns with a full-width last chip under 360 px) so no ragged empty cells are left, while every chip keeps its **44 px** tap target; at ≥560 px they stay on one line. Verified in headless Chromium at 390 × 844 and 320 × 640 in EN · KO · JA · ZH, light and dark, plus 1280 px and offline — zero horizontal overflow, zero console/page errors, banner jump → Snap tab → `#dietCard` still works, mocked Gemini run still returns ⚠️ Caution (`projects/kpass-web-screens/v124/verification-v125-2026-12-18.txt`, before/after screenshots in `projects/kpass-web-screens/v124/before|after/`).
- **Cards tab → diet & allergy shortcut banner + Pickle-first AI check (v1.1.24, 2026-12-18)**: the banner `#dietShortcut` right under the preset strip on the Cards tab (KO text exact: “🥗 알레르기·채식 안내카드 & 📷 음식·메뉴판 AI 판독은 오른쪽 아래 [📷 스냅] 탭 맨 위에 있어요.” + “바로 가기 →”), translated in EN · KO · JA · ZH, 44px button, highlighted while the 🍲 Restaurant preset is active, and tapping the button switches to the Snap tab and smooth-scrolls to `#dietCard`; inside `#dietAi` the **Pickle invite box now sits above** the free Gemini key + photo check (with the offline/data notice still above both and an “Or check it yourself…” divider), all translated in 4 languages; zero console errors at 390 / 320 / 1280 px, light and dark — see `projects/kpass-web-screens/v124/verification-v124-2026-12-18.txt`.
- **Diet & allergy check + AI photo check + Pickle invite (183 local checks, 2026-12-18, v1.1.23)**: the Snap tab's 9 chips (44px tap targets, `aria-pressed`, `kpass.diet.v1`), the auto-composed Korean staff sentence (offline, `lang=ko`, `translate=no`, large text, vegan overrides vegetarian, Listen / Copy, reload persistence), the AI card (password key field kept in `kpass.gemini.key.v1`, photo picker + preview, Check disabled until a photo is chosen, no-key / no-photo statuses), a mocked Gemini 2.5 Flash success (request carries the chosen restrictions + photo; ⚠️ Caution verdict badge, summary, suspects, recommended menu, Korean order phrase, Listen / Copy) and error paths (400 / 429 / 500 / non-JSON / blocked network), the **offline notice** (chips still work, no request is sent), the offline/data-usage help text in EN · KO · JA · ZH, the Pickle invite button (`pickleInviteUrl`, new tab, `noopener noreferrer`, guards), dark theme, 390 / 320 / 1280 px layouts with no horizontal overflow, zero console / page errors — 0 failures (`projects/kpass-web-screens/v123/verification-v123-2026-12-18.txt`, screenshots in `projects/kpass-web-screens/v123/`).
- **120 Dasan Call Center copy (107 local + 57 live checks, 2026-12-16, v1.1.18)**: the 120 card now reads *“Seoul 24/7 info: directions, transit, lost & found, and complaints. Press 9 for foreign languages.”* with the meta line *“Within Seoul 120 · outside Seoul 02-120 · local call rate”*, translated in EN/KO/JA/ZH; static + rendered checks at 390/320 px for all four languages (exact heading/description/meta, `tel:120` live, no English words left in the translated card, no horizontal overflow), live language switching EN→KO→JA→ZH→EN, deploy copy identical to `projects/kpass-web`, `sw.js v1.1.18` cache, and live HTTP 200 + rendered copy on GitHub Pages — 0 failures (`docs/verification-v118-2026-12-16.txt`, `docs/verification-v118-live-2026-12-16.txt`, screenshots in `docs/v118/`).

Manual check tip: install on a phone, turn on airplane mode, then open a card — preset data, dictionary, checklist and all static content still work.
