# Yönetici Tarla Yönetimi Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Yönetici ekranında ölçme aracı, uydu üzerinde yeni tarla çizme/kaydetme, tarla detayı (mahsul geçmişi, kadastro, yönetim şekli) ve tarlanın faaliyet geçmişini eklemek; şoför ekranı değişmeden.

**Architecture:** Sınır/ad/alan Sheet'e `tarla_ekle` ile yazılır (şoför kaynağı); mahsul geçmişi, kadastro ve yönetim şekli Supabase'te `tarla_id` ile durur. Ekranlar veriye tek katmandan (`web/js/tarla-veri.js`) erişir; böylece Faz B/C'de kaynak değişimi kolay olur. Ölçme, ortak bir Leaflet modülüdür (`web/js/olcum.js`).

**Tech Stack:** Düz HTML/CSS/JS (IIFE modüller, framework/build yok), Leaflet 1.9.4, Apps Script (clasp), Supabase (supabase-js CDN), Node `node:test` (saf fonksiyon testleri).

**Spec:** `docs/superpowers/specs/2026-12-06-yonetici-tarla-yonetimi-design.md`

## Global Constraints

- Arayüzde görünen her metin Türkçe; kod tanımlayıcıları ASCII.
- Framework yok, build adımı yok; harita Leaflet (CDN).
- Yeni alanlar (`kaynak`, kadastro, mahsul geçmişi, yönetim şekli) şoför yanıtına, `index.html`'e şoför modunda yüklenen veriye, `localStorage` önbelleğine ve service worker önbelleğine **girmez**.
- `tarla_ekle` ve `tarla_isleri` yalnız yönetici token'ıyla çalışır (`EYLEM_ROLLER`).
- Her POST `istemci_islem_id` taşır; yazmada `LockService.getScriptLock()`.
- Alan her zaman dekar (`m² / 1000`, 1 ondalık); `tarla_id` biçimi `T###`; sınırlar: en az 3, en çok 200 köşe.
- **Gizlilik testi kısıtı:** `finans/test/gizlilik.test.mjs`, şoför dosyalarında (`web/index.html`, `web/sw.js`, `web/js/{app,arayuz,api,kuyruk,depo,harita,oturum,config,konum}.js`) "finans" ya da "supabase" geçerse kırılır. Supabase adresi/anahtarı, `supabase-js` yüklemesi ve "Finans girişi" metni/bağlantısı bu dosyalara **girmez**; yalnız yeni `web/js/tarla-veri.js` ve `web/js/yonetici-tarla.js` dosyalarında durur ve yalnız yönetici modunda dinamik yüklenir. Her görev sonunda `cd finans && npm test` (şu an 114 geçiyor) çalıştırılır.
- Mevcut şoför akışı ve `finans/`, `web/finans.html`, `web/js/finans/` dosyalarına dokunulmaz; ortak dosyalara (`index.html`, `app.js`, `arayuz.js`, `sw.js`, `Sabitler.gs`, `Api.gs`) yalnız ekleme yapılır.
- Küçük commit; commit/push yalnız kullanıcı isteyince.
- Web dağıtımı: Apps Script için **aynı deployment** güncellenir (URL değişmez).

## Review Focus

- Halka kendini keserse ya da 3'ten az köşe varsa `tarla_ekle` reddeder (`Geometri.gs` testi).
- Aynı `istemci_islem_id` ikinci kez gelirse tek tarla oluşur.
- Aynı ada sahip ikinci tarla (büyük/küçük harf farkı ve baştaki/sondaki boşluk dahil) reddedilir.
- "Tarlaları içe aktar" yeniden çalışınca `kaynak = uygulama` satırları ve `tarla_id`'leri korunur.
- Şoför token'ıyla `tarla_ekle` / `tarla_isleri` `yetkisiz` döner; şoför `tarlalar`/`durum` yanıtında `kaynak` ya da yeni alan yok.
- Supabase oturumu yokken tarla kartı çalışır, yalnız Detay bölümü giriş ister.
- Ölçme açıkken tarlaya dokunmak kart açmaz; ölçme kapanınca kart yine açılır.
- Çizim sırasında uydu katmanı olmayan çevrimdışı durumda "çizim için bağlantı gerekir" mesajı (kayıt kuyruğa girmez).

---

### Task 1: Ölçme modülü ve yönetici bağlantısı

