import { test } from 'node:test';
import assert from 'node:assert/strict';
import { kisiSuzgeci } from '../../../web/js/finans/ortak/kisi-suzgec.js';

const TURLER = ['sofor', 'isci', 'tedarikci', 'kurum', 'diger', 'alici', 'mal_sahibi', 'hissedar'];
const dahil = (baglam) => TURLER.filter((t) => kisiSuzgeci(baglam).suz({ tur: t }));

test('personel: yalniz sofor ve isci, varsayilan sofor', () => {
  assert.deepEqual(dahil('personel'), ['sofor', 'isci']);
  assert.equal(kisiSuzgeci('personel').varsayilanTur, 'sofor');
});
test('tedarikci: tedarikci, kurum, diger; sofor ve alici cikmaz', () => {
  assert.deepEqual(dahil('tedarikci'), ['tedarikci', 'kurum', 'diger']);
  assert.equal(kisiSuzgeci('tedarikci').varsayilanTur, 'tedarikci');
});
test('alici: alici, kurum, diger, tedarikci', () => {
  assert.deepEqual(dahil('alici'), ['tedarikci', 'kurum', 'diger', 'alici']);
  assert.equal(kisiSuzgeci('alici').varsayilanTur, 'alici');
});
test('mal_sahibi: yalniz mal sahibi', () => {
  assert.deepEqual(dahil('mal_sahibi'), ['mal_sahibi']);
  assert.equal(kisiSuzgeci('mal_sahibi').varsayilanTur, 'mal_sahibi');
});
test('kurum: kurum, diger ve tedarikci (v1 kooperatifi tedarikci olarak kayitli), varsayilan kurum', () => {
  assert.deepEqual(dahil('kurum'), ['tedarikci', 'kurum', 'diger']);
  assert.equal(kisiSuzgeci('kurum').varsayilanTur, 'kurum');
});
test('bilinmeyen baglam hata verir', () => {
  assert.throws(() => kisiSuzgeci('yok'));
});
