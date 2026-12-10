# 12. Machinery (makine parkuru)

**Purpose:** The manager's record of tractors, trailers and implements: cards, hour readings, maintenance plans, logbook and service contacts. Manager only so far; nothing reaches drivers.

**Files:** `apps-script/Makine.gs` (validation), `EylemMakineOku.gs`, `EylemMakineYaz.gs`, `Sabitler.gs`; `web/js/yonetici-makineler.js`, `makine-yardimci.js` (both lazy); CSS section "Makineler ekrani". Tests: `apps-script/test/makine*.test.js`, `test/makine-yardimci.test.js`, `test/yonetici-makineler.test.js`.

**Depends on:** tabs `Makineler`, `Servisler`, `Saat_Okumalari`, `Bakim_Planlari`, `Bakim_Kayitlari`, `Kayitlar`; actions `makine_listesi`, `makine_detay` (GET), `makine_kaydet`, `makine_foto`, `makine_ruhsat`, `servis_kaydet`, `saat_ekle`, `saat_gecersiz`, `bakim_plani_kaydet`, `bakim_kaydi_ekle`, `bakim_kaydi_gecersiz` (POST).

## 12.1 Data
- The tabs are created on first use (`makineSekmeleriniGarantile_`). Column order: `BASLIKLAR`. **No price, value or amount column in any of them**; money belongs to finance only.
- Ids are assigned once: `M001`, `S001`, `O00001`, `P0001`, `B0001`. Names of machines and services are unique ignoring case (Turkish İ/I).
- `sayac` (saat / dekar / yok) decides which intervals a plan may use. Default: Traktör saat, Römork yok, Ekipman dekar.
- Nothing is deleted: a wrong reading or logbook entry gets `gecersiz = Evet`; a sold machine gets `durum = Satıldı`.
- Hours: "1250,5" is accepted, "1.250" rejected. A reading below the latest valid one is refused; more than 24 h per elapsed day needs `emin: true` (`saatKontrol_`).
- A logbook entry adds a reading (`kaynak: bakim`, dated on the entry's date, linked by `kayit_id`) only if its hours exceed the latest reading and its date is not older; otherwise the hours stay on the entry. The jump check applies here too. Voiding the entry voids its reading.
- Free-text cells are set to plain-text format before writing (`MAKINE_METIN_KOLONLARI`), so serial numbers and part codes are not turned into numbers or dates.
- Plan rows with `onayli = Hayır` (proposed from a manual) wait for approval and cannot be ticked in the logbook.
- `kitapcik_dosya_id` is the Drive file id taken from a pasted share link; it lives only in the Sheet.

## 12.2 Manager screen
- Profile photo (`makine_foto`): resized on the phone to 320 px and stored in `Makineler.foto` (≤40,000 characters, like driver photos); shown on the list and the card. `''` removes it.
- Ruhsat (`makine_ruhsat`): photo (resized to 2000 px) or PDF (≤5 MB) saved to the Drive folder "Makine Ruhsatları" under `TARIM_KLASOR_ID`; `Makineler.ruhsat_dosya_id` holds the file id. Shown for Traktör and Römork. Removing or replacing only changes the link; old files stay in Drive. A ruhsat carries personal data: manager only, never cached, and the folder inherits the Tarım folder's sharing.
- Saving a new machine opens its card, so photo and ruhsat can be added at once.
- "Makineler" button left of "Şoförler"; full-screen, same container as the drivers screen. Nothing is cached on the device.
- List grouped Traktörler / Römorklar / Ekipmanlar / Satılanlar; machine detail has Saat geçmişi, Bakım planı, Bakım defteri; separate Servisler list.
- One `istemci_islem_id` per opened form, so a retry does not write twice. Manager writes are not queued offline (like other manager writes, 8.4).
- `Servisler.sofor_gorebilir` is stored but not yet used. It is the agreed exception to "phones never go to drivers" (owner 2026-12-11) and takes effect with the driver Makineler screen; update hard rule 4 then.

## Known issues
- Not yet tried by the owner against the real Sheet.
- Photo and ruhsat upload are covered by tests with a fake Drive and image reader only; not yet tried in a browser or against the real Drive.

## Design history
- `docs/superpowers/specs/2026-12-11-makine-parkuru-design.md` (all five slices), plan `docs/superpowers/plans/2026-12-11-makine-parkuru-dilim-1.md`.
