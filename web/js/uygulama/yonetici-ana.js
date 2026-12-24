// Yonetici ana ekrani (docs/features/06-manager-app.md): harita, tarla karti,
// olcum, cizim, secim, Isler ve yan menu. Yalniz yoneticide, baslat.js
// tarafindan tembel yuklenir; index.html ve sw.js listesinde yoktur.

var YoneticiAna = (function () {
  var hal = Uygulama.hal;
  var tarlalarMapOlustur = Uygulama.tarlalarMapOlustur, islerTarlaGore = Uygulama.islerTarlaGore;
  var betikYukle = Uygulama.betikYukle;

  function yoneticiHaritayiBirKezOrtala() {
    if (hal.yoneticiHaritaOrtalandiMi || !hal.tarlalar.length) return;
    hal.yoneticiHaritaOrtalandiMi = true;
    HaritaYonetici.ilkGorunumeSigdir(hal.tarlalar);
  }

  function yoneticiEkraniGuncelle() {
    if (hal.secim && hal.secim.acikMi()) hal.secim.ciz();
    else HaritaYonetici.ciz(hal.tarlalar, {}, yoneticiTarlaTiklandi);
    // Tarlalarim yalniz mahsulu gosterir; isler Isler sekmesindedir.
    Arayuz.lejantGuncelle(hal.tarlalar, 'yonetici-lejant');
    HaritaYonetici.konumlariGuncelle(hal.konumlar);
    if (hal.faaliyet) hal.faaliyet.konumlariGuncelle(hal.konumlar);
    yoneticiHaritayiBirKezOrtala();
    if (hal.tarlaBag) hal.tarlaBag.guncelle();

    if (hal.yoneticiAciKartTarlaId) yoneticiTarlaTiklandi(hal.yoneticiAciKartTarlaId);
  }

  function yoneticiTarlaTiklandi(tarlaId) {
    // Olcme acikken dokunuslar nokta ekler; tarla karti acilmaz.
    if (hal.olcumAcik) return;
    var tarla = hal.tarlalarMap[tarlaId];
    if (!tarla) return;
    hal.yoneticiAciKartTarlaId = tarlaId;
    var isler = islerTarlaGore(hal.yoneticiIsEmirleri)[tarlaId] || [];
    Arayuz.yoneticiKartGoster({
      makineler: hal.yoneticiMakineler,
      tarla: tarla,
      isler: isler,
      eylemler: {
        geriAl: yoneticiEylemGeriAl,
        gecmisGetir: yoneticiGecmisGetir,
        detayAc: function () { yoneticiDetayAc(tarla); }
      }
    });
  }

  function yoneticiDetayAc(tarla) {
    yoneticiKartiKapat();
    Promise.all([
      'js/tarlalar/tarla-veri.js', 'js/tarlalar/tarla-detay-urun.js', 'js/tarlalar/tarla-detay-sinir.js',
      'js/tarlalar/tarla-detay-yonetim.js', 'js/tarlalar/tarla-detay-kisiler.js', 'js/tarlalar/tarla-detay-isler.js', 'js/tarlalar/tarla-detay-not.js'
    ].map(betikYukle)).then(function () { return betikYukle('js/tarlalar/tarla-detay.js'); }).then(function () {
      TarlaDetay.ac(tarla, {
        toast: Arayuz.toastGoster,
        gecmisHtml: function (isId, cb) {
          yoneticiGecmisGetir(isId, function (kayitlar) { cb(Arayuz.gecmisListesiHtml(kayitlar)); });
        },
        isDuzenle: faaliyetDuzenle,
        isDegisti: faaliyetlerDegisti,
        mahsulDegisti: mahsulDegisti,
        // Ad ya da sinir degisti: haritayi tazeleyip detayi yeni haliyle ac.
        tarlaDegisti: function (tarlaId) {
          yoneticiTarlalariTazele().then(function () {
            var yeni = hal.tarlalarMap[tarlaId];
            if (yeni) yoneticiDetayAc(yeni);
          });
          yoneticiDurumuYukle(false);
        }
      });
    }).catch(function () {
      Arayuz.toastGoster('Tarla detayı açılamadı, internetini kontrol et.', 'hata');
    });
  }

  function yoneticiKartiKapat() {
    hal.yoneticiAciKartTarlaId = null;
    Arayuz.kartGizle();
  }

  function yoneticiEylemGeriAl(isId) {
    Arayuz.onayAc('Bu işin son durumunu geri almak istiyor musun?', function () {
      Kuyruk.ekle('geri_al', { is_id: isId });
      Arayuz.toastGoster('Geri alma gönderildi, kısa süre içinde güncellenecek.', 'bilgi');
    });
  }

  function yoneticiGecmisGetir(isId, callback) {
    Api.get('gecmis', { is_id: isId }).then(function (yanit) {
      callback(yanit.ok ? yanit.kayitlar : []);
    }).catch(function () { callback([]); });
  }

  function yoneticiTarlalariYukle() {
    Api.get('tarlalar').then(function (yanit) {
      if (!yanit.ok) return;
      hal.tarlalar = yanit.tarlalar;
      hal.tarlalarMap = tarlalarMapOlustur(hal.tarlalar);
      yoneticiEkraniGuncelle();
      yoneticiMenuBasligi();
      faaliyetKur().catch(function () {});
    }).catch(function () { /* ag hatasi: bir sonraki denemede duzelir */ }).finally(function () {
      setTimeout(yoneticiTarlalariYukle, 5 * 60 * 1000);
    });
  }

  // Yeni tarla eklenince listeyi bir kez tazeler (5 dakikalik dongu ayri calisir).
  function yoneticiTarlalariTazele() {
    return Api.get('tarlalar').then(function (yanit) {
      if (!yanit.ok) return;
      hal.tarlalar = yanit.tarlalar;
      hal.tarlalarMap = tarlalarMapOlustur(hal.tarlalar);
      yoneticiEkraniGuncelle();
      yoneticiMenuBasligi();
    }).catch(function () { /* sonraki 5 dakikalik yenilemede duzelir */ });
  }

  function yoneticiDurumuYukle(ilkYukleme) {
    if (!ilkYukleme && document.visibilityState !== 'visible') {
      yoneticiPlanlaDurumPoll();
      return;
    }
    // Bugunun isleri yalniz tarla kartinda gosterilir.
    var bugun = Arayuz.bugunIstanbul();
    var uyari = document.getElementById('yonetici-uyari');
    Api.get('durum', { baslangic: bugun, bitis: bugun }).then(function (yanit) {
      uyari.classList.toggle('gizli', !!yanit.ok);
      if (!yanit.ok) {
        uyari.textContent = yanit.hata === 'yetkisiz'
          ? 'Yönetici bağlantısı geçersiz: linkteki ?y= kodunu kontrol et.'
          : 'Sunucudan veri alınamadı, birazdan tekrar denenecek.';
        yoneticiPlanlaDurumPoll();
        return;
      }
      hal.yoneticiIsEmirleri = yanit.is_emirleri;
      hal.yoneticiMakineler = yanit.makineler || [];
      hal.konumlar = yanit.konumlar || [];
      hal.yoneticiYenilemeSaniye = yanit.yenileme_saniye || 20;
      if ((yanit.sheet_url || null) !== (hal.sheetUrl || null) || Api.kayitVt() !== !!hal.kayitVt) {
        hal.sheetUrl = yanit.sheet_url || null;
        hal.kayitVt = Api.kayitVt();
        Kabuk.menuyuYenile();
      }
      yoneticiEkraniGuncelle();
      // Isler sekmesi acikken liste de canli kalir.
      if (hal.faaliyet && !document.getElementById('yonetici-faaliyetler').classList.contains('gizli')) hal.faaliyet.tazele(30);
      yoneticiPlanlaDurumPoll();
    }).catch(function () { yoneticiPlanlaDurumPoll(); });
  }

  function yoneticiPlanlaDurumPoll() {
    if (hal.yoneticiDurumZamanlayici) clearTimeout(hal.yoneticiDurumZamanlayici);
    hal.yoneticiDurumZamanlayici = setTimeout(function () { yoneticiDurumuYukle(false); }, hal.yoneticiYenilemeSaniye * 1000);
  }

  function yoneticiOlaylariBagla() {
    document.getElementById('tarla-karti-arkaplan').addEventListener('click', yoneticiKartiKapat);
    var kapatButon = document.getElementById('tarla-karti-kapat');
    if (kapatButon) kapatButon.addEventListener('click', yoneticiKartiKapat);
    document.getElementById('onay-modal-arkaplan').addEventListener('click', Arayuz.onayModalKapat);
    document.getElementById('faaliyet-ozet-detay-arkaplan').addEventListener('click', Arayuz.faaliyetOzetDetayKapat);

    Kuyruk.dinle(Arayuz.kuyrukSayaciGuncelle);
    Kuyruk.sonucDinle(function (kayit, yanit) {
      Arayuz.kuyrukSonucBildir(kayit, yanit);
      if (kayit.eylem === 'geri_al') yoneticiDurumuYukle(false);
    });
    Arayuz.kuyrukSayaciGuncelle(Kuyruk.sayisi());

    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'visible') yoneticiDurumuYukle(false);
    });
  }

  // Urun kaydi degisti: haritanin okudugu kopya guncellenir.
  function mahsulDegisti(tarlaIdleri) {
    if (hal.tarlaBag) hal.tarlaBag.planDegisti();
    return TarlaVeri.mahsulYenile(tarlaIdleri).then(function () { return yoneticiTarlalariTazele(); })
      .catch(function () {
        Arayuz.toastGoster('Kaydedildi, harita henüz güncellenemedi. Gece kendiliğinden güncellenir.', 'hata');
      });
  }

  // Secim kipi ve Tarlalarim ekraninin yuklenmesi yonetici-tarla-bag.js'te.
  function tarlaBag() {
    return betikYukle('js/uygulama/yonetici-tarla-bag.js').then(function () {
      if (!hal.tarlaBag) {
        hal.tarlaBag = YoneticiTarlaBag.kur({
          hal: hal, betikYukle: betikYukle, toast: Arayuz.toastGoster,
          normalCiz: yoneticiEkraniGuncelle, mahsulDegisti: mahsulDegisti,
          isOlusturuldu: function () {
            yoneticiDurumuYukle(false);
            // Iş, Isler sekmesinden baslatildiysa kayittan sonra oraya doner.
            var geri = hal.islerDonus && Date.now() - hal.islerDonus < 30 * 60 * 1000;
            hal.islerDonus = 0;
            if (geri) Kabuk.git('isler').then(function () { if (hal.faaliyet) hal.faaliyet.yukle(); });
          },
          kartKapat: yoneticiKartiKapat, detayAc: yoneticiDetayAc
        });
      }
      return hal.tarlaBag;
    });
  }

  function yoneticiSecimBagla() {
    document.getElementById('secim-buton').addEventListener('click', function () {
      tarlaBag().then(function (b) { return b.secimAc(); })
        .catch(function () { Arayuz.toastGoster('Seçim açılamadı, internetini kontrol et.', 'hata'); });
    });
  }

  // Bir is degisti: harita ve (aciksa) faaliyet listesi tazelenir.
  function faaliyetlerDegisti() {
    yoneticiDurumuYukle(false);
    if (hal.faaliyet) hal.faaliyet.yukle();
  }

  function faaliyetDuzenle(isler, adlar, bitti) {
    betikYukle('js/isler/is-alanlari.js').then(function () { return betikYukle('js/isler/yonetici-duzenle.js'); }).then(function () {
      IsDuzenle.ac({
        isler: isler, adlar: adlar, toast: Arayuz.toastGoster,
        bitti: function () {
          faaliyetlerDegisti();
          if (bitti) bitti();
        }
      });
    }).catch(function () { Arayuz.toastGoster('Düzenleme açılamadı, internetini kontrol et.', 'hata'); });
  }

  function faaliyetIsaretle(isler, adlar, hedef) {
    betikYukle('js/isler/yonetici-isaretle.js').then(function () {
      IsIsaretle.ac({ isler: isler, adlar: adlar, hedef: hedef, toast: Arayuz.toastGoster, bitti: faaliyetlerDegisti });
    }).catch(function () { Arayuz.toastGoster('İşaretleme açılamadı, internetini kontrol et.', 'hata'); });
  }

  // Ana ekran (harita) kabukta: ayrilinca acik kart kapanir; olcum, secim ve
  // cizim yerinde kalir, geri donunce kaldigi yerden surer.
  function yoneticiAnaAc() {
    document.getElementById('yonetici-harita-sekmesi').classList.remove('gizli');
    HaritaYonetici.boyutGuncelle();
  }

  function yoneticiAnaKapat() {
    yoneticiKartiKapat();
    document.getElementById('yonetici-harita-sekmesi').classList.add('gizli');
  }

  // Isler: arka planda hazirlandiysa aninda acilir; veri sessizce tazelenir
  // (15 sn'den tazeyse sunucuya gidilmez).
  function yoneticiIslerAc() {
    return faaliyetKur().then(function () {
      document.getElementById('yonetici-faaliyetler').classList.remove('gizli');
      hal.faaliyet.boyutGuncelle();
      hal.faaliyet.tazele(15);
    });
  }

  function yoneticiIslerKapat() {
    yoneticiKartiKapat();
    document.getElementById('yonetici-faaliyetler').classList.add('gizli');
  }

  // Isler ekranini kurar ve ilk veriyi ceker (bir kez). Sunucu yavas (~5 sn): tarlalar
  // gelir gelmez arka planda baslar, sekmeye dokununca liste hazirdir (06 "Hiz").
  function faaliyetKur() {
    if (hal.faaliyetKurulum) return hal.faaliyetKurulum;
    hal.faaliyetKurulum = Promise.all([
      'js/isler/arsiv-yardimci.js', 'js/isler/yonetici-faaliyet-suzgec.js',
      'js/isler/yonetici-faaliyet-harita.js', 'js/isler/yonetici-faaliyet-liste.js'
    ].map(betikYukle)).then(function () { return betikYukle('js/isler/yonetici-faaliyet.js'); }).then(function () {
      hal.faaliyet = YoneticiFaaliyet.baglan({
        kap: document.getElementById('yonetici-faaliyetler'),
        tarla: function (id) { return hal.tarlalarMap[id]; },
        tarlalar: function () { return hal.tarlalar; },
        konumlar: function () { return hal.konumlar; },
        gecmisHtml: function (isId, cb) {
          yoneticiGecmisGetir(isId, function (kayitlar) { cb(Arayuz.gecmisListesiHtml(kayitlar)); });
        },
        detayAc: yoneticiDetayAc,
        duzenle: faaliyetDuzenle,
        isaretle: faaliyetIsaretle,
        // "İş oluştur": Tarlalarim listesi (suzgec + secim + "Haritada gor") ayni
        // is formunu acar; ikinci bir form kodu yoktur.
        isOlustur: function () {
          hal.islerDonus = Date.now();
          Kabuk.git('tarlalar').then(function () {
            Arayuz.toastGoster('İş için tarlaları seç, sonra "İş oluştur"a bas.', 'bilgi');
          }).catch(function () { Arayuz.toastGoster('Liste açılamadı, internetini kontrol et.', 'hata'); });
        },
        toast: Arayuz.toastGoster,
        degisti: function () { yoneticiDurumuYukle(false); }
      });
      hal.faaliyet.yukle();
    }).catch(function (e) {
      hal.faaliyetKurulum = null; // sonraki dokunusta yeniden denenir
      throw e;
    });
    return hal.faaliyetKurulum;
  }

  // Yan menu (docs/features/06-manager-app.md "Shell and menu"). Yonetici
  // satirlari tembel yuklenen yonetici-menu.js'te; ekranlar ilk acilista yuklenir.
  function yoneticiMenusunuKur() {
    Kabuk.baslat({
      kap: document.getElementById('kabuk-ekran'),
      toast: Arayuz.toastGoster,
      katman: { acikMi: yoneticiKatmanAcikMi, kapat: yoneticiKatmaniKapat }
    });
    // Kart, detay, form ya da onay acilip kapaninca kabuk geri tusu icin kayit tutar.
    if (typeof MutationObserver !== 'undefined') {
      var gozcu = new MutationObserver(function () { Kabuk.katmanDegisti(); });
      YONETICI_KATMANLARI.forEach(function (id) {
        gozcu.observe(document.getElementById(id), { attributes: true, attributeFilter: ['class'] });
      });
    }
    betikYukle('js/uygulama/yonetici-menu.js').then(function () {
      YoneticiMenu.kaydet({
        ana: { ac: yoneticiAnaAc, kapat: yoneticiAnaKapat },
        tarlalar: function (kap) { return tarlaBag().then(function (b) { return b.tarlalarAc(kap); }); },
        isler: { ac: yoneticiIslerAc, kapat: yoneticiIslerKapat },
        cks: function (kap) {
          return Promise.all(['js/tarlalar/tarla-veri.js', 'js/cks/cks-xlsx.js', 'js/cks/cks-cikti.js'].map(betikYukle))
            .then(function () { return betikYukle('js/cks/cks-taahhut.js'); })
            .then(function () { return betikYukle('js/cks/cks-taahhut-ekran.js'); })
            .then(function () { return Promise.all([betikYukle('js/cks/cks-ekran.js'), Uygulama.stilYukle('css/cks-yonetici.css')]); })
            .then(function () { CksEkran.ac(kap); });
        },
        soforler: function (kap) { return betikYukle('js/kullanicilar/yonetici-soforler.js').then(function () { YoneticiSoforler.ac(kap); }); },
        makineler: {
          ac: function (kap) {
            return Promise.all([
              'js/makineler/makine-yardimci.js', 'js/makineler/yonetici-makine-liste.js',
              'js/makineler/yonetici-makine-detay.js', 'js/makineler/yonetici-makine-bakim.js'
            ].map(betikYukle)).then(function () { return betikYukle('js/makineler/yonetici-makineler.js'); })
              .then(function () { YoneticiMakineler.ac(kap); });
          },
          geri: function () { return typeof YoneticiMakineler !== 'undefined' && YoneticiMakineler.geri(); }
        },
        listeler: function (kap) { return betikYukle('js/uygulama/yonetici-listeler.js').then(function () { YoneticiListeler.ac(kap); }); },
        kayitVt: Api.kayitVt,
        sheetUrl: function () { return hal.sheetUrl || null; }
      });
      yoneticiMenuBasligi();
      // Yaklasan / zamani gelen bakim sayisi; alinamazsa satir sayisiz kalir.
      Api.get('bakim_ozet').then(function (y) {
        if (y.ok && y.sayi) Kabuk.rozetAyarla('makineler', y.sayi);
      }).catch(function () {});
    }).catch(function () {
      Arayuz.toastGoster('Menü yüklenemedi. İnternet bağlantını kontrol et.', 'hata');
    });
  }

  // Telefonun geri tusu once acik onayi, formu, detayi ya da tarla kartini kapatir.
  var YONETICI_KATMANLARI = ['onay-modal', 'yonetici-form', 'tarla-detay', 'tarla-karti'];

  function yoneticiKatmanAcikMi() {
    return YONETICI_KATMANLARI.some(function (id) {
      return !document.getElementById(id).classList.contains('gizli');
    });
  }

  function yoneticiKatmaniKapat() {
    if (!document.getElementById('onay-modal').classList.contains('gizli')) { Arayuz.onayModalKapat(); return; }
    var form = document.getElementById('yonetici-form');
    if (!form.classList.contains('gizli')) { form.classList.add('gizli'); form.innerHTML = ''; return; }
    if (!document.getElementById('tarla-detay').classList.contains('gizli') && typeof TarlaDetay !== 'undefined') { TarlaDetay.kapat(); return; }
    yoneticiKartiKapat();
  }

  function yoneticiMenuBasligi() {
    var toplam = hal.tarlalar.reduce(function (t, x) { return t + (Number(x.alan_da) || 0); }, 0);
    Kabuk.menuBasligiAyarla('', hal.tarlalar.length ? hal.tarlalar.length + ' tarla · ' + Arayuz.sayiStr(toplam) + ' da' : '');
  }

  function yoneticiBaslat() {
    document.getElementById('yonetici-gorunumu').classList.remove('gizli');
    document.getElementById('ust-sekme-bar').classList.add('gizli');
    document.getElementById('ozet-satir').textContent = 'Yönetici';
    HaritaYonetici.baslat('yonetici-harita');
    // Ekran gecislerinde ve ust bar degisince harita alani buyuyup kuculur;
    // her degisimde yeniden olculur, yoksa altta gri serit kalir.
    if (window.ResizeObserver) {
      new ResizeObserver(function () { HaritaYonetici.boyutGuncelle(); })
        .observe(document.getElementById('yonetici-harita'));
    }
    YoneticiAraclar.bagla({ hal: hal, kartKapat: yoneticiKartiKapat, tarlalarYenile: yoneticiTarlalariTazele });
    yoneticiSecimBagla();
    yoneticiMenusunuKur();
    yoneticiOlaylariBagla();
    yoneticiTarlalariYukle();
    yoneticiDurumuYukle(true);
  }

  return { baslat: yoneticiBaslat };
})();
