# 11. Frontend guidelines and playbook

**Purpose:** one place for how Fieldmate screens look, read and behave, so every new or touched screen matches. Read before any UI change.

**Door:** `arayuz`

**Files:** `web/css/tema.css` (`:root` tokens), door stylesheets `web/css/<door>.css` (driver set linked in `index.html`: `ortak`, `sofor`, `isler`, `konum`, `tarlalar`, `makineler`, `kabuk` last; manager-only `yonetici`, `tarlalar-yonetici`, `isler-yonetici` via `Uygulama.stilYukle`), `web/js/arayuz/bicim.js` (formats: `sayiStr`, `dozStr`, `tarihStr`, `esc`, `ikonHtml`, …) and `arayuz/bilesenler.js` (confirm, toast, offline banner, queue counter); screen parts live in their own door and extend the one global `Arayuz` (`Object.assign`), `web/index.html` (dialogs, bottom sheets), `test/arayuz-bicim.test.js`.

**Depends on:** 5 (driver app), 6 (manager app), 8 (PWA cache).

## 11.1 Who we design for
- A driver in the field: sun, phone, dirty or gloved hands, not a software user. The app must need no explanation.
- A manager on a phone, remote, planning and checking. Denser screens are fine; touch rules still apply.
- This is a field tool, not a landing page. Utility beats decoration.

## 11.2 Principles
- One main action per screen state, within thumb reach (bottom). Rare actions go behind a secondary button or menu.
- Driver screens: very few choices, large, one task at a time.
- Status is never colour alone: always a word or icon too.
- One colour means one thing on a screen (status and crop colours must not be mixed on one map without a legend).
- Same thing looks the same everywhere.
- Not for this app: hero sections, parallax, shader or 3D effects, stock photos, decorative gradients or animation, hover-only affordances.

