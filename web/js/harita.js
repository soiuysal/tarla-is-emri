// Leaflet harita: tarla poligonlarini cizer (CLAUDE.md bolum 8.1, 9). Iki
// panel iki ayri harita ornegi kullanir: Faaliyet paneli acik islerin
// durumuna gore renklendirir (birden fazla acik is varsa en kritik durumun
// rengi kullanilir: Yapilacak > Baslandi/Yarim kaldi > Tamam); Tarlalarim
// paneli is durumunu hic gostermez, bos is listesiyle cagrilir ve her zaman
// mahsule gore boyanir. Tarla adi haritada surekli gosterilmez; tarlaya
// dokununca acilan kartta gorunur.

var RENK = { yapilacak: '#d32f2f', devam: '#f9a825', tamam: '#2e7d32', pasif: '#9e9e9e' };

// Is yokken tarlanin o yilki mahsulune gore gosterilen renk/ikon. Tarlalar!
// mahsul alani bos olan (5 tarla) ya da bu listede olmayan mahsuller icin
// RENK.pasif ve ikonsuz gosterim devam eder.
var MAHSUL_BILGI = {
  'Buğday': { renk: '#9c7a3c', ikon: '🌾' },
  'Ayçiçeği': { renk: '#6a4c93', ikon: '🌻' },
  'Kanola': { renk: '#5c7a99', resim: 'icons/mahsul-kanola.png' }
};
var MAHSUL_SIRA = ['Buğday', 'Ayçiçeği', 'Kanola'];

function _mahsulRozetHtml(mahsulAdi, boyutPx) {
  var bilgi = MAHSUL_BILGI[mahsulAdi];
  var renk = bilgi ? bilgi.renk : RENK.pasif;
  var icHtml = bilgi ? (bilgi.resim ? '<img src="' + bilgi.resim + '" alt="">' : bilgi.ikon) : '';
  var fontBoyut = Math.round(boyutPx * 0.6);
  return '<div class="mahsul-rozet" style="width:' + boyutPx + 'px;height:' + boyutPx +
    'px;font-size:' + fontBoyut + 'px;background:' + renk + '">' + icHtml + '</div>';
}

function _oncelikliRenkAdi(islerListesi) {
  var durumlar = islerListesi.map(function (i) { return i.durum; });
  if (durumlar.indexOf('Yapılacak') > -1) return 'yapilacak';
  if (durumlar.indexOf('Başlandı') > -1 || durumlar.indexOf('Yarım kaldı') > -1) return 'devam';
  if (durumlar.length) return 'tamam';
  return null;
}

// Her cagrı bagimsiz bir Leaflet haritasi (kendi map/katmanGrubu durumuyla)
// uretir; Tarlalarim ve Faaliyet panelleri ayri birer ornek kullanir.
function _haritaOlustur() {
  var map, katmanGrubu;
  var tiklaGeriCagir = null;
  var mahsulIsaretListesi = [];
  var MAHSUL_ISARET_MIN_ZOOM = 15;

  function baslat(konteynerId) {
    map = L.map(konteynerId, { tap: true }).setView([40.4, 26.6], 13);

    var osm = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap katkida bulunanlar'
    });

    var uydu = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', {
      maxZoom: 19,
      attribution: 'Esri, Maxar, Earthstar Geographics, GIS Kullanici Toplulugu'
    }).addTo(map);

    L.control.layers({ 'Uydu': uydu, 'Harita': osm }, {}, { position: 'topright' }).addTo(map);

    katmanGrubu = L.layerGroup().addTo(map);
    map.on('zoomend', _mahsulIsaretGorunurluguGuncelle);
    return map;
  }

  // Uzaktan (zoom < 15) 109 tarlanin rozeti ust uste binip harita okunmaz
  // hale geliyordu (Hakki'nin geri bildirimi); rozet boyutu sabit kalir,
  // sadece tarlaya yeterince yaklasinca gorunur olur.
  function _mahsulIsaretGorunurluguGuncelle() {
    if (!map) return;
    var goster = map.getZoom() >= MAHSUL_ISARET_MIN_ZOOM;
    mahsulIsaretListesi.forEach(function (isaret) {
      var el = isaret.getElement();
      if (el) el.style.display = goster ? '' : 'none';
    });
  }

  // Ilk veri gelince haritayi tarlalarin bulundugu bolgeye (ornegin Evrese)
  // ortalar; kullanici sonradan haritada gezinirse bir daha cagrilmaz.
  function ilkGorunumeSigdir(tarlalar) {
    var noktalar = [];
    tarlalar.forEach(function (t) {
      if (t.merkez && t.merkez.enlem && t.merkez.boylam) noktalar.push([t.merkez.enlem, t.merkez.boylam]);
    });
    if (!noktalar.length) return;
    map.fitBounds(L.latLngBounds(noktalar), { padding: [30, 30], maxZoom: 15 });
  }

  function ciz(tarlalar, islerTarlaGore, tiklandiginda) {
    tiklaGeriCagir = tiklandiginda;
    katmanGrubu.clearLayers();
    mahsulIsaretListesi = [];

    tarlalar.forEach(function (t) {
      if (!t.geometri) return;
      var isler = islerTarlaGore[t.tarla_id] || [];
      var renkAdi = _oncelikliRenkAdi(isler);
      var renk = renkAdi ? RENK[renkAdi] : null;
      var mahsulBilgi = !renkAdi ? MAHSUL_BILGI[t.mahsul] : null;
      var cizgiRengi = renk || (mahsulBilgi ? mahsulBilgi.renk : RENK.pasif);

      var katman = L.geoJSON(t.geometri, {
        style: function () {
          return renk
            ? { color: cizgiRengi, weight: 2, fillColor: cizgiRengi, fillOpacity: 0.55 }
            : { color: cizgiRengi, weight: mahsulBilgi ? 2.5 : 1, fillOpacity: mahsulBilgi ? 0.45 : 0.03 };
        }
      }).addTo(katmanGrubu);
      katman.on('click', function () { if (tiklaGeriCagir) tiklaGeriCagir(t.tarla_id); });

      if (!renk && mahsulBilgi && t.merkez && t.merkez.enlem && t.merkez.boylam) {
        var isaret = L.marker([t.merkez.enlem, t.merkez.boylam], {
          icon: L.divIcon({ className: 'mahsul-isaret', html: _mahsulRozetHtml(t.mahsul, 22), iconSize: [22, 22], iconAnchor: [11, 11] }),
          interactive: false,
          keyboard: false
        }).addTo(katmanGrubu);
        mahsulIsaretListesi.push(isaret);
      }
    });

    _mahsulIsaretGorunurluguGuncelle();
  }

  function git(enlem, boylam, zoom) {
    if (map) map.setView([enlem, boylam], zoom || 17);
  }

  function boyutGuncelle() {
    if (map) map.invalidateSize();
  }

  return {
    baslat: baslat, ciz: ciz, git: git, boyutGuncelle: boyutGuncelle, ilkGorunumeSigdir: ilkGorunumeSigdir,
    mahsulRozetHtml: _mahsulRozetHtml, MAHSUL_SIRA: MAHSUL_SIRA
  };
}

// Faaliyet panelinin haritasi (durum renkleri + mahsul). Geriye uyumluluk
// icin varsayilan disa aktarilan isim bu kalir.
var Harita = _haritaOlustur();

// Tarlalarim panelinin haritasi: her zaman bos is listesiyle cizilir, bu
// yuzden ciz() durum renklerini hic uretmez, sadece mahsule gore boyar.
var HaritaTarlalarim = _haritaOlustur();
