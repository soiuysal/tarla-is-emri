import { test } from 'node:test';
import assert from 'node:assert/strict';
import { yeniVeritabani, goclerUygula, sor } from '../yardimci.mjs';

async function temel(db) {
  const [m] = await sor(db, "insert into muhataplar (ad, tur) values ('Bayi A', 'tedarikci') returning id");
  const [s] = await sor(db, "insert into muhataplar (ad, tur) values ('Sahip B', 'mal_sahibi') returning id");
  const [k] = await sor(db, "select id from gider_kategorileri where ad = 'Mazot'");
  const [z] = await sor(db, "select sezon_garanti('2026-12-01') as id");
  return { bayi: m.id, sahip: s.id, kategori: k.id, sezon: z.id };
}
async function alim(db, t, tutar) {
  const [r] = await sor(db, 'select alim_kaydet($1::jsonb) as id', [JSON.stringify({
    tarih: '2026-11-01', muhatap_id: t.bayi, odeme_sekli: 'nakit',
    kalemler: [{ kategori_id: t.kategori, aciklama: 'Kalem', tutar }],
  })]);
  return r.id;
}

test('027 eski odemelere islem_no verir, islem_iptal yalniz o odemeyi iptal eder', async () => {
  const db = await yeniVeritabani({ sonGoc: '026' });
  const t = await temel(db);
  // Eski sekmelerin yazdigi gibi: islem_no bos.
  const a = await alim(db, t, 10000);
  const [o1] = await sor(db, "insert into odemeler (alim_id, tarih, tutar, yontem) values ($1, '2026-11-02', 3000, 'nakit') returning id", [a]);
  const [o2] = await sor(db, "insert into odemeler (alim_id, tarih, tutar, yontem) values ($1, '2026-11-03', 2000, 'havale') returning id", [a]);
  // Tarihsel satir: alimi sonradan iptal edilmis odeme (dogrulama tetikleyicisi yeniden calissa hata verirdi).
  const b = await alim(db, t, 500);
  const [o3] = await sor(db, "insert into odemeler (alim_id, tarih, tutar, yontem) values ($1, '2026-11-04', 500, 'nakit') returning id", [b]);
  await db.exec(`update alimlar set iptal = true where id = ${b}`);
  const [kira] = await sor(db,
    "insert into kira_sozlesmeleri (muhatap_id, sezon_id, anlasilan_tutar) values ($1, $2, 1000) returning id", [t.sahip, t.sezon]);
  const [ko] = await sor(db, "insert into kira_odemeleri (kira_id, tarih, tutar, yontem) values ($1, '2026-11-05', 1000, 'havale') returning id", [kira.id]);
  // Tarihsel satir: sozlesme tutari sonradan dustu (dogrulama yeniden calissa "aşıyor" derdi).
  await db.exec(`update kira_sozlesmeleri set anlasilan_tutar = 600 where id = ${kira.id}`);
  const [bos] = await sor(db, 'select (select count(*) from odemeler where islem_no is null)::int as o, (select count(*) from kira_odemeleri where islem_no is null)::int as k');
  assert.deepEqual(bos, { o: 3, k: 1 });

  await goclerUygula(db, { ilkGoc: '027' });

  const [sonra] = await sor(db, 'select (select count(*) from odemeler where islem_no is null)::int as o, (select count(*) from kira_odemeleri where islem_no is null)::int as k');
  assert.deepEqual(sonra, { o: 0, k: 0 });
  const [farkli] = await sor(db, 'select count(distinct islem_no)::int as n from odemeler');
  assert.equal(farkli.n, 3);
  // Tetikleyiciler yeniden acik.
  const tet = await sor(db, `select tgname, tgenabled from pg_trigger
    where tgname in ('odemeler_dogrula', 'kira_odemeleri_dogrula') order by tgname`);
  assert.deepEqual(tet.map((r) => r.tgenabled), ['O', 'O']);

  const [x] = await sor(db, 'select islem_no from odemeler where id = $1', [o1.id]);
  const [n] = await sor(db, 'select islem_iptal($1) as n', [x.islem_no]);
  assert.equal(n.n, 1);
  const iptaller = await sor(db, 'select id, iptal from odemeler order by id');
  assert.deepEqual(iptaller.map((r) => [r.id, r.iptal]), [[o1.id, true], [o2.id, false], [o3.id, false]]);

  const [y] = await sor(db, 'select islem_no from kira_odemeleri where id = $1', [ko.id]);
  const [nk] = await sor(db, 'select islem_iptal($1) as n', [y.islem_no]);
  assert.equal(nk.n, 1);
  const [ki] = await sor(db, 'select iptal from kira_odemeleri where id = $1', [ko.id]);
  assert.equal(ki.iptal, true);
});

