# Makine parkuru (machinery fleet & maintenance) — design

Date: 2026-12-11. Status: waiting for the owner's approval of this document.

## Why
The farm now needs its tractors, trailers (römork) and implements (ekipman) in the app. Maintenance is mostly done by a dealer service or a mechanic (usta), sometimes by the farm itself, and the owner manages remotely from Munich. Today nothing tells him when a tractor is due for its 250-hour service, which implement has worked how many dekars since it was last greased, or what a machine costs the crop. The goal is a maintenance logbook per machine, reminders before service is due, and economic depreciation in the crop cost, without making drivers type data after every job.

## Goals
- A card per machine: type, brand/model, model year, purchase year, hour meter (tractors), status, service contact, part codes, insurance/warranty dates, operator's manual.
- A maintenance logbook (bakım defteri) per machine: what was done, when, at what hour reading, by whom.
- Maintenance plans per machine: "every N hours or every M months, whichever comes first" for tractors; "every N dekar" for implements without a meter; optional first service (e.g. first 50 h).
- Hour readings collected from drivers **rarely**: once on busy days, more often only when a service is close.
- A due/forecast view ("about 12 working days left") and a maintenance task for the manager when a service is close; e-mail to the manager.
- Machines picked when a job is planned; each driver picks the tractor + implement they actually use when starting the job.
- Drivers can report a fault (arıza), call the marked service contact, and enter a maintenance done at the service (no money).
- Economic depreciation per machine in finance, from a manually entered current value, remaining life and end-of-life value, allocated to crops by dekar worked.
- Operator's manuals stored privately and turned into maintenance plans with page references, approved by the owner.

