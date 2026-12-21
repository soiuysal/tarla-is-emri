# web

GitHub Pages kaynağı. Tek sayfalık statik uygulama (`index.html` + düz JS/CSS, framework ve build adımı yok). Mod URL parametresinden belirlenir:

- Şoför: `?s=<sofor_token>`
- Yönetici: `?y=<yonetici_token>`

Ayrıntılı tasarım için bkz. proje köküdeki `CLAUDE.md` (bölüm 4, 8, 9, 10, 11).

## Dosyalar

```
index.html        Tüm ekranların iskeleti (şoför + yönetici + modallar), <script> sırası önemli
manifest.json      PWA: ana ekrana ekleme
sw.js              Service worker: uygulama dosyalarını önbelleğe alır
icons/             PWA ikonları + mahsul rozeti görseli (icons/mahsul-kanola.png)
css/<kapı>.css     Kapı başına stiller; yönetici stilleri (yonetici*, *-yonetici) tembel yüklenir
js/platform/config.js       API_URL (Apps Script Web App exec linki) — tek "gizli" görünen ama token olmadan işe yaramayan bilgi
js/platform/oturum.js       URL'den token/mod okuma (?s= / ?y=)
js/platform/depo.js         localStorage sarmalayıcı: son durum/tarlalar önbelleği, çevrimdışı kuyruk
js/platform/api.js          fetch sarmalayıcı: GET (?action=...&token=...) ve POST (text/plain + JSON.stringify)
js/platform/kuyruk.js       Giden işlem kuyruğu: istemci_islem_id, yeniden deneme (15 sn / online olayı)
js/konum/konum.js        Şoför konumu: "Konumumu paylaş" anahtarı, watchPosition, 60 sn / 50 m gönderim, kapatınca silme. Konum istekleri offline kuyruğa girmez
js/tarlalar/harita.js       Leaflet harita fabrikası (_haritaOlustur); Tarlalarım, Faaliyet ve Yönetici panelleri ayrı harita örneği kullanır
js/arayuz/bicim.js        Biçim yardımcıları (sayı, doz, tarih, esc, ikon)
js/arayuz/bilesenler.js   Ortak bileşenler: onay, toast, çevrimdışı şerit, kuyruk sayacı
js/isler/sofor-liste.js   Şoför özet, çipler, liste; sofor-kart.js tarla kartı
js/konum/konum-arayuz.js  Konum anahtarı, en yakın tarla düğmesi
js/uygulama/yonetici-arayuz.js Yönetici tarla kartı ve özet (tembel yüklenir)
js/uygulama/baslat.js       Giriş: ortak durum, rol tespiti, tembel yükleme, çıkış
js/uygulama/sofor-ana.js    Şoför ana ekranı: harita, liste, kart, konum, durum yenileme
js/uygulama/yonetici-ana.js Yönetici ana ekranı (yalnız yöneticide yüklenir)
finans.html         Yalnız yönetici: finans modülü (Supabase). Şoför uygulamasından bağımsız, service worker önbelleğinde yok
css/finans-ortak.css, finans-rapor.css, finans-defter.css   finans.html stilleri
js/finans/         finans.html'in ES modülleri (ekran-*.js, veri.js, veri-mock.js, oturum.js, ayar.js …). Bkz. CLAUDE.md bölüm 16
```

## Mod ayrımı

- `?s=<token>` → şoför ekranı: **Tarlalarım** ve **İşler** üst sekmeleri (CLAUDE.md bölüm 8).
- `?y=<token>` → yönetici ekranı: tarih filtresi, özet paneli, tüm şoförlerin konumu, Sheet'e link (CLAUDE.md bölüm 9). v1'de sadece görüntüleme ve geri alma yapar; planlama Google Sheet'te kalır.
- Token eksik/geçersizse `#yetkisiz-ekran` gösterilir; hiçbir veri çekilmez.

## Geliştirme

Build adımı yok, bu yüzden `index.html`'i doğrudan bir statik sunucuyla açmak yeterli:

```bash
python3 -m http.server 8000
```

Gerçek API ile test etmek için `js/platform/config.js`'teki `API_URL`'in güncel deployment'a işaret ettiğinden emin ol. Mock veriyle tek dosyalık test harness'leri (`_test_*.html`) depoya **commit edilmez**, sadece geçici doğrulama için kullanılıp silinir.
