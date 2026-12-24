# 7. Location

**Purpose:** Show where drivers are, only while the app is open and only with consent. Only the **last** location is stored; no history.

**Door:** `konum`

**Files:** `web/js/konum/konum.js` (`Konum`), UI in `konum/konum-arayuz.js` (toggle, nearest-field button, consent dialog), callers in `uygulama/sofor-ana.js`; server `konumIsle_` (`apps-script/konum/EylemKonum.gs`); tab `Konumlar`.

## 7.1 Consent & toggle
- "Konumumu paylaş" toggle, **on by default** (owner decision 2026-12-09).
- On first open a short explanation is shown first; the browser permission prompt comes after it. "Şimdi değil", turning the toggle off, or denying permission keeps it off on that device (localStorage `tarla_konum_acik = 0`).
- Explanation text (keep verbatim): "Konumun sadece bu sayfa açıkken alınır. Diğer şoförler ve yönetici son konumunu haritada görür. Konum geçmişi saklanmaz. İstediğin zaman kapatabilirsin."
- If permission is denied the app keeps working; distance and "nearest" features are hidden.

## 7.2 Sending rules (`gonderimGerekliMi`)
- While on: `watchPosition` (high accuracy) shows the driver's own dot live.
- Sent to the server every `konum_saniye` (60 s) or after moving >50 m, never more often than every 10 s.
- Only while the page is visible (`visibilitychange`). iPhone stops in background anyway; this is expected.
- Calls `Api.post` directly, not the outbox queue.

## 7.3 Storage & delete
- In `vt` mode the same rule holds in `isletme.konumlar`: one row per person, overwritten or deleted (15.2).
- `Konumlar` keeps one row per driver, overwritten. **Never** append to a history table.
- Turning the toggle off sends `konum` with `{sil:true}`; the row is cleared. If offline, the delete is retried later (`SIL_BEKLIYOR_ANAHTARI`).

- Switching driver (`Konum.cikis`) queues the delete with the leaving driver's token and clears the consent flags, so the next driver sees the explanation and chooses.

## 7.4 Display
- Other drivers' and manager views: name + "x dk önce" / "x sa önce"; grey after 15 min, hidden after 2 h (server also drops >2 h). The last position stays on the map after the driver leaves the app.
- Shown on every field map: driver Faaliyet and Tarlalarım, manager Harita and İşler. A new map must call `konumlariGuncelle`.
- The server sends `zaman` as Istanbul time without an offset; `konumDakika` (`harita.js`) adds +03:00 so the age is right on devices in other time zones.
- Location payload to clients: `sofor, enlem, boylam, zaman` only (no accuracy, no phone).

## Out of scope
Background tracking, location history, verifying "Tamamlandı" by position (v2 candidate).

## Known issues
- `sofor-ana.js` `durumuYukle` reads `yanit.konum_saniye`, but `eylemDurum_` never returns it, so `Ayarlar.konum_saniye` has no effect (client default 60 s applies).
- Haversine is implemented twice (`konum.js`, `olcum.js`).
- Not yet tested on real iPhone + Android with two drivers.
