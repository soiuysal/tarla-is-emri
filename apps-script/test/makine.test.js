// Makine parkuru eylemleri (bellekteki sahte Sheet ile).
const test = require('node:test');
const assert = require('node:assert');
const { ortamKur } = require('./sahte-sheet');

const SEKMELER = ['Makineler', 'Servisler', 'Saat_Okumalari', 'Bakim_Planlari', 'Bakim_Kayitlari'];

test('makine sekmeleri basliklariyla olusur', () => {
  const { g, B, sayfalar } = ortamKur();
  g.makineSekmeleriniGarantile_();
  g.makineSekmeleriniGarantile_();
  SEKMELER.forEach((ad) => {
    assert.strictEqual(sayfalar[ad].d.length, 1, ad);
    assert.deepStrictEqual(sayfalar[ad].d[0], B[ad], ad);
  });
});

const d = (x) => JSON.parse(JSON.stringify(x));
const YON = { rol: 'yonetici', ad: 'Y' };

function kur(ek = {}) {
  const ortam = ortamKur();
  ortam.sekme('Kayitlar', []);
  ortam.sekme('Ayarlar', []);
  SEKMELER.forEach((ad) => ortam.sekme(ad, ek[ad] || []));
  return ortam;
}

test('ilk acilista sekmeler olusur', () => {
  const { g, sayfalar } = ortamKur();
  const y = d(g.eylemMakineListesi_());
  assert.strictEqual(y.ok, true);
  assert.deepStrictEqual(y.makineler, []);
  assert.deepStrictEqual(y.servisler, []);
  assert.ok(y.ekipman_turleri.includes('Mibzer'));
  SEKMELER.forEach((ad) => assert.ok(sayfalar[ad], ad));
});

const TRAKTOR = { makine_id: 'M001', ad: 'Mavi', tur: 'Traktör', sayac: 'saat', durum: 'Çalışıyor', aktif: 'Evet' };

test('liste son gecerli saati verir', () => {
  const { g } = kur({
    Makineler: [TRAKTOR],
    Servisler: [{ servis_id: 'S001', ad: 'Usta A', tur: 'Usta', telefon: "'0500 000", sofor_gorebilir: 'Evet' }],
    Saat_Okumalari: [
      { okuma_id: 'O00001', zaman: '2026-11-01T10:00:00', makine_id: 'M001', saat: 1000 },
      { okuma_id: 'O00002', zaman: '2026-12-01T10:00:00', makine_id: 'M001', saat: 9999, gecersiz: 'Evet' }
    ]
  });
  const y = d(g.eylemMakineListesi_());
  assert.strictEqual(y.makineler[0].son_saat, 1000);
  assert.strictEqual(y.makineler[0].son_saat_tarihi, '2026-11-01');
  assert.strictEqual(y.servisler[0].telefon, '0500 000');
  assert.strictEqual(y.makineler[0].ic_not, undefined);
});

test('detay: kayitlar yeniden eskiye, bulunamayan makine', () => {
  const { g } = kur({
    Makineler: [TRAKTOR],
    Bakim_Kayitlari: [
      { kayit_id: 'B0001', makine_id: 'M001', tarih: '2026-01-01', yapilanlar: 'eski' },
      { kayit_id: 'B0002', makine_id: 'M001', tarih: '2026-06-01', plan_idler: 'P0001,P0002', gecersiz: 'Evet' },
      { kayit_id: 'B0003', makine_id: 'M002', tarih: '2026-07-01' }
    ]
  });
  const y = d(g.eylemMakineDetay_({ makine_id: 'M001' }));
  assert.strictEqual(y.makine.ad, 'Mavi');
  assert.deepStrictEqual(y.kayitlar.map((k) => k.kayit_id), ['B0002', 'B0001']);
  assert.deepStrictEqual(y.kayitlar[0].plan_idler, ['P0001', 'P0002']);
  assert.strictEqual(y.kayitlar[0].gecersiz, true);
  assert.strictEqual(g.eylemMakineDetay_({ makine_id: 'M009' }).hata, 'makine_bulunamadi');
});

test('makine okuma eylemleri yalniz yonetici', () => {
  const { g } = ortamKur();
  assert.deepStrictEqual(d(g.EYLEM_ROLLER.makine_listesi), ['yonetici']);
  assert.deepStrictEqual(d(g.EYLEM_ROLLER.makine_detay), ['yonetici']);
});
