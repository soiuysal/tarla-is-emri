# Fieldmate roadmap & status

## Direction
1. **Pilot (now):** one family farm in Gelibolu/Evreşe, 108 fields (~1,127 da), manager Iso (remote, Munich), pilot driver Hakkı (Iso's father), 2-3 drivers total.
2. **App (next):** shared link + profile/PIN login is done (2026-12-09, not yet tried by a driver on a phone); next app packaging.
3. **Commercial (later):** if the app works well for us, generalise for other farms (multi-farm data model, onboarding, billing). Design decisions should not block this, but do not build it before the pilot is done.

## Phase status (acceptance criteria)
- **Phase 0 – Setup:** done (Node, clasp login, Apps Script API on, GitHub repo `tarla-is-emri`, folders `apps-script/` and `web/`).
- **Phase 1 – Operasyon Sheet & import:** done. 108 fields with unique names and geometry; `alan_da` = drawn ha × 10 (~1,127 da); Tarla Listesi never read; Girdiler without price; Is_Emirleri dropdowns, auto dose, auto `is_id`; re-import keeps ids and manual edits; no new revision in Mahsul Planı.
- **Phase 2 – API:** done. `yetkisiz` on bad token; write actions update Sheet + Kayitlar; same `istemci_islem_id` → one record; concurrent `tamamla` → one completer. Whitelist claim is weaker than stated (see Known issues).
- **Phase 3 – Driver screen & offline queue:**
  - [ ] Opens on iPhone Safari **and** Android Chrome with correct map/colours. Hakkı tested on his phone; platform not confirmed, test the other one.
  - [x] Card, buttons, directions, list, filter.
  - [ ] Two phones: "Tamamlandı" on one turns green on the other within 30 s. Not done (Iso: "later", 2026-12-06).
  - [x] Airplane-mode "Tamamlandı" syncs when back online (IE-0004, 2026-12-05, verified in Kayitlar).
  - [x] No price/rent/owner data in page source or network responses.
- **Phase 4 – Manager screen & e-mail:**
  - [ ] Date filter, summary, history. Built and tested with mock data (2026-12-06); Iso has not tried it on real data.
  - [ ] İşler pickers: iş türü, ürün, alt tür, tamamlayan şoför (manager) and the first three for drivers (2026-12-21). Checked in the browser with sample data only; Iso has not tried them on real data.
  - [ ] E-mail report toggle. Daily end-of-day report (4.7); no UI toggle, edited in `Ayarlar`.
- **Phase 5 – Location:**
  - [ ] Explanation, toggle, own dot, other drivers, last seen. Tested with mocked geolocation/API (2026-12-06); not on real iPhone + Android with two drivers.
  - [ ] One row per driver in `Konumlar`, deleted on toggle-off. Client request verified with mock; not checked in the real Sheet.
  - [ ] Nearest open field and distance. Mock-tested only.
- **Phase 6 – Pilot readiness:**
  - [ ] One-page "how to use" for Iso (entering jobs, tokens, sending links). Content given in chat 2026-12-06, not saved as a file.
  - [ ] Short Turkish WhatsApp instruction + link template for drivers. Given in chat, not saved (contains a real token, so never in the repo).
  - [x] End-to-end with 4 real jobs (Alasdere, Alihsanin Dam 1, Annemin Yeri, Armutluk Temel Abi), 2026-12-05.

## Built after the original phases
- Weather badge + forecast page (PR #1, 2026-12-09), see `docs/features/10-weather.md`. Not yet tested by Iso or drivers on real phones.
- Humidity and spraying-suitability strip (pülverizatör / drone) on the forecast page (2026-12-17), see `docs/features/10-weather.md` 10.5. Limits are a starting model; Iso to review them. Next: job-start weather + humidity in the end-of-day mail, then per-product limits.
- Driver profile menu and settings: own photo, phone and code (2026-12-09), see `docs/features/05-driver-app.md` 5.7. Not yet tried by a driver on a phone.
- Manager drivers screen: photo, phone, renew code (2026-12-09), see `docs/features/06-manager-app.md`.
- Weather saved with each completed job (2026-12-09), see `docs/features/04-work-orders.md` 4.9. Not yet deployed or tested with a real completion.

- App shell slice 1 (2026-12-12, branch `uygulama-kabugu`): manager side menu, map home, hash routes and back button (06 6.0, 11.8). Not yet merged or tried by the owner on a phone. Next slices: summary drawer, computer layout, driver shell after the pilot (spec `2026-12-11-uygulama-kabugu-design.md`).

## Planned features (specs not yet implemented)
- Machinery (spec `2026-12-11-makine-parkuru-design.md`): slice 1 (cards, services, hours, plans, logbook; manager only) is built and works for the owner, see 12; upcoming-maintenance tab, badge and daily e-mail (pulled forward from slice 3) built. Slice 2 (machines on jobs, dekar counters) and the hour question from slice 3 published 2026-12-11 (server @36); owner confirmed machine choice on 2026-12-11; the hour question had not fired (no job had a machine), existing İlaçlama jobs were then set to the MF tractor. Estimate-based hour asking (work speeds in `Is_Hizlari`, 12.5) published 2026-12-11 (server @38), not yet seen on a phone. Manual upload on machine cards published 2026-12-11 (server @39), not yet tried with a real file. Maintenance intervals for the MF 5455 and the Landini were loaded into `Bakim_Planlari` from the owner's spreadsheet; last-service hours still to be entered. Driver Makineler screen (12.7: hours, logbook, call service) published 2026-12-12, not yet seen on a phone. Next: rest of 3 (fault reports), 4 manuals to plans (MF 5455 done 2026-12-11: manual-based items and illustrated "Nasıl yapılır?" pages, 12.6; published 2026-12-11, server @40, not yet seen on a phone; Landini needs its manual), 5 economic depreciation in finance.
- Supabase speed step 1 (read copy + fast `durum`/`tarlalar` reads; spec `superpowers/specs/2026-12-13-supabase-hibrit-ve-roller-design.md`, plan `superpowers/plans/2026-12-13-supabase-hiz-1.md`): code complete 2026-12-16 on branch `supabase-hiz-1`, see 13 and 08 §8.5. Parity test `finans/test/ayna-esitlik.test.mjs` shows the copy answers like Apps Script for driver, manager, `tumu` and date ranges. Migrations 017–019 are recorded as applied live on 2026-12-17 (`finans/README.md`, finance slice-1 plan); they must be live before finance 020. Live: deployed and "Kopyayı kur" run 2026-12-17; `golge` 2026-12-17 to 2026-12-21 with 0 differences (about 830 comparisons a day); `okuma_kaynagi` = `supabase` since 2026-12-21 (owner). Measured with `?olc=1`: `durum[vt]` 0.1–0.3 s, `tarlalar[vt]` 0.3 s. Were still slow on Apps Script then: `makine_listesi` (~8 s), `bakim_ozet` (~6 s), `is_secenekleri` (~4 s); see step 2 below. Open: live fallback drill (owner chose later); recheck that two tabs in one browser no longer re-run the session bridge (fix 2026-12-21, sw v85); real driver phones have not opened fast mode yet. Roles (R1–R4) follow in the next plan.
- Supabase speed step 2 (manager reads `makine_listesi`, `bakim_ozet`, `is_secenekleri`, `tarla_isleri` from the copy; spec `superpowers/specs/2026-12-21-supabase-hiz-2-design.md`, plan `superpowers/plans/2026-12-21-supabase-hiz-2.md`): built 2026-12-22, rollout in this order: migrations 035–036 (live since 2026-12-22), merge and frontend (live 2026-12-22), backend (version 49 and "Kopyayı baştan kur" 2026-12-22: 14 tabs current), quota check (2026-12-23: about 93 of 90 min/day, too much; lighter 5-minute check live the same day, version 50), `yonetici_okuma_kaynagi` = `supabase` since 2026-12-23 (the owner skipped the shadow days; the first nightly compare found 0 differences in the new tabs). Open: measure the trigger time again; measure the four reads in the app with `?olc=1`. Machine photos come with a second call (12.2); field detail panels load at once (3.4).
- "Tarlalarım" screen: field list and cards, table-style season/crop/village/"Bekleyen işler" filters, bulk crop plan and jobs (spec `2026-12-19-tarlalarim-ekrani-design.md`, approved 2026-12-19; contract-farming filter comes with finance sales contracts). Published 2026-12-19; tried with made-up data only, real-data check by Iso still open. Past crops 2025 and 2026 loaded into crop history on 2026-12-19.
- Finance Planlama tab (plan vs actual).
- Finance rebuild as a single ledger with sub-doors (spec `2026-12-17-finans-tek-defter-design.md`, approved 2026-12-17): land agreements, product depot, stock from work orders, season plan, supports, workers, loan schedules. Its requirements on İşler, Tarlalar, Makineler, Veri and roles are listed in the spec ("Requirements on other modules"). Slice 1 (ledger, Cari, Nakit, "Öde"), slice 1b (units, Düzenle on Krediler, Satışlar and Cari, filtered person picker) and v2-a (Ana sayfa, Harcama gir, Gelir gir, Harcama panel, Kalemler, bottom bar "Ana sayfa · Paneller"; 09 sections 9.12–9.18) are live since 2026-12-19: migrations 020–032 applied to Supabase and merged to `main` with the owner's approval. The pre-go-live count found no v1 purchases on live, so no data fix was needed. Still to do: `clasp push` for the backup list (`YEDEK_TABLOLARI_` adds `gelirler`, `kredi_odemeleri`, `satis_tahsilatlari`). "+N tarihsiz" wording kept as is for now (owner, 2026-12-21). 2026-12-20: the season's expenses moved once from the Mahsul Planı "Masraf Defteri" into finance (spec `2026-12-20-masraf-defteri-tasima-design.md`); from now on expenses are entered with "Harcama gir". Not moved yet: own-stock rows (with the stock slice) and rows without an amount. Navigation polish live 2026-12-21 (owner approved): home renamed "Özet", Paneller as icon tiles with a short note, two-screen panels with a switch, top-left link goes one step up, tiles follow the screen width; ring colours from Saros chart tokens and hover highlight between slice and legend. 2026-12-21: rent area is the worked field area (not ÇKS); the Kira tab shows TL/da and, in the Toplam row, the average TL/da. 2026-12-23: contract fields built (migration 039, spec `2026-12-22-kira-sozlesme-tarlalari-design.md`): the Kira tab shows, adds and removes a contract's fields; the field card holds the standing rent recipients and feeds each new season. 039 is live in Supabase since 2026-12-24 (owner approved); the screens wait for the owner's publish approval. Next: v2-c Kira.
- Automate copying next year's crop plan into the Sheet before September sowing (3.5).
- ÇKS preparation (owner, 2026-12-22): the İlçe Tarım gives the beyan with shareholders already filled in; the farm writes the parcels to sow, files add/remove petitions for the difference against the crop plan, and renews EK-5 taahhütnames / lease contracts that expire next season. Slice 1, many parcels per field with a "Tapunun tamamı" checkbox (spec `2026-12-22-coklu-parsel-design.md`), is live since 2026-12-22 (migration 037). The multi-parcel text rows were split from the 2027 beyan on 2026-12-22. Slice 2, the "ÇKS hazırla" screen (beyan list in form B layout, çıkarma/ekleme dilekçes against the previous saved beyan, mera never declared, Excel and print; spec `2026-12-22-cks-hazirla-design.md`, doc `14-cks.md`), is live since 2026-12-23 (migration 038); the 2027 beyan from the ÇKS Sheet is saved as the first baseline (161 parcels, parcel ÇKS fields filled). Next: EK-5 taahhütnames and lease contracts with end dates (with v2-c Kira), a form for the parcel ÇKS fields with a "ÇKS'ye dahil" switch (parcel declared by another farmer), an edit screen for ÇKS crop names.

## Out of scope for v1
Changing a job's field or type from the app · WhatsApp API automation · location history or background tracking · verifying completion by position (v2) · harvest yield/trailer data (v2) · XAG APC2 integration (tablet offline) · writing back to Mahsul Planı. (Stock and cost were built manager-only in finance, see 9.)

## Known issues (collected from feature docs)
- `konum_saniye` never reaches the client (7).
- Read copy: Sheet rows with an empty key (`is_id`, `tarla_id`, `makine_id`) are shown by Apps Script but not copied (13).
- Read copy: a duplicate key outside `Is_Turleri` / `Girdiler` (e.g. two rows with the same `tarla_id`) makes that tab's push fail; devices fall back to Apps Script until it is fixed (13.1).
- Undo window measured from different clocks on server and client (4).
- Manager writes not queued offline (6, 8).
- Very large pastes into `Is_Emirleri` may hit the 30 s `onEdit` limit, unmeasured (4).
- Manager-only `tarla-ciz.js`/`olcum.js` are downloaded by drivers (6).
- Finance page and code (no data) cached by the root SW on the device that opens it (9.7, accepted); database answers are never cached since 2026-12-08.
- Windy embed licence holds only for a non-commercial web page; re-check before packaging or commercialising (10).
- Duplicated helpers: `esc` ×7, UUID ×4, haversine ×2, `bugunStr` ×3, `sayi` ×2 with different behaviour.
- Finance slice 1 (9): legacy `.dugme` classes; old panel tabs stay until slices 2–6; kg valuation comes in slice 3; Cari detail shows one "İptal et" per ledger row of a multi-item payment (same operation); loan repayments made via "Öde" are not shown in the old Krediler panel until slice 6.
- UI consistency: parallel button classes, weather/crop emoji, low filter chips, finance pages and app icons not yet themed, no mock mode (11).

## Next refactor candidates
Shared helper module (`esc`, UUID, dates, haversine) · ~~split `app.js`/`arayuz.js` into driver and manager files~~ (done 2026-12-13, door architecture) · fix the known issues above, each with a test.
