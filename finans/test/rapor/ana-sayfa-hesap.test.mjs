// Ana sayfa saf hesaplari: halka dilimleri, yuzde, SVG yolu, haftalik gruplama, alt satir.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { halkaDilimleri, halkaYollari, halkaAyiricilari, halkaHedefi, yaklasanGrupla, harcamaAltSatiri } from '../../../web/js/finans/rapor/ana-sayfa-hesap.js';

const toplamYuzde = (d) => d.reduce((t, x) => t + x.yuzde, 0);

test('halkaDilimleri: bos ve sifir toplam -> []', () => {
  assert.deepEqual(halkaDilimleri([]), []);
  assert.deepEqual(halkaDilimleri([{ ad: 'A', tutar: 0 }]), []);
  assert.deepEqual(halkaDilimleri(null), []);
});

test('halkaDilimleri: yuzdeler tam 100, en buyuk kalan yontemi', () => {
  const d = halkaDilimleri([{ ad: 'A', tutar: 1 }, { ad: 'B', tutar: 1 }, { ad: 'C', tutar: 1 }]);
  assert.deepEqual(d.map((x) => x.yuzde), [34, 33, 33]);
  const e = halkaDilimleri([{ ad: 'A', tutar: 1 }, { ad: 'B', tutar: 2 }, { ad: 'C', tutar: 4 }, { ad: 'D', tutar: 7 }, { ad: 'E', tutar: 13 }]);
  assert.equal(toplamYuzde(e), 100);
});

test('halkaDilimleri: 8 kalem -> 6 + Diger (en kucuk ikinin toplami)', () => {
  const k = [10, 20, 30, 40, 50, 60, 3, 2].map((t, i) => ({ ad: 'K' + i, tutar: t }));
  const d = halkaDilimleri(k);
  assert.equal(d.length, 7);
  assert.equal(d[0].ad, 'K5');
  assert.equal(d[6].ad, 'Diğer');
  assert.equal(d[6].tutar, 5);
  assert.equal(toplamYuzde(d), 100);
});

test('halkaDilimleri: 6 kalem Diger yok; ana_kalem de kabul edilir', () => {
  const d = halkaDilimleri([1, 2, 3, 4, 5, 6].map((t) => ({ ana_kalem: 'G' + t, tutar: t })));
  assert.equal(d.length, 6);
  assert.equal(d[0].ad, 'G6');
});

test('halkaDilimleri: tek kalem yuzde 100; sayi metni tutar', () => {
  assert.deepEqual(halkaDilimleri([{ ad: 'Gübre', tutar: '1500.50' }]), [{ ad: 'Gübre', tutar: 1500.5, yuzde: 100 }]);
});

test('halkaYollari: tek dilim tam halka, iki yari yay', () => {
  const y = halkaYollari([{ ad: 'Gübre', tutar: 5, yuzde: 100 }]);
  assert.equal(y.length, 1);
  assert.equal(y[0].ad, 'Gübre');
  assert.equal((y[0].d.match(/A/g) || []).length, 2);
});

test('halkaYollari: cok dilim, her biri tek yay; bos -> []', () => {
  const y = halkaYollari([{ ad: 'A', tutar: 3, yuzde: 60 }, { ad: 'B', tutar: 2, yuzde: 40 }]);
  assert.equal(y.length, 2);
  assert.ok(y.every((p) => (p.d.match(/A/g) || []).length === 1));
  assert.match(y[0].d, / 0 1 1 /); // 60% > yarim: buyuk yay bayragi
  assert.deepEqual(halkaYollari([]), []);
  assert.ok(!/NaN/.test(y[0].d + y[1].d));
});

const S = (vade, gecikti = false, i = 0) => ({ kod: 'K' + i, vade_tarihi: vade, kalan: 100, gecikti });

test('yaklasanGrupla: 10 satir veya az -> tek grup, baslik null', () => {
  const s = Array.from({ length: 10 }, (_, i) => S('2026-12-25', false, i));
  assert.deepEqual(yaklasanGrupla(s, '2026-12-19'), [{ baslik: null, satirlar: s }]);
  assert.deepEqual(yaklasanGrupla([], '2026-12-19'), [{ baslik: null, satirlar: [] }]);
});

