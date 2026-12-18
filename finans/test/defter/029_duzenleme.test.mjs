import { test } from 'node:test';
import assert from 'node:assert/strict';
import { yeniVeritabani, goclerUygula, sor } from '../yardimci.mjs';

async function hazir() {
  const db = await yeniVeritabani({ sonGoc: '028' });
  await goclerUygula(db, { ilkGoc: '029' });
  const [m] = await sor(db, "insert into muhataplar (ad, tur) values ('Bayi A', 'tedarikci') returning id");
  const [k] = await sor(db, "select id from gider_kategorileri where ad = 'Mazot'");
  const [s] = await sor(db, "select sezon_garanti('2026-11-20') as id");
  return { db, bayi: m.id, kategori: k.id, sezon: s.id };
}
const taslak = (h, kalem, ekstra = {}) => ({
  tarih: '2026-11-01', muhatap_id: h.bayi, odeme_sekli: 'vadeli', vade_tarihi: '2027-03-01',
  kalemler: [{ kategori_id: h.kategori, aciklama: 'Gübre', tutar: 10000, ...kalem }], ...ekstra,
});
const kaydet = async (h, t) => (await sor(h.db, 'select alim_kaydet($1::jsonb) as id', [JSON.stringify(t)]))[0].id;
const duzelt = async (h, id, t) => (await sor(h.db, 'select alim_duzelt($1, $2::jsonb) as id', [id, JSON.stringify(t)]))[0].id;
const odeme = (h, alim, tutar) => sor(h.db,
  "insert into odemeler (alim_id, tarih, tutar, yontem) values ($1, '2026-11-05', $2, 'havale')", [alim, tutar]);
const alimSatiri = async (h, id) => (await sor(h.db, 'select * from alimlar where id = $1', [id]))[0];

test('alim_duzelt: yeni alim, eski iptal ve bagli, odemeler tasinir', async () => {
  const h = await hazir();
  const a = await kaydet(h, taslak(h, {}));
  await odeme(h, a, 3000);
  const b = await duzelt(h, a, taslak(h, { tutar: 12000 }));
  assert.equal((await alimSatiri(h, a)).iptal, true);
  const yeni = await alimSatiri(h, b);
  assert.equal(yeni.iptal, false);
  assert.equal(String(yeni.duzeltilen_alim_id), String(a));
  const o = await sor(h.db, 'select alim_id, iptal from odemeler');
  assert.equal(o.length, 1);
  assert.equal(String(o[0].alim_id), String(b));
  const [oz] = await sor(h.db, 'select alim_odenecek_toplam($1)::float as t', [b]);
  assert.equal(oz.t, 12000);
  const y = await sor(h.db, "select 1 from yukumlulukler where kod = $1", ['alim:' + a]);
  assert.equal(y.length, 0);
});

test('alim_duzelt: stok ve ortalama maliyet yeni miktarla', async () => {
  const h = await hazir();
  const [g] = await sor(h.db, "insert into girdiler (ad, birim, stoklu) values ('Üre', 'kg', true) returning id");
  const a = await kaydet(h, taslak(h, { girdi_id: g.id, miktar: 10000, birim: 'kg', tutar: 100000 }));
  await duzelt(h, a, taslak(h, { girdi_id: g.id, miktar: 8000, birim: 'kg', tutar: 80000 }));
  const [r] = await sor(h.db,
    "select stok_miktari($1, '2026-12-01')::float as m, ortalama_maliyet($1, '2026-12-01')::float as o", [g.id]);
  assert.equal(r.m, 8000);
  assert.equal(r.o, 10);
});

test('alim_duzelt: odenenin altina inen toplam reddedilir', async () => {
  const h = await hazir();
  const a = await kaydet(h, taslak(h, { tutar: 10000 }));
  await odeme(h, a, 5000);
  await assert.rejects(duzelt(h, a, taslak(h, { tutar: 4000 })),
    /5\.000,00 TL ödenmiş; yeni toplam 4\.000,00 TL bundan az olamaz/);
  assert.equal((await alimSatiri(h, a)).iptal, false);
  assert.equal((await sor(h.db, 'select count(*)::int c from alimlar'))[0].c, 1);
});

test('alim_duzelt: sayimdan sonra duzeltme reddedilir, hicbir sey degismez', async () => {
  const h = await hazir();
  const [g] = await sor(h.db, "insert into girdiler (ad, birim, stoklu) values ('Üre', 'kg', true) returning id");
  const a = await kaydet(h, taslak(h, { girdi_id: g.id, miktar: 100, birim: 'kg', tutar: 1000 }));
  await sor(h.db, "select sayim_kaydet($1, '2026-11-10', 90, false, null)", [g.id]);
  const once = (await sor(h.db, 'select count(*)::int c from alimlar'))[0].c;
  await assert.rejects(duzelt(h, a, taslak(h, { girdi_id: g.id, miktar: 80, birim: 'kg', tutar: 800 })), /sayım/);
  assert.equal((await sor(h.db, 'select count(*)::int c from alimlar'))[0].c, once);
  assert.equal((await alimSatiri(h, a)).iptal, false);
});

