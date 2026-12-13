// Sofor ana ekrani (docs/features/05-driver-app.md): Tarlalarim / Faaliyet
// haritalari, liste, tarla karti, konum, veri yukleme ve durum yenileme.
// Is eylemleri isler/sofor-is-eylemleri.js'te.

var SoforAna = (function () {
  var hal = Uygulama.hal;
  var tarlalarMapOlustur = Uygulama.tarlalarMapOlustur, islerTarlaGore = Uygulama.islerTarlaGore;
  var yetkisizse = Uygulama.yetkisizse;
  var eylemler = SoforIsEylemleri.olustur({ bulIs: bulIs, guncelleEkrani: guncelleEkrani, yerelZamanDamgasi: yerelZamanDamgasi });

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

  function bulIs(isId) {
    for (var i = 0; i < hal.isEmirleri.length; i++) {
      if (hal.isEmirleri[i].is_id === isId) return hal.isEmirleri[i];
    }
    return null;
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
      eylemler: eylemler
    });
  }

  function kartiKapat() {
    hal.aciKartTarlaId = null;
    Arayuz.kartGizle();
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

  return { baslat: baslat };
})();
