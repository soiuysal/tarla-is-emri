# Supabase speed step 2: manager reads from the copy (design)

Status: draft for owner approval, 2026-12-21. Builds on speed step 1 (`docs/superpowers/plans/2026-12-13-supabase-hiz-1.md`, feature doc `docs/features/13-copy.md`, `08-offline-pwa.md` §8.5).

## Intent and why
- Step 1 made the job and field lists load in 0.1–0.3 s from the Supabase read copy. The owner was pleased, then measured with `?olc=1` on 2026-12-21 that four manager screens are still slow because they still read from Apps Script:
  - `makine_listesi` (Makineler screen): 7.9 s
  - `bakim_ozet` (red maintenance count in the menu): 5.8–6.4 s
  - `tarla_isleri` (field detail job list): 5.5 s. Worse, the field detail waits for this call before loading the finance parts (`web/js/tarlalar/tarla-detay.js`, `islerSozu.then(detayYukle)`), so every panel fills late, although the finance reads themselves take 40–90 ms.
  - `is_secenekleri` (options for the job create/edit, marking and filter forms): 2.7–4.2 s
- Goal: these four reads answer from the copy in well under 1 s, with the same content as Apps Script. The Sheet stays the record and every write still goes through Apps Script.
- Scope addition `tarla_isleri`: owner 2026-12-21 ("Evet, ekle"), relayed by the coordinating session.

## Goals
- The four reads come from the copy for the manager, with the same answer shape and values as Apps Script (proven by a parity test).
- When the copy is stale or broken, each read falls back to Apps Script exactly like step 1: the screen never stays blank.
- The field detail no longer waits for the job list before loading the finance panels.
- A shadow period first, with its own switch, so the step 1 fast mode is not affected.

## Non-goals
- `makine_detay`, `sofor_makineler` (driver), `bakim_anlatim`, `bakim_resim`: stay on Apps Script (not measured slow, or need Drive).
- Writes, roles (R1–R4), Realtime: later plans.
- The live fallback drill from step 1 remains a separate open item.
- Removing the Sheet's `ada`/`parsel` duplication with finance `tarla_kadastro`: out of scope.

## Anti-goals (a failure even if it works)
- Any of these reaching a driver session, the driver API or driver JS: service phones, `kisiler` contacts, service notes, `ada`, `parsel` (hard rules 1, 4).
- Weakening `api.ayna_yaz`'s forbidden-key guard to let these through.
- A second copy of the maintenance calculation (12.3) written in SQL that can drift from `BakimDurumu.gs`.
- A bug in the new copy parts slowing down the drivers' `durum` read (today any dirty tab makes every copy read fall back).
- The 5-minute checker using up the Apps Script trigger quota (90 min/day for consumer accounts, shared with the day-end report and finance backup).

## Owner decisions (2026-12-21)
- Machine photos come from the Sheet (Apps Script), not the copy.
- Service phones and the Sheet's `ada`/`parsel` may be stored in the database. The owner asked whether the database is safe for them. It is: finance already keeps more sensitive data there (`tarla_kadastro`, people's phones) behind manager-only RLS. The risk is only that drivers sign in to the same project. So these columns go into separate tables that only a manager session can read (see "Sensitive tables"), never into the tables drivers' reads use.
- The service note (`not`) and contact persons (`kisiler`: name, phone, role) go into the same manager-only `ayna_servisler` table as the phones (owner: "Evet, girsin"). No part of the service list then waits on the Sheet.
- Shadow period first (my proposal, stated to the owner, who may shorten it).

## Approaches considered
1. **Rebuild every calculation in SQL from raw copied tabs** (the step 1 way for `durum`). Copy `Saat_Okumalari`, `Bakim_Planlari`, `Bakim_Kayitlari`, `Is_Hizlari`, `Bakim_Anlatimlari` and reimplement the hours estimate (`tahminiSaatler_`), the dekar credit (`dekarKayitlari_`) and the maintenance state (`planDurumu_`, month arithmetic, thresholds) in plpgsql. Trade-off: the most "database-native", reusable for later screens; but a second implementation of the most intricate rules in the app, more columns copied (logbook text), and the largest parity surface.
2. **Push finished answers.** Apps Script computes the whole `makine_listesi` / `bakim_ozet` / `is_secenekleri` answer and pushes it as one row; the `api` function returns that row. Trade-off: trivial SQL and parity by construction; but every relevant write recomputes the full answer, the copy stops being a copy of the Sheet (rows nobody else can reuse), and photo/phone separation gets awkward inside one blob.
3. **Hybrid (chosen).** Simple data is copied as columns and assembled in SQL (machine fields, job types, inputs, drivers, jobs); heavy rules are computed by Apps Script and pushed as small computed tabs keyed per machine or per maintenance item, exactly like `Saat_Sorulari` is today. Trade-off: one calculation (Apps Script) and modest SQL; the computed tabs are day-dependent and need a day check.
- Chosen: 3, my call as builder (the owner talks about outcomes and leaves the how to me). It keeps one source for the maintenance rules, keeps the raw logbook and readings out of the copy, and follows the existing `Saat_Sorulari` precedent.

