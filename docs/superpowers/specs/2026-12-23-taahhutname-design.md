# Taahhütname (EK-5) preparation (design)

Status: approved by the owner 2026-12-23. Door: `cks` (doc `docs/features/14-cks.md`).

## Intent
Before each ÇKS season the manager must know which parcels' land documents (EK-5 taahhütname or kira sözleşmesi) end before the season does, renew them for a chosen period, and print the taahhütnames ready for the muhtar to sign. Today this is done by hand in Word from the beyan and the shareholder lists (Drive "03 Taahhütnameler 2027 › Muhtar Onayı"). The app already holds everything needed: parcels, used areas, shareholders with share areas and TC, rent payees, and since 2026-12-23 each parcel's tasarruf şekli and contract dates (from the 2027 beyan).

## Owner decisions (2026-12-23)
1. Names and TC numbers are printed on the taahhütname, read from the database (shareholders and the farmer).
2. One set of taahhütnames per muhtarlık. Not one document per person, but the same people's parcels in one muhtarlık go on the same page as far as possible (e.g. Mehmet Maltepe's Keşanoğlu parcels on one page); other people's parcels on other pages.
3. Approach A: the document dates stay on the parcel (`tarla_kadastro.tasarruf_sekli`, `sozlesme_baslangic`, `sozlesme_bitis`). Renewing changes them; no document history in the app (old PDFs stay in Drive).
4. A parcel whose kira sözleşmesi ends may be renewed as a taahhütname. Taahhütname suits multi-share land; for single-owner land a kira sözleşmesi is the stronger guarantee (long-term proof of the lease).
5. Kira sözleşmesi (EK-4) printing is the next slice. This slice records its dates and type only.
6. A field's shareholder list holds only the people whose shares the farm works; the others are deleted from the list. No extra flag or rule (owner, 2026-12-23).

## What the Drive examples show (form EK-5, RG 31/8/2025)
- Header "EK-5 (Değişik:RG-31/8/2025-33003)", "TAAHHÜTNAME", İl and İlçe.
- Table of 14 numbered rows: Köy/Mahalle ("Evreşe/Keşanoğlu"), Ada, Parsel, Parsel alanı (m²), Hisse alanı (m²), hissedar Adı-Soyadı, TC.
- Fixed text with the period "… üzerinde 01/10/2026 tarihinden 30/09/2030 tarihine kadar yaptığım tarımsal faaliyetin …", then "…/…/20…".
- "Taahhüt Eden Çiftçinin": TC, Adı Soyadı, the sentence on all shares with "Evet ☒ / Hayır ☐", İmzası.
- Muhtar block: "<Mahalle> Mahalle Muhtarı | Aza", Adı Soyadı, İmza/Mühür; then the fixed "Bu belge;" notes.
- Evet (the whole parcel is used): parcel rows only, hisse alanı = parcel area, no names. Hayır (part of the parcel): one row per shareholder with name, TC and share area; the köy/ada/parsel cells only on the parcel's first row.
- Evet/Hayır is one box per page, so whole and partial parcels never share a page. Example Hayır page: 208/226, 189/60, 208/212 together (same family shareholders).
- Hayır rows list only the shareholders whose shares the farm works, each with their own legal share area (not a split of the used area). Example 135/39 (Çeşme): the field has 26 heirs in the database (shares adding up to the whole 8.333 m²), the taahhütname lists 13 of them (198, 347, 463 m²), adding up to the used 3.700 m².

## Goals
- A "Taahhütnameler" part of the ÇKS screen for the selected season listing every sown parcel that needs a document, with its state.
- Renew selected parcels: type, start date, years → dates saved on the parcels; the beyan then shows the same dates.
- Print EK-5 pages for selected parcels, grouped as decided, A4 portrait, through the existing print box (PDF via the browser).

## Non-goals
- EK-4 kira sözleşmesi and muvafakatname printing (next slice).
- Document history, numbering, scanned copies.
- Any link to e-Devlet, the ministry or the muhtarlık.
- Editing shareholders or TC here (done in the field card and the person list).

## Anti-goals
- A TC or name reaches the driver side, the repo, the Sheet, logs or the device cache.
- A wrong grouping that puts different owners' partial parcels on one page while the owner expects them apart.
- A renewal silently changes parcels the manager did not tick.

## Behaviour

### List (ÇKS screen, new section "Taahhütname ve kira sözleşmeleri")
- Rows: parcels with durum beyan/ekle in `cks_hazirla(yil)` whose tasarruf şekli is Taahhütname or Kira (from the parcel, or the yönetim türü default). Kendi Malı is not listed.
- State per row:
  - "Geçerli · bitiş 30.09.2030" when the document covers the season.
  - "Yenilenmeli" when bitiş is before 31 August of the season year (the season ends then), or the start is not before that day.
  - "Belgesi yok" when no dates are stored.
- Default tick: rows that are "Yenilenmeli" or "Belgesi yok". Sorted by muhtarlık, then person.
- Each row shows: muhtarlık, ada/parsel, tarla name, person (rent payee, else shareholders), Evet/Hayır, type, dates, state.
- A "Kontrol et" list under it: Hayır parcel with no shareholders; shareholder without TC; farmer person not set.

