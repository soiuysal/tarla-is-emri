# Makine parkuru — Dilim 1 (makine kartları, servisler, saat, bakım planı, bakım defteri) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The manager can enter the whole fleet (tractors, trailers, implements), service contacts, hour readings, maintenance plan items and maintenance logbook entries in the app. Nothing reaches drivers in this slice.

**Architecture:** Five new tabs in the Sheet "Tarım Operasyon", pure validation helpers in `Makine.gs`, manager-only read actions (`makine_listesi`, `makine_detay`) and write actions through `yaziEylemi_`. A lazy-loaded manager screen `yonetici-makineler.js` opened by a new "Makineler" button next to "Şoförler", with pure helpers in `makine-yardimci.js`.

**Tech Stack:** Google Apps Script (V8, `clasp`), vanilla JS PWA, Node `node:test` with the in-memory fake Sheet.

**Spec:** `docs/superpowers/specs/2026-12-11-makine-parkuru-design.md` (slice 1 of "Delivery order"). Read its Data section before Task 1.

## Global Constraints
- All visible text Turkish; identifiers ASCII. Docs English, domain terms Turkish.
- No framework, no build, no new service, no npm runtime dependency.
- Every write action: registered in `EYLEM_ROLLER` (`['yonetici']` only) and `EYLEM_YONTEM`, dispatched in `kilitliEylem_`, writes one `Kayitlar` row via `kayitEkle_(<id>, kimlik.ad, <eylem>, '', '', <deger>, params.istemci_islem_id)`.
- User text written to cells passes through `duzMetin_`. Responses `{ok, hata?}`, built field by field; never a raw row.
- New tabs/columns only appended; `BASLIKLAR` is the authority. No amount, price, value or cost column in any new tab.
- Dates `yyyy-MM-dd`, validated with `gecerliGun_`; "today" in Europe/Istanbul (`bugunTurkiye_()`).
- Manager scripts never in `index.html` or `sw.js` precache; loaded by `betikYukle()`. `finans/test/gizlilik.test.mjs` must still pass.
- `index.html` or `css/style.css` changed → bump `ONBELLEK_ADI` in `web/sw.js` (`tarla-is-emri-v31` → `v32`).
- No file IDs, tokens, e-mails or real machine/person data in the repo, tests use invented names.
- Tests: `node --test "apps-script/test/*.test.js"`, `node --test "test/*.test.js"`, `cd finans && npm test`; all green before each commit.

## Review Focus
1. Hour reading typed as "1.250" (thousands dot) or "1250,5" → "1.250" is rejected as `saat_gecersiz`, "1250,5" is 1250.5 (Task 2 test `saatDegeri_ ayirici`).
2. Double tap on "Kaydet" for a new machine → one row only (same `istemci_islem_id`; button disabled while saving) (Task 4 test `makine_kaydet ayni islem iki kez`).
3. Same name with different case/İ ("Mavi Traktör" vs "mavi traktör") → `ad_mevcut` (Task 2 test `makineDogrula_ ad benzersiz`).
4. Drive link pasted in any common form (`…/file/d/ID/view?usp=sharing`, `open?id=ID`, bare ID) → ID stored; other text → `kitapcik_gecersiz` (Task 2 test `kitapcikIdCikar_`).
5. Live Sheet has none of the new tabs on first open → tabs created with headers, list answers empty instead of an error (Task 3 test `ilk acilista sekmeler olusur`).

---

### Task 1: Tabs, constants and a shared fake Sheet

**Files:**
- Modify: `apps-script/Sabitler.gs` (SEKME, BASLIKLAR, new constants)
- Create: `apps-script/Makine.gs` (only `makineSekmeleriniGarantile_` in this task)
- Create: `apps-script/test/sahte-sheet.js` (moved out of `duman.test.js`)
- Modify: `apps-script/test/duman.test.js` (use the shared module; behaviour unchanged)
- Test: `apps-script/test/makine.test.js`

