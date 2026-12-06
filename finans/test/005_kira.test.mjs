import { test } from 'node:test';
import assert from 'node:assert/strict';
import { yeniVeritabani, sor } from './yardimci.mjs';

async function ortam() {
  const db = await yeniVeritabani();
  const sahip = async (ad) => (await sor(db, "insert into muhataplar (ad, tur) values ($1, 'mal_sahibi') returning id", [ad]))[0].id;
  const tarla = async (kod, mahsul, alan) =>
    (await sor(db, 'insert into tarlalar (tarla_id, ad, mahsul, alan_da, yonetim_turu) values ($1, $1, $2, $3, \'icar\') returning id', [kod, mahsul, alan]))[0].id;
  const [sezon] = await sor(db, "select sezon_garanti('2026-11-20') as id");
  const o = { db, sezon: sezon.id, sahip, tarla };
  o.sozlesme = (muhatapId, tutar, ek = {}) => sor(db,
    `insert into kira_sozlesmeleri (muhatap_id, sezon_id, tur, anlasilan_tutar, baslangic, bitis)
     values ($1, $2, $3, $4, $5, $6) returning id`,
    [muhatapId, sezon.id, ek.tur ?? 'kira', tutar, ek.baslangic ?? '2026-09-01', ek.bitis ?? '2027-08-31']).then((r) => r[0].id);
  o.baglaTarla = (kiraId, tarlaId, alan) => db.query('insert into kira_tarlalari (kira_id, tarla_id, kira_alani_da) values ($1, $2, $3)', [kiraId, tarlaId, alan]);
  o.ode = (kiraId, tarih, tutar, yontem = 'havale') => sor(db, 'insert into kira_odemeleri (kira_id, tarih, tutar, yontem) values ($1, $2, $3, $4) returning id', [kiraId, tarih, tutar, yontem]);
  o.firsat = (sezonId, bugun = null) => sor(db, 'select mahsul, firsat_tl::float f from kira_firsat_maliyeti($1, $2) order by mahsul', [sezonId, bugun]);
  return o;
}
const yakin = (a, b, tol = 0.02) => assert.ok(Math.abs(a - b) <= tol, `${a} != ${b} (±${tol})`);

test('iki sozlesme, uc odeme: kalan sahip bazinda dogru; kira alani toplami', async () => {
  const o = await ortam();
  const a = await o.sahip('Mehmet'), b = await o.sahip('Ali');
  const t1 = await o.tarla('T1', 'Buğday', 60), t2 = await o.tarla('T2', 'Buğday', 40), t3 = await o.tarla('T3', 'Ayçiçeği', 50);
  const ka = await o.sozlesme(a, 100000), kb = await o.sozlesme(b, 50000);
  await o.baglaTarla(ka, t1, 60); await o.baglaTarla(ka, t2, 40); await o.baglaTarla(kb, t3, 50);
  await o.ode(ka, '2026-10-10', 40000);
  await o.ode(kb, '2026-10-12', 10000); await o.ode(kb, '2026-11-01', 20000);
  const r = await sor(o.db, 'select muhatap_id, kira_alani_da::float alan, anlasilan_tutar::float t, odenen::float od, kalan::float k from kira_ozeti order by muhatap_id');
  assert.deepEqual(r, [
    { muhatap_id: a, alan: 100, t: 100000, od: 40000, k: 60000 },
    { muhatap_id: b, alan: 50, t: 50000, od: 30000, k: 20000 },
  ]);
});

test('bitis uyarisi: 30 gun sonra true, 200 gun sonra false, gecmis true', async () => {
  const o = await ortam();
  const bugun = (await sor(o.db, 'select bugun()::text d'))[0].d;
  const gun = async (n) => (await sor(o.db, 'select ($1::date + $2::int)::text d', [bugun, n]))[0].d;
  const m = [await o.sahip('A'), await o.sahip('B'), await o.sahip('C')];
  await o.sozlesme(m[0], 1000, { bitis: await gun(30) });
  await o.sozlesme(m[1], 1000, { bitis: await gun(200) });
  await o.sozlesme(m[2], 1000, { bitis: await gun(-5) });
  const r = await sor(o.db, 'select muhatap_id, bitis_uyarisi u from kira_ozeti order by muhatap_id');
  assert.deepEqual(r.map((x) => x.u), [true, false, true]);
});

test('sozlesme turu: muvafakatname kabul, bilinmeyen tur reddedilir', async () => {
  const o = await ortam();
  const m = await o.sahip('A');
  assert.ok(await o.sozlesme(m, null, { tur: 'muvafakatname' }));
  await assert.rejects(o.sozlesme(m, 1000, { tur: 'ortak' }));
});

