# App shell: side menu, map home with summary drawer (design)

Brainstormed with the owner on 2026-12-11. Status: design, not built.

## Intent and why
- The manager app keeps growing: Tarlalarım, İşler, Şoförler, Makineler, soon Finans, later more. Today these hang off two tab rows and buttons squeezed into the top bar, and the map is covered by tools the owner rarely uses ("Sheet'i aç").
- The owner wants a calm, efficient app: the map is the home screen, every other section opens from a side menu, and the menu never stands in the way.
- The driver app will later be "the manager app, simplified", so the structure must serve both roles. The pilot keeps going meanwhile: the driver screen is not changed in this work.
- Commercialisation is the long-term goal: adding a section must be cheap and not need another round of top-bar patching.

## Goals
- One shell (top bar, side menu, screen switching) used by the manager now and the driver later.
- Map as home with a summary drawer (özet çekmecesi) built from the end-of-day report's numbers.
- Every section reachable from the menu in one tap; the phone's back button works.
- Good on phone and on computer for the manager.

## Non-goals
- No change to the driver screen in slices 1–3 (pilot running; slice 4 after the pilot).
- No new data, no prices or costs in the summary, no new backend service.
- No redesign of the screens themselves (İşler, Şoförler, Makineler keep their content); only where they live.
- Finans stays its own page (`finans.html`, own login); the menu only links to it.

## Anti-goals (would be a failure even if it works)
- Menu that stays open over the screen after choosing an item (xFarm does this on phones; the owner explicitly does not want it).
- Menu rows that do nothing yet: no locked, "PRO" or "yakında" rows.
- Anything manager-only (menu rows, words like "finans") reaching driver files or the SW cache.
- Switching sections becomes slower than today (each switch must not refetch the map or `durum`).

## Constraints
- Root `CLAUDE.md` hard rules 1–7; `web/CLAUDE.md`: no framework, no build, classic scripts, manager code lazy-loaded with `betikYukle()`, never in `index.html` or `sw.js`.
- `finans/test/gizlilik.test.mjs` scans every `web/js/*.js` and `web/*.html` (except `finans.html`) for "finans"/"supabase"; files allowed to break this must be listed in `YONETICI_KOPRULERI` and stay out of `index.html` and `sw.js`.
- `docs/features/11-ui-guidelines.md`: touch ≥48 px, tokens from `tema.css`, three button classes, `Arayuz.onayAc`, Turkish copy, motion ≤200 ms with `prefers-reduced-motion`, z-index slots, 375 px check.
- Bump `ONBELLEK_ADI` when a precached file changes.
- Manager URL is `?y=<token>`; the token is also kept in `localStorage` (`oturum.js`), so `index.html` without the query still opens the manager.
- `durum(tumu)` takes ~5 s; it is already prefetched in the background (`app.js` `faaliyetKur`). The shell must keep that.

## Approaches
- **A. One shell with screen registry and hash routes (picked by the owner).** A small driver-safe shell module owns top bar, drawer, routing (`#isler`, `#soforler`, …) and the Android/browser back button. Each section registers itself; manager sections register from a lazy-loaded manager file. Clean, extendable, same shell for the driver later. Most work; done in slices.
- **B. Drawer on top of today's DOM.** The menu just clicks today's buttons; özet added to Tarlalarım. Fast, but two tab bars remain, back button does not return to the map, every new section needs the same patch again.
- **C. One HTML page per section (like `finans.html`).** Simple URLs, but each switch reloads the map and `durum` (slow Apps Script), and offline caching gets harder.
- Owner chose A on 2026-12-11: sections will keep growing and the driver app will reuse it; B would be redone in months, C would feel slow every day.

## Decided by the owner
- Home = map ("gösterge paneli gibi"), everything else from the menu.
- Map tools stay on the map: Tarla ekle (çiz), Seç, Ölç.
- "Sheet'i aç" leaves the map (owner hardly uses it); it moves to the menu's bottom group.
- Phone: menu slides in from the side, does **not** cover the whole screen; tapping an item closes the menu and opens that screen.
- Summary drawer under the map; pushing it down closes it **completely** (no strip left), map goes full screen.
- Summary content comes from the end-of-day report (`apps-script/GunSonuSablon.gs`).
- Manager uses phone and computer both; drivers mostly phone.
- Driver app = simplified manager app, same structure later.
- 2026-12-12, refining 6.1 (2026-12-11): the home map keeps showing crop colours only, never job status colours. Job status appears only in the summary drawer, which is separate from the map and can be fully closed. Slice 2 rewrites 6.1 to say this.

