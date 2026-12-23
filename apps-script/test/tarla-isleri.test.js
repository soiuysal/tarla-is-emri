const test = require('node:test');
const assert = require('node:assert');
const { yukle } = require('./yukle.js');
const { ortamKur } = require('./sahte-sheet');

const g = yukle(['isler/EylemTarlaIsleri.gs']);

const isler = [
  { is_id: 'IE-0001', tarla_id: 'T001', planlanan_tarih: '2026-11-01', durum: 'Tamamlandı' },
  { is_id: 'IE-0002', tarla_id: 'T002', planlanan_tarih: '2026-12-01', durum: 'Yapılacak' },
  { is_id: 'IE-0003', tarla_id: 'T001', planlanan_tarih: '2026-12-05', durum: 'İptal' },
  { is_id: 'IE-0004', tarla_id: 'T001', planlanan_tarih: '2026-12-05', durum: 'Başlandı' },
  { is_id: 'IE-0005', tarla_id: '', planlanan_tarih: '2026-12-05', durum: 'Yapılacak' }
];

test('tarlaIsleriFiltrele_: yalniz o tarlanin isleri, tum durumlar, yeniden eskiye', () => {
  const sonuc = g.tarlaIsleriFiltrele_(isler, 'T001');
  assert.strictEqual(JSON.stringify(sonuc.map((i) => i.is_id)), JSON.stringify(['IE-0004', 'IE-0003', 'IE-0001']));
});

test('tarlaIsleriFiltrele_: ayni tarihte is_id buyuk olan once', () => {
  const sonuc = g.tarlaIsleriFiltrele_(isler, 'T001');
  assert.strictEqual(sonuc[0].is_id, 'IE-0004');
});

test('tarlaIsleriFiltrele_: bilinmeyen ya da bos tarla_id bos liste', () => {
  assert.strictEqual(g.tarlaIsleriFiltrele_(isler, 'T999').length, 0);
  assert.strictEqual(g.tarlaIsleriFiltrele_(isler, '').length, 0);
});

test('tarlaKadastroBul_: yalniz ada ve parsel doner (ic_not ya da baska alan degil)', () => {
  const baslik = ['tarla_id', 'ad', 'ada', 'parsel', 'ic_not'];
  const satirlar = [['T001', 'A', 101, 7, 'gizli'], ['T002', 'B', '', '', '']];
  assert.strictEqual(JSON.stringify(g.tarlaKadastroBul_(baslik, satirlar, 'T001')), JSON.stringify({ ada: '101', parsel: '7' }));
  assert.strictEqual(JSON.stringify(g.tarlaKadastroBul_(baslik, satirlar, 'T002')), JSON.stringify({ ada: '', parsel: '' }));
  assert.strictEqual(g.tarlaKadastroBul_(baslik, satirlar, 'T009'), null);
});

test('tarla_isleri yonetici okuma kaynagini tasir; durum tasimaz; hata yanitinda baska sey yok', () => {
  const { g, sekme } = ortamKur();
  ['Tarlalar', 'Is_Emirleri', 'Is_Turleri', 'Girdiler', 'Konumlar'].forEach((ad) => sekme(ad, []));
  sekme('Ayarlar', [{ anahtar: 'yonetici_okuma_kaynagi', deger: 'golge' }]);
  const kimlik = { rol: 'yonetici', ad: 'Y' };
  assert.strictEqual(g.eylemTarlaIsleri_({ tarla_id: 'T001' }, kimlik).yonetici_okuma_kaynagi, 'golge');
  assert.ok(!('yonetici_okuma_kaynagi' in g.eylemDurum_({}, kimlik)));
  assert.strictEqual(JSON.stringify(g.eylemTarlaIsleri_({}, kimlik)), JSON.stringify({ ok: false, hata: 'tarla_gerekli' }));
});
