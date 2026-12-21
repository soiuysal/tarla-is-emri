// Tarlalarim ekraninin saf yardimcilari: urun, suzme, secim, is ozeti, sekil.
// Yalniz yoneticide tembel yuklenir.

var TarlaListeYardimci = (function () {
  // Bu sezonun ilk urunu Sheet'ten, diger sezonlar plandan ('' = bos).
  function urun(t, sezon, buSezon, planlar) {
    if (sezon === buSezon) return t.mahsul || '';
    var plan = planlar[sezon];
    return (plan && plan[t.tarla_id] && plan[t.tarla_id][1]) || '';
  }

  function anahtar(s) {
    var KAT = { 'ı': 'i', 'ş': 's', 'ç': 'c', 'ğ': 'g', 'ö': 'o', 'ü': 'u' };
    return String(s == null ? '' : s).replace(/İ/g, 'i').replace(/I/g, 'i').toLowerCase()
      .replace(/[ışçğöü]/g, function (c) { return KAT[c]; });
  }

  function secilenlerde(secim, deger) {
    return !secim.length || secim.indexOf(deger || '__bos') > -1;
  }

  // f = {arama, urunler, koyler, sirala, yapilmis, yonetimler, yonetim}; bos dizi = hepsi.
  function suz(tarlalar, f, urunu) {
    var aranan = anahtar(f.arama).trim();
    return tarlalar.filter(function (t) {
      return (!aranan || anahtar(t.ad).indexOf(aranan) > -1) &&
        secilenlerde(f.urunler, urunu(t)) &&
        secilenlerde(f.koyler, t.koy) &&
        secilenlerde(f.yonetimler, f.yonetim[t.tarla_id]) &&
        !(f.yapilmis && f.yapilmis[t.tarla_id]);
    }).sort(function (a, b) {
      if (f.sirala === 'alan') {
        var fark = (Number(b.alan_da) || 0) - (Number(a.alan_da) || 0);
        if (fark) return fark;
      }
      return String(a.ad).localeCompare(String(b.ad), 'tr');
    });
  }

  function tumunuSec(secili, gorunen) {
    var s = Object.assign({}, secili);
    gorunen.forEach(function (t) { s[t.tarla_id] = true; });
    return s;
  }

  function gizliSayisi(secili, gorunen) {
    var var_ = {};
    gorunen.forEach(function (t) { var_[t.tarla_id] = true; });
    return Object.keys(secili).filter(function (id) { return !var_[id]; }).length;
  }

  function ozet(tarlalar, secili) {
    return tarlalar.reduce(function (o, t) {
      if (secili[t.tarla_id]) { o.adet++; o.da += Number(t.alan_da) || 0; }
      return o;
    }, { adet: 0, da: 0 });
  }

  function acik(i) { return i.durum !== 'Tamamlandı' && i.durum !== 'İptal'; }

  function acikIsler(isler, idler, isTuru) {
    return idler.filter(function (id) {
      return isler.some(function (i) { return i.tarla_id === id && i.is_turu === isTuru && acik(i); });
    });
  }

  function sonIs(isler, tarlaId) {
    var son = null, sonZaman = '';
    for (var k = 0; k < isler.length; k++) {
      var i = isler[k];
      if (i.tarla_id !== tarlaId) continue;
      if (acik(i)) return 'Açık iş var';
      var zaman = String(i.tamamlanma_zamani || i.planlanan_tarih || '');
      if (i.durum === 'Tamamlandı' && (!son || zaman > sonZaman)) { son = i; sonZaman = zaman; }
    }
    return son ? son.is_turu : '';
  }

  function yapilmisTarlalar(isler, isTuru, sezon, sezonYili) {
    var s = {};
    isler.forEach(function (i) {
      if (i.is_turu === isTuru && i.durum === 'Tamamlandı' && sezonYili(i) === sezon) s[i.tarla_id] = true;
    });
    return s;
  }

  var KARO = 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/';

  // Kart goruntusu: 256x256'lik bir kare icin uydu karolari ve tarla siniri (Leaflet'siz).
  // Yakinlik, tarla karenin en cok %70'ini kaplayacak sekilde secilir; kucuk tarlada
  // cevresi de gorunsun diye 17'yi gecmez.
  function uydu(geometri) {
    var c = geometri && geometri.coordinates;
    var halka = c && (geometri.type === 'MultiPolygon' ? c[0] && c[0][0] : c[0]);
    if (!halka || !halka.length) return null;
    // Web Mercator, dunya = 1x1
    var n = halka.map(function (p) {
      var s = Math.sin(p[1] * Math.PI / 180);
      return [(p[0] + 180) / 360, 0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)];
    });
    var x = n.map(function (p) { return p[0]; }), y = n.map(function (p) { return p[1]; });
    var minX = Math.min.apply(null, x), maxX = Math.max.apply(null, x);
    var minY = Math.min.apply(null, y), maxY = Math.max.apply(null, y);
    var z = 17;
    while (z > 1 && Math.max(maxX - minX, maxY - minY) * 256 * Math.pow(2, z) > 180) z--;
    var dunya = 256 * Math.pow(2, z);
    var sol = (minX + maxX) / 2 * dunya - 128, ust = (minY + maxY) / 2 * dunya - 128;
    var karolar = [];
    for (var ty = Math.floor(ust / 256); ty * 256 < ust + 256; ty++) {
      for (var tx = Math.floor(sol / 256); tx * 256 < sol + 256; tx++) {
        karolar.push({ url: KARO + z + '/' + ty + '/' + tx, x: tx * 256 - sol, y: ty * 256 - ust });
      }
    }
    return {
      karolar: karolar,
      noktalar: n.map(function (p) { return (p[0] * dunya - sol).toFixed(1) + ',' + (p[1] * dunya - ust).toFixed(1); }).join(' ')
    };
  }

  return {
    urun: urun, anahtar: anahtar, suz: suz, tumunuSec: tumunuSec, gizliSayisi: gizliSayisi, ozet: ozet,
    acikIsler: acikIsler, sonIs: sonIs, yapilmisTarlalar: yapilmisTarlalar, uydu: uydu
  };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = TarlaListeYardimci;