## Design

### What is copied (all through the existing push paths)
Extend columns of existing mirror tabs (`AYNA_SEKMELERI`, `apps-script/ayna/AynaTanim.gs`):
- `Makineler`: add `ekipman_turu`, `marka`, `model`. Never `foto`, `ic_not`, `ruhsat_dosya_id`, `kitapcik_dosya_id`, `seri_no`, `plaka`, `satin_alma_yili` (not needed by these reads).
- `Is_Turleri`: add `girdi_gerekir`.
- `Girdiler`: add `kategori`, `doz_bugday`, `doz_aycicegi`, `doz_kanola`, `aktif`. Doses per dekar are agronomy, not money.
- `Soforler`: unchanged columns, but the push also stores the Sheet order (`sira`) on the membership, so the driver name list keeps the Sheet order.

New computed tabs (built by Apps Script, pushed whole like `Saat_Sorulari`, readable by the manager only):
- `Makine_Saatleri`, key `makine_id`, one row per machine with an id: `son_saat`, `son_saat_tarihi`, `tahmini_saat` (as `eylemMakineListesi_` computes them today).
- `Bakim_Durumlari`, key `tur|makine_id|plan_id`, one row per entry of `bakimDurumlariOku_()` in its sorted order (`sira`), with `anlatim` (plan has instructions), `makine_id`, `tur`, `plan_id`, `ad`, `durum`, `kalan_saat`, `kalan_gun`, `kalan_dekar`, `aralik_saat`, `aralik_ay`, `aralik_dekar`, `bitis`, and `gun` (the Istanbul day the row was computed for). Not copied: `makine_ad`, `oncelik`, `anahtar` (the e-mail cycle key).

New sensitive tabs (manager only, separate tables and a separate push function, see below):
- `Servisler`, key `servis_id`: `servis_id`, `ad`, `tur`, `telefon` (leading `'` stripped as today), `sofor_gorebilir`, `not`, `kisiler` (parsed by `kisileriOku_` as today).
- `Tarla_Kadastro`, key `tarla_id`: `ada`, `parsel` from the Sheet's `Tarlalar` tab, one row for every row with a `tarla_id` (active or not), values as text like `tarlaKadastroBul_` gives them (`String(cell)`, so empty cells are `''`).

Never copied, unchanged: `Saat_Okumalari`, `Bakim_Planlari`, `Bakim_Kayitlari`, `Bakim_Anlatimlari`, `Is_Hizlari`, `Makine_Belgeleri` and every photo.

### Sensitive tables
- Two tables in `isletme` (e.g. `ayna_servisler`, `ayna_tarla_kadastro`), RLS select only when the caller's scope is `'hepsi'`: `Servisler` needs `hassas.telefon` = `'hepsi'` (drivers have only `'kendi'`) and `makineler`; `Tarla_Kadastro` needs `hassas.kadastro`. Both doors already exist in `isletme.rol_izinleri` (017) with exactly the manager (and accountant for kadastro) rows.
- Written only by a new service-role function (e.g. `api.ayna_hassas_yaz`) that accepts only these two tabs and, per tab, only the listed keys (a positive whitelist). `api.ayna_yaz` and its forbidden-key list stay exactly as they are.
- Never read by `api.durum`, `api.tarlalar` or any function a driver can get an answer from; driver calls to the new functions get `{ok:false, hata:'yetkisiz'}`.
- Not part of the finance backup (`YEDEK_TABLOLARI_`): the Sheet is the record, as for all `isletme` tables.
- Doc and rule wording to update in the same commit: 13.1 "never copied" list (phones and `ada`/`parsel` now only in the two sensitive tables), root `CLAUDE.md` hard rule 2 stays true ("read copy of whitelisted columns").

