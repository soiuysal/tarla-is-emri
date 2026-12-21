// Isler filtre seciminin saf cekirdegi. Calistirma: node --test "test/*.test.js"
const test = require('node:test');
const assert = require('node:assert');
const FS = require('../web/js/isler/filtre-secici.js');

const isler = [
  { is_id: '1', is_turu: 'İlaçlama', alt_tur: '', durum: 'Tamamlandı', tamamlayan: 'Hakkı', girdiler: [{ ad: 'Glifosat' }] },
  { is_id: '2', is_turu: 'İlaçlama', alt_tur: '', durum: 'Tamamlandı', tamamlayan: 'Mehmet', girdiler: [{ ad: 'Glifosat' }, { ad: 'Bor yaprak gübresi' }] },
  { is_id: '3', is_turu: 'Gübreleme', alt_tur: '', durum: 'Tamamlandı', tamamlayan: '' },
  { is_id: '4', is_turu: 'Toprak işleme', alt_tur: 'Pulluk', durum: 'Yapılacak', tamamlayan: '' },
  { is_id: '5', is_turu: 'Toprak işleme', alt_tur: ' pulluk', durum: 'Yapılacak', tamamlayan: '' },
  { is_id: '6', is_turu: 'Toprak işleme', alt_tur: 'PULLUK', durum: 'Yapılacak', tamamlayan: '' },
  { is_id: '7', is_turu: 'Toprak işleme', alt_tur: '', durum: 'Yapılacak', tamamlayan: '' }
];
const ids = (l) => l.map((i) => i.is_id);
const sec = (o) => Object.assign(FS.bos(), o);

test('bos: bos secim her isi gecirir', () => {
  assert.deepStrictEqual(ids(FS.suz(isler, FS.bos())), ['1', '2', '3', '4', '5', '6', '7']);
});

test('suz: urun suzgeci, girdiler olmayan is hata vermez', () => {
  assert.deepStrictEqual(ids(FS.suz(isler, sec({ urun: ['Glifosat'] }))), ['1', '2']);
});

test('suz: urunMod biri / hepsi', () => {
  const iki = ['Glifosat', 'Bor yaprak gübresi'];
  assert.deepStrictEqual(ids(FS.suz(isler, sec({ urun: iki, urunMod: 'biri' }))), ['1', '2']);
  assert.deepStrictEqual(ids(FS.suz(isler, sec({ urun: iki, urunMod: 'hepsi' }))), ['2']);
});

test('suz: tur secenekleri arasinda VEYA, secimler arasinda VE', () => {
  assert.deepStrictEqual(ids(FS.suz(isler, sec({ tur: ['İlaçlama', 'Gübreleme'] }))), ['1', '2', '3']);
  assert.deepStrictEqual(ids(FS.suz(isler, sec({ tur: ['İlaçlama', 'Gübreleme'], sofor: ['Mehmet'] }))), ['2']);
});

test('suz: alt tur buyuk/kucuk harf ve bosluk farkini yok sayar', () => {
  assert.deepStrictEqual(ids(FS.suz(isler, sec({ alt: [FS.anahtar('Pulluk')] }))), ['4', '5', '6']);
});

test('secenekler alt: tek secenek, bos olan listelenmez', () => {
  const o = FS.secenekler(isler, 'alt', FS.bos());
  assert.strictEqual(o.length, 1);
  assert.strictEqual(o[0].adet, 3);
  assert.strictEqual(o[0].etiket, 'Pulluk');
});

test('secenekler: sayilar diger secimlere uyar', () => {
  const o = FS.secenekler(isler, 'alt', sec({ tur: ['İlaçlama'] }));
  assert.deepStrictEqual(o, []);
  const t = FS.secenekler(isler, 'tur', sec({ tur: ['İlaçlama'] }));
  assert.strictEqual(t.length, 3, 'kendi secimi hesaba katilmaz');
});

test('secenekler: verisi kalmayan secili deger 0 adetle kalir', () => {
  const o = FS.secenekler(isler, 'urun', sec({ urun: ['Yok'] }));
  assert.deepStrictEqual(o.filter((x) => x.deger === 'Yok'), [{ deger: 'Yok', etiket: 'Yok', adet: 0 }]);
});

test('secenekler sofor: bos tamamlayan Belirtilmemis olur', () => {
  const o = FS.secenekler(isler.filter((i) => i.durum === 'Tamamlandı'), 'sofor', FS.bos());
  assert.ok(o.some((x) => x.deger === '' && x.etiket === 'Belirtilmemiş'));
  assert.deepStrictEqual(ids(FS.suz(isler, sec({ sofor: [''] }))).slice(0, 1), ['3']);
});

test('etkin: sofor gizliyken yok sayilir, girdi degismez', () => {
  const s = sec({ sofor: ['Hakkı'] });
  assert.deepStrictEqual(FS.etkin(s, false).sofor, []);
  assert.deepStrictEqual(s.sofor, ['Hakkı']);
  assert.strictEqual(FS.etkin(s, true).sofor[0], 'Hakkı');
});

test('gorunur', () => {
  assert.strictEqual(FS.gorunur(isler, 'urun'), true);
  assert.strictEqual(FS.gorunur([isler[2]], 'urun'), false);
  assert.strictEqual(FS.gorunur([isler[6]], 'alt'), false);
  assert.strictEqual(FS.gorunur(isler, 'alt'), true);
});

test('anahtar: Turkce kucuk harf', () => {
  assert.strictEqual(FS.anahtar('  İlaç  Lama '), 'ilaç lama');
  assert.strictEqual(FS.anahtar('ISIK'), 'ısık');
  assert.strictEqual(FS.anahtar(null), '');
});

test('panelHtml: sayilar, secili ve kacis', () => {
  const l = [{ deger: 'a', etiket: 'İlaçlama', adet: 3 }, { deger: 'b', etiket: '<b>x</b>', adet: 1 }];
  const h = FS.panelHtml(l, ['a'], '', null);
  assert.ok(h.includes('3 iş'));
  assert.ok(h.includes('data-deger="a" checked'));
  assert.ok(!h.includes('<b>x</b>'));
  assert.ok(h.includes('&lt;b&gt;x&lt;/b&gt;'));
});

test('panelHtml: Turkce arama', () => {
  const l = [{ deger: 'a', etiket: 'İlaçlama', adet: 3 }, { deger: 'b', etiket: 'Pulluk', adet: 1 }];
  const h = FS.panelHtml(l, [], 'ilaç', null);
  assert.ok(h.includes('İlaçlama') && !h.includes('Pulluk'));
  assert.ok(FS.panelHtml(l, [], 'zzz', null).includes('Eşleşen seçenek yok'));
});

test('panelHtml: kategori basliklari, basliksizlar sonda', () => {
  const l = [{ deger: 'x', etiket: 'X', adet: 1 }, { deger: 'h', etiket: 'H', adet: 1 }, { deger: 'f', etiket: 'F', adet: 1 }];
  const k = { h: 'Herbisit', f: 'Fungisit' };
  const h = FS.panelHtml(l, [], '', (d) => k[d] || '');
  assert.strictEqual((h.match(/fs-grup/g) || []).length, 2);
  assert.ok(h.indexOf('Fungisit') < h.indexOf('Herbisit'));
  assert.ok(h.indexOf('Herbisit') < h.indexOf('>X<'));
});