test('alim_duzelt: ikinci duzeltme zinciri korur', async () => {
  const h = await hazir();
  const a = await kaydet(h, taslak(h, {}));
  const b = await duzelt(h, a, taslak(h, { tutar: 11000 }));
  const c = await duzelt(h, b, taslak(h, { tutar: 12000 }));
  assert.equal((await alimSatiri(h, a)).iptal, true);
  assert.equal((await alimSatiri(h, b)).iptal, true);
  const sc = await alimSatiri(h, c);
  assert.equal(sc.iptal, false);
  assert.equal(String(sc.duzeltilen_alim_id), String(b));
  assert.equal(String((await alimSatiri(h, b)).duzeltilen_alim_id), String(a));
});

test('alim_duzelt: iptal edilmis ve pesin harcama alimi reddedilir', async () => {
  const h = await hazir();
  const a = await kaydet(h, taslak(h, {}));
  await sor(h.db, 'update alimlar set iptal = true where id = $1', [a]);
  await assert.rejects(duzelt(h, a, taslak(h, {})), /İptal edilmiş alım düzenlenemez/);
  const [p] = await sor(h.db, 'select pesin_harcama_kaydet($1::jsonb) as id', [JSON.stringify(
    { tarih: '2026-11-02', tutar: 500, yontem: 'nakit', kategori_id: h.kategori })]);
  await assert.rejects(duzelt(h, p.id, taslak(h, {})), /peşin harcama; peşin harcamayı düzenle/);
});

test('koruma: kredi, satis, kira odenenin altina inemez', async () => {
  const h = await hazir();
  const [kr] = await sor(h.db, `insert into krediler (banka, tutar, faiz_yillik_yuzde, kullanim_tarihi, vade_tarihi)
    values ('Banka B', 100000, 0, '2026-11-01', '2027-11-01') returning id`);
  await sor(h.db, "insert into kredi_odemeleri (kredi_id, tarih, tutar, yontem) values ($1, '2026-12-01', 40000, 'havale')", [kr.id]);
  await assert.rejects(sor(h.db, 'update krediler set tutar = 30000 where id = $1', [kr.id]), /40\.000,00 TL ödenmiş/);
  await sor(h.db, 'update krediler set tutar = 50000 where id = $1', [kr.id]);

  const [s] = await sor(h.db, `insert into satislar (sezon_id, mahsul, tarih, alici_id, miktar_ton, birim_fiyat, beklenen_tahsilat)
    values ($1, 'Buğday', '2026-11-01', $2, 20, 3000, '2026-12-01') returning id, net_tutar::float as n`, [h.sezon, h.bayi]);
  assert.equal(s.n, 60000);
  await sor(h.db, "insert into satis_tahsilatlari (satis_id, tarih, tutar, yontem) values ($1, '2026-11-20', 50000, 'havale')", [s.id]);
  await assert.rejects(sor(h.db, 'update satislar set miktar_ton = 15 where id = $1', [s.id]), /50\.000,00 TL tahsil edilmiş/);
  await sor(h.db, 'update satislar set miktar_ton = 18 where id = $1', [s.id]);

  const [ks] = await sor(h.db, `insert into kira_sozlesmeleri (muhatap_id, sezon_id, tur, anlasilan_tutar)
    values ($1, $2, 'kira', 20000) returning id`, [h.bayi, h.sezon]);
  await sor(h.db, "insert into kira_odemeleri (kira_id, tarih, tutar, yontem) values ($1, '2026-12-01', 15000, 'havale')", [ks.id]);
  await assert.rejects(sor(h.db, 'update kira_sozlesmeleri set anlasilan_tutar = 10000 where id = $1', [ks.id]), /15\.000,00 TL ödenmiş/);
  await sor(h.db, 'update kira_sozlesmeleri set anlasilan_tutar = 16000 where id = $1', [ks.id]);
});

test('tl_yaz: Turk bicimi', async () => {
  const h = await hazir();
  const [r] = await sor(h.db, 'select tl_yaz(1234567.5) a, tl_yaz(0) b, tl_yaz(999.999) c, tl_yaz(1000) d');
  assert.deepEqual([r.a, r.b, r.c, r.d], ['1.234.567,50', '0,00', '1.000,00', '1.000,00']);
});
