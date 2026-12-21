import { test } from 'node:test';
import assert from 'node:assert/strict';
import { yeniVeritabani, kullaniciOlarak, sor } from '../yardimci.mjs';

const YONETICI = '11111111-1111-1111-1111-111111111111';
const ISLEM = '66666666-6666-6666-6666-666666666666';

async function hazirla() {
  const db = await yeniVeritabani();
  await db.exec(`insert into yoneticiler (kullanici_id, eposta) values ('${YONETICI}', 'iso@example.com')`);
  const [m] = await sor(db, "insert into muhataplar (ad, tur) values ('Sahip B', 'mal_sahibi') returning id");
  const [s] = await sor(db, "select sezon_garanti('2026-11-20') as id");
  return { db, sahip: m.id, sezon: s.id };
}
async function sozlesme(h, tutar, tur = 'kira') {
  const [r] = await sor(h.db,
    `insert into kira_sozlesmeleri (muhatap_id, sezon_id, tur, anlasilan_tutar) values ($1, $2, $3, $4) returning id`,
    [h.sahip, h.sezon, tur, tutar]);
  return r.id;
}
const ode = (h, id, tutar, yontem, islem = null) =>
  sor(h.db, "select kira_odemesi_ekle($1, '2026-11-10', $2, $3, null, $4) as id", [id, tutar, yontem, islem]);
const satirlar = (h, id) => sor(h.db,
  `select * from kira_defteri where yukumluluk = 'kira:' || $1::text order by durum, kaynak, kaynak_id`, [id]);

test('kira yukumlulugu tarihsiz', async () => {
  const h = await hazirla();
  const id = await sozlesme(h, 100000);
  const r = await satirlar(h, id);
  assert.equal(r.length, 1);
  const [b] = r;
  assert.equal(b.durum, 'beklenen');
  assert.equal(b.kaynak, 'kira');
  assert.equal(b.kaynak_id, id);
  assert.equal(b.yon, 'cikis');
  assert.equal(b.tarih, null);
  assert.equal(b.muhatap_id, h.sahip);
  assert.equal(b.sezon_id, h.sezon);
  assert.equal(b.ne, 'kira');
  assert.equal(b.birim, 'TL');
  assert.equal(b.tarla_id, null);
  assert.equal(Number(b.miktar), 100000);
  assert.equal(Number(b.tl_karsilik), 100000);
  assert.match(b.aciklama, /^Kira /);
  assert.ok(b.ciftlik_id);
  const m = await sozlesme(h, 5000, 'muvafakatname');
  assert.match((await satirlar(h, m))[0].aciklama, /^Muvafakatname /);
});

test('urunle kira odemesi nakit degil', async () => {
  const h = await hazirla();
  const id = await sozlesme(h, 100000);
  await ode(h, id, 40000, 'havale');
  await ode(h, id, 10000, 'urunle');
  const r = (await satirlar(h, id)).filter((x) => x.durum === 'gerceklesen');
  assert.equal(r.length, 2);
  assert.deepEqual(r.map((x) => x.yontem).sort(), ['havale', 'urunle']);
  assert.ok(r.every((x) => x.kaynak === 'kira_odeme' && x.yon === 'cikis' && x.ne === 'kira'));
  assert.ok(r.every((x) => x.sezon_id === h.sezon && x.muhatap_id === h.sahip));
});

test('tutarsiz sozlesme borc olusturmaz', async () => {
  const h = await hazirla();
  const id = await sozlesme(h, null);
  await ode(h, id, 5000, 'nakit');
  const r = await satirlar(h, id);
  assert.equal(r.filter((x) => x.durum === 'beklenen').length, 0);
  assert.equal(r.filter((x) => x.kaynak === 'kira_odeme').length, 1);
});

test('kart ve cek kabul edilir', async () => {
  const h = await hazirla();
  const id = await sozlesme(h, 100000);
  await ode(h, id, 1000, 'kart');
  await ode(h, id, 1000, 'cek');
  await assert.rejects(ode(h, id, 1000, 'senet'));
});

test('kira_islem_iptal', async () => {
  const h = await hazirla();
  const id = await sozlesme(h, 100000);
  await ode(h, id, 4000, 'havale', ISLEM);
  const [o] = await satirlar(h, id).then((r) => r.filter((x) => x.kaynak === 'kira_odeme'));
  assert.equal(o.islem_no, ISLEM);
  const [r] = await sor(h.db, 'select kira_islem_iptal($1) as n', [ISLEM]);
  assert.equal(r.n, 1);
  assert.equal((await satirlar(h, id)).filter((x) => x.kaynak === 'kira_odeme').length, 0);
});

test('iptal edilen sozlesme ve odemeleri defterde yok; 18 sutun, yonetici okur', async () => {
  const h = await hazirla();
  const id = await sozlesme(h, 100000);
  await ode(h, id, 4000, 'havale');
  assert.equal((await satirlar(h, id)).length, 2);
  const sut = await sor(h.db, "select count(*)::int as n from information_schema.columns where table_name = 'kira_defteri'");
  assert.equal(sut[0].n, 18);
  const g = await kullaniciOlarak(h.db, YONETICI, (d) => sor(d, 'select count(*)::int as n from kira_defteri'));
  assert.equal(g[0].n, 2);
  await sor(h.db, 'update kira_sozlesmeleri set iptal = true where id = $1', [id]);
  assert.equal((await satirlar(h, id)).length, 0);
});