## 11.3 Tokens and theme
- Every colour lives in `web/css/tema.css` (theme "Saros"). To re-skin the app edit only that file, bump `ONBELLEK_ADI`, and update `theme-color` in `index.html` and `manifest.json`.
- The door stylesheets and `hava.css` contain no hex codes (`test/tema.test.js`). Leaflet layers read the theme with `temaRengi()` (`harita.js`).
- Brand: `--marka` (primary actions, selected chips, links), `--marka-acik`, `--vurgu` (active tab underline). Header: `--ust-zemin`, `--ust-yazi`, `--logo-zemin` (the multi-colour logo is never filtered).
- Status: `--kirmizi` Yapılacak, `--sari` Başlandı / Yarım kaldı, `--yesil` Tamamlandı. Green means done only, never a primary action. Errors and destructive actions `--tehlike`.
- Text `--metin` / `--metin-ikincil`, surfaces `--zemin` / `--govde-zemin`, lines `--kenarlik`. Body text ≥14 px, never grey on grey (screens are read in sunlight).
- Chart series (finance ring): `--grafik-a`…`--grafik-f` and `--grafik-diger` in fixed order: Saros petrol blue and gold in dark and light steps, alternating; neighbours pass colour-blind separation; no green. Values below 3:1 on white need a visible label (the legend names each slice).
- Outside the theme on purpose: crop colours (`harita.js`), weather chart series (`hava.css`, `hava.js`), driver avatar colours (`sofor-giris.js`).
- Radii: 8 px controls, 10 px cards, 20 px chips.
- Overlay layers (z-index): map controls 450–470, side menu backdrop 480 and drawer 490 (`#yonetici-gorunumu` is `isolation: isolate` so Leaflet's own controls stay under it), bottom sheets 500/501, full-screen detail, driver login and driver settings 1100, manager form 1150, confirm dialog 1160/1161, toast 1200. A new overlay picks its place from this list.

## 11.4 Components
- Buttons: `.buton` + `.buton-birincil` (main), `.buton-ikincil` (cancel, neutral), `.buton-tehlike` (undo, cancel job, delete). Use these three; do not add button classes.
- Touch height: primary ≥48 px, secondary ≥40 px, ≥8 px between neighbours.
- Chips: `.cip` / `.cip.secili` for filters.
- Bottom sheet: `.alt-sayfa` with `.karti-arkaplan` for cards and short choices.
- Confirmation: `Arayuz.onayAc(message, onConfirm, onCancel)`. Never `window.confirm` (unreliable in installed PWAs). The message names the thing and the effect.
- Destructive actions are never beside the main action without a confirm step.
- Feedback: every tap answers within about 100 ms (pressed state, disabled button or toast via `Arayuz.toastGoster`).
- Icons: `web/icons/ikonlar.svg` sprite, `Arayuz.ikonHtml(name)` or `<use href="icons/ikonlar.svg#name">`. Do not add new emoji. Icon-only buttons have a Turkish `aria-label`.
- Forms: show only what is usually needed (one girdi first, add more on demand), visible labels, a computed total next to the save button.

## 11.5 Text and formats
- Plain everyday Turkish with Turkish characters. Buttons are verb + object ("İşi başlat"). Headings name things ("Yarın yapılacak 6 iş").
- Errors say what to do next, never an error code or a raw server string.
- Dates: `Arayuz.tarihStr` ("9 Ara"). Elapsed time: `Arayuz.gecenSureStr`.
- Doses: `Arayuz.dozStr`, never rounded to one decimal (safety: 0,28 L/da is not 0,3). Areas and totals: `Arayuz.sayiStr`, always with a unit (da, kg, L).
- Empty and loading states say what is empty and what to do; never a blank screen.
- Motion ≤200 ms and only to explain a change; respect `prefers-reduced-motion`.

## 11.6 Playbook: adding or changing a screen
- A screen that exists in only one mode asks `Api.kayitVt()` (15).
- Say who uses it (driver or manager) and what the one main action is.
- Driver or shared file: check hard rules 1–4 and 7 in the root `CLAUDE.md`. Manager-only code is lazy-loaded with `betikYukle()`, never added to `index.html`.
- Reuse tokens, components and format helpers above before writing new CSS.
- Pure logic (formatting, filtering) gets a test in `test/`.
- Check at 375 px: no horizontal overflow, nothing hidden under panels or the safe area, empty, offline and error states.
- The main app has no `?mock=1`: preview with a temporary fetch stub and remove it before committing. Never point test clicks at the real API.
- Precached file changed: bump `ONBELLEK_ADI` in `web/sw.js`.
- Update this file and the feature doc in the same commit.

## 11.8 Navigation shell
- `web/js/uygulama/kabuk.js` (driver-safe, precached) owns the ☰ button, the drawer, screen switching, hash routes and the back button. It contains no role text and does nothing until `Kabuk.baslat` is called (driver mode does not call it yet).
- A new section is one `Kabuk.ekranEkle({kod, baslik, ikon, grup, sira, ac(kap), kapat, geri, href, gorunur, kapKullan})` call. Manager rows live only in `yonetici-menu.js` (lazy); a section that opens a separate page uses `href`.
- `ac(kap)` may return a promise; the shell switches only after it resolves. `kap` is the section's own box inside `#kabuk-ekran`; sections with their own view (map, İşler) set `kapKullan: false`.
- `geri()` (optional) handles the back button inside a section and returns true when it moved one step up.
- Menu icons are inline `<symbol id="ik-…">` in `index.html` (rendered as `<use href="#ik-…">`).
- Drawer rules: never covers the whole screen, closes on row tap / backdrop / ✕ / back, no edge swipe (clashes with the iOS back swipe), no locked or "yakında" rows, current row bold with a left bar.

## 11.9 Map controls (manager map)
- Owner, 2026-12-12: Ölç top right (rare tool); Seç and Tarla ekle bottom right, in thumb reach, Tarla ekle lowest as the main action. Leaflet zoom top left, crop legend bottom left.
- Look: white surface, 1 px `--kenarlik` line, soft two-layer shadow, icon + word. Owner, 2026-12-12: half size, so the map stays free: 32 px tall, 13 px text, 10 px radius; the main action is `--marka` filled, 36 px tall, 14 px text. The touch area stays 48 px through an invisible `::before`; Seç sits 16 px above Tarla ekle so the two touch areas never overlap. Pressed state scales to 0.96 in 120 ms (off with reduced motion). Rules sit at the end of `yonetici.css`, scoped to `#yonetici-harita-alan`.
- The bottom stack sits 40 px above the map bottom (two-line attribution on phones) plus the safe area. The Tarla ekle menu opens above the button.
- While Ölç, Seç or Tarla çiz is open its panel takes the screen edge and all three buttons hide; they return when it closes.

## 11.10 Top bar (every page)
- Owner, 2026-12-24: the logo never moves and every page has the same blue bar. One file, `web/css/ust-cubuk.css`, holds all sizes and places; do not override them elsewhere (`test/ust-cubuk.test.js`).
- Layout: 56 px tall plus safe area, `--ust-zemin`; 48 px button at the left (☰ in the main app, ‹ on pages you go back from), 36 px white logo square at x = 56 px, page name at x = 104 px (18 px, bold, one line, ellipsis), at most one page-specific thing on the right (weather badge, season, `.uc-dugme`).
- Home shows the full logo; its picture part is sized to land on the same spot as the square.
- Users: `#ust-bar.kabuklu` (manager shell), `.ust-cubuk` with `.uc-geri` / `.uc-logo` / `.uc-baslik` / `.uc-sag` (`hava.html`, all three bars of `finans.html`), `.td-ust` (field detail and full-screen job forms; the logo is drawn with `::before`). A new page uses `.ust-cubuk`; a new full-screen form uses `.td-ust`.
- Not covered: the driver home bar (no menu button, location and profile need the room) and "← Geri" of sub-pages inside a shell screen, which sits under the bar.

## 11.7 External design skills
- `tasteskill` (anti-slop skill, installed per machine) targets marketing sites. Borrow only: one system chosen for the subject, real consistent icons, concrete copy, calm interaction, equal edges.
- Do not run its gate or apply its hero, photo, motion or effect rules here.

## Known issues
- Several parallel button classes outside the three above.
- Emoji remain for weather and crop badges; filter chips are lower than 40 px.
- App icons (home screen, logo file) are still in the old green. Finance uses theme tokens; its legacy `.dugme*` classes stay until their slices move to `.buton`.
- No built-in mock mode for the main app.
- `yonetici-faaliyet.js` still has one `window.confirm` and shows doses rounded (`sayiStr` instead of `dozStr`).