## Non-goals (this design)
- Tax (VUK) depreciation. Owner decision 2026-12-11: only economic depreciation.
- Telematics integration (automatic hour readings from the tractor's own system), sensors, oil analysis, true condition-based prediction. Possible later; the hour-reading model below does not block it.
- Fuel logging per tractor, tyre tracking, spare-parts stock.
- In-app AI chat over the manuals (paid service; needs the owner's separate approval, see Approaches C).
- QR stickers on machines (liked by the owner, planned later; see "Later").
- Multi-farm data model.

## Anti-goals (failure even if it works)
- Drivers asked something at every job, or a pop-up that blocks completing a job.
- Any money (purchase price, value, depreciation, invoice) reaching a driver, the Sheet, driver JS or the page source.
- A job planned without machines behaving differently from today (pilot must not break).
- Wrong hour readings silently resetting a maintenance counter.

## Constraints
- Hard rules in root `CLAUDE.md` apply. Operational data in the Sheet "Tarım Operasyon" through Apps Script; money only in Supabase.
- New Sheet columns only appended at the end (`BASLIKLAR`); new tabs are fine.
- Every write through `yaziEylemi_` (lock + `istemci_islem_id` dedupe); driver writes through `Kuyruk.ekle` so they work offline.
- Driver responses built from a whitelist (`docs/features/01-platform-api.md` 1.5); `apps-script/test/duman.test.js` `IZINLI` updated as a deliberate decision.
- Manager-only scripts lazy-loaded, never in `index.html`; `finans/test/gizlilik.test.mjs` must still pass.
- Manuals and any file IDs never in the repo.
- UI per `docs/features/11-ui-guidelines.md`; all visible text Turkish.

### Privacy rule change (owner decision 2026-12-11)
Hard rule 4 says phone numbers never go to drivers. **Exception:** a service contact (bayi servisi, usta, lastikçi…) that the owner marks "şoförler görebilir" in the new `Servisler` tab may be shown to drivers with name and phone, so a driver can call it from a fault report. Phones of drivers, owners, landlords and shareholders never go to drivers. Update hard rule 4 in root `CLAUDE.md` and 1.5 in the same commit as the code.

## Approaches

### A. Where the data lives
1. **Operational machine data in the Sheet + Apps Script, money in Supabase (chosen, the builder's call; owner did not object).** Drivers already talk only to Apps Script, the offline queue and dedupe work unchanged, and the privacy split stays the same as for jobs vs finance. When the whole operation moves to the database (finance spec phases B/C), these tabs move with the rest.
2. Everything in Supabase, drivers through an Apps Script proxy. Closer to the long-term database, but a second driver data path before the pilot is finished.
3. Everything in the Sheet including values. Rejected: money in the Sheet breaks hard rule 2.

### B. Which machine did the job
1. **Manager plans the candidate machines on the job; each driver picks tractor + implement from that list when starting (chosen by the owner).** Auto-selected when only one of each is planned.
2. Manager assigns exact machines only. Breaks when 3 tractors work one field.
3. Driver picks at every completion. Rejected by the owner: too much input.

### C. Manuals → maintenance plans
1. **Owner puts the PDF in a private Drive folder; Claude reads it in a work session and proposes plan rows with page numbers; the owner approves them in the app (chosen, builder's call).** No new service, no cost, every row traceable to a page.
2. In-app AI extraction / "ask the manual" with the Claude API. Convenient later, but a paid new service (CLAUDE.md: ask first). Kept as a later option; the plan rows' `kaynak` field is the same either way.

## Design

### Data (Sheet "Tarım Operasyon", new tabs; exact column order goes into `BASLIKLAR`)
- **Makineler:** `makine_id` (M001…, assigned once), `ad` (short display name, unique, e.g. "Mavi traktör"), `tur` (Traktör / Römork / Ekipman), `ekipman_turu` (Pulluk, Mibzer, İlaçlama makinesi, Gübre serpme, Diskaro, … free list), `marka`, `model`, `model_yili`, `satin_alma_yili`, `seri_no`, `plaka`, `sayac` (saat / dekar / yok), `durum` (Çalışıyor / Arızalı / Serviste / Satıldı), `servis_id`, `parca_kodlari` (free text: oil filter, air filter…), `sigorta_bitis`, `garanti_bitis`, `kitapcik_dosya_id`, `ic_not`, `aktif`.
- **Saat_Okumalari** (append-only): `zaman`, `makine_id`, `saat`, `giren`, `kaynak` (soru / bakim / elle / duzeltme), `gecersiz` (manager can void a wrong reading; voided rows are ignored, never deleted).
- **Bakim_Planlari:** `plan_id`, `makine_id`, `bakim_adi` ("250 saat bakımı: motor yağı + yağ filtresi"), `aralik_saat`, `aralik_dekar`, `aralik_ay` (any combination; whichever comes first), `ilk_saat` (first service, e.g. 50), `kaynak` ("Kitapçık s. 84" or "elle"), `onayli` (rows proposed from a manual start as Hayır and do not trigger until approved), `aktif`.
- **Bakim_Kayitlari:** `kayit_id`, `makine_id`, `tarih`, `saat` (meter at service, tractors), `plan_idler` (planned items covered, comma list; may be empty for an unplanned repair), `yapilanlar` (free text), `yapan` (Servis / Kendimiz), `giren`, `not`, `gecersiz`. No amount column, ever. A driver's entry counts immediately (resets the counter, closes the task); the manager screen marks it "şoför girdi" and the manager can void it, which restores the previous counter (builder's call: no approval step, so the remote owner is not a bottleneck).
- **Bakim_Gorevleri:** `gorev_id`, `makine_id`, `plan_id`, `durum` (Yaklaşıyor / Geldi / Planlandı / Yapıldı / İptal), `olusma_zamani`, `planlanan_tarih` (when the service is booked), `kayit_id` (filled when done), `son_bildirim` (dedupe of e-mails).
- **Ariza_Bildirimleri:** `ariza_id`, `makine_id`, `zaman`, `sofor`, `aciklama`, `durum` (Açık / Serviste / Giderildi), `giderilme_zamani`, `kayit_id`.
- **Servisler:** `servis_id`, `ad`, `tur`, `telefon`, `sofor_gorebilir` (Evet/Hayır), `not`.
- **Is_Makineleri** (who used what on a job): `is_id`, `sofor`, `traktor_id`, `ekipman_id`, `zaman`. One row per driver per job; a newer row of the same driver replaces the older.
- **Is_Emirleri:** append `planli_makineler` (comma list of `makine_id`).
- **Ayarlar** new keys (defaults are the builder's proposal, owner can change): `saat_sor_gun` 7, `yakin_esik_saat` 30, `yakin_sor_gun` 2, `yakin_esik_dekar` 50, `yakin_esik_gun` 14, `belge_hatirlatma_gun` 30.

### Supabase (finance, manager only; numbered migration, RLS `yonetici_mi()`)
- `makine_degerleri`: `makine_id` (text, the Sheet id), `tarih`, `guncel_deger`, `kalan_omur_yil`, `omur_sonu_deger`, `not`. History kept; the latest row before a season's end is used. The owner re-enters it whenever he re-values a machine.
- `makine_kullanim` (written by Apps Script, see Depreciation): `sezon`, `makine_id`, `mahsul`, `dekar`, `saat`.
- Optional `makine_id` on purchase lines (`alim_kalemleri`) for the "Makine bakım-onarım ve yedek parça" category, for a per-machine maintenance spend. Crop allocation of those lines stays as today (etiket).
- Add the new tables to `YEDEK_TABLOLARI_`.

### Counters and due rules (`apps-script`, pure functions with tests)
- Current hours of a tractor = latest non-void reading.
- For a plan item, "last done" = latest `Bakim_Kayitlari` row of that machine whose `plan_idler` contains it; if none, the machine's first reading (or `ilk_saat` for a first service).
- Remaining = min of: `aralik_saat` − (hours now − hours at last done); `aralik_ay` − months since last done; `aralik_dekar` − dekar worked since last done.
- Dekar worked by a machine = sum over **completed** jobs (by `tamamlanma_zamani`) of the job's `alan_da` divided equally among the distinct drivers that have an `Is_Makineleri` row for that job, credited to their tractor and implement. Computed on the fly, never stored, so undoing a completion corrects it automatically.
- Forecast for hours: average hours per day **on days the tractor was used** (from `Is_Makineleri` + readings) → "yaklaşık N iş günü". Shown only when there are at least two readings; otherwise only the remaining hours.
- States: **Yaklaşıyor** when remaining ≤ the `yakin_esik_*` value of that unit; **Geldi** at ≤ 0.
- A reading lower than the current one is rejected ("Bu sayı son okumadan küçük"). A jump larger than 24 h × days since the last reading asks "Emin misin?" before saving.

### Planning a job (manager)
- `is_olustur` form (`yonetici-secim.js`) and `is_guncelle` (`yonetici-duzenle.js`): optional "Makineler" picker with two groups, Traktörler and Ekipmanlar, active and not Satıldı. Arızalı/Serviste machines are shown greyed with their status. Stored in `planli_makineler`.
- `is_isaretle` (manager marks for a driver): if the job has exactly one tractor/implement planned it is recorded automatically; otherwise the mark dialog offers the same picker (optional).

### Driver: starting and completing a job
- No machines planned → exactly today's behaviour, no question.
- **Başladım** (and **Yarım kaldı** / **Tamamlandı** when the driver never started): if more than one tractor or implement is planned, a sheet asks "Hangi traktör?" / "Hangi ekipman?" with large buttons from the planned list, plus "Listede yok" (all active machines of that type). One of each auto-selects. The choice rides on the same queued action (`basla` payload gets `traktor_id`, `ekipman_id`) and writes `Is_Makineleri`. The card shows "Mavi traktör + Pulluk" and a small "Değiştir".
- **Hour question** after a successful **Tamamlandı** (the job is already completed; the question never blocks it): asked when the driver's tractor for this job has `sayac = saat` and (last reading older than `saat_sor_gun` days) or (a plan is Yaklaşıyor/Geldi and last reading older than `yakin_sor_gun` days), and nobody has been asked for that tractor today. Screen: "Mavi traktörün saati kaç?", numeric keypad, last reading as hint, a line "Bakıma yaklaşık 20 saat kaldı" when close, buttons **Kaydet** and **Şimdi değil**. "Şimdi değil" stops the question for that tractor today on that phone.
- The decision "ask or not" is computed server-side and sent as a flag, so the rule can change without a new app version; the phone keeps the last flag offline.

### Driver: "Makineler" screen (profile menu → Makineler)
- List of active machines: name, type, status, current hours, "Bakım yaklaşıyor: 250 saat bakımı · 20 saat kaldı" when relevant.
- Per machine: **Saat gir**, **Bakım gir** (date, hour reading, checkboxes of approved plan items + free text, Servis/Kendimiz), **Arıza bildir** (short text; sets machine status Arızalı and notifies the manager), and **Ara** for the machine's service contact only if `sofor_gorebilir = Evet`.
- All three writes go through the queue and work offline.

### Driver response whitelist (new `makineler` in the driver `durum` or its own action)
`makine_id, ad, tur, ekipman_turu, durum, sayac, son_saat, son_saat_tarihi, saat_sor, yakin_bakim{ad, kalan_saat|kalan_dekar|kalan_gun}, plan_maddeleri[{plan_id, bakim_adi}], servis{ad, telefon}` (servis only when marked). Never: `ic_not`, `seri_no`, `plaka`, `kitapcik_dosya_id`, part codes, insurance/warranty dates, anything from Supabase. Add the key test in `duman.test.js`.

### Manager: "Makineler" screen (lazy, opened from a top-right button like "Şoförler")
- List grouped by type, status chips: "Bakım geldi", "Yaklaşıyor", "Arızalı", "Serviste". Phone-first, wide screen list + detail.
- Machine card: all card fields (editable), hour history with "geçersiz say", logbook, plan items (add/edit/approve; approval shows the `kaynak` page), open tasks and faults, manual link ("Kitapçığı aç", opens the Drive file for the owner's Google account).
- Tasks: a Yaklaşıyor/Geldi item creates one `Bakim_Gorevleri` row per plan cycle. The owner can set a booked date (Planlandı). Saving a logbook entry that covers the plan item closes the task (Yapıldı) and resets the counter.
- Faults: list with status; "Giderildi" can link a logbook entry.
- Servisler: small editable list with the "Şoförler görebilir" switch.
- Due checks run on every reading/logbook write and on a daily time trigger (calendar items, insurance/warranty `belge_hatirlatma_gun` before the date).
- E-mail to `yonetici_eposta` (respecting `eposta_bildirimi`): when an item becomes Yaklaşıyor, when it becomes Geldi, on a new fault, and for insurance/warranty dates. At most one mail per task per state (`son_bildirim`).

### Manuals
- Drive folder under the Tarım folder ("Makine Kitapçıkları"); the owner uploads PDFs himself in Drive. The card stores `kitapcik_dosya_id` (Sheet only, never the repo). Manager only in this design.
- Extraction: in a work session Claude reads the PDF and writes proposed `Bakim_Planlari` rows with `kaynak` "Kitapçık s. N" and `onayli = Hayır`; the owner approves each in the app. Rows without a page reference are not proposed.

### Depreciation (finance)
- Annual economic depreciation of a machine for a season (1 Sep–31 Aug) = (`guncel_deger` − `omur_sonu_deger`) ÷ `kalan_omur_yil`, from the latest value row on or before the season start; if a newer value is entered during the season, the season is split by days.
- Allocation to crops by the machine's dekar share in that season (`makine_kullanim`). A season with no recorded use goes to a "Dağıtılmamış makine amortismanı" line, not to a crop.
- A machine marked Satıldı stops depreciating from that date; implements are depreciated per dekar share the same way (they have no hours, so no cost per hour).
- Cost per hour shown on the finance machine view = annual depreciation ÷ hours worked that season (from readings).
- `mahsul_maliyet_raporu` gains a depreciation column. "Makine ve ekipman yatırımı" purchases stay out of crop cost as today (no double counting: investment is replaced by depreciation).
- `makine_kullanim` is filled by a daily Apps Script job (`YedekFinans.gs` already holds the service key pattern): per season, machine and crop, dekar from the rule above and hours from readings. Direction Sheet → Supabase only; nothing financial goes back.
- Finance UI: a "Makineler" tab in `finans.html`: value entries per machine, depreciation per season, cost per hour, maintenance spend from tagged purchase lines.

## Delivery order (each slice has its own acceptance check before the next)
Change (owner, 2026-12-11): the manager's "Bakım" tab, badge and due e-mails from slice 3 are built before slice 2, without `Bakim_Gorevleri`; see 12.3.
1. **Machine cards, services, logbook, plans (manager only).** Tabs + manager screen + whitelist-free (nothing to drivers yet). Accept: the owner enters the fleet and one service history.
2. **Machines on jobs.** Planning picker, driver choice at start, `Is_Makineleri`, dekar counters. Accept: a job with 2 tractors and 2 implements, two drivers each choose, dekar split equally; a job without machines behaves exactly as before.
3. **Hours, due rules, tasks, e-mail, driver Makineler screen** (hours, logbook, fault, call service). Accept: a tractor near 250 h gets asked every 2 days, otherwise weekly; Yaklaşıyor/Geldi mails arrive once; a driver logbook entry resets the counter; service phone shows only when marked; whitelist test passes.
4. **Manuals → plans** for the existing tractors (session work + approval UI from slice 1).
5. **Depreciation** in finance with `makine_kullanim` sync. Accept: a test machine with a known value gives the expected per-crop amount; privacy test passes.

## Later
- QR sticker per machine: the shared driver link with the machine id pre-selects it (start, hours, fault).
- Telematics hours for tractors that support it (would become a `kaynak` of `Saat_Okumalari`).
- In-app AI over manuals (needs owner approval as a paid service).
- Showing manuals to drivers.

## Left to the builder
- Exact column order in `BASLIKLAR`, function and file names, whether `makineler` is part of `durum` or its own action (keep polling cost low).
- Screen layout details within the UI guidelines.
- Initial data: the owner enters machines in the manager screen. If the "2027 Mahsul Planı" Excel has a machine or maintenance-interval tab, reading it needs the owner's permission first (2.1 lists the only allowed tabs).

## Docs to update with the code
- New feature doc `docs/features/12-machinery.md` + row in the root index; 1.5 whitelist; hard rule 4 exception in root `CLAUDE.md`; 2.2 new tabs; 4.x `planli_makineler` and `Is_Makineleri`; 5.x driver Makineler screen; 9.x depreciation; `docs/roadmap.md`.
