import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  TABAN_BIRIMLERI, STOK_BIRIMLERI, PAKET_BIRIMLERI,
  birimNormal, birimCarpani, alimBirimleri, stokMiktari,
} from '../../../web/js/finans/ortak/birim.js';
import { CARPAN_ORNEKLERI } from '../birim-ornekleri.mjs';

test('birim listeleri', () => {
  assert.deepEqual(TABAN_BIRIMLERI, ['kg', 'L', 'adet', 'da', 'saat']);
  assert.deepEqual(STOK_BIRIMLERI, ['kg', 'L', 'adet']);
  assert.deepEqual(PAKET_BIRIMLERI, ['çuval', 'bidon', 'kutu', 'paket']);
});

test('birimNormal: SQL birim_normal ile ayni takma adlar', () => {
  const beklenen = {
    lt: 'L', Lt: 'L', l: 'L', litre: 'L',
    kilo: 'kg', Kg: 'kg', KG: 'kg', ad: 'adet', Adet: 'adet',
    'çuval': 'çuval', Çuval: 'çuval', ÇUVAL: 'çuval', Bidon: 'bidon', KUTU: 'kutu', Paket: 'paket',
    ' kg ': 'kg', ton: 'ton', demet: 'demet', ' demet ': 'demet', da: 'da',
  };
  for (const [girdi, cikti] of Object.entries(beklenen)) assert.equal(birimNormal(girdi), cikti, girdi);
  assert.equal(birimNormal(null), null);
  assert.equal(birimNormal(undefined), null);
});

test('birimCarpani: SQL ile paylasilan ornekler', () => {
  for (const o of CARPAN_ORNEKLERI) {
    assert.equal(birimCarpani(o.birim, o.taban, o.paket), o.carpan, JSON.stringify(o));
  }
  assert.equal(birimCarpani(null, 'kg', null), null);
  assert.equal(birimCarpani('kg', null, null), null);
});

test('alimBirimleri', () => {
  assert.deepEqual(alimBirimleri('kg'), ['kg', 'ton', 'çuval', 'paket']);
  assert.deepEqual(alimBirimleri('L'), ['L', 'bidon', 'kutu', 'paket']);
  assert.deepEqual(alimBirimleri('adet'), ['adet', 'kutu', 'paket']);
  const hepsi = ['kg', 'ton', 'L', 'adet', 'da', 'saat', 'çuval', 'bidon', 'kutu', 'paket'];
  assert.deepEqual(alimBirimleri(null), hepsi);
  assert.deepEqual(alimBirimleri('saat'), hepsi);
  assert.deepEqual(alimBirimleri('lt'), ['L', 'bidon', 'kutu', 'paket']);
});

test('stokMiktari', () => {
  assert.equal(stokMiktari(20, 'bidon', 'L', 5), 100);
  assert.equal(stokMiktari(10, 'ton', 'kg', null), 10000);
  assert.equal(stokMiktari(5, 'çuval', 'kg', null), null);
  assert.equal(stokMiktari(null, 'kg', 'kg', null), null);
});
