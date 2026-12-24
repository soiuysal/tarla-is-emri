// Apps Script Web App ile iletisim (CLAUDE.md bolum 4 - teknik notlar).
// GET: query string. POST: text/plain govde icinde JSON (CORS preflight
// olusmasin diye). Hata durumunda da HTTP 200 doner, govde {ok:false,...}.

var Api = (function () {
  // Sure olcumu: adrese ?olc=1 eklenince ekranin sol altinda her istegin
  // suresi gorunur (yavaslik teshisi icin). Kapaliyken hicbir sey yapmaz.
  var OLC = /[?&]olc=1/.test(location.search);
  var olcSatirlari = [];
  function olcKaydet(action, t0, sonuc) {
    if (!OLC) return;
    var ms = Math.round(performance.now() - t0);
    olcSatirlari.push(action + ' ' + ms + ' ms' + (sonuc ? ' ' + sonuc : ''));
    if (olcSatirlari.length > 10) olcSatirlari.shift();
    var el = document.getElementById('olc-panel');
    if (!el) {
      el = document.createElement('pre');
      el.id = 'olc-panel';
      el.style.cssText = 'position:fixed;left:4px;bottom:4px;z-index:99999;margin:0;padding:6px 8px;' +
        'background:rgba(0,0,0,.8);color:#fff;font:12px/1.3 monospace;border-radius:6px;pointer-events:none';
      document.body.appendChild(el);
    }
    el.textContent = olcSatirlari.join('\n');
    if (window.console) console.log('[olc]', action, ms + ' ms', sonuc || '');
  }

  function getUrl(action, ekParams, genel) {
    var p = new URLSearchParams(ekParams || {});
    p.set('action', action);
    if (!genel) p.set('token', Oturum.token());
    if (Oturum.cift()) p.set('cift', Oturum.cift());
    return AYARLAR_CONFIG.API_URL + '?' + p.toString();
  }

  function sheetGet(action, ekParams) {
    var t0 = performance.now();
    var etiket = action + (ekParams && ekParams.tumu ? '(tumu)' : '');
    return fetch(getUrl(action, ekParams)).then(function (r) { return r.json(); }).then(function (y) {
      olcKaydet(etiket, t0, y && y.ok ? '' : 'hata');
      return y;
    }, function (e) { olcKaydet(etiket, t0, 'ag-hatasi'); throw e; });
  }

  // ---- Kayit yeri veritabani ('vt') ----
  // Bunlar disinda her istek veritabanina gider: dosya Drive'da, oturumu Apps Script acar.
  var APPS_SCRIPT_EYLEMLERI = ['oturum_koprusu', 'bakim_resim', 'makine_ruhsat', 'makine_kilavuz'];
  // Oturum reddi (hicbir sey yazilmadi): kararini Apps Script versin. Diger ok:false yanitlari kesindir.
  var OTURUM_REDLERI = ['yetkisiz', 'ciftlik_sec', 'kayit_yeri'];

  function kayitVtMi(action, cift) {
    return typeof Veritabani !== 'undefined' && APPS_SCRIPT_EYLEMLERI.indexOf(action) < 0 && Veritabani.kayitYeri(cift) === 'vt';
  }

  // Red ise hata firlatir: cagiran Apps Script'e duser. 'kayit_yeri': kayit Sheet'e donmus.
  function redDenetle(y, cift) {
    if (!y || y.ok || OTURUM_REDLERI.indexOf(y.hata) < 0) return y;
    if (y.hata === 'kayit_yeri') Veritabani.kayitYeriKaydet(cift, null);
    throw new Error(y.hata);
  }

  // ---- Okuma kopyasi yonlendirmesi (docs/features/08-offline-pwa.md 8.5) ----
  // durum ve tarlalar okuma_kaynagi'na, YONETICI_OKUMALARI ayri anahtara
  // (yonetici_okuma_kaynagi) bakar. Degerler: sheet = Apps Script; golge =
  // Apps Script + arka planda kopya karsilastirmasi (yalniz anahtar yollari);
  // Veritabani.KOPYA = kopya, guncel degilse ya da hata olursa Apps Script.
  // Deger: kapi degisiklik numaralari (onbellek gecerliligi).
  var OKUMA_KAPILARI = {
    durum: ['isler', 'konum', 'makineler', 'ayarlar', 'tarlalar', 'ekip'],
    tarlalar: ['tarlalar'],
    makine_listesi: ['makineler', 'ayarlar'],
    bakim_ozet: ['makineler', 'ayarlar'],
    is_secenekleri: ['isler', 'makineler', 'ekip', 'ayarlar'],
    tarla_isleri: ['isler', 'makineler', 'tarlalar', 'ayarlar']
  };
  var YONETICI_OKUMALARI = ['makine_listesi', 'bakim_ozet', 'is_secenekleri', 'tarla_isleri'];
  var GOLGE_YOKSAY = { makine_listesi: ['foto'] }; // fotograf yalniz Apps Script'te
  var VT_ONBELLEK_MS = 300000;
  var vtOnbellek = {}; // anahtar (eylem|parametre|Istanbul gunu) -> {metin, zaman, nolar}
  var istanbulGunBicimi = null;

  // "Bugun" Europe/Istanbul; api.js arayuz yardimcilarindan once yuklendigi icin yerel.
  function istanbulGunu() {
    if (!istanbulGunBicimi) istanbulGunBicimi = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Istanbul' });
    return istanbulGunBicimi.format(Date.now());
  }

  function yoneticiOkumasi(action) { return YONETICI_OKUMALARI.indexOf(action) >= 0; }

  function rpcParametreleri(ekParams) {
    var p = {};
    if (!ekParams) return p;
    if (ekParams.tumu) p.p_tumu = true;
    ['baslangic', 'bitis', 'tarla_id', 'is_id', 'makine_id', 'plan_id'].forEach(function (k) {
      if (ekParams[k]) p['p_' + k] = String(ekParams[k]);
    });
    return p;
  }

  function kaynakIsle(action, y) {
    if (!y || !y.ok || typeof Veritabani === 'undefined') return;
    if (action === 'durum') Veritabani.kayitYeriKaydet(Oturum.cift(), y.kayit_yeri);
    if (Oturum.cift()) return; // okuma anahtarlari pilotundur
    if (action === 'durum' && y.okuma_kaynagi) Veritabani.kaynakKaydet(y.okuma_kaynagi);
    if (yoneticiOkumasi(action) && y.yonetici_okuma_kaynagi) Veritabani.kaynakKaydet(y.yonetici_okuma_kaynagi, 'yonetici');
  }

  // kayitVt: kayit veritabaninda; tazelik sorulmaz, ok:false yaniti kesindir (oturum reddi haric).
  function vtGet(action, ekParams, kayitVt) {
    var t0 = performance.now();
    var etiket = action + '[vt]' + (ekParams && ekParams.tumu ? '(tumu)' : '');
    var params = rpcParametreleri(ekParams);
    var gun = istanbulGunu();
    var anahtar = action + '|' + JSON.stringify(params) + '|' + gun;
    // Yonetici sekmelerinin kiri soforun okumasini etkilemez; yonetici okumalari hepsine bakar.
    var tazelik = yoneticiOkumasi(action) ? 'kopya_guncel_yonetici' : 'kopya_guncel';
    var oku = !OKUMA_KAPILARI[action] ? Veritabani.rpc(action, params).then(function (y) { return redDenetle(y, Oturum.cift()); }) : Veritabani.rpc('degisiklik_no', {}).then(function (d) {
      if (kayitVt && d && d.ok === true && d.kayit_yeri !== 'vt') redDenetle({ hata: 'kayit_yeri' }, Oturum.cift());
      // Kopya guncel degilse (itme basarisiz, denetci durdu) onbellek de kopya da kullanilmaz.
      if (!d || d.ok !== true || !d.no || (!kayitVt && d[tazelik] !== true)) throw new Error('degisiklik_no');
      var nolar = OKUMA_KAPILARI[action].map(function (k) { return d.no[k]; }).join(',');
      var kayit = vtOnbellek[anahtar];
      if (kayit && kayit.nolar === nolar && Date.now() - kayit.zaman < VT_ONBELLEK_MS) return JSON.parse(kayit.metin);
      return Veritabani.rpc(action, params).then(function (y) {
        if (kayitVt && y.ok !== true) return redDenetle(y, Oturum.cift());
        if (!y || y.ok !== true || (!kayitVt && y.kopya_guncel !== true)) throw new Error('kopya');
        Object.keys(vtOnbellek).forEach(function (k) { if (k.slice(-gun.length) !== gun) delete vtOnbellek[k]; });
        vtOnbellek[anahtar] = { metin: JSON.stringify(y), zaman: Date.now(), nolar: nolar };
        return y;
      });
    });
    return oku.then(function (y) {
      olcKaydet(etiket, t0, '');
      kaynakIsle(action, y);
      return y;
    }, function () {
      olcKaydet(etiket, t0, 'yedek');
      return sheetGet(action, ekParams).then(function (y) { kaynakIsle(action, y); return y; });
    });
  }

  // Arka planda: ayni okumayi kopyadan yapar, farkli anahtar yollarini bildirir. Hata yutulur.
  function golgeKarsilastir(action, ekParams, y) {
    if (!y || y.ok !== true) return;
    var t0 = performance.now();
    var etiket = action + '[golge]';
    var onceki = JSON.parse(JSON.stringify(y));
    Veritabani.rpc(action, rpcParametreleri(ekParams)).then(function (v) {
      olcKaydet(etiket, t0, v && v.ok ? '' : 'hata');
      if (!v || v.ok !== true || v.kopya_guncel === false) return;
      var yollar = Veritabani.farkYollari(onceki, v, GOLGE_YOKSAY[action]).slice(0, 20);
      if (yollar.length) return Veritabani.rpc('golge_fark', { p_eylem: action, p_yollar: yollar });
    }).catch(function () { /* golge yalniz gozlem: kullaniciya yansimaz */ });
  }

  function get(action, ekParams) {
    if (kayitVtMi(action, Oturum.cift())) return vtGet(action, ekParams, true);
    var kaynak = OKUMA_KAPILARI[action] && typeof Veritabani !== 'undefined'
      ? Veritabani.kaynak(yoneticiOkumasi(action) ? 'yonetici' : undefined) : null;
    if (kaynak && kaynak === Veritabani.KOPYA) return vtGet(action, ekParams);
    return sheetGet(action, ekParams).then(function (y) {
      if (kaynak) kaynakIsle(action, y);
      if (kaynak === 'golge') golgeKarsilastir(action, ekParams, y);
      return y;
    });
  }

  // cift: kuyruktaki istek eklendigi ciftlige gider; verilmezse simdiki.
  function post(action, params, token, cift) {
    if (token === undefined) token = Oturum.token();
    if (cift === undefined) cift = Oturum.cift();
    params = Object.assign({}, params);
    // Yaniti kaybolan istek ikinci yoldan ayni kimlikle gider, iki kez islenmez.
    if (!params.istemci_islem_id && action !== 'konum' && action !== 'oturum_koprusu') {
      params.istemci_islem_id = action + '-' + Date.now() + '-' + Math.random().toString(36).slice(2);
    }
    var yedek = function () { return sheetPost(action, params, token, cift); };
    if (!kayitVtMi(action, cift)) return yedek();
    var t0 = performance.now();
    return Veritabani.yaz(action, params, token, cift).then(function (y) {
      vtOnbellek = {};
      redDenetle(y, cift);
      olcKaydet(action + '[vt]', t0, y.ok ? '' : 'hata');
      return y;
    }).catch(function () { olcKaydet(action + '[vt]', t0, 'yedek'); return yedek(); });
  }

  function sheetPost(action, params, token, cift) {
    var govde = Object.assign({ action: action }, token !== null ? { token: token } : {}, cift ? { cift: cift } : {}, params);
    return fetch(AYARLAR_CONFIG.API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(govde)
    }).then(function (r) { return r.json(); });
  }

  // Kimliksiz istekler (giris ekrani).
  function getGenel(action, ekParams) {
    return fetch(getUrl(action, ekParams, true)).then(function (r) { return r.json(); });
  }

  function postGenel(action, params) { return sheetPost(action, params, null, Oturum.cift()); }

  // Kayit veritabaninda mi (son sunucu yanitina gore): yalniz orada calisan ekranlar icin.
  function kayitVt() { return kayitVtMi('', Oturum.cift()); }

  return { get: get, post: post, kayitVt: kayitVt, getGenel: getGenel, postGenel: postGenel };
})();
