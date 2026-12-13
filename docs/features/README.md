# Feature docs: how to write and maintain them

One file per feature area, numbered `NN-name.md` (two digits, kebab-case English name). Sub-features are numbered `N.1`, `N.2`… as `##` headings. The root `CLAUDE.md` index has one row per file.

## When to edit
- Code change that alters behaviour, a rule or an edge case: update the doc in the same commit.
- New feature area: take the next free number, copy the template below, add a row to the root index. A feature that fits an existing area becomes a new `N.x` section there instead.
- Implemented `docs/superpowers` spec/plan: move its lasting rules here and link the spec under "Design history".
- Never renumber existing files or sections; other docs refer to them (e.g. "see 4.3").

## Style
- English; domain terms stay Turkish (tarla, iş emri, şoför, mahsul, girdi). UI strings are quoted verbatim in Turkish.
- Short bullets, decisions and invariants, not tutorials. Reference `file.gs` / `functionName_`, no code blocks.
- Target ≤150 lines per file. If it grows past that, split into a new numbered file.
- Write what must not break and why; skip what the code already makes obvious.

## Doors
Every feature is a door: one place to enter, everything for that feature behind it (design: `docs/superpowers/specs/2026-12-13-kapi-mimarisi-design.md`).
- A new feature is a new door: backend `apps-script/<door>/` with its own `<door>Eylemleri_()` action table, frontend `web/js/<door>/`, styles `web/css/<door>.css`, a feature doc with **Door** and **Files**, a row in the root index.
- Files: target ≤300 lines, hard limit 400 (`test/boyut.test.js`). Split by screen or by job, not by size alone.
- Business rules live in the backend; the frontend shows and collects. The backend works with no frontend at all.
- Manager-only code and styles load on demand (`Uygulama.betikYukle` / `stilYukle`), never in `web/index.html` or the `web/sw.js` list.
- Privacy rings (hard rules 1 and 7): (1) driver bundle = scripts in `web/index.html` + the `web/sw.js` list, never money, finance or manager-only code; (2) manager-only lazy files, loaded with literal paths (no string concatenation) from manager code only; (3) the `finans` door (`web/finans.html`, `web/js/finans/`), the only place that talks to the finance database, reached from ring 2 only through the bridges in `YONETICI_KOPRULERI`. Guards: `finans/test/gizlilik.test.mjs`, `test/paket-butunlugu.test.js`, `test/sw.test.js` (requests with credentials are never cached).
- A door uses another door only through its global (`Api`, `Arayuz`, …) or its public backend functions; private helpers (`_` suffix) of `platform` and `veri` are shared, other doors' are not.

## Template
```
# N. Feature name

**Purpose:** one or two lines: what it does and for whom.

**Door:** folder name, e.g. `makineler`.

**Files:** backend, frontend, CSS sections, tests.

**Depends on:** Sheet tabs, API actions, Supabase tables, other feature docs.

## N.1 Sub-feature
- Rule / edge case (`file:function`).

## Known issues
- Also list in docs/roadmap.md.

## Design history
- docs/superpowers/specs/... , plans/...
```
