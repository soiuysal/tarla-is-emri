# web/ — frontend rules

Static PWA served by GitHub Pages (whole `web/` folder is published, so nothing private goes here). Docs: `docs/features/05-driver-app.md`, `06-manager-app.md`, `07-location.md`, `08-offline-pwa.md`; finance: `js/finans/CLAUDE.md`.

## Conventions
- No framework, no build, no npm runtime deps. Plain HTML/CSS/JS; Leaflet from CDN.
- Driver scripts load as classic scripts in `index.html` in this order: config → oturum → depo → api → kuyruk → konum → olcum → tarla-ciz → harita → arayuz → hava-yardimci → hava-getir → hava-widget → app. Each exposes one global (`Oturum`, `Api`, `Kuyruk`, …).
- Manager-only scripts are **not** in `index.html`; `app.js` `betikYukle()` loads them on demand. Keep new manager code out of the driver bundle.
- All visible text is Turkish. Identifiers ASCII. Touch targets ≥48 px, high contrast.
- Driver writes go through `Kuyruk.ekle` (offline queue), never straight `Api.post`.
- `config.js` holds only `API_URL`. No data files in the repo (GeoJSON, field lists, tokens).

## UI principles (field app, not a landing page)
Used in the sun, on a phone, often with dirty or gloved hands. Utility beats decoration. Applies to every new or touched screen; do not restyle untouched screens unasked.
- **One design system.** Colours, radii and spacing come from the `:root` variables in `css/style.css` (status: `--kirmizi` Yapılacak, `--sari` Başladı, `--yesil` Tamamlandı). Add a variable rather than a one-off hex. Radii: 8 px controls, 10 px cards, 20 px chips/pills. Same thing looks the same everywhere (all chips alike, all primary buttons alike).
- **Touch.** Primary actions ≥48 px high; secondary ≥40 px; ≥8 px between neighbours so a thumb never hits two. Destructive actions (iptal, sil) are never next to the primary action without a confirm step.
- **Contrast and size.** Body text ≥14 px, never grey-on-grey. Status is never colour alone: always a word or icon too (colour-blind users, glare). Test with the phone brightness high.
- **Icons.** Prefer one consistent inline-SVG set over mixed emoji; until then do not add new emoji icons. Every icon-only button has an `aria-label` in Turkish.
- **Layout.** Mobile first (375 px), nothing overflows horizontally, content sits clear of the bottom bar/safe area. One main action per screen state; put the most-used thing within thumb reach (bottom).
- **Feedback.** Every tap answers within ~100 ms (pressed state, spinner or toast). Errors say what to do next in plain Turkish, never a code. Offline state is always visible and calm, not alarming.
- **Motion.** Short (≤200 ms) and only to explain a change (sheet opens, row removed). Nothing decorative, nothing that loops; respect `prefers-reduced-motion`.
- **Text.** Short, plain, everyday Turkish ("İşi başlat", not "Görevi başlatın"). Dates as "9 Ara", never ISO. Numbers with units (da, kg, lt).
- **Empty and loading states** are designed: say what is empty and what to do ("Bu tarihte iş yok. + ile ekle"); never a blank screen.
- **Manager vs driver.** Driver screens: very few choices, large, one task at a time. Manager screens may be denser (lists, filters, tables) but keep the touch rules.
- **Not for this app:** hero sections, parallax, shader/3D effects, stock photos, gradients as decoration, hover-only affordances.

## Must not break
- Driver files (`index.html`, `sw.js`, `app/arayuz/api/kuyruk/depo/harita/oturum/config/konum.js`) must never contain the words "finans" or "supabase" (`finans/test/gizlilik.test.mjs`).
- When any file in `sw.js` `ONBELLEK_DOSYALARI` changes, bump `ONBELLEK_ADI` (`tarla-is-emri-vNN`).
- Location is sent only while the page is visible and the toggle is on; only the last position is stored.

## Test & deploy
- Local preview: launch config `web-yerel` (python http.server, port 8765); mock data via `?mock=1` where supported. `node --test "test/*.test.js"` (repo root) for `olcum.js`.
- Verify in the browser (driver `?s=`, manager `?y=`) before saying a UI change is done.
- Deploy: push to `main` touching `web/**` triggers `.github/workflows/deploy-pages.yml`.
