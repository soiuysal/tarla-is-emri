# Dashboard report e-mail Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans.

**Goal:** Send the approved dashboard layout. **Spec:** `docs/superpowers/specs/2026-12-11-gun-sonu-pano-design.md`

## Review Focus
- Field or driver name containing `<`: escaped.
- Map or weather failure: mail still goes.
- Field without geometry; many fields (map URL length).
- Test send does not move the marker.

## Task 1
- [ ] Tests in `apps-script/test/gun-sonu.test.js`; see them fail.
- [ ] `GunSonuRaporu.gs`: builder also returns `veri`; send outside the lock; `gunSonuOrnekGonder()`.
- [ ] `GunSonuSablon.gs`: `gunSonuHtml_(veri, hava, haritaVar)`.
- [ ] `GunSonuGorsel.gs`: `gunSonuHaritaNoktalari_(isler, tarlalar)`, `gunSonuHarita_(noktalar)`, `gunSonuHava_(gun)`.
- [ ] Preview, docs 4.7, tests, commit, deploy.
