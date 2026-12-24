// Faaliyet arsivi: sezon, sofor dagilimi ve Excel dokumu.
const test = require('node:test');
const assert = require('node:assert');
const A = require('../web/js/isler/arsiv-yardimci.js');

test('sezonYili: Eylul yeni sezonu baslatir; tamamlanma planlanan tarihten onceliklidir', () => {
  assert.strictEqual(A.sezonYili({ planlanan_tarih: '2026-08-31' }), 2026);
  assert.strictEqual(A.sezonYili({ planlanan_tarih: '2026-09-01' }), 2027);
  assert.strictEqual(A.sezonYili({ planlanan_tarih: '2026-08-30', tamamlanma_zamani: '2026-09-02T10:00:00' }), 2027);
  assert.strictEqual(A.sezonYili({ planlanan_tarih: '' }), null);
  assert.strictEqual(A.sezonEtiketi(2027), '2026–27');
  assert.strictEqual(A.sezonEtiketi(2100), '2099–00');
});

test('soforDagilimi: is sayisi ve alan toplanir, en cok alan basta', () => {
  assert.deepStrictEqual(A.soforDagilimi([
    { tamamlayan: 'Hüsnü', alan_da: 5 }, { tamamlayan: 'Hakkı', alan_da: 10.2 },
    { tamamlayan: 'Hakkı', alan_da: 0.1 }, { tamamlayan: '', alan_da: 1 }
  ]), [{ sofor: 'Hakkı', adet: 2, alan: 10.3 }, { sofor: 'Hüsnü', adet: 1, alan: 5 }, { sofor: 'Belirtilmemiş', adet: 1, alan: 1 }]);
});

test('csv: Excel icin BOM, noktali virgul, virgullu sayi, kacislar', () => {
  const metin = A.csv([{
    is_id: 'IE-0001', grup_id: 'g1', durum: 'Tamamlandı', tarla_id: 'T001', is_turu: 'İlaçlama', alt_tur: '=1+1',
    alan_da: 12.5, planlanan_tarih: '2026-10-01', bitis_tarihi: '', girdiler: [{ ad: 'Ilac', doz: 0.28, birim: 'L', toplam: 3.5 }],
    baslayanlar: 'Hakkı', baslama_zamani: '2026-10-01T08:00:00', baslama_kaynagi: 'sofor',
    tamamlayan: 'Hakkı', tamamlanma_zamani: '2026-10-01T12:00:00', tamamlama_kaynagi: 'yonetici',
    plan_notu: 'a;"b"\nc', sofor_notu: '', su_lt_da: 20.5
  }, { is_id: 'IE-0002', durum: 'Yapılacak', tarla_id: 'T002', alan_da: 20, girdiler: [] }], (id) => (id === 'T001' ? 'Dere' : 'Tepe'));
  assert.ok(metin.startsWith('﻿İş no;Grup no;Durum;Tarla no;Tarla;İş türü;'));
  const satirlar = metin.slice(1).split('\r\n');
  assert.strictEqual(satirlar.length, 3);
  assert.strictEqual(satirlar[1], 'IE-0001;g1;Tamamlandı;T001;Dere;İlaçlama;\'=1+1;12,5;2026-10-01;;Ilac;0,28;L;3,5;;;;;;;;;;;;;;;;;;;;;' +
    'Hakkı;2026-10-01 08:00;şoför;Hakkı;2026-10-01 12:00;yönetici;"a;""b""\nc";;20,5');
  assert.strictEqual(satirlar[0].split(';').length, 43);
  assert.ok(satirlar[0].endsWith(';Su (lt/da)'));
  assert.strictEqual(satirlar[2].split(';').length, 43);
});
