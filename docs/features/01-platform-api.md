# 1. Platform & API

**Purpose:** Apps Script Web App bound to the "Tarım Operasyon" Sheet; the only backend for drivers and manager (finance excluded, see 9).

**Door:** `platform`

**Files:** `apps-script/platform/Api.gs` (router), `platform/Auth.gs`, `platform/Yardimci.gs`, `veri/Sabitler.gs`, `platform/YazmaHatti.gs` (write pipeline), `<door>/Eylem*.gs` (actions, grouped by door); client `web/js/platform/config.js` (`API_URL` only), `platform/oturum.js`, `platform/api.js`.

**Deployment:** Web App, "Execute as: Me", "Who has access: Anyone". Auth is by token, not Google login.

**Why the frontend is on GitHub Pages, not HtmlService:** HtmlService pages run inside an iframe where `navigator.geolocation` is unreliable.

## 1.1 Request flow
- Everything below describes Script Property `KAYIT_YERI` = `sheet`. In `gecis` writes answer `sunucu_yogun`; in `vt` this Web App is only a gateway to the database (15.5). Optional parameter `cift` = `deneme` selects the trial farm; any other unknown value is `yetkisiz`.
- Gateway-only actions (no Sheet twin): `listeler` (GET), `tarla_ek`, `ayar_kaydet`, `is_turu_kaydet`, `is_hizi_kaydet` (POST), all manager.
- GET: `API_URL?action=...&token=...`.
- POST: body is a JSON string sent as `Content-Type: text/plain;charset=utf-8`, which avoids the CORS preflight. Server side: `JSON.parse(e.postData.contents)`.
- Responses use `ContentService` JSON. Apps Script 302-redirects to googleusercontent; `fetch` follows it.
- HTTP status cannot be set, so every response is `{ok:true|false, hata?}`.
- Errors log `err.message` only. Never log tokens, codes or request bodies.

## 1.2 Auth & roles
- Every request needs `token`, except `sofor_profilleri` and `sofor_girisi` (they exist to obtain one; see 1.7). `platform/Auth.gs` `tokenDogrula_` checks the `Soforler` tab (`aktif = Evet`) first, then Script Property `YONETICI_TOKEN`.
- Results are cached in `CacheService` for 300 s, so a deactivated driver keeps access for up to 5 min.
- On mismatch: `{ok:false, hata:"yetkisiz"}` and no data.
- Each door has one action table `<door>Eylemleri_()` (`<door>/Eylemler.gs`): per action `roller`, `yontem` (GET/POST), `yazar` (goes through `yaziEylemi_`), `isle`, and `kimliksiz` for the two sign-in actions. `platform/Api.gs` `eylemTablosu_` merges them at request time (load order does not matter; a duplicate name throws `cift_eylem`). `istekIsle_` checks method and role before any handler runs. A new action is one entry in its door's table; a new door adds one line to `eylemTablosu_`. Unknown names, including inherited ones such as `constructor`, answer `bilinmeyen_eylem`.
- Client mode comes from the URL: `?s=` driver, `?y=` manager. `?s=` is only a mode flag, its value is never read. `oturum.js` stores the session in localStorage `tarla_oturum`; a stored manager session is not reused on a `?s=` link.
- Tokens: crypto-random, ≥24 chars (`rastgeleToken_`). Revoke with `aktif = Hayır` or a new token.

