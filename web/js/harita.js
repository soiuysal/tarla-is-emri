// Leaflet harita: tarla poligonlarini cizer (CLAUDE.md bolum 8.1, 8.2, 9). Iki
// panel iki ayri harita ornegi kullanir: Faaliyet paneli acik islerin
// durumuna gore renklendirir (birden fazla acik is varsa en kritik durumun
// rengi kullanilir: Yapilacak > Baslandi/Yarim kaldi > Tamam); Tarlalarim
// paneli is durumunu hic gostermez, bos is listesiyle cagrilir ve her zaman
// mahsule gore boyanir. Tarla adi haritada surekli gosterilmez; tarlaya
// dokununca acilan kartta gorunur.

// Renkler css/tema.css'ten okunur; yedek deger yalniz okunamazsa kullanilir.
function temaRengi(ad, yedek) {
  var deger = getComputedStyle(document.documentElement).getPropertyValue(ad).trim();
  return deger || yedek;
}
var RENK = { yapilacak: temaRengi('--kirmizi', '#d32f2f'), devam: temaRengi('--sari', '#f9a825'), tamam: temaRengi('--yesil', '#2e7d32'), pasif: '#9e9e9e' };

// Is yokken tarlanin o yilki mahsulune gore gosterilen renk/ikon. Tarlalar!
// mahsul alani bos olan (5 tarla) ya da bu listede olmayan mahsuller icin
// RENK.pasif ve ikonsuz gosterim devam eder.
var MAHSUL_BILGI = {
  'Buğday': { renk: '#fbc02d', ikon: '🌾' },
  'Ayçiçeği': { renk: '#6a4c93', ikon: '🌻' },
  'Kanola': { renk: '#1976d2', resim: 'icons/mahsul-kanola.png' },
  'Arpa': { renk: '#ef6c00', ikon: 'A' },
  'Yulaf': { renk: '#00897b', ikon: 'Y' },
  'Fiğ': { renk: '#ad1457', ikon: 'F' }
};
var MAHSUL_SIRA = ['Buğday', 'Ayçiçeği', 'Kanola', 'Arpa', 'Yulaf', 'Fiğ'];
// Urun acilir listelerinde sunulanlar (+ "Diğer").
var MAHSUL_LISTESI = ['Buğday', 'Ayçiçeği', 'Kanola', 'Arpa', 'Yulaf', 'Fiğ'];

function mahsulSeciciHtml(ad, deger) {
  var diger = !!deger && MAHSUL_LISTESI.indexOf(deger) === -1;
  return '<select class="tc-girdi" data-urun="' + ad + '"><option value="">Seç…</option>' + MAHSUL_LISTESI.map(function (m) {
    return '<option' + (m === deger ? ' selected' : '') + '>' + m + '</option>';
  }).join('') + '<option value="__diger"' + (diger ? ' selected' : '') + '>Diğer…</option></select>' +
    '<input class="tc-girdi' + (diger ? '' : ' gizli') + '" data-urun-diger="' + ad + '" maxlength="40" placeholder="Ürün adı" value="' +
    (diger ? _escHtml(deger) : '') + '">';
}

function mahsulSeciciBagla(kap, ad) {
  var sec = kap.querySelector('[data-urun="' + ad + '"]');
  sec.addEventListener('change', function () {
    kap.querySelector('[data-urun-diger="' + ad + '"]').classList.toggle('gizli', sec.value !== '__diger');
  });
}

function mahsulSeciciDeger(kap, ad) {
  var deger = kap.querySelector('[data-urun="' + ad + '"]').value;
  return deger === '__diger' ? kap.querySelector('[data-urun-diger="' + ad + '"]').value.trim() : deger;
}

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
  // Yalniz iptal isi olan tarla gri (yonetici Faaliyetler > Iptal suzgeci;
  // soforlere iptal isi hic gelmez).
  if (durumlar.length && durumlar.every(function (d) { return d === 'İptal'; })) return 'pasif';
  if (durumlar.length) return 'tamam';
  return null;
}

// Her cagrı bagimsiz bir Leaflet haritasi (kendi map/katmanGrubu durumuyla)
// uretir; Tarlalarim ve Faaliyet panelleri ayri birer ornek kullanir.
function _escHtml(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
  });
}

// Konumun yasi (dakika). Sunucu zamani Istanbul saatiyle, dilim eki olmadan
// yollar; Turkiye yil boyu +03:00. Eklenmezse Munih'teki cihaz 2 saat sasar.
function konumDakika(zaman, simdiMs) {
  var s = String(zaman || '');
  if (!/(Z|[+-]\d{2}:?\d{2})$/.test(s)) s += '+03:00';
  var dakika = Math.round((simdiMs - Date.parse(s)) / 60000);
  return dakika > 0 ? dakika : 0;
}