### Renew ("Seçilenleri yenile")
- Form: type (Taahhütname / Kira sözleşmesi), start date (default 1 October of the year before the season), years (1–5 for taahhütname, the form allows at most 5; 1–10 for kira), end shown = start + years − 1 day (01.10.2027 + 4 → 30.09.2031).
- Suggested type per row: Kira sözleşmesi when the field has at most one shareholder and the whole parcel is used; otherwise Taahhütname. The form uses one type for all ticked rows; mixed suggestions are shown as a note.
- Confirm with `Arayuz.onayAc` naming the count; one database call updates exactly the ticked parcel ids. Then the list reloads.
- Kira chosen: dates saved; the message says EK-4 printing comes later.

### Print ("Taahhütnameleri yazdır")
- Prints the ticked Taahhütname rows using their stored dates (renew first if needed; rows without dates are skipped with a message).
- Page grouping, in order: muhtarlık (köy + mahalle) → Evet / Hayır → period (start, end) → person.
- Evet or Hayır (builder's call, same rule as "Tapunun tamamı" in 3.4): Evet when kullanılan and tapu alanı differ by less than 1 m²; otherwise Hayır. A parcel without tapu alanı goes to "Kontrol et".
- Person key: Evet pages use the field's active rent payees (`tarla_kira_alicilari`), names sorted; if none or not readable, the field name (and a "Kontrol et" note when payees cannot be read). Hayır pages use the set of the parcel's printed shareholders.
- Evet pages: one row per parcel; a person's parcels fill pages of 14 rows.
- Hayır pages: rows per shareholder per parcel. Groups that share at least one person are merged onto one page while the rows fit in 14; a parcel's rows never split across pages unless it alone exceeds 14 (then it continues on the next page, parcel cells repeated).
- Hayır rows: every shareholder of the field (decision 6), hisse alanı = their `hisse_m2` rounded to whole m². A warning in "Kontrol et", printing still allowed, when the shares do not add up to the used area within 1 % (shows where non-working heirs are still listed, e.g. 135/39, 213/51, 169/53), when a shareholder has no m² or no TC, or when there is no shareholder.
- Multi-parcel fields: shareholders are stored per field. A Hayır parcel on a field with more than one parcel goes to "Kontrol et" in this slice (today only one field, two parcels with 8–9 m² differences and no share areas).
- Names print as "Fatma URAZ" (surname upper case, Turkish letters), TC as stored.
- Muhtar line: "<Mahalle> Mahalle Muhtarı" when there is a mahalle, else "<Köy> Köy Muhtarı".
- Farmer block from a person chosen in "Dilekçe ve form bilgileri" (new "Taahhüt eden çiftçi" picker → `cks_ayarlari.ciftci_muhatap_id`); name and TC come from that person.
- Areas print with thousands dots ("27.368"); dates as dd/mm/yyyy in the text.

## Data and code
- Migration (next free number at build time; 039 is live, the asistan branch also wants numbers): `cks_ayarlari.ciftci_muhatap_id` (references `muhataplar`, on delete set null); function `cks_belge_yenile(p_ids bigint[], p_tur text, p_baslangic date, p_bitis date)` (security invoker, refuses unknown type, end before start, taahhütname longer than 5 years, empty list; returns the count); function `cks_taahhut_satirlari(p_yil int)` returning one row per listed parcel with its shareholders (name, TC, hisse, hisse_m2) and rent payees as JSON, plus tarla area facts. Manager-only through RLS, as 038.
- Browser: `web/js/cks/cks-taahhut.js` (pure: state, suggestion, grouping, pages, hisse split, HTML), screen part in `cks-ekran.js` or a new `cks-taahhut-ekran.js` if the file passes 400 lines; data calls in `tarla-veri.js`. Print uses the existing `#cks-yazdir` box and A4 portrait.
- The EK-5 fixed texts are regulation text and go in the code verbatim.

## Privacy
- TC and names arrive only through the manager's Supabase session (authorized requests are never put in the service-worker cache, `web/sw.js`), live only in the print box while printing, and are removed after `afterprint`. Nothing is stored in localStorage.
- `web/js/cks/` keeps the gizlilik rule (no finance/database words); the screen loads lazily as today.

## Approaches considered
- **A. Dates on the parcel (chosen by the owner).** Works with today's data, beyan and taahhütname show the same dates, no new table. Cost: no history; two shareholders signing different periods for one parcel cannot be held.
- **B. A document record per taahhütname with its parcels.** Keeps history and per-document periods; more tables, screens and rules than the farm needs now. Can be added later.

## Testing
- SQL: renew updates only the given ids, refuses bad input, non-manager refused; `cks_taahhut_satirlari` lists Taahhütname/Kira parcels of sown fields only, skips mera and Kendi Malı, carries shareholders and payees.
- JS: state boundaries (bitiş 30.08 vs 31.08 of the season year), suggestion, grouping reproduces the Drive Keşanoğlu example (Mehmet Maltepe Evet page 114/33 + 185/79; Hayır page 208/226 + 189/60 + 208/212), 14-row paging, hisse split adds up, name casing, muhtar line.
- Browser: stubbed data page, phone and desktop, print preview A4 portrait; then the owner compares one muhtarlık's pages with the Drive PDF.

## Builder check (2026-12-23)
- Evet/Hayır rule, multi-parcel fields, rent-payee access (`tarla_kira_alicilari` sits behind `finans_kapisi(..., 'finans.kira')`, migration 039): settled above as builder's calls.
- `docs/features/14-cks.md` §14.4 says TC is never printed; decision 1 changes that for the taahhütname. Update the doc (and any test that checks it) in the same commit.
- Which shareholders print: answered by decision 6.

## Left to the builder
- Exact screen layout within the ÇKS screen, file split, function names beyond those above.
- Order of pages within a muhtarlık (suggested: Evet pages first, persons alphabetical).