## 1.3 Action catalogue
| Action | Method | Role | Notes |
|---|---|---|---|
| `sofor_profilleri` | GET | none | Active drivers: name and photo |
| `sofor_girisi` | POST | none | `ad`, `kod` → `{ok, token}`; see 1.7 |
| `tarlalar` | GET | both | Active fields + `surum` content hash; client re-downloads only when it changes |
| `durum` | GET | both | Visible work orders, other drivers' locations, server time, settings. Manager: `tumu=1`, date range |
| `basla`, `yarim`, `tamamla`, `not_ekle` | POST | driver | See 4.3 |
| `is_makine` | POST | driver | Change the tractor / implement used on a job (12.4) |
| `saat_gir` | POST | driver | Answer to the tractor hour question (12.5) |
| `geri_al` | POST | both | See 4.4 |
| `konum` | POST | driver | See 7.3 |
| `ayarlarim` | GET | driver | Own name, phone, photo; see 1.8 |
| `ayar_telefon`, `ayar_foto`, `ayar_kod` | POST | driver | Own row only; see 1.8 |
| `sofor_listesi` | GET | manager | Active drivers: name, phone, photo, note |
| `sofor_kod_yenile` | POST | manager | `ad` → `{ok, kod}`; see 1.8 |
| `sofor_ekle` | POST | manager | `ad, telefon?, not?` → `{ok, kod}`; errors `ad_gecersiz`, `ad_kullanimda`, `telefon_gecersiz`, `not_cok_uzun` |
| `sofor_guncelle` | POST | manager | `ad` (key, not changeable), `telefon?, not?` → `{ok}`; `sofor_bulunamadi` |
| `ozet`, `gecmis` | GET | manager | See 4.8 |
| `tarla_ekle`, `tarla_guncelle`, `tarla_duzenle` | POST | manager | See 3.3 |
| `tarla_isleri` | GET | manager | Reuses `eylemDurum_` serializer |
| `is_secenekleri` | GET | manager | Options for the create/edit forms |
| `makine_fotolari` | GET | manager | `{ok, fotolar: {makine_id: foto}}`, machines with a photo only (12) |
| `is_olustur`, `is_guncelle`, `is_iptal`, `is_isaretle` | POST | manager | See 4.5 |

## 1.4 Write pipeline (`platform/YazmaHatti.gs` `yaziEylemi_`)
- The record place is checked before the lock and again under it (15.1).
- Every POST carries `istemci_islem_id` (UUID). `kayitVarMi_` is checked before and after `LockService.getScriptLock().tryLock(10000)`; a repeat returns the earlier result and writes nothing.
- Exceptions: `konum` skips dedupe; `tarla_ekle` uses `tarlaEkleOncekiSonuc_` (returns the original `tarla_id`).
- `is_olustur`, `is_guncelle`, `tarla_duzenle` reject requests without an id.
- Every POST carries `istemci_zamani` (ms, the moment the user tapped). `olayZamani_` accepts it only if ≤5 min in the future and ≤7 days old, else uses server time. `basla`/`tamamla` write this into `baslama_zamani`/`tamamlanma_zamani`.
- `Kayitlar.zaman` is server receipt time. The difference to `istemci_zamani` is the offline delay.
- Every status change appends to `Kayitlar`.
- `duzMetin_` keeps user text from being read as a formula.

