# 12. Machinery (makine parkuru)

**Purpose:** The manager's record of tractors, trailers and implements: cards, hour readings, maintenance plans, logbook and service contacts. The manager owns the records. Drivers see machine names on their jobs and record which one they used (12.4), answer an occasional tractor-hour question (12.5), and have their own Makineler screen for hours and maintenance (12.7).

**Door:** `makineler`

**Files:** `apps-script/makineler/Makine.gs` (validation), `makineler/EylemMakineOku.gs`, `makineler/EylemMakineYaz.gs`, `veri/Sabitler.gs`; `web/js/makineler/yonetici-makineler.js` (entry `YoneticiMakineler`: shared state object `B`, DOM helpers, page/load/save) with screen parts `yonetici-makine-liste.js` (tabs, rows, machine form, services), `yonetici-makine-detay.js` (card, photo/registration/manual uploads, hour/plan/logbook sections), `yonetici-makine-bakim.js` (Bakım tab, "Nasıl yapılır?", hour/plan/maintenance forms), and `makineler/makine-yardimci.js` (all lazy; parts load before the entry); CSS `web/css/makineler.css`. Tests: `apps-script/test/makine*.test.js`, `test/makine-yardimci.test.js`, `test/makine-secim.test.js`, `test/yonetici-makineler.test.js`, `test/yonetici-makine-foto.test.js` (shared setup `makine-ortam.js`).

**Depends on:** tabs `Makineler`, `Servisler`, `Saat_Okumalari`, `Bakim_Planlari`, `Bakim_Kayitlari`, `Kayitlar`; actions `makine_listesi`, `makine_fotolari`, `makine_detay`, `bakim_ozet`, `bakim_anlatim`, `bakim_resim` (GET), `makine_kaydet`, `makine_foto`, `makine_ruhsat`, `makine_kilavuz`, `servis_kaydet`, `saat_ekle`, `saat_gecersiz`, `bakim_plani_kaydet`, `bakim_kaydi_ekle`, `bakim_kaydi_gecersiz` (POST).

