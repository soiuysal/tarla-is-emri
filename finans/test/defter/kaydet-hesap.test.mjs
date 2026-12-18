import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dagit, odemeTaslagiDogrula, pesinTaslagiDogrula, YONTEMLER, KISI_YOK, kisiSecenekleri, kisininKalemleri, baslangicKisisi, secilenMuhatap } from '../../../web/js/finans/defter/kaydet-hesap.js';

const ACIK = [
  { kod: 'alim:1', kalan: 20000, vade_tarihi: '2027-01-20' },
  { kod: 'alim:4', kalan: 7000, vade_tarihi: '2026-08-20' },
  { kod: 'kira:1', kalan: 50000, vade_tarihi: null },
];

test('dagit en eski vadeden baslar', () => {
  assert.deepEqual(dagit(30000, ACIK), { kapatmalar: [{ kod: 'alim:4', tutar: 7000 }, { kod: 'alim:1', tutar: 20000 }, { kod: 'kira:1', tutar: 3000 }], artan: 0 });
  assert.equal(dagit(100000, ACIK).artan, 23000);
  assert.deepEqual(dagit(0, ACIK), { kapatmalar: [], artan: 0 });
});

test('dagit once secili kodu kapatir, sonra eski vadeden', () => {
  assert.deepEqual(dagit(30000, ACIK, 'alim:1'), { kapatmalar: [{ kod: 'alim:1', tutar: 20000 }, { kod: 'alim:4', tutar: 7000 }, { kod: 'kira:1', tutar: 3000 }], artan: 0 });
  assert.deepEqual(dagit(5000, ACIK, 'kira:1'), { kapatmalar: [{ kod: 'kira:1', tutar: 5000 }], artan: 0 });
  assert.deepEqual(dagit(5000, ACIK, 'yok:9'), { kapatmalar: [{ kod: 'alim:4', tutar: 5000 }], artan: 0 });
  assert.deepEqual(dagit(5000, ACIK, null), dagit(5000, ACIK));
});

test('dagit iki haneye yuvarlar', () => {
  const r = dagit(10.005 + 0.1, [{ kod: 'alim:9', kalan: 5.1, vade_tarihi: null }]);
  assert.deepEqual(r.kapatmalar, [{ kod: 'alim:9', tutar: 5.1 }]);
  assert.equal(r.artan, 5.01);
});

const T = { yon: 'cikis', tarih: '2026-12-15', yontem: 'havale', kapatmalar: [{ kod: 'alim:1', tutar: 1 }], artan: 0 };

test('odeme taslagi', () => {
  assert.equal(odemeTaslagiDogrula(T).gecerli, true);
  assert.deepEqual(odemeTaslagiDogrula({ ...T, tarih: '' }).hatalar, ['Tarih gerekli.']);
  assert.deepEqual(odemeTaslagiDogrula({ ...T, yontem: 'mahsup' }).hatalar, ['Ödeme şekli seçilmeli.']);
  assert.deepEqual(odemeTaslagiDogrula({ ...T, kapatmalar: [] }).hatalar, ['En az bir borç seç.']);
  assert.deepEqual(odemeTaslagiDogrula({ ...T, yon: 'giris', kapatmalar: [] }).hatalar, ['En az bir alacak seç.']);
  assert.deepEqual(odemeTaslagiDogrula({ ...T, artan: 5 }).hatalar, ['Tutar seçilen borçlardan fazla. Fazlası için peşin harcama gir.']);
  assert.deepEqual(odemeTaslagiDogrula({ ...T, yon: 'giris', artan: 5 }).hatalar, ['Tutar seçilen alacaklardan fazla.']);
});

