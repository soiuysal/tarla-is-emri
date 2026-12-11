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

  function get(action, ekParams) {
    var t0 = performance.now();
    var etiket = action + (ekParams && ekParams.tumu ? '(tumu)' : '');
    return fetch(getUrl(action, ekParams)).then(function (r) { return r.json(); }).then(function (y) {
      olcKaydet(etiket, t0, y && y.ok ? '' : 'hata');
      return y;
    }, function (e) { olcKaydet(etiket, t0, 'ag-hatasi'); throw e; });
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
