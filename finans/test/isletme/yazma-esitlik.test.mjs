// Is yazmalari: ayni adimlar Apps Script'te ve veritabaninda ayni yaniti, ayni durum'u ve ayni kaydi birakir.
import test from 'node:test';
import assert from 'node:assert/strict';
import { yazmaOrtami, ISLEM } from './yazma-ortam.mjs';

const ort = await yazmaOrtami();
const { o, adim, eskit } = ort;
const Y = 'Yonetici', H = 'Hakkı', A = 'Ali';
const G = o.gun;

test('iki sofor ayni iste: basla, yarim, tamamla; gec gelen dokunus', async () => {
  await adim(H, 'basla', { is_id: 'IE-10', istemci_zamani: Date.now() - 3600000 }, { ok: true });
  await adim(A, 'basla', { is_id: 'IE-10', traktor_id: 'M001' });
  await adim(A, 'basla', { is_id: 'IE-10' });                              // ayni kisi ikinci kez
  await adim(H, 'yarim', { is_id: 'IE-10', yuzde: 50, not: ' yağmur ' });
  await adim(H, 'yarim', { is_id: 'IE-10', yuzde: 60 }, { hata: 'gecersiz_yuzde' });
  await adim(A, 'yarim', { is_id: 'IE-10', yuzde: '75' });
  await adim(A, 'tamamla', { is_id: 'IE-10', not: 'bitti', ekipman_id: 'M002' });
  await adim(H, 'tamamla', { is_id: 'IE-10' }, { zatenTamam: true, tamamlayan: 'Ali' });
  await adim(H, 'basla', { is_id: 'IE-10', traktor_id: 'M001' }, { zatenTamam: true }); // is degismez, makine secimi yazilir
  await adim(H, 'yarim', { is_id: 'IE-10', yuzde: 25 }, { zatenTamam: true });
  await adim(H, 'basla', { is_id: 'IE-404' }, { hata: 'is_bulunamadi' });
  await adim(H, 'not_ekle', { is_id: 'IE-10', not: 'ek not' });
  await adim(H, 'not_ekle', { is_id: 'IE-10' });
});

test('geri alma zinciri, baskasinin isi, 30 dakika', async () => {
  await adim(H, 'geri_al', { is_id: 'IE-10' }, { hata: 'yetkisiz' });
  await adim(A, 'geri_al', { is_id: 'IE-10' }, { ok: true });
  await adim(A, 'geri_al', { is_id: 'IE-10' });                           // bir onceki adim: yarim %75
  await adim(A, 'geri_al', { is_id: 'IE-10' }, { hata: 'yetkisiz' });     // ondan onceki Hakkı'nin
  await eskit('IE-10', 31);
  await adim(H, 'geri_al', { is_id: 'IE-10' }, { hata: 'sure_gecti' });
  await adim(Y, 'geri_al', { is_id: 'IE-10' }, { ok: true });             // yonetici suresiz
  await adim(Y, 'geri_al', { is_id: 'IE-13' }, { hata: 'kayit_bulunamadi' });
  await adim(A, 'tamamla', { is_id: 'IE-10' });
});

test('istemci zamani: ileri ve cok eski saat yok sayilir', async () => {
  await adim(H, 'basla', { is_id: 'IE-11', istemci_zamani: Date.now() + 10 * 60000 });
  await adim(H, 'tamamla', { is_id: 'IE-11', istemci_zamani: Date.now() - 8 * 86400000 });
  await adim(H, 'basla', { is_id: 'IE-13', istemci_zamani: Date.now() - 6 * 86400000 });
  await adim(H, 'tamamla', { is_id: 'IE-13', istemci_zamani: 'abc' });
});

