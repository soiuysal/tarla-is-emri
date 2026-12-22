// Gun sonu raporunun e-posta gorunumu. E-posta programlari icin tablo ve satir ici stil.

var GUN_ADLARI_ = ['Pazar', 'Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi'];

function gunSonuKacir_(v) {
  return String(v == null ? '' : v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function gunSonuSayi_(n) {
  return String(n).replace('.', ',');
}

// hava: gunSonuHava_ sonucu ya da null. haritaVar: resim "cid:harita" olarak ekli.
function gunSonuHtml_(veri, hava, haritaVar) {
  var k = gunSonuKacir_, s = gunSonuSayi_;
  var gri = '#6b7280', cizgi = '#e5e7eb';
  var baslik = function (m) { return '<div style="font-size:15px;font-weight:bold;margin:22px 0 8px">' + m + '</div>'; };
  var d = veri.tarih.split('-').map(Number);
  var gunAdi = GUN_ADLARI_[new Date(Date.UTC(d[0], d[1] - 1, d[2])).getUTCDay()];

  var kutu = function (ad, deger) {
    return '<td width="25%" style="background:#f3f4f6;border-radius:8px;padding:10px;vertical-align:top">' +
      '<div style="font-size:12px;color:' + gri + '">' + ad + '</div><div style="font-size:22px;font-weight:bold">' + deger + '</div></td>';
  };
  var cubuk = function (ad, o, birim) {
    var dolu = o.yuzde ? '<div style="width:' + o.yuzde + '%;height:8px;background:#2e9e4f;border-radius:4px"></div>' : '';
    return '<table width="100%" cellpadding="0" cellspacing="0" style="margin-top:10px"><tr><td>' + ad + '</td>' +
      '<td align="right">%' + o.yuzde + ' · ' + s(o.biten) + ' / ' + s(o.toplam) + ' ' + birim + '</td></tr></table>' +
      '<div style="height:8px;background:#e5e7eb;border-radius:4px;margin-top:4px">' + dolu + '</div>';
  };
  var tablo = function (basliklar, satirlar) {
    var hucre = function (m, ek) { return '<td style="padding:6px 8px 6px 0;border-bottom:1px solid ' + cizgi + ';' + ek + '">' + m + '</td>'; };
    return '<table width="100%" cellpadding="0" cellspacing="0" style="font-size:13px"><tr>' +
      basliklar.map(function (b) { return hucre(b, 'color:' + gri); }).join('') + '</tr>' +
      satirlar.map(function (r) { return '<tr>' + r.map(function (m) { return hucre(m, 'vertical-align:top'); }).join('') + '</tr>'; }).join('') +
      '</table>';
  };

  var h = '<div style="max-width:600px;margin:0 auto;font-family:Arial,Helvetica,sans-serif;font-size:14px;color:#111827">' +
    '<div style="font-size:12px;color:' + gri + '">Fieldmate · Gün sonu raporu</div>' +
    '<div style="font-size:20px;font-weight:bold;margin:2px 0 14px">' + d[2] + ' ' + AY_ADLARI_[d[1] - 1] + ' ' + gunAdi + ': ' +
    (veri.tamamlanan.length ? veri.tamamlanan.length + ' iş tamamlandı, ' + s(veri.bitenDa) + ' da' :
      veri.suren.length ? veri.suren.length + ' iş sürüyor' : veri.gecmis.length + ' geçmiş iş işlendi') +
    '</div><table width="100%" cellpadding="0" cellspacing="6"><tr>' +
    kutu('Biten iş', veri.tamamlanan.length) + kutu('Biten alan', s(veri.bitenDa) + ' da') +
    kutu('Süren', veri.suren.length) + kutu('Bekleyen', veri.bekleyenSayi) + '</tr></table>' +
    cubuk('Bugünkü işler (alana göre)', veri.bugun, 'da') +
    '<div style="margin-top:10px">Sezonda tamamlanan: ' + veri.sezonBiten + ' iş</div>';

  if (haritaVar) {
    h += baslik('Harita') + '<img src="cid:harita" width="600" alt="Tarla haritası" style="width:100%;height:auto;border-radius:8px">' +
      '<div style="font-size:12px;color:' + gri + ';margin-top:4px"><span style="color:#2e9e4f">■</span> Biten &nbsp; ' +
      '<span style="color:#f2a900">■</span> Süren &nbsp; <span style="color:#d93025">■</span> Bekleyen</div>';
  }
  if (hava && hava.length) {
    h += baslik('Hava (Evreşe)') + '<table width="100%" cellpadding="0" cellspacing="6"><tr>' + hava.map(function (g) {
      return '<td width="50%" style="border:1px solid ' + cizgi + ';border-radius:8px;padding:10px;vertical-align:top"><b>' + g.ad + '</b><br>' +
        k(g.durum) + ', ' + g.enAz + '–' + g.enCok + ' °C<br>Rüzgar ' + g.yon + ' en çok ' + g.ruzgar + ' km/sa<br>' +
        (g.yagis ? 'Yağış ' + s(g.yagis) + ' mm' : 'Yağış yok') + '</td>';
    }).join('') + '</tr></table>';
  }
  if (veri.soforler.length) {
    h += baslik('Şoförler') + tablo(['Şoför', 'Biten', 'Alan', 'İlk – son'], veri.soforler.map(function (x) {
      return [k(x.ad), x.sayi + ' iş', s(x.da) + ' da', x.ilk === x.son ? x.ilk : x.ilk + ' – ' + x.son];
    }));
  }
  if (veri.tamamlanan.length) {
    h += baslik('Tamamlanan işler') + tablo(['Tarla', 'İş', 'Şoför', 'Hava'], veri.tamamlanan.map(function (i) {
      var z = i.tamamlanma;
      var saat = !z ? '' : z.slice(0, 10) === veri.tarih ? z.slice(11, 16) : z.slice(8, 10) + '.' + z.slice(5, 7) + ' ' + z.slice(11, 16);
      var havaMetni = i.hava_sicaklik_c === '' || i.hava_sicaklik_c === undefined ? '–' :
        s(i.hava_sicaklik_c) + ' °C, rüzgar ' + k(i.hava_ruzgar_kmh);
      return [k(i.tarla), k(i.is_turu), k(i.tamamlayan) + ' ' + saat, havaMetni];
    }));
  }
  if (veri.gecmis.length) {
    // Yonetici gecmis tarihe isaretlemis: bugunun sayilarina girmez. Tarih ve saat her satirda yazar;
    // saat girilmediyse tamamlanma ogle 12:00 sayilir ve hava o saate gore alinir (04 bolum 4.9).
    h += baslik('Geçmiş tarihli işler') +
      '<div style="font-size:12px;color:' + gri + ';margin-bottom:6px">Bugünün sayılarına girmez. Hava, işin tamamlandığı tarih ve saate aittir.</div>' +
      tablo(['Tarla', 'İş', 'Şoför', 'Tamamlanma ve hava'], veri.gecmis.map(function (i) {
        var z = i.tamamlanma;
        var an = z.slice(8, 10) + '.' + z.slice(5, 7) + '.' + z.slice(0, 4) + ' ' + z.slice(11, 16);
        var hava = i.hava_sicaklik_c === '' || i.hava_sicaklik_c === undefined ? 'hava yok' :
          k(i.hava_durumu) + ', ' + s(i.hava_sicaklik_c) + ' °C, rüzgar ' + k(i.hava_ruzgar_kmh) + ' km/sa';
        return [k(i.tarla), k(i.is_turu), k(i.tamamlayan), an + '<br>' + hava];
      }));
  }
  if (veri.girdiler.length) {
    h += baslik('Biten işlerde kullanılan girdi (plana göre)') + veri.girdiler.map(function (g) {
      return k(g.ad) + ': ' + s(g.miktar) + ' ' + k(g.birim);
    }).join(' · ');
  }
  if (veri.suren.length || veri.kalan.length) {
    h += baslik('Kalan işler') + veri.suren.map(function (i) {
      return 'Süren: ' + k(i.tarla) + ' · ' + k(i.is_turu) + (i.baslayanlar ? ' · ' + k(i.baslayanlar) : '') +
        (i.ilerleme_yuzde ? ' · %' + k(i.ilerleme_yuzde) : '') + '<br>';
    }).join('') + veri.kalan.map(function (x) {
      return 'Bekleyen: ' + k(x.is_turu) + ' ' + x.sayi + ' iş (' + s(x.da) + ' da)<br>';
    }).join('');
  }
  return h + '</div>';
}