## Design (proposed by Claude, owner can correct)

### Top bar
- Left: ☰ button (aria-label "Menüyü aç"), then the current screen's title ("Fieldmate" on home).
- Right: weather badge (unchanged, `hava-widget.js`), queue counter, offline banner as today.
- The "Makineler" / "Şoförler" buttons and `#yonetici-sekme-bar` go away; the maintenance count badge moves to the Makineler menu row.

### Side menu (drawer)
- Phone (<900 px): slides from the left, width 80 % capped at 320 px, dim backdrop; closes on item tap, backdrop tap, ✕, or back button. Opens only via ☰ (no edge swipe: it clashes with the iOS back swipe in installed PWAs).
- Computer (≥900 px, `GENIS_EKRAN`): permanent left rail with icon + label, no backdrop; may be collapsed to icons only (remembered).
- Header: "Fieldmate" + field count and total area computed from the loaded fields ("108 tarla · 1.127 da"). Claude's call: no farm-name setting exists and the spec adds no new data.
- Manager rows, grouped by thin headings:
  - Ana ekran (harita)
  - İşler
  - "Ekip ve ekipman": Şoförler, Makineler (with due-maintenance count)
  - "Para": Finans (opens `finans.html`)
  - "Diğer": Hava tahmini (opens `hava.html`), Sheet'i aç (only when `sheet_url` is known)
- Current screen's row is highlighted (`--marka`), not colour alone (bold + left bar).
- Driver rows (slice 4): Ana ekran, İşler, Ayarlar, Kullanıcı değiştir; later the driver Makineler screen from the machinery spec.