test('is_olustur: birden cok tarla, hazir ve elle doz, su, makine', async () => {
  const is = { planlanan_tarih: G(1), is_turu: 'İlaçlama', alt_tur: ' Yaprak ', plan_notu: 'erken', su_lt_da: '20,5',
    girdiler: [{ ad: 'DAP' }, { ad: 'Üre', doz: '7.5' }, { ad: 'İlaç', doz: '' }], tarla_idler: ['T001', 'T002', 'T001'], planli_makineler: ['M003', 'M002', 'M003'] };
  await adim(Y, 'is_olustur', is, { ok: true, adet: 2 });
  await adim(Y, 'is_olustur', { ...is, is_turu: 'Ekim', bitis_tarihi: G(3), girdiler: [], planli_makineler: [] }, { adet: 2 }); // su yalniz ilaclamada
  await adim(Y, 'is_olustur', { ...is, bitis_tarihi: G(1), su_lt_da: 0, girdiler: undefined, planli_makineler: undefined }, { adet: 2 });
  const hatalar = [[{ planlanan_tarih: '2026-02-30' }, 'tarih_gecersiz'], [{ planlanan_tarih: '' }, 'tarih_gecersiz'], [{ bitis_tarihi: G(0) }, 'bitis_gecersiz'],
    [{ bitis_tarihi: 'x' }, 'bitis_gecersiz'], [{ is_turu: 'Yok' }, 'is_turu_gecersiz'], [{ alt_tur: 'x'.repeat(61) }, 'metin_uzun'], [{ plan_notu: 'x'.repeat(501) }, 'metin_uzun'],
    [{ su_lt_da: '-1' }, 'su_gecersiz'], [{ su_lt_da: 'çok' }, 'su_gecersiz'], [{ girdiler: [{ ad: 'DAP' }, { ad: 'DAP' }, { ad: 'DAP' }, { ad: 'DAP' }] }, 'girdi_fazla'],
    [{ girdiler: [{ ad: 'Eski ilaç' }] }, 'girdi_gecersiz'], [{ girdiler: [null] }, 'girdi_gecersiz'], [{ girdiler: [{ ad: 'DAP', doz: -1 }] }, 'doz_gecersiz'], [{ girdiler: [{ ad: 'DAP', doz: 'a' }] }, 'doz_gecersiz'],
    [{ tarla_idler: [] }, 'tarla_gerekli'], [{ tarla_idler: 'T001' }, 'tarla_gerekli'], [{ tarla_idler: Array.from({ length: 201 }, (_, i) => 'T' + i) }, 'tarla_fazla'],
    [{ tarla_idler: ['T003'] }, 'tarla_bulunamadi'], [{ tarla_idler: ['T001', 'T999'] }, 'tarla_bulunamadi'], [{ planli_makineler: ['M006'] }, 'makine_gecersiz'], [{ istemci_islem_id: null }, 'islem_id_gerekli']];
  for (const [ek, hata] of hatalar) await adim(Y, 'is_olustur', { ...is, ...ek }, { ok: false, hata });
});

test('is_guncelle: yalniz baslanmamis isler; doz korunur ya da hazir doz gelir', async () => {
  const idler = ['IE-0017', 'IE-0018'];
  await adim(Y, 'is_guncelle', { is_idler: idler, girdiler: [{ ad: 'DAP' }, { ad: 'İlaç', doz: 0.3 }] }, { ok: true, adet: 2, atlanan: 0 });
  await adim(Y, 'is_guncelle', { is_idler: ['IE-0017', 'IE-14'], alt_tur: 'B', plan_notu: '', su_lt_da: 12, planli_makineler: ['M001'] }, { adet: 1, atlanan: 1 });
  await adim(Y, 'is_guncelle', { is_id: 'IE-0019', planlanan_tarih: G(5) });        // bitis (3) baslangictan once kalir: silinir
  await adim(Y, 'is_guncelle', { is_id: 'IE-0020', bitis_tarihi: G(9), su_lt_da: 5 }); // Ekim'e su yazilmaz
  await adim(Y, 'is_guncelle', { is_id: 'IE-0020', bitis_tarihi: '' });
  await adim(Y, 'is_guncelle', { is_id: 'IE-0017', girdiler: [] });
  const hatalar = [[{}, 'degisiklik_yok'], [{ planlanan_tarih: 'x' }, 'tarih_gecersiz'], [{ bitis_tarihi: 'x' }, 'bitis_gecersiz'], [{ bitis_tarihi: G(-9) }, 'bitis_gecersiz'],
    [{ alt_tur: 'x'.repeat(61) }, 'metin_uzun'], [{ plan_notu: 'x'.repeat(501) }, 'metin_uzun'], [{ su_lt_da: 'a' }, 'su_gecersiz'], [{ planli_makineler: ['M999'] }, 'makine_gecersiz'],
    [{ girdiler: 'x' }, 'girdi_fazla'], [{ girdiler: [{ ad: 'Yok' }] }, 'girdi_gecersiz'], [{ girdiler: [{ ad: 'DAP', doz: 'x' }] }, 'doz_gecersiz']];
  for (const [ek, hata] of hatalar) await adim(Y, 'is_guncelle', { is_id: 'IE-0018', ...ek }, { ok: false, hata });
  await adim(Y, 'is_guncelle', { alt_tur: 'x' }, { hata: 'is_gerekli' });
  await adim(Y, 'is_guncelle', { is_idler: ['IE-0018', 'IE-404'], alt_tur: 'x' }, { hata: 'is_bulunamadi' });
  await adim(Y, 'is_guncelle', { is_idler: Array(201).fill('x'), alt_tur: 'x' }, { hata: 'is_fazla' });
});