**Interfaces:**
- Produces: `SEKME.MAKINELER='Makineler'`, `SERVISLER='Servisler'`, `SAAT_OKUMALARI='Saat_Okumalari'`, `BAKIM_PLANLARI='Bakim_Planlari'`, `BAKIM_KAYITLARI='Bakim_Kayitlari'`; `MAKINE_SEKMELERI` (those five names in that order).
- `BASLIKLAR` (exact order):
  - `Makineler: ['makine_id','ad','tur','ekipman_turu','marka','model','model_yili','satin_alma_yili','seri_no','plaka','sayac','durum','servis_id','parca_kodlari','sigorta_bitis','garanti_bitis','kitapcik_dosya_id','ic_not','aktif']`
  - `Servisler: ['servis_id','ad','tur','telefon','sofor_gorebilir','not']`
  - `Saat_Okumalari: ['okuma_id','zaman','makine_id','saat','giren','kaynak','gecersiz']`
  - `Bakim_Planlari: ['plan_id','makine_id','bakim_adi','aralik_saat','aralik_dekar','aralik_ay','ilk_saat','kaynak','onayli','aktif']`
  - `Bakim_Kayitlari: ['kayit_id','makine_id','tarih','saat','plan_idler','yapilanlar','yapan','giren','not','gecersiz']`
- Constants: `MAKINE_TURLERI=['Traktör','Römork','Ekipman']`, `MAKINE_DURUMLARI=['Çalışıyor','Arızalı','Serviste','Satıldı']`, `SAYAC_TURLERI=['saat','dekar','yok']`, `VARSAYILAN_SAYAC={'Traktör':'saat','Römork':'yok','Ekipman':'dekar'}`, `EKIPMAN_TURU_ONERILERI=['Pulluk','Diskaro','Kültivatör','Mibzer','İlaçlama makinesi','Gübre serpme','Tırmık','Balya makinesi']`, `SERVIS_TURLERI=['Bayi servisi','Usta','Lastikçi','Diğer']`, `BAKIM_YAPANLAR=['Servis','Kendimiz']`, `MAKINE_METIN_EN_COK=80`, `MAKINE_NOT_EN_COK=500`.
- `makineSekmeleriniGarantile_()`: for each of `MAKINE_SEKMELERI`, `basliklariYazCiz_(sablonSheetGetir_(ad), BASLIKLAR[ad])`.
- `test/sahte-sheet.js` exports `sahteSayfa(ad, satirlar, siki)` (as today, plus `setFrozenRows(){}`), and `ortamKur()` → `{ g, B, sayfalar, sekme(ad, kayitlar, eksik), oku(ad, i, k), kilit, olaylar }`; the fake spreadsheet gains `insertSheet(ad)` that registers an empty `sahteSayfa`. `duman.test.js` `kur()` builds its fixtures on `ortamKur()`.

- [ ] **Step 1: Move the fake Sheet into `test/sahte-sheet.js`, make `duman.test.js` use it, run** `node --test "apps-script/test/*.test.js"` → all existing tests PASS unchanged.
- [ ] **Step 2: Write failing test** in `makine.test.js`: `makine sekmeleri basliklariyla olusur` — `ortamKur()` with no machine tabs; call `g.makineSekmeleriniGarantile_()`; assert each of the five tabs exists and `sayfalar[ad].d[0]` deep-equals `B[ad]`; calling it twice leaves exactly one header row.
- [ ] **Step 3: Run** `node --test apps-script/test/makine.test.js` → FAIL (`makineSekmeleriniGarantile_ is not a function`).
- [ ] **Step 4: Add the constants and `BASLIKLAR` entries, create `Makine.gs` with `makineSekmeleriniGarantile_`.**
- [ ] **Step 5: Run all backend tests** → PASS.
- [ ] **Step 6: Commit** `Makine parkuru: sekmeler ve ortak sahte Sheet`.

### Task 2: Pure validation helpers

**Files:**
- Modify: `apps-script/Makine.gs`
- Test: `apps-script/test/makine-dogrula.test.js` (loads `Sabitler.gs`, `EylemIsOlustur.gs`, `TarlaKaynak.gs`, `Makine.gs` with `yukle.js`)

