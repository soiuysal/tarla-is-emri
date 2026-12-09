// Sofor konumu (CLAUDE.md bolum 10): "Konumumu paylas" anahtari (varsayilan
// ACIK; sofor kapatirsa cihazda kapali kalir), kendi nokta
// icin watchPosition, sunucuya periyodik gonderim. Konum gonderimleri
// KASITLI olarak offline kuyruga (Kuyruk) girmez: eski bir konumu sonradan
// gondermenin anlami yok, bir sonraki olcum zaten gonderilir. Sunucuda
// sadece son konum tutulur; gecmis hicbir yerde saklanmaz.

var Konum = (function () {
  var TERCIH_ANAHTARI = 'tarla_konum_acik';
  var ACIKLAMA_ANAHTARI = 'tarla_konum_aciklama_goruldu';
  var SIL_BEKLIYOR_ANAHTARI = 'tarla_konum_sil_bekliyor';

  var VARSAYILAN_GONDERIM_SANIYE = 60;
  var HAREKET_ESIGI_M = 50;
  var EN_AZ_ARALIK_MS = 10 * 1000; // hareket esigi ne olursa olsun bu kadar sik gonderme

  var durum = {
    acik: false,
    izin: 'bilinmiyor', // 'bilinmiyor' | 'verildi' | 'reddedildi'
    mevcut: null, // { enlem, boylam, dogruluk_m, zaman }
    watchId: null,
    sonGonderimZamani: 0,
    sonGonderilen: null,
    gonderiliyor: false,
    gonderimAraligiMs: VARSAYILAN_GONDERIM_SANIYE * 1000
  };
  var dinleyiciler = [];
  var geriCagirimlar = { izinReddedildi: null };
  var silZamanlayici = null;

  function depoOku(anahtar) {
    try { return localStorage.getItem(anahtar); } catch (err) { return null; }
  }
  function depoYaz(anahtar, deger) {
    try {
      if (deger == null) localStorage.removeItem(anahtar);
      else localStorage.setItem(anahtar, deger);
    } catch (err) { /* yoksay */ }
  }

  function destekleniyorMu() {
    return !!(navigator.geolocation && navigator.geolocation.watchPosition);
  }

  function degisimiBildir() {
    dinleyiciler.forEach(function (fn) {
      try { fn(); } catch (err) { /* bir dinleyici digerlerini engellemesin */ }
    });
  }

  // ---- Mesafe ----

  function mesafeMetre(a, b) {
    if (!a || !b) return null;
    var enlemA = Number(a.enlem), boylamA = Number(a.boylam);
    var enlemB = Number(b.enlem), boylamB = Number(b.boylam);
    if (isNaN(enlemA) || isNaN(boylamA) || isNaN(enlemB) || isNaN(boylamB)) return null;
    var R = 6371000;
    var rad = Math.PI / 180;
    var dEnlem = (enlemB - enlemA) * rad;
    var dBoylam = (boylamB - boylamA) * rad;
    var h = Math.sin(dEnlem / 2) * Math.sin(dEnlem / 2) +
      Math.cos(enlemA * rad) * Math.cos(enlemB * rad) * Math.sin(dBoylam / 2) * Math.sin(dBoylam / 2);
    return 2 * R * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
  }

  // "850 m" ya da "1,2 km"
  function mesafeMetni(metre) {
    if (metre == null || isNaN(metre)) return '';
    if (metre < 1000) return (Math.round(metre / 10) * 10) + ' m';
    return (Math.round(metre / 100) / 10).toFixed(1).replace('.', ',') + ' km';
  }

  // Kendi konumumuzdan bir noktaya mesafe (m); konum bilinmiyorsa null.
  function mesafe(nokta) {
    if (!durum.mevcut) return null;
    return mesafeMetre(durum.mevcut, nokta);
  }

  // ---- Sunucuya gonderim ----

  function gonderimGerekliMi(yeni) {
    if (document.visibilityState !== 'visible') return false;
    if (durum.gonderiliyor) return false;
    var gecen = Date.now() - durum.sonGonderimZamani;
    if (!durum.sonGonderilen) return true;
    if (gecen >= durum.gonderimAraligiMs) return true;
    var hareket = mesafeMetre(durum.sonGonderilen, yeni);
    return hareket != null && hareket > HAREKET_ESIGI_M && gecen >= EN_AZ_ARALIK_MS;
  }

  function sunucuyaGonder(konum) {
    durum.gonderiliyor = true;
    durum.sonGonderimZamani = Date.now();
    durum.sonGonderilen = { enlem: konum.enlem, boylam: konum.boylam };
    Api.post('konum', { enlem: konum.enlem, boylam: konum.boylam, dogruluk_m: konum.dogruluk_m })
      .catch(function () { /* ag yok: bir sonraki olcumde tekrar denenir */ })
      .then(function () { durum.gonderiliyor = false; });
  }

  // ---- Konum silme (anahtar kapaninca) ----
  // Silme istegi ag yokken basarisiz olursa bayrak kalir ve ag gelince
  // tekrar denenir; boylece konum sunucuda gereginden uzun kalmaz.

  function silmeyiDene() {
    if (depoOku(SIL_BEKLIYOR_ANAHTARI) !== '1') return;
    if (durum.acik) { depoYaz(SIL_BEKLIYOR_ANAHTARI, null); return; }
    Api.post('konum', { sil: true }).then(function (yanit) {
      if (yanit && yanit.ok) depoYaz(SIL_BEKLIYOR_ANAHTARI, null);
      else planlaSilmeTekrari();
    }).catch(planlaSilmeTekrari);
  }

  function planlaSilmeTekrari() {
    if (silZamanlayici) clearTimeout(silZamanlayici);
    silZamanlayici = setTimeout(silmeyiDene, 15 * 1000);
  }

  // ---- watchPosition ----

  function konumAlindi(poz) {
    durum.izin = 'verildi';
    var yeni = {
      enlem: poz.coords.latitude,
      boylam: poz.coords.longitude,
      dogruluk_m: Math.round(poz.coords.accuracy || 0),
      zaman: Date.now()
    };
    if (gonderimGerekliMi(yeni)) sunucuyaGonder(yeni);
    durum.mevcut = yeni;
    degisimiBildir();
  }

  function konumHatasi(hata) {
    if (hata && hata.code === 1) {
      // Izin reddedildi: konumsuz devam (bolum 10). Anahtar kapatilir.
      durum.izin = 'reddedildi';
      kapatIc(false);
      degisimiBildir();
      if (geriCagirimlar.izinReddedildi) geriCagirimlar.izinReddedildi();
    }
    // Kod 2 (konum yok) ve 3 (zaman asimi) gecici: watchPosition devam eder.
  }

  function izlemeyiBaslat() {
    if (durum.watchId != null || !destekleniyorMu()) return;
    durum.watchId = navigator.geolocation.watchPosition(konumAlindi, konumHatasi, {
      enableHighAccuracy: true,
      maximumAge: 10000,
      timeout: 30000
    });
  }

  function izlemeyiDurdur() {
    if (durum.watchId != null && navigator.geolocation) navigator.geolocation.clearWatch(durum.watchId);
    durum.watchId = null;
  }

  // ---- Ac / kapat ----

  function ac() {
    if (!destekleniyorMu()) {
      durum.izin = 'reddedildi';
      degisimiBildir();
      if (geriCagirimlar.izinReddedildi) geriCagirimlar.izinReddedildi();
      return;
    }
    durum.acik = true;
    depoYaz(TERCIH_ANAHTARI, '1');
    depoYaz(SIL_BEKLIYOR_ANAHTARI, null);
    durum.sonGonderilen = null;
    durum.sonGonderimZamani = 0;
    izlemeyiBaslat();
    degisimiBildir();
  }

  // sunucudanSil: kullanici anahtari kapatinca true; izin reddi gibi
  // durumlarda sunucuda zaten satir olmayabilir, yine de silmeyi deneriz.
  function kapatIc(sunucudanSil) {
    var oncekiAcik = durum.acik;
    durum.acik = false;
    depoYaz(TERCIH_ANAHTARI, '0'); // acik secim: bir daha kendiliginden acilmaz
    izlemeyiDurdur();
    durum.mevcut = null;
    durum.sonGonderilen = null;
    if (oncekiAcik || sunucudanSil) {
      depoYaz(SIL_BEKLIYOR_ANAHTARI, '1');
      silmeyiDene();
    }
  }

  function kapat() {
    kapatIc(true);
    degisimiBildir();
  }

  function degistir() {
    if (durum.acik) kapat(); else ac();
  }

  // "Ben ... degilim": cikan soforun konumu onun tokeniyle silinir (kuyruk
  // tokeni ekleme aninda saklar, cevrimdisiysa sonra gonderir) ve izin
  // tercihleri temizlenir; sonraki sofor aciklamayi gorup kendi karar verir.
  function cikis() {
    durum.acik = false;
    izlemeyiDurdur();
    durum.mevcut = null;
    durum.sonGonderilen = null;
    depoYaz(TERCIH_ANAHTARI, null);
    depoYaz(ACIKLAMA_ANAHTARI, null);
    depoYaz(SIL_BEKLIYOR_ANAHTARI, null);
    Kuyruk.ekle('konum', { sil: true });
  }

  // ---- Sayfa gorunurlugu ----
  // Sayfa gizlenince gonderim ve izleme durur (iPhone arka planda zaten
  // durdurur); one gelince izleme yeniden baslar, ilk olcum hemen gonderilir.

  function gorunurlukDegisti() {
    if (!durum.acik) return;
    if (document.visibilityState === 'visible') {
      // Arka plandan donunce ilk olcum hemen gonderilsin; ama az once
      // gonderildiyse (sayfa yeni acildi) tekrar gonderme.
      if (Date.now() - durum.sonGonderimZamani > EN_AZ_ARALIK_MS) durum.sonGonderilen = null;
      izlemeyiBaslat();
    } else {
      izlemeyiDurdur();
    }
  }

  // ---- Baslatma ----

  function baslat(ayarlar) {
    ayarlar = ayarlar || {};
    if (ayarlar.gonderimSaniye) durum.gonderimAraligiMs = ayarlar.gonderimSaniye * 1000;
    document.addEventListener('visibilitychange', gorunurlukDegisti);
    window.addEventListener('online', silmeyiDene);
    silmeyiDene();
    // Varsayilan acik: sofor hic secim yapmadiysa ve aciklamayi gorduyse acilir.
    // Aciklamayi henuz gormediyse once aciklama gosterilir (app.js), izin
    // penceresi ondan sonra cikar. Kapatmis ya da reddetmisse kapali kalir.
    var tercih = depoOku(TERCIH_ANAHTARI);
    var acilsin = tercih === '1' || (tercih === null && depoOku(ACIKLAMA_ANAHTARI) === '1');
    if (acilsin && destekleniyorMu()) ac();
  }

  function gonderimSaniyeAyarla(saniye) {
    if (saniye > 0) durum.gonderimAraligiMs = saniye * 1000;
  }

  return {
    baslat: baslat,
    ac: ac,
    kapat: kapat,
    degistir: degistir,
    cikis: cikis,
    acikMi: function () { return durum.acik; },
    izinReddedildiMi: function () { return durum.izin === 'reddedildi'; },
    mevcut: function () { return durum.mevcut; },
    mesafe: mesafe,
    mesafeMetre: mesafeMetre,
    mesafeMetni: mesafeMetni,
    dinle: function (fn) { dinleyiciler.push(fn); },
    aciklamaGorulduMu: function () { return depoOku(ACIKLAMA_ANAHTARI) === '1'; },
    aciklamaGorulduYap: function () { depoYaz(ACIKLAMA_ANAHTARI, '1'); },
    // "Simdi degil": otomatik acilmasin, anahtardan elle acilabilir.
    tercihKapaliYap: function () { depoYaz(TERCIH_ANAHTARI, '0'); },
    gonderimSaniyeAyarla: gonderimSaniyeAyarla,
    izinReddedildiDinle: function (fn) { geriCagirimlar.izinReddedildi = fn; }
  };
})();
