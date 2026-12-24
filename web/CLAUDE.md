# web/ — frontend rules

Static PWA served by GitHub Pages (whole `web/` folder is published, so nothing private goes here). Docs: `docs/features/05-driver-app.md`, `06-manager-app.md`, `07-location.md`, `08-offline-pwa.md`; finance: `js/finans/CLAUDE.md`.

## Conventions
- No framework, no build, no npm runtime deps. Plain HTML/CSS/JS; Leaflet is self-hosted in `web/vendor/leaflet/` (no CDN for the main app shell).
- Code lives in door folders `web/js/<door>/` (`platform`, `tarlalar`, `isler`, `kullanicilar`, `konum`, `hava`, `makineler`, `arayuz`, `uygulama`; `finans` is separate). Driver scripts load as classic scripts in `index.html` in a fixed order (platform → konum → tarlalar → makineler → arayuz `bicim`/`bilesenler` → screen parts that extend `Arayuz` → hava → kullanicilar → uygulama). `Arayuz` is one global built from several files with `Object.assign`; a part reads helpers (`A.esc`) at load, so it must come after `arayuz/bicim.js`. Each exposes one global (`Oturum`, `Api`, `Kuyruk`, …). `test/paket-butunlugu.test.js` checks every script exists, is in the `sw.js` list, and that driver files only call `Arayuz`/`Uygulama` members the driver bundle defines.
- Styles: one file per door in `web/css/`; `index.html` links the driver set (`kabuk.css` last: it overrides earlier rules). Manager-only styles (`yonetici*.css`, `*-yonetici.css`) load with `Uygulama.stilYukle()`; a rule the driver also renders must stay in a linked file (`paket-butunlugu.test.js`).
- Manager-only scripts are **not** in `index.html`; `Uygulama.betikYukle()` (`uygulama/baslat.js`) loads them on demand; the manager screen itself is `uygulama/yonetici-ana.js`. Keep new manager code out of the driver bundle.
- All visible text is Turkish. Identifiers ASCII. Touch targets ≥48 px, high contrast.
- Driver writes go through `Kuyruk.ekle` (offline queue), never straight `Api.post`. Exception: settings (`sofor-ayarlar.js`), so a login code is never stored on the phone.
- `config.js` holds only `API_URL`. No data files in the repo (GeoJSON, field lists, tokens).

## UI (field app, not a landing page)
Read `docs/features/11-ui-guidelines.md` before any UI change. Do not restyle untouched screens unasked.
- Used in the sun with dirty hands: one main action per screen, touch ≥48 px, status never colour alone.
- Colours from `:root` variables; buttons `.buton-birincil` / `-ikincil` / `-tehlike`; confirm with `Arayuz.onayAc`.
- Plain Turkish, no error codes; formats via `Arayuz.tarihStr` / `dozStr` / `sayiStr`.

## Must not break
- Driver files (`index.html`, `sw.js`, everything under `web/js/` except `finans/` and the lazy manager bridges) must never contain the words "finans" or "supabase" (`finans/test/gizlilik.test.mjs`).
- When any file in `sw.js` `ONBELLEK_DOSYALARI` changes, bump `ONBELLEK_ADI` (`tarla-is-emri-vNN`).
- Location is sent only while the page is visible and the toggle is on; only the last position is stored.
- `Api` decides where a request goes (Apps Script or database, 15.6); no other file may ask `Veritabani` directly.
- Job and field lists may come from Supabase (`Veritabani`, 13): a new field the screen reads from `durum`/`tarlalar` must also exist in `api.durum`/`api.tarlalar` (see `apps-script/CLAUDE.md`).

## Test & deploy
- Local preview: launch config `web-yerel` (python http.server, port 8765); mock data via `?mock=1` where supported. `node --test "test/*.test.js"` (repo root) for `olcum.js`.
- Verify in the browser (driver `?s=`, manager `?y=`) before saying a UI change is done.
- Deploy: push to `main` touching `web/**` triggers `.github/workflows/deploy-pages.yml`.
