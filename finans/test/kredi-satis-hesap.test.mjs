import { test } from 'node:test';
import assert from 'node:assert/strict';
import { krediMaliyeti, ortalamaKrediFaizi, krediTaslagiDogrula } from '../../web/js/finans/kredi-hesap.js';
import { satisHesapla, tahsilatTarihiHesapla, tahsilatDurumu, satisTaslagiDogrula } from '../../web/js/finans/satis-hesap.js';

test('kredi maliyeti: 1.000.000 TL, %25, 273 gün (1 Ekim → 1 Temmuz) + 5.000 masraf', () => {
  const m = krediMaliyeti({ tutar: 1000000, faiz_yillik_yuzde: 25, kullanim_tarihi: '2026-10-01', vade_tarihi: '2027-07-01', masraf_tutari: 5000 });
  assert.equal(m.faiz, 186986.30); // 1.000.000 × 0,25 × 273 / 365
  assert.equal(m.masraf, 5000);
  assert.equal(m.toplam, 191986.30);
});

test('kredi maliyeti: vade yoksa faiz ve toplam belirsiz (null), masraf bilinir', () => {
  const m = krediMaliyeti({ tutar: 200000, faiz_yillik_yuzde: 18, kullanim_tarihi: '2026-11-01', vade_tarihi: null, masraf_tutari: 0 });
  assert.equal(m.faiz, null);
  assert.equal(m.toplam, null);
  assert.equal(m.masraf, 0);
});

test('ortalama kredi faizi tutara göre ağırlıklıdır; iptal edilenler ve kredisizlik hesaba girmez', () => {
  assert.equal(ortalamaKrediFaizi([]), null);
  const k = [
    { tutar: 1000000, faiz_yillik_yuzde: 20, iptal: false },
    { tutar: 500000, faiz_yillik_yuzde: 32, iptal: false },
    { tutar: 900000, faiz_yillik_yuzde: 99, iptal: true },
  ];
  assert.equal(ortalamaKrediFaizi(k), 24); // (1.000.000×20 + 500.000×32) / 1.500.000
});

test('satış hesabı: 100 ton × 8.500, %2 stopaj, 3.000 diğer kesinti (SQL testiyle aynı)', () => {
  assert.deepEqual(satisHesapla({ miktar_ton: 100, birim_fiyat: 8500, stopaj_yuzde: 2, diger_kesinti: 3000 }),
    { brut: 850000, stopaj: 17000, net: 830000 });
  assert.deepEqual(satisHesapla({ miktar_ton: '12,5'.replace(',', '.'), birim_fiyat: 9000 }), { brut: 112500, stopaj: 0, net: 112500 });
});

test('tahsilat tarihi: peşin, 15 gün, 1 ay, 2 ay', () => {
  assert.equal(tahsilatTarihiHesapla('2027-07-15', 'pesin'), '2027-07-15');
  assert.equal(tahsilatTarihiHesapla('2027-07-15', '15gun'), '2027-07-30');
  assert.equal(tahsilatTarihiHesapla('2027-07-15', '1ay'), '2027-08-15');
  assert.equal(tahsilatTarihiHesapla('2027-12-31', '2ay'), '2028-02-29');
});

test('tahsilat durumu: tahsil edildi, bekliyor ya da gecikti', () => {
  assert.equal(tahsilatDurumu({ tahsil_tarihi: '2027-08-20', beklenen_tahsilat: '2027-08-14' }, '2027-09-01'), 'tahsil');
  assert.equal(tahsilatDurumu({ tahsil_tarihi: null, beklenen_tahsilat: '2027-08-14' }, '2027-08-14'), 'bekliyor');
  assert.equal(tahsilatDurumu({ tahsil_tarihi: null, beklenen_tahsilat: '2027-08-14' }, '2027-08-15'), 'gecikti');
});

test('satış taslağı doğrulama: eksik alanlar ve kesinti brütü aşarsa Türkçe hata', () => {
  const iyi = { mahsul: 'Buğday', tarih: '2027-07-15', alici_id: 1, miktar_ton: 10, birim_fiyat: 8500, stopaj_yuzde: 2, diger_kesinti: 0, beklenen_tahsilat: '2027-07-15' };
  assert.deepEqual(satisTaslagiDogrula(iyi), { gecerli: true, hatalar: [] });
  const h = satisTaslagiDogrula({ ...iyi, mahsul: '', alici_id: null, miktar_ton: 0 }).hatalar;
  assert.ok(h.includes('Mahsul seçilmeli.') && h.includes('Alıcı seçilmeli.') && h.includes('Ton sıfırdan büyük olmalı.'));
  assert.ok(satisTaslagiDogrula({ ...iyi, diger_kesinti: 999999 }).hatalar.includes('Kesintiler brüt tutarı aşamaz.'));
  assert.ok(satisTaslagiDogrula({ ...iyi, stopaj_yuzde: 120 }).hatalar.includes('Stopaj yüzdesi 0 ile 100 arasında olmalı.'));
  assert.ok(satisTaslagiDogrula({ ...iyi, beklenen_tahsilat: '2027-07-01' }).hatalar.includes('Tahsilat tarihi satış tarihinden önce olamaz.'));
});

test('kredi taslağı doğrulama: banka, tutar, faiz, tarihler', () => {
  const iyi = { banka: 'Ziraat Bankası', tutar: 1000000, faiz_yillik_yuzde: 25, kullanim_tarihi: '2026-10-01', vade_tarihi: '2027-07-01', masraf_tutari: 0 };
  assert.deepEqual(krediTaslagiDogrula(iyi), { gecerli: true, hatalar: [] });
  assert.deepEqual(krediTaslagiDogrula({ ...iyi, vade_tarihi: null }), { gecerli: true, hatalar: [] }); // vadesiz kredi olabilir
  const h = krediTaslagiDogrula({ banka: ' ', tutar: 0, faiz_yillik_yuzde: '', kullanim_tarihi: '', vade_tarihi: null }).hatalar;
  assert.deepEqual(h, ['Banka / kuruluş adı gerekli.', 'Kredi tutarı sıfırdan büyük olmalı.', 'Faiz oranı girilmeli.', 'Kullanım tarihi gerekli.']);
  assert.ok(krediTaslagiDogrula({ ...iyi, vade_tarihi: '2026-09-01' }).hatalar.includes('Vade tarihi kullanım tarihinden önce olamaz.'));
  assert.ok(krediTaslagiDogrula({ ...iyi, masraf_tutari: -1 }).hatalar.includes('Masraf negatif olamaz.'));
});
