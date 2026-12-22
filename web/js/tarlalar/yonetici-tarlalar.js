// Tarlalarim ekrani (docs/features/03-fields.md 3.6): tablo/kart, suzgecler,
// coklu secim, toplu urun plani ve is. Yalniz yoneticide tembel yuklenir.

var YoneticiTarlalar = (function () {
  var Y = TarlaListeYardimci;
  var YONETIMLER = [['kendi_yeri', 'Kendi yeri'], ['icar', 'İcar (kira)'], ['musterek', 'Müşterek'], ['__bos', 'Boş']];
  var GIRIS_LINK = '<a href="finans.html" target="_blank" rel="noopener">Giriş yap ↗</a>';
  // Suzgecler ve secim uygulama acik kaldikca durur.
  var d = {
    arama: '', urunler: [], koyler: [], yonetimler: [], sirala: 'ad', gorunum: 'tablo', sezon: null, bekleyen: '',
    secili: {}, planlar: {}, yonetim: null, yonetimHata: '', isler: null, islerHata: false, isTurleri: [], mesaj: ''
  };
  var o = null, kap = null, imza = '';

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function $(ad) { return kap.querySelector('[data-tl="' + ad + '"]'); }
  function buSezon() { return Arayuz.sezonYili(Arayuz.bugunIstanbul()); }
  function etiket(y) { return ArsivYardimci.sezonEtiketi(y); }
  function urunu(t) { return Y.urun(t, d.sezon, buSezon(), d.planlar); }

  // Suzgecin dayandigi veri henuz yoksa liste gosterilmez: yanlis tarlalar secilmesin.
  function bekliyor() {
    if (d.sezon !== buSezon() && !d.planlar[d.sezon]) return 'Sezon yükleniyor…';
    if (d.bekleyen && !d.isler) return d.islerHata ? 'İşler alınamadı, internetini kontrol et.' : 'İşler yükleniyor…';
    return '';
  }

  function gorunenler() {
    if (bekliyor()) return [];
    var yapilmis = d.bekleyen && d.isler
      ? Y.yapilmisTarlalar(d.isler, d.bekleyen, d.sezon, ArsivYardimci.sezonYili) : null;
    return Y.suz(o.tarlalar(), {
      arama: d.arama, urunler: d.urunler, koyler: d.koyler, sirala: d.sirala, yapilmis: yapilmis,
      yonetimler: d.yonetim ? d.yonetimler : [], yonetim: d.yonetim || {}
    }, urunu);
  }

  function seciliTarlalar() { return o.tarlalar().filter(function (t) { return d.secili[t.tarla_id]; }); }

  // ---- Veri ----

  function planYukle(yil) {
    return TarlaVeri.oturumVarMi().then(function (varMi) {
      if (!varMi) {
        var hata = new Error('giris');
        hata.giris = true;
        throw hata;
      }
      return TarlaVeri.planGetir(yil);
    }).then(function (plan) {
      d.planlar[yil] = plan;
      return plan;
    });
  }

  // Gecmis sezonda sonraki sezonun urunu de gosterilir. Gec gelen cevap yok sayilir.
  function sezonSec(yil) {
    var bu = buSezon();
    d.sezon = yil;
    d.mesaj = '';
    var gereken = [yil, yil + 1].filter(function (y) { return y !== bu && (y === yil || yil < bu) && !d.planlar[y]; });
    if (!gereken.length) { suzgecCiz(); ciz(); return; }
    ciz();
    Promise.all(gereken.map(planYukle)).then(function () {
      if (d.sezon !== yil) return;
      d.mesaj = '';
      suzgecCiz();
      ciz();
    }).catch(function (err) {
      if (d.sezon !== yil) return;
      d.sezon = bu;
      d.mesaj = err.giris ? 'Bu sezon için veritabanı girişi gerekli. ' + GIRIS_LINK : 'Sezon alınamadı: ' + esc(err.message);
      suzgecCiz();
      ciz();
    });
  }

  function islerYukle() {
    Api.get('durum', { tumu: '1' }).then(function (y) {
      if (!y.ok) throw new Error(y.hata);
      d.isler = y.is_emirleri;
      d.islerHata = false;
      ciz();
    }).catch(function () {
      // Liste yokken "bekliyor" suzgeci her tarlayi gostermesin: kapatilir.
      if (!d.isler) { d.islerHata = true; d.bekleyen = ''; }
      suzgecCiz();
      ciz();
    });
  }

  function secenekleriYukle() {
    if (d.isTurleri.length) return;
    Api.get('is_secenekleri').then(function (y) {
      if (!y.ok) return;
      d.isTurleri = y.is_turleri.map(function (t) { return t.is_turu; });
      suzgecCiz();
    }).catch(function () {});
  }

  function yonetimYukle() {
    TarlaVeri.oturumVarMi().then(function (varMi) {
      if (!varMi) { d.yonetimHata = 'Veritabanı girişi gerekli. ' + GIRIS_LINK; return null; }
      return TarlaVeri.yonetimGetir().then(function (y) { d.yonetim = y; d.yonetimHata = ''; });
    }).catch(function () { d.yonetimHata = 'Alınamadı, internetini kontrol et.'; }).then(function () {
      suzgecCiz();
      ciz();
    });
  }

  // ---- Suzgec cubugu ----

  function coklu(ad, baslik, secenekler, secim, hata) {
    var secilen = secenekler.filter(function (s) { return secim.indexOf(s[0]) > -1; }).map(function (s) { return s[1]; });
    return '<details class="tl-suz" data-suz="' + ad + '"><summary' + (secilen.length ? ' class="secili"' : '') + '>' +
      baslik + ': <b>' + esc(secilen.join(', ') || 'Tümü') + '</b></summary><div class="tl-kutu">' +
      (hata ? '<p>' + hata + '</p>' : secenekler.map(function (s) {
        return '<label><input type="checkbox" value="' + esc(s[0]) + '"' + (secim.indexOf(s[0]) > -1 ? ' checked' : '') + '>' + esc(s[1]) + '</label>';
      }).join('')) + '</div></details>';
  }

  function benzersiz(liste) {
    return liste.filter(function (x, i) { return x && liste.indexOf(x) === i; }).sort(function (a, b) { return a.localeCompare(b, 'tr'); });
  }

  function suzgecSecenekleri(ad) {
    if (ad === 'yonetimler') return YONETIMLER;
    var liste = ad === 'koyler'
      ? benzersiz(o.tarlalar().map(function (t) { return t.koy; }))
      : MAHSUL_LISTESI.concat(benzersiz(o.tarlalar().map(urunu)).filter(function (m) { return MAHSUL_LISTESI.indexOf(m) === -1; }));
    return liste.map(function (x) { return [x, x]; }).concat([['__bos', 'Boş']]);
  }

  // Ileriki bir sezona plan yazildiysa o sezon da listede olur.
  function sezonlar(bu) {
    var son = [];
    for (var y = bu - 2; y <= Math.max(bu + 1, d.sezon); y++) son.push(y);
    return son;
  }

  function suzgecCiz() {
    if (!kap) return;
    var acik = kap.querySelector('.tl-suz[open]');
    var acikAd = acik ? acik.getAttribute('data-suz') : '';
    var bu = buSezon();
    $('suzgecler').innerHTML =
      '<label class="tl-tek">Sezon<select data-tl="sezon">' + sezonlar(bu).map(function (y) {
        return '<option value="' + y + '"' + (y === d.sezon ? ' selected' : '') + '>' + etiket(y) + '</option>';
      }).join('') + '</select></label>' +
      coklu('urunler', 'Mahsul', suzgecSecenekleri('urunler'), d.urunler) +
      coklu('koyler', 'Köy', suzgecSecenekleri('koyler'), d.koyler) +
      coklu('yonetimler', 'Yönetim', YONETIMLER, d.yonetim ? d.yonetimler : [], d.yonetim ? '' : (d.yonetimHata || 'Yükleniyor…')) +
      '<label class="tl-tek">Bekleyen işler<select data-tl="bekleyen"><option value="">Kapalı</option>' + d.isTurleri.map(function (t) {
        return '<option' + (t === d.bekleyen ? ' selected' : '') + '>' + esc(t) + '</option>';
      }).join('') + '</select></label>';
    if (acikAd) kap.querySelector('[data-suz="' + acikAd + '"]').open = true;
  }

  // ---- Sonuclar ----

  function yuzde(v) { return (v / 256 * 100).toFixed(2) + '%'; }

  // Tarlanin uydu goruntusundeki yeri; urun goruntunun sag ustunde.
  function uyduHtml(t, m, urunHtml) {
    var renk = MAHSUL_BILGI[m] ? MAHSUL_BILGI[m].renk : '#ffffff';
    var u = Y.uydu(t.geometri);
    return '<div class="tl-uydu">' + (u ? u.karolar.map(function (k) {
      return '<img loading="lazy" alt="" src="' + k.url + '" style="left:' + yuzde(k.x) + ';top:' + yuzde(k.y) + '">';
    }).join('') + '<svg viewBox="0 0 256 256" aria-hidden="true"><polygon points="' + u.noktalar + '" style="fill:' + renk + '"/></svg>' : '') +
      '<span class="tl-rozet">' + urunHtml + '</span></div>';
  }

  function satirBilgisi(t) {
    var m = urunu(t);
    var sonraki = d.sezon < buSezon() ? Y.urun(t, d.sezon + 1, buSezon(), d.planlar) : '';
    return {
      m: m, sonraki: sonraki ? etiket(d.sezon + 1) + ': ' + sonraki : '',
      is: d.isler ? Y.sonIs(d.isler, t.tarla_id) : '',
      urunHtml: HaritaYonetici.mahsulRozetHtml(m, 14) + '<span>' + esc(m || 'Boş') + '</span>',
      kutu: '<input type="checkbox" data-sec aria-label="' + esc(t.ad) + ' seç"' + (d.secili[t.tarla_id] ? ' checked' : '') + '>',
      detay: '<button type="button" class="tl-detay" data-detay>Detay</button>'
    };
  }

  function kartHtml(t) {
    var b = satirBilgisi(t);
    return '<div class="tl-kart' + (d.secili[t.tarla_id] ? ' secili' : '') + '" data-id="' + esc(t.tarla_id) + '">' +
      uyduHtml(t, b.m, b.urunHtml) + '<div class="tl-ad">' + b.kutu + '<span>' + esc(t.ad) + '</span></div>' +
      '<div class="tl-urun">' + Arayuz.sayiStr(t.alan_da) + ' da</div>' +
      (b.sonraki ? '<div class="tl-alt">' + esc(b.sonraki) + '</div>' : '') +
      '<div class="tl-alt">' + esc(b.is) + '</div>' + b.detay + '</div>';
  }

  function satirHtml(t) {
    var b = satirBilgisi(t);
    return '<tr data-id="' + esc(t.tarla_id) + '"' + (d.secili[t.tarla_id] ? ' class="secili"' : '') + '><td>' + b.kutu + '</td>' +
      '<td>' + esc(t.ad) + (b.sonraki ? '<div class="tl-alt">' + esc(b.sonraki) + '</div>' : '') +
      '<div class="tl-alt tl-dar">' + esc([t.koy, b.is].filter(Boolean).join(' · ')) + '</div></td>' +
      '<td><div class="tl-urun">' + b.urunHtml + '</div></td><td>' + Arayuz.sayiStr(t.alan_da) + '</td>' +
      '<td class="tl-genis">' + esc(t.koy || '') + '</td><td class="tl-genis">' + esc(b.is) + '</td><td>' + b.detay + '</td></tr>';
  }

  function ciz() {
    if (!kap) return;
    imza = veriImzasi();
    var sonuc = $('sonuc');
    if (!o.tarlalar().length) { sonuc.innerHTML = '<p class="tl-bos">Yükleniyor…</p>'; return; }
    var liste = gorunenler();
    var oz = Y.ozet(o.tarlalar(), d.secili);
    var gizli = Y.gizliSayisi(d.secili, liste);
    var html = d.mesaj ? '<p class="tl-mesaj">' + d.mesaj + '</p>' : '';
    if (bekliyor()) { sonuc.innerHTML = html + '<p class="tl-mesaj">' + bekliyor() + '</p>'; return; }
    if (d.islerHata) html += '<p class="tl-mesaj">İşler alınamadı, internetini kontrol et.</p>';
    html += '<div class="tl-satir"><button type="button" data-tl="tumu">Tümünü seç (' + liste.length + ')</button>' +
      (oz.adet ? '<button type="button" data-tl="temizle">Seçimi temizle</button>' : '') +
      '<span class="tl-alt">' + liste.length + ' tarla gösteriliyor</span></div>';
    if (!liste.length) html += '<p class="tl-bos">Bu süzgece uyan tarla yok.</p>';
    else if (d.gorunum === 'kart') html += '<div class="tl-kartlar">' + liste.map(kartHtml).join('') + '</div>' +
      '<div class="tl-alt">Uydu görüntüsü: Esri, Maxar, Earthstar Geographics</div>';
    else {
      html += '<table class="tl-tablo"><thead><tr><th></th><th><button type="button" data-sirala="ad">Tarla</button></th><th>Mahsul</th>' +
        '<th><button type="button" data-sirala="alan">Dekar</button></th><th class="tl-genis">Köy</th><th class="tl-genis">Son iş</th><th></th></tr></thead><tbody>' +
        liste.map(satirHtml).join('') + '</tbody></table>';
    }
    if (oz.adet) {
      html += '<div class="tl-cubuk"><div><b>' + oz.adet + ' tarla · ' + Arayuz.sayiStr(oz.da) + ' da</b>' +
        (gizli ? '<div class="tl-alt">' + gizli + ' seçili tarla süzgeçte görünmüyor</div>' : '') + '</div>' +
        '<div class="tl-satir"><button type="button" data-tl="harita">Haritada gör</button>' +
        '<button type="button" data-tl="plan">Ürün planla</button><button type="button" data-tl="is" class="tl-ana">İş oluştur</button></div></div>';
    }
    sonuc.innerHTML = html;
  }

  // ---- Olaylar ----

  function formSecenekleri() {
    return {
      secili: seciliTarlalar(), geriYazisi: 'Tarlalarım', sezon: d.sezon, planYukle: planYukle,
      toast: o.toast, mahsulDegisti: function (idler) { return o.mahsulDegisti(idler).then(ciz); },
      isOlusturuldu: function () { o.isOlusturuldu(); islerYukle(); },
      bitti: function (sonuc) {
        d.secili = {};
        if (sonuc.sezon) sezonSec(sonuc.sezon);
        else ciz();
      }
    };
  }

  function tikla(e) {
    // Suzgecin disina dokununca acik liste kapanir.
    kap.querySelectorAll('.tl-suz[open]').forEach(function (s) { if (!s.contains(e.target)) s.open = false; });
    var h = e.target.closest('[data-tl], [data-sirala], [data-gorunum], [data-id]');
    if (!h || e.target.closest('a')) return;
    var ad = h.getAttribute('data-tl');
    if (h.hasAttribute('data-gorunum')) {
      d.gorunum = h.getAttribute('data-gorunum');
      kap.querySelectorAll('[data-gorunum]').forEach(function (b) { b.classList.toggle('secili', b === h); });
    } else if (h.hasAttribute('data-sirala')) {
      d.sirala = h.getAttribute('data-sirala');
      $('sirala').value = d.sirala;
    } else if (h.hasAttribute('data-id')) {
      var id = h.getAttribute('data-id');
      if (e.target.closest('[data-detay]')) {
        o.detayAc(o.tarlalar().filter(function (t) { return t.tarla_id === id; })[0]);
        return;
      }
      if (d.secili[id]) delete d.secili[id];
      else d.secili[id] = true;
    } else if (ad === 'tumu') d.secili = Y.tumunuSec(d.secili, gorunenler());
    else if (ad === 'temizle') d.secili = {};
    else if (ad === 'harita') { o.haritadaGor(seciliTarlalar().map(function (t) { return t.tarla_id; })); return; }
    else if (ad === 'plan') { TopluFormlar.planAc(formSecenekleri()); return; }
    else if (ad === 'is') { TopluFormlar.isAc(formSecenekleri()); return; }
    else if (ad === 'cks') { Kabuk.git('cks'); return; }
    else return;
    ciz();
  }

  function degisti(e) {
    var el = e.target;
    var suz = el.closest('[data-suz]');
    var ad = el.getAttribute('data-tl');
    if (suz) {
      var hangi = suz.getAttribute('data-suz');
      d[hangi] = Array.prototype.map.call(suz.querySelectorAll('input:checked'), function (i) { return i.value; });
      suzgecCiz();
    } else if (ad === 'sezon') { sezonSec(Number(el.value)); return; }
    else if (ad === 'bekleyen') {
      d.bekleyen = el.value;
      if (d.bekleyen && !d.isler) { d.islerHata = false; islerYukle(); }
    }
    else if (ad === 'sirala') d.sirala = el.value;
    else return;
    ciz();
  }

  function kur() {
    kap.innerHTML = '<div class="tl"><div class="tl-satir"><input type="search" class="tc-girdi" data-tl="arama" placeholder="Tarla ara" value="' + esc(d.arama) + '">' +
      '<select class="tc-girdi" data-tl="sirala" aria-label="Sırala"><option value="ad">Ada göre</option><option value="alan">Büyüklüğe göre</option></select>' +
      '<span class="tl-gorunum">' + [['tablo', 'Tablo'], ['kart', 'Kart']].map(function (g) {
        return '<button type="button" data-gorunum="' + g[0] + '"' + (d.gorunum === g[0] ? ' class="secili"' : '') + '>' + g[1] + '</button>';
      }).join('') + '</span><button type="button" class="tl-cks" data-tl="cks">ÇKS hazırla</button></div>' +
      '<div class="tl-satir" data-tl="suzgecler"></div><div data-tl="sonuc"></div></div>';
    $('sirala').value = d.sirala;
    kap.querySelector('.tl').addEventListener('click', tikla);
    kap.querySelector('.tl').addEventListener('change', degisti);
    $('arama').addEventListener('input', function (e) { d.arama = e.target.value; ciz(); });
    // Ayni anda tek suzgec acik kalir.
    $('suzgecler').addEventListener('toggle', function (e) {
      if (!e.target.open) return;
      kap.querySelectorAll('.tl-suz[open]').forEach(function (s) { if (s !== e.target) s.open = false; });
    }, true);
  }

  function veriImzasi() {
    return JSON.stringify(o.tarlalar().map(function (t) { return [t.tarla_id, t.ad, t.mahsul, t.koy, t.alan_da]; }));
  }

  // o = { tarlalar(), toast, mahsulDegisti, isOlusturuldu, haritadaGor(idler), detayAc(tarla) }
  function ac(yeniKap, secenekler) {
    o = secenekler;
    if (d.sezon === null) d.sezon = buSezon();
    if (kap !== yeniKap || !yeniKap.firstChild) { kap = yeniKap; kur(); }
    planDegisti();
    secenekleriYukle();
    islerYukle();
    yonetimYukle();
  }

  // Tarla verisi yenilendi: yalniz degistiyse cizilir (arama odagi bozulmaz).
  function guncelle() {
    if (!kap || veriImzasi() === imza) return;
    suzgecCiz();
    ciz();
  }

  // Urun kaydi degisti (Detay ya da Sec kipi): eski plan kullanilmaz.
  function planDegisti() {
    d.planlar = {};
    if (kap) sezonSec(d.sezon);
  }

  return { ac: ac, guncelle: guncelle, planDegisti: planDegisti };
})();
