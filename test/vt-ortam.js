// Veritabani okuma testleri icin ortak sahte ortam: sahte fetch (Apps Script,
// oturum yenileme, rpc), sahte localStorage, ayarlanabilir saat. api.js ve
// veritabani.js index.html sirasiyla ayni vm baglamina yuklenir.
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const API_URL = 'https://script.google.com/macros/s/X/exec';
// 2026-12-14 12:00 Istanbul (UTC+3).
const BASLANGIC = Date.UTC(2026, 11, 14, 9, 0, 0);

const cevap = (govde, status = 200) => ({ status, govde });

function kur(o = {}) {
  // ortakDepo: ayni tarayicidaki iki sekme gibi ayni localStorage nesnesi.
  const depo = o.ortakDepo || Object.assign({}, o.depo);
  const istekler = [];
  const saat = { simdi: o.simdi || BASLANGIC };
  let token = o.token || 'tokA';
  let erisimNo = 0;
  class SahteDate extends Date {
    constructor(...a) { if (a.length) super(...a); else super(saat.simdi); }
    static now() { return saat.simdi; }
  }
  const y = Object.assign({
    // Apps Script: GET eylemleri ve POST oturum_koprusu.
    as: (eylem) => {
      if (eylem === 'oturum_koprusu') {
        erisimNo += 1;
        return cevap({ ok: true, erisim: 'erisim' + erisimNo, yenileme: 'yenileme' + erisimNo, bitis_ms: saat.simdi + 3600000, ciftlik_kodu: 'C1' });
      }
      return cevap({ ok: true, kaynak: 'as', eylem, okuma_kaynagi: o.asKaynak || 'sheet', is_emirleri: [], tarlalar: [] });
    },
    yenile: () => cevap({ access_token: 'yenilenmis', refresh_token: 'yeniyenileme', expires_at: Math.floor(saat.simdi / 1000) + 3600 }),
    rpc: (ad) => {
      if (ad === 'degisiklik_no') return cevap({ ok: true, kopya_guncel: true, no: { tarlalar: 1, isler: 1, konum: 1, makineler: 1, ayarlar: 1, ekip: 1 } });
      if (ad === 'golge_fark') return cevap({ ok: true });
      return cevap({ ok: true, kaynak: 'vt', eylem: ad, okuma_kaynagi: 'supabase', kopya_guncel: true, is_emirleri: [], tarlalar: [] });
    }
  }, o.yanitlar);

  const fetch = (url, sec = {}) => {
    const govde = sec.body ? JSON.parse(sec.body) : null;
    const kayit = { url, method: sec.method || 'GET', headers: sec.headers || {}, govde };
    istekler.push(kayit);
    let r;
    try {
      if (url.startsWith(API_URL)) {
        const eylem = kayit.method === 'POST' ? govde.action : new URL(url).searchParams.get('action');
        r = y.as(eylem, kayit);
      } else if (url.includes('/auth/v1/token')) {
        r = y.yenile(kayit);
      } else if (url.includes('/rest/v1/rpc/')) {
        r = y.rpc(url.split('/rest/v1/rpc/')[1], govde, kayit);
      } else {
        r = new Error('beklenmeyen adres');
      }
    } catch (e) { r = e; }
    if (r instanceof Error) return Promise.reject(r);
    return Promise.resolve({ status: r.status, ok: r.status >= 200 && r.status < 300, json: () => Promise.resolve(r.govde) });
  };

  const ctx = vm.createContext({
    console, URLSearchParams, Intl, setTimeout, clearTimeout,
    Date: SahteDate,
    performance: { now: () => 0 },
    location: { search: '' },
    window: { location: { search: o.arama || '' } },
    AYARLAR_CONFIG: { API_URL },
    localStorage: {
      getItem: (k) => (k in depo ? depo[k] : null),
      setItem: (k, v) => { depo[k] = String(v); },
      removeItem: (k) => { delete depo[k]; }
    },
    fetch
  });
  if (!o.gercekOturum) ctx.Oturum = { token: () => token, cift: () => '' };
  const dosyalar = (o.gercekOturum ? ['platform/oturum.js'] : []).concat(o.veritabaniYok ? ['platform/api.js'] : ['platform/api.js', 'platform/veritabani.js']);
  dosyalar.forEach((f) => {
    vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'web', 'js', f), 'utf8'), ctx, { filename: f });
  });
  return {
    ctx, depo, istekler, saat, y,
    tokenDegistir: (t) => { token = t; },
    temizle: () => { istekler.length = 0; },
    rpcAdlari: () => istekler.filter((i) => i.url.includes('/rest/v1/rpc/')).map((i) => i.url.split('/rpc/')[1]),
    kopruSayisi: () => istekler.filter((i) => i.method === 'POST' && i.govde && i.govde.action === 'oturum_koprusu').length,
    asGetSayisi: () => istekler.filter((i) => i.url.startsWith(API_URL) && i.method === 'GET').length
  };
}

// Arka plan islerinin (golge karsilastirmasi) bitmesi icin birkac tur bekler.
const bekle = async (n = 20) => { for (let i = 0; i < n; i++) await new Promise((r) => setImmediate(r)); };

module.exports = { kur, cevap, bekle, API_URL, BASLANGIC };