## 12.1 Data
- In `vt` mode the same data lives in `isletme` tables and hours and maintenance states are calculated in the database (15.4); files stay on Drive.
- The tabs are created on first use (`makineSekmeleriniGarantile_`). Column order: `BASLIKLAR`. **No price, value or amount column in any of them**; money belongs to finance only.
- Ids are assigned once: `M001`, `S001`, `O00001`, `P0001`, `B0001`. Names of machines and services are unique ignoring case (Turkish İ/I).
- `sayac` (saat / dekar / yok) decides which intervals a plan may use. Default: Traktör saat, Römork yok, Ekipman dekar.
- Nothing is deleted: a wrong reading or logbook entry gets `gecersiz = Evet`; a sold machine gets `durum = Satıldı`.
- Hours: "1250,5" is accepted, "1.250" rejected. A reading below the latest valid one is refused; more than 24 h per elapsed day needs `emin: true` (`saatKontrol_`).
- A logbook entry adds a reading (`kaynak: bakim`, dated on the entry's date, linked by `kayit_id`) only if its hours exceed the latest reading and its date is not older; otherwise the hours stay on the entry. The jump check applies here too. Voiding the entry voids its reading.
- Free-text cells are set to plain-text format before writing (`MAKINE_METIN_KOLONLARI`), so serial numbers and part codes are not turned into numbers or dates.
- `muayene_bitis` is the date the vehicle inspection (muayene) is valid until; the form offers it for Traktör and Römork. After an inspection the manager enters the new date.
- Plan rows with `onayli = Hayır` (proposed from a manual) wait for approval and cannot be ticked in the logbook.
- `kitapcik_dosya_id` is the Drive file id taken from a pasted share link; it lives only in the Sheet.

## 12.2 Manager screen
- Profile photo (`makine_foto`): resized on the phone to 320 px and stored in `Makineler.foto` (≤40,000 characters, like driver photos); shown as a round avatar beside each list row (first letter if none) and large on the card. `''` removes it.
- Photos when the list comes from the Supabase copy (13): the copy has no `foto` key, Apps Script always has one (`''` when none). Only an answer where no machine has the key triggers one `makine_fotolari` call per list open (`fotolariIste`, `yonetici-makine-liste.js`). First letters show meanwhile and are swapped in place (`fotolariDoldur`); if the call fails or the backend does not know it yet they stay, with no message.
- List avatars are always drawn from `B.fotolar` (memory only), so photos survive tab changes, redraws and reopening. A photo saved from the card goes there at once and wins over answers requested before the save; a list answer requested before any write is not kept in the screen cache. A photo changed on another device replaces the remembered one at the next list open. The card itself reads `makine_detay` (Apps Script, always with `foto`).
- Ruhsat (`makine_ruhsat`): photo (resized to 2000 px) or PDF (≤5 MB) saved to the Drive folder "Makine Ruhsatları" under `TARIM_KLASOR_ID`; `Makineler.ruhsat_dosya_id` holds the file id. Shown for Traktör and Römork. Removing or replacing only changes the link; old files stay in Drive. A ruhsat carries personal data: manager only, never cached, and the folder inherits the Tarım folder's sharing.
- The new-machine form has "Fotoğraf ekle" at the very top (`yonetici-makine-liste.js`): the picture is shrunk and previewed, and sent with `makine_foto` right after `makine_kaydet` returns the id. If that upload fails the card still opens with a toast, and the photo can be added from the card. Saving then opens the card, so ruhsat and manuals can be added at once.
- Actions on the card (upload, remove, invalidate, approve) refresh it in place: no loading screen, scroll position kept (`detayTazele`).
- Manuals (`makine_kilavuz`, tab `Makine_Belgeleri`): any number per machine, all kinds; PDF (≤20 MB) or page photo, saved to the Drive folder "Makine Kılavuzları" under `TARIM_KLASOR_ID`, named `Kilavuz <id> <machine> - <file name>`. "Kaldır" only hides the row (`aktif = Hayır`); the file stays. Bigger files: upload to Drive and paste the link in Düzenle (`kitapcik_dosya_id`, shown in the same section). Manager only. The folder is the intended source for later manual-to-plan extraction and a chatbot.
- "Makineler" button left of "Şoförler"; full-screen, same container as the drivers screen. Nothing is cached on the device.
- List grouped Traktörler / Römorklar / Ekipmanlar / Satılanlar; machine detail has Saat geçmişi, Bakım planı, Bakım defteri; Servisler as the third tab.
- One `istemci_islem_id` per opened form, so a retry does not write twice. Manager writes are not queued offline (like other manager writes, 8.4).
- `Servisler.kisiler` holds the contact persons, one line per person `Ad|Telefon|Rol` (role optional, up to 10, `|` and line breaks in input become spaces; editable by hand in the Sheet). The service form has the service's own number plus "Kişi ekle" rows; the card lists each person with a call link. Manager only: the driver screen gets just the service name and its own number (12.7).
- `Servisler.sofor_gorebilir` marks the contacts drivers may see (12.7), the agreed exception to "phones never go to drivers" (owner 2026-12-11).

## 12.3 Upcoming maintenance (`makineler/BakimDurumu.gs`)
- Covers approved, active plan items with an hour or month interval, plus dekar intervals (worked dekar, 12.4), inspection (muayene), insurance and warranty dates, for machines that are active and not sold.
- Hours left count from the latest valid logbook entry covering the item (its hours, else the reading of that day); never done: from the first reading, or to `ilk_saat` if the first reading was below it. Months count from that entry, else from the first reading. Nothing to count from → "Bilgi eksik".
- Dekar left = interval − dekar worked on days after the latest logbook entry covering the item (all recorded work if never done). With several intervals the most urgent one decides.
- State: `geldi` at ≤0; `yaklasiyor` within `yakin_esik_saat` (30), `yakin_esik_gun` (14), `yakin_esik_dekar` (50) or `belge_hatirlatma_gun` (30), optional Ayarlar keys; for short intervals the threshold shrinks to a quarter of the interval. Expired inspection and insurance stay; expired warranty drops. Inspection uses the `belge_hatirlatma_gun` threshold.
- UI: "Bakım" tab in the Makineler screen (opens first when something is due or near). Each row is a job to do: what, which machine, why it is listed, how often; groups Şimdi yapılmalı / Yakında / Daha sonra (collapsed) / Bilgi eksik. "Yapıldı, kaydet" opens the logbook form with that item ticked; muayene and sigorta rows open the machine form. A red count on the top button (`bakim_ozet`, once at app start, refreshed when the screen is used).
- E-mail: `bakimUyarisiGonder`, daily at 07:00 after the owner runs the Sheet menu "Gunluk bakim uyarisini kur" once. One mail with the newly approaching/due items to `yonetici_eposta` if `eposta_bildirimi` is Evet; sent keys in Script Property `BAKIM_BILDIRILEN`, so each item mails once per state and service cycle.
- Not built (later): booked service dates / task rows and fault reports.

## 12.4 Machines on jobs (`makineler/IsMakine.gs`, `web/js/makineler/makine-secim.js`)
- Planning: optional "Makineler" checkboxes in the create and edit forms (`Is_Emirleri.planli_makineler`, comma list of ids; active and not sold only; Arızalı / Serviste shown greyed). Bulk edit changes it only if the boxes were touched. Not available from the Sheet.
- `Is_Makineleri` holds one row per job and driver (`traktor_id`, `ekipman_id`, `zaman`); a newer choice replaces it. Römork counts as ekipman.
- Driver: a group (tractor / implement) with more than one planned machine is asked at Başladım, or at Yarım kaldı / Tamamlandı if this driver has no choice yet; "Listede yok" opens all machines of that group; Vazgeç cancels the action. A single planned machine is recorded without asking. "Değiştir" on the card sends `is_makine`. A job without planned machines behaves as before.
- The choice travels in the queued action (`traktor_id`, `ekipman_id`), so it works offline. An invalid id is ignored and never blocks the job; it is also saved when someone else already completed the job.
- Manager marking: optional Traktör / Ekipman lists, preselected when one is planned.
- Dekar worked is computed on every read, never stored (`dekarKayitlari_`): each completed job's `alan_da`, split equally among the drivers who have a row for it, credited to their tractor and implement. Undoing a completion removes it.
- Driver responses carry only `planli_makineler` (ids), their own `makinem`, and `makineler[{makine_id, ad, tur}]`; all absent when no listed job uses machines.

## 12.5 Hour question to drivers (`saatSorulari_`, `saatGirIsle_`, `MakineSecim.saatIste`)
- Asked right after **Tamamlandı**, about the tractor this driver used on that job. The job is already queued; the question never blocks it. Not asked at Başladım or Yarım kaldı (the driver only marks Tamamlandı when leaving the field).
- Aim: ask rarely. Estimated hours since the latest reading = for each job completed after it with this tractor, dekar share / work speed (`tahminiSaatler_`). Never stored.
- Work speeds: tab `Is_Hizlari` (`is_turu`, `alt_tur`, `dekar_saat`), edited in the Sheet; a row with empty `alt_tur` is the default for the job type. Values were copied once from the owner's planning spreadsheet. A job type without a speed adds nothing.
- The server decides (`saat_sor` on the machine in `durum`, drivers only), for an active tractor with `sayac = saat`: no reading yet; or estimate ≥ `saat_sor_saat` (50); or an hour-based plan item with interval ≥ 100 h has estimated `yakin_sor_saat` (20) or less left and the reading is `yakin_sor_gun` (7) days old; or the reading is `saat_sor_gun` (60) days old (road and haulage work is not in the app). All four are optional Ayarlar keys. The phone keeps the flag offline.
- The manager sees "tahmini ~N sa" in the machine list and card. Maintenance status (12.3) still uses real readings only.
- A phone asks until answered, then once per tractor per day: Kaydet or "Şimdi değil" sets `tarla_saat_soruldu` in local storage. Another driver's phone may still ask the same day until a reading arrives.
- The dialog opens at the **top** of the screen so the phone keyboard cannot cover Kaydet; tapping outside does not close it.
- Screen: tractor name, last reading, hours left to service when near, numeric keyboard. A smaller number is refused; a jump over 24 h per day needs a second Kaydet (`emin`).
- Answer: queued action `saat_gir` (driver) → reading with `kaynak: soru`, dated when tapped but never before the latest reading.

## 12.6 Manuals and "Nasıl yapılır?"
- Manuals are never in the repo. The card upload (12.2) saves to "Makine Kılavuzları"; the MF 5400 plain-text copies with `=====PAGE n=====` markers, and the figures cut from the pages, are in the private folder "Makine Kitapçıkları" under the Tarım folder. The text copies are for a later "ask the manual" chat (not built; a paid service needs the owner's approval).
- Plan rows proposed from a manual carry `kaynak` "Kitapçık PDF s. N" (PDF page, not the printed chapter page) and start with `onayli = Hayır`.
- `Bakim_Anlatimlari`: one row per plan item: `plan_id`, `gerekenler`, `adimlar`, `dikkat` (one entry per line), `sayfalar`, `resimler` (one `driveFileId|caption` per line). Written in a work session; the owner may correct it in the Sheet. Only what a manual says; dealer work is marked "Servis işi".
- `bakim_anlatim` and `bakim_resim` are manager only. The client asks for a picture by `plan_id` and position, never by file id, so no other Drive file can be read. Nothing is cached on the device.
- UI: "Nasıl yapılır?" on plan items (machine card) and Bakım tab rows that have instructions (`anlatim`). A picture that fails to load leaves the text readable.
- MF 5400 series: the service table is on operator manual PDF pages 78-79 (extracted text loses its dot marks; read the page image). The workshop manual has repair procedures, no service schedule.

## 12.7 Driver "Makineler" screen (`sofor-makineler.js`, `makineler/EylemSoforMakine.gs`)
- Profile menu → Makineler. Drivers have the maintenance done, so they need the plan, the history and a way to record it (owner 2026-12-12).
- One action `sofor_makineler`, built field by field: active unsold machines with name, type, make/model/year, serial, plate, status, meter, last reading, inspection and insurance dates, part codes, photo, what is due (no warranty rows), approved plan items and the last 10 valid logbook entries.
- Never sent: `ic_not`, purchase year, ruhsat, manuals, logbook `not`, plan `kaynak`. `yapilanlar` and part codes **are** shown: no prices or amounts in them.
- Service contact: only the machine's linked service and only if `sofor_gorebilir = Evet`; shown as a call button (exception to hard rule 4).
- Drivers can add a reading (`saat_gir`) and a logbook entry (`bakim_kaydi_ekle`, counts at once, `giren` = driver; the manager can void it). No editing, voiding or machine changes.
- The list is cached and both entries are queued, so they work offline; checks run on the phone first and a large jump needs a second Kaydet. "Nasıl yapılır?" needs a connection.
- Not built: fault reports (arıza).

## Known issues
- "Nasıl yapılır?" not yet tried against the real Sheet and Drive.
- Instructions exist only for the MF 5455 items; a new plan item has none.
- The hour question (12.5) has not yet been seen by a driver: until 2026-12-11 no job had a machine. That day all existing İlaçlama jobs were set to the MF tractor by editing the Sheet.
- New jobs get no machine by default; one without a tractor never asks the hour.
- Jobs created or edited in the Sheet cannot plan machines there; use the app.
- Not yet tried by the owner against the real Sheet.
- Photo and ruhsat upload are covered by tests with a fake Drive and image reader only; not yet tried in a browser or against the real Drive.

## Design history
- `docs/superpowers/specs/2026-12-11-bakim-anlatimlari-design.md`, plan of the same name.
- `docs/superpowers/specs/2026-12-11-makine-parkuru-design.md` (all five slices), plan `docs/superpowers/plans/2026-12-11-makine-parkuru-dilim-1.md`.