**Files:**
- Create: `web/js/olcum.js`, `test/olcum.test.js`
- Modify: `web/index.html` (script etiketi, "📏 Ölç" düğmesi `#yonetici-harita-alan` içinde, `#olcum-panel`), `web/css/style.css`, `web/js/app.js` (yönetici modunda bağlama), `web/sw.js` (`olcum.js` önbelleğe, cache adı +1)

**Interfaces:**
- Produces: `Olcum.mesafeMetre(noktalar: {enlem,boylam}[]) -> number`; `Olcum.alanMetrekare(noktalar) -> number`; `Olcum.cevreMetre(noktalar) -> number`; `Olcum.metin.mesafe(m) -> "850 m"|"1,2 km"`; `Olcum.metin.alan(m2) -> "12,5 da"`; `Olcum.baglan(harita: L.Map, secenek: {kip: 'mesafe'|'alan', panelId: string, acilisTiklamasiEngelle: (b: boolean)=>void}) -> {ac(kip), kapat(), noktalar() -> {enlem,boylam}[], geriAl(), temizle(), dinle(fn)}`. Saf fonksiyonlar `module.exports` ile (Node testi için) da dışa verilir.

- [ ] **Step 1: Failing tests** in `test/olcum.test.js` (`node:test`): `mesafeMetre` iki nokta 0,01° enlem farkı ≈ 1111 m (±1); `alanMetrekare` 100 m × 100 m kare ≈ 10000 (±%0,5); köşe sırası ters olsa da alan pozitif; 3'ten az nokta `0`; `metin.mesafe(850) === '850 m'`, `metin.mesafe(1234) === '1,2 km'`; `metin.alan(12500) === '12,5 da'`.
- [ ] **Step 2:** `node --test test/olcum.test.js` → FAIL (modül yok).
- [ ] **Step 3: Implement saf fonksiyonlar** in `web/js/olcum.js`. Mesafe haversine (R = 6371000). Alan: noktaları ilk noktaya göre yerel düzleme (x = Δboylam·cos(enlem₀)·111320, y = Δenlem·110574) izdüşürüp shoelace. `module.exports` yalnız `typeof module !== 'undefined'` iken.
- [ ] **Step 4:** testler PASS.
- [ ] **Step 5: Implement `Olcum.baglan`** (Leaflet: tıkla nokta ekle, `L.polyline`/`L.polygon` önizleme, noktalar `L.circleMarker` sürüklenebilir (`draggable` divIcon marker), canlı sonuç `#olcum-panel`'e: Mesafe kipi → "Toplam: X · Son kısım: Y"; Alan kipi → "Alan: X da (Y m²) · Çevre: Z"; düğmeler: Geri al, Temizle, Kapat, kip değiştir). `acilisTiklamasiEngelle(true)` ölçme açıkken, `false` kapanınca çağrılır.
- [ ] **Step 6: Wire** `app.js` yönetici başlatmasında: "📏 Ölç" düğmesi `Olcum.baglan(HaritaYonetici.harita(), …)`; `harita.js` fabrikasına `harita()` (map döndürür) eklenir; `yoneticiTarlaTiklandi` başında `hal.olcumAcik` ise `return`.
- [ ] **Step 7: Verify** mock veriyle tarayıcıda (harness `web/_t*.html`, bittiğinde silinir): iki nokta → mesafe metni, üç+ nokta alan kipinde alan, geri al/temizle, ölçme açıkken tarla kartı açılmaz, kapanınca açılır; şoför modunda "Ölç" düğmesi görünmez; konsolda hata yok.
- [ ] **Step 8: Commit** `Olcum modulu ve yonetici haritasina olcme araci`.

---

### Task 2: `Tarlalar.kaynak` kolonu ve içe aktarmada koruma

**Files:**
- Modify: `apps-script/Sabitler.gs` (`BASLIKLAR.Tarlalar` sonuna `'kaynak'`), `apps-script/IceAktarTarlalar.gs`, canlı Sheet (başlık hücresi)
- Create: `apps-script/test/ice-aktar.test.js`

**Interfaces:**
- Produces: `Tarlalar` satırında `kaynak` kolonu (`''`/`xfarm` | `uygulama`); `icAktarKorunacakSatirlar_(mevcutVeri: any[][], baslik: string[]) -> any[][]` (kaynak = `uygulama` olan satırları döndürür); içe aktarma sonunda bu satırlar kaynak satırlarının **ardına** yazılır, `enBuyukNo` hesabına dahildir.

- [ ] **Step 1: Failing test** (`vm` ile `.gs` yükleyip): 3 satırlık `mevcutVeri`'den yalnız `kaynak = uygulama` olan döner; boş `kaynak` satırı dönmez.
- [ ] **Step 2:** FAIL.
- [ ] **Step 3: Implement** `icAktarKorunacakSatirlar_` ve içe aktarmaya bağla: `clearContent` sonrası kaynak satırları + korunan satırlar yazılır; `tarla_id` sayacı korunan satırların en büyük numarasını da dikkate alır; mesaj kutusuna "N uygulama tarlası korundu".
- [ ] **Step 4:** PASS. Sheet'e `kaynak` başlığını ekle (menüden ya da `clasp run` ile bir kereliğine).
- [ ] **Step 5: Verify** canlı Sheet'te içe aktarmayı çalıştır: 108 tarla ve toplam alan değişmedi, `kaynak` kolonu boş.
- [ ] **Step 6: Commit** `Tarlalar kaynak kolonu: uygulama tarlalari ice aktarmada korunur`.

---

### Task 3: `Geometri.gs` doğrulama ve `tarla_ekle`

**Files:**
- Create: `apps-script/Geometri.gs`, `apps-script/EylemTarlaEkle.gs`, `apps-script/test/geometri.test.js`
- Modify: `apps-script/Api.gs` (`EYLEM_ROLLER.tarla_ekle = ['yonetici']`, `EYLEM_YONTEM.tarla_ekle = 'POST'`, `yaziEylemi_` yönlendirme), `apps-script/EylemYazma.gs` (dispatch)

**Interfaces:**
- Produces: `geometriDogrula_(geo: object) -> {ok: true, halka: [lng,lat][]} | {ok: false, hata: 'koseler_yetersiz'|'kose_fazla'|'kendini_kesiyor'|'koordinat_gecersiz'|'geometri_hatali'}`; `geometriAlanM2_(halka) -> number`; `geometriMerkez_(halka) -> {enlem, boylam}` (alan ağırlıklı merkez); `eylemTarlaEkle_(govde: {ad, koy?, mahsul?, geometri, istemci_islem_id}, kimlik) -> {ok: true, tarla_id, alan_da} | {ok: false, hata: 'ad_gerekli'|'ad_mevcut'|<doğrulama hataları>}`.

- [ ] **Step 1: Failing tests** (`node:test`, `vm` yüklemesi): kare geçerli; 2 köşe `koseler_yetersiz`; 201 köşe `kose_fazla`; kelebek (kendini kesen) `kendini_kesiyor`; enlem 95 `koordinat_gecersiz`; 1 ha'lık kare için `geometriAlanM2_` ≈ 10000 (±%0,5); merkez karenin ortası (±1e-6).
- [ ] **Step 2:** FAIL.
- [ ] **Step 3: Implement** `Geometri.gs` (kapalı halka otomatik kapatılır, GeoJSON Polygon tek halka; kesişme testi O(n²) segment kesişimi, komşu segmentler hariç).
- [ ] **Step 4:** testler PASS.
- [ ] **Step 5: Implement `eylemTarlaEkle_`** `EylemTarlaEkle.gs`: kilit al; `istemci_islem_id` tekrarını `Kayitlar` ya da mevcut `istemciIslemKontrol_` mekanizmasıyla (EylemYazma.gs'deki desen) önceki sonucu dönerek ele al; ad boş/mevcut kontrolü (`trim` + küçük harf karşılaştırması, `tr` yereli); `tarla_id` = en büyük `T###` + 1; alan `geometriAlanM2_/1000` 1 ondalık; `yol_tarifi_url` mevcut `yolTarifiUret_`; satırı `aktif = Evet`, `kaynak = uygulama` ile ekle; `Kayitlar`'a `eylem = tarla_ekle` yaz.
- [ ] **Step 6: Verify** `clasp push` + aynı deployment güncelle; yönetici token'ıyla curl ile test tarlası ekle → Sheet satırı doğru; aynı `istemci_islem_id` ile tekrar → tek satır; şoför token'ıyla `yetkisiz`; test satırı Sheet'ten silinir.
- [ ] **Step 7: Commit** `tarla_ekle eylemi ve geometri dogrulama`.

---

### Task 4: `tarla_isleri` eylemi

**Files:**
- Create: `apps-script/EylemTarlaIsleri.gs`
- Modify: `apps-script/Api.gs` (rol `['yonetici']`, yöntem `GET`)

**Interfaces:**
- Produces: `eylemTarlaIsleri_(params: {tarla_id}, kimlik) -> {ok: true, isler: IsEmri[]}`; `IsEmri` = bölüm 7.3 iş emri beyaz listesi (mevcut `isEmriBeyazListe_`/`durum` serileştiricisi yeniden kullanılır), tarihe göre yeniden eskiye.

- [ ] **Step 1:** Mevcut `durum` iş emri serileştiricisini bul (`EylemDurum.gs`), `tarla_id` filtresiyle tüm durum/tarihler için yeniden kullan; yeni serileştirici yazma.
- [ ] **Step 2: Implement** `eylemTarlaIsleri_`: `tarla_id` yoksa `{ok:false, hata:'tarla_gerekli'}`.
- [ ] **Step 3: Verify** (deploy sonrası) yönetici token'ı: bilinen bir tarlanın (Alasdere) işleri tarihe göre sıralı döner; anahtarlar 7.3 iş emri listesiyle birebir; şoför token'ı `yetkisiz`.
- [ ] **Step 4: Commit** `tarla_isleri eylemi`.

---

### Task 5: Gizlilik kontrol betiği

**Files:**
- Create: `test/gizlilik-sofor.mjs` (`node` betiği; `API_URL` `web/js/config.js`'ten, `SOFOR_TOKEN` ortam değişkeninden okunur, repoya yazılmaz)

**Interfaces:**
- Consumes: `tarlalar`, `durum`, `tarla_ekle`, `tarla_isleri` eylemleri.

- [ ] **Step 1: Implement** betik: şoför token'ıyla `tarlalar` ve `durum` yanıtlarındaki tüm anahtarları (iç içe) beyaz listeyle (CLAUDE.md 7.3) karşılaştırır; `kaynak`, `ada`, `parsel`, `ic_not`, `yonetim`, `kadastro` kelimelerini içeren herhangi bir anahtar varsa FAIL; `tarla_ekle`/`tarla_isleri` çağrıları `hata: 'yetkisiz'` dönmeli.
- [ ] **Step 2: Verify** `SOFOR_TOKEN=… node test/gizlilik-sofor.mjs` → PASS.
- [ ] **Step 3: Commit** `Sofor yanitlari icin gizlilik kontrol betigi`.

---

### Task 6: Supabase göçü `008_tarla_detay.sql`

**Files:**
- Create: `finans/supabase/migrations/008_tarla_detay.sql`, `finans/test/tarla_detay.test.mjs` (finans oturumuyla koordineli: yalnız yeni dosyalar)

**Interfaces:**
- Produces: tablolar `tarla_mahsul_gecmisi(id, tarla_id → tarlalar.id, yil int, mahsul text, not text, zaman damgaları, unique(tarla_id, yil))`, `tarla_kadastro(id, tarla_id → tarlalar.id unique, ada, parsel, pafta, tapu_cinsi, belge_baglantisi, not, zaman damgaları)`; ikisinde RLS yalnız `yoneticiler`; mevcut zaman damgası tetikleyicisi.

- [ ] **Step 1: Failing test** (PGlite, mevcut `finans/test` deseni): yönetici olmayan rol her iki tabloyu okuyamaz/yazamaz; yönetici ekler/okur; aynı (tarla, yıl) ikinci kez `unique` ihlali; `tarla_kadastro` tarla başına tek satır.
- [ ] **Step 2:** `cd finans && npm test` → FAIL.
- [ ] **Step 3: Implement** göç (007'deki RLS örüntüsüyle).
- [ ] **Step 4:** `npm test` PASS (gizlilik taraması dahil).
- [ ] **Step 5:** Göçü Iso Supabase SQL Editor'de çalıştırır (adım adım talimat verilir; `service_role` kullanılmaz); "Success" teyidi alınmadan sonraki göreve geçilmez.
- [ ] **Step 6: Commit** `Supabase 008: tarla mahsul gecmisi ve kadastro`.

---

### Task 7: `tarla-veri.js` katmanı ve yönetici Supabase oturumu

**Files:**
- Create: `web/js/tarla-veri.js` (Apps Script çağrıları, şoför dosyalarında geçerli sözcük kısıtına uyar), `web/js/yonetici-tarla.js` (Supabase bağlantısı, oturum, detay okuma/yazma, "giriş" bağlantısı; yalnız yönetici modunda `<script>` ile dinamik yüklenir; `web/js/finans/ayar.js` değerleri oradan **import edilir**, kopyalanmaz)
- Modify: `web/index.html` (yalnız `tarla-veri.js` etiketi; `yonetici-tarla.js` etiketi yok, dinamik yüklenir), `web/sw.js` (yalnız `tarla-veri.js` önbelleğe; `yonetici-tarla.js` ve Supabase önbelleğe girmez)

**Interfaces:**
- Produces (hepsi `Promise`): `TarlaVeri.tarlaEkle({ad, koy?, mahsul?, geometri}) -> {tarla_id, alan_da}`; `TarlaVeri.tarlaIsleri(tarlaId) -> IsEmri[]`; `YoneticiTarla.yukle() -> Promise<void>` (dinamik yükleme; `window.YoneticiTarla`); `TarlaVeri.detayGetir(tarlaId) -> {oturum: boolean, mahsulGecmisi: {yil, mahsul, not}[], kadastro: {ada, parsel, pafta, tapu_cinsi, belge_baglantisi, not}|null, yonetimTuru: 'kendi_yeri'|'icar'|'musterek'|null}`; `TarlaVeri.detayKaydet(tarlaId, tarlaBilgisi: {ad, koy, mahsul, alan_da}, detay) -> void` (Supabase `tarlalar` satırını yoksa `tarla_id` ile oluşturur / tembel upsert); `TarlaVeri.oturumVarMi() -> Promise<boolean>`.

- [ ] **Step 1:** `yonetici-tarla.js` yönetici modunda `app.js`'ten **sözcük içermeyen** bir çağrıyla (`document.createElement('script')`, dosya adı `js/yonetici-tarla.js`) yüklenir; `supabase-js`'i dinamik yükler ve oturumu `persistSession: true` ile `finans.html` ile aynı depolama anahtarıyla kullanır (aynı kök → paylaşılan oturum). Şoför modunda bu dosya ve Supabase hiç yüklenmez (şoför sayfasında Supabase ağ isteği yok).
- [ ] **Step 2: Implement** metotlar; `tarlaEkle`/`tarlaIsleri` `Api.post/get` çağırır; `detay*` Supabase'e gider; oturum yoksa `detayGetir` `{oturum:false}` döner, hata fırlatmaz.
- [ ] **Step 3: Verify** (mock): oturum yokken `detayGetir` `oturum:false`; şoför modunda Supabase isteği yok (ağ günlüğü).
- [ ] **Step 4: Commit** `TarlaVeri katmani ve yonetici Supabase oturumu`.

---

### Task 8: Yeni tarla çizme arayüzü

**Files:**
- Create: `web/js/tarla-ciz.js`
- Modify: `web/index.html` (`➕ Yeni tarla` düğmesi yalnız yönetici, `#tarla-ciz-modal`), `web/css/style.css`, `web/js/app.js` (bağlama, kayıt sonrası `yoneticiTarlalariYukle` yeniden çağrı), `web/sw.js`

**Interfaces:**
- Consumes: `Olcum.baglan(...).noktalar()`, `TarlaVeri.tarlaEkle`, `TarlaVeri.detayKaydet`.
- Produces: `TarlaCiz.baslat(harita, {onKaydedildi: (tarlaId) => void})`.

- [ ] **Step 1:** Akış: düğme → uydu katmanına geç → `Olcum` Alan kipi → "Bitir" (≥3 nokta) → form (ad zorunlu, köy, mahsul açılır listesi `Buğday/Ayçiçeği/Kanola/Boş`) → "Kaydet".
- [ ] **Step 2:** Mevcut tarlalarla çakışma: poligon merkezi mevcut tarlalardan birinin içindeyse "X ile çakışıyor olabilir" uyarısı (engellemez).
- [ ] **Step 3:** Kaydet: `tarlaEkle` → başarılıysa `detayKaydet(…)` (Supabase `tarlalar` satırı); Supabase başarısızsa "Tarla eklendi, ayrıntılar kaydedilemedi" uyarısı, tarla yine de görünür; Sheet hatasında (`ad_mevcut`, `kendini_kesiyor` …) Türkçe hata metni, çizim silinmez.
- [ ] **Step 4:** Bağlantı yoksa (`navigator.onLine === false`) "Çizim için bağlantı gerekir" mesajı; kuyruğa yazılmaz.
- [ ] **Step 5: Verify** mock API ile: çiz → kaydet → yeni tarla haritada; kendini kesen çizimde hata metni; ad boşken Kaydet pasif; şoför modunda düğme yok.
- [ ] **Step 6: Commit** `Yonetici: yeni tarla cizme ve kaydetme`.

---

### Task 9: Tarla detayı ve faaliyet listesi (yönetici kartı)

**Files:**
- Create: `web/js/yonetici-tarla-arayuz.js` (Detay bölümünün HTML'i ve olayları; "giriş" bağlantısı burada, yalnız yönetici modunda dinamik yüklenir)
- Modify: `web/js/arayuz.js` (`yoneticiKartGoster` yalnız Faaliyetler bölümü ve Detay için boş bir `<div id="tarla-detay-alan">` kap yerleştirir; "finans"/"supabase" sözcüğü yok), `web/js/app.js` (`yoneticiTarlaTiklandi`), `web/css/style.css`

**Interfaces:**
- Consumes: `TarlaVeri.tarlaIsleri`, `TarlaVeri.detayGetir`, `TarlaVeri.detayKaydet`, mevcut `eylemler.gecmisGetir`.
- Produces: `Arayuz.yoneticiKartGoster(ctx)` ek alanlar: `ctx.tarlaIsleriGetir(tarlaId) -> Promise<IsEmri[]>`, `ctx.detay.getir(tarlaId)`, `ctx.detay.kaydet(tarlaId, detay)`.

- [ ] **Step 1:** Kartta "Faaliyetler" bölümü: `tarlaIsleri` sonucu tarihe göre (yeniden eskiye); satır: tarih, iş türü/alt tür, durum rozeti, girdiler; dokununca mevcut `gecmisGetir` ile değişiklik geçmişi açılır.
- [ ] **Step 2:** "Detay" bölümü: oturum yoksa giriş bağlantısı (metin ve adres yalnız `yonetici-tarla-arayuz.js`'te); oturum varsa üç blok: **Mahsul geçmişi** (liste + satır ekle/düzenle/sil, yıl benzersiz), **Kadastro kaydı** (ada, parsel, pafta, tapu cinsi, belge bağlantısı, not; `ada/parsel` boşsa Sheet'ten gelen yönetici değeri ön doldurulmaz, çünkü API göndermez), **Yönetim şekli** (kendi yeri / icar / müşterek). "Kaydet" tek `detayKaydet` çağrısı.
- [ ] **Step 3:** Hata yönetimi: Supabase hatasında Türkçe uyarı, form değerleri korunur.
- [ ] **Step 4: Verify** mock: oturum yok → giriş bağlantısı; oturum var → ekle/düzenle/sil, yenileyince durur (mock depo); faaliyet listesi sıralı; geçmiş açılır; şoför kartı değişmedi.
- [ ] **Step 5: Commit** `Yonetici tarla karti: faaliyetler ve detay`.

---

### Task 10: Dağıtım, gerçek veri doğrulaması ve belge güncellemesi

**Files:**
- Modify: `CLAUDE.md` (bölüm 6.1 `kaynak`, 7.2 yeni eylemler, 9 yönetici ekranı, 13 yeni aşama kutuları — tek düzenleyici olarak finans oturumuyla koordineli), `web/README.md`, `web/sw.js` (cache adı +1)

- [ ] **Step 1:** `clasp push` ve aynı deployment'ı güncelle; Task 5 betiğini çalıştır → PASS.
- [ ] **Step 2:** Iso ile gerçek veri doğrulaması: yönetici ekranında bir test tarlası çiz → Sheet'te görünür → şoför ekranında görünür → detayını doldur → test tarlasını `aktif = Hayır` yap.
- [ ] **Step 3:** CLAUDE.md ve README güncellemesi; kabul kutuları yalnız gerçekten doğrulananlar için işaretlenir.
- [ ] **Step 4: Commit** (kullanıcı isteyince).
