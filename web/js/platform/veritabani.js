// Okuma kopyasi istemcisi (docs/features/08-offline-pwa.md 8.5). Yalniz api
// semasindaki okuma fonksiyonlarini (RPC_ADLARI) duz fetch ile cagirir; yazma yok, baska
// tablo ya da sema yok. Oturum Apps Script koprusunden (oturum_koprusu, 01 §1.9)
// gelir, cihazda yalniz bu kisinin kendi oturumu saklanir; cikista silinir.
// Adres ve anahtar herkese aciktir (yayinlanabilir anahtar); koruma RLS'tedir.

var Veritabani = (function () {
  var ADRES = 'https://hxgeqneldgecxnmmejnr.supabase.co';
  var ANON_ANAHTAR = 'sb_publishable_8hgRUADG-mR2nlwL2fLKnA_yBGagG4O';
  var RPC_ADLARI = ['durum', 'tarlalar', 'degisiklik_no', 'golge_fark',
    'makine_listesi', 'bakim_ozet', 'is_secenekleri', 'tarla_isleri']; // son dordu: sofor oturumu 'yetkisiz' alir
  var KAYNAKLAR = ['sheet', 'golge', 'supabase'];
  var OTURUM_ANAHTARI = 'tarla_vt_oturum';
  var KAYNAK_ANAHTARI = 'tarla_okuma_kaynagi';
  var YONETICI_KAYNAK_ANAHTARI = 'tarla_yonetici_okuma_kaynagi';
  var ZAMAN_ASIMI_MS = 6000;        // asilirsa Apps Script yedegine dusulur
  var KOPRU_BEKLEME_MS = 300000;    // basarisiz kopruden sonra 5 dk denenmez
  var YOKSAY = ['sunucu_zamani', 'surum', 'kopya_guncel', 'konumlar'];
  var EN_COK_YOL = 20;
  var YOL_UZUNLUGU = 80;
  var EN_COK_OTURUM = 3;            // cihazda saklanan kimlik sayisi

  var hazirlanan = null;            // suren yenileme/kopru (tek seferde bir tane)
  var kopruHatasi = 0;

  // Oturumun hangi girise ait oldugunu ayirt etmek icin tokenin kisa izi
  // (kriptografik degil, token saklanmaz).
  function kimlikIzi() {
    var t = String((typeof Oturum !== 'undefined' && Oturum.token()) || '');
    var h = 5381;
    for (var i = 0; i < t.length; i++) h = ((h * 33) ^ t.charCodeAt(i)) >>> 0;
    return t ? h.toString(36) : '';
  }

  // Oturumlar kimlik izine gore saklanir: ayni tarayicida iki sekme (yonetici
  // ve sofor) birbirinin oturumunu ezip her okumada kopruye gitmez.
  function oturumlar() {
    try {
      var d = JSON.parse(localStorage.getItem(OTURUM_ANAHTARI) || 'null');
      return d && typeof d === 'object' && !Array.isArray(d) && !d.erisim ? d : {};
    } catch (e) { return {}; }
  }

  function oturumOku() {
    var iz = kimlikIzi();
    var o = iz ? oturumlar()[iz] : null;
    return o && o.erisim ? o : null;
  }

  function oturumYaz(erisim, yenileme, bitisMs) {
    var o = { erisim: erisim, yenileme: yenileme, bitis_ms: Number(bitisMs) || 0, yazildi: Date.now() };
    var d = oturumlar();
    d[kimlikIzi()] = o;
    var izler = Object.keys(d).sort(function (a, b) { return (d[b].yazildi || 0) - (d[a].yazildi || 0); });
    izler.slice(EN_COK_OTURUM).forEach(function (k) { delete d[k]; });
    try { localStorage.setItem(OTURUM_ANAHTARI, JSON.stringify(d)); } catch (e) { /* yoksay */ }
    return o;
  }

  function oturumuBirak() {
    var d = oturumlar();
    delete d[kimlikIzi()];
    try { localStorage.setItem(OTURUM_ANAHTARI, JSON.stringify(d)); } catch (e) { /* yoksay */ }
  }

  function oturumSil() {
    try { localStorage.removeItem(OTURUM_ANAHTARI); } catch (e) { /* yoksay */ }
    hazirlanan = null;
    kopruHatasi = 0;
  }

  // fetch + zaman asimi; cevap {durum, govde}. Ag hatasi reddedilir.
  function getir(adres, basliklar, govde) {
    var secenek = { method: 'POST', headers: basliklar, body: JSON.stringify(govde || {}) };
    var kesici = typeof AbortController !== 'undefined' ? new AbortController() : null;
    var sayac = null;
    if (kesici) {
      secenek.signal = kesici.signal;
      sayac = setTimeout(function () { kesici.abort(); }, ZAMAN_ASIMI_MS);
    }
    return fetch(adres, secenek).then(function (r) {
      return r.json().then(function (j) { return j; }, function () { return null; }).then(function (j) {
        if (sayac) clearTimeout(sayac);
        return { durum: r.status, govde: j };
      });
    }, function (e) { if (sayac) clearTimeout(sayac); throw e; });
  }

  function yenile(o) {
    return getir(ADRES + '/auth/v1/token?grant_type=refresh_token',
      { apikey: ANON_ANAHTAR, 'Content-Type': 'application/json' }, { refresh_token: o.yenileme })
      .then(function (c) {
        var g = c.govde;
        if (c.durum !== 200 || !g || !g.access_token) return null;
        return oturumYaz(g.access_token, g.refresh_token || o.yenileme, Number(g.expires_at) * 1000);
      }, function () { return null; });
  }

  function kopru() {
    if (kopruHatasi && Date.now() - kopruHatasi < KOPRU_BEKLEME_MS) return Promise.reject(new Error('kopru_bekliyor'));
    return Api.post('oturum_koprusu', {}).then(function (y) {
      if (!y || y.ok !== true || !y.erisim) throw new Error('kopru');
      kopruHatasi = 0;
      return oturumYaz(y.erisim, y.yenileme, y.bitis_ms);
    }).catch(function (e) {
      kopruHatasi = Date.now(); // saklanan yenileme degeri kalir: ag donunce yenilenebilir
      throw e;
    });
  }

  // Ayni anda gelen cagrilar ayni yenileme/kopruyu bekler.
  function tekSefer(is) {
    if (!hazirlanan) {
      hazirlanan = is().then(function (o) { hazirlanan = null; return o; }, function (e) { hazirlanan = null; throw e; });
    }
    return hazirlanan;
  }

  // isaret.kopru: bu cagri sirasinda kopru kullanildi mi.
  function gecerliOturum(isaret) {
    var o = oturumOku();
    if (o && o.bitis_ms - 60000 >= Date.now()) return Promise.resolve(o);
    isaret.kopru = true;
    return tekSefer(function () {
      if (!o) return kopru();
      return yenile(o).then(function (y) { return y || kopru(); });
    });
  }

  function istek(ad, govde, o) {
    return getir(ADRES + '/rest/v1/rpc/' + ad, {
      apikey: ANON_ANAHTAR,
      Authorization: 'Bearer ' + o.erisim,
      'Content-Type': 'application/json',
      'Content-Profile': 'api'
    }, govde);
  }

  // Taze oturum da 401 aldi (kurulum hatasi gibi): 5 dk kopru yok, okumalar dogrudan Apps Script'e.
  function kopruIsleMedi(c) {
    kopruHatasi = Date.now();
    return c;
  }

  function rpc(ad, govde) {
    if (RPC_ADLARI.indexOf(ad) < 0) return Promise.reject(new Error('rpc_gecersiz'));
    var isaret = { kopru: false };
    return gecerliOturum(isaret).then(function (o) {
      return istek(ad, govde, o).then(function (c) {
        if (c.durum !== 401) return c;
        oturumuBirak();
        if (isaret.kopru) return kopruIsleMedi(c); // bu cagrida kopru zaten denendi
        return tekSefer(kopru).then(function (y) {
          return istek(ad, govde, y).then(function (c2) { return c2.durum === 401 ? kopruIsleMedi(c2) : c2; });
        });
      });
    }).then(function (c) {
      if (c.durum !== 200 || !c.govde || typeof c.govde !== 'object') throw new Error('rpc_' + c.durum);
      return c.govde;
    });
  }

  // tur 'yonetici': dort yonetici okumasinin ayri anahtari; verilmezse durum/tarlalar.
  function kaynakAnahtari(tur) { return tur === 'yonetici' ? YONETICI_KAYNAK_ANAHTARI : KAYNAK_ANAHTARI; }

  function kaynak(tur) {
    var d = null;
    try { d = localStorage.getItem(kaynakAnahtari(tur)); } catch (e) { /* yoksay */ }
    return KAYNAKLAR.indexOf(d) >= 0 ? d : 'sheet';
  }

  function kaynakKaydet(deger, tur) {
    if (KAYNAKLAR.indexOf(deger) < 0) return;
    try { localStorage.setItem(kaynakAnahtari(tur), deger); } catch (e) { /* yoksay */ }
  }

  // Iki cevapta farkli cikan anahtar yollari (is_emirleri[3].durum). Deger
  // asla yola girmez; anahtardaki yol disi karakterler _ olur.
  function farkYollari(a, b, yoksay) {
    var atla = YOKSAY.concat(yoksay || []);
    var yollar = [];
    function ekle(yol) {
      if (yollar.length < EN_COK_YOL && yollar.indexOf(yol) < 0) yollar.push(yol.slice(0, YOL_UZUNLUGU));
    }
    function nesneMi(x) { return x !== null && typeof x === 'object'; }
    function gez(x, y, yol) {
      if (yollar.length >= EN_COK_YOL) return;
      if (!nesneMi(x) || !nesneMi(y) || Array.isArray(x) !== Array.isArray(y)) {
        if (x !== y) ekle(yol || 'kok');
        return;
      }
      if (Array.isArray(x)) {
        for (var i = 0; i < Math.max(x.length, y.length); i++) {
          var alt = yol + '[' + i + ']';
          if (i >= x.length || i >= y.length) ekle(alt); else gez(x[i], y[i], alt);
        }
        return;
      }
      var anahtarlar = Object.keys(x).concat(Object.keys(y).filter(function (k) { return !(k in x); }));
      anahtarlar.forEach(function (k) {
        if (atla.indexOf(k) >= 0) return;
        var alt = (yol ? yol + '.' : '') + (k.replace(/[^A-Za-z0-9_]/g, '_') || '_');
        if (!(k in x) || !(k in y)) ekle(alt); else gez(x[k], y[k], alt);
      });
    }
    gez(a, b, '');
    return yollar;
  }

  return {
    URL: ADRES, ANON_ANAHTAR: ANON_ANAHTAR, KOPYA: KAYNAKLAR[2],
    rpc: rpc, kaynak: kaynak, kaynakKaydet: kaynakKaydet,
    oturumSil: oturumSil, farkYollari: farkYollari
  };
})();
