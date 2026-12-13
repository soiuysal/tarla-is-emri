// Ortak bicim yardimcilari (docs/features/11-ui-guidelines.md 11.5): sayi, doz,
// tarih, Istanbul saati, ikon, durum rengi, hava satiri, HTML kacisi.
// Arayuz globaline eklenir; ekran parcalari bunlari kullanir (kapi mimarisi).

var Arayuz = (typeof Arayuz !== 'undefined' && Arayuz) || (typeof globalThis !== 'undefined' && globalThis.Arayuz) || {};
if (typeof globalThis !== 'undefined') globalThis.Arayuz = Arayuz;

(function (A) {
  var DURUM_RENK = {
    'Yapılacak': 'yapilacak',
    'Başlandı': 'devam',
    'Yarım kaldı': 'devam',
    'Tamamlandı': 'tamam'
  };

  function sayiStr(n) {
    if (n === '' || n === null || n === undefined) return '';
    var x = Number(n);
    if (isNaN(x)) return String(n);
    return (Math.round(x * 10) / 10).toString().replace('.', ',');
  }

  // Doz yuvarlanmaz: 0,28 L/da ilac 0,3 gorunmemeli (3 ondaliga kadar).
  function dozStr(n) {
    if (n === '' || n === null || n === undefined) return '';
    var x = Number(n);
    if (isNaN(x)) return String(n);
    return (Math.round(x * 1000) / 1000).toString().replace('.', ',');
  }

  var AY_KISA = ['Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz', 'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara'];

  // "2026-12-09" -> "9 Ara" (baska yildaysa yil da yazilir).
  function tarihStr(iso, buYil) {
    var m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!m) return String(iso || '');
    var yil = Number(m[1]);
    var metin = Number(m[3]) + ' ' + AY_KISA[Number(m[2]) - 1];
    return yil === (buYil || new Date().getFullYear()) ? metin : metin + ' ' + yil;
  }

  function gecenSureStr(dakika) {
    if (dakika < 1) return 'az önce';
    if (dakika < 60) return dakika + ' dk önce';
    if (dakika < 24 * 60) return Math.floor(dakika / 60) + ' sa önce';
    return Math.floor(dakika / (24 * 60)) + ' gün önce';
  }

  // Ciftlik saati (Turkiye yil boyu +03:00). Sunucu zamanlari dilim eki
  // olmadan bu saatle gelir; cihazin saat dilimi hic kullanilmaz.
  function istanbulDamgasi(ms) {
    return new Date(ms + 3 * 3600000).toISOString().slice(0, 19);
  }

  function istanbulMs(damga) {
    return damga ? Date.parse(damga + '+03:00') : NaN;
  }

  function bugunIstanbul(simdi) {
    return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Istanbul' }).format(simdi || new Date());
  }

  // gun: 'yyyy-MM-dd'. Eylul'den itibaren ertesi yilin sezonu.
  function sezonYili(gun) {
    return Number(gun.slice(0, 4)) + (Number(gun.slice(5, 7)) >= 9 ? 1 : 0);
  }

  // Ekim tarihi bu sezonda zorunlu (harita ona gore degisir); ileride bos = plan.
  function ekimTarihiKontrol(yil, tarih, bugun) {
    if (tarih) return { ok: true, tarih: tarih };
    if (yil === sezonYili(bugun)) return { ok: false, hata: 'Ekim tarihi gir.' };
    return { ok: true, tarih: null };
  }

  function ikonHtml(ad) {
    return '<svg class="ik" aria-hidden="true"><use href="icons/ikonlar.svg#' + ad + '"/></svg>';
  }

  function renkSinifi(durum) { return 'renk-' + (DURUM_RENK[durum] || 'yapilacak'); }

  // Tamamlanma havasi (yonetici yanitindaki i.hava, 04 bolum 4.9) tek satir:
  // "Parçalı bulutlu · 18,4 °C · rüzgar 13 km/sa kuzeybatıdan, ani esinti 25 km/sa · yağış yok · nem %62".
  var YONDEN = { K: 'kuzeyden', KD: 'kuzeydoğudan', D: 'doğudan', GD: 'güneydoğudan', G: 'güneyden', GB: 'güneybatıdan', B: 'batıdan', KB: 'kuzeybatıdan' };
  function havaStr(h) {
    if (!h || !h.durum) return '';
    var dolu = function (v) { return v !== '' && v !== null && v !== undefined; };
    var parca = [String(h.durum)];
    if (dolu(h.sicaklik_c)) parca.push(sayiStr(h.sicaklik_c) + ' °C');
    if (dolu(h.ruzgar_kmh)) {
      parca.push('rüzgar ' + sayiStr(h.ruzgar_kmh) + ' km/sa' + (YONDEN[h.ruzgar_yonu] ? ' ' + YONDEN[h.ruzgar_yonu] : '') +
        (dolu(h.hamle_kmh) ? ', ani esinti ' + sayiStr(h.hamle_kmh) + ' km/sa' : ''));
    }
    if (dolu(h.yagis_mm)) parca.push(Number(h.yagis_mm) > 0 ? 'yağış ' + sayiStr(h.yagis_mm) + ' mm' : 'yağış yok');
    if (dolu(h.nem_yuzde)) parca.push('nem %' + sayiStr(h.nem_yuzde));
    return parca.join(' · ');
  }

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function saatStr(isoStr) {
    var m = String(isoStr).match(/T(\d{2}):(\d{2})/);
    return m ? m[1] + ':' + m[2] : '';
  }

  function saatVeTarihStr(isoStr) {
    var m = String(isoStr).match(/(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})/);
    return m ? m[1] + ' ' + m[2] + ':' + m[3] : '';
  }

  Object.assign(A, {
    sayiStr: sayiStr,
    dozStr: dozStr,
    tarihStr: tarihStr,
    gecenSureStr: gecenSureStr,
    istanbulDamgasi: istanbulDamgasi,
    istanbulMs: istanbulMs,
    bugunIstanbul: bugunIstanbul,
    sezonYili: sezonYili,
    ekimTarihiKontrol: ekimTarihiKontrol,
    ikonHtml: ikonHtml,
    renkSinifi: renkSinifi,
    havaStr: havaStr,
    esc: esc,
    saatStr: saatStr,
    saatVeTarihStr: saatVeTarihStr
  });
})(Arayuz);

// Node testleri icin (tarayicida module tanimsizdir).
if (typeof module !== 'undefined') module.exports = Arayuz;