test('027 sonrasi duz ekleme islem_no alir', async () => {
  const db = await yeniVeritabani();
  const t = await temel(db);
  const a = await alim(db, t, 10000);
  const [o] = await sor(db, "insert into odemeler (alim_id, tarih, tutar, yontem) values ($1, '2026-11-02', 3000, 'nakit') returning islem_no", [a]);
  assert.ok(o.islem_no);
  const [kira] = await sor(db,
    "insert into kira_sozlesmeleri (muhatap_id, sezon_id, anlasilan_tutar) values ($1, $2, 1000) returning id", [t.sahip, t.sezon]);
  const [ko] = await sor(db, "insert into kira_odemeleri (kira_id, tarih, tutar, yontem) values ($1, '2026-11-05', 400, 'nakit') returning islem_no", [kira.id]);
  assert.ok(ko.islem_no);
});

test('pesin harcama iptali alimi da iptal eder, hayalet borc kalmaz', async () => {
  const db = await yeniVeritabani();
  const t = await temel(db);
  const [p] = await sor(db, 'select pesin_harcama_kaydet($1::jsonb) as id', [JSON.stringify({
    tutar: 750, yontem: 'nakit', tarih: '2026-12-03', kategori_id: t.kategori, muhatap_id: t.bayi, aciklama: 'Mazot',
  })]);
  const [a] = await sor(db, 'select islem_no from alimlar where id = $1', [p.id]);
  const [o] = await sor(db, 'select islem_no from odemeler where alim_id = $1', [p.id]);
  assert.ok(a.islem_no);
  assert.equal(a.islem_no, o.islem_no);
  const ayAl = async () => (await sor(db, "select giden from rapor_nakit_aylik($1, '2026-12-15') where ay = '2026-12-01'", [t.sezon]))[0];
  assert.equal(Number((await ayAl()).giden), 750);

  const [n] = await sor(db, 'select islem_iptal($1) as n', [o.islem_no]);
  assert.equal(n.n, 2);
  const [al] = await sor(db, 'select iptal from alimlar where id = $1', [p.id]);
  assert.equal(al.iptal, true);
  const acik = await sor(db, "select * from yukumlulukler where kod = 'alim:' || $1::text and kalan > 0", [p.id]);
  assert.equal(acik.length, 0);
  assert.equal(Number((await ayAl()).giden), 0);
  const [bek] = await sor(db, "select beklenen_giden from rapor_nakit_aylik($1, '2026-12-15') where ay = '2026-12-01'", [t.sezon]);
  assert.equal(Number(bek.beklenen_giden), 0);
  await assert.rejects(sor(db, 'select islem_iptal($1)', [o.islem_no]), /İşlem bulunamadı/);
});

test('027 fonksiyon yetkileri', async () => {
  const db = await yeniVeritabani();
  for (const f of ['pesin_harcama_kaydet(jsonb)', 'alim_islem_iptal(uuid)']) {
    const [r] = await sor(db, `select has_function_privilege('anon', '${f}', 'execute') as anon,
      has_function_privilege('authenticated', '${f}', 'execute') as auth`);
    assert.deepEqual(r, { anon: false, auth: true }, f);
  }
});
