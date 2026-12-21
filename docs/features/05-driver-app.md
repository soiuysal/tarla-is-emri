# 5. Driver app

**Purpose:** Mobile-first PWA for 2-3 drivers (iPhone and Android): see open jobs on the map, share them, update status.

**Door:** `uygulama`, `kullanicilar` (login, settings, driver list)

**Files:** `web/index.html`, `web/js/uygulama/baslat.js` (`Uygulama`: shared state `hal`, `baslat()` branches on `Oturum.mod()`, `betikYukle`, `cikisYap`), `uygulama/sofor-ana.js` (`SoforAna`: driver screen), `isler/sofor-is-eylemleri.js` (job actions), `arayuz/bicim.js` + `arayuz/bilesenler.js` (shared), `isler/sofor-liste.js` (summary, list), `isler/filtre-secici.js` (filter pickers), `isler/sofor-kart.js` (field card, Yarım kaldı dialog), `tarlalar/mahsul-lejant.js`, `tarlalar/harita.js` (`Harita`, `HaritaTarlalarim`; globals `RENK`, `MAHSUL_LISTESI`, `mahsulSeciciHtml`), `web/css/ortak.css`, `sofor.css`, `isler.css`, `konum.css`, `kabuk.css`.

**UX rules:** touch targets ≥48 px, high contrast for sunlight, one-handed use, all visible text Turkish.

## 5.1 Shell
- Two top tabs, **Tarlalarım** and **İşler** (`#ust-sekme-bar`). The shared `#ust-bar` also holds the weather badge (see 10.2).
- Polls `durum` every `yenileme_saniye` (default 20). Does not poll while hidden; refreshes immediately when visible again.
- Driver writes go through `Kuyruk.ekle` (see 8.3).
- One row: logo, weather, location toggle, profile avatar; job counts on their own row below. Fits 320 px width.
- Location toggle shows pin + "Kapalı" / "Açık" / "İzin yok"; the full wording is its `aria-label` (`konumButonuGuncelle`, `test/ust-bar.test.js`).

## 5.2 Tarlalarım
- Leaflet map of all active fields. Shows **no** job status (called with an empty job list).
- Each field is coloured by this year's crop with a centre badge (`MAHSUL_BILGI`: Buğday 🌾 yellow, Ayçiçeği 🌻 purple, Kanola blue icon). Unknown/blank crop: thin grey outline, no badge.
- Badge is fixed 16 px, hidden below zoom 15.
- Crop legend below: badge + name + total da (e.g. "🌾 Buğday · 420,5 da"); compact by default, tap to toggle the da values.

## 5.3 İşler
- Pickers **İş türü / Ürün / Alt tür** (shared `isler/filtre-secici.js`, same behaviour as the manager, see 6.4): multi-select panels with search and counts, any-of within a picker, all-of across pickers; Ürün has the "Biri olsun / İkisi de olsun" toggle. No Tamamlayan picker (drivers see only today's completed jobs) and the product list is flat (categories are not sent to drivers).
- Summary line for the active filter: total area and completion % ("180,0 da ilaçlama · tamamlanan %40"); tap for total/done/remaining area and Yapılacak/Devam/Tamamlandı counts.
- **Harita** sub-tab: fields with jobs coloured by status: Yapılacak `#d32f2f`, Başlandı/Yarım kaldı `#f9a825`, completed today `#2e7d32`. Fields without jobs: thin grey. Several jobs on one field: most critical colour wins (Yapılacak > Başlandı/Yarım > Tamam). Field names are **not** shown permanently; tap opens the card.
- **Liste** sub-tab: open jobs first, matches the filter.

## 5.4 Field card (bottom sheet)
- Name, village, crop, area (da), distance if location is known ("1,2 km").
- Per open job: type + sub-type, planned date; inputs "Enforcer 0,28 L/da → toplam 3,5 L" (one line each in a mix); plan note; status ("Ahmet başladı 10:15", "%50 yarım kaldı — Mehmet").
- Buttons: **Başladım**, **Yarım kaldı** (25/50/75 + note), **Tamamlandı** (confirm dialog), **Geri al** for 30 min after completion.
- Jobs with planned machines show them; when more than one tractor or implement is planned a sheet asks which one first, and the card shows the choice with **Değiştir** (12.4).
- After **Tamamlandı** the app may ask the tractor's hours ("Kaydet" / "Şimdi değil"); it never blocks the job (12.5).
- **Yol tarifi** opens `yol_tarifi_url` in a new tab (Google Maps app on phones).

- Display formats (`arayuz/bicim.js`): doses are not rounded (`dozStr`, up to 3 decimals), dates read "9 Ara" (`tarihStr`), last-seen reads "5 dk / 9 sa / 2 gün önce" (`gecenSureStr`). Error messages are plain Turkish, never an error code. Tests: `test/arayuz-bicim.test.js`.

## 5.5 Extras
- **Nearest open field** button (İşler map, bottom-left): visible only when location is known; nearest field with an unfinished job matching the filter; tap pans and opens the card. In the list, nearer jobs rise within the same status group and show the distance (`konum.js`, `sofor-ana.js` `enYakinGuncelle`).
- Toast when another driver changes something: "Mehmet — Sogutdere tamamlandı" (`digerSoforDegisikliginiBildir`).
- First open per session: "Merhaba Ahmet". The location explanation (7.1) appears once per device, after the welcome.
- Offline banner and pending counter: see 8.
- Driver `durum` and `tarlalar` reads follow the same `okuma_kaynagi` routing as 08 §8.5 and fall back to Apps Script when the copy is stale or fails.

## 5.6 Login
- One shared link (`?s=sofor`) → "Kimsin?" profile picker → 4-digit code on an on-screen keypad (`sofor-giris.js`). The session is remembered on the device.
- Avatars (`SoforGiris.avatarEkle`): photo uploaded by the driver, else `web/img/soforler/<slug>.webp`, else a coloured initial.
- Profile list is cached; with no cache and no signal the screen says so and offers retry. A late response never replaces the keypad.
- "Kullanıcı değiştir" in the profile menu (`uygulama/baslat.js` `cikisYap`) deletes that driver's location, forgets location consent, cached `durum` and the greeting, then shows the picker. The same happens when the server answers `yetkisiz`.
- Queued actions keep the token of the moment they were made (8.3).
- Spec: `docs/superpowers/specs/2026-12-09-sofor-girisi-design.md`.

## 5.7 Profile menu & settings (`sofor-ayarlar.js`)
- Round photo/initial button at the top right of `#ust-bar`, drivers only: **Makineler** (12.7), **Ayarlar**, **Kullanıcı değiştir**.
- Settings is a full-screen section with ← Geri: photo (pick, or remove with confirm; cropped square and shrunk to 192 px on the phone), own phone number, change code (current + new twice).
- Saves go straight to the API, not through the queue, so a code is never stored on the phone; offline it says to check the connection. The phone field stays disabled until loaded.
- A photo added from `web/img/soforler/` cannot be removed from the app; uploading one overrides it.
- Spec: `docs/superpowers/specs/2026-12-09-sofor-ayarlar-design.md`.

## Known issues
- Helpers duplicated across files: `esc` (7×), UUID generator (4×), `bugunStr` (3×).
