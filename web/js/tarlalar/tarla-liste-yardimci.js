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

  // Sinirin ilk halkasi 100x60 kutuya: oran korunur, boylam enleme gore kisilir, kuzey yukarida.
  function sekil(geometri) {
    var c = geometri && geometri.coordinates;
    var halka = c && (geometri.type === 'MultiPolygon' ? c[0] && c[0][0] : c[0]);
    if (!halka || !halka.length) return '';
    var k = Math.cos(halka[0][1] * Math.PI / 180);
    var n = halka.map(function (p) { return [p[0] * k, p[1]]; });
    var x = n.map(function (p) { return p[0]; }), y = n.map(function (p) { return p[1]; });
    var minX = Math.min.apply(null, x), maxY = Math.max.apply(null, y);
    var gen = Math.max.apply(null, x) - minX, yuk = maxY - Math.min.apply(null, y);
    var olcek = Math.min(92 / (gen || 1e-9), 52 / (yuk || 1e-9));
    var solBosluk = (100 - gen * olcek) / 2, ustBosluk = (60 - yuk * olcek) / 2;
    return n.map(function (p) {
      return (solBosluk + (p[0] - minX) * olcek).toFixed(1) + ',' + (ustBosluk + (maxY - p[1]) * olcek).toFixed(1);
    }).join(' ');
  }

  return {
    urun: urun, anahtar: anahtar, suz: suz, tumunuSec: tumunuSec, gizliSayisi: gizliSayisi, ozet: ozet,
    acikIsler: acikIsler, sonIs: sonIs, yapilmisTarlalar: yapilmisTarlalar, sekil: sekil
  };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = TarlaListeYardimci;
