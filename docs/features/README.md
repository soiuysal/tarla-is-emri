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

## Template
```
# N. Feature name

**Purpose:** one or two lines: what it does and for whom.

**Files:** backend, frontend, CSS sections, tests.

**Depends on:** Sheet tabs, API actions, Supabase tables, other feature docs.

## N.1 Sub-feature
- Rule / edge case (`file:function`).

## Known issues
- Also list in docs/roadmap.md.

## Design history
- docs/superpowers/specs/... , plans/...
```
