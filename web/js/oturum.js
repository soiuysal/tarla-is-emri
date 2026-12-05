// Mod (sofor/yonetici) ve token tespiti. URL'den okunur, localStorage'a
// yazilir; boylece sayfa PWA olarak ana ekrana eklenip URL parametresi
// olmadan acildiginda da son kullanilan token hatirlanir.

var Oturum = (function () {
  var ANAHTAR = 'tarla_oturum';
  var durum = null;

  function yukle() {
    var p = new URLSearchParams(window.location.search);
    var sTok = p.get('s');
    var yTok = p.get('y');

    if (sTok) {
      durum = { mod: 'sofor', token: sTok };
    } else if (yTok) {
      durum = { mod: 'yonetici', token: yTok };
    } else {
      durum = null;
      try {
        var kayitli = localStorage.getItem(ANAHTAR);
        if (kayitli) durum = JSON.parse(kayitli);
      } catch (err) {
        durum = null;
      }
    }

    if (durum) {
      try { localStorage.setItem(ANAHTAR, JSON.stringify(durum)); } catch (err) { /* yoksay */ }
    }
  }

  yukle();

  return {
    mod: function () { return durum ? durum.mod : null; },
    token: function () { return durum ? durum.token : null; },
    gecerliMi: function () { return !!(durum && durum.token); }
  };
})();