### New read functions (`api` schema, `security invoker`, manager only)
- `api.makine_listesi()` → `{ok, makineler, servisler, ekipman_turleri, yaklasanlar, kopya_guncel}`: `makineler` as today minus `foto` (rows from `ayna_makineler` + `ayna_makine_saatleri` in Sheet order); `servisler` from `ayna_servisler`; `ekipman_turleri` = the fixed suggestions (`EKIPMAN_TURU_ONERILERI`, held as a constant in SQL; parity catches drift) plus each machine's new `ekipman_turu` in order; `yaklasanlar` from `ayna_bakim_durumlari`.
- `api.bakim_ozet()` → `{ok, sayi, kopya_guncel}`: rows with `durum` in (`geldi`, `yaklasiyor`).
- `api.is_secenekleri()` → `{ok, is_turleri, girdiler, soforler, makineler, kopya_guncel}`: same filters as `isSecenekleri_` / `aktifSoforAdlari_` / `secilebilirMakineler_`. Driver names come from `kisiler` + `uyelikler`; a manager cannot select other people's `kisiler` rows under today's RLS, so a small `security definer` helper in `isletme` returns active driver names in Sheet order only when the caller holds `isler.plan` = `'hepsi'`.
- `api.tarla_isleri(p_tarla_id text)` → `{ok, isler, kadastro, kopya_guncel}`: `isler` = `isletme.durum_isleri` for the manager with the range 1900-01-01…2999-12-31, filtered by `tarla_id`, sorted by `planlanan_tarih` then `is_id`, both descending, compared byte-wise like JS (`collate "C"`); `kadastro` = `{ada, parsel}` from `ayna_tarla_kadastro`; `null` only when no row has that `tarla_id` (as Apps Script: a known field always gets an object, possibly with empty strings). Empty id → `tarla_gerekli`.
- Each answer is current only if the heartbeat is fresh and none of **its own** tabs is dirty; `Bakim_Durumlari`-based answers also need `gun` = Istanbul today, else `kopya_guncel` = false and the device falls back.
- Decoupling: `isletme.kopya_guncel` (used by `durum`, `tarlalar`, `degisiklik_no`) ignores the four new manager tabs, so a failing maintenance push or sensitive push never slows the drivers.
- `api.degisiklik_no` additionally returns `kopya_guncel_yonetici` (heartbeat fresh and no tab dirty at all, new tabs included; a boolean, nothing else). The device uses it for the four new reads instead of `kopya_guncel`, on the cache path too, so a cached manager answer is never reused while one of its tabs is dirty.
- Everything that hard-codes the tab or action lists is replaced in the same migration: the tab → table → door map in `api.ayna_yaz`, `api.ayna_oku` (sensitive tabs included, service role only), the tab lists accepted by `api.ayna_nabiz` / `api.ayna_kirli` if they check names, and both the CHECK on `isletme.golge_farklari.eylem` and the check inside `api.golge_fark` (four new action names).

