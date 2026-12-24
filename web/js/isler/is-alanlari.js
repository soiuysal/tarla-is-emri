// Is olusturma ve duzenleme formlarinin ortak parcalari: alt tur, girdi satirlari,
// makine fotograflari (docs/features/04-work-orders.md). Yalniz yoneticide.

var IsAlanlari = (function () {
  var DIGER = 'Diğer'; // is turu; sunucudaki adla ayni
  var URUNDEN = 'İlaçlama'; // alt turu secilen urunlerin kategorisidir (depoda urun eklenirken secilir)
  var ELLE = 'Diğer (elle yaz)';
  var EN_COK_GIRDI = 6;
  var EN_COK_ALT = 60;
  var ALT_TURLER = { 'Toprak işleme': ['Pulluk', 'Çizel', 'Diskaro', 'Kültivatör', 'Tırmık', 'Merdane'] };
  var AYNI = 'farklı, boşsa aynı kalır';

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function metinKutusu(etiket, deger, yer, sinif, ad) {
    return '<div class="td-izgara td-tek' + sinif + '"' + (ad ? ' data-f="' + ad + '"' : '') + '><label>' + etiket +
      '<input class="tc-girdi" data-f="alt" maxlength="' + EN_COK_ALT + '" value="' + esc(deger || '') + '" placeholder="' + yer + '"></label></div>';
  }

  // deger: null = duzenlenen islerde farkli.
  function altTurHtml(isTuru, deger) {
    if (isTuru === URUNDEN) return '';
    var liste = ALT_TURLER[isTuru];
    var yer = deger === null ? AYNI : '';
    if (isTuru === DIGER) return metinKutusu('Ne yapılacak?', deger, yer || 'örn. saha ziyareti', '', '');
    if (!liste) return metinKutusu('Alt tür (isteğe bağlı)', deger, yer || 'örn. 2. ilaçlama, herbisit', '', '');
    var elle = !!deger && liste.indexOf(deger) === -1;
    var secenekler = '<option value="">' + (deger === null ? AYNI : 'Seçilmedi') + '</option>' +
      liste.concat(ELLE).map(function (ad) {
        return '<option' + (ad === (elle ? ELLE : deger) ? ' selected' : '') + '>' + esc(ad) + '</option>';
      }).join('');
    return '<div class="td-izgara td-tek"><label>Alt tür (isteğe bağlı)<select class="tc-girdi" data-f="alt-secim">' + secenekler +
      '</select></label></div>' + metinKutusu('Alt türü yaz', elle ? deger : '', '', elle ? '' : ' gizli', 'alt-kutu');
  }

  function altBagla(kapsayici) {
    kapsayici.addEventListener('change', function (e) {
      if (e.target.getAttribute('data-f') !== 'alt-secim') return;
      kapsayici.querySelector('[data-f="alt-kutu"]').classList.toggle('gizli', e.target.value !== ELLE);
    });
  }

  // girdiler: [{ad}], urunler: [{ad, kategori}]. "Herbisit + Yaprak gübresi".
  function urundenAlt(girdiler, urunler) {
    var sonuc = [];
    girdiler.forEach(function (g) {
      var u = urunler.filter(function (x) { return x.ad === g.ad; })[0];
      if (u && u.kategori && sonuc.indexOf(u.kategori) === -1) sonuc.push(u.kategori);
    });
    return sonuc.join(' + ').slice(0, EN_COK_ALT);
  }

  // null: formda alt tur alani yok.
  function altOku(kapsayici) {
    if (!kapsayici.querySelector('[data-f="alt"]')) return null;
    var secim = kapsayici.querySelector('[data-f="alt-secim"]');
    if (secim && secim.value !== ELLE) return secim.value;
    return kapsayici.querySelector('[data-f="alt"]').value.trim();
  }

  function altTurEksik(isTuru, altTur) {
    return isTuru === DIGER && !String(altTur || '').trim();
  }

  // urunler: ad ya da {ad, birim}. mevcut: [{ad, doz, farkli}].
  function girdilerHtml(urunler, mevcut) {
    var acik = Math.max(1, Math.min(mevcut.length, EN_COK_GIRDI));
    var satirlar = '';
    for (var n = 1; n <= EN_COK_GIRDI; n++) {
      var g = mevcut[n - 1] || { ad: '', doz: '' };
      var liste = urunler.map(function (u) { return typeof u === 'string' ? { ad: u } : u; });
      // Pasif ama bu iste kayitli urun listede kalir.
      if (g.ad && !liste.some(function (u) { return u.ad === g.ad; })) liste.push({ ad: g.ad });
      var secenekler = '<option value="">Yok</option>' + liste.map(function (u) {
        var secili = u.ad === g.ad ? ' selected' : '';
        return u.birim ? '<option value="' + esc(u.ad) + '"' + secili + '>' + esc(u.ad) + ' (' + esc(u.birim) + ')</option>'
          : '<option' + secili + '>' + esc(u.ad) + '</option>';
      }).join('');
      satirlar += '<div class="td-izgara secim-girdi' + (n > acik ? ' gizli' : '') + '"><label>Girdi ' + n +
        '<select class="tc-girdi" data-girdi="' + n + '">' + secenekler + '</select></label>' +
        '<label>Doz / da<input type="number" inputmode="decimal" min="0" step="any" class="tc-girdi" data-doz="' + n + '" value="' + esc(g.doz) +
        '" placeholder="' + (g.farkli ? 'tarlaya göre' : 'hazır doz') + '"></label></div>';
    }
    return satirlar + '<button type="button" class="secim-girdi-ekle' + (acik >= EN_COK_GIRDI ? ' gizli' : '') +
      '" data-f="girdi-ekle">+ Girdi ekle</button>';
  }

  function girdiBagla(kapsayici) {
    var buton = kapsayici.querySelector('[data-f="girdi-ekle"]');
    if (!buton) return;
    buton.addEventListener('click', function () {
      var kapali = kapsayici.querySelectorAll('.secim-girdi.gizli');
      if (kapali.length) kapali[0].classList.remove('gizli');
      if (kapali.length <= 1) buton.classList.add('gizli');
    });
  }

  function girdiOku(kapsayici) {
    var sonuc = [];
    for (var n = 1; n <= EN_COK_GIRDI; n++) {
      var ad = kapsayici.querySelector('[data-girdi="' + n + '"]').value;
      if (ad) sonuc.push({ ad: ad, doz: kapsayici.querySelector('[data-doz="' + n + '"]').value });
    }
    return sonuc;
  }

  // Makine adlarinin yanina kucuk fotograf. Alinamazsa adlar oldugu gibi kalir.
  function fotolariKoy(kapsayici) {
    var kutular = kapsayici.querySelectorAll('input[data-planli]');
    if (!kutular.length) return;
    Api.get('makine_fotolari').then(function (y) {
      if (!y || !y.ok || !y.fotolar) return;
      Array.prototype.forEach.call(kutular, function (k) {
        var foto = y.fotolar[k.value];
        if (!foto) return;
        var resim = document.createElement('img');
        resim.className = 'secim-makine-foto';
        resim.src = foto;
        resim.alt = '';
        k.parentNode.insertBefore(resim, k.nextSibling);
      });
    }).catch(function () { /* fotografsiz de secilir */ });
  }

  return {
    DIGER: DIGER, URUNDEN: URUNDEN, urundenAlt: urundenAlt, EN_COK_GIRDI: EN_COK_GIRDI,
    altTurHtml: altTurHtml, altBagla: altBagla, altOku: altOku, altTurEksik: altTurEksik,
    girdilerHtml: girdilerHtml, girdiBagla: girdiBagla, girdiOku: girdiOku, fotolariKoy: fotolariKoy
  };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = IsAlanlari;
