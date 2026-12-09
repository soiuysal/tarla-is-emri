# 11. Frontend guidelines and playbook

**Purpose:** one place for how Fieldmate screens look, read and behave, so every new or touched screen matches. Read before any UI change.

**Files:** `web/css/style.css` (`:root` tokens), `web/js/arayuz.js` (shared UI helpers), `web/index.html` (dialogs, bottom sheets), `test/arayuz-bicim.test.js`.

**Depends on:** 5 (driver app), 6 (manager app), 8 (PWA cache).

## 11.1 Who we design for
- A driver in the field: sun, phone, dirty or gloved hands, not a software user. The app must need no explanation.
- A manager on a phone, remote, planning and checking. Denser screens are fine; touch rules still apply.
- This is a field tool, not a landing page. Utility beats decoration.

## 11.2 Principles
- One main action per screen state, within thumb reach (bottom). Rare actions go behind a secondary button or menu.
- Driver screens: very few choices, large, one task at a time.
- Status is never colour alone: always a word or icon too.
- One colour means one thing on a screen (status and crop colours must not be mixed on one map without a legend).
- Same thing looks the same everywhere.
- Not for this app: hero sections, parallax, shader or 3D effects, stock photos, decorative gradients or animation, hover-only affordances.

## 11.3 Tokens
- Colours, radii and spacing come from the `:root` variables; add a variable instead of a one-off hex.
- Status: `--kirmizi` Yapılacak, `--sari` Başlandı / Yarım kaldı, `--yesil` Tamamlandı. `--yesil` is also the primary action colour today.
- Text `--metin`, surfaces `--zemin` / `--govde-zemin`, lines `--kenarlik`. Body text ≥14 px, never grey on grey (screens are read in sunlight).
- Radii: 8 px controls, 10 px cards, 20 px chips.
- Overlay layers (z-index): map controls 450–470, bottom sheets 500/501, full-screen detail and driver login 1100, manager form 1150, confirm dialog 1160/1161, toast 1200. A new overlay picks its place from this list.

## 11.4 Components
- Buttons: `.buton` + `.buton-birincil` (main), `.buton-ikincil` (cancel, neutral), `.buton-tehlike` (undo, cancel job, delete). Use these three; do not add button classes.
- Touch height: primary ≥48 px, secondary ≥40 px, ≥8 px between neighbours.
- Chips: `.cip` / `.cip.secili` for filters.
- Bottom sheet: `.alt-sayfa` with `.karti-arkaplan` for cards and short choices.
- Confirmation: `Arayuz.onayAc(message, onConfirm, onCancel)`. Never `window.confirm` (unreliable in installed PWAs). The message names the thing and the effect.
- Destructive actions are never beside the main action without a confirm step.
- Feedback: every tap answers within about 100 ms (pressed state, disabled button or toast via `Arayuz.toastGoster`).
- Icons: one inline-SVG set. Do not add new emoji. Icon-only buttons have a Turkish `aria-label`.
- Forms: show only what is usually needed (one girdi first, add more on demand), visible labels, a computed total next to the save button.

## 11.5 Text and formats
- Plain everyday Turkish with Turkish characters. Buttons are verb + object ("İşi başlat"). Headings name things ("Yarın yapılacak 6 iş").
- Errors say what to do next, never an error code or a raw server string.
- Dates: `Arayuz.tarihStr` ("9 Ara"). Elapsed time: `Arayuz.gecenSureStr`.
- Doses: `Arayuz.dozStr`, never rounded to one decimal (safety: 0,28 L/da is not 0,3). Areas and totals: `Arayuz.sayiStr`, always with a unit (da, kg, L).
- Empty and loading states say what is empty and what to do; never a blank screen.
- Motion ≤200 ms and only to explain a change; respect `prefers-reduced-motion`.

## 11.6 Playbook: adding or changing a screen
- Say who uses it (driver or manager) and what the one main action is.
- Driver or shared file: check hard rules 1–4 and 7 in the root `CLAUDE.md`. Manager-only code is lazy-loaded with `betikYukle()`, never added to `index.html`.
- Reuse tokens, components and format helpers above before writing new CSS.
- Pure logic (formatting, filtering) gets a test in `test/`.
- Check at 375 px: no horizontal overflow, nothing hidden under panels or the safe area, empty, offline and error states.
- The main app has no `?mock=1`: preview with a temporary fetch stub and remove it before committing. Never point test clicks at the real API.
- Precached file changed: bump `ONBELLEK_ADI` in `web/sw.js`.
- Update this file and the feature doc in the same commit.

## 11.7 External design skills
- `tasteskill` (anti-slop skill, installed per machine) targets marketing sites. Borrow only: one system chosen for the subject, real consistent icons, concrete copy, calm interaction, equal edges.
- Do not run its gate or apply its hero, photo, motion or effect rules here.

## Known issues
- Many hard-coded colours (notably `#1565c0`) and several parallel button classes outside the three above.
- Emoji icons still in use; filter chips are lower than 40 px.
- Own palette and icon set not chosen yet (direction: keep status colours, earth / wheat / olive tones for the rest).
- No built-in mock mode for the main app.
- `yonetici-faaliyet.js` still has one `window.confirm`.