**Interfaces (all pure, no Apps Script services):**
- `siradakiKimlik_(onek: string, idler: string[], hane: number) → string` — largest `onek`+digits + 1, zero-padded to `hane`, wider when needed; ids with another prefix ignored.
- `saatDegeri_(ham) → {ok:true, deger:number} | {ok:false, hata:'saat_gecersiz'}` — trimmed text must match `^\d{1,6}([.,]\d)?$`; comma means decimal.
- `saatKontrol_(yeni:number, son:{saat:number, zaman:Date}|null, simdi:Date, emin:boolean) → {ok:true} | {ok:false, hata:'saat_kucuk'|'saat_sicrama'}` — `saat_kucuk` when `yeni < son.saat`; `saat_sicrama` when not `emin` and `yeni − son.saat > 24 × max(1, ceil(days between son.zaman and simdi))`.
- `kitapcikIdCikar_(ham) → {ok:true, id:string} | {ok:false, hata:'kitapcik_gecersiz'}` — `''` → `id:''`; accepts `/\/d\/([-\w]{20,})/`, `/[?&]id=([-\w]{20,})/`, or a bare `^[-\w]{20,}$`.
- `makineDogrula_(params, mevcut:[{makine_id, ad}], servisIdler:string[], buYil:number) → {ok:true, h:{<every Makineler column except makine_id>}} | {ok:false, hata}`. Rules: `ad` required (`ad_gerekli`), ≤`MAKINE_METIN_EN_COK` (`ad_gecersiz`), unique by `tarlaAdiAnahtari_` ignoring the row with `params.makine_id` (`ad_mevcut`); `tur` in `MAKINE_TURLERI` (`tur_gecersiz`); `ekipman_turu` kept only when `tur==='Ekipman'`, else `''`; `sayac` defaults to `VARSAYILAN_SAYAC[tur]`, must be in `SAYAC_TURLERI` (`sayac_gecersiz`); `durum` defaults `'Çalışıyor'`, in `MAKINE_DURUMLARI` (`durum_gecersiz`); `model_yili`, `satin_alma_yili` `''` or integer 1950…`buYil+1` (`yil_gecersiz`); `sigorta_bitis`, `garanti_bitis` `''` or `gecerliGun_` (`tarih_gecersiz`); `servis_id` `''` or in `servisIdler` (`servis_gecersiz`); `kitapcik` (input name) → `kitapcik_dosya_id` via `kitapcikIdCikar_`; `marka`, `model`, `seri_no`, `plaka`, `parca_kodlari`, `ic_not` through `duzMetin_`, ≤`MAKINE_NOT_EN_COK` (`metin_uzun`); `aktif` `'Evet'` unless `'Hayır'`.
- `servisDogrula_(params, mevcut:[{servis_id, ad}]) → {ok:true, h:{ad, tur, telefon, sofor_gorebilir, not}} | {ok:false, hata}` — `ad` required/unique like machines (`ad_gerekli`, `ad_mevcut`); `tur` in `SERVIS_TURLERI` (`tur_gecersiz`); `telefon` `''` or `^[0-9 +()-]{7,20}$` (`telefon_gecersiz`), stored with a leading `'` like `Soforler`; `sofor_gorebilir` `'Evet'` only if exactly `'Evet'`, else `'Hayır'`.
- `bakimPlaniDogrula_(params, makine:{sayac}) → {ok:true, h:{bakim_adi, aralik_saat, aralik_dekar, aralik_ay, ilk_saat, kaynak, onayli, aktif}} | {ok:false, hata}` — `bakim_adi` required ≤120 (`ad_gerekli`); each `aralik_*` and `ilk_saat` `''` or positive integer (`aralik_gecersiz`); `aralik_saat`/`ilk_saat` only when `sayac==='saat'`, `aralik_dekar` only when `sayac==='dekar'` (`aralik_gecersiz`); at least one `aralik_*` (`aralik_gerekli`); `kaynak` default `'elle'`; `onayli` default `'Evet'` (from the app); `aktif` default `'Evet'`.
- `bakimKaydiDogrula_(params, makine:{sayac}, planlar:[{plan_id, onayli, aktif}], bugun:string) → {ok:true, h:{tarih, saat, plan_idler:string, yapilanlar, yapan, not}} | {ok:false, hata}` — `tarih` valid and ≤ `bugun` (`tarih_gecersiz`); `saat` `''` or `saatDegeri_` and only when `sayac==='saat'`; `plan_idler` array, each an `onayli==='Evet'` plan of this machine (`plan_gecersiz`), stored comma-joined; `yapilanlar` or a plan required (`icerik_gerekli`); `yapan` in `BAKIM_YAPANLAR`, default `'Servis'`.