### Apps Script side
- `aynaSatirlari_` builds the new tabs; `aynaGonder_` sends `Servisler` and `Tarla_Kadastro` to the sensitive push function, every other tab to `api.ayna_yaz`. The three machine computations (`Saat_Sorulari`, `Makine_Saatleri`, `Bakim_Durumlari`) share one read of the machine tabs, `Is_Emirleri`, `Is_Makineleri` and `Ayarlar` per execution (memoised), so pushing all three costs about what `Saat_Sorulari` alone costs today. The 5-minute check already reads `Is_Emirleri`, `Is_Makineleri`, `Makineler`, `Tarlalar`, `Ayarlar` for their own tabs and `Saat_Okumalari`, `Bakim_Planlari`, `Bakim_Kayitlari`, `Is_Hizlari` inside `saatSorulari_`; with the shared read, the only new reads per run are `Servisler` and `Bakim_Anlatimlari`.
- Push after writes (`AYNA_EYLEM_SEKMELERI`): every action that can change hours, dekar or maintenance state also pushes `Makine_Saatleri` and `Bakim_Durumlari`: `tamamla`, `geri_al`, `is_makine`, `is_isaretle`, `is_guncelle`, `is_iptal`, and all machine writes (`saat_*`, `makine_kaydet`, `bakim_*`). `makine_foto`, `makine_ruhsat`, `makine_kilavuz` stay in `AYNA_ETKISIZ_EYLEMLER`. `servis_kaydet` pushes `Servisler`. `tarla_ekle`, `tarla_guncelle`, `tarla_duzenle` push `Tarla_Kadastro`. `basla`, `yarim`, `not_ekle`, `konum` do not (they cannot change these). Raw tabs go first, computed and sensitive tabs last, so a failing computed tab never marks raw tabs dirty (`aynaIt_` stops at the first failure).
- Hand edits: `aynaDuzenlendi` today ignores tabs that are not mirrored. It now also reacts to `Saat_Okumalari`, `Bakim_Planlari`, `Bakim_Kayitlari`, `Bakim_Anlatimlari`, `Is_Hizlari` (push the two computed tabs) and to `Servisler`, `Tarlalar`, `Ayarlar`, `Is_Emirleri`, `Is_Makineleri` as applicable.
- 5-minute check: new tabs included (hash compare); `Bakim_Durumlari` is also pushed when the Istanbul day changed, like `Saat_Sorulari`. Nightly compare covers all new tabs (`api.ayna_oku` learns them).
- New manager GET action `makine_fotolari` → `{ok, fotolar: {makine_id: foto}}` (machines with a photo only), so the fast list can fill avatars from the Sheet.
- Behaviour change (my call): Apps Script `isSecenekleri_` today returns every row, duplicates included. It will keep only the last row per `is_turu` / `girdi_adi`, deduplicating **before** the `aktif` filter, exactly like the copy (`aynaSonSatirKalir_`) and `EylemDurum.gs`. A duplicate typed in the Sheet then shows once in both sources. `isOlusturDogrula_` uses the same function, so job creation validates inputs against the last row too (`girdi_gerekir` stays form-only, as today). Tested on both paths.

### Device side
- `web/js/platform/veritabani.js`: `RPC_ADLARI` grows by the four names (manager-only functions; a driver call is refused by the database). `finans/test/gizlilik.test.mjs` is extended deliberately to the new list.
- `web/js/platform/api.js`: `OKUMA_KAPILARI` gets `makine_listesi: ['makineler', 'ayarlar']`, `bakim_ozet: ['makineler', 'ayarlar']`, `is_secenekleri: ['isler', 'makineler', 'ekip', 'ayarlar']`, `tarla_isleri: ['isler', 'makineler', 'tarlalar', 'ayarlar']` (`ayarlar` because every answer carries the switch; `makineler` for `tarla_isleri` because job rows carry machine use from `Is_Makineleri`; the `Tarla_Kadastro` tab bumps `tarlalar`; computed and `Servisler` tabs bump `makineler`). Params: `tarla_id` → `p_tarla_id`.
- Second switch: Ayarlar `yonetici_okuma_kaynagi` (`sheet` default / `golge` / `supabase`), copied in `Ayarlar`, carried by all four answers from both sources and stored on the device separately from `okuma_kaynagi`. `durum`/`tarlalar` keep following `okuma_kaynagi`.
- Shadow comparison ignores `foto` (Apps Script answer only) and `kopya_guncel`.
- Makineler screen: when the answer has no photos (copy), it calls `makine_fotolari` once and fills the avatars; the first letter shows meanwhile. The Apps Script fallback answer still has `foto` and needs no second call.
- Field detail: the finance panels load at once, not after the job list; the cadastre form is filled when both the finance row and `kadastro` are known (today's precedence: finance row first, then the Sheet's `ada`/`parsel`).
- Bump `ONBELLEK_ADI` in `web/sw.js`.