## 1.5 Response whitelist
Never return a Sheet row as-is. Build each response from these fields only. `apps-script/test/duman.test.js` ("beyaz liste") compares the exact keys of the driver `tarlalar`, `durum`, `sofor_profilleri` and `ayarlarim` responses; adding a field means editing `IZINLI` there, as a deliberate privacy decision.
- **Field (tarla):** `tarla_id, ad, koy, mahsul, alan_da, merkez, yol_tarifi_url, geometri`. Built in `tarlalar/EylemTarlalar.gs` `tarlaBeyazListele_`.
- **Work order:** `is_id, tarla_id, planlanan_tarih, is_turu, kisaltma, alt_tur, alan_da, girdiler[{ad, doz, birim, toplam}], plan_notu, durum, ilerleme_yuzde, baslayanlar, baslama_zamani, tamamlayan, tamamlanma_zamani, sofor_notu, su_lt_da`. Built as an object literal in `isler/EylemDurum.gs` `eylemDurum_`.
- **Machines on jobs** (12.4): work order `planli_makineler[]` (ids), driver's own `makinem{traktor_id, ekipman_id}`, and top-level `makineler[{makine_id, ad, tur}]`; only when a listed job uses machines. Manager gets `makine_kullanimi[{sofor, traktor_id, ekipman_id}]` instead of `makinem`, and `makineler[{makine_id, ad, tur, durum}]` in `is_secenekleri`. A tractor whose hours are due (12.5) additionally carries, for drivers only, `saat_sor, son_saat, son_saat_tarihi` and `bakima_kalan_saat` when a service is near.
- **Location:** `sofor, enlem, boylam, zaman`.
- **Read source** (`durum`, every role): `okuma_kaynagi` (Ayarlar value, default `sheet`), so devices know which source to read (08 §8.5). Deliberate addition to `IZINLI.durumYaniti`; not sensitive. The Supabase copy also adds `kopya_guncel` to `durum` and `tarlalar` (and `degisiklik_no`).
- **Manager read source** (`makine_listesi`, `bakim_ozet`, `is_secenekleri`, `tarla_isleri`): each success answer adds `yonetici_okuma_kaynagi` (Ayarlar value, default `sheet`), separate from `okuma_kaynagi` (13). Never in `durum`; error answers carry only `ok, hata`.
- **Machine photos** (`makine_fotolari`, manager only): `fotolar{<makine_id>: foto}`, the same value as `foto` in `makine_listesi`; the copy holds no photos.
- **History** (`gecmis`, manager only): `is_id, zaman, sofor, eylem, onceki_durum, yeni_durum, deger` (`eylemGecmis_`).
- **Manager only**, added under `kimlik.rol === 'yonetici'`: `bitis_tarihi`, `grup_id`, `baslama_kaynagi`, `tamamlama_kaynagi`, `soforler` (active driver names, in `is_secenekleri`), `sheet_url`, `hava` (weather at completion, see 4.9; not sensitive, manager-only just because no driver screen uses it).
- **Machinery** (`makine_listesi`, `makine_detay`, `bakim_anlatim`, `bakim_resim` and the write actions, see 12): manager only; drivers get only what 12.4, 12.5 and 12.7 list (`bakim_anlatim`, `bakim_resim` and `bakim_kaydi_ekle` are open to drivers).
- **Driver machines** (`sofor_makineler`, drivers only): exact keys in 12.7; `apps-script/test/sofor-makine.test.js` is its whitelist test.
- **Login** (token-free): `profiller[{ad, foto?}]`; `token` (only the caller's own, only after a correct code). Session bridge (`oturum_koprusu`, 1.9): `erisim, yenileme, bitis_ms, ciftlik_kodu` only.
- **Own settings** (`ayarlarim`): `ad, telefon, foto` of the caller's row only.
- Never in any driver response: `ic_not`, `ada`, `parsel`, other people's phone numbers (except service contacts, 12.7) or tokens, codes, money, owner, share, tenure.

## 1.6 Deployment
- Code is managed locally with `clasp` (`apps-script/.clasp.json` is gitignored). Apps Script API must be on in the owner's user settings.
- After every backend change: `clasp push`, then update the **same** deployment (`clasp deploy -i <deploymentId>`) so `API_URL` never changes. Claude does this and explains it to the owner.
- Reads use the `BASLIKLAR` width, and a range wider than the tab throws. So every authenticated request first calls `sekmeGenislikleriniGarantile_` (`platform/Yardimci.gs`, from `istekIsle_`): it appends missing columns to any narrow tab under the script lock, and caches the check for 6 h. The cache key holds the column counts, so a new column triggers a fresh check. Headers are written by writes (`sutunBasliginiGarantile_`). Sheet edits (`onEdit`) are not guarded, but the 20 s `durum` poll widens the tab first.
- When `BASLIKLAR` gains columns, it is still good practice to run Operasyon › "Is emirlerine tarla kodu yaz" once after `clasp push` so the new headers appear right away.

## 1.7 Driver login (`kullanicilar/Soforler.gs`)
- Name + 4-digit code. `eylemSoforGirisi_` holds the script lock around lock check, comparison and attempt counter.
- 5 wrong codes lock that name for 60 s (`GIRIS_MAX_DENEME`, `GIRIS_KILIT_SANIYE`); errors: `kod_yanlis`, `kilitli` (+`kalan_saniye`), `gunluk_sinir`, `mesgul`, `eksik_parametre`.
- Daily cap: 20 wrong codes per name per Istanbul day (`GIRIS_GUNLUK_SINIR`, Script Property `giris_gun_<ad>`); then even the correct code is refused until tomorrow. A successful login does not reset it; "Renew driver code" does. Devices already logged in are unaffected.
- The code cell is plain text; older numeric cells are zero-padded on compare; an empty cell never matches.
- Resetting a code does **not** end existing sessions. Revoke with `aktif = Hayır`; the app then returns to the login screen.

## 1.8 Driver settings (`kullanicilar/SoforAyarlar.gs`)
- The row is found by the request token (`soforSatiriBul_`), never by a name or id from the client.
- Phone: digits, spaces, `+ ( ) -`, ≤20 characters, may be empty; written as plain text through `duzMetin_`.
- Photo: `data:image/jpeg;base64,…` ≤40,000 characters in `Soforler.foto`; empty removes it. Only values matching this are ever returned. Photos are public to anyone with the app link (login screen).
- Code change needs the current code and goes through the same lock and daily cap as login (1.7); it does not end sessions. New code: 4 digits.
- `Kayitlar` records only the action name and driver, never values.
- Manager: `sofor_kod_yenile` writes a new code for an active driver, clears the lock and daily count, and returns the code to the manager only (not logged). Same path as the Sheet menu (`soforKodunuYenile_`). Existing codes are never listed.
- Errors: `sofor_bulunamadi`, `telefon_gecersiz`, `foto_gecersiz`, `yeni_kod_gecersiz`, `kod_yanlis`, `kilitli`, `gunluk_sinir`.

## 1.9 Database session bridge (`kullanicilar/OturumKoprusu.gs`)
- Action `oturum_koprusu` (driver or manager, POST, not a write action): gives a signed-in device a Supabase session for the same person. Response: `{ok, erisim, yenileme, bitis_ms, ciftlik_kodu}` only; errors `oturum_kurulamadi` (any admin/token/network failure, no detail) or `kisi_pasif` (membership inactive or missing).
- Person: driver = own `Soforler.kisi_id` found by the request token (`soforSatiriBul_`); a client-sent `kisi_id` is ignored. Empty `kisi_id`: `kisiKimligiGarantile_` then one `aynaIt_(['Soforler'])` before `api.kisi_auth`. Manager = Script Property `YONETICI_KISI_ID` (random UUID, created once), registered as `Yonetici` / `yonetici`.
- Auth user: synthetic e-mail `<kisi_id>@kisi.fieldmate.invalid` (never a real mailbox), created with the admin API only when `GET admin/users/<kisi_id>` finds no user, then bound. Every call sets a fresh random 64-char password via the admin API and exchanges it at `/auth/v1/token?grant_type=password`.
- Auth user id = `kisi_id`. Each call: (1) `api.kisi_auth` membership check (driver `kisi_pasif`: one `aynaIt_(['Soforler'])`, then one more try); (2) `GET admin/users/<kisi_id>`, and if absent `POST admin/users` with `id`; a failed create ends the call with `oturum_kurulamadi` and nothing is bound; (3) only once the user exists, bind it via `kisi_auth` (skipped when already bound to that id); (4) password PUT and token exchange. Every step is repeatable, so a transient failure never locks a person out (given the explicit id is honoured; see live check).
- Password: two `Utilities.getUuid()` values, dashes removed (64 chars).
- Sheet write outside `yaziEylemi_` (deliberate exception to 1.4): `kisiKimligiGarantile_` fills empty `Soforler.kisi_id` cells, from the bridge and from the copy push (13.2). It is a system column, idempotent (only empty cells), takes the script lock itself, and writes no `Kayitlar` row.
- Never stored, returned or logged: the password, access and refresh tokens, the service key. The manager's synthetic user is not in `public.yoneticiler`; finance login stays the e-mail link.
- Deactivated driver: the token check refuses first; a race answers `kisi_pasif`.
- Live check pending at rollout (owner present, throwaway person): create user, exchange, refresh once, delete the user; confirm the `.invalid` domain is accepted and that GoTrue accepts an explicit `id` on admin create (else use `@fieldmate.local` here and in the code).

## Known issues
- Names are public, so anyone can use up a driver's daily attempts and block new logins for that day (owner renews the code to clear it). Consider longer codes before wider use.
- Dead code: `rastgeleBayt` and probably `basligaGoreIndeks_` in `platform/Yardimci.gs`.

## Design history
`docs/superpowers/specs/2026-12-09-sofor-girisi-design.md` (shared driver link + profile/PIN login, implemented 2026-12-09).
