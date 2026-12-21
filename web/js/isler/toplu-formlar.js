// Secilen tarlalara toplu urun plani ve toplu is emri formlari. Haritadaki Sec
// kipi ve Tarlalarim ekrani ayni formlari kullanir. Yalniz yoneticide.
//
// o = { secili, geriYazisi, sezon, planYukle(yil), toast, mahsulDegisti(idler),
//       isOlusturuldu(), bitti({sezon?}) }

var TopluFormlar = (function () {
  var HATALAR = {
    tarih_gecersiz: 'Tarihi kontrol et.', bitis_gecersiz: 'Bitiş tarihi başlangıçtan önce olamaz.', is_turu_gecersiz: 'İş türü seç.', metin_uzun: 'Alt tür ya da not çok uzun.',
    girdi_gecersiz: 'Girdi listede yok, sayfayı yenile.', doz_gecersiz: 'Doz sayı olmalı.', makine_gecersiz: 'Makine listede yok, sayfayı yenile.', su_gecersiz: 'Su miktarı sayı olmalı.', tarla_gerekli: 'Tarla seç.',
    tarla_fazla: 'Tek seferde en çok 200 tarla.', tarla_bulunamadi: 'Seçilen tarlalardan biri bulunamadı, sayfayı yenile.',
    sunucu_yogun: 'Sunucu meşgul, tekrar dene.'
  };
  var SU_IS_TURU = 'İlaçlama'; // sunucudaki SU_IS_TURU ile ayni
  var DOZ_KOLONU = { 'Buğday': 'doz_bugday', 'Ayçiçeği': 'doz_aycicegi', 'Kanola': 'doz_kanola' };

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function sayi(n) { return (Math.round((Number(n) || 0) * 10) / 10).toLocaleString('tr-TR'); }
  function bugunStr() {
    return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Istanbul' }).format(new Date());
  }
  function buSezon() { return Arayuz.sezonYili(bugunStr()); }
  function islemId() {
    return window.crypto && window.crypto.randomUUID ? window.crypto.randomUUID() : 'x' + Date.now() + Math.random();
  }
  function formKutusu() { return document.getElementById('yonetici-form'); }
  var secenekBellek = null;

  // Gecmis sezondan acildiysa ardindaki sezon; bu sezondan gelecek sezon.
  function varsayilanYil(sezon, bu) {
    if (sezon < bu) return sezon + 1;
    return sezon > bu ? sezon : bu + 1;
  }

  // Gecmisten acilinca varsayilan yil bu sezondan once olabilir; listede o da olur.
  function yilSecenekleri(secilen, bu) {
    var yillar = [];
    for (var y = Math.min(secilen, bu); y <= bu + 3; y++) yillar.push(y);
    return yillar;
  }

  function yilEtiketi(y, bu) {
    var sezon = (y - 1) + '–' + String(y).slice(-2);
    return sezon + (y === bu ? ' · bu sezon' : y > bu ? ' · plan' : '');
  }

  // isler null: liste alinamadi.
  function onayMetni(isTuru, secili, isler) {
    var soru = secili.length + ' tarlaya "' + isTuru + '" iş emri açılsın mı?';
    if (!isler) return soru + ' Açık işler kontrol edilemedi.';
    var varOlan = TarlaListeYardimci.acikIsler(isler, secili.map(function (t) { return t.tarla_id; }), isTuru);
    if (!varOlan.length) return soru;
    var adlar = secili.filter(function (t) { return varOlan.indexOf(t.tarla_id) > -1; }).map(function (t) { return t.ad; });
    return varOlan.length + ' tarlada açık "' + isTuru + '" işi zaten var (' + adlar.slice(0, 5).join(', ') +
      (adlar.length > 5 ? '…' : '') + '). Yine de ' + secili.length + ' tarlaya iş açılsın mı?';
  }

  // Tek tek adlar degil, yalniz toplam (Iso, 2026-12-20).
  function secimOzetiHtml(secili) {
    var toplam = secili.reduce(function (s, t) { return s + (Number(t.alan_da) || 0); }, 0);
    return '<section class="td-kart"><h3>Seçilen tarlalar</h3><div>' + secili.length + ' tarla · ' + sayi(toplam) + ' da</div></section>';
  }

  function formAc(o, baslik, govde) {
    var form = formKutusu();
    var secili = o.secili;
    form.innerHTML = '<div class="td-ust"><button type="button" class="td-geri" data-f="geri">← ' + o.geriYazisi + '</button>' +
      '<div class="td-baslik"><h2>' + baslik + '</h2></div></div>' +
      '<div class="td-govde"><section class="td-kart">' + govde + '</section>' + secimOzetiHtml(secili) + '</div>';
    form.classList.remove('gizli');
    form.scrollTop = 0;
    form.querySelector('[data-f="geri"]').addEventListener('click', formKapat);
    return secili;
  }

  function formKapat() {
    var form = formKutusu();
    form.classList.add('gizli');
    form.innerHTML = '';
  }

  function planAc(o) {
    var form = formKutusu();
    var bu = buSezon();
    var secilenYil = varsayilanYil(o.sezon, bu);
    var secili = formAc(o, 'Ürün planla',
      '<div class="td-izgara"><label>Yıl<select class="tc-girdi" data-f="yil">' + yilSecenekleri(secilenYil, bu).map(function (y) {
          return '<option value="' + y + '"' + (y === secilenYil ? ' selected' : '') + '>' + yilEtiketi(y, bu) + '</option>';
        }).join('') + '</select></label>' +
      '<label>Sıra<select class="tc-girdi" data-f="sira"><option value="1">1. ürün</option><option value="2">2. ürün (art arda)</option><option value="3">3. ürün</option></select></label></div>' +
      '<div class="td-izgara"><label>Ürün' + mahsulSeciciHtml('plan', '') + '</label>' +
      '<label>Ekim tarihi<input type="date" class="tc-girdi" data-f="ekim"></label></div>' +
      '<div class="td-alt" data-f="bilgi"></div>' +
      '<button type="button" class="tc-birincil" data-f="kaydet">Planı kaydet</button>');
    mahsulSeciciBagla(form, 'plan');
    var yilSecici = form.querySelector('[data-f="yil"]');
    var siraSecici = form.querySelector('[data-f="sira"]');
    var ekimGirdi = form.querySelector('[data-f="ekim"]');
    function tarihiAyarla() {
      var buYil = Number(yilSecici.value) === bu;
      ekimGirdi.value = buYil ? bugunStr() : '';
      form.querySelector('[data-f="bilgi"]').textContent = buYil
        ? 'Harita ekim tarihinde bu ürüne geçer.' : 'Tarih boşsa plan olarak kalır.';
    }
    yilSecici.addEventListener('change', tarihiAyarla);
    tarihiAyarla();

    var buton = form.querySelector('[data-f="kaydet"]');
    buton.addEventListener('click', function () {
      var yil = Number(yilSecici.value);
      var sira = Number(siraSecici.value);
      var mahsul = mahsulSeciciDeger(form, 'plan');
      if (!mahsul) { o.toast('Ürün seç.', 'hata'); return; }
      var ekim = Arayuz.ekimTarihiKontrol(yil, ekimGirdi.value, bugunStr());
      if (!ekim.ok) { o.toast(ekim.hata, 'hata'); return; }
      buton.disabled = true;
      o.planYukle(yil).then(function (plan) {
        function mevcut(t) { return (plan[t.tarla_id] || {})[sira] || ''; }
        var yazilacak = secili.filter(function (t) { return mevcut(t) !== mahsul; });
        var dolu = yazilacak.filter(mevcut).length;
        var onay = !dolu ? Promise.resolve(true) : new Promise(function (coz) {
          Arayuz.onayAc(dolu + ' tarlada ' + yil + ' ' + sira + '. ürün olarak başka bir plan var. Üzerine yazılsın mı?',
            function () { coz(true); }, function () { coz(false); });
        });
        return onay.then(function (devam) {
          if (!devam) { buton.disabled = false; return null; }
          var yaz = yazilacak.length ? TarlaVeri.planKaydet(yazilacak, yil, sira, mahsul, ekim.tarih) : Promise.resolve();
          return yaz.then(function () {
            if (yazilacak.length) o.mahsulDegisti(yazilacak.map(function (t) { return t.tarla_id; }));
            yazilacak.forEach(function (t) {
              if (!plan[t.tarla_id]) plan[t.tarla_id] = {};
              plan[t.tarla_id][sira] = mahsul;
            });
            formKapat();
            o.bitti({ sezon: yil });
            o.toast(secili.length + ' tarla için ' + yil + ' ' + sira + '. ürün: ' + mahsul, 'bilgi');
          });
        });
      }).catch(function (err) {
        buton.disabled = false;
        o.toast(err.giris ? 'Önce veritabanı girişi yap (finans sayfası).' : 'Kaydedilemedi: ' + err.message, 'hata');
      });
    });
  }

  function secenekleriGetir() {
    if (secenekBellek) return Promise.resolve(secenekBellek);
    return Api.get('is_secenekleri').then(function (y) {
      if (!y.ok) throw new Error(y.hata);
      secenekBellek = y;
      return y;
    });
  }

  function isAc(o) {
    var form = formKutusu();
    formAc(o, 'İş oluştur', '<div data-f="govde" class="td-bos">Listeler yükleniyor…</div>');
    // Acik is uyarisi icin; alinamazsa form yine acilir, onayda belirtilir.
    var isler = Api.get('durum', { tumu: '1' }).then(function (y) { return y.ok ? y.is_emirleri : null; })
      .catch(function () { return null; });
    secenekleriGetir().then(function (s) { faaliyetAlanlari(o, s, isler); }).catch(function () {
      var g = form.querySelector('[data-f="govde"]');
      if (g) g.textContent = 'Listeler alınamadı, internetini kontrol et.';
    });
  }

  function faaliyetAlanlari(o, secenekler, islerSozu) {
    var form = formKutusu();
    var govde = form.querySelector('[data-f="govde"]');
    if (!govde) return;
    var secili = o.secili;
    var id = islemId(); // ayni form tekrar gonderilirse ikinci kez is acilmaz
    var girdiSecenek = '<option value="">Yok</option>' + secenekler.girdiler.map(function (g) {
      return '<option value="' + esc(g.ad) + '">' + esc(g.ad) + ' (' + esc(g.birim) + ')</option>';
    }).join('');

    govde.classList.remove('td-bos');
    govde.innerHTML = '<div class="td-izgara">' +
      '<label>Başlangıç<input type="date" class="tc-girdi" data-f="tarih" value="' + bugunStr() + '"></label>' +
      '<label>Bitiş (isteğe bağlı)<input type="date" class="tc-girdi" data-f="bitis" min="' + bugunStr() + '"></label></div>' +
      '<div class="td-izgara td-tek"><label>İş türü<select class="tc-girdi" data-f="tur"><option value="">Seç…</option>' + secenekler.is_turleri.map(function (t) {
        return '<option>' + esc(t.is_turu) + '</option>';
      }).join('') + '</select></label></div>' +
      '<div class="td-izgara td-tek"><label>Alt tür (isteğe bağlı)<input class="tc-girdi" data-f="alt" maxlength="60" placeholder="örn. 2. ilaçlama, pulluk"></label></div>' +
      '<div data-f="girdiler">' + [1, 2, 3].map(function (n) {
        return '<div class="td-izgara secim-girdi"><label>Girdi ' + n + '<select class="tc-girdi" data-girdi="' + n + '">' + girdiSecenek + '</select></label>' +
          '<label>Doz / da<input type="number" inputmode="decimal" min="0" step="any" class="tc-girdi" data-doz="' + n + '" placeholder="hazır doz"></label></div>';
      }).join('') + '</div>' +
      '<div class="td-izgara td-tek gizli" data-f="su-kutu"><label>Su (lt/da)<input type="text" inputmode="decimal" class="tc-girdi" data-f="su" placeholder="örn. 20"></label></div>' +
      '<div class="td-izgara td-tek"><label>Not (şoför görür)<input class="tc-girdi" data-f="not" maxlength="500"></label></div>' +
      MakineSecim.planKutulari(secenekler.makineler, []) +
      '<div class="secim-onizleme" data-f="onizleme"></div>' +
      '<button type="button" class="tc-birincil" data-f="olustur">' + secili.length + ' iş emri oluştur</button>';

    function girdiler() {
      if (govde.querySelector('[data-f="girdiler"]').classList.contains('gizli')) return [];
      var sonuc = [];
      [1, 2, 3].forEach(function (n) {
        var ad = govde.querySelector('[data-girdi="' + n + '"]').value;
        if (ad) sonuc.push({ ad: ad, doz: govde.querySelector('[data-doz="' + n + '"]').value });
      });
      return sonuc;
    }

    // Girdi basina toplam miktar; hazir dozu olmayan tarlalar ayrica sayilir.
    function onizle() {
      var satirlar = girdiler().map(function (g) {
        var bilgi = secenekler.girdiler.filter(function (x) { return x.ad === g.ad; })[0];
        var toplam = 0;
        var dozsuz = 0;
        secili.forEach(function (t) {
          var doz = g.doz !== '' ? g.doz : (DOZ_KOLONU[t.mahsul] ? bilgi[DOZ_KOLONU[t.mahsul]] : '');
          if (doz === '' || doz === null || doz === undefined) dozsuz++;
          else toplam += Number(doz) * (Number(t.alan_da) || 0);
        });
        return '<div><strong>' + esc(g.ad) + ':</strong> toplam ' + sayi(toplam) + ' ' + esc(bilgi.birim) +
          (dozsuz ? ' · ' + dozsuz + ' tarlada hazır doz yok' : '') + '</div>';
      });
      var tarih = govde.querySelector('[data-f="tarih"]').value;
      if (tarih > bugunStr()) satirlar.push('<div class="td-alt">Şoförler bu işleri başlangıç gününden itibaren görecek.</div>');
      govde.querySelector('[data-f="onizleme"]').innerHTML = satirlar.join('');
    }

    govde.querySelector('[data-f="tarih"]').addEventListener('change', function (e) {
      govde.querySelector('[data-f="bitis"]').min = e.target.value;
    });
    govde.addEventListener('input', onizle);
    govde.addEventListener('change', onizle);
    govde.querySelector('[data-f="tur"]').addEventListener('change', function (e) {
      var tur = secenekler.is_turleri.filter(function (t) { return t.is_turu === e.target.value; })[0];
      govde.querySelector('[data-f="girdiler"]').classList.toggle('gizli', !!tur && !tur.girdi_gerekir);
      // Dekara su yalniz ilaclamada sorulur.
      govde.querySelector('[data-f="su-kutu"]').classList.toggle('gizli', e.target.value !== SU_IS_TURU);
      onizle();
    });
    onizle();

    var buton = govde.querySelector('[data-f="olustur"]');
    buton.addEventListener('click', function () {
      var istek = {
        tarla_idler: secili.map(function (t) { return t.tarla_id; }),
        planlanan_tarih: govde.querySelector('[data-f="tarih"]').value,
        bitis_tarihi: govde.querySelector('[data-f="bitis"]').value,
        is_turu: govde.querySelector('[data-f="tur"]').value,
        alt_tur: govde.querySelector('[data-f="alt"]').value.trim(),
        girdiler: girdiler(),
        plan_notu: govde.querySelector('[data-f="not"]').value.trim(),
        planli_makineler: MakineSecim.planliOku(govde),
        istemci_islem_id: id
      };
      var su = govde.querySelector('[data-f="su"]').value.trim();
      if (istek.is_turu === SU_IS_TURU && su) {
        if (!/^\d+([.,]\d+)?$/.test(su)) { o.toast(HATALAR.su_gecersiz, 'hata'); return; }
        istek.su_lt_da = su;
      }
      if (!istek.is_turu) { o.toast('İş türü seç.', 'hata'); return; }
      if (!istek.planlanan_tarih) { o.toast('Başlangıç tarihi seç.', 'hata'); return; }
      if (istek.bitis_tarihi && istek.bitis_tarihi < istek.planlanan_tarih) { o.toast(HATALAR.bitis_gecersiz, 'hata'); return; }
      buton.disabled = true;
      islerSozu.then(function (isler) {
      buton.disabled = false;
      Arayuz.onayAc(onayMetni(istek.is_turu, secili, isler), function () {
        buton.disabled = true;
        Api.post('is_olustur', istek).then(function (y) {
          if (!y.ok) {
            buton.disabled = false;
            o.toast(HATALAR[y.hata] || 'Oluşturulamadı. İnternetini kontrol edip tekrar dene.', 'hata');
            return;
          }
          formKapat();
          o.bitti({});
          o.toast(secili.length + ' iş emri oluşturuldu.', 'bilgi');
          o.isOlusturuldu();
        }).catch(function () {
          buton.disabled = false;
          o.toast('Bağlantı yok. Tekrar basabilirsin, iş iki kez açılmaz.', 'hata');
        });
      });
      });
    });
  }

  return { planAc: planAc, isAc: isAc, secimOzetiHtml: secimOzetiHtml, varsayilanYil: varsayilanYil, yilSecenekleri: yilSecenekleri, yilEtiketi: yilEtiketi, onayMetni: onayMetni };
})();