test('pesin taslak', () => {
  const kat = [{ id: 4, personel_mi: false }, { id: 5, personel_mi: true }];
  const P = { tarih: '2026-12-15', yontem: 'nakit', kategori_id: 4, tutar: 100 };
  assert.equal(pesinTaslagiDogrula(P, kat).gecerli, true);
  assert.deepEqual(pesinTaslagiDogrula({ ...P, kategori_id: null }, kat).hatalar, ['Ne için ödendiğini seç.']);
  assert.deepEqual(pesinTaslagiDogrula({ ...P, tutar: 0 }, kat).hatalar, ['Tutar sıfırdan büyük olmalı.']);
  assert.deepEqual(pesinTaslagiDogrula({ ...P, kategori_id: 5 }, kat).hatalar, ['Bu gider için kişiyi seç.']);
  assert.equal(pesinTaslagiDogrula({ ...P, kategori_id: 5, personel_id: 2 }, kat).gecerli, true);
});

test('YONTEMLER dort sekil', () => assert.deepEqual(Object.keys(YONTEMLER), ['nakit', 'havale', 'kart', 'cek']));

const KISILI = [
  { kod: 'alim:1', kalan: 100, muhatap_id: 7 },
  { kod: 'alim:2', kalan: 50, muhatap_id: null },
  { kod: 'alim:3', kalan: 20, muhatap_id: null },
];
const MUH = [{ id: 7, ad: 'Bayi A' }, { id: 8, ad: 'Sahip B' }];

test('Kişi seçilmemiş secenegi yalniz kisisiz acik kalem varsa', () => {
  assert.deepEqual(kisiSecenekleri(KISILI, MUH), [[7, 'Bayi A'], [KISI_YOK, 'Kişi seçilmemiş']]);
  assert.deepEqual(kisiSecenekleri(KISILI.slice(0, 1), MUH), [[7, 'Bayi A']]);
  assert.deepEqual(kisininKalemleri(KISILI, KISI_YOK).map((y) => y.kod), ['alim:2', 'alim:3']);
  assert.deepEqual(kisininKalemleri(KISILI, '7').map((y) => y.kod), ['alim:1']);
  assert.deepEqual(kisininKalemleri(KISILI, '').map((y) => y.kod), []);
  assert.equal(secilenMuhatap(KISI_YOK), null);
  assert.equal(secilenMuhatap('7'), 7);
  assert.equal(secilenMuhatap(''), null);
});

test('baslangic kisisi: muhatapId null + kod Kişi seçilmemiş secer', () => {
  const secenek = kisiSecenekleri(KISILI, MUH);
  assert.equal(baslangicKisisi(KISILI, secenek, { muhatapId: null, kod: 'alim:2' }), KISI_YOK);
  assert.equal(baslangicKisisi(KISILI, secenek, { kod: 'alim:2' }), KISI_YOK);
  assert.equal(baslangicKisisi(KISILI, secenek, { muhatapId: 7 }), '7');
  assert.equal(baslangicKisisi(KISILI, secenek, { muhatapId: null, kod: 'alim:1' }), '7');
  assert.equal(baslangicKisisi(KISILI, secenek, { muhatapId: 8 }), null);
  assert.equal(baslangicKisisi(KISILI, secenek, {}), null);
});

test('yontemSecenekleri: kaynak tablolarin ortak yontemleri', async () => {
  const { yontemSecenekleri } = await import('../../../web/js/finans/defter/kaydet-hesap.js');
  assert.deepEqual(yontemSecenekleri(['kira']), ['nakit', 'havale', 'kart', 'cek', 'urunle']);
  assert.deepEqual(yontemSecenekleri(['alim']), ['nakit', 'havale', 'kart', 'cek', 'mahsup']);
  assert.deepEqual(yontemSecenekleri(['alim', 'kira']), ['nakit', 'havale', 'kart', 'cek']);
  assert.deepEqual(yontemSecenekleri(['kredi']), ['nakit', 'havale', 'kart', 'cek']);
  assert.deepEqual(yontemSecenekleri(['satis']), ['nakit', 'havale', 'kart', 'cek']);
  assert.deepEqual(yontemSecenekleri([]), ['nakit', 'havale', 'kart', 'cek']);
});
test('yontemSecenekleri: mevcut yontem listede yoksa eklenir', async () => {
  const { yontemSecenekleri } = await import('../../../web/js/finans/defter/kaydet-hesap.js');
  assert.deepEqual(yontemSecenekleri(['alim', 'kira'], 'urunle'), ['nakit', 'havale', 'kart', 'cek', 'urunle']);
});
