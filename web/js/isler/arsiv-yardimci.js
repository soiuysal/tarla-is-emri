// Faaliyet arsivi icin saf hesaplar: sezon, sofor dagilimi, Excel dokumu.
// Yalniz yonetici ekraninda, ilk acilista yuklenir.

var ArsivYardimci = (function () {
  var BASLIK = ['İş no', 'Grup no', 'Durum', 'Tarla no', 'Tarla', 'İş türü', 'Alt tür', 'Alan (da)',
    'Planlanan başlangıç', 'Planlanan bitiş',
    'Girdi 1', 'Doz 1', 'Birim 1', 'Toplam 1', 'Girdi 2', 'Doz 2', 'Birim 2', 'Toplam 2', 'Girdi 3', 'Doz 3', 'Birim 3', 'Toplam 3',
    'Girdi 4', 'Doz 4', 'Birim 4', 'Toplam 4', 'Girdi 5', 'Doz 5', 'Birim 5', 'Toplam 5', 'Girdi 6', 'Doz 6', 'Birim 6', 'Toplam 6',
    'Başlayanlar', 'Başlama zamanı', 'Başlama kaynağı', 'Tamamlayan', 'Tamamlanma zamanı', 'Tamamlama kaynağı',
    'Plan notu', 'Şoför notu', 'Su (lt/da)'];
  var KAYNAK = { sofor: 'şoför', yonetici: 'yönetici' };

  // Hasat yili (sezonun bittigi yil): 1 Eylul – 31 Agustos.
  function sezonYili(is) {
    var m = String(is.tamamlanma_zamani || is.planlanan_tarih || '').match(/^(\d{4})-(\d{2})/);
    return m ? Number(m[1]) + (Number(m[2]) >= 9 ? 1 : 0) : null;
  }

  function sezonEtiketi(yil) {
    return (yil - 1) + '–' + String(yil).slice(-2);
  }

  // -> [{ sofor, adet, alan }], en cok alan basta.
  function soforDagilimi(isler) {
    var m = {};
    isler.forEach(function (i) {
      var ad = i.tamamlayan || 'Belirtilmemiş';
      var s = m[ad] = m[ad] || { sofor: ad, adet: 0, alan: 0 };
      s.adet++;
      s.alan += Number(i.alan_da) || 0;
    });
    return Object.keys(m).map(function (ad) {
      m[ad].alan = Math.round(m[ad].alan * 10) / 10;
      return m[ad];
    }).sort(function (a, b) { return b.alan - a.alan; });
  }

  // Tek hucre: sayilar virgullu; formul gibi baslayan metin kacirilir.
  function hucre(v) {
    if (v === null || v === undefined) return '';
    var s = typeof v === 'number' ? String(v).replace('.', ',') : String(v);
    if (typeof v !== 'number' && /^[=+\-@\t\r]/.test(s)) s = "'" + s;
    return /[;"\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }

  function zaman(s) {
    return String(s || '').replace('T', ' ').slice(0, 16);
  }

  // tarlaAdi(tarla_id) -> ad. Turkce Excel / Sheets icin ';' ve BOM.
  function csv(isler, tarlaAdi) {
    var satirlar = isler.map(function (i) {
      var girdiler = [];
      for (var n = 0; n < 6; n++) {
        var g = (i.girdiler || [])[n] || {};
        girdiler.push(g.ad, g.doz, g.birim, g.toplam);
      }
      return [i.is_id, i.grup_id, i.durum, i.tarla_id, tarlaAdi(i.tarla_id), i.is_turu, i.alt_tur, i.alan_da,
        i.planlanan_tarih, i.bitis_tarihi].concat(girdiler, [
        i.baslayanlar, zaman(i.baslama_zamani), KAYNAK[i.baslama_kaynagi],
        i.tamamlayan, zaman(i.tamamlanma_zamani), KAYNAK[i.tamamlama_kaynagi],
        i.plan_notu, i.sofor_notu, i.su_lt_da]);
    });
    return '﻿' + [BASLIK].concat(satirlar).map(function (r) { return r.map(hucre).join(';'); }).join('\r\n');
  }

  return { sezonYili: sezonYili, sezonEtiketi: sezonEtiketi, soforDagilimi: soforDagilimi, csv: csv };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = ArsivYardimci;
