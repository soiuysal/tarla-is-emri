# 8. Offline & PWA

**Purpose:** Fields have weak signal. The driver app must open and accept actions offline, then sync.

**Door:** `platform`

**Files:** `web/sw.js`, `web/manifest.json`, `web/js/platform/kuyruk.js` (`Kuyruk`), `web/js/platform/depo.js` (`Depo`), SW registration in `uygulama/baslat.js`.

## 8.1 Service worker (`sw.js`)
- Network-first; cache name `ONBELLEK_ADI` (`tarla-is-emri-vNN`, see `sw.js`). **Bump it whenever a precached file changes**, or phones keep old code.
- Same-origin files are fetched with `cache: 'no-cache'` (and precached with `reload`): GitHub Pages sends `max-age=600`, which for 10 min after a deploy mixed a new `index.html` with old scripts (2026-12-09: profile button missing). External files (map tiles) keep normal caching. Leaflet 1.9.4 is self-hosted in `web/vendor/leaflet/` and precached: a render-blocking stylesheet from unpkg left the page white on a slow mobile connection (2026-12-10). `test/sw.test.js`.
- `ONBELLEK_DOSYALARI` precaches driver files only (no manager or finance files).
- Skips `script.google.com` and any request with an `authorization` or `apikey` header.
- Registered at root scope: it also caches the finance page and code (no data) on the device that opens it, see 9.7. The credential and API skips are pinned by `test/sw.test.js`.

## 8.2 Local cache
- Last successful `tarlalar` and `durum` responses are stored in localStorage (`Depo`, wrapped in try/catch).
- Offline, the screen opens from this data with a banner: "Çevrimdışı — son güncelleme 10:42".
- `tarlalar` is re-downloaded only when its `surum` hash changes.

- Blank-screen guard (inline in `index.html`): if a script does not arrive, the app does not start or the login screen stays empty, it shows "Sayfa açılamadı", the reason and "Yenile" (clears the file cache, keeps stored data and the queue).

## 8.3 Outbox queue (`kuyruk.js`)
- The machine chosen for a job rides in the same queued action; the machine names are cached with `durum` (12.4).
- The driver's Makineler screen is cached (`sofor_makineler`, cleared on user switch); `saat_gir` and `bakim_kaydi_ekle` go through the queue (12.7).
- The tractor hour answer is queued as `saat_gir`; the "ask or not" flag is cached with `durum` (12.5).
- Every driver POST is first written to the localStorage queue with `istemci_islem_id` and `istemci_zamani`; the UI updates optimistically right away.
- Each entry stores the token at the time of the action and is sent with it, even if another driver has logged in since.
- Retries every 15 s and on the `online` event.
- An entry is dropped on success or a logical error. It stays on a network failure, on `sunucu_yogun` (always) and on `sunucu_hatasi` (8 attempts, then dropped with `gonderilemedi`). The driver is told on the first failed attempt only.
- Pending counter at the top: "Gönderilmeyi bekliyor: 2".
- If the server answers "already completed" (`zatenTamam`), local state is replaced with the server's and the driver is told.
- Server-side dedupe by `istemci_islem_id` makes retries safe (1.4).

## 8.4 Known gaps
- Manager writes (except undo) and location updates bypass the queue.
- Two-phone sync test (completion visible on the other phone within 30 s) not yet done.
