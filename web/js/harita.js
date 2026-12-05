// Leaflet harita: tarla poligonlarini cizer, acik islerin durumuna gore
// renklendirir (CLAUDE.md bolum 8.1). Birden fazla acik is varsa en
// kritik durumun rengi kullanilir: Yapilacak > Baslandi/Yarim kaldi > Tamam.

var Harita = (function () {
  var map, katmanGrubu, etiketListesi = [];
  var tiklaGeriCagir = null;

  var RENK = { yapilacak: '#d32f2f', devam: '#f9a825', tamam: '#2e7d32', pasif: '#9e9e9e' };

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
    map.on('zoomend', _etiketGorunurluguGuncelle);
    return map;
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

  function _oncelikliRenkAdi(islerListesi) {
    var durumlar = islerListesi.map(function (i) { return i.durum; });
    if (durumlar.indexOf('Yapılacak') > -1) return 'yapilacak';
    if (durumlar.indexOf('Başlandı') > -1 || durumlar.indexOf('Yarım kaldı') > -1) return 'devam';
    if (durumlar.length) return 'tamam';
    return null;
  }

  function ciz(tarlalar, islerTarlaGore, tiklandiginda) {
    tiklaGeriCagir = tiklandiginda;
    katmanGrubu.clearLayers();
    etiketListesi = [];

    tarlalar.forEach(function (t) {
      if (!t.geometri) return;
      var isler = islerTarlaGore[t.tarla_id] || [];
      var renkAdi = _oncelikliRenkAdi(isler);
      var renk = renkAdi ? RENK[renkAdi] : null;

      var katman = L.geoJSON(t.geometri, {
        style: function () {
          return renk
            ? { color: renk, weight: 2, fillColor: renk, fillOpacity: 0.35 }
            : { color: RENK.pasif, weight: 1, fillOpacity: 0.03 };
        }
      }).addTo(katmanGrubu);
      katman.on('click', function () { if (tiklaGeriCagir) tiklaGeriCagir(t.tarla_id); });

      var kisaltmalar = [];
      isler.forEach(function (i) {
        if (i.kisaltma && kisaltmalar.indexOf(i.kisaltma) === -1) kisaltmalar.push(i.kisaltma);
      });
      var etiketMetni = (kisaltmalar.length ? kisaltmalar.join(',') + ' · ' : '') + t.ad;

      var etiket = L.marker([t.merkez.enlem, t.merkez.boylam], {
        interactive: false,
        icon: L.divIcon({ className: 'tarla-etiket', html: etiketMetni, iconSize: null })
      }).addTo(katmanGrubu);
      etiketListesi.push(etiket);
    });

    _etiketGorunurluguGuncelle();
  }

  function _etiketGorunurluguGuncelle() {
    if (!map) return;
    var goster = map.getZoom() >= 15;
    etiketListesi.forEach(function (e) {
      var el = e.getElement();
      if (el) el.style.visibility = goster ? 'visible' : 'hidden';
    });
  }

  function git(enlem, boylam, zoom) {
    if (map) map.setView([enlem, boylam], zoom || 17);
  }

  function boyutGuncelle() {
    if (map) map.invalidateSize();
  }

  return { baslat: baslat, ciz: ciz, git: git, boyutGuncelle: boyutGuncelle, ilkGorunumeSigdir: ilkGorunumeSigdir };
})();