- [ ] **Step 1: Write failing tests**, one `test()` per helper, including:
  - `siradakiKimlik_`: `('M',['M001','M009','T005'],3)`→`'M010'`; `('B',[],4)`→`'B0001'`; `('M',['M999'],3)`→`'M1000'`.
  - `saatDegeri_ ayirici`: `'1250,5'`→1250.5; `' 980 '`→980; `'1.250'`, `'-5'`, `'abc'`, `''` → `saat_gecersiz`.
  - `saatKontrol_`: son `{saat:1000, zaman:2026-12-01}` simdi 2026-12-03: 1040 ok; 990 `saat_kucuk`; 1100 `saat_sicrama`; 1100 with `emin` ok; son null → ok.
  - `kitapcikIdCikar_`: the three link forms with a 33-char id return it; `'kitap.pdf'` → `kitapcik_gecersiz`; `''` → `id:''`.
  - `makineDogrula_ ad benzersiz`: mevcut `[{makine_id:'M001', ad:'Mavi Traktör'}]`; `ad:'mavi traktör'` → `ad_mevcut`; same with `makine_id:'M001'` → ok.
  - `makineDogrula_ varsayilanlar`: `{ad:'Römork 1', tur:'Römork', ekipman_turu:'Pulluk'}` → `h.sayac==='yok'`, `h.ekipman_turu===''`, `h.durum==='Çalışıyor'`, `h.aktif==='Evet'`; `marka:'=HYPERLINK(1)'` → `"'=HYPERLINK(1)"`; `model_yili:'1949'` → `yil_gecersiz`.
  - `servisDogrula_`: `telefon:'0 (286) 000 00 00'` ok and stored `"'0 (286) 000 00 00"`; `'abc'` → `telefon_gecersiz`; missing `sofor_gorebilir` → `'Hayır'`.
  - `bakimPlaniDogrula_`: tractor `{bakim_adi:'Motor yağı', aralik_saat:'250', aralik_ay:'12'}` ok; no interval → `aralik_gerekli`; `aralik_dekar` on a tractor → `aralik_gecersiz`; `aralik_saat:'0'` → `aralik_gecersiz`.
  - `bakimKaydiDogrula_`: future date → `tarih_gecersiz`; plan of another machine or `onayli:'Hayır'` → `plan_gecersiz`; no plan and empty `yapilanlar` → `icerik_gerekli`; `saat` on an `Ekipman` → `saat_gecersiz`.
- [ ] **Step 2: Run** `node --test apps-script/test/makine-dogrula.test.js` → FAIL.
- [ ] **Step 3: Implement the helpers in `Makine.gs`.**
- [ ] **Step 4: Run all backend tests** → PASS.
- [ ] **Step 5: Commit** `Makine parkuru: dogrulama yardimcilari`.

### Task 3: Read actions `makine_listesi`, `makine_detay`

**Files:**
- Create: `apps-script/EylemMakineOku.gs`
- Modify: `apps-script/Api.gs` (roles `['yonetici']`, method GET, `switch` cases)
- Test: `apps-script/test/makine.test.js`