test('is_iptal', async () => {
  await adim(Y, 'is_iptal', { is_idler: ['IE-0021', 'IE-14'] }, { ok: true, adet: 1, atlanan: 1 });
  await adim(Y, 'is_iptal', { is_id: 'IE-0021' }, { hata: 'is_baslamis' });
  await adim(Y, 'is_iptal', {}, { hata: 'is_gerekli' });
});

test('is_isaretle: sofor adina baslat ve bitir, saat kurallari, geri al', async () => {
  const p = (ek) => ({ durum: 'Tamamlandı', sofor: 'Veli', tarih: G(-1), ...ek });
  await adim(Y, 'is_isaretle', p({ is_idler: ['IE-0017', 'IE-0018'], durum: 'Başlandı', saat: '09:30', traktor_id: 'M003' }), { adet: 2 });
  await adim(Y, 'is_isaretle', p({ is_id: 'IE-0017', durum: 'Başlandı' }), { hata: 'uygun_is_yok' });
  await adim(Y, 'is_isaretle', p({ is_id: 'IE-0017', tarih: G(-2) }), { hata: 'baslamadan_once' });
  await adim(Y, 'is_isaretle', p({ is_id: 'IE-0017', saat: '08:00' }), { hata: 'baslamadan_once' });
  await adim(Y, 'is_isaretle', p({ is_idler: ['IE-0017', 'IE-14'] }), { adet: 1, atlanan: 1 });
  await adim(Y, 'is_isaretle', p({ is_id: 'IE-0018', tarih: G(0) }));
  await adim(Y, 'is_isaretle', p({ is_id: 'IE-0019', tarih: G(0) }));     // baslanmamis is dogrudan biter; saat bossa ogle ya da su an
  await adim('Veli', 'geri_al', { is_id: 'IE-0017' }, { hata: 'yetkisiz' }); // yoneticinin girdigi kayit
  await adim(Y, 'geri_al', { is_id: 'IE-0017' });
  await adim(Y, 'geri_al', { is_id: 'IE-0017' });                         // baslama da silinir
  const hatalar = [[{ durum: 'İptal' }, 'durum_gecersiz'], [{ sofor: 'Eski' }, 'sofor_gecersiz'], [{ tarih: G(1) }, 'tarih_gecersiz'], [{ tarih: '' }, 'tarih_gecersiz'],
    [{ saat: '25:00' }, 'saat_gecersiz'], [{ tarih: G(0), saat: '23:59' }, 'saat_gecersiz'], [{ is_id: undefined }, 'is_gerekli'], [{ istemci_islem_id: null }, 'islem_id_gerekli']];
  for (const [ek, hata] of hatalar) await adim(Y, 'is_isaretle', p({ is_id: 'IE-0020', ...ek }), { ok: false, hata });
});

test('konum: yazar, uzerine yazar, siler', async () => {
  await adim(A, 'konum', { enlem: 40.5, boylam: 26.7, dogruluk_m: 12 });
  await adim(A, 'konum', { enlem: 40.51, boylam: 26.71 });
  await adim(A, 'konum', { sil: true });
  await adim(A, 'konum', { sil: true });
});

test('tekrar gelen istek ikinci kez yazmaz', async () => {
  const id = ISLEM();
  await adim(H, 'basla', { is_id: 'IE-0020', istemci_islem_id: id }, { ok: true });
  await adim(H, 'basla', { is_id: 'IE-0020', istemci_islem_id: id }, { tekrar: true });
  assert.ok(ort.gunluk.length === 0, ort.gunluk.join());
});
