# ÇKS hazırla: beyan listesi ve fark dilekçeleri

Date: 2026-12-22. Owner decisions from the chat with Iso (manager). Follows `2026-12-22-coklu-parsel-design.md` (parcels per tarla, live as migration 037).

## Intent
Every season the farmer declares to ÇKS (Çiftçi Kayıt Sistemi) the parcels they will sow and the crop on each. Iso wants the app to produce, from data already in it (parcels + the season's crop plan):
1. the beyan list in the layout of the official form "B- Arazi Bilgileri" (one block per köy/mahalle), as Excel and as PDF;
2. the two dilekçes for differences with last season's beyan: removal ("çıkarma/iptal") and addition ("ekleme").

It must work for other farms too (generic), without İlçe Tarım's pre-filled list (it usually comes on paper; integration with the ministry or Ziraat Odası needs a partnership, out of scope). No overengineering.

## Goals
- Button "ÇKS hazırla" in Tarlalarım (manager only). Pick a season (default: the current one, `Arayuz.sezonYili`).
- Beyan: every parcel (`tarla_kadastro` row) of every tarla that has a crop in `tarla_mahsul_gecmisi` for that year, grouped by köy/mahalle, sorted by ada then parsel (numeric where possible).
- **Mera parcels never go into the beyan** (Iso: "önemli olan mera alanlarını dahil etmiyor olmak"). A parcel is mera when its `tapu_cinsi` contains "mera" (case-insensitive, Turkish lower-casing). They are listed under "Beyana girmeyenler" with the reason.
- Differences against the **saved beyan of the previous year** (`cks_beyanlari`, see below):
  - in last year's beyan, not in this year's → çıkarma dilekçesi;
  - in this year's, not in last year's → ekleme dilekçesi.
  - Match key: köy + mahalle + ada + parsel, normalised (trim, Turkish upper case, collapse spaces, "/" and "-" variants).
  - Every row in both dilekçe lists has a checkbox (default ticked) so Iso can drop wrong suggestions (last year's ÇKS had data errors). A free-text "Ek açıklama" box is printed above the closing line (e.g. a hisse correction paragraph like in the 20.11.2026 dilekçe). Neither is saved.
- Outputs: "Excel indir" (.xlsx) and "Yazdır / PDF" (browser print, "PDF olarak kaydet"). Beyan and each dilekçe can be printed separately.
- "Beyanı kaydet": snapshots this year's beyan rows into `cks_beyanlari` (replacing that year's rows). Next season compares against it. Confirm with `Arayuz.onayAc`.
- Warnings ("Kontrol et") shown on screen, not printed: tarla with a crop but no parcel; parcel with empty ada or parcel; parcel with no kullanılan alan (left out of the beyan); crop with no ÇKS name in `cks_urun_adlari`.
- First data (one-time, by Claude, not in the repo): import Iso's Sheet "ÇKS 2027 Beyan" as the saved 2027 beyan, and fill the new per-parcel ÇKS fields from it. Acceptance test: the computed 2027 beyan equals the imported one except for real data differences, which are listed for Iso.

## Non-goals (this slice)
- Taahhütname (EK-5) and kira sözleşmesi (EK-4) documents, expiry reminders and renewal: next slice (Iso: "sonra kira sözleşmeleri ve taahhütnamelere bakarız"). This slice only stores the contract dates per parcel because the beyan form prints them.
- Importing İlçe's list, ministry integration, e-Devlet.
- Editing the ÇKS crop-name table from the UI (seeded by migration; Claude edits on request). Known issue.
- Driver side: nothing.

## Constraints
- Hard rules in `CLAUDE.md`. Manager only: tables with RLS `yonetici_mi()`, scripts lazy-loaded (`Uygulama.betikYukle`), never in `index.html` or `sw.js`.
- **TC numbers never leave the database.** The form's "Arazi Sahibinin TC / Vergi No" column and the dilekçe's "T.C. Kimlik No" line print empty (dotted) for handwriting. Iso did not object to this default.
- No build, no npm runtime deps: the .xlsx writer is a small vanilla-JS file (stored ZIP, no compression).
- Supabase writes go through `web/js/tarlalar/tarla-veri.js` (the only Supabase bridge for field screens).
- Migration numbers are append-only and contiguous; the asistan branch holds 038–040 (not live). This slice takes the next free number at merge time.

## Data
New columns on `tarla_kadastro` (all nullable, ÇKS values the form needs, filled once from the 2027 Sheet, editable later in the parcel form — not in this slice):
- `tarim_parsel_no` text, `pay` integer, `payda` integer, `sulu` boolean (true = Sulu, false = Kuru, null = blank), `tasarruf_sekli` text ("Kendi Malı", "Kira", "Taahhütname", ...), `sozlesme_baslangic` date, `sozlesme_bitis` date.
- Default for an empty `tasarruf_sekli`: from `tarlalar.yonetim_turu` (kendi_yeri → "Kendi Malı", icar → "Kira", musterek → "Taahhütname").

New tables (manager only):
- `cks_beyanlari`: one row per declared parcel per year: yil, koy, mahalle, ada, parsel, parsel_alani_m2, pay, payda, kullanilan_m2, vasif, tarim_parsel_no, urun, tasarruf_sekli, tarla_id (nullable). No TC column.
- `cks_urun_adlari`: mahsul (+ optional cins) → ÇKS name, e.g. Buğday → "BUĞDAY / EKMEKLİK", Ayçiçeği → "AYÇİÇEĞİ / YAĞLIK", Kanola → "KOLZA / KANOLA", Domates → "DOMATES / SOFRALIK". Arpa: name to confirm with Iso.
- `cks_ayarlari` (single row): il, dilekçe makamı (default "GELİBOLU ZİRAAT ODASI BAŞKANLIĞINA" is data, not code), çiftçi adı, adres. Edited on the ÇKS screen.

Business rule in the backend: SQL function `cks_hazirla(p_yil)` returns one row per parcel with a `durum`: `beyan` (declared and in last year), `ekle`, `cikar`, `girmez` (mera), plus `uyari` text. Security invoker, so RLS applies. `cks_beyan_kaydet(p_yil)` does the snapshot in one transaction.

## Decisions from the builder check
- Areas (read off the 2027 Sheet): "Parsel alanı" = `tapu_alani_m2`; "Kullanılan alan" (da, m²) = `kullanilan_alan_m2` as stored (not computed from pay/payda: 175/31 is 1/1 but 7.734 → 7.725); the farmer's own "Kullanılan alan (çiftçi beyanı)" column prints empty, as in the Sheet; the dilekçe's "Kayıtlı alan" = kullanılan alan. `cks_beyanlari` keeps both areas.
- Contract dates on the parcel (my call): they are "what was declared on the beyan", a print field for this slice. The next slice (taahhütname/kira) decides the single record together with `kira_sozlesmeleri.baslangic/bitis` and may replace these columns.
- Mera in last year's beyan (my call): `cikar`, so it goes into the çıkarma dilekçe (it should not have been declared). The 2027 Sheet has no mera rows, so the import drops nothing.
- Partly sown tarla (my call): the crop is per tarla, so all non-mera parcels of a sown tarla are declared; a parcel that is not worked is split into its own tarla or its kullanılan alan set to empty (it then shows as a warning and is left out). Known limitation.
- "Not sown" crop values (my call): any crop row counts as sown; a crop without a ÇKS name shows a warning and prints its own name upper-cased. Arpa's ÇKS name: ask Iso.

## Output layout
- Beyan, per köy/mahalle block: header "İl Adı / İlçe Adı / Köy Adı: KÖY / MAHALLE" and season year; columns as the official form: Sıra, Tapu (X), Keşif No, Keşif Tarihi, Ada, Parsel, Parsel alanı (da, m²), Pay, Payda, Kullanılan alan (da, m²), Vasıf, Tarım parsel no, Kullanılan alan (çiftçi beyanı), Ürün, Ekim/Dikim tarihi, Son hasat, Sulu/Kuru, Arazi sahibi TC (empty), Tasarruf şekli, Sözleşme başlangıç, Sözleşme bitiş; "Toplam" row; closing statement and "Adı Soyadı / TC / Vergi No (empty) / İmza".
- Areas: da = floor(m²/1000), m² = remainder, as in the form.
- Ürün: ÇKS name of sira 1; a sira-2 crop is appended as " + NAME (2. ürün)". Ekim tarihi printed only when it is not after today (a planned spring date stays empty).
- Dilekçe: date, makam, "Konu", one intro sentence (çıkarma: "… parsel … üretim yılı itibarıyla tarafımca işlenmemekte olup … beyanıma dahil edilmemiştir. … çıkarılmasını (iptalini) arz ederim."; ekleme: the mirror sentence), table Sıra, Köy/Mahalle, Ada, Parsel, Parsel alanı, Pay, Payda, Kayıtlı alan, Tarım parsel no, Tasarruf şekli, TOPLAM, Ek açıklama, "Gereğini bilgilerinize arz ederim.", name, İmza, T.C. Kimlik No (dotted), Adres, Telefon (dotted).

## Approaches considered
- A (chosen): compute from our own parcels + crop plan; compare with our saved previous beyan. Works for any farm with no İlçe input; errors are fixed by unticking rows.
- B: paste İlçe's pre-filled list each season and compare with it. Most accurate, but İlçe's list comes on paper; kept as a possible later input into the same `cks_beyanlari` table.
- C: no comparison, print the list only. Leaves the dilekçes to hand work, which is what Iso wants removed.

## Left to the builder
- Screen layout within `docs/features/11-ui-guidelines.md`; where the "ÇKS hazırla" button sits in the Tarlalarım top row.
- Exact print CSS (A4 landscape for the beyan, portrait for dilekçes).
- New feature doc `docs/features/14-cks.md`, door `cks` (`web/js/cks/`, `web/css/cks-yonetici.css`).
