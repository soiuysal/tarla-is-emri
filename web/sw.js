// PWA service worker: uygulama kabugunu onbellege alir, cevrimdisi acilisi
// mumkun kilar (CLAUDE.md bolum 11). API istekleri (script.google.com) bu
// dosyadan gecmez; onlar normal agdan gider, cevrimdisi kuyruk app.js /
// kuyruk.js tarafinda yonetilir.

var ONBELLEK_ADI = 'tarla-is-emri-v91';
var ONBELLEK_DOSYALARI = [
  './',
  'index.html',
  'css/tema.css',
  'css/ortak.css',
  'css/sofor.css',
  'css/isler.css',
  'css/isler-filtre.css',
  'css/konum.css',
  'css/tarlalar.css',
  'css/makineler.css',
  'css/ust-cubuk.css',
  'css/kabuk.css',
  'vendor/leaflet/leaflet.css',
  'vendor/leaflet/leaflet.js',
  'vendor/leaflet/images/layers.png',
  'vendor/leaflet/images/layers-2x.png',
  'vendor/leaflet/images/marker-icon.png',
  'vendor/leaflet/images/marker-icon-2x.png',
  'vendor/leaflet/images/marker-shadow.png',
  'icons/ikonlar.svg',
  'js/platform/config.js',
  'js/platform/oturum.js',
  'js/platform/depo.js',
  'js/platform/api.js',
  'js/platform/veritabani.js',
  'js/platform/kuyruk.js',
  'js/konum/konum.js',
  'js/tarlalar/olcum.js',
  'js/tarlalar/tarla-ciz.js',
  'js/tarlalar/harita.js',
  'js/makineler/makine-secim.js',
  'js/arayuz/bicim.js',
  'js/arayuz/bilesenler.js',
  'js/tarlalar/mahsul-lejant.js',
  'js/isler/filtre-secici.js',
  'js/isler/sofor-liste.js',
  'js/isler/sofor-kart.js',
  'js/konum/konum-arayuz.js',
  'js/kullanicilar/sofor-giris.js',
  'js/kullanicilar/sofor-ayarlar.js',
  'js/makineler/makine-yardimci.js',
  'js/makineler/sofor-makineler.js',
  'js/uygulama/kabuk.js',
  'js/uygulama/baslat.js',
  'js/isler/sofor-is-eylemleri.js',
  'js/uygulama/sofor-ana.js',
  'js/hava/hava-yardimci.js',
  'js/hava/hava-ilaclama.js',
  'js/hava/hava-getir.js',
  'js/hava/hava-widget.js',
  'manifest.json',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/apple-touch-icon.png',
  'icons/mahsul-kanola.png',
  'icons/logo.svg',
  'icons/logo-mark.svg',
  'icons/favicon-32.png'
];

self.addEventListener('install', function (e) {
  e.waitUntil(
    caches.open(ONBELLEK_ADI).then(function (c) {
      // Tarayici onbellegi atlanir: yoksa yeni surume eski dosya yazilabilir.
      return c.addAll(ONBELLEK_DOSYALARI.map(function (d) { return new Request(d, { cache: 'reload' }); }));
    })
  );
  self.skipWaiting();
});

self.addEventListener('activate', function (e) {
  e.waitUntil(
    caches.keys().then(function (anahtarlar) {
      return Promise.all(anahtarlar.filter(function (a) { return a !== ONBELLEK_ADI; }).map(function (a) { return caches.delete(a); }));
    })
  );
  self.clients.claim();
});

self.addEventListener('fetch', function (e) {
  var istekUrl = e.request.url;
  if (istekUrl.indexOf('script.google.com') > -1 || istekUrl.indexOf('googleusercontent.com') > -1) {
    return; // API istekleri her zaman aga gider
  }
  if (e.request.method !== 'GET') return;
  // Kimlik baslikli istekler (yonetici veritabani) cihaz onbellegine yazilmaz.
  if (e.request.headers.has('authorization') || e.request.headers.has('apikey')) return;

  // Ag-once stratejisi: cevrimici iken her zaman en guncel dosya gelir
  // (kod guncellemeleri hemen etkili olur); cevrimdisi iken onbellege
  // duser (CLAUDE.md bolum 11).
  // Uygulamanin kendi dosyalari her seferinde sunucuya sorulur: sunucu 10
  // dakika onbellek tutturdugu icin yoksa yayindan sonra yeni sayfa eski
  // betikle calisabilir.
  var secenek = istekUrl.indexOf(self.registration.scope) === 0 ? { cache: 'no-cache' } : undefined;
  e.respondWith(
    fetch(e.request, secenek).then(function (agYaniti) {
      if (agYaniti && agYaniti.ok) {
        var kopya = agYaniti.clone();
        caches.open(ONBELLEK_ADI).then(function (c) { c.put(e.request, kopya); });
      }
      return agYaniti;
    }).catch(function () {
      return caches.match(e.request);
    })
  );
});
