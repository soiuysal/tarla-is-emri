// Ana orkestrasyon: mod tespiti, veri yukleme, polling, ekran olaylari
// (CLAUDE.md bolum 8, 10 ve 11). Konum paylasimi js/konum/konum.js'te.

var Uygulama = (function () {
  var hal = {
    tarlalar: [],
    tarlalarMap: {},
    isEmirleri: [],
    makineler: [],
    isEmirleriOnceki: null,
    kullaniciAdi: null,
    aktifFiltre: 'tumu',
    aktifAltFiltre: 'tumu',
    yenilemeSaniye: 20,
    durumZamanlayici: null,
    aciKartTarlaId: null,
    haritaOrtalandiMi: false,
    tarlalarimOrtalandiMi: false,
    // Yonetici ekrani (CLAUDE.md bolum 9) kendi alanlarini kullanir, sofor
    // akisiyla karismaz.
    yoneticiIsEmirleri: [],
    konumlar: [],
    yoneticiAciKartTarlaId: null,
    olcumAcik: false,
    yoneticiDurumZamanlayici: null,
    yoneticiYenilemeSaniye: 20,
    yoneticiHaritaOrtalandiMi: false,
    // Sofor konumu: liste/en yakin hesabi en son bu noktada yapildi (50 m'den
    // az hareketlerde ekran gereksiz yere yeniden cizilmesin).
    konumHesapNoktasi: null
  };

  // Faaliyet haritasi varsayilan olarak gizli acilir (Tarlalarim ilk
  // sekmedir); gizliyken fitBounds yanlis hesaplanir, bu yuzden sadece
  // gercekten gorunur oldugunda ortalanir (tarlalarimBirKezOrtala gibi).
  function haritayiBirKezOrtala() {
    if (hal.haritaOrtalandiMi || !hal.tarlalar.length) return;
    if (document.getElementById('faaliyet-gorunumu').classList.contains('gizli') ||
        document.getElementById('harita-gorunumu').classList.contains('gizli')) return;
    hal.haritaOrtalandiMi = true;
    Harita.ilkGorunumeSigdir(hal.tarlalar);
  }

  // Ortalama sadece panel gercekten gorunur oldugunda yapilir; gizliyken
  // cagrilirsa konteyner 0 boyutlu oldugundan fitBounds yanlis hesaplar.
  function tarlalarimBirKezOrtala() {
    if (hal.tarlalarimOrtalandiMi || !hal.tarlalar.length) return;
    if (document.getElementById('tarlalarim-gorunumu').classList.contains('gizli')) return;
    hal.tarlalarimOrtalandiMi = true;
    HaritaTarlalarim.ilkGorunumeSigdir(hal.tarlalar);
  }

  function tarlalarMapOlustur(liste) {
    var m = {};
    liste.forEach(function (t) { m[t.tarla_id] = t; });
    return m;
  }

  function bulIs(isId) {
    for (var i = 0; i < hal.isEmirleri.length; i++) {
      if (hal.isEmirleri[i].is_id === isId) return hal.isEmirleri[i];
    }
    return null;
  }

  function islerTarlaGore(liste) {
    var m = {};
    liste.forEach(function (i) { (m[i.tarla_id] = m[i.tarla_id] || []).push(i); });
    return m;
  }

  function filtreliIsEmirleri() {
    var liste = hal.aktifFiltre === 'tumu'
      ? hal.isEmirleri
      : hal.isEmirleri.filter(function (i) { return i.is_turu === hal.aktifFiltre; });
    if (hal.aktifFiltre !== 'tumu' && hal.aktifAltFiltre !== 'tumu') {
      liste = liste.filter(function (i) { return (i.alt_tur || '') === hal.aktifAltFiltre; });
    }
    return liste;
  }

  function yerelZamanDamgasi() {
    return Arayuz.istanbulDamgasi(Date.now());
  }

  function saatStrFromMs(ms) {
    return Arayuz.istanbulDamgasi(ms).slice(11, 16);
  }

  // "Geri al" yalnizca gorunurluk icin; sunucu 30 dakika kuralini ayrica denetler.
  function geriAlMumkunMu(is) {
    if (is.durum !== 'Tamamlandı' || is.tamamlayan !== hal.kullaniciAdi) return false;
    var tamamlanma = Arayuz.istanbulMs(is.tamamlanma_zamani);
    if (isNaN(tamamlanma)) return false;
    return (Date.now() - tamamlanma) / 60000 <= 30;
  }

  // ---- Ekran guncelleme ----

  function guncelleEkrani() {
    var gorunurIsler = filtreliIsEmirleri();
    Arayuz.ozetGuncelle(hal.isEmirleri);
    // Mahsul lejanti sadece Tarlalarim panelinde gosterilir: Faaliyet
    // haritasi artik sadece gorunur islerin tarlalarini cizdigi icin (bir
    // ust satirdaki degisiklik), orada mahsul rengi hic kullanilmiyor.
    Arayuz.lejantGuncelle(hal.tarlalar, 'tarlalarim-lejant');
    Arayuz.cipleriGuncelle(hal.isEmirleri, hal.aktifFiltre, function (f) {
      hal.aktifFiltre = f;
      hal.aktifAltFiltre = 'tumu';
      guncelleEkrani();
    });
    Arayuz.altCipleriGuncelle(hal.isEmirleri, hal.aktifFiltre, hal.aktifAltFiltre, function (alt) {
      hal.aktifAltFiltre = alt;
      guncelleEkrani();
    });
    var filtreEtiketi = hal.aktifFiltre === 'tumu'
      ? 'tumu'
      : hal.aktifFiltre + (hal.aktifAltFiltre !== 'tumu' ? ' · ' + hal.aktifAltFiltre : '');
    Arayuz.faaliyetOzetGuncelle(gorunurIsler, filtreEtiketi);
    // Faaliyet haritasinda (Tumu dahil) sadece gorunur islerin tarlalari
    // gosterilir; isi olmayan tarlalar (mahsul rengi ya da yonbulma cizgisi
    // dahil) tamamen gizlenir. Mahsul/alan gorunumu Tarlalarim panelinin
    // isidir, Faaliyet panelinde karisikliga yol actigi icin kaldirildi
    // (kullanici talebi).
    var haritaTarlalari = hal.tarlalar.filter(function (t) {
      return gorunurIsler.some(function (i) { return i.tarla_id === t.tarla_id; });
    });
    Harita.ciz(haritaTarlalari, islerTarlaGore(gorunurIsler), tarlaTiklandi);
    HaritaTarlalarim.ciz(hal.tarlalar, {}, tarlaTiklandi);
    tarlalarimBirKezOrtala();
    Arayuz.listeyiGuncelle(gorunurIsler, hal.tarlalarMap, tarlaTiklandi, tarlaMesafesi);
    // Diger soforlerin son konumlari (kendi konumumuz ayri katmanda).
    Harita.konumlariGuncelle(hal.konumlar);
    HaritaTarlalarim.konumlariGuncelle(hal.konumlar);
    enYakinGuncelle(gorunurIsler);
    if (hal.aciKartTarlaId) tarlaTiklandi(hal.aciKartTarlaId);
  }

  // ---- Konum (CLAUDE.md bolum 10) ----

  // Tarlanin merkezine uzaklik (metre); konum bilinmiyorsa null.
  function tarlaMesafesi(tarla) {
    return tarla && tarla.merkez ? Konum.mesafe(tarla.merkez) : null;
  }

  // Acik (tamamlanmamis) isi olan, filtreyle uyumlu en yakin tarla.
  function enYakinAcikTarla(gorunurIsler) {
    var en = null;
    gorunurIsler.forEach(function (i) {
      if (i.durum === 'Tamamlandı') return;
      var tarla = hal.tarlalarMap[i.tarla_id];
      var m = tarlaMesafesi(tarla);
      if (m == null) return;
      if (!en || m < en.metre) en = { tarla: tarla, metre: m };
    });
    return en;
  }

  function enYakinGuncelle(gorunurIsler) {
    var en = enYakinAcikTarla(gorunurIsler || filtreliIsEmirleri());
    Arayuz.enYakinButonuGuncelle(en && en.tarla, en && en.metre);
  }

  function enYakinaGit() {
    var en = enYakinAcikTarla(filtreliIsEmirleri());
    if (!en) return;
    Harita.git(en.tarla.merkez.enlem, en.tarla.merkez.boylam, 16);
    tarlaTiklandi(en.tarla.tarla_id);
  }

  function konumDegisti() {
    var k = Konum.mevcut();
    Arayuz.konumButonuGuncelle(Konum.acikMi(), Konum.izinReddedildiMi());
    Harita.benimKonumunuGuncelle(k);
    HaritaTarlalarim.benimKonumunuGuncelle(k);
    if (!k) {
      // Konum kapandi ya da yok: uzaklik ozellikleri gizlenir.
      hal.konumHesapNoktasi = null;
      Arayuz.listeyiGuncelle(filtreliIsEmirleri(), hal.tarlalarMap, tarlaTiklandi, tarlaMesafesi);
      enYakinGuncelle();
      Arayuz.kartMesafeGuncelle('');
      return;
    }
    // Acik kartin mesafesi her olcumde guncellenir (ucuz, sadece metin).
    if (hal.aciKartTarlaId) {
      var m = tarlaMesafesi(hal.tarlalarMap[hal.aciKartTarlaId]);
      Arayuz.kartMesafeGuncelle(m != null ? Konum.mesafeMetni(m) : '');
    }
    // Liste ve "en yakin" ilk olcumde, sonra 50 m'den fazla hareket edilince.
    var onceki = hal.konumHesapNoktasi;
    if (!onceki || Konum.mesafeMetre(onceki, k) > 50) {
      hal.konumHesapNoktasi = { enlem: k.enlem, boylam: k.boylam };
      Arayuz.listeyiGuncelle(filtreliIsEmirleri(), hal.tarlalarMap, tarlaTiklandi, tarlaMesafesi);
      enYakinGuncelle();
    }
  }

  function konumButonunaTiklandi() {
    if (Konum.acikMi()) {
      Konum.kapat();
      Arayuz.toastGoster('Konum paylaşımı kapatıldı.', 'bilgi');
    } else if (!Konum.aciklamaGorulduMu()) {
      konumAciklamasiniGoster();
    } else {
      Konum.ac();
    }
  }

  function konumAciklamasiniGoster() {
    Arayuz.konumAciklamaAc(function () {
      Konum.aciklamaGorulduYap();
      Konum.ac();
    }, function () {
      Konum.aciklamaGorulduYap();
      Konum.tercihKapaliYap();
    });
  }

  function konumuBaslat() {
    var buton = document.getElementById('konum-buton');
    if (!buton || !navigator.geolocation) return; // desteklemeyen tarayici: ozellik hic gorunmez
    buton.classList.remove('gizli');
    buton.addEventListener('click', konumButonunaTiklandi);
    document.getElementById('konum-modal-arkaplan').addEventListener('click', Arayuz.konumModalKapat);
    document.getElementById('en-yakin-buton').addEventListener('click', enYakinaGit);
    Konum.dinle(konumDegisti);
    Konum.izinReddedildiDinle(function () {
      Arayuz.toastGoster('Konum izni verilmedi. Uygulama konumsuz çalışmaya devam ediyor.', 'hata');
    });
    Konum.baslat();
    Arayuz.konumButonuGuncelle(Konum.acikMi(), false);
    // Ilk acilista kisa aciklama (bolum 10); hosgeldin mesajindan sonra.
    // Konum varsayilan acik: aciklama gorulmeden izin penceresi cikmaz.
    if (!Konum.aciklamaGorulduMu() && !Konum.acikMi()) setTimeout(konumAciklamasiniGoster, 3500);
  }

  function tarlaTiklandi(tarlaId) {
    var tarla = hal.tarlalarMap[tarlaId];
    if (!tarla) return;
    hal.aciKartTarlaId = tarlaId;
    var isler = islerTarlaGore(hal.isEmirleri)[tarlaId] || [];
    Arayuz.kartGoster({
      tarla: tarla,
      isler: isler,
      mesafeMetni: (function () { var m = tarlaMesafesi(tarla); return m != null ? Konum.mesafeMetni(m) : ''; })(),
      makineler: hal.makineler,
      geriAlMumkunMu: geriAlMumkunMu,
      eylemler: {
        basla: eylemBasla,
        yarimAc: eylemYarimAc,
        tamamla: eylemTamamla,
        geriAl: eylemGeriAl,
        makineDegistir: eylemMakineDegistir
      }
    });
  }

  function kartiKapat() {
    hal.aciKartTarlaId = null;
    Arayuz.kartGizle();
  }

  // ---- Is eylemleri (iyimser guncelleme + kuyruk) ----

  // Makine planlanmis iste, gerekiyorsa once "hangi traktor / ekipman" sorulur.
  // devam(secim) kuyruga girecek traktor_id / ekipman_id alanlarini alir.
  function makineIle(isId, devam) {
    var h = MakineSecim.baslarken(bulIs(isId), hal.makineler);
    function bitir(secim) {
      var is = bulIs(isId);
      if (is && Object.keys(secim).length) is.makinem = Object.assign({}, secim);
      devam(secim);
    }
    if (!h.gruplar.length) bitir(h.secim);
    else MakineSecim.sor(h.gruplar, {}, function (secilen) { bitir(Object.assign({}, h.secim, secilen)); });
  }

  function eylemMakineDegistir(isId) {
    var is = bulIs(isId);
    if (!is) return;
    MakineSecim.sor(MakineSecim.degistirme(is.planli_makineler, hal.makineler), is.makinem, function (secim) {
      var guncel = bulIs(isId) || is;
      guncel.makinem = Object.assign({}, guncel.makinem, secim);
      guncelleEkrani();
      Kuyruk.ekle('is_makine', Object.assign({ is_id: isId }, secim));
    });
  }

  function eylemBasla(isId) {
    makineIle(isId, function (secim) { baslaUygula(isId, secim); });
  }

  function baslaUygula(isId, secim) {
    var is = bulIs(isId);
    if (is) {
      is.durum = 'Başlandı';
      var isimler = String(is.baslayanlar || '').split(',').map(function (s) { return s.trim(); }).filter(Boolean);
      if (isimler.indexOf(hal.kullaniciAdi) === -1) isimler.push(hal.kullaniciAdi);
      is.baslayanlar = isimler.join(', ');
      guncelleEkrani();
    }
    Kuyruk.ekle('basla', Object.assign({ is_id: isId }, secim));
  }

  function eylemYarimAc(isId) {
    Arayuz.yarimModalAc(function (yuzde, not) {
      makineIle(isId, function (secim) { yarimUygula(isId, yuzde, not, secim); });
    });
  }

  function yarimUygula(isId, yuzde, not, secim) {
    var is = bulIs(isId);
    if (is) {
      is.durum = 'Yarım kaldı';
      is.ilerleme_yuzde = yuzde;
      if (not) is.sofor_notu = not;
      guncelleEkrani();
    }
    Kuyruk.ekle('yarim', Object.assign({ is_id: isId, yuzde: yuzde, not: not || '' }, secim));
  }

  function eylemTamamla(isId) {
    Arayuz.onayAc('Bu işi tamamlandı olarak işaretlemek istiyor musun?', function () {
      makineIle(isId, function (secim) { tamamlaUygula(isId, secim); });
    });
  }

  function tamamlaUygula(isId, secim) {
    var is = bulIs(isId);
    if (is) {
      // Geri al optimistik guncellemesinde kullanilmak uzere, tamamlanmadan
      // onceki durumu is nesnesinin uzerinde saklariz (sunucudaki deger
      // kolonunun istemci tarafindaki karsiligi).
      is._oncekiDurum = is.durum;
      is._oncekiYuzde = is.ilerleme_yuzde;
      is.durum = 'Tamamlandı';
      is.ilerleme_yuzde = 100;
      is.tamamlayan = hal.kullaniciAdi;
      is.tamamlanma_zamani = yerelZamanDamgasi();
      guncelleEkrani();
    }
    Kuyruk.ekle('tamamla', Object.assign({ is_id: isId }, secim));
    // Is gonderildikten sonra: gerekiyorsa traktor saati sorulur (12.5).
    MakineSecim.saatIste(is, hal.makineler, Arayuz.bugunIstanbul(), function (cevap) {
      Kuyruk.ekle('saat_gir', cevap);
      Arayuz.toastGoster('Saat kaydedildi.', 'bilgi');
    });
  }

  function eylemGeriAl(isId) {
    Arayuz.onayAc('Son durumu geri almak istiyor musun?', function () {
      var is = bulIs(isId);
      if (is) {
        // Buton tekrar tekrar tiklanip ayni istegi defalarca kuyruga
        // eklemesin diye ekran hemen guncellenir (bir sonraki durum
        // taramasi sunucudaki kesin degerle duzeltir).
        is.durum = is._oncekiDurum || 'Yapılacak';
        is.ilerleme_yuzde = is._oncekiYuzde || '';
        is.tamamlayan = '';
        is.tamamlanma_zamani = '';
        guncelleEkrani();
      }
      Kuyruk.ekle('geri_al', { is_id: isId });
      Arayuz.toastGoster('Geri alma gönderildi, kısa süre içinde güncellenecek.', 'bilgi');
    });
  }

  // ---- Diger soforlerin degisikliklerini bildir ----

  function digerSoforDegisikliginiBildir(yeniListe) {
    if (!hal.isEmirleriOnceki) return;
    yeniListe.forEach(function (i) {
      var onceki = hal.isEmirleriOnceki[i.is_id];
      if (!onceki || onceki.durum === i.durum) return;
      var tarla = hal.tarlalarMap[i.tarla_id] || {};

      if (i.durum === 'Tamamlandı' && i.tamamlayan && i.tamamlayan !== hal.kullaniciAdi) {
        Arayuz.toastGoster(i.tamamlayan + ' — ' + (tarla.ad || '') + ' tamamlandı', 'bilgi');
      } else if (i.durum === 'Başlandı' || i.durum === 'Yarım kaldı') {
        var isimler = String(i.baslayanlar || '').split(',').map(function (s) { return s.trim(); }).filter(Boolean);
        if (isimler.length && isimler.indexOf(hal.kullaniciAdi) === -1) {
          Arayuz.toastGoster(isimler[isimler.length - 1] + ' — ' + (tarla.ad || '') + ' ' + i.durum.toLowerCase(), 'bilgi');
        }
      }
    });
  }

  function onizlemeHaritasiOlustur(liste) {
    var m = {};
    liste.forEach(function (i) { m[i.is_id] = { durum: i.durum, tamamlayan: i.tamamlayan, baslayanlar: i.baslayanlar }; });
    return m;
  }

  // ---- Veri yukleme ----

  function tarlalariYukle() {
    Api.get('tarlalar').then(function (yanit) {
      if (!yanit.ok) return;
      hal.tarlalar = yanit.tarlalar;
      hal.tarlalarMap = tarlalarMapOlustur(hal.tarlalar);
      Depo.kaydet('tarlalar', yanit);
      guncelleEkrani();
      haritayiBirKezOrtala();
    }).catch(function () { /* ag hatasi: onbellekteki veriyle devam */ }).finally(function () {
      setTimeout(tarlalariYukle, 5 * 60 * 1000);
    });
  }

  // Cikis ("Kullanici degistir" ya da erisim iptali): once konum, cikan soforun
  // tokeniyle silinir; sonra cihazdaki kisiye ozel izler temizlenir.
  function cikisYap() {
    Konum.cikis();
    Depo.sil('durum');
    Depo.sil('sofor_makineler');
    try { sessionStorage.removeItem('tarla_hosgeldin'); } catch (err) { /* yoksay */ }
    Oturum.cikisYap();
    location.reload();
  }

  // Sunucu sofor tokenini artik tanimiyorsa (aktif = Hayir) giris ekranina don.
  function yetkisizse(yanit) {
    if (!yanit || yanit.hata !== 'yetkisiz' || Oturum.mod() !== 'sofor') return false;
    cikisYap();
    return true;
  }

  function durumuYukle(ilkYukleme) {
    if (!ilkYukleme && document.visibilityState !== 'visible') {
      planlaDurumPoll();
      return;
    }
    Api.get('durum').then(function (yanit) {
      if (!yanit.ok) { if (!yetkisizse(yanit)) planlaDurumPoll(); return; }
      Arayuz.cevrimdisiBannerAyarla(true);
      digerSoforDegisikliginiBildir(yanit.is_emirleri);
      hal.isEmirleri = yanit.is_emirleri;
      hal.makineler = yanit.makineler || [];
      hal.isEmirleriOnceki = onizlemeHaritasiOlustur(yanit.is_emirleri);
      hal.kullaniciAdi = yanit.kullanici_adi;
      SoforAyarlar.ustGuncelle(hal.kullaniciAdi);
      hal.yenilemeSaniye = yanit.yenileme_saniye || 20;
      if (yanit.konum_saniye) Konum.gonderimSaniyeAyarla(Number(yanit.konum_saniye));
      // Kendi konumumuz zaten ayri (mavi) nokta olarak cizilir.
      hal.konumlar = (yanit.konumlar || []).filter(function (k) { return k.sofor !== yanit.kullanici_adi; });
      // Diger soforlerin konumlari cihaza yazilmaz (bolum 3/10).
      Depo.kaydet('durum', Object.assign({}, yanit, { konumlar: [] }));
      guncelleEkrani();

      if (ilkYukleme && hal.kullaniciAdi && !sessionStorage.getItem('tarla_hosgeldin')) {
        Arayuz.hosgeldinGoster(hal.kullaniciAdi);
        sessionStorage.setItem('tarla_hosgeldin', '1');
      }
      planlaDurumPoll();
    }).catch(function () {
      var onbellek = Depo.oku('durum');
      if (onbellek) Arayuz.cevrimdisiBannerAyarla(false, 'Çevrimdışı — son güncelleme ' + saatStrFromMs(onbellek.zaman));
      planlaDurumPoll();
    });
  }

  function planlaDurumPoll() {
    if (hal.durumZamanlayici) clearTimeout(hal.durumZamanlayici);
    hal.durumZamanlayici = setTimeout(function () { durumuYukle(false); }, hal.yenilemeSaniye * 1000);
  }

  // ======== Yonetici ekrani (CLAUDE.md bolum 9) ========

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

  // Tarla detay sayfasi sofor ekraninda hic yuklenmesin diye ilk acilista cekilir.
  var betikler = {};
  function betikYukle(src) {
    if (!betikler[src]) {
      betikler[src] = new Promise(function (tamam, hata) {
        var s = document.createElement('script');
        s.src = src;
        s.onload = tamam;
        s.onerror = function () { s.remove(); delete betikler[src]; hata(); };
        document.head.appendChild(s);
      });
    }
    return betikler[src];
  }

  function yoneticiDetayAc(tarla) {
    yoneticiKartiKapat();
    betikYukle('js/tarlalar/tarla-veri.js').then(function () { return betikYukle('js/tarlalar/tarla-detay.js'); }).then(function () {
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
      if ((yanit.sheet_url || null) !== (hal.sheetUrl || null)) {
        hal.sheetUrl = yanit.sheet_url || null;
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

  // Olcme araci (mesafe / alan). Acikken tarla kartlari acilmaz ve acik kart kapanir.
  function yoneticiOlcumunuBagla() {
    var olcum = Olcum.baglan(HaritaYonetici.harita(), {
      panelId: 'olcum-panel',
      acilisTiklamasiEngelle: function (acik) {
        hal.olcumAcik = acik;
        document.getElementById('olcum-buton').classList.toggle('gizli', acik);
        document.getElementById('secim-buton').classList.toggle('gizli', acik);
        // Olcum paneli altta; sag alttaki Tarla ekle onun altinda kalmasin.
        document.getElementById('tarla-ekle-buton').classList.toggle('gizli', acik);
        if (acik) {
          document.getElementById('tarla-ekle-menu').classList.add('gizli');
          yoneticiKartiKapat();
        }
      }
    });
    document.getElementById('olcum-buton').addEventListener('click', function () { olcum.ac('mesafe'); });
  }

  function yoneticiTarlaCiziminiBagla() {
    TarlaCiz.baglan(HaritaYonetici.harita(), {
      acilisTiklamasiEngelle: function (acik) {
        hal.olcumAcik = acik;
        document.getElementById('secim-buton').classList.toggle('gizli', acik);
        if (acik) yoneticiKartiKapat();
      },
      tarlalarYenile: yoneticiTarlalariTazele,
      toast: Arayuz.toastGoster
    });
  }

  // Urun kaydi degisti: haritanin okudugu kopya guncellenir.
  function mahsulDegisti(tarlaIdleri) {
    TarlaVeri.mahsulYenile(tarlaIdleri).then(function () { return yoneticiTarlalariTazele(); })
      .catch(function () {
        Arayuz.toastGoster('Kaydedildi, harita henüz güncellenemedi. Gece kendiliğinden güncellenir.', 'hata');
      });
  }

  // Tarla secme (toplam, urun plani, toplu is).
  function yoneticiSecimBagla() {
    document.getElementById('secim-buton').addEventListener('click', function () {
      betikYukle('js/tarlalar/tarla-veri.js').then(function () { return betikYukle('js/isler/yonetici-secim.js'); }).then(function () {
        if (!hal.secim) {
          hal.secim = YoneticiSecim.baglan({
            tarlalar: function () { return hal.tarlalar; },
            normalCiz: yoneticiEkraniGuncelle,
            toast: Arayuz.toastGoster,
            mahsulDegisti: mahsulDegisti,
            isOlusturuldu: function () { yoneticiDurumuYukle(false); }
          });
        }
        yoneticiKartiKapat();
        hal.secim.ac();
      }).catch(function () { Arayuz.toastGoster('Seçim açılamadı, internetini kontrol et.', 'hata'); });
    });
  }

  // Bir is degisti: harita ve (aciksa) faaliyet listesi tazelenir.
  function faaliyetlerDegisti() {
    yoneticiDurumuYukle(false);
    if (hal.faaliyet) hal.faaliyet.yukle();
  }

  function faaliyetDuzenle(isler, adlar, bitti) {
    betikYukle('js/isler/yonetici-duzenle.js').then(function () {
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

  // Isler ekranini kurar ve ilk veriyi ceker; bir kez calisir. Sunucu yaniti
  // yavas oldugundan (~5 sn) tarlalar gelir gelmez arka planda baslatilir,
  // boylece sekmeye dokunulunca liste hazirdir (docs/features/06 "Hiz").
  function faaliyetKur() {
    if (hal.faaliyetKurulum) return hal.faaliyetKurulum;
    hal.faaliyetKurulum = betikYukle('js/isler/arsiv-yardimci.js').then(function () { return betikYukle('js/isler/yonetici-faaliyet.js'); }).then(function () {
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
        isler: { ac: yoneticiIslerAc, kapat: yoneticiIslerKapat },
        soforler: function (kap) {
          return betikYukle('js/kullanicilar/yonetici-soforler.js').then(function () { YoneticiSoforler.ac(kap); });
        },
        makineler: {
          ac: function (kap) {
            return betikYukle('js/makineler/makine-yardimci.js').then(function () { return betikYukle('js/makineler/yonetici-makineler.js'); })
              .then(function () { YoneticiMakineler.ac(kap); });
          },
          geri: function () { return typeof YoneticiMakineler !== 'undefined' && YoneticiMakineler.geri(); }
        },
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
    yoneticiOlcumunuBagla();
    yoneticiTarlaCiziminiBagla();
    yoneticiSecimBagla();
    yoneticiMenusunuKur();
    yoneticiOlaylariBagla();
    yoneticiTarlalariYukle();
    yoneticiDurumuYukle(true);
  }

  // ---- Baslatma ----

  function olaylariBagla() {
    document.querySelectorAll('#ust-sekme-bar .sekme-buton').forEach(function (b) {
      b.addEventListener('click', function () {
        var sekme = b.getAttribute('data-ust-sekme');
        document.querySelectorAll('#ust-sekme-bar .sekme-buton').forEach(function (x) { x.classList.toggle('aktif', x === b); });
        document.getElementById('tarlalarim-gorunumu').classList.toggle('gizli', sekme !== 'tarlalarim');
        document.getElementById('faaliyet-gorunumu').classList.toggle('gizli', sekme !== 'faaliyet');
        if (sekme === 'tarlalarim') {
          HaritaTarlalarim.boyutGuncelle();
          tarlalarimBirKezOrtala();
        } else {
          var altAktifButon = document.querySelector('#alt-sekme-bar .sekme-buton.aktif');
          if (altAktifButon && altAktifButon.getAttribute('data-alt-sekme') === 'harita') {
            Harita.boyutGuncelle();
            haritayiBirKezOrtala();
          }
        }
      });
    });

    document.querySelectorAll('#alt-sekme-bar .sekme-buton').forEach(function (b) {
      b.addEventListener('click', function () {
        var sekme = b.getAttribute('data-alt-sekme');
        document.querySelectorAll('#alt-sekme-bar .sekme-buton').forEach(function (x) { x.classList.toggle('aktif', x === b); });
        document.getElementById('harita-gorunumu').classList.toggle('gizli', sekme !== 'harita');
        document.getElementById('liste-gorunumu').classList.toggle('gizli', sekme !== 'liste');
        if (sekme === 'harita') {
          Harita.boyutGuncelle();
          haritayiBirKezOrtala();
        }
      });
    });

    SoforAyarlar.bagla();

    document.getElementById('tarla-karti-arkaplan').addEventListener('click', kartiKapat);
    var kapatButon = document.getElementById('tarla-karti-kapat');
    if (kapatButon) kapatButon.addEventListener('click', kartiKapat);
    document.getElementById('yarim-modal-arkaplan').addEventListener('click', Arayuz.yarimModalKapat);
    document.getElementById('onay-modal-arkaplan').addEventListener('click', Arayuz.onayModalKapat);
    document.getElementById('faaliyet-ozet-detay-arkaplan').addEventListener('click', Arayuz.faaliyetOzetDetayKapat);

    Kuyruk.dinle(Arayuz.kuyrukSayaciGuncelle);
    Kuyruk.sonucDinle(Arayuz.kuyrukSonucBildir);
    Arayuz.kuyrukSayaciGuncelle(Kuyruk.sayisi());

    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'visible') durumuYukle(false);
    });
  }

  function baslat() {
    if (Oturum.girisBekliyorMu()) {
      document.getElementById('sofor-giris-ekran').classList.remove('gizli');
      SoforGiris.baslat(document.getElementById('sofor-giris-ekran'), function (ad, token) {
        // Onceki kimlikten (sofor ya da yonetici) kalan onbellek gosterilmesin.
        Depo.sil('durum');
        Depo.sil('tarlalar');
        Depo.sil('sofor_makineler');
        Oturum.girisYap(ad, token);
        document.getElementById('sofor-giris-ekran').classList.add('gizli');
        baslat();
        HavaWidget.baslat();
      });
      return;
    }
    if (!Oturum.gecerliMi()) {
      document.getElementById('yetkisiz-ekran').classList.remove('gizli');
      return;
    }
    if (Oturum.mod() === 'yonetici') {
      yoneticiBaslat();
      return;
    }

    // Uygulama Tarlalarim sekmesiyle acilir (kullanici talebi); Faaliyet
    // paneli ve onun Harita alt sekmesi hazir bekler.
    document.querySelector('#ust-sekme-bar [data-ust-sekme="tarlalarim"]').classList.add('aktif');
    document.querySelector('#alt-sekme-bar [data-alt-sekme="harita"]').classList.add('aktif');
    document.getElementById('tarlalarim-gorunumu').classList.remove('gizli');
    document.getElementById('harita-gorunumu').classList.remove('gizli');
    Harita.baslat('harita');
    HaritaTarlalarim.baslat('tarlalarim-harita');
    olaylariBagla();
    konumuBaslat();

    var onbellekTarlalar = Depo.oku('tarlalar');
    var onbellekDurum = Depo.oku('durum');
    if (onbellekTarlalar) {
      hal.tarlalar = onbellekTarlalar.veri.tarlalar;
      hal.tarlalarMap = tarlalarMapOlustur(hal.tarlalar);
    }
    if (onbellekDurum) {
      hal.isEmirleri = onbellekDurum.veri.is_emirleri;
      hal.makineler = onbellekDurum.veri.makineler || [];
      hal.isEmirleriOnceki = onizlemeHaritasiOlustur(onbellekDurum.veri.is_emirleri);
      hal.kullaniciAdi = onbellekDurum.veri.kullanici_adi;
      SoforAyarlar.ustGuncelle(hal.kullaniciAdi);
      Arayuz.cevrimdisiBannerAyarla(false, 'Çevrimdışı — son güncelleme ' + saatStrFromMs(onbellekDurum.zaman));
    }
    if (onbellekTarlalar || onbellekDurum) guncelleEkrani();
    haritayiBirKezOrtala();

    tarlalariYukle();
    durumuYukle(true);
  }

  return { baslat: baslat, cikisYap: cikisYap, yetkisizse: yetkisizse };
})();

document.addEventListener('DOMContentLoaded', function () {
  Uygulama.baslat();
  if (Oturum.gecerliMi()) HavaWidget.baslat();
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('sw.js').catch(function () { /* yoksay */ });
  }
});
