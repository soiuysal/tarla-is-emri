# 6. Manager app

**Purpose:** Same app opened with `?y=`. Live tracking, review, undo, bulk planning helpers. Primary planning still happens in the Sheet.

**Door:** `uygulama`

**Files:** `web/js/uygulama/yonetici-ana.js` (`YoneticiAna`, lazy-loaded by `baslat.js` for the manager only), `uygulama/yonetici-arayuz.js` (`yoneticiOzetGuncelle`, `yoneticiKartGoster`, `gecmisListesiHtml`; lazy-loaded before `yonetici-ana.js`), `tarlalar/harita.js` `HaritaYonetici`, `isler/yonetici-secim.js`, `isler/filtre-secici.js` (`FiltreSecici`: shared pure filter + picker UI, also used by the driver), `isler/yonetici-faaliyet.js` (entry `YoneticiFaaliyet`: pure filter/date helpers, `baglan()` builds shared state `B`) with panels `yonetici-faaliyet-suzgec.js` (skeleton, fetch, filters, summary, draw flow), `yonetici-faaliyet-harita.js` (map, fit, focus, Harita/Liste switch), `yonetici-faaliyet-liste.js` (rows, groups, mark, undo, cancel, events), `isler/yonetici-duzenle.js`, `tarlalar/olcum.js`, `tarlalar/tarla-detay.js`; styles `web/css/yonetici.css`, `tarlalar-yonetici.css`, `isler-yonetici.css` (lazy, `Uygulama.stilYukle`).

**Loading:** manager scripts are **not** in `index.html`. `Uygulama.betikYukle()` (`uygulama/baslat.js`) loads them on demand, starting with `yonetici-ana.js` (`tarla-veri.js` and the `tarla-detay-*.js` sections → `tarla-detay.js`; Makineler parts `yonetici-makine-*.js` → `yonetici-makineler.js`; `yonetici-secim.js`, `yonetici-duzenle.js`, the `yonetici-faaliyet-*.js` panels → `yonetici-faaliyet.js`). Keep it that way: drivers never download them.

## 6.0 Shell and menu (`kabuk.js`, `yonetici-menu.js`)
- Owner, 2026-12-11: the map is the home screen; every other section opens from a side menu (☰, top left). Spec `docs/superpowers/specs/2026-12-11-uygulama-kabugu-design.md`.
- Top bar in manager mode (`#ust-bar.kabuklu`): ☰, then on home the full logo (`#ust-logo`, class `ana-ekranda`), on other screens the logo mark (`#ust-logo-isaret`, `icons/logo-mark.svg`) + screen title (owner, 2026-12-12: no "Fieldmate" word next to the mark); weather, queue counter. Sizes and places are shared by every page (11.10). No tab bar, no top-right buttons.
- The manager map re-measures itself on every size change (`ResizeObserver` in `yoneticiBaslat`), so returning from İşler leaves no grey strip.
- Menu rows (`yonetici-menu.js`, lazy, listed in `YONETICI_KOPRULERI`): Ana ekran, Tarlalarım (3.6), İşler; "Ekip ve ekipman": Şoförler, Makineler (due-maintenance count from `bakim_ozet`, updated by the Makineler screen); "Para": Finans (`finans.html`); "Diğer": Hava tahmini (`hava.html`), Sheet'i aç (new tab, only when `sheet_url` is known). Header: the full logo (`#kabuk-menu-logo`, `icons/logo.svg`, owner 2026-12-12) + field count and total da; `Kabuk.menuBasligiAyarla` gets an empty title, so `#kabuk-menu-ust` stays hidden.
- Phone: drawer from the left, `min(80vw, 320px)`, backdrop; a row tap closes it and opens the screen. Opens only with ☰.
- Routes: `#` home, `#tarlalar`, `#isler`, `#soforler`, `#makineler`; the query (`?y=`) is kept. Reload or deep link opens home first, then the asked screen. Unknown hash → home.
- Back button order: open menu → open confirm / manager form / field detail / field card → a sub-page inside the screen (Makineler `geri()`) → previous screen. While one of those overlays is open the shell keeps one guard history entry (`Kabuk.katmanDegisti`, fed by a `MutationObserver` in `yonetici-ana.js`), so back on the map closes the card instead of leaving the app; closing by tap removes the guard after 400 ms.
- Known: if a card is still open when another screen is opened, its guard entry stays under the new screen, so one later back press changes nothing.
- Leaving the map keeps Ölç, Seç and Tarla çiz as they were; coming back continues them. Only the field card closes.
- A screen whose file fails to load shows "Ekran açılamadı. İnternet bağlantını kontrol et." and the current screen stays.
- Şoförler and Makineler render into the shell (`ac(kap)`), without their top-level "← Geri" and title; sub-pages keep their own "← Geri".

