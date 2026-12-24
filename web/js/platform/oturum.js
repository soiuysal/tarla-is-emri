// Mod (sofor/yonetici) ve token tespiti. ?s= artik salt bir mod bayragidir:
// icindeki deger bir daha hic token olarak okunmaz (sofor-girisi tasarim
// dokumani, "Frontend akisi"). Kimlik yalniz profil+kod girisinden
// (girisYap) gelir ve localStorage'a yazilir; boylece sayfa PWA olarak
// ana ekrana eklenip URL parametresi olmadan acildiginda da hatirlanir.

var Oturum = (function () {
  var ANAHTAR = 'tarla_oturum';
  var durum = null;

  // Linkteki &c=<ciftlik>; '' = pilot. Oturumla saklanir, her istege eklenir.
  function linkCiftligi(p) {
    var c = p.get('c') || '';
    return /^[a-z0-9_]{1,20}$/.test(c) && c !== 'pilot' ? c : '';
  }

  function yukle() {
    var p = new URLSearchParams(window.location.search);
    var cift = linkCiftligi(p);
    var sVar = p.has('s');
    var yTok = p.get('y');

    if (yTok) {
      durum = { mod: 'yonetici', token: yTok, cift: cift };
    } else {
      var kayitli = null;
      try {
        var ham = localStorage.getItem(ANAHTAR);
        if (ham) kayitli = JSON.parse(ham);
      } catch (err) {
        kayitli = null;
      }

      // Sofor linki (?s) cihazdaki yonetici oturumunu ya da baska ciftligin oturumunu devralmaz.
      if (kayitli && kayitli.token && !(sVar && (kayitli.mod === 'yonetici' || (kayitli.cift || '') !== cift))) {
        durum = kayitli;
      } else if (sVar || (kayitli && kayitli.mod === 'sofor_giris_bekliyor')) {
        durum = { mod: 'sofor_giris_bekliyor', token: null, cift: sVar ? cift : kayitli.cift || '' };
      } else {
        durum = null;
      }
    }

    if (durum && durum.token) {
      try { localStorage.setItem(ANAHTAR, JSON.stringify(durum)); } catch (err) { /* yoksay */ }
    }
  }

  // Okuma kopyasi oturumu kisiye aittir (platform/veritabani.js); kimlik
  // degisince ya da cikista birakilir. Veritabani bu dosyadan sonra yuklenir.
  function veritabaniOturumunuSil() {
    if (typeof Veritabani !== 'undefined') Veritabani.oturumSil();
  }

  function girisYap(ad, token) {
    veritabaniOturumunuSil();
    durum = { mod: 'sofor', ad: ad, token: token, cift: ciftlik() };
    try { localStorage.setItem(ANAHTAR, JSON.stringify(durum)); } catch (err) { /* yoksay */ }
  }

  function cikisYap() {
    veritabaniOturumunuSil();
    // Bekleme durumu saklanir: ana ekran uygulamasi ?s olmadan acilir.
    durum = { mod: 'sofor_giris_bekliyor', token: null, cift: ciftlik() };
    try { localStorage.setItem(ANAHTAR, JSON.stringify(durum)); } catch (err) { /* yoksay */ }
  }

  function ciftlik() { return (durum && durum.cift) || ''; }

  yukle();

  return {
    mod: function () { return durum ? durum.mod : null; },
    token: function () { return durum ? durum.token : null; },
    ad: function () { return durum ? durum.ad : null; },
    cift: ciftlik,
    gecerliMi: function () { return !!(durum && durum.token); },
    girisBekliyorMu: function () { return !!(durum && durum.mod === 'sofor_giris_bekliyor'); },
    girisYap: girisYap,
    cikisYap: cikisYap
  };
})();
