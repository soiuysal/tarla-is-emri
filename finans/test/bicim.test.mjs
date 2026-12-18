import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Bicim } from '../../web/js/finans/ortak/bicim.js';

test('paraStr: Turkce binlik ve ondalik, TL eki', () => {
  assert.equal(Bicim.paraStr(1234.5), '1.234,50 TL');
  assert.equal(Bicim.paraStr(0), '0,00 TL');
  assert.equal(Bicim.paraStr(-250), '-250,00 TL');
  assert.equal(Bicim.paraStr(1234567.891), '1.234.567,89 TL');
  assert.equal(Bicim.paraStr('600000'), '600.000,00 TL');
});

test('paraStr: bos ve gecersiz deger tire doner', () => {
  assert.equal(Bicim.paraStr(null), '-');
  assert.equal(Bicim.paraStr(undefined), '-');
  assert.equal(Bicim.paraStr('abc'), '-');
});

test('sayiStr: varsayilan 1 hane, Turkce ondalik', () => {
  assert.equal(Bicim.sayiStr(758.7), '758,7');
  assert.equal(Bicim.sayiStr(1000), '1.000,0');
  assert.equal(Bicim.sayiStr(0.28, 2), '0,28');
  assert.equal(Bicim.sayiStr(null), '-');
});

test('tarihStr: ISO tarihi gg.aa.yyyy yapar', () => {
  assert.equal(Bicim.tarihStr('2026-12-06'), '06.12.2026');
  assert.equal(Bicim.tarihStr('2026-09-01'), '01.09.2026');
  assert.equal(Bicim.tarihStr('2026-12-06T10:15:00+03:00'), '06.12.2026');
  assert.equal(Bicim.tarihStr(null), '-');
});

test('sayiyiOku: Turkce girilen sayiyi cozer', () => {
  assert.equal(Bicim.sayiyiOku('1.234,50'), 1234.5);
  assert.equal(Bicim.sayiyiOku('40000'), 40000);
  assert.equal(Bicim.sayiyiOku('0,28'), 0.28);
  assert.equal(Bicim.sayiyiOku(''), null);
  assert.equal(Bicim.sayiyiOku('abc'), null);
});

test('ayEkle: tarihe ay ekler, ay sonuna sikistirir', () => {
  assert.equal(Bicim.ayEkle('2026-12-07', 1), '2027-01-07');
  assert.equal(Bicim.ayEkle('2026-12-07', 12), '2027-12-07');
  assert.equal(Bicim.ayEkle('2027-01-31', 1), '2027-02-28');
  assert.equal(Bicim.ayEkle('2028-01-31', 1), '2028-02-29');
  assert.equal(Bicim.ayEkle('2026-08-31', 6), '2027-02-28');
});

test('ayEkle: bos veya gecersiz tarih bos doner', () => {
  assert.equal(Bicim.ayEkle('', 1), '');
  assert.equal(Bicim.ayEkle(null, 1), '');
});

test('ayStr ay ve yil verir', () => {
  assert.equal(Bicim.ayStr('2026-11-01'), 'Kasım 2026');
  assert.equal(Bicim.ayStr('2027-08-31'), 'Ağustos 2027');
  assert.equal(Bicim.ayStr(''), '-');
  assert.equal(Bicim.ayStr('abc'), '-');
});
