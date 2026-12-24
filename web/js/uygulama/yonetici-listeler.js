// Yoneticinin "Ayarlar ve listeler" ekrani (docs/features/06-manager-app.md): eskiden Sheet'te elle
// duzenlenen is turleri, is hizlari ve ayarlar. Yalniz kayit veritabanindayken menude gorunur;
// gerektiginde yuklenir, sofor paketinde yoktur.

var YoneticiListeler = (function () {
  var HATALAR = {
    ad_gerekli: 'Adı yaz.', ad_mevcut: 'Bu adda bir iş türü zaten var.', metin_uzun: 'Yazdığın metin çok uzun, kısalt.',
    is_turu_kullanimda: 'Bu iş türüyle açılmış işler var, silinemez.', is_turu_gecersiz: 'İş türünü listeden seç.',
    hiz_bulunamadi: 'Bu kayıt zaten silinmiş, ekranı yeniden aç.', deger_gecersiz: 'Yazdığın değer geçerli değil.',
    tarla_bulunamadi: 'Tarla bulunamadı, ekranı yeniden aç.', sunucu_yogun: 'Sunucu meşgul, biraz sonra tekrar dene.'
  };
  // [anahtar, etiket, tur, deger yokken]. onay: Evet / Hayir.
  var AYARLAR = [
    ['yonetici_eposta', 'Rapor ve uyarıların gideceği e-posta', 'email', ''],
    ['gun_sonu_raporu', 'Gün sonu raporu gönderilsin', 'onay', 'Evet'],
    ['eposta_bildirimi', 'Bakım uyarısı e-postayla gelsin', 'onay', 'Hayır'],
    ['yakin_esik_saat', 'Bakıma kaç saat kala uyarılsın (boşsa 30)', 'sayi', ''],
    ['yakin_esik_gun', 'Bakıma kaç gün kala uyarılsın (boşsa 14)', 'sayi', ''],
    ['yakin_esik_dekar', 'Bakıma kaç dekar kala uyarılsın (boşsa 50)', 'sayi', ''],
    ['belge_hatirlatma_gun', 'Muayene ve sigortaya kaç gün kala uyarılsın (boşsa 30)', 'sayi', ''],
    ['saat_sor_saat', 'Şoföre traktör saati kaç çalışma saatinde bir sorulsun (boşsa 50)', 'sayi', ''],
    ['saat_sor_gun', 'Şoföre traktör saati en geç kaç günde bir sorulsun (boşsa 60)', 'sayi', ''],
    ['yakin_sor_saat', 'Bakıma kaç saat kala traktör saati sorulsun (boşsa 20)', 'sayi', ''],
    ['yakin_sor_gun', 'Bakım yakınken saat en erken kaç günde bir sorulsun (boşsa 7)', 'sayi', ''],
    ['yenileme_saniye', 'Ekranlar kaç saniyede bir yenilensin (10 ile 600 arası)', 'sayi', '20']
  ];

  function yeni(etiket, sinif, metin) {
    var o = document.createElement(etiket);
    if (sinif) o.className = sinif;
    if (metin) o.textContent = metin;
    return o;
  }

  function dugme(kap, sinif, metin, tiklaninca) {
    var b = yeni('button', 'buton ' + sinif, metin);
    b.type = 'button';
    b.addEventListener('click', tiklaninca);
    kap.appendChild(b);
    return b;
  }

  function metinAlani(kap, etiket, deger, enCok) {
    var l = yeni('label', 'ayar-etiket', etiket);
    var a = yeni('input', 'ayar-girdi');
    a.type = 'text';
    a.maxLength = enCok;
    a.autocomplete = 'off';
    a.value = deger;
    l.appendChild(a);
    kap.appendChild(l);
    return a;
  }

  function onayAlani(kap, etiket, secili) {
    var l = yeni('label', 'ayar-onay');
    var a = yeni('input');
    a.type = 'checkbox';
    a.checked = secili;
    l.appendChild(a);
    l.appendChild(yeni('span', '', etiket));
    kap.appendChild(l);
    return a;
  }

  // Istek surerken dugme kilitli; olmazsa ne yapilacagi mesaja yazilir ve dugme acilir.
  function gonder(eylem, params, buton, mesaj, bitince) {
    buton.disabled = true;
    mesaj.textContent = 'Kaydediliyor…';
    return Api.post(eylem, Object.assign({ istemci_islem_id: Kuyruk.uuid() }, params)).then(function (y) {
      buton.disabled = false;
      mesaj.textContent = y.ok ? '' : HATALAR[y.hata] || 'Kaydedilemedi, tekrar dene.';
      if (y.ok) bitince();
      return y;
    }, function () {
      buton.disabled = false;
      mesaj.textContent = 'Kaydedilemedi. İnternet bağlantını kontrol et.';
    });
  }

  function satir(kap, baslik, alt) {
    var s = yeni('div', 'ayar-satir');
    var m = yeni('div', 'ayar-satir-metin');
    m.appendChild(yeni('strong', '', baslik));
    if (alt) m.appendChild(yeni('p', 'ayar-not', alt));
    s.appendChild(m);
    kap.appendChild(s);
    return s;
  }

  function ac(kap) {
    // Her bolumun kendi mesaji ve formu var; kayittan sonra liste yeniden okunur.
    function bolum(baslik, aciklama) {
      var b = yeni('section', 'ayar-bolum');
      b.appendChild(yeni('h3', '', baslik));
      if (aciklama) b.appendChild(yeni('p', 'ayar-not', aciklama));
      kap.appendChild(b);
      return { el: b, liste: b.appendChild(yeni('div', 'ayar-liste')), form: b.appendChild(yeni('div', 'ayar-liste')), mesaj: b.appendChild(yeni('p', 'ayar-mesaj')) };
    }

    // alanlar(form) -> istek parametrelerini ureten fonksiyon.
    function formAc(b, eylem, alanlar) {
      b.form.innerHTML = '';
      b.mesaj.textContent = '';
      var topla = alanlar(b.form);
      var kaydet = dugme(b.form, 'buton-birincil', 'Kaydet', function () { gonder(eylem, topla(), kaydet, b.mesaj, yukle); });
      dugme(b.form, 'buton-ikincil', 'Vazgeç', function () { b.form.innerHTML = ''; b.mesaj.textContent = ''; });
      b.form.scrollIntoView({ block: 'nearest' });
    }

    function silDugmesi(b, s, soru, eylem, params) {
      var d = dugme(s, 'buton-tehlike', 'Sil', function () {
        Arayuz.onayAc(soru, function () { gonder(eylem, params, d, b.mesaj, yukle); });
      });
    }

    function turleriCiz(y) {
      var b = bolum('İş türleri', 'İş açarken seçilen işler.');
      function form(t) {
        formAc(b, 'is_turu_kaydet', function (f) {
          var ad = metinAlani(f, 'Ad', t ? t.is_turu : '', 40);
          ad.readOnly = !!t;
          var kisa = metinAlani(f, 'Kısaltma (en fazla 6 harf)', t ? t.kisaltma : '', 6);
          var girdi = onayAlani(f, 'Bu işte ürün seçilir', !t || t.girdi_gerekir === 'Evet');
          return function () { return { is_turu: ad.value.trim(), kisaltma: kisa.value.trim(), girdi_gerekir: girdi.checked ? 'Evet' : 'Hayır' }; };
        });
      }
      y.is_turleri.forEach(function (t) {
        var s = satir(b.liste, t.is_turu, [t.kisaltma, t.girdi_gerekir === 'Evet' ? 'ürün seçilir' : 'ürün seçilmez'].filter(Boolean).join(' · '));
        dugme(s, 'buton-ikincil', 'Düzenle', function () { form(t); });
        if (!t.kullanimda) silDugmesi(b, s, t.is_turu + ' iş türü silinsin mi? Bu türe ait iş hızları da silinir.', 'is_turu_kaydet', { is_turu: t.is_turu, sil: true });
      });
      dugme(b.liste, 'buton-ikincil', '+ Yeni iş türü', function () { form(null); });
    }

    function hizlariCiz(y) {
      var b = bolum('İş hızları', 'Makine saatini iş alanından tahmin etmek için kullanılır.');
      function form(h) {
        formAc(b, 'is_hizi_kaydet', function (f) {
          var l = yeni('label', 'ayar-etiket', 'İş türü');
          var tur = yeni('select', 'ayar-girdi');
          y.is_turleri.forEach(function (t) {
            var o = yeni('option', '', t.is_turu);
            o.value = t.is_turu;
            tur.appendChild(o);
          });
          tur.value = h ? h.is_turu : (y.is_turleri[0] || {}).is_turu || '';
          tur.disabled = !!h;
          l.appendChild(tur);
          f.appendChild(l);
          var alt = metinAlani(f, 'Alt tür (yoksa boş bırak)', h ? h.alt_tur : '', 60);
          alt.readOnly = !!h;
          var hiz = metinAlani(f, 'Saatte kaç dekar', h ? String(h.dekar_saat).replace('.', ',') : '', 8);
          hiz.inputMode = 'decimal';
          return function () { return { is_turu: tur.value, alt_tur: alt.value.trim(), dekar_saat: hiz.value.trim() }; };
        });
      }
      y.is_hizlari.forEach(function (h) {
        var ad = h.is_turu + (h.alt_tur ? ' / ' + h.alt_tur : '');
        var s = satir(b.liste, ad, Arayuz.sayiStr(h.dekar_saat) + ' dekar/saat');
        dugme(s, 'buton-ikincil', 'Düzenle', function () { form(h); });
        silDugmesi(b, s, ad + ' hızı silinsin mi? Bu işlerde makine saati tahmini değişir.', 'is_hizi_kaydet', { is_turu: h.is_turu, alt_tur: h.alt_tur, sil: true });
      });
      dugme(b.liste, 'buton-ikincil', '+ Yeni hız', function () { form(null); });
    }

    function ayarlariCiz(y) {
      var b = bolum('Bildirimler ve hatırlatmalar');
      var alanlar = AYARLAR.map(function (a) {
        var kayitli = y.ayarlar[a[0]] === undefined || y.ayarlar[a[0]] === null || y.ayarlar[a[0]] === '' ? a[3] : String(y.ayarlar[a[0]]);
        var el = a[2] === 'onay' ? onayAlani(b.form, a[1], kayitli === 'Evet') : metinAlani(b.form, a[1], kayitli, a[2] === 'sayi' ? 4 : 120);
        if (a[2] === 'sayi') el.inputMode = 'numeric';
        if (a[2] === 'email') el.type = 'email';
        return { anahtar: a[0], etiket: a[1], kayitli: kayitli, deger: function () { return a[2] === 'onay' ? (el.checked ? 'Evet' : 'Hayır') : el.value.trim(); } };
      });
      // Yalniz degisenler, sirayla; biri kabul edilmezse orada durur ve hangisi oldugunu yazar.
      var kaydet = dugme(b.form, 'buton-birincil', 'Ayarları kaydet', function () {
        var degisen = alanlar.filter(function (a) { return a.deger() !== a.kayitli; });
        if (!degisen.length) { b.mesaj.textContent = 'Değişiklik yok.'; return; }
        (function sonraki(i) {
          if (i === degisen.length) { b.mesaj.textContent = 'Ayarlar kaydedildi.'; return; }
          var a = degisen[i], deger = a.deger();
          gonder('ayar_kaydet', { anahtar: a.anahtar, deger: deger }, kaydet, b.mesaj, function () { a.kayitli = deger; sonraki(i + 1); })
            .then(function (y2) { if (y2 && y2.hata === 'deger_gecersiz') b.mesaj.textContent = '"' + a.etiket + '" için yazdığın değer geçerli değil.'; });
        })(0);
      });
    }

    function gizlileriCiz(y) {
      var gizli = y.tarla_ekleri.filter(function (t) { return t.aktif !== 'Evet'; });
      if (!gizli.length) return;
      var b = bolum('Haritada gizlenen tarlalar');
      gizli.forEach(function (t) {
        var s = satir(b.liste, t.ad);
        var d = dugme(s, 'buton-ikincil', 'Haritada göster', function () { gonder('tarla_ek', { tarla_id: t.tarla_id, aktif: 'Evet' }, d, b.mesaj, yukle); });
      });
    }

    function yukle() {
      kap.innerHTML = '';
      kap.appendChild(yeni('p', 'ayar-mesaj', 'Yükleniyor…'));
      Api.get('listeler').then(function (y) {
        if (!y.ok) throw new Error('yanit');
        kap.innerHTML = '';
        turleriCiz(y);
        hizlariCiz(y);
        ayarlariCiz(y);
        gizlileriCiz(y);
      }).catch(function () {
        kap.innerHTML = '';
        kap.appendChild(yeni('p', 'ayar-mesaj', 'Listeler yüklenemedi. İnternet bağlantını kontrol et.'));
        dugme(kap, 'buton-ikincil', 'Tekrar dene', yukle);
      });
    }

    kap.classList.remove('gizli');
    yukle();
  }

  return { ac: ac };
})();