function _haritaOlustur() {
  var map, katmanGrubu, konumKatmanGrubu, benimKatmanGrubu;
  var tiklaGeriCagir = null;
  var mahsulIsaretListesi = [];
  var MAHSUL_ISARET_BOYUT = 16;
  var MAHSUL_ISARET_MIN_ZOOM = 15;

  function baslat(konteynerId) {
    // Esri uydu goruntusu bu bolgede zoom 19'da "Map data not yet available"
    // karosu donduruyor; gercek karo 18'e kadar var. 18'den sonrasi 18.
    // seviye karonun buyutulmesiyle (bulanik ama bos ekran yok) 20'ye kadar
    // yakinlasilabilir.
    map = L.map(konteynerId, { tap: true, maxZoom: 20 }).setView([40.4, 26.6], 13);

    // Sadece uydu katmani kullanilir (tarlalari gormek icin); katman secici yok.
    L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', {
      maxZoom: 20,
      maxNativeZoom: 18,
      attribution: 'Esri, Maxar, Earthstar Geographics, GIS Kullanici Toplulugu'
    }).addTo(map);

    katmanGrubu = L.layerGroup().addTo(map);
    konumKatmanGrubu = L.layerGroup().addTo(map);
    benimKatmanGrubu = L.layerGroup().addTo(map);
    map.on('zoomend', _mahsulIsaretGorunurluguGuncelle);
    return map;
  }

  // Soforlerin son konumlarini isim + "x dk once" etiketiyle gosterir
  // (butun haritalar kullanir; docs 7.4). 15 dakikadan
  // eski konumlar gri gosterilir; sunucu zaten 2 saatten eskileri hic
  // gondermez.
  function konumlariGuncelle(konumlar) {
    if (!konumKatmanGrubu) return;
    konumKatmanGrubu.clearLayers();
    (konumlar || []).forEach(function (k) {
      if (k.enlem == null || k.boylam == null || k.enlem === '' || k.boylam === '') return;
      var dakika = konumDakika(k.zaman, Date.now());
      var eski = dakika > 15;
      var etiket = Arayuz.gecenSureStr(dakika);
      var html = '<div class="sofor-konum-nokta' + (eski ? ' eski' : '') + '"></div>' +
        '<div class="sofor-konum-etiket' + (eski ? ' eski' : '') + '">' + _escHtml(k.sofor) + ' · ' + etiket + '</div>';
      L.marker([k.enlem, k.boylam], {
        icon: L.divIcon({ className: 'sofor-konum-isaret', html: html, iconSize: null }),
        interactive: false,
        keyboard: false
      }).addTo(konumKatmanGrubu);
    });
  }

  // Soforun kendi konumu (CLAUDE.md bolum 10): mavi nokta + dogruluk
  // dairesi. null verilirse kaldirilir.
  function benimKonumunuGuncelle(k) {
    if (!benimKatmanGrubu) return;
    benimKatmanGrubu.clearLayers();
    if (!k) return;
    if (k.dogruluk_m > 0 && k.dogruluk_m < 500) {
      L.circle([k.enlem, k.boylam], {
        radius: k.dogruluk_m, color: temaRengi('--marka', '#0b4f66'), weight: 1, fillColor: temaRengi('--marka', '#0b4f66'), fillOpacity: 0.12,
        interactive: false
      }).addTo(benimKatmanGrubu);
    }
    L.marker([k.enlem, k.boylam], {
      icon: L.divIcon({ className: 'benim-konum-isaret', html: '<div class="benim-konum-nokta"></div>', iconSize: [20, 20] }),
      interactive: false,
      keyboard: false,
      zIndexOffset: 1000
    }).addTo(benimKatmanGrubu);
  }

  // Rozet boyutu sabit kalir, ama tarladan yeterince uzaklasinca (zoom < 15)
  // tamamen kaybolur; yakinlasinca geri gelir (kullanici talebi).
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

  // secili: yonetici secim kipinde secilen tarla_id'ler (vurgulanir).
  function ciz(tarlalar, islerTarlaGore, tiklandiginda, secili) {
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
          if (secili && secili[t.tarla_id]) {
            return { color: '#ffffff', weight: 5, fillColor: mahsulBilgi ? mahsulBilgi.renk : '#00bcd4', fillOpacity: 0.85 };
          }
          return renk
            ? { color: cizgiRengi, weight: 2, fillColor: cizgiRengi, fillOpacity: 0.7 }
            : { color: cizgiRengi, weight: mahsulBilgi ? 2.5 : 1, fillOpacity: mahsulBilgi ? 0.6 : 0.03 };
        }
      }).addTo(katmanGrubu);
      katman.on('click', function () { if (tiklaGeriCagir) tiklaGeriCagir(t.tarla_id); });

      // Rozet boyutu sabit (tarla sinirinin cizgi kalinligi gibi); sadece
      // uzaktan (zoom < 15) tamamen gizlenir.
      if (!renk && mahsulBilgi && t.merkez && t.merkez.enlem && t.merkez.boylam) {
        var isaret = L.marker([t.merkez.enlem, t.merkez.boylam], {
          icon: L.divIcon({
            className: 'mahsul-isaret', html: _mahsulRozetHtml(t.mahsul, MAHSUL_ISARET_BOYUT),
            iconSize: [MAHSUL_ISARET_BOYUT, MAHSUL_ISARET_BOYUT],
            iconAnchor: [MAHSUL_ISARET_BOYUT / 2, MAHSUL_ISARET_BOYUT / 2]
          }),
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

  // Olcum modulu gibi eklentilerin ayni Leaflet haritasina baglanmasi icin.
  function haritaGetir() { return map; }

  return {
    baslat: baslat, ciz: ciz, git: git, boyutGuncelle: boyutGuncelle, ilkGorunumeSigdir: ilkGorunumeSigdir,
    mahsulRozetHtml: _mahsulRozetHtml, MAHSUL_SIRA: MAHSUL_SIRA, konumlariGuncelle: konumlariGuncelle,
    benimKonumunuGuncelle: benimKonumunuGuncelle, harita: haritaGetir
  };
}

// Faaliyet panelinin haritasi (durum renkleri + mahsul). Geriye uyumluluk
// icin varsayilan disa aktarilan isim bu kalir.
var Harita = _haritaOlustur();

// Tarlalarim panelinin haritasi: her zaman bos is listesiyle cizilir, bu
// yuzden ciz() durum renklerini hic uretmez, sadece mahsule gore boyar.
var HaritaTarlalarim = _haritaOlustur();

// Yonetici panelinin haritasi: Faaliyet ile ayni durum renklerini kullanir,
// ek olarak soforlerin son konumlarini gosterir (konumlariGuncelle).
var HaritaYonetici = _haritaOlustur();
