// Apps Script Web App ile iletisim (CLAUDE.md bolum 4 - teknik notlar).
// GET: query string. POST: text/plain govde icinde JSON (CORS preflight
// olusmasin diye). Hata durumunda da HTTP 200 doner, govde {ok:false,...}.

var Api = (function () {
  function getUrl(action, ekParams) {
    var p = new URLSearchParams(ekParams || {});
    p.set('action', action);
    p.set('token', Oturum.token());
    return AYARLAR_CONFIG.API_URL + '?' + p.toString();
  }

  function get(action, ekParams) {
    return fetch(getUrl(action, ekParams)).then(function (r) { return r.json(); });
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
