import { test } from 'node:test';
import assert from 'node:assert/strict';
import { yeniVeritabani, goclerUygula, sor } from '../yardimci.mjs';
import { CARPAN_ORNEKLERI } from '../birim-ornekleri.mjs';

async function hazir() {
  const db = await yeniVeritabani({ sonGoc: '027' });
  await goclerUygula(db, { ilkGoc: '028' });
  return db;
}
async function temel(db) {
  const [m] = await sor(db, "insert into muhataplar (ad, tur) values ('Bayi A', 'tedarikci') returning id");
  const [k] = await sor(db, "select id from gider_kategorileri where ad = 'Mazot'");
  return { bayi: m.id, kategori: k.id };
}
async function girdi(db, ad, birim, stoklu = true) {
  const [g] = await sor(db, 'insert into girdiler (ad, birim, stoklu) values ($1, $2, $3) returning id', [ad, birim, stoklu]);
  return g.id;
}
function alim(db, t, kalem) {
  return sor(db, 'select alim_kaydet($1::jsonb) as id', [JSON.stringify({
    tarih: '2026-11-01', muhatap_id: t.bayi, odeme_sekli: 'nakit',
    kalemler: [{ kategori_id: t.kategori, tutar: 1000, ...kalem }],
  })]);
}

test('birim: carpan', async () => {
  const db = await hazir();
  for (const o of CARPAN_ORNEKLERI) {
    const [r] = await sor(db, 'select birim_carpani($1, $2, $3) as c', [o.birim, o.taban, o.paket]);
    assert.equal(r.c === null ? null : Number(r.c), o.carpan, JSON.stringify(o));
  }
});

test('birim: miktar ile stok miktari uyusmazsa reddeder', async () => {
  const db = await hazir();
  const t = await temel(db);
  const g = await girdi(db, 'Üre', 'kg');
  await assert.rejects(
    alim(db, t, { girdi_id: g, miktar: 10000, birim: 'kg', taban_miktar: 50 }),
    /Stoğa girecek miktar/);
});

test('birim: stok miktari bos ise hesaplanir', async () => {
  const db = await hazir();
  const t = await temel(db);
  const l = await girdi(db, 'İlaç A', 'L');
  const kg = await girdi(db, 'Üre', 'kg');
  await alim(db, t, { girdi_id: l, miktar: 20, birim: 'bidon', paket_boyu: 5 });
  await alim(db, t, { girdi_id: kg, miktar: 10, birim: 'ton' });
  const [a] = await sor(db, 'select taban_miktar::float as t from alim_kalemleri where girdi_id = $1', [l]);
  const [b] = await sor(db, 'select taban_miktar::float as t from alim_kalemleri where girdi_id = $1', [kg]);
  assert.equal(a.t, 100);
  assert.equal(b.t, 10000);
  const [s] = await sor(db, 'select miktar::float as m from stok_hareketleri where girdi_id = $1', [l]);
  assert.equal(s.m, 100);
});

test('birim: cevrilemeyen birim reddedilir', async () => {
  const db = await hazir();
  const t = await temel(db);
  const g = await girdi(db, 'Üre', 'kg');
  await assert.rejects(alim(db, t, { girdi_id: g, miktar: 5, birim: 'L' }), /stok birimi kg/);
  await assert.rejects(alim(db, t, { girdi_id: g, miktar: 5, birim: 'çuval' }), /Bir çuval kaç kg/);
});

test('birim: girdi birimi listeden, eski birimler normallesir', async () => {
  const db = await yeniVeritabani({ sonGoc: '027' });
  await sor(db, "insert into girdiler (ad, birim, stoklu) values ('A', 'lt', true), ('B', 'Kg', true), ('C', 'demet', false)");
  await goclerUygula(db, { ilkGoc: '028' });
  const r = await sor(db, 'select ad, birim from girdiler order by ad');
  assert.deepEqual(r.map((x) => x.birim), ['L', 'kg', 'demet']);
  await sor(db, "update girdiler set ad = 'C2' where ad = 'C'");
  await assert.rejects(sor(db, "insert into girdiler (ad, birim, stoklu) values ('D', 'demet', false)"), /Birim listeden seçilmeli/);
  await assert.rejects(sor(db, "insert into girdiler (ad, birim, stoklu) values ('E', 'da', true)"),
    /Stoklu girdinin birimi kg, L ya da adet olmalı/);
});

test('birim: alimi olan girdinin birimi ve stoklu durumu degismez', async () => {
  const db = await hazir();
  const t = await temel(db);
  const g = await girdi(db, 'Üre', 'kg');
  await alim(db, t, { girdi_id: g, miktar: 10, birim: 'kg' });
  await assert.rejects(sor(db, "update girdiler set birim = 'L' where id = $1", [g]), /alımı var; birimi değiştirilemez/);
  await assert.rejects(sor(db, 'update girdiler set stoklu = false where id = $1', [g]), /alımı var; birimi değiştirilemez/);
  await sor(db, "update girdiler set ad = 'Üre 2' where id = $1", [g]);
});

test('birim R9: 028 oncesi eski kayitlar duzenlenebilir kalir', async () => {
  const db = await yeniVeritabani({ sonGoc: '027' });
  const t = await temel(db);
  const g = await girdi(db, 'Torbalı', 'torba');
  const r = await alim(db, t, { girdi_id: g, miktar: 3, birim: 'torba', taban_miktar: 3 });
  const alimId = r[0].id;
  await sor(db, "update alim_kalemleri set birim = 'parti' where alim_id = $1", [alimId]);
  await goclerUygula(db, { ilkGoc: '028' });
  await sor(db, "update girdiler set ad = 'Torbalı 2' where id = $1", [g]);
  await sor(db, "update alim_kalemleri set aciklama = 'not' where alim_id = $1", [alimId]);
  await sor(db, 'update alimlar set iptal = true where id = $1', [alimId]);
  const [x] = await sor(db, 'select iptal from alimlar where id = $1', [alimId]);
  assert.equal(x.iptal, true);
});
