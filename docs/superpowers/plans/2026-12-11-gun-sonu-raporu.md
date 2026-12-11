# End-of-day report Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans.

**Goal:** Replace per-completion mails with one daily summary.
**Spec:** `docs/superpowers/specs/2026-12-11-gun-sonu-raporu-design.md`

## Review Focus
- Completion synced after the report: appears in the next one.
- Completion undone before the report: not listed, and alone sends nothing.
- Old unfinished jobs with no activity today: no mail.
- Mail failure: marker not advanced.

## Task 1: Report builder and sender
- [ ] Test `apps-script/test/gun-sonu.test.js` for the Review Focus cases; see it fail.
- [ ] `apps-script/GunSonuRaporu.gs`: `gunSonuRaporuOlustur_(isler, kayitlar, onceki, simdi)` -> `{konu, govde} | null`; `gunSonuRaporuGonder()` (marker: Script Property `GUN_SONU_SON_RAPOR`); `gunSonuRaporuKur()` (daily trigger, 20:00).
- [ ] Remove `epostaBildirGonder_`; add menu item and `gun_sonu_raporu` default.
- [ ] Update docs 02, 04, 06, roadmap. Run all tests, commit, deploy.
