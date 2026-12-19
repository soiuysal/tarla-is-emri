import { test } from 'node:test';
import assert from 'node:assert/strict';
import { yeniVeritabani, kullaniciOlarak, sor } from '../yardimci.mjs';

const YONETICI = '11111111-1111-1111-1111-111111111111';
const ISLEM = '55555555-5555-5555-5555-555555555555';
const gun = (d) => (d ? new Date(d).toISOString().slice(0, 10) : null);

async function hazirla() {
  const db = await yeniVeritabani();
  await db.exec(`insert into yoneticiler (kullanici_id, eposta) values ('${YONETICI}', 'iso@example.com')`);
  const [m] = await sor(db, "insert into muhataplar (ad, tur) values ('Bayi A', 'tedarikci') returning id");
  const [k] = await sor(db, "select id from gider_kategorileri where ad = 'Mazot'");
  return { db, bayi: m.id, kategori: k.id };
}
async function alim(h, ekstra = {}, kalem = {}) {
  const taslak = {
    tarih: '2026-11-01', muhatap_id: h.bayi, odeme_sekli: 'nakit',
    kalemler: [{ kategori_id: h.kategori, aciklama: 'Gübre', tutar: 10000, ...kalem }], ...ekstra,
  };
  const [r] = await sor(h.db, 'select alim_kaydet($1::jsonb) as id', [JSON.stringify(taslak)]);
  return r.id;
}
const satirlar = (h, id) => sor(h.db,
  `select * from stok_defteri where kaynak_id = $1 or yukumluluk = 'alim:' || $1::text order by durum, kaynak`, [id]);

test('vade tarihi odeme sekline gore', async () => {
  const h = await hazirla();
  const v = await alim(h, { odeme_sekli: 'vadeli', vade_tarihi: '2027-03-01' });
  const n = await alim(h);
  const m = await alim(h, { odeme_sekli: 'mahsup' });
  const [rv] = await satirlar(h, v), [rn] = await satirlar(h, n), [rm] = await satirlar(h, m);
  assert.equal(gun(rv.tarih), '2027-03-01');
  assert.equal(gun(rn.tarih), '2026-11-01');
  assert.equal(rm.tarih, null);
  assert.equal(rv.durum, 'beklenen');
  assert.equal(rv.yon, 'cikis');
  assert.equal(rv.yukumluluk, `alim:${v}`);
  assert.equal(rv.birim, 'TL');
  assert.equal(Number(rv.tl_karsilik), 10000);
  assert.equal(rv.aciklama, 'Gübre');
  assert.equal(rv.ne, 'alim');
  assert.equal(rv.tarla_id, null);
  assert.ok(rv.ciftlik_id);
  assert.ok(rv.sezon_id);
});

test('urunle alim kg borcu', async () => {
  const h = await hazirla();
  const id = await alim(h, { odeme_sekli: 'urunle', urun_borcu_adi: 'Buğday', urun_borcu_kg: 2000 });
  const r = await satirlar(h, id);
  assert.equal(r.length, 1);
  assert.equal(r[0].birim, 'kg');
  assert.equal(r[0].mahsul, 'Buğday');
  assert.equal(Number(r[0].miktar), 2000);
  assert.equal(r[0].tarih, null);
  assert.equal(r[0].tl_karsilik, null);
  const bos = await alim(h, { odeme_sekli: 'urunle' });
  assert.equal((await satirlar(h, bos)).length, 0);
});

test('odemeler defterde', async () => {
  const h = await hazirla();
  const id = await alim(h);
  await sor(h.db, "select alim_odemesi_ekle($1, '2026-11-10', 10000, 'havale', null, null)", [id]);
  const r = await satirlar(h, id);
  const o = r.find((x) => x.kaynak === 'alim_odeme');
  assert.equal(o.durum, 'gerceklesen');
  assert.equal(o.yontem, 'havale');
  assert.equal(o.yon, 'cikis');
  assert.equal(o.yukumluluk, `alim:${id}`);
  assert.equal(Number(o.miktar), 10000);
  assert.ok(o.islem_no);
});

