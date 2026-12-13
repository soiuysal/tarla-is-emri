// Haritada mesafe ve alan olcme araci (yonetici ekrani; sofor ekranina sonra
// baglanacak). Saf hesap fonksiyonlari Node testlerinden de yuklenebilir
// (module.exports). Veri okumaz, yazmaz; noktalar sadece bellekte durur.
// Yeni tarla cizme (tarla-ciz.js) ayni modulu Alan kipinde kullanir.

var Olcum = (function () {
  var RAD = Math.PI / 180;
  var DUNYA_YARICAPI_M = 6371000;

  // ---- Saf hesaplar ----

  function haversine(a, b) {
    var dEnlem = (b.enlem - a.enlem) * RAD;
    var dBoylam = (b.boylam - a.boylam) * RAD;
    var h = Math.sin(dEnlem / 2) * Math.sin(dEnlem / 2) +
      Math.cos(a.enlem * RAD) * Math.cos(b.enlem * RAD) * Math.sin(dBoylam / 2) * Math.sin(dBoylam / 2);
    return 2 * DUNYA_YARICAPI_M * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
  }

  // Acik cizginin toplam uzunlugu (m).
  function mesafeMetre(noktalar) {
    var toplam = 0;
    for (var i = 1; i < noktalar.length; i++) toplam += haversine(noktalar[i - 1], noktalar[i]);
    return toplam;
  }

  // Kapali cokgenin cevresi (m): son nokta ilkine baglanir.
  function cevreMetre(noktalar) {
    if (noktalar.length < 3) return 0;
    return mesafeMetre(noktalar) + haversine(noktalar[noktalar.length - 1], noktalar[0]);
  }

  // Kucuk cokgenler icin ilk noktaya gore yerel duzleme izdusum + shoelace.
  // Tarla olceginde (kilometre alti) hata %0,1'in altindadir.
  function alanMetrekare(noktalar) {
    if (noktalar.length < 3) return 0;
    var enlem0 = noktalar[0].enlem, boylam0 = noktalar[0].boylam;
    var kx = 111320 * Math.cos(enlem0 * RAD);
    var ky = 110574;
    var xy = noktalar.map(function (n) {
      return { x: (n.boylam - boylam0) * kx, y: (n.enlem - enlem0) * ky };
    });
    var toplam = 0;
    for (var i = 0; i < xy.length; i++) {
      var s = xy[(i + 1) % xy.length];
      toplam += xy[i].x * s.y - s.x * xy[i].y;
    }
    return Math.abs(toplam) / 2;
  }

  function virgullu(sayi, ondalik) {
    return sayi.toFixed(ondalik).replace('.', ',');
  }

  var metin = {
    mesafe: function (m) {
      if (m < 1000) return Math.round(m) + ' m';
      return virgullu(Math.round(m / 100) / 10, 1) + ' km';
    },
    alan: function (m2) { return virgullu(m2 / 1000, 1) + ' da'; },
    metrekare: function (m2) {
      return String(Math.round(m2)).replace(/\B(?=(\d{3})+(?!\d))/g, '.') + ' m²';
    }
  };

  // ---- Leaflet baglantisi ----

  // secenek: { panelId, kip: 'mesafe'|'alan', acilisTiklamasiEngelle(bool) }
  function baglan(map, secenek) {
    secenek = secenek || {};
    var panel = document.getElementById(secenek.panelId);
    var katman = L.layerGroup().addTo(map);
    var durum = { acik: false, kip: secenek.kip || 'mesafe', noktalar: [] };
    var dinleyiciler = [];
    var cizgi = null, cokgen = null;
    var isaretler = [];

    function noktaIsareti(n, indeks) {
      var isaret = L.marker([n.enlem, n.boylam], {
        draggable: true,
        icon: L.divIcon({ className: 'olcum-nokta-isaret', html: '<div class="olcum-nokta"></div>', iconSize: [22, 22] }),
        zIndexOffset: 800
      });
      isaret.on('drag', function (e) {
        var p = e.target.getLatLng();
        durum.noktalar[indeks] = { enlem: p.lat, boylam: p.lng };
        cizimiYenile(false);
      });
      isaret.on('dragend', function () { sonucuGuncelle(); bildir(); });
      return isaret;
    }

    function sonucMetni() {
      var n = durum.noktalar;
      if (!n.length) return 'Haritaya dokunarak nokta ekle.';
      if (durum.kip === 'mesafe') {
        if (n.length < 2) return 'Bir nokta daha ekle.';
        var son = mesafeMetre(n.slice(-2));
        return 'Toplam: ' + metin.mesafe(mesafeMetre(n)) + ' · Son kısım: ' + metin.mesafe(son);
      }
      if (n.length < 3) return 'Alan için en az 3 nokta gerekir (' + n.length + ').';
      var a = alanMetrekare(n);
      return 'Alan: ' + metin.alan(a) + ' (' + metin.metrekare(a) + ') · Çevre: ' + metin.mesafe(cevreMetre(n));
    }

    function panelCiz() {
      if (!panel) return;
      panel.classList.toggle('gizli', !durum.acik);
      if (!durum.acik) return;
      panel.innerHTML =
        '<div class="olcum-kipler">' +
        '<button type="button" data-olcum-kip="mesafe" class="' + (durum.kip === 'mesafe' ? 'secili' : '') + '">' + Arayuz.ikonHtml('cetvel') + 'Mesafe</button>' +
        '<button type="button" data-olcum-kip="alan" class="' + (durum.kip === 'alan' ? 'secili' : '') + '">' + Arayuz.ikonHtml('alan') + 'Alan</button>' +
        '</div>' +
        '<div class="olcum-sonuc" id="' + secenek.panelId + '-sonuc"></div>' +
        '<div class="olcum-eylemler">' +
        '<button type="button" data-olcum-eylem="geri">↶ Geri al</button>' +
        '<button type="button" data-olcum-eylem="temizle">Temizle</button>' +
        '<button type="button" data-olcum-eylem="kapat">Kapat</button>' +
        '</div>';
      panel.querySelectorAll('[data-olcum-kip]').forEach(function (b) {
        b.addEventListener('click', function () { kipDegistir(b.getAttribute('data-olcum-kip')); });
      });
      panel.querySelectorAll('[data-olcum-eylem]').forEach(function (b) {
        b.addEventListener('click', function () {
          var e = b.getAttribute('data-olcum-eylem');
          if (e === 'geri') geriAl(); else if (e === 'temizle') temizle(); else kapat();
        });
      });
      sonucuGuncelle();
    }

    function sonucuGuncelle() {
      if (!panel) return;
      var el = document.getElementById(secenek.panelId + '-sonuc');
      if (el) el.textContent = sonucMetni();
    }

    // yenidenIsaretle=false: surukleme sirasinda isaretleri yeniden olusturma.
    function cizimiYenile(yenidenIsaretle) {
      var latlngler = durum.noktalar.map(function (n) { return [n.enlem, n.boylam]; });
      if (cizgi) { katman.removeLayer(cizgi); cizgi = null; }
      if (cokgen) { katman.removeLayer(cokgen); cokgen = null; }
      if (durum.kip === 'alan' && latlngler.length >= 3) {
        cokgen = L.polygon(latlngler, { color: temaRengi('--marka', '#0b4f66'), weight: 2, fillOpacity: 0.2, interactive: false }).addTo(katman);
      } else if (latlngler.length >= 2) {
        cizgi = L.polyline(latlngler, { color: temaRengi('--marka', '#0b4f66'), weight: 3, dashArray: '6 6', interactive: false }).addTo(katman);
      }
      if (yenidenIsaretle) {
        isaretler.forEach(function (i) { katman.removeLayer(i); });
        isaretler = durum.noktalar.map(function (n, i) {
          var m = noktaIsareti(n, i);
          m.addTo(katman);
          return m;
        });
      }
      sonucuGuncelle();
    }

    function bildir() {
      dinleyiciler.forEach(function (fn) { try { fn(); } catch (err) { /* yoksay */ } });
    }

    function haritaTiklandi(e) {
      if (!durum.acik) return;
      durum.noktalar.push({ enlem: e.latlng.lat, boylam: e.latlng.lng });
      cizimiYenile(true);
      bildir();
    }

    function kipDegistir(kip) {
      durum.kip = kip;
      panelCiz();
      cizimiYenile(true);
      bildir();
    }

    function ac(kip) {
      if (kip) durum.kip = kip;
      durum.acik = true;
      if (secenek.acilisTiklamasiEngelle) secenek.acilisTiklamasiEngelle(true);
      map.getContainer().classList.add('olcum-aktif');
      panelCiz();
      cizimiYenile(true);
    }

    function kapat() {
      durum.acik = false;
      durum.noktalar = [];
      cizimiYenile(true);
      map.getContainer().classList.remove('olcum-aktif');
      if (secenek.acilisTiklamasiEngelle) secenek.acilisTiklamasiEngelle(false);
      panelCiz();
      bildir();
    }

    function geriAl() {
      durum.noktalar.pop();
      cizimiYenile(true);
      bildir();
    }

    function temizle() {
      durum.noktalar = [];
      cizimiYenile(true);
      bildir();
    }

    function noktalarAyarla(liste) {
      durum.noktalar = liste.map(function (n) { return { enlem: n.enlem, boylam: n.boylam }; });
      cizimiYenile(true);
      bildir();
    }

    map.on('click', haritaTiklandi);

    return {
      noktalarAyarla: noktalarAyarla,
      ac: ac,
      kapat: kapat,
      geriAl: geriAl,
      temizle: temizle,
      acikMi: function () { return durum.acik; },
      kip: function () { return durum.kip; },
      noktalar: function () { return durum.noktalar.slice(); },
      dinle: function (fn) { dinleyiciler.push(fn); }
    };
  }

  return {
    mesafeMetre: mesafeMetre,
    cevreMetre: cevreMetre,
    alanMetrekare: alanMetrekare,
    metin: metin,
    baglan: baglan
  };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = Olcum;