test('yaklasanGrupla: 12 satir -> Gecikti, Bu hafta, Gelecek hafta, ay haftasi', () => {
  // 2026-12-19 Cumartesi; bu hafta Pzt 14 Ara, gelecek 21 Ara, sonraki 28 Ara.
  const s = [S('2026-12-10', true, 1), S('2026-12-12', true, 2), S('2026-12-20', false, 3), S('2026-12-21', false, 4),
    S('2026-12-27', false, 5), S('2026-12-28', false, 6), S('2027-01-03', false, 7), S('2027-01-04', false, 8),
    S('2027-01-05', false, 9), S('2027-01-10', false, 10), S('2027-01-11', false, 11), S('2027-01-15', false, 12)];
  const g = yaklasanGrupla(s, '2026-12-19');
  assert.deepEqual(g.map((x) => x.baslik), ['Gecikti', 'Bu hafta', 'Gelecek hafta', '28 Aralık haftası', '4 Ocak haftası', '11 Ocak haftası']);
  assert.equal(g[0].satirlar.length, 2);
  assert.equal(g[1].satirlar.length, 1);
  assert.equal(g[2].satirlar.length, 2);
  assert.equal(g[3].satirlar.length, 2);
  assert.equal(g[4].satirlar.length, 3);
  assert.equal(g[5].satirlar.length, 2);
  assert.equal(g.reduce((t, x) => t + x.satirlar.length, 0), 12);
});

test('yaklasanGrupla: pazar gunu bugun ayni haftada sayilir; yil gecisi', () => {
  const s = Array.from({ length: 11 }, (_, i) => S('2026-12-27', false, i));
  s.push(S('2027-01-01', false, 99));
  const g = yaklasanGrupla(s, '2026-12-27'); // Pazar -> hafta Pzt 21 Ara
  assert.deepEqual(g.map((x) => x.baslik), ['Bu hafta', 'Gelecek hafta']);
  assert.equal(g[1].satirlar.length, 1);
});

test('harcamaAltSatiri', () => {
  assert.equal(harcamaAltSatiri({ odenen: 1234.5, odenecek: 100 }), 'ödendi 1.234,50 TL · ödenecek 100,00 TL');
  assert.equal(harcamaAltSatiri({ odenen: 0, odenecek: 0 }), 'ödendi 0,00 TL · ödenecek 0,00 TL');
});

test('halkaYollari: %99,7 dilim yuvarlanmis yuzde 100 olsa da bos yay cizmez', () => {
  const dil = halkaDilimleri([{ ad: 'A', tutar: 997 }, { ad: 'B', tutar: 3 }]);
  assert.deepEqual(dil.map((x) => x.yuzde), [100, 0]);
  const y = halkaYollari(dil);
  const n = y[0].d.match(/M ([\d.-]+) ([\d.-]+) A \S+ \S+ 0 (\d) 1 ([\d.-]+) ([\d.-]+)$/);
  assert.ok(n, y[0].d);
  assert.ok(n[1] !== n[4] || n[2] !== n[5]);
  assert.equal(n[3], '1');
  assert.equal((y[0].d.match(/A/g) || []).length, 1);
});

test('halkaDilimleri: bos ana_kalem -> Genel', () => {
  assert.equal(halkaDilimleri([{ ana_kalem: null, tutar: 5 }])[0].ad, 'Genel');
});

test('yaklasanGrupla: tarihsiz satirlar en sonda Tarihsiz grubunda; 11 satir gruplanir', () => {
  const s = Array.from({ length: 10 }, (_, i) => S('2026-12-20', false, i));
  s.push({ kod: 'T', vade_tarihi: null, kalan: 1, gecikti: false });
  const g = yaklasanGrupla(s, '2026-12-19');
  assert.deepEqual(g.map((x) => x.baslik), ['Bu hafta', 'Tarihsiz']);
  assert.equal(g[1].satirlar[0].kod, 'T');
});

test('halkaAyiricilari: tek dilimde yok; her dilim baslangicinda halka kalinligi boyunca', () => {
  assert.deepEqual(halkaAyiricilari([]), []);
  assert.deepEqual(halkaAyiricilari([{ ad: 'Gübre', tutar: 5 }]), []);
  const a = halkaAyiricilari([{ ad: 'A', tutar: 1 }, { ad: 'B', tutar: 1 }], { r: 60, kalinlik: 18 });
  assert.deepEqual(a, [{ x1: 60, y1: 18, x2: 60, y2: 0 }, { x1: 60, y1: 102, x2: 60, y2: 120 }]);
  const ceyrek = halkaAyiricilari([{ ad: 'A', tutar: 1 }, { ad: 'B', tutar: 3 }], { r: 60, kalinlik: 18 });
  assert.deepEqual(ceyrek[1], { x1: 102, y1: 60, x2: 120, y2: 60 });
});

test('halkaHedefi: Kira -> Kira paneli, Faiz ve banka -> Krediler, Diğer -> suzgecsiz Harcama', () => {
  assert.deepEqual(halkaHedefi('Kira'), { ekran: 'kira', kalem: null });
  assert.deepEqual(halkaHedefi('Faiz ve banka'), { ekran: 'krediler', kalem: null });
  assert.deepEqual(halkaHedefi('Diğer'), { ekran: 'harcama', kalem: null });
  assert.deepEqual(halkaHedefi('Gübre'), { ekran: 'harcama', kalem: 'Gübre' });
});
