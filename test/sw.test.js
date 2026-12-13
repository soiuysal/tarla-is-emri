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
  const yazilan = [];
  const onbellek = { addAll: (liste) => { eklenen = liste; return Promise.resolve(); }, put: (istek) => { yazilan.push(istek.url); } };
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
    yazilan,
    getir: async (url, basliklar = [], method = 'GET') => {
      let yanit;
      dinleyiciler.fetch({ request: { url, method, headers: { has: (ad) => basliklar.includes(ad) } }, respondWith: (p) => { yanit = p; } });
      await yanit;
      await new Promise((r) => setImmediate(r));
      return yanit !== undefined;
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

// Gizlilik (docs/features/09-finance.md 9.1, 9.7): kimlik baslikli istekler
// (yonetici veritabani) ve sunucu API'si cihaz onbellegine hic yazilmaz.
test('kimlik baslikli istekler onbellege yazilmaz ve araya girilmez', async () => {
  for (const baslik of ['authorization', 'apikey']) {
    const o = kur();
    const araya = await o.getir('https://ornek.supabase.co/rest/v1/tablo?select=*', [baslik]);
    assert.strictEqual(araya, false, baslik);
    assert.deepStrictEqual(o.yazilan, [], baslik);
  }
});

// Okuma kopyasi (08 §8.5): rpc ve oturum yenileme POST ve apikey baslikli; hic araya girilmez.
test('veritabani rpc ve oturum yenileme istekleri onbellege yazilmaz', async () => {
  for (const url of ['https://ornek.supabase.co/rest/v1/rpc/durum', 'https://ornek.supabase.co/auth/v1/token?grant_type=refresh_token']) {
    const o = kur();
    assert.strictEqual(await o.getir(url, ['apikey', 'authorization'], 'POST'), false, url);
    assert.strictEqual(await o.getir(url, ['apikey']), false, url);
    assert.deepStrictEqual(o.yazilan, [], url);
  }
});

test('sunucu API istekleri onbellege yazilmaz', async () => {
  const o = kur();
  assert.strictEqual(await o.getir('https://script.google.com/macros/s/X/exec?action=durum'), false);
  assert.deepStrictEqual(o.yazilan, []);
});

test('basliksiz dis kaynak (harita karosu) cevrimdisi icin onbellege yazilir', async () => {
  const o = kur();
  await o.getir('https://tile.openstreetmap.org/1/1/1.png');
  assert.deepStrictEqual(o.yazilan, ['https://tile.openstreetmap.org/1/1/1.png']);
});
