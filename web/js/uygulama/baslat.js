// Uygulamanin girisi (docs/features/05-driver-app.md, 06-manager-app.md):
// ortak durum (hal), rol tespiti, tembel betik/stil yukleme, cikis. Sofor ana
// ekrani sofor-ana.js'te; yonetici ana ekrani yonetici-ana.js'te ve yalniz
// yoneticide yuklenir (kapi mimarisi).

var Uygulama = (function () {
  var hal = {
    tarlalar: [],
    tarlalarMap: {},
    isEmirleri: [],
    makineler: [],
    isEmirleriOnceki: null,
    kullaniciAdi: null,
    filtre: null,
    filtreSecici: null,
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

  function tarlalarMapOlustur(liste) {
    var m = {};
    liste.forEach(function (t) { m[t.tarla_id] = t; });
    return m;
  }

  function islerTarlaGore(liste) {
    var m = {};
    liste.forEach(function (i) { (m[i.tarla_id] = m[i.tarla_id] || []).push(i); });
    return m;
  }

  // Yalniz yoneticide gereken betikler sofor paketine girmesin diye ilk
  // ihtiyacta cekilir; ayni dosya bir kez istenir, inemezse yeniden denenebilir.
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

  // Yalniz yoneticide gereken stiller de ilk ihtiyacta eklenir; ayni dosya
  // bir kez istenir, inemezse baglanti kaldirilir ve yeniden denenebilir.
  var stiller = {};
  function stilYukle(href) {
    if (!stiller[href]) {
      stiller[href] = new Promise(function (tamam, hata) {
        var l = document.createElement('link');
        l.rel = 'stylesheet';
        l.href = href;
        l.onload = tamam;
        l.onerror = function () { l.remove(); delete stiller[href]; hata(); };
        document.head.appendChild(l);
      });
    }
    return stiller[href];
  }

  var YONETICI_STILLERI = ['css/yonetici.css', 'css/tarlalar-yonetici.css', 'css/isler-yonetici.css', 'css/tarlalar-liste.css'];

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

  // Pilot disindaki ciftlikte (link &c=...) ekranin ustunde surekli gorunen uyari.
  function ciftlikUyarisi() {
    if (!Oturum.cift() || document.getElementById('ciftlik-uyarisi')) return;
    var el = document.createElement('div');
    el.id = 'ciftlik-uyarisi';
    el.textContent = Oturum.cift().toLocaleUpperCase('tr-TR');
    document.body.appendChild(el);
  }

  function baslat() {
    ciftlikUyarisi();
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
      // Baglantilar bu sirayla eklenir (kural sirasi DOM sirasindan gelir), paralel iner.
      Promise.all(YONETICI_STILLERI.map(stilYukle)).then(function () {
        return betikYukle('js/uygulama/yonetici-arayuz.js');
      }).then(function () {
        return betikYukle('js/uygulama/yonetici-araclar.js');
      }).then(function () {
        return betikYukle('js/uygulama/yonetici-ana.js');
      }).then(function () { YoneticiAna.baslat(); }).catch(function () {
        Arayuz.toastGoster('Yönetici ekranı yüklenemedi. İnternetini kontrol edip sayfayı yenile.', 'hata');
      });
      return;
    }
    SoforAna.baslat();
  }

  return {
    hal: hal, tarlalarMapOlustur: tarlalarMapOlustur, islerTarlaGore: islerTarlaGore,
    betikYukle: betikYukle, stilYukle: stilYukle,
    baslat: baslat, cikisYap: cikisYap, yetkisizse: yetkisizse
  };
})();

document.addEventListener('DOMContentLoaded', function () {
  Uygulama.baslat();
  if (Oturum.gecerliMi()) HavaWidget.baslat();
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('sw.js').catch(function () { /* yoksay */ });
  }
});
