import { test } from 'node:test';
import assert from 'node:assert/strict';
import { yeniVeritabani, sor, tabloKurallariniDogrula } from '../yardimci.mjs';

async function hazirla() {
  const db = await yeniVeritabani();
  const [s] = await sor(db, "select sezon_garanti('2026-12-01') as id");
  const [m] = await sor(db, "insert into muhataplar (ad, tur) values ('Kooperatif C', 'kurum') returning id");
  return { db, sezon: s.id, muhatap: m.id };
}
const ekle = (h, tur = 'destek', tutar = 25000, tarih = '2026-12-05') => sor(h.db,
  `insert into gelirler (tur, alt_tur, sezon_id, tarih, tutar, muhatap_id, yontem)
   values ($1, 'Fark ödemesi', $2, $3, $4, $5, 'havale') returning id, islem_no`,
  [tur, h.sezon, tarih, tutar, h.muhatap]).then((r) => r[0]);

test('gelirler tablo kurallari', async () => {
  const h = await hazirla();
  await tabloKurallariniDogrula(h.db, 'gelirler', 'finans.urun');
});

test('gelir defterde gerceklesen giris', async () => {
  const h = await hazirla();
  const g = await ekle(h);
  const r = await sor(h.db, "select * from defter_hareketleri where kaynak = 'gelir'");
  assert.equal(r.length, 1);
  assert.equal(r[0].kaynak_id, g.id);
  assert.equal(r[0].yon, 'giris');
  assert.equal(r[0].durum, 'gerceklesen');
  assert.equal(r[0].birim, 'TL');
  assert.equal(Number(r[0].miktar), 25000);
  assert.equal(r[0].yukumluluk, null);
  assert.equal(r[0].aciklama, 'Fark ödemesi');
  const [d] = await sor(h.db, 'select aciklama from defter_hareketleri where kaynak_id = $1', [(await ekle(h, 'diger', 10, '2026-12-06')).id]);
  assert.equal(d.aciklama, 'Fark ödemesi');
  const [x] = await sor(h.db, "insert into gelirler (tur, sezon_id, tarih, tutar, yontem) values ('diger', $1, '2026-12-07', 5, 'nakit') returning id", [h.sezon]);
  const [y] = await sor(h.db, "select aciklama from defter_hareketleri where kaynak = 'gelir' and kaynak_id = $1", [x.id]);
  assert.equal(y.aciklama, 'Diğer gelir');
  const aylar = await sor(h.db, "select * from rapor_nakit_aylik($1, '2026-12-10') where ay = '2026-12-01'", [h.sezon]);
  assert.equal(Number(aylar[0].gelen), 25015);
});

test('gelir iptali', async () => {
  const h = await hazirla();
  const g = await ekle(h);
  const [r] = await sor(h.db, 'select islem_iptal($1) as n', [g.islem_no]);
  assert.equal(r.n, 1);
  const [t] = await sor(h.db, 'select iptal from gelirler where id = $1', [g.id]);
  assert.equal(t.iptal, true);
  assert.equal((await sor(h.db, "select 1 from defter_hareketleri where kaynak = 'gelir'")).length, 0);
});

test('gelir yukumluluk olusturmaz', async () => {
  const h = await hazirla();
  const once = await sor(h.db, 'select count(*)::int as n from yukumlulukler');
  await ekle(h);
  const sonra = await sor(h.db, 'select count(*)::int as n from yukumlulukler');
  assert.equal(sonra[0].n, once[0].n);
});

test('gelir kontrolleri', async () => {
  const h = await hazirla();
  await assert.rejects(ekle(h, 'baska'));
  await assert.rejects(ekle(h, 'destek', 0));
});
