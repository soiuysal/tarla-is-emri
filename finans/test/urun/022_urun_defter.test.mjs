import { test } from 'node:test';
import assert from 'node:assert/strict';
import { yeniVeritabani, goclerUygula, sor, tabloKurallariniDogrula } from '../yardimci.mjs';

const ISLEM = '44444444-4444-4444-4444-444444444444';
const gun = (d) => new Date(d).toISOString().slice(0, 10);

async function hazirla(opts) {
  const db = await yeniVeritabani(opts);
  const [a] = await sor(db, "insert into muhataplar (ad, tur) values ('Alıcı C', 'alici') returning id");
  const [s] = await sor(db, "select sezon_garanti('2026-12-01') as id");
  return { db, alici: a.id, sezon: s.id };
}
const tarihOku = async (db, id) => (await sor(db, 'select tahsil_tarihi from satislar where id = $1', [id]))[0].tahsil_tarihi;
const ISO = (v) => (v ? gun(v) : null);

// net = 10 ton * 8500 - %2 stopaj = 83300
async function satis83300(h, tahsil) {
  const [r] = await sor(h.db,
    `insert into satislar (sezon_id, mahsul, tarih, alici_id, miktar_ton, birim_fiyat, stopaj_yuzde, beklenen_tahsilat ${tahsil ? ', tahsil_tarihi' : ''})
     values ($1, 'Kanola', '2026-12-01', $2, 10, 8500, 2, '2026-12-16' ${tahsil ? `, '${tahsil}'` : ''}) returning id, net_tutar`, [h.sezon, h.alici]);
  assert.equal(Number(r.net_tutar), 83300);
  return r.id;
}

test('eski tahsil tarihi tahsilata tasinir', async () => {
  const h = await hazirla({ sonGoc: '021' });
  const id = await satis83300(h, '2026-12-10');
  await goclerUygula(h.db, { ilkGoc: '022' });
  const t = await sor(h.db, 'select tarih, tutar::text as tutar, iptal from satis_tahsilatlari where satis_id = $1', [id]);
  assert.equal(t.length, 1);
  assert.equal(t[0].tutar, '83300.00');
  assert.equal(gun(t[0].tarih), '2026-12-10');
  assert.equal(ISO(await tarihOku(h.db, id)), '2026-12-10');
});

test('kismi tahsilat tarihi bos birakir, tam tahsilat doldurur', async () => {
  const h = await hazirla();
  const id = await satis83300(h);
  await sor(h.db, "select satis_tahsilati_ekle($1, '2026-12-10', 30000, 'havale', null, null)", [id]);
  assert.equal(await tarihOku(h.db, id), null);
  await sor(h.db, "select satis_tahsilati_ekle($1, '2027-01-12', 53300, 'havale', null, $2)", [id, ISLEM]);
  assert.equal(ISO(await tarihOku(h.db, id)), '2027-01-12');
  const [r] = await sor(h.db, 'select satis_islem_iptal($1) as n', [ISLEM]);
  assert.equal(r.n, 1);
  assert.equal(await tarihOku(h.db, id), null);
});

test('tahsil tarihi elle yazilamaz', async () => {
  const h = await hazirla();
  const id = await satis83300(h);
  await assert.rejects(h.db.exec(`update satislar set tahsil_tarihi = '2026-12-20' where id = ${id}`),
    /Tahsilat, tahsilat kaydıyla girilir\./);
  await assert.rejects(satis83300(h, '2026-12-20'), /Tahsilat, tahsilat kaydıyla girilir\./);
  // yenileme sonrasi da elle yazma reddedilir
  await sor(h.db, "select satis_tahsilati_ekle($1, '2026-12-10', 100, 'nakit', null, null)", [id]);
  await assert.rejects(h.db.exec(`update satislar set tahsil_tarihi = '2026-12-20' where id = ${id}`),
    /Tahsilat, tahsilat kaydıyla girilir\./);
});

