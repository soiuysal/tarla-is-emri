# Finans ve Envanter Altyapısı (Faz A) Uygulama Planı

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Iso için Supabase üzerinde, yalnızca yöneticinin eriştiği alım/ödeme, girdi fiyat geçmişi, envanter, kira ve mahsul maliyeti modülünü (`finans.html`) kurmak; şoför uygulamasına dokunmadan.

**Architecture:** Tüm iş mantığı (vade faizi, fırsat maliyeti, ortalama maliyet, dağıtım, raporlar) Postgres fonksiyon ve görünümlerinde yaşar; yerelde PGlite (Node'da gerçek Postgres) ile test edilir, sonra aynı SQL göç dosyaları Supabase'e uygulanır. Arayüz, `supabase-js` kullanan ayrı bir statik sayfadır; ince tutulur, hesap yapmaz.

**Tech Stack:** PostgreSQL 15+ (Supabase, Frankfurt), PGlite + `node:test` (test), düz HTML/CSS/JS + `supabase-js` (CDN), Apps Script (yedek işi).

**Spec:** `docs/superpowers/specs/2026-12-06-finans-altyapi-design.md` (onaylandı 2026-12-06). Uygulayıcı hem planı hem spec'i okur.

## Global Constraints

- Arayüz metinleri Türkçe; kod tanımlayıcıları, tablo ve sütun adları ASCII (spec bölüm 6'daki adlar).
- Düz HTML/CSS/JS, framework ve derleme adımı yok; kütüphaneler CDN'den. (`finans/` altındaki Node araçları yalnızca test içindir, yayına girmez.)
- Depo herkese açık: depoda gerçek veri, token, parola, **service-role anahtarı yok**. Anon anahtar `web/js/finans/ayar.js`'te durabilir.
- **Şoför tarafı değişmez:** `web/index.html` ve `web/js/{app,arayuz,api,kuyruk,depo,harita,oturum,config}.js` dosyalarına dokunulmaz; `finans*` dosyaları `web/sw.js` önbellek listesine **girmez**.
- Her finans tablosunda satır düzeyi güvenlik (RLS) açık; tek yetkili `yoneticiler` tablosundaki kullanıcılar. Tüm görünümler `security_invoker = true`, tüm fonksiyonlar `security invoker`.
- Tutarlar TL, KDV dahil, `numeric(14,2)`; silme yok, `iptal` işareti var; her tabloda `olusturma_zamani`, `guncelleme_zamani`, `guncelleyen`.
- Sezon 1 Eylül - 31 Ağustos; "bugün" Europe/Istanbul.
- Maliyet: ağırlıklı ortalama; vade faizi ve paranın fırsat maliyeti iki ayrı satır; her alım kalemi kategorili; personel kategorili kalem `personel_id` taşır.
- Commit adımları yalnızca Iso commit istediğinde çalıştırılır; depo herkese açık olduğundan `git push` ayrıca onay ister. Paralel oturum `web/` altında çalışıyorsa önce `git status` ve ona haber.
- Uygulayıcıya açık kararlar (spec'in belirsiz bıraktıkları, bu planda verildi): **vade faizi ödenecek toplama eklenir** (borç = kalem toplamı + vade faizi − ödemeler; Iso'nun "15 ton, 12 ay vade, %25" örneğine uyar); `mazot_katsayilari` sütunları `mahsul, islem, litre_da, gecis_sayisi`; `girdiler.stoklu` bayrağı (stoklu girdi maliyete **kullanıldığında**, stoksuz kalem **alındığında** girer); `alim_kalemleri.taban_miktar` girdinin kendi birimi cinsinden miktardır (ton→kg dönüşümünü form yapar). **Finansman (2026-12-06 incelemesi, spec bölüm 4 ve 7):** üç katman (mal bedeli, vade faizi alımdan ödemeye, fırsat maliyeti ödemeden satışa) çifte sayımsız; oran `finansman_oranlari` tarihçesinden ödeme günündeki değerdir; fırsat maliyeti hem "bugüne kadar" hem "satışa kadar tahmini" verilir; stoklu girdinin kullanılmayan kısmının parası mahsula değil "stokta bekleyen para" satırına gider; kira ödemelerinin de fırsat maliyeti vardır; vade faizi alım toplamı üzerinden sabittir; tam nakit akışı tahmini bu planda yok.

## Review Focus

1. **Görünüm/fonksiyon RLS'i delmesi:** `security_invoker` unutulursa anon bir görünümden mali veri okur. Beklenen: anon ve yönetici olmayan her sorgu 0 satır/hata. (Task 7)
2. **Sayım beklenenden fazla çıkarsa:** negatif "kullanım" maliyet düşürmemeli. Beklenen: `duzeltme` hareketi, dağıtım yok. (Task 4)
3. **Ödeme kalan borcu aşarsa:** sessizce fazla ödeme kaydı olmamalı. Beklenen: Türkçe hata, kayıt yok. (Task 2)
4. **Sezon sınır tarihleri:** 31 Ağustos ve 1 Eylül farklı sezona düşmeli. Beklenen: doğru `sezon_id`. (Task 1)
5. **Mahsulü olmayan ya da alanı 0 olan mahsul:** maliyet raporunda sıfıra bölme olmamalı. Beklenen: satır atlanır ya da `null`, hata yok. (Task 6)

---

## Dosya yapısı

```
finans/package.json, README.md           test araçları ve kurulum notları
finans/supabase/migrations/001..007_*.sql  tablolar, fonksiyonlar, görünümler, RLS (sırayla uygulanır)
finans/test/yardimci.mjs, auth_stub.sql    PGlite başlatma, auth.uid() taklidi
finans/test/NNN_*.test.mjs                 göç başına testler
finans/test/gizlilik.test.mjs              depo/şoför tarafı tarama testi
finans/seed/.gitignore                     Excel'den üretilen yerel SQL'ler (depoya girmez)
apps-script/YedekFinans.gs (+Menu.gs)      günlük yedek -> "Tarım Yedek" Sheet
web/finans.html, web/css/finans.css
web/js/finans/{ayar,bicim,oturum,veri,veri-mock,alim-taslagi,uygulama}.js
web/js/finans/ekran-{ozet,alimlar,odemeler,girdiler,envanter,kira,maliyet}.js
```

---

### Task 1: Test düzeneği ve çekirdek şema

**Files:**
- Create: `finans/package.json` (devDependency `@electric-sql/pglite`, script `test` = `node --test finans/test/`), `finans/test/yardimci.mjs`, `finans/test/auth_stub.sql`, `finans/supabase/migrations/001_cekirdek.sql`, `finans/test/001_cekirdek.test.mjs`

**Interfaces:**
- Produces (JS): `yeniVeritabani(): Promise<PGlite>` (auth stub + tüm göçleri sırayla uygular); `kullaniciOlarak(db, uuid | null, fn)` (`request.jwt.claim.sub` ayarlar, role `authenticated`/`anon`).
- Produces (SQL): tablolar `sezonlar, muhataplar, tarlalar, girdiler (stoklu), girdi_dozlari(girdi_id, mahsul, doz_da), mazot_katsayilari, gider_kategorileri (seed), ayarlar (anahtar/değer), finansman_oranlari(gecerli_tarih date primary key, yillik_yuzde numeric), mahsul_satis_tarihleri(sezon_id, mahsul, satis_tarihi), yoneticiler`; `sezon_garanti(p_tarih date) returns bigint`; tetikleyici `zaman_damgasi()`.

- [ ] **Step 1: Failing test'ler** (`001_cekirdek.test.mjs`): `sezon_garanti('2026-08-31')` ile `sezon_garanti('2026-09-01')` farklı id verir; ilki ad `2025-2026`, ikincisi `2026-2027`; aynı tarih iki kez aynı id'yi verir; `gider_kategorileri` seed'i spec bölüm 6 listesini içerir ve "İşçilik - şoför/operatör" ile "İşçilik - yevmiyeli" `personel_mi = true`; `guncelleme_zamani` güncellemede değişir.
- [ ] **Step 2:** `cd finans && npm i && npm test` çalıştır; Expected: FAIL (göç yok).
- [ ] **Step 3:** `001_cekirdek.sql` yaz (imzalar yukarıda; `auth_stub.sql` `auth.uid()` fonksiyonunu `current_setting('request.jwt.claim.sub', true)::uuid` ile ve `anon`/`authenticated` rollerini tanımlar; Supabase'e uygulanırken stub uygulanmaz).
- [ ] **Step 4:** `npm test` Expected: PASS.
- [ ] **Step 5: Commit** (Global kural geçerli): `git add finans/package.json finans/test finans/supabase && git commit -m "finans: test duzenegi ve cekirdek sema"`

### Task 2: Alım, kalem, ödeme

**Files:**
- Create: `finans/supabase/migrations/002_alim_odeme.sql`, `finans/test/002_alim_odeme.test.mjs`

**Interfaces:**
- Consumes: Task 1 tabloları, `sezon_garanti`.
- Produces: tablolar `alimlar, alim_kalemleri (kategori_id NOT NULL, personel_id, taban_miktar), odemeler`; `vade_faizi(p_alim_id bigint) returns numeric` (Task 3 doldurur; burada 0 döner); `alim_odenecek_toplam(p_alim_id bigint) returns numeric`; `alim_kaydet(p_taslak jsonb) returns bigint` (taslak şekli: spec bölüm 5 "alım taslağı" = `{tarih, muhatap_id, odeme_sekli, vade_tarihi, faiz_yillik_yuzde, fatura_no, not, kalemler:[{girdi_id, kategori_id, personel_id, aciklama, miktar, birim, taban_miktar, birim_fiyat, tutar, mahsul}]}`; `sezon_id` tarihten türetilir); görünümler `alim_ozeti`, `girdi_fiyat_gecmisi`, `guncel_fiyat`.
- `alim_ozeti` sütunları: `alim_id, tarih, sezon_id, muhatap_id, odeme_sekli, vade_tarihi, kalem_toplami, vade_faizi, odenecek_toplam, odenen, borc, urun_borcu_kg, vade_durumu` (`vadesiz|bekliyor|yaklasiyor|gecikti|odendi`; yaklaşıyor = vadeye ≤ 14 gün, borç > 0).
- `girdi_fiyat_gecmisi`: `girdi_id, alim_id, tarih, muhatap_id, birim_fiyat` (= `tutar / taban_miktar`); `guncel_fiyat`: girdi başına en son satır (`girdi_id, birim_fiyat, tarih`).

- [ ] **Step 1: Failing test'ler:** kategorisiz kalem eklenemez (hata); personel kategorili kalemde `personel_id` boşsa hata; `vadeli` alımda `vade_tarihi` yoksa ya da tarihten önceyse hata; iki farklı fiyatlı iki alımdan sonra `girdi_fiyat_gecmisi` o girdi için 2 satır, `guncel_fiyat` sonuncunun fiyatı; kısmi ödeme sonrası `borc = odenecek_toplam - odenen`; **ödeme kalan borcu aşarsa** `Ödeme, kalan borcu aşıyor.` hatası ve satır eklenmez; `urunle` alıma nakit ödeme reddedilir; `alim_kaydet` kalemlerden biri geçersizse hiçbir satır bırakmaz (atomik); iptal edilen alım `alim_ozeti`nde görünmez.
- [ ] **Step 2:** `npm test` Expected: FAIL.
- [ ] **Step 3:** `002_alim_odeme.sql` yaz (imzalar yukarıda; doğrulamalar tablo kısıtı ya da tetikleyici; hata iletileri Türkçe).
- [ ] **Step 4:** `npm test` Expected: PASS.
- [ ] **Step 5: Commit** `finans: alim, kalem, odeme ve fiyat gecmisi`

### Task 3: Vade faizi ve paranın fırsat maliyeti

**Files:**
- Create: `finans/supabase/migrations/003_finansman.sql`, `finans/test/003_finansman.test.mjs`

**Interfaces:**
- Consumes: Task 2 (`vade_faizi` yer tutucusunu `create or replace` ile değiştirir), `finansman_oranlari`, `mahsul_satis_tarihleri`.
- Produces:
  - `finansman_orani(p_tarih date) returns numeric` = `gecerli_tarih ≤ p_tarih` olan en yeni satırın `yillik_yuzde`'si; satır yoksa Türkçe hata `Finansman oranı tanımlı değil.`.
  - `vade_faizi(p_alim_id bigint) returns numeric` = `round(kalem_toplami × faiz/100 × (vade_tarihi − tarih)/365, 2)`, yalnızca `vadeli` (sabit sözleşme tutarı; ödemeler etkilemez).
  - `firsat_hesapla(p_tutar numeric, p_odeme_tarihi date, p_bitis date) returns numeric` = `round(p_tutar × finansman_orani(p_odeme_tarihi)/100 × greatest(0, p_bitis − p_odeme_tarihi)/365, 2)`; tüm fırsat maliyeti hesapları bunu kullanır.
  - `firsat_maliyeti_stoksuz(p_odeme_id bigint, p_bugun date default null) returns table(mahsul text, firsat_tl numeric)`: ödemenin **stoksuz** kalem paylarının (girdisiz ya da `stoklu = false`) mahsul bazlı fırsat maliyeti; ödemenin kalem payı = `odeme.tutar × kalem.tutar / kalem_toplami`; mahsul etiketli kalem kendi mahsulüne, `Genel` kalem mahsul alanı oranında mahsullere; her mahsulün pencere sonu `bitis = satis_tarihi` (`p_bugun` null: "satışa kadar tahmini") ya da `least(p_bugun, satis_tarihi)` ("bugüne kadar işleyen"). `urunle`/`mahsup` alımlarda boş döner. Stoklu girdi kalemleri Task 6'da (kural 11).
  - `vade_kiyasi(p_alim_id bigint) returns table(vadeli_ek_maliyet numeric, pesin_ek_maliyet numeric, fark numeric)`: `vadeli_ek_maliyet = vade_faizi + (odenecek_toplam × oran(vade_tarihi)/100 × max(0, satis − vade_tarihi)/365)`; `pesin_ek_maliyet = kalem_toplami × oran(alim.tarih)/100 × max(0, satis − alim.tarih)/365`; `satis` = alımın baskın mahsulünün (tutar payı en büyük) satış tarihi; `fark = vadeli − pesin`.

- [ ] **Step 1: Failing test'ler** (elle hesaplı): 600.000 TL, %25, alım 2026-11-20, vade 2027-11-20 → `vade_faizi = 150000.00`, `alim_odenecek_toplam = 750000.00`; 100.000 TL peşin ödeme, satışa 200 gün, oran %25 → `firsat_maliyeti_stoksuz` toplamı `13698.63`; satış tarihi ödemeden önceyse 0; `urunle` alımda 0; **oran tarihçesi:** 2026-11-01'de %25 ve 2027-02-01'de %30 girilince 2026-11-20 ödemesi %25 ile hesaplanır, sonradan eklenen %30 eski ödemenin tutarını değiştirmez; oran satırı yoksa `Finansman oranı tanımlı değil.`; mahsul satış tarihi tanımsızsa `Mahsul için satış tarihi tanımlı değil.`; **bugüne kadar:** aynı ödeme için `p_bugun` = ödemeden 100 gün sonra → 6.849,32 (100.000 × .25 × 100/365), satıştan sonraki bir `p_bugun` tahmini ile eşit; **vade kıyası:** alım 2026-11-20, vade 2027-11-20, satış 2027-07-20 (242 gün), 600.000 TL, %25 → `vadeli_ek_maliyet = 150000.00`, `pesin_ek_maliyet = 99452.05`, `fark = 50547.95`; vade satıştan önceyse (vade 2027-03-20, 120 gün) `vade_faizi = 49315.07`, ödenecek 649.315,07 TL'nin vadeden satışa 122 günlük fırsat maliyeti eklenir → `vadeli_ek_maliyet ≈ 103572.91`, `fark ≈ 4120.86` (±0,01 yuvarlama payıyla karşılaştır); `fark` negatifse vade avantajlıdır (faiz oranı fırsat oranından düşükse test edilir).
- [ ] **Step 2:** `npm test` Expected: FAIL.
- [ ] **Step 3:** `003_finansman.sql` yaz.
- [ ] **Step 4:** `npm test` Expected: PASS (önceki testler dahil).
- [ ] **Step 5: Commit** `finans: vade faizi ve firsat maliyeti`

### Task 4: Envanter, ortalama maliyet, kullanım dağıtımı

**Files:**
- Create: `finans/supabase/migrations/004_envanter.sql`, `finans/test/004_envanter.test.mjs`

**Interfaces:**
- Consumes: Task 2 (`alim_kalemleri`, `girdiler.stoklu`), `girdi_dozlari`, `mazot_katsayilari`, `tarlalar`.
- Produces: tablolar `sayimlar, stok_hareketleri (tur: giris|acilis|kullanim|duzeltme|fire, iptal), kullanim_dagitimlari`; tetikleyici: stoklu girdili kalem eklenince `giris` hareketi (miktar `taban_miktar`, maliyet `tutar/taban_miktar`; `mahsup` alımda yok); alım iptalinde hareketleri iptal eder; `ortalama_maliyet(p_girdi_id bigint, p_tarih date) returns numeric`; `stok_miktari(p_girdi_id bigint, p_tarih date) returns numeric`; `sayim_kaydet(p_girdi_id bigint, p_tarih date, p_sayilan numeric, p_acilis boolean default false, p_birim_maliyet numeric default null) returns bigint`; `kullanimi_dagit(p_hareket_id bigint) returns void`; görünüm `stok_ozeti(girdi_id, ad, birim, miktar, ortalama_maliyet, deger)`.
- Kurallar: kullanım = `stok_miktari(tarih) − sayilan`; > 0 ise `kullanim` hareketi (maliyet = o günkü ortalama) + dağıtım; < 0 ise `duzeltme` (dağıtım yok); açılışta `p_birim_maliyet` zorunlu. Ortalama: her girişte `(stok×ort + giris×fiyat)/(stok+giris)`, kullanımda değişmez. Dağıtım ağırlığı: stoklu normal girdi için `doz_da × mahsul alanı`; kategori "Mazot" için `Σ litre_da × gecis_sayisi × mahsul alanı`; ağırlık yoksa tek satır `Genel`. `kullanim_dagitimlari` toplamı hareket miktarına ve tutarına eşit (yuvarlama farkı son satıra).

- [ ] **Step 1: Failing test'ler:** açılış 0 kg; 15.000 kg × 40 TL giriş, 20.000 kg × 44 TL giriş → `ortalama_maliyet = 42.2857...` (yuvarlama 2 hane `42.29`), `stok_miktari = 35000`; sayım 8.000 kg → `kullanim` hareketi −27.000 kg, dağıtım toplamı 27.000 kg ve `27000 × ort` TL; buğday 758,7 da × 20,5 ve ayçiçeği 283,6 da × 0 doz → tüm payı buğdaya; **sayılan > beklenen** → `duzeltme` pozitif, `kullanim_dagitimlari` boş; iptal edilen alım stoğu düşürür; mazot dağıtımı katsayı × geçiş × alana göre; doz tanımsız girdi `Genel` tek satır.
- [ ] **Step 2:** `npm test` Expected: FAIL.
- [ ] **Step 3:** `004_envanter.sql` yaz.
- [ ] **Step 4:** `npm test` Expected: PASS.
- [ ] **Step 5: Commit** `finans: envanter, ortalama maliyet, kullanim dagitimi`

### Task 5: Kira

**Files:**
- Create: `finans/supabase/migrations/005_kira.sql`, `finans/test/005_kira.test.mjs`

**Interfaces:**
- Produces: tablolar `kira_sozlesmeleri (anlasilan_tutar nullable), kira_tarlalari (kira_alani_da, hisse_orani), kira_odemeleri`; görünüm `kira_ozeti(sezon_id, muhatap_id, kira_alani_da, anlasilan_tutar, odenen, kalan, en_yakin_bitis, bitis_uyarisi)` (`bitis_uyarisi` = bitişe ≤ 60 gün ya da geçmiş); kısıt: ödeme toplamı anlaşılan tutarı aşamaz (Türkçe hata `Ödeme, anlaşılan kirayı aşıyor.`), tutar boşsa ödeme serbest.
- Consumes (Task 3): `firsat_hesapla`, `mahsul_satis_tarihleri`. Produces: `kira_firsat_maliyeti(p_sezon_id bigint, p_bugun date default null) returns table(mahsul text, firsat_tl numeric)`: sezonun her `kira_odemeleri` satırı (yöntem `urunle` hariç) tutarını sözleşmenin `kira_tarlalari.kira_alani_da` oranıyla tarlalara, tarlanın mahsulüne böler; mahsul başına `firsat_hesapla(pay, odeme.tarihi, bitis)`, `bitis` = mahsulün `satis_tarihi` (`p_bugun` null) ya da `least(p_bugun, satis_tarihi)`; mahsulü boş tarla payı atlanır.

- [ ] **Step 1: Failing test'ler:** iki sözleşme + üç ödeme sonrası `kalan` doğru; `kira_alani_da` toplamı sahip bazında; bitişi 30 gün sonra olan sözleşme `bitis_uyarisi = true`, 200 gün sonra `false`; `muvafakatname` türü kabul edilir, bilinmeyen tür reddedilir; aşan ödeme reddedilir; **kira fırsat maliyeti:** tek mahsullü (buğday) tarlada 100.000 TL havale 2026-10-10, satış 2027-07-10 (273 gün), oran %25 → `kira_firsat_maliyeti` buğday için `18698.63`; `urunle` ödemede satır yok; iki tarla (60 da buğday, 40 da ayçiçeği) → pay 60.000 / 40.000, her biri kendi satış tarihiyle.
- [ ] **Step 2:** `npm test` Expected: FAIL.
- [ ] **Step 3:** `005_kira.sql` yaz.
- [ ] **Step 4:** `npm test` Expected: PASS.
- [ ] **Step 5: Commit** `finans: kira takibi`

### Task 6: Raporlar (mahsul maliyeti, kategori, personel)

**Files:**
- Create: `finans/supabase/migrations/006_raporlar.sql`, `finans/test/006_raporlar.test.mjs`

**Interfaces:**
- Consumes: Task 2-5.
- Produces:
  - `mahsul_maliyet_raporu(p_sezon_id bigint, p_bugun date default null) returns table(mahsul text, alan_da numeric, alan_icar_da numeric, ortak_tl numeric, kira_tl numeric, kira_firsat_tl numeric, vade_faizi_tl numeric, firsat_maliyeti_tl numeric, tl_da_kendi numeric, tl_da_icar numeric)`; `p_bugun` null → fırsat maliyeti "satışa kadar tahmini", dolu → "bugüne kadar işleyen" (Task 3 ile aynı anlam). `ortak_tl` = stoklu girdilerin `kullanim_dagitimlari` tutarı + stoksuz kalem tutarları (mahsul etiketliyse doğrudan, `Genel` ise mahsul alanı oranıyla) + `vade_faizi_tl` + `firsat_maliyeti_tl` (ikisi alım kalemlerinin mahsul paylarıyla, Genel alan oranıyla). `firsat_maliyeti_tl` = Task 3 `firsat_maliyeti_stoksuz` toplamı + stoklu girdi payı (aşağıda); vade faizi alımın ödenen/ödenecek oranına bakılmadan alım tarihinin sezonundadır; `kira_tl` = sözleşme tutarının `kira_tarlalari.kira_alani_da` oranıyla tarlalara, tarlanın mahsulüne; `tl_da_kendi = ortak_tl / alan_da`; `kira_firsat_tl` = Task 5 `kira_firsat_maliyeti`; `tl_da_icar = tl_da_kendi + (kira_tl + kira_firsat_tl) / alan_icar_da`; alan veya icar alanı 0 ise ilgili sütun `null`.
  - **Stoklu girdi fırsat maliyeti (spec kural 11):** her stoklu girdi kaleminin ödeme payı (`odeme.tutar × kalem.tutar / kalem_toplami`, `urunle`/`mahsup` hariç) için, girdinin sezon `kullanilan_oran`'ı = `least(1, Σ kullanım dağıtımı tutarı / Σ giriş hareketi tutarı)` (giriş yoksa 0). Mahsul payı = `pay × kullanilan_oran × (mahsulün kullanım dağıtımı tutar payı)`; mahsul başına `firsat_hesapla(.., bitis)` ile `firsat_maliyeti_tl`'e girer (dağıtım `Genel` ise mahsul alanı oranında). Kalan `pay × (1 − kullanilan_oran)` mahsula verilmez: `stokta_bekleyen_para(p_sezon_id bigint, p_bugun date default null) returns numeric` = Σ `firsat_hesapla(kalan_pay, odeme.tarih, least(coalesce(p_bugun, sezon.bitis), sezon.bitis))`.
  - `borc_yaslandirma(p_bugun date default null) returns table(kova text, alim_sayisi integer, borc numeric)`: borcu > 0 olan alımlar; kovalar `vadesiz` (vade tarihi yok), `gecikmis` (vade < bugün), `0-14 gun`, `15-60 gun`, `60+ gun`; bugün `null` ise Europe/Istanbul bugünü; boş kova satırı da döner (sıfırla).
  - `kategori_ozeti(p_sezon_id bigint) returns table(kategori text, ust_kategori text, tutar numeric)` (yalnız `alim_kalemleri`, iptal hariç; toplamı o sezonun kalem toplamına eşit).
  - `personel_ozeti(p_sezon_id bigint) returns table(personel_id bigint, ad text, kategori text, tutar numeric, odenen numeric)`; `odenen` = kalem tutarı × (alımın `odenen / kalem_toplami` oranı).

- [ ] **Step 1: Failing test'ler:** elle hesaplı küçük sezon (iki mahsul, bir icar tarlası, bir stoklu gübre kullanımı, bir mazot, bir şoför ödemesi, bir `Genel` gider, bir vadeli alım, bir peşin ödeme) için `tl_da_kendi` ve `tl_da_icar` beklenen değerler; `kategori_ozeti` toplamı kalem toplamına eşit ve hiçbir kalem kategorisiz değil; `personel_ozeti` yalnız `personel_mi` kategorileri verir; **alanı 0 olan mahsul** raporda hata vermez (satırda `null`); mahsulü boş tarla toplamı bozmaz; iptal alım hiçbir rapora girmez; **stoklu girdi:** 60.000 TL gübre 2026-11-20'de tam ödenir, sayımda yarısı kullanılır (tamamı buğdaya), buğday satışı 2027-07-20, oran %25 → buğday `firsat_maliyeti_tl` stoklu payı `4972.60` (60.000 × .5 × .25 × 242/365), `stokta_bekleyen_para = 5835.62` (30.000 × .25 × 284/365, sezon bitişi 2027-08-31); sayım yapılmadıysa kullanılan oran 0 → buğday payı 0, tüm tutar `stokta_bekleyen_para`; **bugüne kadar:** aynı örnekte `p_bugun` = 2027-02-20 (92 gün) → buğday `1890.41` (30.000 × .25 × 92/365) ve `stokta_bekleyen_para` `1890.41`; **kira:** icar tarlasında `kira_firsat_tl` `tl_da_icar`'a girer, `tl_da_kendi`'ne girmez; **borç yaşlandırma:** vadeli üç alım (vade 5 gün sonra, 30 gün sonra, 3 gün önce) + bir vadesiz borç → doğru kovalarda, ödenmiş alım hiçbir kovada yok; **oran değişimi:** ödemeden sonra `finansman_oranlari`'na yeni oran eklenince rapor değişmez.
- [ ] **Step 2:** `npm test` Expected: FAIL.
- [ ] **Step 3:** `006_raporlar.sql` yaz.
- [ ] **Step 4:** `npm test` Expected: PASS.
- [ ] **Step 5: Commit** `finans: maliyet, kategori ve personel raporlari`

### Task 7: Satır düzeyi güvenlik

**Files:**
- Create: `finans/supabase/migrations/007_rls.sql`, `finans/test/007_rls.test.mjs`

**Interfaces:**
- Produces: her tabloda `enable row level security` ve tek politika `yonetici_hepsi` (`exists (select 1 from yoneticiler where kullanici_id = auth.uid())`); `anon` ve `authenticated` rollerine yalnızca gerektiği kadar `grant`; tüm görünümler `security_invoker`.

- [ ] **Step 1: Failing test'ler** (her tablo, görünüm, fonksiyon için döngüyle): `anon` olarak `select` → 0 satır ya da izin hatası; yönetici olmayan `authenticated` kullanıcı → 0 satır ve yazma reddi; `yoneticiler`'deki kullanıcı okur ve yazar; **`alim_ozeti`, `girdi_fiyat_gecmisi`, `stok_ozeti`, `kira_ozeti` görünümleri ve `mahsul_maliyet_raporu`, `kategori_ozeti`, `personel_ozeti` fonksiyonları** yönetici olmayana veri sızdırmaz; `yoneticiler` tablosuna yönetici olmayan satır ekleyemez.
- [ ] **Step 2:** `npm test` Expected: FAIL. (PGlite rol/RLS'i desteklemezse bu test'ler `finans/test/007_rls.test.mjs` içinde `SKIP` yerine Task 8'in kabul adımında gerçek projeye karşı çalıştırılacak şekilde işaretlenir ve plan sahibine bildirilir.)
- [ ] **Step 3:** `007_rls.sql` yaz.
- [ ] **Step 4:** `npm test` Expected: PASS.
- [ ] **Step 5: Commit** `finans: satir duzeyi guvenlik`

### Task 8: Supabase kurulumu ve göçlerin uygulanması (Iso adımları var)

**Files:**
- Create: `finans/README.md` (kurulum ve "göçleri uygulama" notları, gizli bilgi içermez), `web/js/finans/ayar.js` (`SUPABASE_URL`, `SUPABASE_ANON_KEY`; anon anahtar gizli değil)

**Iso'nun yapacakları (uygulayıcı tek tek, sade Türkçe anlatır, tamamlanmadan ilerlemez):** supabase.com'da hesap aç (GitHub ya da e-posta ile), "New project" → ad `fieldmate-finans`, bölge **Central EU (Frankfurt)**, veritabanı parolasını parola yöneticisine kaydet; Project Settings > API'den **Project URL** ve **anon public** anahtarı uygulayıcıya ver; **service_role anahtarını sohbete yazma**, yalnızca Task 10 için Apps Script'in Script Properties'ine kendisi girer.

- [ ] **Step 1:** Göçleri sırayla uygula (`001`-`007`; `auth_stub.sql` hariç): Supabase panelinde SQL Editor'a yapıştır ya da `brew install supabase/tap/supabase && supabase link && supabase db push`; Expected: hatasız tamamlanır.
- [ ] **Step 2:** Authentication > URL Configuration: Site URL ve Redirect URL olarak yayın adresindeki `finans.html` (`https://soiuysal.github.io/tarla-is-emri/finans.html`) ve geliştirme için `http://localhost:8000/finans.html`; e-posta girişi (magic link) açık, "Allow new users to sign up" **kapalı**.
- [ ] **Step 3:** Iso'nun e-postasıyla bir kez giriş yaptırıp kullanıcı oluştur (Dashboard > Authentication > Users > Invite user), sonra `insert into yoneticiler (kullanici_id, eposta) ...` ile yönetici yap; `ayar.js`'e URL ve anon anahtarı yaz.
- [ ] **Step 4:** Gerçek projeye karşı kontrol: anonim `curl` ile `…/rest/v1/alimlar` isteği **boş dizi ya da 401** döner. Expected: veri yok.
- [ ] **Step 5: Commit** `finans: supabase kurulum notlari ve ayar` (service-role ve parola dosyaya yazılmaz).

### Task 9: Excel iskeletinin içe aktarılması (yerel, depoya girmez)

**Files:**
- Create: `finans/seed/.gitignore` (`_*.sql`, `_*.json`)
- Üretilen (depoya **girmez**): `finans/seed/_iskelet.sql`

**Interfaces:**
- Consumes: Task 8 projesi; kaynaklar salt okunur: "2027 Mahsul Planı" (`Girdi Fiyatları`, `Girdi Tablosu`, `Kira Listesi`, `Kira Detay`, `Tarla Listesi`) ve Operasyon Sheet `Tarlalar`.
- Produces: `girdiler` (ad, kategori, birim, ambalaj, analiz; **fiyat yok**), `girdi_dozlari` (Girdi Tablosu mahsul dozları), `mazot_katsayilari` (işlem tablosundan `litre_da` ve mahsul başına `gecis_sayisi`), `muhataplar` (`mal_sahibi`: Kira Listesi isimleri), `kira_sozlesmeleri` iskeleti (sahip × sezon `2026-2027`, tutar `null`), `kira_tarlalari` (Kira Detay'daki tarla-sahip eşleşmesi ve alan), `tarlalar` (Operasyon `Tarlalar`'dan tek yönlü kopya + `yonetim_turu` Tarla Listesi'nden).

- [ ] **Step 1:** Excel başlıklarını oku (yazma yok), sütun eşlemesini Iso'ya kısa tabloyla göster, **onayını al**; belirsiz sütun varsa sor.
- [ ] **Step 2:** `_iskelet.sql` üret (fiyat, plan rakamı, ödeme, tutar **alınmaz**), `git status`'ta görünmediğini doğrula (`git check-ignore finans/seed/_iskelet.sql` çıktı verir).
- [ ] **Step 3:** SQL Editor'da çalıştır; Expected: `select count(*)` ile `tarlalar` = Operasyon `Tarlalar` satır sayısı, `girdiler` = Excel'deki girdi sayısı, `kira_sozlesmeleri` = mal sahibi sayısı.
- [ ] **Step 4:** Excel'in revizyon geçmişinde yeni değişiklik olmadığını Iso ile doğrula (yazma yapılmadı kanıtı).

### Task 10: Günlük yedek (Apps Script → "Tarım Yedek" Sheet)

**Files:**
- Create: `apps-script/YedekFinans.gs`
- Modify: `apps-script/Menu.gs` ("Operasyon" menüsüne "Finans yedeğini şimdi al" ve "Günlük yedeği kur")

**Interfaces:**
- Produces: `finansYedegiAl_()` (Script Properties: `SUPABASE_URL`, `SUPABASE_SERVICE_KEY`, `YEDEK_SHEET_ID`; PostgREST ile tüm finans tablolarını okur, her tablo için bir sekmeyi baştan yazar, `Durum` sekmesine zaman ve satır sayıları ekler, Supabase `ayarlar['son_yedek_zamani']`'nı günceller); `gunlukYedekKur_()` (zaman tetikleyicisi, her gün 03:00 Europe/Istanbul).

- [ ] **Step 1:** Iso'dan Drive'da "Tarım Yedek" adlı boş bir Sheet açmasını ve ID'sini Script Properties'e `YEDEK_SHEET_ID` olarak, service_role anahtarını `SUPABASE_SERVICE_KEY` olarak **kendisinin** girmesini iste (anahtarı sohbete yazmaz); tamamlanınca devam.
- [ ] **Step 2:** `finansYedegiAl_()` ve menü girdilerini yaz; `clasp push` ve aynı dağıtımı güncelle (`clasp deploy --deploymentId <mevcut>`; URL değişmez).
- [ ] **Step 3:** Menüden elle çalıştır; Expected: "Tarım Yedek"te her tablo için sekme, satır sayıları Supabase'dekiyle aynı, `Durum`'da yeni satır; Supabase'de `ayarlar['son_yedek_zamani']` güncel.
- [ ] **Step 4:** Günlük tetikleyiciyi kur; Expected: `ScriptApp.getProjectTriggers()` bir kayıt gösterir.
- [ ] **Step 5: Commit** `finans: gunluk yedek isi`

### Task 11: `finans.html` iskeleti, giriş, veri katmanı

**Files:**
- Create: `web/finans.html`, `web/css/finans.css`, `web/js/finans/{bicim,oturum,veri,veri-mock,uygulama}.js`, `finans/test/bicim.test.mjs`
- Doğrula (değiştirme): `web/sw.js` önbellek listesinde `finans` geçmiyor.

**Interfaces:**
- Produces (`bicim.js`, tarayıcıda global `Bicim`, Node'da `export`): `paraStr(sayi): string` (`"1.234,50 TL"`), `sayiStr(sayi, hane = 1): string` (`"758,7"`), `tarihStr(isoTarih): string` (`"06.12.2026"`).
- Produces (`oturum.js`): `girisBaglantisiGonder(eposta): Promise<void>`, `oturumuAl(): Promise<{eposta}|null>`, `cikis(): Promise<void>`, `yoneticiMi(): Promise<boolean>` (`yoneticiler` sorgusu).
- Produces (`veri.js`; `veri-mock.js` aynı arayüz, sahte veriyle, **yalnızca** `location.hostname === 'localhost'` ve `?mock=1` iken yüklenir): `alimlariListele(sezonId)`, `alimKaydet(taslak)`, `odemeEkle(alimId, tarih, tutar, yontem, not)`, `girdileriListele()`, `fiyatGecmisi(girdiId)`, `stokOzeti()`, `sayimKaydet(girdiId, tarih, sayilan, acilis, birimMaliyet)`, `kiraOzeti(sezonId)`, `mahsulMaliyeti(sezonId, bugun)` (`bugun` null: satışa kadar tahmini; dolu: bugüne kadar işleyen), `stoktaBekleyenPara(sezonId, bugun)`, `borcYaslandirma(bugun)`, `vadeKiyasi(alimId)` ve taslak için `vadeKiyasiOnizleme(taslak): {vadeli, pesin, fark}` (kaydetmeden, aynı formülle), `kategoriOzeti(sezonId)`, `personelOzeti(sezonId)`, `sonYedek()`, `finansmanAyariniAl(sezonId): {oranlar: {gecerliTarih: string, yillikYuzde: number}[], satisTarihleri: {mahsul: string, tarih: string}[]}`, `finansmanAyariniKaydet(sezonId, oranlar, satisTarihleri)` (oranlar tarih sırasıyla; geçmiş satır silinmez, yalnız yeni gerçerli_tarih eklenir). Hepsi `Promise`; hata fırlatırsa `Error.message` Türkçe.
- Produces (`uygulama.js`): sekme yönlendirici; her `ekran-*.js` `{ ad: string, goster(kapsayici: HTMLElement): Promise<void> }` nesnesini `Ekranlar` kaydına ekler.

- [ ] **Step 1: Failing test'ler** (`bicim.test.mjs`): `paraStr(1234.5) === '1.234,50 TL'`, `paraStr(0) === '0,00 TL'`, `paraStr(-250) === '-250,00 TL'`, `sayiStr(758.7) === '758,7'`, `tarihStr('2026-12-06') === '06.12.2026'`, `tarihStr('2026-09-01') === '01.09.2026'`.
- [ ] **Step 2:** `npm test` Expected: FAIL.
- [ ] **Step 3:** `bicim.js` yaz; ardından `finans.html` (Türkçe, mobil uyumlu; giriş formu → bağlantı gönderildi mesajı → sekmeli ana ekran; yönetici olmayan giriş "Bu sayfa yalnızca yöneticiye açıktır." gösterir), `finans.css`, `oturum.js`, `veri.js` (supabase-js CDN), `veri-mock.js`, `uygulama.js`.
- [ ] **Step 4:** `npm test` Expected: PASS. `python3 -m http.server 8000` (web/ içinde) ile `http://localhost:8000/finans.html?mock=1` aç; Expected: sekmeler görünür, konsolda hata yok; `grep -n finans web/sw.js` Expected: çıktı yok.
- [ ] **Step 5: Commit** `finans: sayfa iskeleti, giris ve veri katmani`

### Task 12: Alımlar ve ödemeler ekranları

**Files:**
- Create: `web/js/finans/alim-taslagi.js`, `web/js/finans/ekran-alimlar.js`, `web/js/finans/ekran-odemeler.js`, `finans/test/alim-taslagi.test.mjs`

**Interfaces:**
- Produces (`alim-taslagi.js`): `taslagiDogrula(taslak): { gecerli: boolean, hatalar: string[] }` ve `kalemTutariHesapla(miktar, birimFiyat): number`. Kurallar: her kalemde `kategori_id` zorunlu; personel kategorisinde `personel_id` zorunlu; `vadeli` ise `vade_tarihi` ≥ `tarih`; `|tutar − miktar×birim_fiyat| ≤ 0.01`; en az bir kalem; stoklu girdide `taban_miktar` > 0.
- `ekran-alimlar.js`: liste (sezon süzgeci, vade durumu rozeti), "Yeni alım" formu (kalem ekle/çıkar, kategori seçici, personel seçici, sistem hesaplı toplam, vade faizi önizlemesi, **vade kıyası kutusu**: "Vadeli ek maliyet / peşin ek maliyet / fark", vadeli seçiliyken ve satış tarihi tanımlıyken görünür; fark pozitifse "Vade, peşinden X TL pahalı.", negatifse "Vade, peşinden X TL avantajlı."; satış tarihi ya da oran tanımsızsa "Vade kıyası için Özet'te paranın maliyetini gir."), kayıt `veri.alimKaydet(taslak)`; `ekran-odemeler.js`: vade takvimi (`alim_ozeti` borçlu satırlar, vadeye göre) ve üstte **borç yaşlandırma** kovaları (`borc_yaslandirma`), "Ödeme gir" iletişim kutusu; hata iletileri olduğu gibi gösterilir.

- [ ] **Step 1: Failing test'ler:** kategorisiz kalem → `gecerli:false` ve hata metni "Kategori seçilmeli."; personel kategorisinde personelsiz → "Personel seçilmeli."; vadeli alım vadesiz → "Vade tarihi gerekli."; vade tarihi alım tarihinden önce → "Vade tarihi alım tarihinden önce olamaz."; tutar uyumsuzluğu → "Kalem tutarı miktar × birim fiyata eşit olmalı."; geçerli taslak → `{gecerli:true, hatalar:[]}`.
- [ ] **Step 2:** `npm test` Expected: FAIL.
- [ ] **Step 3:** `alim-taslagi.js` ve iki ekranı yaz.
- [ ] **Step 4:** `npm test` Expected: PASS. Mock sayfada tarayıcıda: geçersiz taslak kaydedilmez ve hatalar görünür; geçerli taslak listede belirir; ödeme kalan borcu aşınca mock hata mesajı kutuda görünür; vadeli taslakta vade kıyası kutusu spec kural 13 örneğiyle (fark +50.547,95 TL, "Vade, peşinden … pahalı.") görünür; borç yaşlandırma kovaları vade takviminin toplamına eşit.
- [ ] **Step 5: Commit** `finans: alimlar ve odemeler ekranlari`

### Task 13: Girdiler ve envanter ekranları

**Files:**
- Create: `web/js/finans/ekran-girdiler.js`, `web/js/finans/ekran-envanter.js`

**Interfaces:**
- `ekran-girdiler.js`: katalog tablosu (ad, kategori, birim, stoklu, güncel tahmini fiyat + tarihi), satıra dokununca fiyat geçmişi listesi (tarih, tedarikçi, birim fiyat); `ekran-envanter.js`: `stok_ozeti` tablosu (miktar, ortalama maliyet, değer), "Sayım gir" (açılış işaretiyle; açılışta birim maliyet zorunlu), sayım sonrası "kullanılan X, mahsullere dağılım" özeti.

- [ ] **Step 1:** Ekranları yaz.
- [ ] **Step 2:** Mock sayfada doğrula: iki alımlı girdi geçmişte 2 satır ve güncel fiyat sonuncu; sayım gir → kullanılan miktar ve dağılım gösterilir; sayılan > beklenen → "Fark stok düzeltmesi olarak kaydedildi." iletisi.
- [ ] **Step 3: Commit** `finans: girdiler ve envanter ekranlari`

### Task 14: Kira ekranı

**Files:**
- Create: `web/js/finans/ekran-kira.js`

**Interfaces:**
- Mal sahibi bazlı liste (`kira_ozeti`: alan, anlaşılan, ödenen, kalan, bitiş uyarısı rozeti), satırdan sözleşme ve ödemeler; "Ödeme gir" (aşan ödemede Türkçe hata gösterilir); sözleşme türü `kira`/`muvafakatname`.

- [ ] **Step 1:** Ekranı yaz.
- [ ] **Step 2:** Mock sayfada doğrula: bitişi yaklaşan sözleşmede uyarı rozeti; toplam satırı sahip toplamlarına eşit.
- [ ] **Step 3: Commit** `finans: kira ekrani`

### Task 15: Özet, maliyet, kategori ve personel ekranları

**Files:**
- Create: `web/js/finans/ekran-ozet.js`, `web/js/finans/ekran-maliyet.js`

**Interfaces:**
- `ekran-ozet.js`: sezon toplam alım, ödenen, kalan borç, yaklaşan vadeler (≤ 14 gün), stok değeri, **son yedek zamanı** (24 saatten eskiyse uyarı), **"Paranın maliyeti" ayarı** (oran tarihçesi: tarihli satırlar, yeni satır eklenir, eskisi silinmez; ve her mahsulün satış tarihi; boşsa maliyet raporunda "Önce paranın maliyeti ayarını gir." uyarısı); `ekran-maliyet.js`: "Mahsul maliyeti" tablosu (kendi yeri ve icar TL/da, vade faizi ve fırsat maliyeti **ayrı satır**; fırsat maliyeti iki sütunda: "bugüne kadar işleyen" (`p_bugun` = bugün) ve "satışa kadar tahmini"; ayrı satır **"Stokta bekleyen paranın maliyeti"** mahsul toplamına karışmaz; icar sütununda kira fırsat maliyeti dahil), "Kategoriler" tablosu (toplam = alım toplamı), "Personel" görünümü (kişi bazında tutar/ödenen).

- [ ] **Step 1:** Ekranları yaz.
- [ ] **Step 2:** Mock sayfada doğrula: kategori toplamı özet sayfasındaki alım toplamına eşit; personel satırları yalnız personel kategorili kalemlerden; yedek 24 saatten eskiyse uyarı görünür; mock sezonda "bugüne kadar" sütunu "satışa kadar" sütunundan küçük (satıştan sonra eşit); "Stokta bekleyen para" satırı mahsul toplamında yok; oran satırı eklenince eski ödemelerin tutarı değişmiyor.
- [ ] **Step 3: Commit** `finans: ozet, maliyet, kategori ve personel ekranlari`

### Task 16: Gizlilik taraması ve belgeler

**Files:**
- Create: `finans/test/gizlilik.test.mjs`
- Modify: `CLAUDE.md` (bölüm 3'e "finans verisi yalnız yönetici, Supabase'te" notu, bölüm 14'te "stok takibi/maliyet hesabı" satırına "yönetici tarafında `finans/` modülünde yapıldı" notu, yeni kısa "16. Finans modülü" bölümü: mimari, `finans/README.md` ve spec bağlantısı), `web/README.md` (`finans.html` ve `js/finans/` satırları)

**Interfaces:**
- Test'ler depo dosyalarını okur: (1) `web/index.html`, `web/js/{app,arayuz,api,kuyruk,depo,harita,oturum,config,konum}.js`, `web/sw.js` içinde `finans`, `supabase` geçmez; (2) depoda (node_modules, docs hariç) bulunan her `eyJ…` JWT'sinin yükü çözülür ve `role === 'service_role'` olan yoktur; (3) `finans/seed/` altında izlenen dosya yalnızca `.gitignore`'dur (`git ls-files finans/seed`); (4) `apps-script/` içinde sabit gömülü anahtar yoktur (`SUPABASE_SERVICE_KEY` yalnız `getProperty` ile okunur).

- [ ] **Step 1: Failing test'ler** yaz (yukarıdaki dört denetim) ve bilerek bozuk bir örnekle (geçici bir dosyaya sahte `service_role` JWT yazıp) testin yakaladığını doğrula, sonra geçici dosyayı sil.
- [ ] **Step 2:** `npm test` Expected: gerçek depoda PASS.
- [ ] **Step 3:** CLAUDE.md ve README güncellemelerini yaz.
- [ ] **Step 4: Commit** `finans: gizlilik taramasi ve belgeler`

### Task 17: Kabul (Iso ile, gerçek projede)

**Files:** yok (doğrulama).

- [ ] **Step 1:** Spec bölüm 12'deki her kabul kriterini Iso'yla gerçek `finans.html` üzerinde tek tek çalıştır: e-posta bağlantısıyla giriş; başka e-posta ve anonim isteğin hiçbir satır okuyamadığı (gerçek projeye karşı `anon` anahtarla her tabloya `select`); gerçek bir vadeli gübre alımı + kısmi ödeme; iki farklı fiyatlı iki alım; açılış sayımı + alım + yeni sayım; kira ödemesi ve bitiş uyarısı; mahsul TL/da raporu; yedek zamanı görünür.
- [ ] **Step 2:** Şoför uygulamasını (`?s=`) ve mevcut yönetici ekranını (`?y=`) aç; Expected: değişiklik yok, ağ sekmesinde `supabase` isteği yok.
- [ ] **Step 3:** CLAUDE.md'de ilgili kutuları (gerçek teste göre) ve `finans/README.md`'de sürüm notunu güncelle. Başarısız kriter varsa ilgili görev yeniden açılır.
- [ ] **Step 4: Commit** `finans: faz A kabul`
