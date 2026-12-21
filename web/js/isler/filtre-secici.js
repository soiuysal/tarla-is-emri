// Isler sekmesi coklu secimli suzgec (yonetici ve sofor ortak): saf suzme
// mantigi + kucuk secici arayuzu. Secim nesnesi:
// { tur: [], urun: [], alt: [], sofor: [], urunMod: 'biri' | 'hepsi' }
// Bir alanin icinde VEYA, alanlar arasinda VE. Arayuz kismi dosyanin sonunda.

var FiltreSecici = (function () {
  var ALANLAR = ['tur', 'urun', 'alt', 'sofor'];

  function bos() {
    return { tur: [], urun: [], alt: [], sofor: [], urunMod: 'biri' };
  }

  // Aramada ve alt tur birlestirmede kullanilan anahtar: kirp, bosluklari
  // teke indir, Turkce kucuk harf (I -> ı, İ -> i).
  function anahtar(s) {
    return String(s == null ? '' : s).trim().replace(/\s+/g, ' ').toLocaleLowerCase('tr');
  }

  function etkin(sec, soforGoster) {
    var k = Object.assign({}, sec);
    if (!soforGoster) k.sofor = [];
    return k;
  }

  // Isin bu alandaki degeri; urun icin liste.
  function degerler(is, alan) {
    if (alan === 'tur') return [is.is_turu || ''];
    if (alan === 'alt') return is.alt_tur && anahtar(is.alt_tur) ? [anahtar(is.alt_tur)] : [];
    if (alan === 'sofor') return [is.tamamlayan || ''];
    return (is.girdiler || []).map(function (g) { return g.ad; });
  }

  function alanaUyar(is, sec, alan) {
    var secili = sec[alan] || [];
    if (!secili.length) return true;
    var d = degerler(is, alan);
    if (alan === 'urun' && sec.urunMod === 'hepsi') {
      return secili.every(function (s) { return d.indexOf(s) > -1; });
    }
    return secili.some(function (s) { return d.indexOf(s) > -1; });
  }

  // haric: sayim icin kendi alanini yok say.
  function uyar(is, sec, haric) {
    return ALANLAR.every(function (a) { return a === haric || alanaUyar(is, sec, a); });
  }

  function suz(isler, sec) {
    return isler.filter(function (i) { return uyar(i, sec); });
  }

  function secenekler(isler, alan, sec) {
    var m = {}, sira = [];
    isler.forEach(function (i) {
      if (!uyar(i, sec, alan)) return;
      var ham = alan === 'alt' ? String(i.alt_tur || '').trim().replace(/\s+/g, ' ') : null;
      degerler(i, alan).forEach(function (d) {
        if (!m[d]) {
          var etiket = alan === 'alt' ? ham : (alan === 'sofor' && d === '' ? 'Belirtilmemiş' : d);
          m[d] = { deger: d, etiket: etiket, adet: 0 };
          sira.push(d);
        }
        m[d].adet++;
      });
    });
    var liste = sira.map(function (d) { return m[d]; }).sort(function (a, b) {
      return b.adet - a.adet || a.etiket.localeCompare(b.etiket, 'tr');
    });
    (sec[alan] || []).forEach(function (s) {
      if (!m[s]) liste.push({ deger: s, etiket: s === '' ? 'Belirtilmemiş' : s, adet: 0 });
    });
    return liste;
  }

  function gorunur(isler, alan) {
    return isler.some(function (i) {
      if (alan === 'urun') return (i.girdiler || []).length > 0;
      if (alan === 'alt') return !!anahtar(i.alt_tur);
      if (alan === 'sofor') return !!i.tamamlayan || i.durum === 'Tamamlandı';
      return true;
    });
  }

  var api = { ALANLAR: ALANLAR, bos: bos, anahtar: anahtar, etkin: etkin, uyar: uyar, suz: suz, secenekler: secenekler, gorunur: gorunur };
  return api;
})();

if (typeof module !== 'undefined' && module.exports) module.exports = FiltreSecici;
