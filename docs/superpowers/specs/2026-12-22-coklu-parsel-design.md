# Multi-parcel cadastre on field detail (design)

Date: 2026-12-22. Approved by the owner in chat the same day. Size: small change.

## Why
- ÇKS work (removal/addition petitions, EK-5 taahhütname) runs per parcel (köy + ada + parsel), but a field (tarla) holds one cadastre row today. 11 fields squeeze several parcels into one text row ("143 / 94-118").
- The owner wants to enter each title deed separately under a field, and to mark whether the whole parcel is worked: that answers the taahhütname "Evet/Hayır" question (whole parcel: no shareholders listed).
- Generic: any farm has fields made of several parcels.

## Goals
- A field has 0..n parcels. Each parcel: ilçe, köy, mahalle, ada, parsel, tapu cinsi, hisseli mi, tapu alanı, kullanılan alan, not.
- "Tapunun tamamı" checkbox per parcel: checked → kullanılan alan = tapu alanı (field locked, follows tapu). Unchecked → typed by hand.
- "+ Parsel ekle" adds an empty parcel form (ilçe/köy/mahalle copied from the first parcel). "Parseli sil" with confirmation.
- One "Kaydet" saves all parcels of the section; a new parcel needs ada and parsel.
- Collapsed summary: one parcel as today; several → "N parsel · 143/36, 143/37 · toplam X da".
- Shareholder pay → m² autofill uses the sum of the parcels' tapu areas.

## Non-goals
- Splitting the 11 multi-parcel text rows (separate data step from the 2027 ÇKS beyan sheet, owner checks the list first).
- ÇKS-only fields (TPN, vasıf, sulu/kuru, pay/payda): come with the ÇKS screen.
- Shareholders per parcel: they stay per field.
- Driver side: nothing changes (drivers never see cadastre).

## Approaches
- **A (chosen):** drop `unique(tarla_id)` on `tarla_kadastro`; one row per parcel. Smallest change, existing data stays valid (each current row becomes parcel 1). A parcel split across two fields is simply written under both and merged by köy+ada+parsel at ÇKS time.
- B: separate parcel table + field–parcel link. Cleaner for split parcels, but two new structures and a harder screen for 1–2 cases.
- C: parcel list as JSON in the single row. Cheap, but area checks and petition tables would parse text.

## Decisions
- Form drops `pafta` and `belge_baglantisi` (empty on all 104 rows). Columns stay in the database; no data loss.
- The checkbox is not stored: it is shown checked when both areas exist and differ by less than 1 m² (81 rows today, e.g. 7515.22 vs 7515), and for a new parcel. Saving with it checked writes kullanılan = tapu exactly.
- Delete of a saved parcel happens at once after confirmation (needs `grant delete` on `tarla_kadastro`, manager RLS unchanged). An unsaved new form is just removed.
- No Sheet change: the Sheet ada/parsel prefill still fills one form when the field has no database parcel.

## Left to the builder
- Migration number, helper names, CSS details following `11-ui-guidelines.md`.
