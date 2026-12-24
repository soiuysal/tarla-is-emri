import { test } from 'node:test';
import assert from 'node:assert/strict';
import { maliyetAciklamasi } from '../../../web/js/finans/rapor/para-maliyeti-metin.js';

const TEMEL = { yillik: 40.2, krediPayi: 30, krediFaizi: 50, krediTutari: 300000, odenen: 1000000, mevduatNet: 36, mevduatBrut: 45, stopaj: 20, hafta: '2026-11-06' };

test('kredi varsa: pay, kredi faizi, mevduat ve hesap satiri', () => {
  const c = maliyetAciklamasi(TEMEL);
  assert.equal(c.length, 4);
  assert.match(c[0], /Kredi payı: %30/);
  assert.match(c[2], /32 günlük hesapta faiziyle yenilenirdi/);
  assert.match(c[2], /TCMB.*%45.*her yenilemede %20,0 stopaj/);
  assert.match(c[3], /= %40,2$/);
});

test('kredi yoksa yalniz mevduat anlatilir', () => {
  const c = maliyetAciklamasi({ ...TEMEL, yillik: 36, krediPayi: 0, krediFaizi: null, krediTutari: 0 });
  assert.equal(c.length, 2);
  assert.match(c[0], /kredi yok/);
});