## 6.1 Tarlalarım tab (map, drivers)
- Owner, 2026-12-11: this tab shows what is planted, nothing about job status. Fields are coloured by crop with the legend (`#yonetici-lejant`); no date filter and no summary here.
- Driver locations as named dots with last-seen time: "Ahmet · 2 dk önce". Older than 15 min: grey; older than 2 h: hidden.

## 6.2 Field card, history, Sheet link
- Tapping a field shows today's jobs (Istanbul day) with "Geri al" and the full `Kayitlar` history (`gecmis`). Directions are a small round icon at the bottom right of the card (`.yol-tarifi-simge`, `#ik-yol-tarifi`; owner 2026-12-13), not a full-width button; the driver card keeps its big "Yol tarifi" button. Weather at completion is not shown on this card, only in job details (4.9).
- "Sheet'i aç" is a menu row (6.0) using `sheet_url` from the authenticated `durum` response (never hard-coded in the repo); the owner rarely uses it, so it is no longer on the map. In `vt` mode it is hidden and "Ayarlar ve listeler" appears (15.6).

## 6.3 Select mode (`yonetici-secim.js`; bulk forms in `toplu-formlar.js`, shared with Tarlalarım 3.6)
- Pick fields on the map; see total area and crop split.
- "Ürün planla" asks for a sowing date (required for the current season, whose 1st crop may also be set here); saving updates the map copy (see 3.5).
- Write the crop plan in bulk (see 3.5) or open bulk work orders for the selection (`is_olustur`). For İlaçlama the form also asks "Su (lt/da)" (see 4.5 `su_lt_da`).
- Both bulk forms end with a "Seçilen tarlalar" card that shows only the count and total dekar, no field names (owner, 2026-12-20).