test('iptal edilen alim ve odemeleri defterde yok', async () => {
  const h = await hazirla();
  const id = await alim(h);
  await sor(h.db, "select alim_odemesi_ekle($1, '2026-11-10', 4000, 'nakit', null, null)", [id]);
  assert.equal((await satirlar(h, id)).length, 2);
  await sor(h.db, 'update alimlar set iptal = true where id = $1', [id]);
  assert.equal((await satirlar(h, id)).length, 0);
});

test('pesin harcama tek islemde kapanir', async () => {
  const h = await hazirla();
  const [r] = await sor(h.db, `select pesin_harcama_kaydet($1::jsonb) as id`, [JSON.stringify({
    tarih: '2026-11-05', kategori_id: h.kategori, mahsul: null, aciklama: 'Pompada mazot', tutar: 5000, yontem: 'nakit' })]);
  assert.equal((await sor(h.db, 'select count(*)::int as n from alimlar'))[0].n, 1);
  assert.equal((await sor(h.db, 'select count(*)::int as n from alim_kalemleri where alim_id = $1', [r.id]))[0].n, 1);
  const od = await sor(h.db, 'select islem_no, yontem from odemeler where alim_id = $1', [r.id]);
  assert.equal(od.length, 1);
  assert.ok(od[0].islem_no);
  const [t] = await sor(h.db, `select
    sum(miktar) filter (where durum = 'beklenen')::text as borc,
    sum(miktar) filter (where durum = 'gerceklesen')::text as odenen
    from stok_defteri where yukumluluk = 'alim:' || $1::text`, [r.id]);
  assert.equal(Number(t.borc), 5000);
  assert.equal(Number(t.odenen), 5000);
  const [a] = await sor(h.db, "select aciklama from stok_defteri where durum = 'beklenen'");
  assert.equal(a.aciklama, 'Pompada mazot');
});

test('pesin harcama dogrulama', async () => {
  const h = await hazirla();
  const [p] = await sor(h.db, "select id from gider_kategorileri where personel_mi limit 1");
  const dene = (o) => sor(h.db, 'select pesin_harcama_kaydet($1::jsonb)', [JSON.stringify(
    { tarih: '2026-11-05', kategori_id: h.kategori, tutar: 100, yontem: 'nakit', ...o })]);
  await assert.rejects(dene({ kategori_id: p.id }), /Personel seçilmeli\./);
  await assert.rejects(dene({ tutar: 0 }), /Tutar sıfırdan büyük olmalı\./);
  await assert.rejects(dene({ yontem: 'urunle' }), /Ödeme şekli geçersiz\./);
  assert.equal((await sor(h.db, 'select count(*)::int as n from alimlar'))[0].n, 0);
});

test('alim_islem_iptal', async () => {
  const h = await hazirla();
  const id = await alim(h);
  await sor(h.db, "select alim_odemesi_ekle($1, '2026-11-10', 4000, 'nakit', null, $2)", [id, ISLEM]);
  const [r] = await sor(h.db, 'select alim_islem_iptal($1) as n', [ISLEM]);
  assert.equal(r.n, 1);
  assert.equal((await satirlar(h, id)).filter((x) => x.kaynak === 'alim_odeme').length, 0);
});

test('stok_defteri 18 sutun, yonetici okur', async () => {
  const h = await hazirla();
  await alim(h);
  const sut = await sor(h.db, "select count(*)::int as n from information_schema.columns where table_name = 'stok_defteri'");
  assert.equal(sut[0].n, 18);
  const g = await kullaniciOlarak(h.db, YONETICI, (d) => sor(d, 'select count(*)::int as n from stok_defteri'));
  assert.equal(g[0].n, 1);
});
