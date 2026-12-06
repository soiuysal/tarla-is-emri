import { test } from 'node:test';
import assert from 'node:assert/strict';
import { taslagiDogrula, kalemTutariHesapla, vadeFaiziHesapla, firsatMaliyeti, oranAl, vadeKiyasiOnizleme }
  from '../../web/js/finans/alim-taslagi.js';

const KATEGORILER = [{ id: 1, ad: 'Gübre', personel_mi: false }, { id: 5, ad: 'İşçilik - şoför/operatör', personel_mi: true }];
const kalem = (o = {}) => ({ kategori_id: 1, miktar: 10, birim_fiyat: 50, tutar: 500, ...o });
const taslak = (o = {}) => ({ tarih: '2026-11-20', odeme_sekli: 'nakit', kalemler: [kalem()], ...o });

test('kalemTutariHesapla: miktar × birim fiyat, 2 haneye yuvarlar', () => {
  assert.equal(kalemTutariHesapla(10, 50), 500);
  assert.equal(kalemTutariHesapla(3, 33.333), 100);
  assert.equal(kalemTutariHesapla(0.1, 0.2), 0.02);
});

test('geçerli taslak', () => {
  assert.deepEqual(taslagiDogrula(taslak(), KATEGORILER), { gecerli: true, hatalar: [] });
});

test('kategorisiz kalem → "Kategori seçilmeli."', () => {
  const r = taslagiDogrula(taslak({ kalemler: [kalem({ kategori_id: null })] }), KATEGORILER);
  assert.equal(r.gecerli, false);
  assert.deepEqual(r.hatalar, ['Kategori seçilmeli.']);
});

test('personel kategorisinde personelsiz → "Personel seçilmeli."', () => {
  const r = taslagiDogrula(taslak({ kalemler: [kalem({ kategori_id: 5, miktar: 1, birim_fiyat: 500 })] }), KATEGORILER);
  assert.deepEqual(r.hatalar, ['Personel seçilmeli.']);
  const ok = taslagiDogrula(taslak({ kalemler: [kalem({ kategori_id: 5, personel_id: 2, miktar: 1, birim_fiyat: 500 })] }), KATEGORILER);
  assert.equal(ok.gecerli, true);
});

test('vadeli alım vadesiz → "Vade tarihi gerekli."', () => {
  const r = taslagiDogrula(taslak({ odeme_sekli: 'vadeli' }), KATEGORILER);
  assert.deepEqual(r.hatalar, ['Vade tarihi gerekli.']);
});

test('vade tarihi alım tarihinden önce → hata; aynı gün geçerli', () => {
  const r = taslagiDogrula(taslak({ odeme_sekli: 'vadeli', vade_tarihi: '2026-11-19' }), KATEGORILER);
  assert.deepEqual(r.hatalar, ['Vade tarihi alım tarihinden önce olamaz.']);
  assert.equal(taslagiDogrula(taslak({ odeme_sekli: 'vadeli', vade_tarihi: '2026-11-20' }), KATEGORILER).gecerli, true);
});

test('tutar uyumsuzluğu → hata; 0,01 tolerans içinde geçerli', () => {
  const r = taslagiDogrula(taslak({ kalemler: [kalem({ tutar: 510 })] }), KATEGORILER);
  assert.deepEqual(r.hatalar, ['Kalem tutarı miktar × birim fiyata eşit olmalı.']);
  assert.equal(taslagiDogrula(taslak({ kalemler: [kalem({ tutar: 500.01 })] }), KATEGORILER).gecerli, true);
});

test('kalem yok → hata; stoklu girdide taban miktar > 0 gerekli', () => {
  assert.deepEqual(taslagiDogrula(taslak({ kalemler: [] }), KATEGORILER).hatalar, ['En az bir kalem girilmeli.']);
  const r = taslagiDogrula(taslak({ kalemler: [kalem({ girdi_id: 3, girdi_stoklu: true })] }), KATEGORILER);
  assert.deepEqual(r.hatalar, ['Stoklu girdide taban miktar (kg/l) girilmeli.']);
  assert.equal(taslagiDogrula(taslak({ kalemler: [kalem({ girdi_id: 3, girdi_stoklu: true, taban_miktar: 10 })] }), KATEGORILER).gecerli, true);
});

test('aynı hata birden çok kalemde tekrarlanmaz', () => {
  const r = taslagiDogrula(taslak({ kalemler: [kalem({ kategori_id: null }), kalem({ kategori_id: null })] }), KATEGORILER);
  assert.deepEqual(r.hatalar, ['Kategori seçilmeli.']);
});

