# 1. Platform & API

**Purpose:** Apps Script Web App bound to the "Tarım Operasyon" Sheet; the only backend for drivers and manager (finance excluded, see 9).

**Files:** `apps-script/Api.gs` (router), `Auth.gs`, `Yardimci.gs`, `Sabitler.gs`, `EylemYazma.gs` (write pipeline), `Eylem*.gs` (one file per action); client `web/js/config.js` (`API_URL` only), `oturum.js`, `api.js`.

**Deployment:** Web App, "Execute as: Me", "Who has access: Anyone". Auth is by token, not Google login.

**Why the frontend is on GitHub Pages, not HtmlService:** HtmlService pages run inside an iframe where `navigator.geolocation` is unreliable.

## 1.1 Request flow
- GET: `API_URL?action=...&token=...`.
- POST: body is a JSON string sent as `Content-Type: text/plain;charset=utf-8`, which avoids the CORS preflight. Server side: `JSON.parse(e.postData.contents)`.
- Responses use `ContentService` JSON. Apps Script 302-redirects to googleusercontent; `fetch` follows it.
- HTTP status cannot be set, so every response is `{ok:true|false, hata?}`.
- Errors log `err.message` only. Never log tokens, codes or request bodies.

## 1.2 Auth & roles
- Every request needs `token`. `Auth.gs` `tokenDogrula_` checks the `Soforler` tab (`aktif = Evet`) first, then Script Property `YONETICI_TOKEN`.
- Results are cached in `CacheService` for 300 s, so a deactivated driver keeps access for up to 5 min.
- On mismatch: `{ok:false, hata:"yetkisiz"}` and no data.
- `Api.gs` `EYLEM_ROLLER` (role per action) and `EYLEM_YONTEM` (GET/POST per action) are checked in `istekIsle_` before any handler runs. A new action must be added to both.
- Client mode comes from the URL: `?s=` driver, `?y=` manager. `oturum.js` stores the token in localStorage `tarla_oturum`.
- Tokens: crypto-random, ≥24 chars (`rastgeleToken_`). Revoke with `aktif = Hayır` or a new token.

## 1.3 Action catalogue
| Action | Method | Role | Notes |
|---|---|---|---|
| `tarlalar` | GET | both | Active fields + `surum` content hash; client re-downloads only when it changes |
| `durum` | GET | both | Visible work orders, other drivers' locations, server time, settings. Manager: `tumu=1`, date range |
| `basla`, `yarim`, `tamamla`, `not_ekle` | POST | driver | See 4.3 |
| `geri_al` | POST | both | See 4.4 |
| `konum` | POST | driver | See 7.3 |
| `ozet`, `gecmis` | GET | manager | See 4.8 |
| `tarla_ekle`, `tarla_guncelle`, `tarla_duzenle` | POST | manager | See 3.3 |
| `tarla_isleri` | GET | manager | Reuses `eylemDurum_` serializer |
| `is_secenekleri` | GET | manager | Options for the create/edit forms |
| `is_olustur`, `is_guncelle`, `is_iptal` | POST | manager | See 4.5 |

## 1.4 Write pipeline (`EylemYazma.gs` `yaziEylemi_`)
- Every POST carries `istemci_islem_id` (UUID). `kayitVarMi_` is checked before and after `LockService.getScriptLock().tryLock(10000)`; a repeat returns the earlier result and writes nothing.
- Exceptions: `konum` skips dedupe; `tarla_ekle` uses `tarlaEkleOncekiSonuc_` (returns the original `tarla_id`).
- `is_olustur`, `is_guncelle`, `tarla_duzenle` reject requests without an id.
- Every POST carries `istemci_zamani` (ms, the moment the user tapped). `olayZamani_` accepts it only if ≤5 min in the future and ≤7 days old, else uses server time. `basla`/`tamamla` write this into `baslama_zamani`/`tamamlanma_zamani`.
- `Kayitlar.zaman` is server receipt time. The difference to `istemci_zamani` is the offline delay.
- Every status change appends to `Kayitlar`.
- `duzMetin_` keeps user text from being read as a formula.

## 1.5 Response whitelist
Never return a Sheet row as-is. Build each response from these fields only:
- **Field (tarla):** `tarla_id, ad, koy, mahsul, alan_da, merkez, yol_tarifi_url, geometri`. Built in `EylemTarlalar.gs` `tarlaBeyazListele_`.
- **Work order:** `is_id, tarla_id, planlanan_tarih, is_turu, kisaltma, alt_tur, alan_da, girdiler[{ad, doz, birim, toplam}], plan_notu, durum, ilerleme_yuzde, baslayanlar, baslama_zamani, tamamlayan, tamamlanma_zamani, sofor_notu`. Built as an object literal in `EylemDurum.gs` `eylemDurum_`.
- **Location:** `sofor, enlem, boylam, zaman`.
- **History** (`gecmis`, manager only): `is_id, zaman, sofor, eylem, onceki_durum, yeni_durum, deger` (`eylemGecmis_`).
- **Manager only**, added under `kimlik.rol === 'yonetici'`: `bitis_tarihi`, `grup_id`, `sheet_url`.
- Never in any driver response: `ic_not`, `ada`, `parsel`, phone numbers, tokens, codes, money, owner, share, tenure.

## 1.6 Deployment
- Code is managed locally with `clasp` (`apps-script/.clasp.json` is gitignored). Apps Script API must be on in the owner's user settings.
- After every backend change: `clasp push`, then update the **same** deployment (`clasp deploy -i <deploymentId>`) so `API_URL` never changes. Claude does this and explains it to the owner.

## Known issues
- There is no automated test that compares response keys to the whitelist. Only `duman.test.js:185,204` assert that `bitis_tarihi`/`grup_id` are absent for drivers.
- Dead code: `rastgeleBayt` and probably `basligaGoreIndeks_` in `Yardimci.gs`.

## Design history
`docs/superpowers/specs/2026-12-09-sofor-girisi-design.md` (planned: shared driver link + profile/PIN login, adds token-free `sofor_profilleri`, `sofor_girisi`).
