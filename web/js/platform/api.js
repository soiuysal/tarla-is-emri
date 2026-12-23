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

  function getUrl(action, ekParams) {
    var p = new URLSearchParams(ekParams || {});
    p.set('action', action);
    p.set('token', Oturum.token());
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
    if (ekParams.baslangic) p.p_baslangic = String(ekParams.baslangic);
    if (ekParams.bitis) p.p_bitis = String(ekParams.bitis);
    if (ekParams.tarla_id) p.p_tarla_id = String(ekParams.tarla_id);
    return p;
  }

  function kaynakIsle(action, y) {
    if (!y || !y.ok) return;
    if (action === 'durum' && y.okuma_kaynagi) Veritabani.kaynakKaydet(y.okuma_kaynagi);
    if (yoneticiOkumasi(action) && y.yonetici_okuma_kaynagi) Veritabani.kaynakKaydet(y.yonetici_okuma_kaynagi, 'yonetici');
  }

  function vtGet(action, ekParams) {
    var t0 = performance.now();
    var etiket = action + '[vt]' + (ekParams && ekParams.tumu ? '(tumu)' : '');
    var params = rpcParametreleri(ekParams);
    var gun = istanbulGunu();
    var anahtar = action + '|' + JSON.stringify(params) + '|' + gun;
    // Yonetici sekmelerinin kiri soforun okumasini etkilemez; yonetici okumalari hepsine bakar.
    var tazelik = yoneticiOkumasi(action) ? 'kopya_guncel_yonetici' : 'kopya_guncel';
    return Veritabani.rpc('degisiklik_no', {}).then(function (d) {
      // Kopya guncel degilse (itme basarisiz, denetci durdu) onbellek de kopya da kullanilmaz.
      if (!d || d.ok !== true || !d.no || d[tazelik] !== true) throw new Error('degisiklik_no');
      var nolar = OKUMA_KAPILARI[action].map(function (k) { return d.no[k]; }).join(',');
      var kayit = vtOnbellek[anahtar];
      if (kayit && kayit.nolar === nolar && Date.now() - kayit.zaman < VT_ONBELLEK_MS) return JSON.parse(kayit.metin);
      return Veritabani.rpc(action, params).then(function (y) {
        if (!y || y.ok !== true || y.kopya_guncel !== true) throw new Error('kopya');
        Object.keys(vtOnbellek).forEach(function (k) { if (k.slice(-gun.length) !== gun) delete vtOnbellek[k]; });
        vtOnbellek[anahtar] = { metin: JSON.stringify(y), zaman: Date.now(), nolar: nolar };
        return y;
      });
    }).then(function (y) {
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
    var kaynak = OKUMA_KAPILARI[action] && typeof Veritabani !== 'undefined'
      ? Veritabani.kaynak(yoneticiOkumasi(action) ? 'yonetici' : undefined) : null;
    if (kaynak && kaynak === Veritabani.KOPYA) return vtGet(action, ekParams);
    return sheetGet(action, ekParams).then(function (y) {
      if (kaynak) kaynakIsle(action, y);
      if (kaynak === 'golge') golgeKarsilastir(action, ekParams, y);
      return y;
    });
  }

  function post(action, params, token) {
    var govde = Object.assign({ action: action, token: token !== undefined ? token : Oturum.token() }, params || {});
    return fetch(AYARLAR_CONFIG.API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(govde)
    }).then(function (r) { return r.json(); });
  }

  function getGenel(action, ekParams) {
    var p = new URLSearchParams(ekParams || {});
    p.set('action', action);
    return fetch(AYARLAR_CONFIG.API_URL + '?' + p.toString()).then(function (r) { return r.json(); });
  }

  function postGenel(action, params) {
    var govde = Object.assign({ action: action }, params || {});
    return fetch(AYARLAR_CONFIG.API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(govde)
    }).then(function (r) { return r.json(); });
  }

  return { get: get, post: post, getGenel: getGenel, postGenel: postGenel };
})();
