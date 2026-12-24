// CKS taahhutname (EK-5) ve kira belgeleri (docs/features/14-cks.md 14.5): durum, oneri,
// uyarilar, sayfalama ve yazdirma HTML'i. Saf islevler; veri TarlaVeri.cksTaahhutSatirlari'ndan.
// Kisilerin adi ve TC'si yalniz yazdirma kutusuna gider, hicbir yerde saklanmaz.
var CksTaahhut = (function () {
  var SATIR = 14;
  var NOKTA = '……………………';

  function esc(s) { return CksCikti.esc(s); }
  function sayi(x) { return x === null || x === undefined || x === '' ? null : Number(x); }
  function gun(x) { return x ? String(x).slice(0, 10) : null; }
  function binlik(n) { return n === null ? '' : String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.'); }
  function tarihStr(t) { var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(t || ''); return m ? m[3] + '/' + m[2] + '/' + m[1] : '…/…/20…'; }
  function trSira(a, b) { return a < b ? -1 : a > b ? 1 : 0; }
  function metinSira(a, b) { return String(a).localeCompare(String(b), 'tr'); }
  function parselSira(a, b) {
    return (Number(a.ada) - Number(b.ada)) || metinSira(a.ada, b.ada) ||
      (Number(a.parsel) - Number(b.parsel)) || metinSira(a.parsel, b.parsel);
  }
  function yer(s) { return s.mahalle ? s.koy + '/' + s.mahalle : String(s.koy || ''); }

  // Kullanilan alan tapunun tamamiysa (1 m2'den az fark) "Evet": hissedar yazilmaz.
  function evetMi(s) {
    var tapu = sayi(s.tapu_alani_m2), kul = sayi(s.kullanilan_m2);
    return tapu !== null && kul !== null && Math.abs(tapu - kul) < 1;
  }

  // Sezon 31 Agustos'ta biter: belge o gun ve oncesinden baslayip o gune kadar suruyorsa gecerli.
  function durum(s, yil) {
    var b = gun(s.sozlesme_baslangic), e = gun(s.sozlesme_bitis), son = yil + '-08-31';
    if (!b || !e) return 'yok';
    return e >= son && b < son ? 'gecerli' : 'yenilenmeli';
  }

  function oneri(s) { return (s.hissedarlar || []).length <= 1 && evetMi(s) ? 'Kira' : 'Taahhütname'; }
  function varsayilanBaslangic(yil) { return (yil - 1) + '-10-01'; }
  function bitisHesapla(baslangic, yilSayisi) {
    var p = baslangic.split('-').map(Number);
    var d = new Date(Date.UTC(p[0] + Number(yilSayisi), p[1] - 1, p[2]) - 86400000);
    return d.toISOString().slice(0, 10);
  }

  function uyarilar(s) {
    var u = [];
    if (sayi(s.tapu_alani_m2) === null) return ['Tapu alanı yok.'];
    if (s.tasarruf_sekli !== 'Taahhütname' || evetMi(s)) return u;
    var h = s.hissedarlar || [];
    if (!h.length) return ['Hissedar yok.'];
    var top = h.reduce(function (t, k) { return t + (sayi(k.hisse_m2) || 0); }, 0), kul = sayi(s.kullanilan_m2) || 0;
    if (Math.abs(top - kul) > kul * 0.01) u.push('Hissedarların toplamı işlenen alanla tutmuyor (' + binlik(top) + ' m² / ' + binlik(kul) + ' m²).');
    var tcsiz = h.filter(function (k) { return !k.tc; }).map(function (k) { return k.ad; });
    var m2siz = h.filter(function (k) { return sayi(k.hisse_m2) === null; }).map(function (k) { return k.ad; });
    if (tcsiz.length) u.push("TC'si eksik: " + tcsiz.join(', ') + '.');
    if (m2siz.length) u.push('Hisse alanı eksik: ' + m2siz.join(', ') + '.');
    if (cokParselli(s)) u.push('Birden çok parselli tarlada kısmi parsel: hissedarlar tarlanın tamamına ait olduğu için taahhütnamesi yazdırılmaz, elle hazırla.');
    return u;
  }

  function cokParselli(s) { return Number(s.parsel_sayisi) > 1; }

  function adBicim(ad) {
    var p = String(ad || '').trim().split(/\s+/);
    if (p.length === 1) return p[0].toLocaleUpperCase('tr');
    p[p.length - 1] = p[p.length - 1].toLocaleUpperCase('tr');
    return p.join(' ');
  }

  function muhtarSatiri(koy, mahalle) { return mahalle ? mahalle + ' Mahalle Muhtarı' : koy + ' Köy Muhtarı'; }

  // Bir parselin form satirlari: Evet tek satir (hisse = parsel), Hayir hissedar basina bir satir.
  function parselSatirlari(s) {
    var tapu = sayi(s.tapu_alani_m2);
    var bas = { yer: yer(s), ada: String(s.ada), parsel: String(s.parsel) };
    var bos = { yer: '', ada: '', parsel: '' };
    if (evetMi(s)) return [Object.assign({}, bas, { parselM2: tapu, hisseM2: tapu, ad: '', tc: '' })];
    var h = s.hissedarlar || [];
    if (!h.length) return [Object.assign({}, bas, { parselM2: tapu, hisseM2: null, ad: '', tc: '' })];
    return h.map(function (k, i) {
      var m2 = sayi(k.hisse_m2);
      return Object.assign({}, i ? bos : bas, { parselM2: tapu, hisseM2: m2 === null ? null : Math.round(m2), ad: k.ad || '', tc: k.tc || '' });
    });
  }

  // Parselleri sayfa basina 14 satira dizer; 14'u asan parsel yeni sayfada devam eder, parsel bilgisi tekrar yazilir.
  function diz(parseller) {
    var sayfalar = [], cur = [];
    parseller.forEach(function (s) {
      var r = parselSatirlari(s);
      if (cur.length && cur.length + r.length > SATIR) { sayfalar.push(cur); cur = []; }
      for (var i = 0; i < r.length; i += SATIR) {
        var parca = r.slice(i, i + SATIR);
        if (i) {
          parca[0] = Object.assign({}, parca[0], { yer: r[0].yer, ada: r[0].ada, parsel: r[0].parsel });
          sayfalar.push(cur);
          cur = [];
        }
        cur = cur.concat(parca);
      }
    });
    if (cur.length) sayfalar.push(cur);
    return sayfalar;
  }

  // Hayir parselleri: ortak hissedari olanlar ayni kumeye girer (birlesim-bul).
  function kumeler(parseller) {
    var ana = parseller.map(function (_, i) { return i; });
    var bul = function (i) { while (ana[i] !== i) i = ana[i] = ana[ana[i]]; return i; };
    var kimde = {};
    parseller.forEach(function (s, i) {
      (s.hissedarlar || []).forEach(function (k) {
        var kim = k.id !== undefined && k.id !== null ? 'i' + k.id : 'a' + k.ad; // ayni isimli farkli kisiler ayri
        if (kimde[kim] === undefined) kimde[kim] = i; else ana[bul(i)] = bul(kimde[kim]);
      });
    });
    var gr = {};
    parseller.forEach(function (s, i) { (gr[bul(i)] = gr[bul(i)] || []).push(s); });
    return Object.keys(gr).map(function (k) {
      var ps = gr[k];
      var adlar = {};
      ps.forEach(function (s) { (s.hissedarlar || []).forEach(function (h) { adlar[h.ad] = 1; }); });
      var ad = Object.keys(adlar).sort(metinSira).join(', ');
      return { anahtar: ad || ps[0].tarla_ad || '', parseller: ps };
    });
  }

  function kisiAnahtari(s) {
    if ((s.alicilar || []).length) return s.alicilar.join(', ');
    var h = (s.hissedarlar || []).map(function (k) { return k.ad; });
    return h.length ? h.slice().sort(metinSira).join(', ') : String(s.tarla_ad || '');
  }

  function basilirMi(s) {
    return s.tasarruf_sekli === 'Taahhütname' && !!gun(s.sozlesme_baslangic) && !!gun(s.sozlesme_bitis) &&
      sayi(s.tapu_alani_m2) !== null && (evetMi(s) || !cokParselli(s));
  }

  // Yazdirmadan once: kac secili satir basilir, kaci atlanir, kacinin donemi sezonu kapsamiyor.
  function yazdirOzeti(satirlar, yil) {
    var b = satirlar.filter(basilirMi);
    return { basilan: b.length, atlanan: satirlar.length - b.length,
      eski: b.filter(function (s) { return durum(s, yil) !== 'gecerli'; }).length };
  }

  // Yazdirilacak sayfalar: muhtarlik > Evet/Hayir > donem > kisi.
  function sayfalar(satirlar) {
    var uygun = satirlar.filter(basilirMi);
    var gruplar = {};
    uygun.forEach(function (s) {
      var evet = evetMi(s);
      var k = [yer(s), evet ? 0 : 1, gun(s.sozlesme_baslangic), gun(s.sozlesme_bitis)].join('|');
      (gruplar[k] = gruplar[k] || { s: s, evet: evet, liste: [] }).liste.push(s);
    });
    var sonuc = [];
    Object.keys(gruplar).forEach(function (k) {
      var g = gruplar[k];
      var alt;
      if (g.evet) {
        var kisi = {};
        g.liste.forEach(function (s) { var a = kisiAnahtari(s); (kisi[a] = kisi[a] || []).push(s); });
        alt = Object.keys(kisi).map(function (a) { return { anahtar: a, parseller: kisi[a] }; });
      } else alt = kumeler(g.liste);
      alt.forEach(function (a) {
        diz(a.parseller.slice().sort(parselSira)).forEach(function (rows) {
          sonuc.push({ koy: g.s.koy, mahalle: g.s.mahalle, evet: g.evet, baslangic: gun(g.s.sozlesme_baslangic),
            bitis: gun(g.s.sozlesme_bitis), satirlar: rows, _yer: yer(g.s), _kisi: a.anahtar });
        });
      });
    });
    sonuc.sort(function (a, b) {
      return metinSira(a._yer, b._yer) || (a.evet === b.evet ? 0 : a.evet ? -1 : 1) ||
        trSira(a.baslangic, b.baslangic) || trSira(a.bitis, b.bitis) || metinSira(a._kisi, b._kisi);
    });
    return sonuc.map(function (p) { delete p._yer; delete p._kisi; return p; });
  }

  // ---- EK-5 HTML ----

  var BELGE_NOTLARI = [
    'Birden fazla tarım arazisi için tanzim edilebilir.',
    'Kira sözleşmesi ve muvafakatname düzenlenemediği durumlarda en fazla 5 yıl için tanzim edilecektir. Hisse oranı belli olmayan araziler için düzenlendiğinde ise bütün hissedarlar belirtilecektir.',
    'Bu taahhütname mülkiyeti kamuya ait arazilerde taahhütnameyi veren kişi adına herhangi bir hak doğurmaz.',
    'Mülkiyeti kamuya ait olup bu taahhütname kapsamında kaydedilen araziler için tarımsal destekler kira sözleşmesinin ibrazına bağlı olarak değerlendirilir.',
    'Yukarıda yer alan “Evet” bölümü işaretlendiği durumda hissedar bilgileri girilmeyecektir. Arazinin tümünün kullanıldığı kabul edilecektir.'
  ];

  function hucre(x) { return x ? esc(x) : '<span class="cks-ek5-bos">' + NOKTA + '</span>'; }

  function sayfaHtml(p, ayar) {
    var a = ayar || {}, c = a.ciftci || {};
    var govde = '';
    for (var i = 0; i < SATIR; i++) {
      var r = p.satirlar[i];
      govde += '<tr class="cks-ek5-satir"><td>' + (i + 1) + '</td>' + (r
        ? '<td>' + esc(r.yer) + '</td><td>' + esc(r.ada) + '</td><td>' + esc(r.parsel) + '</td><td class="cks-sayi">' +
          binlik(r.parselM2) + '</td><td class="cks-sayi">' + binlik(r.hisseM2) + '</td><td>' + (r.ad ? esc(adBicim(r.ad)) : '') +
          '</td><td>' + (r.ad ? hucre(r.tc) : '') + '</td>'
        : '<td></td><td></td><td></td><td></td><td></td><td></td><td></td>') + '</tr>';
    }
    return '<section class="cks-ek5">' +
      '<p class="cks-ek5-ek">EK-5 (Değişik:RG-31/8/2025-33003)</p><h1>TAAHHÜTNAME</h1>' +
      '<table class="cks-ek5-tablo"><thead>' +
      '<tr><th rowspan="3">Sıra No</th><th colspan="3">Arazinin Bulunduğu İl: ' + esc(a.il || '') + '</th><th colspan="4">İlçe: ' + esc(a.ilce || '') + '</th></tr>' +
      '<tr><th rowspan="2">Köy/ Mahalle</th><th rowspan="2">Ada No</th><th rowspan="2">Parsel No</th><th rowspan="2">Parsel Alanı (m²)</th>' +
      '<th rowspan="2">Hisse Alanı (m²)</th><th colspan="2">Tarım Arazisi Sahibi Hissedarın</th></tr>' +
      '<tr><th>Adı-Soyadı/Unvanı</th><th>TC Kimlik No/ Vergi Kimlik No</th></tr></thead><tbody>' + govde + '</tbody></table>' +
      '<p class="cks-ek5-metin">Bilgileri yukarıda yazılı tarım arazilerinin üzerinde ' + tarihStr(p.baslangic) + ' tarihinden ' +
      tarihStr(p.bitis) + ' tarihine kadar yaptığım tarımsal faaliyetin adıma kaydedilmesini beyan ve kabul ederim. Üretim yılı boyunca; ' +
      'hissedar/hissedarlarca veya mirasçı/mirasçılarca itiraz edilmesi durumunda yapılan incelemeler neticesinde haksız yere herhangi bir ' +
      'destekleme ödemesi aldığım veya herhangi bir haksız ödemeye sebep olduğum belirlendiğinde itiraz edilen hisselere tekabül eden alanlar ' +
      'için almış olduğum veya sebep olduğum destekleme ödemelerini, ödeme tarihinden itibaren işleyecek 6183 sayılı Amme Alacaklarının Tahsil ' +
      'Usulü Hakkında Kanun hükümleri çerçevesinde gecikme zammı ile birlikte, gayrikabil-i rücu hiçbir itiraz beyan etmeden, geri ödemeyi ' +
      'kabul ve taahhüt ederim. …/…/20…</p>' +
      '<p class="cks-ek5-baslik">Taahhüt Eden Çiftçinin</p><table class="cks-ek5-ciftci"><tbody>' +
      '<tr><th>T.C. Kimlik No/Vergi Kimlik No</th><td colspan="2">' + hucre(c.tc) + '</td></tr>' +
      '<tr><th>Adı Soyadı/Tüzel Kişilik Unvanı</th><td colspan="2">' + (c.ad ? esc(adBicim(c.ad)) : hucre('')) + '</td></tr>' +
      '<tr><th>Beyan ettiğim parselin tüm hisselerine ilişkin sorumluluğun yukarıdaki taahhüt metni çerçevesinde tarafıma ait olduğunu kabul ve beyan ederim.</th>' +
      '<td>Evet ' + (p.evet ? '☒' : '☐') + '</td><td>Hayır ' + (p.evet ? '☐' : '☒') + '</td></tr>' +
      '<tr class="cks-ek5-imza"><th>İmzası</th><td colspan="2"></td></tr></tbody></table>' +
      '<p class="cks-ek5-metin">İş bu taahhütname heyetimiz huzurunda tanzim edilerek imzalanmış olup yukarıdaki bilgilerin doğruluğu tasdik olunur. …/…/ 20…</p>' +
      '<table class="cks-ek5-muhtar"><tbody><tr><th>' + esc(muhtarSatiri(p.koy, p.mahalle)) + '</th><th>Aza</th></tr>' +
      '<tr><td>Adı Soyadı</td><td></td></tr><tr class="cks-ek5-imza"><td>İmza/Mühür</td><td></td></tr></tbody></table>' +
      '<div class="cks-ek5-not"><p>Bu belge;</p><ol>' + BELGE_NOTLARI.map(function (n) { return '<li>' + esc(n) + '</li>'; }).join('') +
      '</ol></div></section>';
  }

  function taahhutHtml(sayfaListesi, ayar) {
    return sayfaListesi.map(function (p) { return sayfaHtml(p, ayar); }).join('');
  }

  return {
    evetMi: evetMi, durum: durum, oneri: oneri, varsayilanBaslangic: varsayilanBaslangic, bitisHesapla: bitisHesapla,
    uyarilar: uyarilar, yazdirOzeti: yazdirOzeti, adBicim: adBicim, muhtarSatiri: muhtarSatiri, sayfalar: sayfalar, taahhutHtml: taahhutHtml
  };
})();