### Routing
- Hash routes on `index.html`: `#` (home), `#isler`, `#soforler`, `#makineler`. Query (`?y=`, `?s=`) is kept untouched.
- Opening a screen pushes a history entry, so back returns to the previous screen (ultimately home). Opening the drawer also pushes one entry so back closes it first.
- Unknown or role-forbidden hash → home, silently.
- Finans and Hava are full page navigations (they are separate pages). `hava.html` already has "← Geri"; slice 1 adds a plain "← Fieldmate" link to `finans.html` that returns to `index.html` (Claude's call; only a link, no finance logic touched).

### Screens
- A screen renders in the main area under the top bar; ☰ stays visible. Today's full-screen overlays (`#sofor-ayarlar-ekran` used by Şoförler and Makineler, z 1100) become normal screens. Their top-level "← Geri" is dropped in favour of the menu and back button (manager only; driver settings unchanged until slice 4).
- Sub-pages inside a screen (Makineler has ~7: machine card, edit, servis, "Nasıl yapılır?" …) keep their own in-screen "← Geri". Claude's call: the screen may give the shell an optional `geri()` hook; the back button calls it first (one step up inside the screen) and only goes to the previous screen when it returns false. Screens without the hook go straight back.
- İşler keeps its own map and list exactly as today (`yonetici-faaliyet.js`), including the phone Harita | Liste switch and the wide-screen split.
- Leaving a screen does not destroy the home map; returning calls `boyutGuncelle()` (Leaflet `invalidateSize`) as tabs do now.
- Field detail, forms, confirm dialogs and toasts keep their z-index slots above everything.

### Home: map + summary drawer
- Map fills the area under the top bar. Crop colours, legend and driver dots as today (6.1).
- Map tools (Ölç, Seç, + Tarla) sit just above the drawer's top edge and move with it; when the drawer is closed they sit at the bottom.
- Drawer states on phone: **half** (opens here by default), **full** (drag or tap handle up), **closed** (drag down; nothing left on screen). A small "Özet" button joins the map tools while closed and reopens it at half. The last state is remembered on the device.
- Computer: the summary is a 360 px right column over the map (same width as the İşler list), with a close button; reopen with the same "Özet" button.
- Half state (from the report's header block):
  - Headline: "Bugün 2 iş tamamlandı · 45,0 da" (or "3 iş sürüyor", or "Bugün henüz iş yok").
  - Four boxes: Biten iş · Biten alan · Süren · Bekleyen.
  - Bar: "Bugünkü işler (alana göre) %70".
- Full state adds:
  - Şoförler: name · today's finished jobs · area · last seen ("Hakkı · 2 iş · 30 da · 5 dk önce").
  - Kalan işler: first three by planned date (field · iş türü), "Tümünü gör" → İşler.
  - Bakım: the most urgent due/upcoming item ("MF 5455 · Yağ değişimi · 40 saat kaldı"). Claude's addition, not in the report; drop if the owner does not want it.
- Not in the summary (already elsewhere): map, weather (top bar), completed jobs table and girdi totals (İşler).
- Tapping: boxes and headline → İşler filtered to Bugün; a driver row → pans the map to that driver; a remaining job → İşler with that job focused; Bakım → Makineler, Bakım tab.
- Words match the report; the time window is the live calendar day (Claude's call: the report covers "since the last report", which at 20:00 is in practice the same day, but a live screen needs a fixed window). "Bugün" is the Istanbul day. Biten = completion time today, whatever the planned date. Süren = Başlandı / Yarım kaldı now. Bekleyen = not started and planned for today or earlier (overdue included). % = completed da / (Biten + Süren + Bekleyen da).
- Taps open İşler with the matching status chip, not only a date filter, so the list shows the same jobs as the number: Biten → Tamamlanan + Bugün; Süren → Devam eden; Bekleyen → Planlanan. If today's İşler filters cannot express one of these exactly, add that filter preset in `yonetici-faaliyet.js` rather than showing a list that disagrees with the box.
- Empty, loading and error states say so in words ("Özet yüklenemedi, birazdan tekrar denenecek"); the map never waits for the summary.

### Code structure
- `web/js/kabuk.js` (new, driver-safe, in `index.html` and SW precache): top bar title, drawer, hash router, back handling, `Kabuk.ekranEkle({kod, baslik, ikon, grup, sira, ac, kapat, rozet})`. No role-specific rows inside it.
- `web/js/yonetici-menu.js` (new, lazy, manager only): registers manager rows and screens, including the Finans link. Must be added to `YONETICI_KOPRULERI` in `gizlilik.test.mjs` and kept out of `index.html` / `sw.js`.
- `web/js/yonetici-ozet.js` (new, lazy, manager only): drawer UI plus a pure `ozetHesapla(isEmirleri, konumlar, bugun)` with tests in `test/yonetici-ozet.test.js`.
- `app.js`: manager start (`yoneticiBaslat`) loads the menu file and registers home; `yoneticiSekmeleriniBagla`, `yoneticiSoforlerBagla`, `yoneticiMakinelerBagla` are replaced by screen registrations. Driver start unchanged until slice 4.
- `index.html`: ☰ button and drawer container added; manager tab bar, top-right buttons and the Sheet link on the map removed. `tema.css` tokens only.
- New overlay slots (11.3): drawer backdrop 480, drawer 490 (above map controls 450–470, below bottom sheets 500/501); summary drawer inside the map at 460.

### Slices and acceptance
1. **Shell + menu + moving screens.** Manager opens on the map; ☰ shows the grouped menu; every row opens its screen and closes the menu; back returns step by step to the map; Sheet link only in the menu; no "finans" in driver files (tests green); 375 px check; driver screen byte-for-byte the same behaviour.
2. **Summary drawer.** Half / full / closed on phone, remembered; numbers equal the end-of-day report for the same day; taps go to the right screen; map tools never hidden.
3. **Computer layout.** ≥900 px: permanent rail, summary column; İşler split still works.
4. **Driver shell (after the pilot).** Driver uses the same shell with its few rows; settings and user switch move into the menu; owner and Hakkı test on a phone.
- Each slice: update `06-manager-app.md` (slice 2: rewrite 6.1 per the owner's 2026-12-12 decision) (and `05-driver-app.md` in 4) and add a navigation section to `11-ui-guidelines.md` in the same commit; bump `ONBELLEK_ADI`.

## Left to the builder
- Exact drawer animation (≤200 ms, reduced-motion respected), drag thresholds and how the drawer heights are measured.
- Whether `ozetHesapla` gets "Bekleyen" and "Kalan işler" from the already prefetched `durum(tumu)` or a lighter request; it must not block the map and must not add a slow request to every poll.
- How `bakim_ozet` exposes the most urgent item (today it returns a count); any API change keeps the whitelist rule and stays manager only.
- Icons from the existing sprite; add missing ones to `ikonlar.svg` (no emoji).