test('asan odeme reddedilir; tutar bossa odeme serbest', async () => {
  const o = await ortam();
  const m = await o.sahip('A');
  const k = await o.sozlesme(m, 100000);
  await o.ode(k, '2026-10-10', 99999.99);
  await assert.rejects(o.ode(k, '2026-10-11', 0.02), /Ödeme, anlaşılan kirayı aşıyor\./);
  const serbest = await o.sozlesme(m, null);
  await o.ode(serbest, '2026-10-10', 5000000);
  const r = await sor(o.db, 'select anlasilan_tutar, kalan, odenen::float od from kira_ozeti');
  assert.equal(r.length, 1);
  assert.equal(r[0].anlasilan_tutar, '100000.00');
  assert.equal(Number(r[0].od), 5099999.99);
  assert.equal(r[0].kalan, null);   // tutar bos sozlesme kalan hesaplamayi null yapar
});

test('kira fiyat: iptal sozlesme ozette yok', async () => {
  const o = await ortam();
  const m = await o.sahip('A');
  const k = await o.sozlesme(m, 1000);
  await o.db.query('update kira_sozlesmeleri set iptal = true where id = $1', [k]);
  assert.equal((await sor(o.db, 'select count(*)::int c from kira_ozeti'))[0].c, 0);
});

async function firsatOrtami() {
  const o = await ortam();
  await o.db.exec("insert into finansman_oranlari (gecerli_tarih, yillik_yuzde) values ('2026-10-01', 25)");
  await o.db.query("insert into mahsul_satis_tarihleri (sezon_id, mahsul, satis_tarihi) values ($1, 'Buğday', '2027-07-10'), ($1, 'Ayçiçeği', '2027-09-15')", [o.sezon]);
  return o;
}

test('kira firsat maliyeti: 100.000 TL havale 2026-10-10, satis 2027-07-10 (273 gun) -> 18.698,63', async () => {
  const o = await firsatOrtami();
  const m = await o.sahip('A');
  const t = await o.tarla('T1', 'Buğday', 100);
  const k = await o.sozlesme(m, 100000);
  await o.baglaTarla(k, t, 100);
  await o.ode(k, '2026-10-10', 100000);
  const r = await o.firsat(o.sezon);
  assert.equal(r.length, 1); assert.equal(r[0].mahsul, 'Buğday');
  yakin(r[0].f, 18698.63);
});

test('kira firsat maliyeti: urunle odeme icin satir yok', async () => {
  const o = await firsatOrtami();
  const m = await o.sahip('A');
  const t = await o.tarla('T1', 'Buğday', 100);
  const k = await o.sozlesme(m, 100000);
  await o.baglaTarla(k, t, 100);
  await o.ode(k, '2026-10-10', 100000, 'urunle');
  assert.equal((await o.firsat(o.sezon)).length, 0);
});

test('kira firsat maliyeti: iki tarla 60/40 -> pay 60.000 / 40.000, her biri kendi satis tarihiyle', async () => {
  const o = await firsatOrtami();
  const m = await o.sahip('A');
  const t1 = await o.tarla('T1', 'Buğday', 60), t2 = await o.tarla('T2', 'Ayçiçeği', 40);
  const k = await o.sozlesme(m, 100000);
  await o.baglaTarla(k, t1, 60); await o.baglaTarla(k, t2, 40);
  await o.ode(k, '2026-10-10', 100000);
  const r = await o.firsat(o.sezon);
  yakin(r.find((x) => x.mahsul === 'Buğday').f, 60000 * 0.25 * 273 / 365);
  yakin(r.find((x) => x.mahsul === 'Ayçiçeği').f, 40000 * 0.25 * 340 / 365);   // 2026-10-10 -> 2027-09-15
});

test('kira firsat maliyeti: bugune kadar kesilir; baska sezonun sozlesmesi girmez; mahsulsuz tarla payi atlanir', async () => {
  const o = await firsatOrtami();
  const m = await o.sahip('A');
  const t1 = await o.tarla('T1', 'Buğday', 50), t2 = await o.tarla('T2', null, 50);
  const k = await o.sozlesme(m, 100000);
  await o.baglaTarla(k, t1, 50); await o.baglaTarla(k, t2, 50);
  await o.ode(k, '2026-10-10', 100000);
  const bugune = await o.firsat(o.sezon, '2027-01-18');          // 100 gun
  assert.equal(bugune.length, 1);
  yakin(bugune[0].f, 50000 * 0.25 * 100 / 365);
  const [diger] = await sor(o.db, "select sezon_garanti('2027-11-20') as id");
  assert.equal((await o.firsat(diger.id)).length, 0);
});