test('satis_tahsil_et eski sekme icin', async () => {
  const h = await hazirla();
  const id = await satis83300(h);
  await sor(h.db, "select satis_tahsilati_ekle($1, '2026-12-10', 30000, 'havale', null, null)", [id]);
  await sor(h.db, "select satis_tahsil_et($1, '2027-01-12')", [id]);
  const t = await sor(h.db, 'select tutar::text as tutar, yontem from satis_tahsilatlari where satis_id = $1 and not iptal order by id', [id]);
  assert.deepEqual(t.map((x) => x.tutar), ['30000.00', '53300.00']);
  assert.equal(t[1].yontem, 'havale');
  assert.equal(ISO(await tarihOku(h.db, id)), '2027-01-12');
  await sor(h.db, 'select satis_tahsil_et($1, null)', [id]);
  assert.equal((await sor(h.db, 'select 1 from satis_tahsilatlari where satis_id = $1 and not iptal', [id])).length, 0);
  assert.equal(await tarihOku(h.db, id), null);
});

test('fazla tahsilat reddedilir', async () => {
  const h = await hazirla();
  const id = await satis83300(h);
  await assert.rejects(sor(h.db, "select satis_tahsilati_ekle($1, '2026-12-10', 83300.01, 'havale', null, null)", [id]),
    /Tahsilat, kalan alacağı aşıyor\./);
  await assert.rejects(sor(h.db, "select satis_tahsilati_ekle($1, '2026-11-30', 100, 'havale', null, null)", [id]),
    /Tahsilat tarihi satış tarihinden önce olamaz\./);
  await sor(h.db, "select satis_tahsilati_ekle($1, '2026-12-10', 83300, 'havale', null, null)", [id]);
  await assert.rejects(sor(h.db, "select satis_tahsilati_ekle($1, '2026-12-11', 0.01, 'nakit', null, null)", [id]),
    /Tahsilat, kalan alacağı aşıyor\./);
});

test('urun_defteri satirlari', async () => {
  const h = await hazirla();
  const id = await satis83300(h);
  const [{ oid }] = await sor(h.db, "select satis_tahsilati_ekle($1, '2026-12-10', 30000, 'havale', 'not', $2) as oid", [id, ISLEM]);
  const satirlar = await sor(h.db, 'select * from urun_defteri order by durum');
  assert.equal(satirlar.length, 2);
  assert.equal(Object.keys(satirlar[0]).length, 18);
  const [pilot] = await sor(h.db, "select ciftlik_id from isletme.ciftlikler where kod = 'pilot'");
  const bek = satirlar.find((s) => s.durum === 'beklenen');
  assert.deepEqual([bek.kaynak, bek.kaynak_id, bek.yukumluluk, bek.yon, Number(bek.miktar), Number(bek.tl_karsilik), bek.birim, bek.ne, bek.mahsul, bek.aciklama, bek.muhatap_id, bek.sezon_id, bek.ciftlik_id, bek.islem_no, bek.yontem],
    ['satis', id, `satis:${id}`, 'giris', 83300, 83300, 'TL', 'satis', 'Kanola', 'Kanola satışı', h.alici, h.sezon, pilot.ciftlik_id, null, null]);
  assert.equal(gun(bek.tarih), '2026-12-16');
  const tah = satirlar.find((s) => s.durum === 'gerceklesen');
  assert.deepEqual([tah.kaynak, tah.kaynak_id, tah.yukumluluk, tah.yon, Number(tah.miktar), tah.yontem, tah.islem_no, tah.muhatap_id, tah.mahsul, tah.ne, tah.tarla_id, tah.sezon_id],
    ['satis_tahsilat', oid, `satis:${id}`, 'giris', 30000, 'havale', ISLEM, h.alici, 'Kanola', 'satis', null, h.sezon]);
  await sor(h.db, 'select satis_islem_iptal($1)', [ISLEM]);
  assert.equal((await sor(h.db, "select 1 from urun_defteri where kaynak = 'satis_tahsilat'")).length, 0);
  await h.db.exec('update satislar set iptal = true');
  assert.equal((await sor(h.db, 'select 1 from urun_defteri')).length, 0);
});

test('satis_tahsilatlari tablo kurallari', async () => {
  const h = await hazirla();
  await tabloKurallariniDogrula(h.db, 'satis_tahsilatlari', 'finans.urun');
});
