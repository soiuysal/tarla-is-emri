// CKS ciktilari (docs/features/14-cks.md): resmi "B- Arazi Bilgileri" formu ve fark
// dilekceleri; yazdirma icin HTML, Excel icin satirlar. Saf islevler, veri cekmez.
// TC hicbir yerde basilmaz: sutun bos kalir, dilekcede noktali satir.
var CksCikti = (function () {
  var NOKTA = '..............................';
  var BASLIKLAR = ['Sıra No', 'Tapu', 'Keşif No', 'Keşif Tarihi', 'Ada No', 'Parsel No', 'Parsel alanı (da)', 'Parsel alanı (m²)',
    'Pay', 'Payda', 'Kullanılan alan (da)', 'Kullanılan alan (m²)', 'Arazinin Vasfı', 'Tarım Parsel No',
    'Kullanılan Alan (çiftçi beyanı)', 'Ürün Adı', 'Ekim / Dikim Tarihi', 'Son Hasat Tarihi', 'Sulu / Kuru',
    'Arazi Sahibinin TC / Vergi No', 'Tasarruf Şekli', 'Sözleşme Başlangıç Tarihi', 'Sözleşme Bitiş Tarihi'];
  var DILEKCE_BASLIKLARI = ['Sıra', 'Köy / Mahalle', 'Ada', 'Parsel', 'Parsel alanı (m²)', 'Pay', 'Payda',
    'Kayıtlı alan (m²)', 'Tarım parsel no', 'Tasarruf şekli'];
  var BEYAN_SOZU = 'Çiftçi Kayıt Formunda bulunan bilgilerimin doğruluğunu, yukarıda yazılı arazileri işlediğimi veya üretim yaptığımı beyan ederim ../../20..';

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function buyuk(s) { return String(s == null ? '' : s).trim().toLocaleUpperCase('tr-TR'); }
  function sayi(v) { return v === null || v === undefined || v === '' || isNaN(Number(v)) ? null : Number(v); }
  function binlik(v) { var n = sayi(v); return n === null ? '' : Math.round(n).toLocaleString('tr-TR'); }

  // 7515.22 m2 -> [7, 515] (formdaki da ve m2 sutunlari).
  function daM2(m2) {
    var n = sayi(m2);
    if (n === null) return ['', ''];
    n = Math.round(n);
    return [Math.floor(n / 1000), n % 1000];
  }

  // '2026-11-14' -> '14.11.2026'
  function tarih(s) {
    var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(s || ''));
    return m ? m[3] + '.' + m[2] + '.' + m[1] : '';
  }

  function baslik(s) { return buyuk(s.koy) + (s.mahalle ? ' / ' + buyuk(s.mahalle) : ''); }

  function karsilastir(a, b) {
    var sa = String(a == null ? '' : a).trim(), sb = String(b == null ? '' : b).trim();
    if (/^\d+$/.test(sa) && /^\d+$/.test(sb)) return Number(sa) - Number(sb);
    return sa.localeCompare(sb, 'tr', { numeric: true });
  }

  // Koy/mahalle basina blok; bloklar adina, satirlar ada sonra parsele gore.
  function gruplar(satirlar) {
    var harita = {}, liste = [];
    satirlar.forEach(function (s) {
      var b = baslik(s);
      if (!harita[b]) { harita[b] = { koy: s.koy, mahalle: s.mahalle, baslik: b, satirlar: [] }; liste.push(harita[b]); }
      harita[b].satirlar.push(s);
    });
    liste.sort(function (a, b) { return a.baslik.localeCompare(b.baslik, 'tr'); });
    liste.forEach(function (g) {
      g.satirlar.sort(function (a, b) { return karsilastir(a.ada, b.ada) || karsilastir(a.parsel, b.parsel); });
    });
    return liste;
  }

  function toplam(satirlar, alan) {
    return satirlar.reduce(function (t, s) { return t + (sayi(s[alan]) || 0); }, 0);
  }

  function suluMu(v) { return v === true ? 'Sulu' : v === false ? 'Kuru' : ''; }

  function beyanSatiri(s, i) {
    var p = daM2(s.parsel_alani_m2), k = daM2(s.kullanilan_m2);
    return [i + 1, 'X', '', '', s.ada, s.parsel, p[0], p[1], sayi(s.pay), sayi(s.payda), k[0], k[1],
      buyuk(s.vasif), s.tarim_parsel_no || '', '', s.urun || '', tarih(s.ekim_tarihi), '', suluMu(s.sulu),
      '', s.tasarruf_sekli || '', tarih(s.sozlesme_baslangic), tarih(s.sozlesme_bitis)];
  }

  function toplamSatiri(satirlar) {
    var p = daM2(toplam(satirlar, 'parsel_alani_m2')), k = daM2(toplam(satirlar, 'kullanilan_m2'));
    return ['', '', '', '', '', 'Toplam', p[0], p[1], '', '', k[0], k[1], '', '', '', '', '', '', '', '', '', '', ''];
  }

  function imzaSatiri(ayar) {
    return 'Adı Soyadı: ' + ((ayar && ayar.ciftci_adi) || NOKTA) + '    TC / Vergi No: ' + NOKTA + '    İmza:';
  }

  function konumSatiri(ayar, g) {
    return ['İl Adı: ' + buyuk((ayar && ayar.il) || ''), 'İlçe Adı: ' + buyuk((ayar && ayar.ilce) || ''), 'Köy Adı: ' + g.baslik];
  }

  // Excel: her koy/mahalle bir sayfa, formun sirasiyla.
  function beyanSayfalari(satirlar, ayar, yil) {
    return gruplar(satirlar).map(function (g) {
      var konum = konumSatiri(ayar, g);
      var rows = [
        ['B- Arazi Bilgileri (Farklı Köylerde / Mahallelerde bulunan parseller için köy/mahalle bazında bu form ayrı ayrı tanzim edilecektir)', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', yil],
        [konum[0], '', '', '', '', '', konum[1], '', '', '', '', '', '', konum[2]],
        BASLIKLAR
      ].concat(g.satirlar.map(beyanSatiri), [toplamSatiri(g.satirlar), [], [BEYAN_SOZU], [imzaSatiri(ayar)]]);
      return { ad: g.baslik.replace(/\s*\/\s*/g, ' - '), satirlar: rows, kalin: [0, 2, rows.length - 4],
        genislikler: [6, 5, 7, 8, 7, 8, 7, 7, 5, 6, 7, 7, 14, 13, 10, 30, 11, 10, 8, 14, 13, 11, 11] };
    });
  }

  function dilekceSatirlari(satirlar) {
    var liste = [];
    gruplar(satirlar).forEach(function (g) { liste = liste.concat(g.satirlar.map(function (s) { return { g: g, s: s }; })); });
    return liste;
  }

  function dilekceSayfasi(tur, satirlar) {
    var rows = [DILEKCE_BASLIKLARI].concat(dilekceSatirlari(satirlar).map(function (x, i) {
      var s = x.s;
      return [i + 1, x.g.baslik, s.ada, s.parsel, sayi(s.parsel_alani_m2), sayi(s.pay), sayi(s.payda),
        sayi(s.kullanilan_m2), s.tarim_parsel_no || '', s.tasarruf_sekli || ''];
    }), [['', 'TOPLAM', '', '', '', '', '', Math.round(toplam(satirlar, 'kullanilan_m2'))]]);
    return { ad: tur === 'cikar' ? 'Çıkarılacaklar' : 'Eklenecekler', satirlar: rows, kalin: [0, rows.length - 1],
      genislikler: [6, 24, 7, 8, 14, 6, 6, 14, 14, 14] };
  }

  // ---- Yazdirma ----

  function tabloHtml(basliklar, satirlar, sinif) {
    return '<table class="' + sinif + '"><thead><tr>' + basliklar.map(function (b) { return '<th>' + esc(b) + '</th>'; }).join('') +
      '</tr></thead><tbody>' + satirlar.map(function (r) {
        return '<tr>' + r.map(function (v) { return '<td>' + esc(typeof v === 'number' ? v.toLocaleString('tr-TR') : v) + '</td>'; }).join('') + '</tr>';
      }).join('') + '</tbody></table>';
  }

  function beyanHtml(satirlar, ayar, yil) {
    return gruplar(satirlar).map(function (g) {
      var konum = konumSatiri(ayar, g);
      var rows = g.satirlar.map(beyanSatiri).concat([toplamSatiri(g.satirlar)]);
      return '<section class="cks-form"><div class="cks-form-bas"><b>B- Arazi Bilgileri</b><span>' + esc(yil) + '</span></div>' +
        '<div class="cks-form-konum">' + konum.map(function (k) { return '<span>' + esc(k) + '</span>'; }).join('') + '</div>' +
        tabloHtml(BASLIKLAR, rows, 'cks-form-tablo') +
        '<p>' + esc(BEYAN_SOZU) + '</p><p>' + esc(imzaSatiri(ayar)) + '</p></section>';
    }).join('');
  }

  // tur: 'cikar' | 'ekle'. oncekiYil: karsilastirilan kayitli beyanin yili.
  function dilekceHtml(tur, satirlar, ayar, yil, oncekiYil, aciklama, tarihStr) {
    ayar = ayar || {};
    var n = satirlar.length;
    var konu = tur === 'cikar'
      ? 'Çiftçi Kayıt Sistemi (ÇKS) kaydımdan parsel çıkarılması hk.'
      : 'Çiftçi Kayıt Sistemi (ÇKS) beyanıma parsel eklenmesi hk.';
    var metin = tur === 'cikar'
      ? (oncekiYil || yil - 1) + ' üretim yılı ÇKS kaydımda bulunan, aşağıda ada/parsel bilgileri yazılı ' + n + ' parsel ' + yil +
        ' üretim yılı itibarıyla tarafımca işlenmemekte olup ' + yil + ' ÇKS beyanıma dahil edilmemiştir. Bu parsellerin ÇKS kaydımdan çıkarılmasını (iptalini) arz ederim.'
      : 'Aşağıda ada/parsel bilgileri yazılı ' + n + ' parsel ' + yil + ' üretim yılında tarafımca işlenmektedir. Bu parsellerin ' + yil +
        ' ÇKS beyanıma eklenmesini arz ederim.';
    var rows = dilekceSatirlari(satirlar).map(function (x, i) {
      var s = x.s;
      return [i + 1, x.g.baslik, s.ada, s.parsel, binlik(s.parsel_alani_m2), s.pay || '', s.payda || '',
        binlik(s.kullanilan_m2), s.tarim_parsel_no || '', s.tasarruf_sekli || ''];
    }).concat([['', 'TOPLAM', '', '', '', '', '', binlik(toplam(satirlar, 'kullanilan_m2')), '', '']]);
    var ek = String(aciklama || '').trim();
    return '<section class="cks-dilekce"><p class="cks-sag">' + esc(tarihStr) + '</p>' +
      '<p class="cks-makam"><b>' + esc(ayar.makam || NOKTA) + '</b></p>' +
      '<p><b>Konu:</b> ' + esc(konu) + '</p><p>' + esc(metin) + '</p>' +
      tabloHtml(DILEKCE_BASLIKLARI, rows, 'cks-dilekce-tablo') +
      (ek ? '<p>' + esc(ek).replace(/\n/g, '<br>') + '</p>' : '') +
      '<p>Gereğini bilgilerinize arz ederim.</p>' +
      '<div class="cks-imza"><p><b>' + esc(ayar.ciftci_adi || NOKTA) + '</b> İmza:</p>' +
      '<p>T.C. Kimlik No: ' + NOKTA + '</p><p>Adres: ' + esc(ayar.adres || NOKTA) + '</p><p>Telefon: ' + NOKTA + '</p></div></section>';
  }

  return {
    daM2: daM2, tarih: tarih, gruplar: gruplar, beyanSayfalari: beyanSayfalari, dilekceSayfasi: dilekceSayfasi,
    beyanHtml: beyanHtml, dilekceHtml: dilekceHtml, esc: esc
  };
})();
