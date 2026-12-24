# 8. Offline & PWA

**Purpose:** Fields have weak signal. The driver app must open and accept actions offline, then sync.

**Door:** `platform`

**Files:** `web/sw.js`, `web/manifest.json`, `web/js/platform/kuyruk.js` (`Kuyruk`), `web/js/platform/depo.js` (`Depo`), `web/js/platform/api.js` (read routing), `web/js/platform/veritabani.js` (`Veritabani`, read-copy client), SW registration in `uygulama/baslat.js`.

## 8.1 Service worker (`sw.js`)
- Network-first; cache name `ONBELLEK_ADI` (`tarla-is-emri-vNN`, see `sw.js`). **Bump it whenever a precached file changes**, or phones keep old code.
- Same-origin files are fetched with `cache: 'no-cache'` (and precached with `reload`): GitHub Pages sends `max-age=600`, which for 10 min after a deploy mixed a new `index.html` with old scripts (2026-12-09: profile button missing). External files (map tiles) keep normal caching. Leaflet 1.9.4 is self-hosted in `web/vendor/leaflet/` and precached: a render-blocking stylesheet from unpkg left the page white on a slow mobile connection (2026-12-10). `test/sw.test.js`.
- `ONBELLEK_DOSYALARI` precaches driver files only (no manager or finance files).
- Skips `script.google.com`, every non-GET request and any request with an `authorization` or `apikey` header (so read-copy RPCs and session refreshes are never cached).
- Registered at root scope: it also caches the finance page and code (no data) on the device that opens it, see 9.7. The credential and API skips are pinned by `test/sw.test.js`.

## 8.2 Local cache
- Last successful `tarlalar` and `durum` responses are stored in localStorage (`Depo`, wrapped in try/catch).
- Offline, the screen opens from this data with a banner: "Çevrimdışı — son güncelleme 10:42".
- `tarlalar` is re-downloaded only when its `surum` hash changes.

- Blank-screen guard (inline in `index.html`): if a script does not arrive, the app does not start or the login screen stays empty, it shows "Sayfa açılamadı", the reason and "Yenile" (clears the file cache, keeps stored data and the queue).

## 8.3 Outbox queue (`kuyruk.js`)
- In `vt` mode the queue sends to the database first and through Apps Script if that fails, with the same id (15.6). Each entry also keeps its farm (`cift`).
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

## 8.5 Reads from the copy (`api.js`, `veritabani.js`)
- In `vt` mode there is no copy: all reads come from the tables, without the freshness check and the switches below (15.4).
- Six reads can come from the Supabase copy (13): `durum`, `tarlalar` and the four manager reads (`YONETICI_OKUMALARI` in `api.js`: `makine_listesi`, `bakim_ozet`, `is_secenekleri`, `tarla_isleri`); every other read and every write stays on Apps Script. Callers do not know the source: same answer shape (only `foto` of `makine_listesi` is missing in the copy), a rejection only where Apps Script itself would reject.
- Switch: Ayarlar `okuma_kaynagi`, carried by every `durum` answer (both sources) and stored on the device (`tarla_okuma_kaynagi`, default `sheet`; unknown values ignored). `tarlalar` follows the stored value.
- Second switch, for the four manager reads only: Ayarlar `yonetici_okuma_kaynagi`, same values and rules, carried by each of the four answers (both sources), stored as `tarla_yonetici_okuma_kaynagi` (`Veritabani.kaynak('yonetici')`). Neither switch affects the other.
  - `sheet`: Apps Script only (today's path).
  - `golge`: answer from Apps Script; in the background the same read goes to the copy and `Veritabani.farkYollari` sends only differing key paths (`is_emirleri[3].durum`, ≤20, never values; ignores `sunucu_zamani`, `surum`, `kopya_guncel`, `konumlar`, and `foto` for `makine_listesi` only) to `api.golge_fark`. Background errors are swallowed.
  - `supabase`: first `api.degisiklik_no` (also carries the freshness flag: `kopya_guncel` for `durum` / `tarlalar`, `kopya_guncel_yonetici` for the manager reads; if it is not true or missing, fall back without using the cache); if the door numbers of the read (`OKUMA_KAPILARI`) match and the in-memory entry (key = action + params + Istanbul date) is <300 s old, the cached answer (a fresh copy) is returned; else the `api` function of the same name.
- Fallback to Apps Script for that call: any copy error, HTTP ≠200, `ok` not true, freshness not true (the flag above on `degisiklik_no`, `kopya_guncel` on the answer itself), no session, or a 6 s timeout. The screen never stays blank because of the copy. A logical refusal from the copy (`yetkisiz` for a driver session, `tarla_gerekli`) also falls back, so the caller sees Apps Script's own answer.
- The cache key's day comes from the phone's clock: with a wrong clock around Istanbul midnight, yesterday's manager answer can be reused for at most 5 minutes.
- Istanbul midnight: the date in the cache key drops yesterday's `bakim_ozet` / `makine_listesi`; the database then answers `kopya_guncel` false until today's maintenance rows are pushed (13.2).
- Both switches are device settings and stay on logout; the in-memory cache goes with the page reload of `Uygulama.cikisYap`.
- Params: `tumu → p_tumu` (true), `baslangic → p_baslangic`, `bitis → p_bitis`, `tarla_id → p_tarla_id`; unset ones are omitted. Istanbul date is computed in `api.js` with `Intl.DateTimeFormat` (it loads before the `Arayuz` helpers).
- Session: from `oturum_koprusu` (01 §1.9), stored in localStorage `tarla_vt_oturum` as a map keyed by a short hash of the login token (another login never reuses it; two tabs of one browser, e.g. manager and driver, keep their own; at most 3 identities, oldest dropped). Refreshed via `/auth/v1/token?grant_type=refresh_token` when <60 s remain; a failed refresh or an RPC 401 calls the bridge once per call, then falls back. After a failed bridge, or a 401 again right after a fresh session (e.g. a setup error), no bridge for 5 min (Apps Script answers meanwhile). Cleared on logout and on a new login (`Oturum.cikisYap` / `girisYap`).
- Privacy: `veritabani.js` calls only the RPCs in `RPC_ADLARI` (reads, `degisiklik_no`, `golge_fark`, and `yaz` for `vt` farms) with `Content-Profile: api`; it is the only driver file allowed the word "supabase" or `/rest/v1/`, `/auth/v1/` (`finans/test/gizlilik.test.mjs`). Tests: `test/api-yonlendirme.test.js`, `test/api-yonlendirme-yonetici.test.js`, `test/veritabani.test.js`.
- `?olc=1` labels: `<action>[vt]` (copy read; `yedek` = fell back), `<action>[golge]` (background comparison).