### How parity is proven
- Parity test (new file next to `finans/test/ayna-esitlik.test.mjs`, same fake Sheet and PGlite approach): one fixture with tractors, a trailer and implements (active, inactive, sold, one without id excluded like today), readings incl. voided ones, approved and proposed plan items with hour, month and dekar intervals, logbook entries incl. voided ones and entries without hours, inspection/insurance/warranty dates (expired and near), instructions for some plan items, work speeds, completed jobs with machines shared by two drivers, Ayarlar thresholds, services with contact persons, fields with and without `ada`/`parsel`, a renamed field, job types and inputs with inactive and duplicate rows. Then for the manager: `eylemMakineListesi_()` minus `foto` deep-equals `api.makine_listesi`; `eylemBakimOzet_()` = `api.bakim_ozet`; `eylemIsSecenekleri_()` = `api.is_secenekleri`; `eylemTarlaIsleri_` = `api.tarla_isleri` for several fields, an unknown id and an empty id. Ignored: `kopya_guncel`, `yonetici_okuma_kaynagi` must match. Run at a fixed real time-zone "today" as step 1 does.
- Privacy tests: a driver session gets `yetkisiz` from all four functions and zero rows from the two sensitive tables; `api.ayna_yaz` still refuses `telefon`/`ada`/`parsel`; `api.ayna_hassas_yaz` refuses any other tab or key; no driver-reachable function reads a sensitive table; payload tests (`ayna-satirlar`) check every new tab's keys against its whitelist.
- Scope test (`ayna-eylem-kapsami`): each write action that can change the computed tabs lists them.
- Live: nightly compare per tab (includes the new tabs), then the shadow period with `golge_fark` reports for the four reads.

## Rollout (each step with the owner, in Turkish)
Each live step needs Iso's yes. Order revised 2026-12-22 after the whole-branch review.

0. **Baseline.** Record today's total trigger time (Apps Script → Executions, all triggers) and the current `get_advisors` findings (security + performance). Do not merge or push `main` yet.
1. **Database.** Run `select ascii(E'\v')`: it must give 11 (036 trims with `\v`; any other value: stop, do not apply). Then apply migrations 035 and 036 at a quiet moment with a short `lock_timeout`. Check: no new advisor findings, drivers still fast, and the heartbeat still moving after 10 minutes on the old backend. The migrations are additive, so no rollback is needed; never remove them while the new backend is live.
2. **Merge and frontend.** Merge to `main` and push (after comparing with any other session that shares the deployment). This also publishes the frontend; the switch stays `sheet`. Check the Makineler list with photos and the field detail in the real app. Rollback: revert `web/` with a **new** cache name (`ONBELLEK_ADI`), never an old one.
3. **Backend.** `clasp push`, then `clasp deploy -i <existing id>` from the updated main checkout, then the menu "Kopyayı baştan kur" once (needed: the `Soforler` hash is unchanged, so `sira` would stay empty). Check: all 14 tabs pushed and clean in `isletme.ayna_durumu`, `uyelikler.sira` filled, drivers fast. Rollback: `yonetici_okuma_kaynagi` = `sheet`, push and deploy the old code, then "Kopyayı baştan kur" (the old code does not recognise the timestamp dirty marks).
4. **Quota gate, a day later.** The SUM of `aynaKontrol`, `aynaDuzenlendi` and all other triggers against 90 min/day, compared with step 0. If it gets close, the computed tabs move to every 15 minutes in `aynaKontrol` (writes and edits still push them at once): a separate small change with its own test.
5. **Shadow period.** Iso adds the row `yonetici_okuma_kaynagi` = `golge` to Ayarlar. After a few days of normal use: zero `golge_farklari` rows (or each explained and fixed) AND `?olc=1` shows the four reads as `[golge]` without `hata`. Neither shows a stale copy: that comparison is skipped silently (`kopya_guncel` false, no `hata`). So also check now and then that no tab is `kirli` in `isletme.ayna_durumu`.
6. **Fast mode.** `yonetici_okuma_kaynagi` = `supabase`. With `?olc=1` all four `[vt]` are under 1 s without `yedek`. A fallback of about 5 minutes after Istanbul midnight is expected. Rollback: `sheet`. Update `docs/roadmap.md`.

Why the order matters: with the old schema the heartbeat refuses the new tab names, so after 10 minutes every driver falls back to Apps Script. `clasp push` alone can cause this, because triggers run the pushed code, not the deployed version.

## Left to the builder
- Exact table, function and file names; whether the tab → table → door map in `api.ayna_yaz` / `api.ayna_oku` becomes a small lookup table instead of a longer `values` list.
- Where the memoised machine read lives and how it is reset per execution.
- How `sira` reaches `uyelikler` (new column) and the definer helper's exact checks.
- Splitting the parity fixture if a file would pass 400 lines.

## Known risks
- Write-time push gets longer for machine and completion writes (computed tabs). Bounded by the shared read; drivers' writes are queued, so they do not wait on screen.
- Between Istanbul midnight and the first 5-minute run, maintenance reads fall back to Apps Script (day check): correct but slow for at most 5 minutes.
- `EKIPMAN_TURU_ONERILERI` now lives in two places; the parity test fails if they differ.