test('vadeFaiziHesapla: spec kural 13 örneği 600.000 TL, %25, 365 gün = 150.000', () => {
  assert.equal(vadeFaiziHesapla(600000, 25, '2026-11-20', '2027-11-20'), 150000);
  assert.equal(vadeFaiziHesapla(600000, 0, '2026-11-20', '2027-11-20'), 0);
});

test('firsatMaliyeti: bitiş başlangıçtan önceyse 0', () => {
  assert.equal(firsatMaliyeti(600000, 25, '2026-11-20', '2027-07-20'), 99452.05);
  assert.equal(firsatMaliyeti(600000, 25, '2027-08-01', '2027-07-20'), 0);
});

test('oranAl: geçerli tarihi ≤ tarih olan en son oran; yoksa null', () => {
  const oranlar = [{ gecerliTarih: '2026-10-01', yillikYuzde: 25 }, { gecerliTarih: '2027-03-01', yillikYuzde: 30 }];
  assert.equal(oranAl(oranlar, '2026-09-30'), null);
  assert.equal(oranAl(oranlar, '2026-12-01'), 25);
  assert.equal(oranAl(oranlar, '2027-03-01'), 30);
});

test('vadeKiyasiOnizleme: spec kural 13 örneği → vadeli 150.000, peşin 99.452,05, fark +50.547,95', () => {
  const t = taslak({
    odeme_sekli: 'vadeli', vade_tarihi: '2027-11-20', faiz_yillik_yuzde: 25,
    kalemler: [kalem({ miktar: 1, birim_fiyat: 600000, tutar: 600000, mahsul: 'Buğday' })],
  });
  const r = vadeKiyasiOnizleme(t, [{ gecerliTarih: '2026-10-01', yillikYuzde: 25 }], [{ mahsul: 'Buğday', tarih: '2027-07-20' }]);
  assert.deepEqual(r, { vadeli: 150000, pesin: 99452.05, fark: 50547.95 });
});

test('vadeKiyasiOnizleme: vade satıştan önce biterse ödeme sonrası fırsat maliyeti de eklenir', () => {
  const t = taslak({
    odeme_sekli: 'vadeli', vade_tarihi: '2027-02-20', faiz_yillik_yuzde: 25,
    kalemler: [kalem({ miktar: 1, birim_fiyat: 100000, tutar: 100000, mahsul: 'Buğday' })],
  });
  const r = vadeKiyasiOnizleme(t, [{ gecerliTarih: '2026-10-01', yillikYuzde: 25 }], [{ mahsul: 'Buğday', tarih: '2027-07-20' }]);
  const vadeFaizi = vadeFaiziHesapla(100000, 25, '2026-11-20', '2027-02-20');
  const firsat = firsatMaliyeti(100000 + vadeFaizi, 25, '2027-02-20', '2027-07-20');
  assert.equal(r.vadeli, Math.round((vadeFaizi + firsat) * 100) / 100);
  assert.equal(r.pesin, firsatMaliyeti(100000, 25, '2026-11-20', '2027-07-20'));
});

test('vadeKiyasiOnizleme: oran ya da satış tarihi yoksa null; vadeli değilse null', () => {
  const t = taslak({ odeme_sekli: 'vadeli', vade_tarihi: '2027-11-20', faiz_yillik_yuzde: 25, kalemler: [kalem({ mahsul: 'Buğday' })] });
  assert.equal(vadeKiyasiOnizleme(t, [], [{ mahsul: 'Buğday', tarih: '2027-07-20' }]), null);
  assert.equal(vadeKiyasiOnizleme(t, [{ gecerliTarih: '2026-10-01', yillikYuzde: 25 }], []), null);
  assert.equal(vadeKiyasiOnizleme(taslak(), [{ gecerliTarih: '2026-10-01', yillikYuzde: 25 }], [{ mahsul: 'Buğday', tarih: '2027-07-20' }]), null);
});

test('miktar ya da birim fiyat yoksa tutar tek başına geçerli (tutar-only kalem)', () => {
  const r = taslagiDogrula(taslak({ kalemler: [kalem({ miktar: null, birim_fiyat: null, tutar: 1234.5 })] }), KATEGORILER);
  assert.deepEqual(r, { gecerli: true, hatalar: [] });
});

test('birlesikOran: kredi payı kadar kredi faizi, kalanı mevduat faizi; 3 haneye yuvarlanır (DB ile aynı)', async () => {
  const { birlesikOran } = await import('../../web/js/finans/alim-taslagi.js');
  assert.equal(birlesikOran(15, 40, 60), 25);
  assert.equal(birlesikOran(15, 40, 0), 40);
  assert.equal(birlesikOran(15, 40, 100), 15);
  assert.equal(birlesikOran(12.5, 38.2, 33.3333), 29.633);
});
