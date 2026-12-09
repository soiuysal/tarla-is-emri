import { test } from 'node:test';
import assert from 'node:assert/strict';
import { kiraDurumu, kiraSozlesmesiDogrula, kiraOdemesiDogrula } from '../../web/js/finans/kira-hesap.js';

test('kira durumu: tutar belirsizse Belirsiz', () => {
  assert.deepEqual(kiraDurumu({ anlasilan_tutar: null, odenen: 0, kalan: null }), { ad: 'Belirsiz', renk: '' });
});

test('kira durumu: hiç ödeme yoksa Ödenmedi (kırmızı)', () => {
  assert.deepEqual(kiraDurumu({ anlasilan_tutar: 100000, odenen: 0, kalan: 100000 }), { ad: 'Ödenmedi', renk: 'kirmizi' });
});

test('kira durumu: bir kısmı ödendiyse Kısmen (sarı)', () => {
  assert.deepEqual(kiraDurumu({ anlasilan_tutar: 100000, odenen: 40000, kalan: 60000 }), { ad: 'Kısmen', renk: 'sari' });
});

test('kira durumu: kalan sıfırsa Ödendi (yeşil); veritabanından string gelse de', () => {
  assert.deepEqual(kiraDurumu({ anlasilan_tutar: '100000.00', odenen: '100000.00', kalan: '0.00' }), { ad: 'Ödendi', renk: 'yesil' });
});

test('kira durumu: tutarı 0 olan sözleşme (bedelsiz) Ödendi sayılır', () => {
  assert.deepEqual(kiraDurumu({ anlasilan_tutar: 0, odenen: 0, kalan: 0 }), { ad: 'Ödendi', renk: 'yesil' });
});

test('sözleşme doğrulama: bitiş başlangıçtan önce olamaz', () => {
  assert.equal(kiraSozlesmesiDogrula({ tur: 'kira', baslangic: '2027-01-01', bitis: '2026-12-31' }), 'Bitiş tarihi başlangıçtan önce olamaz.');
  assert.equal(kiraSozlesmesiDogrula({ tur: 'kira', baslangic: '2026-09-01', bitis: '2027-08-31' }), null);
  assert.equal(kiraSozlesmesiDogrula({ tur: 'kira', baslangic: '', bitis: '' }), null);
});

test('sözleşme doğrulama: tür kira ya da muvafakatname olmalı', () => {
  assert.equal(kiraSozlesmesiDogrula({ tur: 'diger', baslangic: '', bitis: '' }), 'Sözleşme türü geçersiz.');
});

test('ödeme doğrulama: tarih, pozitif tutar ve geçerli yöntem ister', () => {
  assert.equal(kiraOdemesiDogrula({ tarih: '', tutar: 10, yontem: 'nakit' }), 'Tarih girilmeli.');
  assert.equal(kiraOdemesiDogrula({ tarih: '2026-10-10', tutar: 0, yontem: 'nakit' }), 'Tutar sıfırdan büyük olmalı.');
  assert.equal(kiraOdemesiDogrula({ tarih: '2026-10-10', tutar: 10, yontem: 'cek' }), 'Ödeme yöntemi geçersiz.');
  assert.equal(kiraOdemesiDogrula({ tarih: '2026-10-10', tutar: 10, yontem: 'havale' }), null);
});
