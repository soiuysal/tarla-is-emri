// Veritabani istemcisi (docs/features/08-offline-pwa.md 8.5). Yalniz api
// semasindaki RPC_ADLARI fonksiyonlarini duz fetch ile cagirir; butun yazmalar tek
// fonksiyondan (yaz) gecer, tablo ya da baska sema yok. Oturum Apps Script koprusunden (oturum_koprusu, 01 §1.9)
// gelir, cihazda yalniz bu kisinin kendi oturumu saklanir; cikista silinir.
// Adres ve anahtar herkese aciktir (yayinlanabilir anahtar); koruma RLS'tedir.

var Veritabani = (function () {
  var ADRES = 'https://hxgeqneldgecxnmmejnr.supabase.co';
  var ANON_ANAHTAR = 'sb_publishable_8hgRUADG-mR2nlwL2fLKnA_yBGagG4O';
  var RPC_ADLARI = ['durum', 'tarlalar', 'degisiklik_no', 'golge_fark',
    'makine_listesi', 'bakim_ozet', 'is_secenekleri', 'tarla_isleri', 'yaz', 'gecmis', 'sofor_makineler', 'makine_detay',
    'makine_fotolari', 'bakim_anlatim', 'ayarlarim', 'sofor_listesi', 'listeler']; // rol denetimi fonksiyonlarda
  var KAYNAKLAR = ['sheet', 'golge', 'supabase'];
  var OTURUM_ANAHTARI = 'tarla_vt_oturum';
  var KAYNAK_ANAHTARI = 'tarla_okuma_kaynagi';
  var YONETICI_KAYNAK_ANAHTARI = 'tarla_yonetici_okuma_kaynagi';
  var KAYIT_YERI_ANAHTARI = 'tarla_kayit_yeri'; // {"<ciftlik>": "vt"}
  var ZAMAN_ASIMI_MS = 6000;        // asilirsa Apps Script yedegine dusulur
  var YAZMA_ASIMI_MS = 15000;       // fotograf yavas baglantida da gitsin; tekrar ayni kimlikle zararsiz
  var KOPRU_BEKLEME_MS = 300000;    // basarisiz kopruden sonra 5 dk denenmez
  var YOKSAY = ['sunucu_zamani', 'surum', 'kopya_guncel', 'konumlar'];
  var EN_COK_YOL = 20;
  var YOL_UZUNLUGU = 80;
  var EN_COK_OTURUM = 3;            // cihazda saklanan kimlik sayisi

  // Hepsi kimlik izine gore: kuyrukta baska kisinin istegi de bekleyebilir.
  var hazirlanan = {};              // suren yenileme/kopru (kisi basina bir tane)
  var kopruHatasi = {};
  var gecici = {};                  // bu cihazda giris yapmis olmayan kisinin oturumu: yalniz bellekte

  // Oturumun hangi girise ait oldugunu ayirt etmek icin tokenin kisa izi
  // (kriptografik degil, token saklanmaz).
  function kimlikIzi(token) {
    var t = String((token !== undefined ? token : typeof Oturum !== 'undefined' && Oturum.token()) || '');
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

  function oturumOku(iz) {
    var o = iz ? oturumlar()[iz] || gecici[iz] : null;
    return o && o.erisim ? o : null;
  }

  function oturumYaz(iz, erisim, yenileme, bitisMs) {
    var o = { erisim: erisim, yenileme: yenileme, bitis_ms: Number(bitisMs) || 0, yazildi: Date.now() };
    if (iz !== kimlikIzi()) { gecici[iz] = o; return o; }
    var d = oturumlar();
    d[iz] = o;
    var izler = Object.keys(d).sort(function (a, b) { return (d[b].yazildi || 0) - (d[a].yazildi || 0); });
    izler.slice(EN_COK_OTURUM).forEach(function (k) { delete d[k]; });
    try { localStorage.setItem(OTURUM_ANAHTARI, JSON.stringify(d)); } catch (e) { /* yoksay */ }
    return o;
  }

  function oturumuBirak(iz) {
    delete gecici[iz];
    var d = oturumlar();
    delete d[iz];
    try { localStorage.setItem(OTURUM_ANAHTARI, JSON.stringify(d)); } catch (e) { /* yoksay */ }
  }

  function oturumSil() {
    try { localStorage.removeItem(OTURUM_ANAHTARI); } catch (e) { /* yoksay */ }
    hazirlanan = {};
    kopruHatasi = {};
    gecici = {};
  }

  // fetch + zaman asimi; cevap {durum, govde}. Ag hatasi reddedilir.
  function getir(adres, basliklar, govde, asimMs) {
    var secenek = { method: 'POST', headers: basliklar, body: JSON.stringify(govde || {}) };
    var kesici = typeof AbortController !== 'undefined' ? new AbortController() : null;
    var sayac = null;
    if (kesici) {
      secenek.signal = kesici.signal;
      sayac = setTimeout(function () { kesici.abort(); }, asimMs || ZAMAN_ASIMI_MS);
    }
    return fetch(adres, secenek).then(function (r) {
      return r.json().then(function (j) { return j; }, function () { return null; }).then(function (j) {
        if (sayac) clearTimeout(sayac);
        return { durum: r.status, govde: j };
      });
    }, function (e) { if (sayac) clearTimeout(sayac); throw e; });
  }

  function yenile(k, o) {
    return getir(ADRES + '/auth/v1/token?grant_type=refresh_token',
      { apikey: ANON_ANAHTAR, 'Content-Type': 'application/json' }, { refresh_token: o.yenileme })
      .then(function (c) {
        var g = c.govde;
        if (c.durum !== 200 || !g || !g.access_token) return null;
        return oturumYaz(k.iz, g.access_token, g.refresh_token || o.yenileme, Number(g.expires_at) * 1000);
      }, function () { return null; });
  }

  function kopru(k) {
    if (kopruHatasi[k.iz] && Date.now() - kopruHatasi[k.iz] < KOPRU_BEKLEME_MS) return Promise.reject(new Error('kopru_bekliyor'));
    return Api.post('oturum_koprusu', {}, k.token, k.cift).then(function (y) {
      if (!y || y.ok !== true || !y.erisim) throw new Error('kopru');
      delete kopruHatasi[k.iz];
      return oturumYaz(k.iz, y.erisim, y.yenileme, y.bitis_ms);
    }).catch(function (e) {
      kopruHatasi[k.iz] = Date.now(); // saklanan yenileme degeri kalir: ag donunce yenilenebilir
      throw e;
    });
  }

  // Ayni anda gelen cagrilar ayni yenileme/kopruyu bekler.
  function tekSefer(k, is) {
    var suren = hazirlanan;
    if (!suren[k.iz]) {
      suren[k.iz] = is().then(function (o) { delete suren[k.iz]; return o; }, function (e) { delete suren[k.iz]; throw e; });
    }
    return suren[k.iz];
  }

  // isaret.kopru: bu cagri sirasinda kopru kullanildi mi.
  function gecerliOturum(k, isaret) {
    var o = oturumOku(k.iz);
    if (o && o.bitis_ms - 60000 >= Date.now()) return Promise.resolve(o);
    isaret.kopru = true;
    return tekSefer(k, function () {
      if (!o) return kopru(k);
      return yenile(k, o).then(function (y) { return y || kopru(k); });
    });
  }

  function istek(ad, govde, o) {
    return getir(ADRES + '/rest/v1/rpc/' + ad, {
      apikey: ANON_ANAHTAR,
      Authorization: 'Bearer ' + o.erisim,
      'Content-Type': 'application/json',
      'Content-Profile': 'api'
    }, govde, ad === 'yaz' ? YAZMA_ASIMI_MS : 0);
  }

  // Taze oturum da 401 aldi (kurulum hatasi gibi): 5 dk kopru yok, okumalar dogrudan Apps Script'e.
  function kopruIsleMedi(k, c) {
    kopruHatasi[k.iz] = Date.now();
    return c;
  }

  // token, cift: verilmezse bu cihazda giris yapmis kisi.
  function rpc(ad, govde, token, cift) {
    if (RPC_ADLARI.indexOf(ad) < 0) return Promise.reject(new Error('rpc_gecersiz'));
    var isaret = { kopru: false };
    var k = { token: token, cift: cift, iz: kimlikIzi(token) };
    return gecerliOturum(k, isaret).then(function (o) {
      return istek(ad, govde, o).then(function (c) {
        if (c.durum !== 401) return c;
        oturumuBirak(k.iz);
        if (isaret.kopru) return kopruIsleMedi(k, c); // bu cagrida kopru zaten denendi
        return tekSefer(k, function () { return kopru(k); }).then(function (y) {
          return istek(ad, govde, y).then(function (c2) { return c2.durum === 401 ? kopruIsleMedi(k, c2) : c2; });
        });
      });
    }).then(function (c) {
      if (c.durum !== 200 || !c.govde || typeof c.govde !== 'object') throw new Error('rpc_' + c.durum);
      return c.govde;
    });
  }

  // Butun yazmalar: api.yaz(eylem, parametreler).
  function yaz(eylem, params, token, cift) {
    return rpc('yaz', { p_eylem: eylem, p_params: params }, token, cift);
  }

  // Kaydin yeri ciftlik basina ('' = pilot): 'vt' ise yazmalar da buradan gecer. Yalniz sunucu yanitindan ogrenilir.
  function kayitYerleri() {
    try { return JSON.parse(localStorage.getItem(KAYIT_YERI_ANAHTARI)) || {}; } catch (e) { return {}; }
  }

  function kayitYeri(cift) { return kayitYerleri()[cift || 'pilot'] === 'vt' ? 'vt' : 'sheet'; }

  function kayitYeriKaydet(cift, deger) {
    if ((deger === 'vt') === (kayitYeri(cift) === 'vt')) return;
    var d = kayitYerleri();
    if (deger === 'vt') d[cift || 'pilot'] = 'vt'; else delete d[cift || 'pilot'];
    try { localStorage.setItem(KAYIT_YERI_ANAHTARI, JSON.stringify(d)); } catch (e) { /* yoksay */ }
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
    rpc: rpc, yaz: yaz, kaynak: kaynak, kaynakKaydet: kaynakKaydet, kayitYeri: kayitYeri, kayitYeriKaydet: kayitYeriKaydet,
    oturumSil: oturumSil, farkYollari: farkYollari
  };
})();