**Interfaces:**
- `sonOkuma_(okumalar:any[][], makineId:string) → {saat:number, zaman:Date} | null` — latest `zaman` with `gecersiz !== 'Evet'`.
- `eylemMakineListesi_() → {ok:true, makineler:[{makine_id, ad, tur, ekipman_turu, marka, model, durum, sayac, son_saat, son_saat_tarihi, aktif}], servisler:[{servis_id, ad, tur, telefon, sofor_gorebilir, not}], ekipman_turleri:string[]}` — calls `makineSekmeleriniGarantile_()` first; `son_saat` number or `null`, `son_saat_tarihi` `yyyy-MM-dd` or `''`; `telefon` without the leading `'`; `ekipman_turleri` = `EKIPMAN_TURU_ONERILERI` plus any other value used in the tab, no duplicates.
- `eylemMakineDetay_(params:{makine_id}) → {ok:true, makine:{every Makineler column}, okumalar:[{okuma_id, zaman, saat, giren, kaynak, gecersiz:boolean}], planlar:[{plan_id, bakim_adi, aralik_saat, aralik_dekar, aralik_ay, ilk_saat, kaynak, onayli:boolean, aktif:boolean}], kayitlar:[{kayit_id, tarih, saat, plan_idler:string[], yapilanlar, yapan, giren, not, gecersiz:boolean}]} | {ok:false, hata:'makine_bulunamadi'}` — `okumalar` and `kayitlar` newest first; `zaman` as `yyyy-MM-dd'T'HH:mm:ss` via `tarihStrYap_`/`zamanStr_`.

- [ ] **Step 1: Write failing tests:** `ilk acilista sekmeler olusur` (no machine tabs → `eylemMakineListesi_()` returns `{ok:true, makineler:[], servisler:[]}` and the tabs exist); `liste son gecerli saati verir` (two readings, newest marked `gecersiz:'Evet'` → `son_saat` is the older one); `detay bulunamayan makine` → `makine_bulunamadi`; `makine eylemleri yalniz yonetici` (`g.EYLEM_ROLLER.makine_listesi`, `makine_detay` deep-equal `['yonetici']`).
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement `EylemMakineOku.gs`, register in `Api.gs`.**
- [ ] **Step 4: Run all backend tests** → PASS.
- [ ] **Step 5: Commit** `Makine parkuru: makine listesi ve detay`.

### Task 4: Write actions for machines, services and hours

**Files:**
- Create: `apps-script/EylemMakineYaz.gs`
- Modify: `apps-script/Api.gs`, `apps-script/EylemYazma.gs` (`kilitliEylem_` cases)
- Test: `apps-script/test/makine.test.js`

**Interfaces (all run under `yaziEylemi_`; each first calls `makineSekmeleriniGarantile_()`; all POST, role `['yonetici']`):**
- `makineKaydetIsle_(params, kimlik) → {ok:true, makine_id} | {ok:false, hata}` — no `makine_id`: new id `siradakiKimlik_('M', …, 3)`, append; with `makine_id`: overwrite that row's columns from `h` (`makine_bulunamadi` if absent). Optional `params.ilk_saat` on a new `sayac==='saat'` machine appends a reading (`kaynak:'elle'`). Kayitlar eylem `makine_ekle` / `makine_guncelle`, `deger` = name.
- `servisKaydetIsle_(params, kimlik) → {ok:true, servis_id} | {ok:false, hata}` — same pattern, id `siradakiKimlik_('S', …, 3)`, eylem `servis_ekle` / `servis_guncelle`.
- `saatEkleIsle_(params:{makine_id, saat, emin?}, kimlik) → {ok:true, okuma_id} | {ok:false, hata}` — machine must exist (`makine_bulunamadi`) and have `sayac==='saat'` (`sayac_yok`); `saatDegeri_` then `saatKontrol_(…, new Date(), params.emin === true)`; append `{okuma_id: siradakiKimlik_('O', …, 5), zaman: now, makine_id, saat, giren: kimlik.ad, kaynak:'elle', gecersiz:''}`; eylem `saat_ekle`.
- `saatGecersizIsle_(params:{okuma_id}, kimlik) → {ok:true} | {ok:false, hata:'okuma_bulunamadi'}` — sets `gecersiz='Evet'`; eylem `saat_gecersiz`.

