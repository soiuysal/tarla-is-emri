# Genel iş: jobs that are not tied to a field (design)

Status: draft for owner approval, 2026-12-21. A project-size change: Sheet, backend, Supabase copy, manager and driver screens.

## Intent and why
A big farm has many jobs that are not field work: hauling fertiliser or water, tidying the store, servicing equipment. Today every work order needs at least one field, so these jobs live in WhatsApp or in someone's head. The owner wants them in the same İşler list, with the same Başla / Tamamla flow, so that "what is open today, who did it" is answered in one place. A job may optionally be given to one person.

## Goals
- Manager İşler: "İş oluştur" asks first: **Tarla işi** (default, today's flow) or **Genel iş**. Genel iş shows no field list.
- Genel iş form: başlık (required), kategori (free text with suggestions: Taşıma, Depo, Bakım, Diğer), açıklama (optional), tarih (required), bitiş tarihi (optional), sorumlu (optional, one active şoför).
- One row per Genel iş in Is_Emirleri, same lifecycle (Yapılacak → Başlandı → Tamamlandı, İptal), same Kayıtlar log, same undo.
- Driver list/card shows it with a "Genel" label and the başlık where a field name would be; Başla / Tamamla and tamamlayan work as today.
- Manager can filter it (iş türü "Genel iş", kategori through the existing Alt tür picker) and reassign or clear the sorumlu later.

## Non-goals / anti-goals
- No assignment for field jobs (the model allows it later; not now).
- No prices, costs, budget or money fields (hard rule 1); no finance link.
- No checklists, photos, priorities, recurring jobs or push messages to the assignee in this version.
- Not a failure if kategori text stays messy: it is free text, matched case-insensitively by the existing Alt tür picker.
- Machine maintenance stays in Makineler (12). A later link "Bakımdan iş aç" is out of scope.

## Approaches considered
- A: widen the work-order target (tarla / makine / yer) in one model. Rejected: field-only columns (ürün, doz, su, tarla kartı) make the form and every screen branch on many cases.
- B: a separate "Görevler" tab with its own table. Rejected by the owner's need for one list; two lists would hide "what is open today".
- C: one İşler list, two job kinds. **Chosen by owner** ("hibrit"). Tarla işi unchanged; Genel iş has only the fields it needs.

## Data (proposed)
- Is_Emirleri gets two columns appended to `BASLIKLAR`: `baslik`, `sorumlu` (şoför `ad`). Nothing else new.
- A Genel iş row: `is_turu` = "Genel iş" (new row in Is_Turleri, `girdi_gerekir` Hayır), `tarla` / `tarla_id` / `alan_da` empty, `alt_tur` = kategori, `plan_notu` = açıklama (already driver-visible), `bitis_tarihi` as today.
- Ordinary Tarla işi pickers and the Sheet dropdown must not offer "Genel iş" as a field-job type.

## Backend (proposed)
- New write action `genel_is_olustur` (manager only) through `yaziEylemi_`: LockService, `istemci_islem_id` dedupe, `{ok, hata?}`. Validates: başlık 1–80 chars, kategori ≤40, açıklama ≤500, tarih valid, bitiş not before tarih, sorumlu empty or an active şoför. Writes one row and one `is_olustur` Kayıtlar entry.
- `is_guncelle` (manager) accepts başlık, kategori, açıklama, tarih, bitiş and sorumlu for rows whose `is_turu` is Genel iş; `is_iptal` and `isaretle` work unchanged.
- `eylemDurum_` returns for a Genel iş: `is_id, baslik, sorumlu, is_turu, alt_tur, planlanan_tarih, plan_notu, durum…`, `tarla_id` null, no `girdiler`. Driver responses add only `baslik` and `sorumlu`: a deliberate edit of `IZINLI` in `apps-script/test/duman.test.js` (01 §1.5).
- **Driver visibility is decided on the server:** a driver receives a Genel iş only if `sorumlu` is empty (shared pool) or equals their own name. Manager receives all. Nothing hidden is sent and cached on the phone.
- Weather snapshot at completion (`tamamlamaHavasi`) is skipped for rows without a field.
- Supabase read copy (13): `isletme` job table gets `baslik`, `sorumlu` (migration) and must accept empty `tarla_id`; the nightly compare and push paths include the new columns.

## Screens (proposed)
- Manager: "İş oluştur" first screen has two big buttons Tarla işi / Genel iş; Genel iş opens the form above, saving returns to İşler. List rows show the başlık and a "Genel" badge; Excel export puts başlık in the tarla column. Map ignores jobs without a field (shown only in the list; the group summary counts "iş", adds 0 da). Edit sheet gets the same fields.
- Driver: list/card label "Genel" + başlık + açıklama + "Sorumlu: sen" when assigned; no field card, no "yol tarifi", no map pin. Offline queue works as for other jobs.
- Pickers: İş türü shows "Genel iş"; Ürün hides when no job has products (existing rule); Tamamlayan unchanged.

## Constraints
- Rules in the root `CLAUDE.md`: whitelist responses, no data files, Turkish UI, ≥48 px targets, update `docs/features/04`, `01`, `02`, `05`, `06`, `13` and `roadmap.md` with the code.
- Backend deploy follows the shared-deployment rule (merge main, then `clasp push` + `clasp deploy -i`).

## Risks to check during the build
- Every place that assumes `tarla_id` exists: `islerTarlaGore`, tarla detail job lists, `tarla_isleri`, onEdit validation of the Sheet, e-mail on new job (if any), Supabase push mapping, `sofor-liste` / `sofor-kart`, `yonetici-duzenle`, `yonetici-isaretle`, Excel export.
- A şoför renamed or deactivated after assignment: the job must stay visible to the manager and be reassignable.
- Old app versions in drivers' caches receive a Genel iş without a field: they must not crash (cache bump + defensive rendering).

## Left to the builder
- Exact column order, error code names, label wording, suggestion list storage (Ayarlar or fixed list).
