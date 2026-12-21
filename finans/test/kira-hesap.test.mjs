import { test } from 'node:test';
import assert from 'node:assert/strict';
import { kiraDurumu, kiraSozlesmesiDogrula, kiraOdemesiDogrula, dekarBasiKira, kiraListesiOzeti } from '../../web/js/finans/kira-hesap.js';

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

test('dekar başı kira: anlaşılan ÷ alan; veritabanından string gelse de', () => {
  assert.equal(dekarBasiKira({ kira_alani_da: '40.00', anlasilan_tutar: '80000.00', kalan: '80000.00' }), 2000);
});

test('dekar başı kira: tutar belirsiz, alan sıfır ya da bir sözleşmesi belirsizse (kalan null) yok', () => {
  assert.equal(dekarBasiKira({ kira_alani_da: 10, anlasilan_tutar: null, kalan: null }), null);
  assert.equal(dekarBasiKira({ kira_alani_da: 0, anlasilan_tutar: 5000, kalan: 5000 }), null);
  assert.equal(dekarBasiKira({ kira_alani_da: 10, anlasilan_tutar: 5000, kalan: null }), null);
});

test('liste özeti: toplamlar, sahip başı alan, bilinenlerde ortalama kira ve ağırlıklı dekar başı', () => {
  const o = kiraListesiOzeti([
    { kira_alani_da: '40', anlasilan_tutar: '80000', odenen: '80000', kalan: '0' },
    { kira_alani_da: '60', anlasilan_tutar: '60000', odenen: '0', kalan: '60000' },
    { kira_alani_da: '20', anlasilan_tutar: null, odenen: '0', kalan: null },
  ]);
  assert.equal(o.alan, 120);
  assert.equal(o.anlasilan, 140000);
  assert.equal(o.odenen, 80000);
  assert.equal(o.kalan, 60000);
  assert.equal(o.ortalamaAlan, 40);
  assert.equal(o.ortalamaKira, 70000);
  assert.equal(o.dekarBasi, 1400);
  assert.equal(o.belirsizSayi, 1);
});

test('liste özeti: tutarı bilinen yoksa ortalamalar null, boş liste sıfır', () => {
  const o = kiraListesiOzeti([{ kira_alani_da: 5, anlasilan_tutar: null, odenen: 0, kalan: null }]);
  assert.equal(o.ortalamaKira, null);
  assert.equal(o.dekarBasi, null);
  assert.equal(o.kalan, null);
  const b = kiraListesiOzeti([]);
  assert.equal(b.alan, 0);
  assert.equal(b.ortalamaAlan, null);
});