- [ ] **Step 1: Write failing tests:** `makine_kaydet yeni makine` (row appended with `M001`, Kayitlar `makine_ekle`); `makine_kaydet ayni islem iki kez` (same `istemci_islem_id` through `g.yaziEylemi_('makine_kaydet', …)` twice → one Makineler row, second answer `tekrar:true`); `makine_kaydet guncelleme` (changes `durum`, keeps `makine_id`, other rows untouched); `makine_kaydet ilk saat` (tractor with `ilk_saat:'1200'` → one reading 1200); `saat_ekle kucuk ve sicrama` (`saat_kucuk`, then `saat_sicrama`, then ok with `emin:true`); `saat_ekle sayaci olmayan makine` → `sayac_yok`; `saat_gecersiz` (marked, and `eylemMakineListesi_` falls back to the previous reading).
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement and register the four actions.**
- [ ] **Step 4: Run all backend tests** → PASS.
- [ ] **Step 5: Commit** `Makine parkuru: makine, servis ve saat kaydi`.

### Task 5: Write actions for maintenance plans and the logbook

**Files:**
- Modify: `apps-script/EylemMakineYaz.gs`, `apps-script/Api.gs`, `apps-script/EylemYazma.gs`
- Test: `apps-script/test/makine.test.js`

**Interfaces:**
- `bakimPlaniKaydetIsle_(params:{plan_id?, makine_id, …}, kimlik) → {ok:true, plan_id} | {ok:false, hata}` — new id `siradakiKimlik_('P', …, 4)`; on update `makine_id` cannot change (`makine_degisemez`). Separate approve path: `params.onayla === true` with `plan_id` only sets `onayli='Evet'`. Eylem `plan_ekle` / `plan_guncelle` / `plan_onayla`.
- `bakimKaydiEkleIsle_(params:{makine_id, tarih, saat?, plan_idler?, yapilanlar?, yapan?, not?}, kimlik) → {ok:true, kayit_id} | {ok:false, hata}` — id `siradakiKimlik_('B', …, 4)`, `giren=kimlik.ad`; if `saat` is given and greater than `sonOkuma_`, also append a reading `kaynak:'bakim'` (a lower `saat` is stored on the record only, never as a reading). Eylem `bakim_kaydi_ekle`.
- `bakimKaydiGecersizIsle_(params:{kayit_id}, kimlik) → {ok:true} | {ok:false, hata:'kayit_bulunamadi'}` — `gecersiz='Evet'`; eylem `bakim_kaydi_gecersiz`.

- [ ] **Step 1: Write failing tests:** `plan ekle ve onayla` (row `P0001`; an `onayli:'Hayır'` row written directly into the fake tab becomes `Evet` with `onayla:true`); `plan makine degistirilemez`; `bakim kaydi saat okumasi da ekler` (current 1000, record with `saat:'1250'` → reading 1250 `kaynak:'bakim'`; another with `saat:'900'` → no new reading); `bakim kaydi onaysiz plan` → `plan_gecersiz`; `bakim kaydi gecersiz` (detail shows `gecersiz:true`).
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement and register the three actions.**
- [ ] **Step 4: Run all backend tests** → PASS.
- [ ] **Step 5: Commit** `Makine parkuru: bakim plani ve bakim defteri`.

### Task 6: Frontend pure helpers

**Files:**
- Create: `web/js/makine-yardimci.js` (global `MakineYardimci`; CommonJS export at the end like `olcum.js`)
- Test: `test/makine-yardimci.test.js`

