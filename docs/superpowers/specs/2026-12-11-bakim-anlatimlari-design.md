# Illustrated maintenance instructions ("Nasıl yapılır?")

Status: approved by the owner 2026-12-11. Small change on top of machinery (`docs/features/12-machinery.md`).

## Intent
The owner wants to tap a maintenance item and read, in Turkish, how the job is done, with the manual's figures.

## Goals
- A "Nasıl yapılır?" button on each plan item that has instructions, in the machine card's Bakım planı and in the Bakım tab.
- Page shows: what is needed (fluid, quantity, part), numbered steps, warnings, figures with captions, manual page numbers.
- Content for all MF 5455 items (P0001–P0008, P0017–P0025).

## Non-goals
- Driver access, AI chat, in-app editing of instructions, Landini (no manual yet).

## Anti-goals
- A step, quantity or torque value that is not in a manual. Where the manual gives none, say so; where it says dealer work, mark the job "Servis işi".

## Constraints
- Root `CLAUDE.md` hard rules. No manual text, figures or Drive ids in the repo (public, copyrighted).
- New actions are manager only; nothing added to driver responses.
- Instructions are fetched when opened, never cached on the device (as the rest of Makineler).

## Approaches
1. Turkish text plus figures inside the app (chosen by the owner). Most work.
2. Turkish text only. Faster, but grease points and drain plugs are hard to find without pictures.
3. Link to the English PDF. Cheapest; the owner has to search the page.

## Design (builder's calls)
- New Sheet tab `Bakim_Anlatimlari`: `plan_id`, `gerekenler`, `adimlar`, `dikkat`, `sayfalar`, `resimler` (Drive file ids with captions). One row per plan item.
- Figures: cut from the manual pages as small images, stored in a subfolder of "Makine Kitapçıkları".
- Two manager GET actions: one returns an item's instructions; one returns one image, only if its id is listed in the tab, so no other Drive file can be read through it. Plan lists carry a flag saying whether an item has instructions.
- Operator manual first; the workshop manual only for detail the operator manual lacks, with its page given.
- Content is written in a work session and loaded into the Sheet; the owner corrects it there if needed.

## Acceptance
- On the phone: open "Motor yağı + yağ filtresi" and the greasing item; text and figures show, page numbers match the PDF.
- A driver token gets nothing from the new actions (test); `finans/test/gizlilik.test.mjs` still passes.
