# Finance navigation: "Özet", panel tiles, one-step back

Discussed with the owner on 2026-12-21. Status: **approved by the owner** (mockup shown in chat). Small change, UI only, no SQL.

## Why
- The top-left "← Fieldmate" link leaves finance from every screen. Inside a panel the owner expects it to go one step up and lands on the Fieldmate home instead.
- "Paneller" is a long list: 7 headings, 11 rows, most headings repeat their single row ("Kira → Kira"). It reads as cluttered on a phone.

## Owner decisions (2026-12-21)
1. The top-left link goes one step up. Only the home screen leaves finance ("← Fieldmate").
2. "Paneller" becomes tiles in two columns, each with an icon, the panel name and a short note saying what is inside.
3. Two-screen panels open as one tile with a small switch on top ("Harcamalar | Kalemler").
4. The home screen is named "Özet" (bottom bar and header). The bottom bar stays two tabs: Özet · Paneller.

## Tiles (order, name, note, screens)
- Harcama: "Alımlar ve fiyat geçmişi" (Harcamalar = `harcama`, Kalemler = `kalemler`)
- Gelir: "Satışlar ve destekler" (Satışlar = `satislar`, Gelirler = `gelirler`)
- Kira: "Sözleşmeler ve ödemeler" (`kira`)
- Stok: "Depoda ne var" (`envanter`)
- Kredi: "Krediler ve taksitler" (`krediler`)
- Borç-alacak: "Kime borç, kimden alacak" (Cari = `cari`, Nakit = `nakit`)
- Kâr-zarar: "Ürün başına maliyet" (`maliyet`)

## Approaches considered
- A. Tiles + one-step back, bottom bar unchanged (picked by the owner from the mockup).
- B. More bottom-bar tabs (Özet, Harcama, Borç-alacak, Paneller): faster for frequent screens, but the owner did not name a most-used screen; can be added later.
- C. Side drawer like the manager app: hides the panels behind a tap, adds a second navigation pattern to finance.

## Rules
- Header on a panel screen shows the tile name (e.g. "Harcama" for Kalemler too); the switch shows which screen is open.
- Back target: Özet → Fieldmate (`index.html`); Paneller → Özet; a panel screen → the screen it was opened from when that was Özet (ring slice, "Tümü ›"), otherwise Paneller. Switching inside a panel keeps the target. Direct address or reload → Paneller.
- Routes stay the same (`#ana` stays the home route; `#ozet` already redirects to it).
- Icons: inline line icons in `finans.html` (same style as the menu icons in `index.html`: 24 grid, stroke 2, round caps), one colour (`--marka` on `--marka-acik`). No emoji, no hex outside `tema.css`.
- Touch: each tile and switch button ≥48 px; note text ≥14 px; fits 375 px with no horizontal scroll.
- Panel contents (Kira, Krediler, ...) are not changed here; they are redesigned in their own slices.

## Left to the builder
- Exact icon drawings, tile spacing, switch styling within the tokens above.
- Back-target logic lives in a small pure module with node tests; the shell renders header, switch and tiles.