**Interfaces:**
- `gruplar(makineler) → [{baslik:string, makineler:[]}]` — order Traktörler, Römorklar, Ekipmanlar, Satılanlar; `aktif==='Hayır'` dropped; `durum==='Satıldı'` only in Satılanlar; inside a group sorted by `ad` with `localeCompare(…, 'tr')`; empty groups omitted.
- `durumEtiketi(durum) → {metin, sinif}` — Çalışıyor `renk-tamam`, Arızalı `renk-yapilacak`, Serviste `renk-devam`, Satıldı `renk-soluk` (used with `.durum-etiket`; text always shown).
- `saatStr(saat) → string` — `null` → `'Saat girilmemiş'`; else tr-TR number, at most one decimal, `' sa'` (1250.5 → `'1.250,5 sa'`).
- `planAraligiStr(plan) → string` — joins present parts: `'Her 250 saatte'`, `'her 500 dekarda'`, `'her 12 ayda'` with `' veya '`, then `' (ilk: 50 saat)'` when `ilk_saat`; first letter upper-case.
- `kitapcikUrl(id) → string` — `''` → `''`; else `'https://drive.google.com/file/d/' + id + '/view'`.
- `hataMetni(kod) → string` — exact copy: `ad_gerekli` 'Adını yaz.', `ad_mevcut` 'Bu adla bir kayıt zaten var.', `tur_gecersiz` 'Türünü seç.', `yil_gecersiz` 'Yılı dört haneli yaz (ör. 2018).', `tarih_gecersiz` 'Tarih geçerli değil ya da ileri bir gün.', `kitapcik_gecersiz` 'Drive bağlantısı tanınmadı. Dosyanın paylaşım bağlantısını yapıştır.', `telefon_gecersiz` 'Telefon numarasını kontrol et.', `saat_gecersiz` 'Saati rakamla yaz (ör. 1250 ya da 1250,5).', `saat_kucuk` 'Bu sayı son okumadan küçük.', `aralik_gerekli` 'En az bir aralık yaz (saat, dekar ya da ay).', `aralik_gecersiz` 'Aralığı sıfırdan büyük tam sayı olarak yaz.', `plan_gecersiz` 'Seçilen bakım maddesi bu makineye ait değil ya da onaylı değil.', `icerik_gerekli` 'Bir bakım maddesi seç ya da yapılanları yaz.', `metin_uzun` 'Metin çok uzun, kısalt.'; anything else 'Kaydedilemedi. İnternet bağlantını kontrol edip tekrar dene.'

- [ ] **Step 1: Write failing tests** for each function with the examples above.
- [ ] **Step 2: Run** `node --test test/makine-yardimci.test.js` → FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `node --test "test/*.test.js"` → PASS.
- [ ] **Step 5: Commit** `Makine parkuru: arayuz yardimcilari`.

### Task 7: Manager "Makineler" screen

**Files:**
- Create: `web/js/yonetici-makineler.js` (global `YoneticiMakineler`, `ac()`)
- Modify: `web/index.html` (button `#makineler-buton` with text "Makineler", class `gizli`, before `#soforler-buton`), `web/js/app.js` (`yoneticiMakinelerBagla()` like `yoneticiSoforlerBagla()`, loads `js/makine-yardimci.js` then `js/yonetici-makineler.js`), `web/css/style.css` (top-bar padding for two buttons, `.durum-etiket.renk-soluk`, list/detail spacing), `web/sw.js` (`v32`)
- Test: `test/yonetici-makineler.test.js` (fake DOM as in `test/yonetici-soforler.test.js`)

**Interfaces:**
- Consumes: Tasks 3–5 actions; `MakineYardimci`; `Api.get/post`, `Kuyruk.uuid()`, `Arayuz.onayAc`, `Arayuz.toastGoster`, `Arayuz.tarihStr`.
- Screen in `#sofor-ayarlar-ekran` (same full-screen container as Şoförler), every view has "← Geri".
- **List:** heading "Makineler"; primary "Makine ekle", secondary "Servisler"; groups from `gruplar`; row = name, `marka model`, `.durum-etiket`, `saatStr(son_saat)` for `sayac==='saat'`. Empty: "Henüz makine yok. “Makine ekle” ile başla."; error: "Makineler yüklenemedi. İnternet bağlantını kontrol et." + "Tekrar dene".
- **Machine form** (add/edit): Ad, Tür (Traktör/Römork/Ekipman), Ekipman türü (only for Ekipman; `<datalist>` from `ekipman_turleri`), Marka, Model, Model yılı, Satın alma yılı, Seri no, Plaka, Durum, Servis (select from `servisler`, "Yok"), Yedek parça kodları, Sigorta bitişi, Garanti bitişi, Kitapçık (Drive bağlantısı), Not; "Şu anki saat" only when adding a Traktör. One `istemci_islem_id` per opened form; "Kaydet" disabled while saving; server `hata` shown with `hataMetni` under the button.
- **Detail:** fields summary + "Düzenle"; "Kitapçığı aç" (new tab, `kitapcikUrl`) when set; sections "Saat geçmişi" (button "Saat gir"; rows with date, `saatStr`, `giren`, "Geçersiz say" with confirm "Bu okuma hesaplardan çıkarılsın mı?"; voided rows struck through with "geçersiz"), "Bakım planı" (button "Bakım maddesi ekle"; rows `bakim_adi` + `planAraligiStr` + `kaynak`; unapproved rows "Onay bekliyor" + "Onayla"; empty "Bakım planı yok. Kitapçıktaki bakım tablosundan madde ekle."), "Bakım defteri" (button "Bakım gir"; rows date, saat, covered plan names, `yapilanlar`, `yapan`, `giren`, "Geçersiz say"; empty "Bakım kaydı yok.").
- **Hour form:** on `saat_sicrama` → `Arayuz.onayAc('Son okumadan bu yana çok saat geçmiş görünüyor. Yine de kaydedilsin mi?', …)` and resend with `emin:true` and a new `istemci_islem_id`.
- **Logbook form:** Tarih (default today), Saat (tractors only), checkboxes of approved active plan items, Yapılanlar, Yapan (Servis/Kendimiz), Not.
- **Services:** list with name, type, phone (`tel:` link), "Şoförler görebilir" shown as text "Şoförler görebilir" / "Yalnız sen"; "Servis ekle" / "Düzenle" form with a switch labelled "Şoförler bu numarayı görebilsin" (this slice stores it only; nothing reaches drivers yet).

