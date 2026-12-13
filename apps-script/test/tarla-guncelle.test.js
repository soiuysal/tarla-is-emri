const test = require('node:test');
const assert = require('node:assert');
const { yukle } = require('./yukle.js');

const g = yukle(['veri/Sabitler.gs', 'platform/Yardimci.gs', 'tarlalar/Geometri.gs', 'tarlalar/TarlaKaynak.gs', 'tarlalar/EylemTarlaGuncelle.gs']);
const baslik = JSON.parse(JSON.stringify(g.BASLIKLAR.Tarlalar));

test('tarlaGuncelleDogrula_: tarla_id zorunlu', () => {
  assert.strictEqual(g.tarlaGuncelleDogrula_({ koy: 'Evrese' }).hata, 'tarla_gerekli');
  assert.strictEqual(g.tarlaGuncelleDogrula_({ tarla_id: '  ', koy: 'x' }).hata, 'tarla_gerekli');
});

test('tarlaGuncelleDogrula_: hic alan yoksa degisiklik_yok', () => {
  assert.strictEqual(g.tarlaGuncelleDogrula_({ tarla_id: 'T109' }).hata, 'degisiklik_yok');
});

test('tarlaGuncelleDogrula_: yalniz gelen alanlar temizlenerek doner', () => {
  const s = g.tarlaGuncelleDogrula_({ tarla_id: 'T109', koy: ' Evreşe ', ada: ' 101 ', parsel: '7' });
  assert.strictEqual(s.ok, true);
  assert.strictEqual(s.tarlaId, 'T109');
  assert.deepStrictEqual(JSON.parse(JSON.stringify(s.alanlar)), { koy: 'Evreşe', ada: '101', parsel: '7' });
});

test('tarlaGuncelleDogrula_: bos metin alani temizler (mahsul)', () => {
  const s = g.tarlaGuncelleDogrula_({ tarla_id: 'T109', mahsul: '' });
  assert.strictEqual(s.ok, true);
  assert.deepStrictEqual(JSON.parse(JSON.stringify(s.alanlar)), { mahsul: '' });
});

test('tarlaGuncelleDogrula_: cok uzun deger reddedilir', () => {
  assert.strictEqual(g.tarlaGuncelleDogrula_({ tarla_id: 'T109', koy: 'x'.repeat(61) }).hata, 'alan_gecersiz');
  assert.strictEqual(g.tarlaGuncelleDogrula_({ tarla_id: 'T109', ada: 'x'.repeat(21) }).hata, 'alan_gecersiz');
});

test('tarlaGuncelleDogrula_: izinli olmayan alanlar yok sayilir (ad, alan_da, geometri, ic_not)', () => {
  const s = g.tarlaGuncelleDogrula_({ tarla_id: 'T109', koy: 'A', ad: 'Baska', alan_da: 99, geometri: {}, ic_not: 'x' });
  assert.deepStrictEqual(JSON.parse(JSON.stringify(s.alanlar)), { koy: 'A' });
});

test('tarlaGuncelleUygula_: yalniz uygulama tarlasi guncellenir, satir kopyada degisir', () => {
  const satir = new Array(baslik.length).fill('');
  satir[baslik.indexOf('tarla_id')] = 'T109';
  satir[baslik.indexOf('kaynak')] = 'uygulama';
  const sonuc = g.tarlaGuncelleUygula_(baslik, satir, { koy: 'Evreşe', parsel: '7' });
  assert.strictEqual(sonuc.ok, true);
  assert.strictEqual(sonuc.satir[baslik.indexOf('koy')], 'Evreşe');
  assert.strictEqual(sonuc.satir[baslik.indexOf('parsel')], '7');
  assert.strictEqual(satir[baslik.indexOf('koy')], '');

  const xfarm = satir.slice();
  xfarm[baslik.indexOf('kaynak')] = '';
  assert.strictEqual(g.tarlaGuncelleUygula_(baslik, xfarm, { koy: 'A' }).hata, 'tarla_kaynakli');
});
