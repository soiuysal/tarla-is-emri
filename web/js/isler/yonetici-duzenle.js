// Yonetici: bir ya da birden fazla is emrini duzenleme formu. Yalniz
// degistirilen alanlar gonderilir; boylece tek tek yapilmis degisiklikler
// toplu duzenlemede ezilmez. Yalniz yonetici modunda yuklenir.

var IsDuzenle = (function () {
  var HATALAR = {
    tarih_gecersiz: 'Başlangıç tarihini kontrol et.', bitis_gecersiz: 'Bitiş tarihi başlangıçtan önce olamaz.',
    metin_uzun: 'Alt tür ya da not çok uzun.', girdi_gecersiz: 'Girdi listede yok, sayfayı yenile.', doz_gecersiz: 'Doz sayı olmalı.', su_gecersiz: 'Su miktarı sayı olmalı.', makine_gecersiz: 'Makine listede yok, sayfayı yenile.',
    is_bulunamadi: 'İş bulunamadı, sayfayı yenile.', sunucu_yogun: 'Sunucu meşgul, tekrar dene.'
  };
  var secenekler = null;

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function form() { return document.getElementById('yonetici-form'); }
  function kapat() { form().classList.add('gizli'); form().innerHTML = ''; }

  // Tum islerde ayniysa deger, farkliysa null.
  function ortak(isler, al) {
    var ilk = al(isler[0]);
    return isler.every(function (i) { return al(i) === ilk; }) ? ilk : null;
  }

  function secenekleriGetir() {
    if (secenekler) return Promise.resolve(secenekler);
    return Api.get('is_secenekleri').then(function (y) {
      if (!y.ok) throw new Error(y.hata);
      secenekler = y;
      return y;
    });
  }

  // opts: { isler, adlar (tarla adlari), toast(metin, tur), bitti() }
  function ac(opts) {
    var isler = opts.isler;
    var tur = ortak(isler, function (i) { return i.is_turu; });
    form().innerHTML = '<div class="td-ust"><button type="button" class="td-geri" data-f="geri">← Geri</button>' +
      '<div class="td-baslik"><h2>' + (isler.length > 1 ? isler.length + ' işi düzenle' : 'İşi düzenle') + '</h2>' +
      '<div class="td-alt">' + esc(tur || 'Farklı iş türleri') + '</div></div></div>' +
      '<div class="td-govde"><section class="td-kart"><div data-f="govde" class="td-bos">Yükleniyor…</div></section>' +
      '<section class="td-kart"><div class="td-alt">' + opts.adlar.map(esc).join(' · ') + '</div></section></div>';
    form().classList.remove('gizli');
    form().scrollTop = 0;
    form().querySelector('[data-f="geri"]').addEventListener('click', kapat);
    secenekleriGetir().then(function (s) { alanlar(opts, s); }).catch(function () {
      var g = form().querySelector('[data-f="govde"]');
      if (g) g.textContent = 'Listeler alınamadı, internetini kontrol et.';
    });
  }

  function alanlar(opts, secenek) {
    var govde = form().querySelector('[data-f="govde"]');
    if (!govde) return;
    var isler = opts.isler;
    var coklu = isler.length > 1;
    var bas = ortak(isler, function (i) { return i.planlanan_tarih || ''; });
    var bit = ortak(isler, function (i) { return i.bitis_tarihi || ''; });
    var altTur = ortak(isler, function (i) { return String(i.alt_tur || ''); });
    var not = ortak(isler, function (i) { return String(i.plan_notu || ''); });
    var adlar = ortak(isler, function (i) { return JSON.stringify((i.girdiler || []).map(function (g) { return g.ad; })); });
    var ortakGirdiler = adlar === null ? [] : JSON.parse(adlar).map(function (ad, n) {
      var doz = ortak(isler, function (i) { return i.girdiler[n].doz; });
      return { ad: ad, doz: doz === null ? '' : String(doz), farkli: doz === null };
    });
    var planli = ortak(isler, function (i) { return JSON.stringify((i.planli_makineler || []).slice().sort()); });
    var makineKutulari = MakineSecim.planKutulari(secenek.makineler, planli === null ? [] : JSON.parse(planli));
    var AYNI = 'farklı, boşsa aynı kalır';
    // Dekara su yalniz hepsi ilaclama ise sorulur.
    var suGoster = isler.every(function (i) { return i.is_turu === 'İlaçlama'; });
    var su = ortak(isler, function (i) { return i.su_lt_da === '' || i.su_lt_da == null ? '' : String(i.su_lt_da).replace('.', ','); });

    function metinAlani(ad, etiket, deger, uzunluk) {
      return '<div class="td-izgara td-tek"><label>' + etiket + '<input class="tc-girdi" data-f="' + ad + '" maxlength="' + uzunluk + '" value="' +
        esc(deger || '') + '"' + (deger === null ? ' placeholder="' + AYNI + '"' : '') + '></label></div>';
    }
    function girdiSatiri(n) {
      var g = ortakGirdiler[n - 1] || { ad: '', doz: '' };
      var liste = secenek.girdiler.map(function (x) { return x.ad; });
      if (g.ad && liste.indexOf(g.ad) === -1) liste.push(g.ad); // pasif ama bu iste kayitli
      return '<div class="td-izgara secim-girdi"><label>Girdi ' + n + '<select class="tc-girdi" data-girdi="' + n + '"><option value="">Yok</option>' +
        liste.map(function (ad) { return '<option' + (ad === g.ad ? ' selected' : '') + '>' + esc(ad) + '</option>'; }).join('') + '</select></label>' +
        '<label>Doz / da<input type="number" inputmode="decimal" min="0" step="any" class="tc-girdi" data-doz="' + n + '" value="' + esc(g.doz) + '"' +
        (g.farkli ? ' placeholder="tarlaya göre"' : '') + '></label></div>';
    }
    var turBilgi = secenek.is_turleri.filter(function (t) { return t.is_turu === isler[0].is_turu; })[0];
    var girdiGoster = isler.some(function (i) { return (i.girdiler || []).length; }) || !turBilgi || turBilgi.girdi_gerekir;

    govde.classList.remove('td-bos');
    govde.innerHTML = (coklu ? '<p class="td-alt">Yalnız değiştirdiğin alanlar güncellenir.</p>' : '') +
      '<div class="td-izgara"><label>Başlangıç<input type="date" class="tc-girdi" data-f="bas" value="' + esc(bas || '') + '"></label>' +
      '<label>Bitiş (isteğe bağlı)<input type="date" class="tc-girdi" data-f="bit" value="' + esc(bit || '') + '"></label></div>' +
      (bas === null || bit === null ? '<p class="td-alt">Tarihler tarlalarda farklı. Boş bıraktığın tarih aynı kalır.</p>' : '') +
      metinAlani('alt', 'Alt tür', altTur, 60) +
      (!girdiGoster ? '' : (adlar === null
        ? '<p class="td-alt">Tarlaların girdileri farklı.</p><button type="button" class="td-sil td-sil-genis td-notr" data-f="girdi-ac">Hepsine yeni girdi yaz</button>'
        : '') + '<div data-f="girdiler"' + (adlar === null ? ' class="gizli"' : '') + '>' + [1, 2, 3].map(girdiSatiri).join('') +
        '<p class="td-alt">Doz boşsa işin mevcut dozu kalır; yeni eklenen girdide tarlanın hazır dozu yazılır.</p></div>') +
      (suGoster ? '<div class="td-izgara td-tek"><label>Su (lt/da)<input type="text" inputmode="decimal" class="tc-girdi" data-f="su" value="' +
        esc(su || '') + '"' + (su === null ? ' placeholder="' + AYNI + '"' : ' placeholder="örn. 20"') + '></label></div>' : '') +
      metinAlani('not', 'Not (şoför görür)', not, 500) +
      (makineKutulari && planli === null ? '<p class="td-alt">Makineler işlerde farklı. İşaretlemezsen aynı kalır.</p>' : '') + makineKutulari +
      '<button type="button" class="tc-birincil" data-f="kaydet">Değişiklikleri kaydet</button>';

    function girdiler() {
      var sonuc = [];
      [1, 2, 3].forEach(function (n) {
        var ad = govde.querySelector('[data-girdi="' + n + '"]').value;
        if (ad) sonuc.push({ ad: ad, doz: govde.querySelector('[data-doz="' + n + '"]').value });
      });
      return sonuc;
    }
    var ilkMakineler = JSON.stringify(MakineSecim.planliOku(govde));
    var kutu = govde.querySelector('[data-f="girdiler"]');
    var ilkGirdiler = kutu ? JSON.stringify(girdiler()) : '';
    var girdiAc = govde.querySelector('[data-f="girdi-ac"]');
    if (girdiAc) girdiAc.addEventListener('click', function () { kutu.classList.remove('gizli'); girdiAc.remove(); });

    var buton = govde.querySelector('[data-f="kaydet"]');
    buton.addEventListener('click', function () {
      function deger(ad) { return govde.querySelector('[data-f="' + ad + '"]').value.trim(); }
      var d = {};
      // Farkli (null) alan bos birakildiysa dokunulmaz.
      function degistiyse(anahtar, yeni, eski) {
        if (eski === null ? yeni !== '' : yeni !== eski) d[anahtar] = yeni;
      }
      if (deger('bas') === '' && bas) { opts.toast('Başlangıç tarihi boş olamaz.', 'hata'); return; }
      if (deger('bas') && deger('bit') && deger('bit') < deger('bas')) { opts.toast(HATALAR.bitis_gecersiz, 'hata'); return; }
      degistiyse('planlanan_tarih', deger('bas'), bas);
      degistiyse('bitis_tarihi', deger('bit'), bit);
      degistiyse('alt_tur', deger('alt'), altTur);
      degistiyse('plan_notu', deger('not'), not);
      if (suGoster) {
        if (deger('su') && deger('su') !== su && !/^\d+([.,]\d+)?$/.test(deger('su'))) { opts.toast(HATALAR.su_gecersiz, 'hata'); return; }
        degistiyse('su_lt_da', deger('su'), su);
      }
      if (kutu && !kutu.classList.contains('gizli') && JSON.stringify(girdiler()) !== ilkGirdiler) d.girdiler = girdiler();
      if (JSON.stringify(MakineSecim.planliOku(govde)) !== ilkMakineler) d.planli_makineler = MakineSecim.planliOku(govde);
      if (!Object.keys(d).length) { opts.toast('Değişiklik yok.', 'bilgi'); return; }
      if (coklu) Arayuz.onayAc(isler.length + ' iş güncellensin mi?', gonder);
      else gonder();

      function gonder() {
        d.is_idler = isler.map(function (i) { return i.is_id; });
        d.istemci_islem_id = 'guncelle-' + Date.now() + '-' + Math.random().toString(36).slice(2);
        buton.disabled = true;
        Api.post('is_guncelle', d).then(function (y) {
          if (!y.ok) {
            buton.disabled = false;
            opts.toast(HATALAR[y.hata] || 'Kaydedilemedi. İnternetini kontrol edip tekrar dene.', 'hata');
            return;
          }
          kapat();
          opts.toast(y.adet + ' iş güncellendi' + (y.atlanan ? ' · ' + y.atlanan + ' başlamış iş değişmedi' : '') + '.', 'bilgi');
          opts.bitti();
        }).catch(function () {
          buton.disabled = false;
          opts.toast('Bağlantı yok, değişiklik kaydedilmedi.', 'hata');
        });
      }
    });
  }

  return { ac: ac, kapat: kapat };
})();