- [ ] **Step 1: Write failing tests:** `liste gruplari ve bos durum`; `makine ekle formu makine_kaydet gonderir` (fields mapped, one `istemci_islem_id`, button disabled during the call); `hata kodu turkce gosterilir` (`ad_mevcut` → 'Bu adla bir kayıt zaten var.'); `saat sicramasi onay ister ve emin ile tekrar gonderir`; `onay bekleyen plan maddesi onaylanir` (posts `bakim_plani_kaydet` with `onayla:true`).
- [ ] **Step 2: Run** `node --test test/yonetici-makineler.test.js` → FAIL.
- [ ] **Step 3: Implement the screen, button wiring, CSS, `sw.js` bump.**
- [ ] **Step 4: Run** `node --test "test/*.test.js"` and `cd finans && npm test` → PASS (privacy scan included).
- [ ] **Step 5: Browser check** (launch config `web-yerel`, manager `?y=`, temporary fetch stub answering the new actions, removed before commit): add a tractor, an implement, a service, a reading, a plan item and a logbook entry; 375 px width: no horizontal overflow, both top-right buttons visible; empty, loading and error states. Screenshot for the owner.
- [ ] **Step 6: Commit** `Makine parkuru: yonetici Makineler ekrani`.

### Task 8: Docs

**Files:**
- Create: `docs/features/12-machinery.md` (template in `docs/features/README.md`; sections 12.1 Data, 12.2 Manager screen & actions; Known issues; Design history → spec + this plan)
- Modify: root `CLAUDE.md` (index row `12.x | docs/features/12-machinery.md | Machines, hour readings, maintenance plans/logbook`; stays ≤100 lines), `docs/features/02-data-model.md` 2.2 (five tabs, one line each, pointing to 12), `docs/features/06-manager-app.md` (Makineler button, one bullet → 12), `docs/features/01-platform-api.md` 1.5 (new manager-only actions; drivers get nothing), `docs/roadmap.md` (slice 1 built; slices 2–5 planned)

- [ ] **Step 1: Write the docs.**
- [ ] **Step 2: Commit** `Makine parkuru: dokumanlar`.

### Task 9: Release with the owner

- [ ] **Step 1:** Merge the current `main` into `makine-parkuru`, rerun all three test commands → PASS (parallel sessions share one deployment; never deploy an unmerged branch).
- [ ] **Step 2:** Ask the owner before deploying. Then `cd apps-script && clasp push`, `clasp deployments` to read the existing id, `clasp deploy -i <that id>`; explain each step in Turkish.
- [ ] **Step 3:** With the owner's go-ahead, merge to `main` and push (Pages deploy).
- [ ] **Step 4:** Acceptance with the owner: he opens Makineler on his phone, enters the fleet and one service history; the five tabs appear in the Sheet with no price or value column.