## 6.4 İşler tab (`yonetici-faaliyet.js`, `yonetici-duzenle.js`, `yonetici-isaretle.js`, `arsiv-yardimci.js`)
- UI wording (owner, 2026-12-10): jobs are called "iş" / "İşler", never "faaliyet" or "görev". Code identifiers keep `faaliyet`.
- Planned, in-progress, completed and cancelled jobs (`durum?tumu=1`); jobs opened together collapse into one row (`grup_id`).
- A completed job's detail (and the field detail job list) shows "Tamamlanırken hava: …" when `hava` is present (4.9).
- A not-yet-started job can be edited one by one or as a group (date, sub-type, inputs/doses, note; "Su (lt/da)" only when every selected job is İlaçlama, blank on a group keeps each job's value) via `IsDuzenle` → `is_guncelle`, or cancelled (`is_iptal`).
- Date filter: none (default; tap the chosen chip again to clear) / Bu hafta / Bu ay / Tarih seç (a Başlangıç–Bitiş range; `tarihAraligi`, `tarihteMi`; Istanbul day). Choosing a date switches Durum to "Hepsi" (all but İptal) and shows the summary line "Bugün: … da · tamamlanan %…" (tap: totals, per-driver done, remaining da). Batch actions on a group are available under Planlanan / Devam eden, not under Hepsi.
- While this tab is open the `durum` poll also refreshes the list when something changed (`tazele`).
- Pickers (owner, 2026-12-21; `filtre-secici.js`, `css/isler-filtre.css`): one row of buttons **Durum / İş türü / Ürün / Alt tür / Tamamlayan** (Durum = the status groups Hepsi / Planlanan / Devam eden / Tamamlanan / İptal with counts, single choice, replaces the old chip row). Each opens a dropdown that floats over the content (closes on outside tap, Esc or Tamam; it never pushes the list down) under its own button (slides left only to stay on screen) with search, checkboxes and per-option job counts; chosen values stay as removable chips under the row. Within one picker any-of, across pickers all-of. The selection `sec` is `{tur, urun, alt, sofor, urunMod}`; `FiltreSecici.suz` filters, `YoneticiFaaliyet.filtrele(isler, grup, sec)` adds the status group (a plain string still means one iş türü).
- Ürün = the products (`girdiler[].ad`) of a job, so İlaçlama and yaprak gübresi used together are found by either product. With two or more products a toggle "Biri olsun" (default) / "İkisi de olsun" appears. The panel groups products by Girdiler `kategori`, read once from `is_secenekleri`; if that call fails the list is flat.
- Alt tür = `alt_tur` free text grouped case- and whitespace-insensitively (Pulluk = pulluk ). Pickers show only when some listed job has products / an alt tür. Tamamlayan (the driver who completed it; blank = "Belirtilmemiş") shows only under Tamamlanan and Hepsi and is ignored under Planlanan / Devam eden.
- Counts are faceted (computed with the other pickers applied); a chosen value with no jobs stays as a chip with 0. Filters live in memory and reset on reload. No backend change: the fields already come with every job.
- Map + list: the date, status chip and the pickers drive both. The map (own `_haritaOlustur()` instance) colours fields of listed jobs by status; other fields are drawn faint (no crop colour or badge); fields with only İptal jobs are grey (`harita.js` `_oncelikliRenkAdi`). It fits to the listed fields on first open and on filter change only, never on refresh.
- Phone (<900 px): Harita | Liste switch under the filters, opens on Harita. Wide (≥900 px, `GENIS_EKRAN`): map left, 360 px list right, no switch.
- List → map: each row and group header has a pin button ("Haritada göster") that outlines the field(s) in white, zooms there and (phone) switches to Harita with a bottom bar "tarla · iş türü · tarih" + "Listeye dön". Plain row/group tap still expands it and also outlines the field(s).
- Map → list: tapping a coloured field opens its first job by list order (inside its group when the group has ≥2 jobs in the list; `odakBul`) and scrolls to it; faint fields do nothing. Pure helpers `filtrele`/`odakBul` are tested in `test/yonetici-faaliyet.test.js`.
- Confirmations use the in-app dialog `Arayuz.onayAc(message, onConfirm, onCancel)`, not `window.confirm`; doses via `Arayuz.dozStr`.
- Archive: season = 1 Sep – 31 Aug ("2026–27"), by completion time, else planned date. The season selector (small select top right, same row as the date chips, always visible) filters finished and cancelled jobs only; open jobs are never hidden. The summary row has "İş oluştur": it opens the Tarlalarım list (filters, pick from list, or "Haritada gör" for the map), whose "İş oluştur" opens the one shared job form (`TopluFormlar.isAc`, backend `is_olustur`); after saving, a job started from the İşler tab returns there (`hal.islerDonus`). Finished group rows show a per-driver line.
- "Excel'e indir" (on Tamamlanan) builds a CSV in the browser: every job of the selected season that passes the active pickers, all statuses, BOM + `;` + decimal comma, formula-like text escaped. No crop column (the Sheet only knows the current crop). Last column "Su (lt/da)".
- The row detail and the field detail job list show "Su: 20 lt/da" when set; the map card does not.
- "Başladı / Tamamlandı işaretle" on a job or checked group members (`is_isaretle`, see 4.5); "İşareti geri al" on manager-entered steps. Buttons appear only when the server returns `tamamlama_kaynagi`, so an older backend shows nothing broken.
- Design history: `docs/superpowers/specs/2026-12-09-faaliyet-arsivi-design.md`.

- Machines on jobs: picker in create / edit, optional choice when marking, and who used what in the job detail (12.4).

## 6.5 Measurement (`olcum.js`)
- Manager-only map measuring tool (`yoneticiOlcumunuBagla`). CommonJS export at the end of the file lets `test/olcum.test.js` load it.

## Drivers screen (`yonetici-soforler.js`, lazy)
- Menu row "Şoförler" (6.0) opens the list: photo, name, phone (tap to call), the owner's private note, "Bilgileri güncelle", "Kodu yenile" with confirm.
- "+ Yeni ekip arkadaşı" opens a form (ad, telefon, not) → `sofor_ekle`; the new 4-digit code is shown once for the owner to pass on. "Bilgileri güncelle" opens the same form inside the card with the name locked (it is the key for jobs, locations and login) → `sofor_guncelle` (telefon, not).
- The note (max 300 chars) is manager-only: it is returned only by `sofor_listesi` and never by driver endpoints (`sofor_profilleri`, `ayarlarim`); tests cover it. No money, ID numbers or IBAN here (hard rules 1, 2, 7): those would go to the finance module.
- Open driver sessions stay logged in after a code renewal. Deactivating: in the Sheet (`aktif` column); in `vt` mode with "Pasife al" / "Yeniden etkinleştir" on this screen, which also signs the driver out and deletes the last location.

## Machinery screen
- Menu row "Makineler" (6.0); see 12.2.

## Speed (tab switching)
- Measured (2026-12-11, Munich): every Apps Script call takes ≥4 s (`durum` 4.3 s, `durum(tumu)` 5–7 s); parallel calls do not slow each other.
- So we avoid calls: `faaliyetKur` (`yonetici-ana.js`) builds the İşler screen and fetches its data in the background as soon as fields load; tab taps open it instantly and call `tazele(15)` (skipped if data is <15 s old). The 20 s poll refreshes it at most every 30 s.
- Machinery screens (`yonetici-makineler.js`): read answers (`makine_listesi`, `makine_detay`, `bakim_anlatim`) are kept in memory; reopening shows the last result at once and swaps in the fresh one only if it differs (scroll kept). Any write (`yaz`) clears the cache; forms never show stale data.
- Edits still call `yukle()` (always fetches).
- Read copy (08 §8.5): with Ayarlar `okuma_kaynagi = supabase`, `durum` and `tarlalar` come from the Supabase copy; door change numbers (`degisiklik_no`) let an unchanged `durum` answer from memory. Falls back to Apps Script whenever the copy is not current. Timing panel shows `durum[vt]`.

## Timing panel (diagnostics)
- Adding `&olc=1` to the URL shows a small bottom-left panel with the duration of each `Api.get` call (`api.js`, `olcKaydet`). Off by default, no data stored.
- Use it to find which request makes tab switches slow (`durum(tumu)` is the İşler tab fetch).

## Known issues
- `tarla-ciz.js` and `olcum.js` are manager-only but still in `index.html` and the SW precache, so drivers download them.
- Manager writes call `Api.post` directly and are lost if offline (only `yoneticiEylemGeriAl` uses the queue).
- `islem_id` formats are ad hoc (`'iptal-'+id+Date.now()`, `tarlaId+'-mahsul-'+Date.now()`) instead of UUIDs.
- `sayi` exists in `tarla-detay.js` and `yonetici-secim.js` with different behaviour.
- The end-of-day report has no toggle in the UI (see 4.7). The owner has not yet tested filters/summary/history on real Sheet data.
