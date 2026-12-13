// HavaGetir modulu icin testler: fetch+dogrulama, hava-widget.js ve hava.js
// arasinda paylasilan tek ortak nokta (CLAUDE.md "HavaYardimci"nin saf kalmasi
// icin ag kodu ayri dosyada). Calistirma: node --test test/
const test = require('node:test');
const assert = require('node:assert');

global.HavaYardimci = require('../web/js/hava/hava-yardimci.js');
const HavaGetir = require('../web/js/hava/hava-getir.js');

test('getir: basarili ve gecerli yanitta veriyi dondurur', async () => {
  global.fetch = async () => ({
    ok: true,
    json: async () => ({ current_weather: { temperature: 10, windspeed: 5, winddirection: 0, weathercode: 0 } })
  });
  const veri = await HavaGetir.getir(40.4, 26.6);
  assert.strictEqual(veri.current_weather.temperature, 10);
});

test('getir: HTTP hatasinda reddeder', async () => {
  global.fetch = async () => ({ ok: false, status: 500 });
  await assert.rejects(() => HavaGetir.getir(40.4, 26.6));
});

test('getir: gecersiz/eksik yanitta reddeder', async () => {
  global.fetch = async () => ({ ok: true, json: async () => ({}) });
  await assert.rejects(() => HavaGetir.getir(40.4, 26.6));
});
