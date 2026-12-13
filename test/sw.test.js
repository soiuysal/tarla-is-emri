// Yayin sonrasi karisik surum: sunucu dosyalari 10 dakika tarayici
// onbelleginde tutturur (max-age=600). Service worker uygulamanin kendi
// dosyalarini sunucuya sormazsa yeni sayfa eski betikle calisir.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const KAPSAM = 'https://ornek.github.io/uygulama/';

function kur() {
  const dinleyiciler = {};
  const istekler = [];
  let eklenen = [];
  const onbellek = { addAll: (liste) => { eklenen = liste; return Promise.resolve(); }, put: () => {} };
  const ctx = vm.createContext({
    console,
    self: {
      registration: { scope: KAPSAM },
      addEventListener: (ad, f) => { dinleyiciler[ad] = f; },
      skipWaiting: () => {},
      clients: { claim: () => {} }
    },
    caches: { open: () => Promise.resolve(onbellek), keys: () => Promise.resolve([]), match: () => Promise.resolve(null) },
    Request: function (adres, secenek) { this.url = adres; this.cache = secenek && secenek.cache; },
    fetch: (istek, secenek) => {
      istekler.push({ url: istek.url, cache: secenek && secenek.cache });
      return Promise.resolve({ ok: true, clone: () => ({}) });
    }
  });
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'web', 'sw.js'), 'utf8'), ctx);
  return {
    istekler,
    eklenen: () => eklenen,
    kurulum: async () => {
      let bekle;
      dinleyiciler.install({ waitUntil: (p) => { bekle = p; } });
      await bekle;
    },
    getir: async (url) => {
      let yanit;
      dinleyiciler.fetch({ request: { url, method: 'GET', headers: { has: () => false } }, respondWith: (p) => { yanit = p; } });
      await yanit;
    }
  };
}

test('uygulamanin kendi dosyalari her seferinde sunucuya sorulur', async () => {
  const o = kur();
  await o.getir(KAPSAM + 'js/uygulama/baslat.js');
  await o.getir(KAPSAM + 'index.html');
  assert.deepStrictEqual(o.istekler.map((i) => i.cache), ['no-cache', 'no-cache']);
});

test('dis kaynaklar (harita karolari, kutuphaneler) normal onbellegi kullanir', async () => {
  const o = kur();
  await o.getir('https://unpkg.com/leaflet@1.9.4/dist/leaflet.js');
  assert.strictEqual(o.istekler[0].cache, undefined);
});

test('yeni surum kurulurken dosyalar tarayici onbelleginden alinmaz', async () => {
  const o = kur();
  await o.kurulum();
  assert.ok(o.eklenen().length > 10);
  assert.ok(o.eklenen().every((i) => i.cache === 'reload'));
});
