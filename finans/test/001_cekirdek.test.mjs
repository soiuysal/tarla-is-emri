import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { yeniVeritabani, sor } from './yardimci.mjs';

let db;
before(async () => { db = await yeniVeritabani(); });

test('sezon_garanti: 31 Agustos ve 1 Eylul farkli sezona duser', async () => {
  const [a] = await sor(db, "select sezon_garanti('2026-08-31') as id");
  const [b] = await sor(db, "select sezon_garanti('2026-09-01') as id");
  assert.notEqual(a.id, b.id);
  const [ad1] = await sor(db, 'select ad from sezonlar where id = $1', [a.id]);
  const [ad2] = await sor(db, 'select ad from sezonlar where id = $1', [b.id]);
  assert.equal(ad1.ad, '2025-2026');
  assert.equal(ad2.ad, '2026-2027');
});

test('sezon_garanti: ayni tarih iki kez ayni id', async () => {
  const [a] = await sor(db, "select sezon_garanti('2027-03-15') as id");
  const [b] = await sor(db, "select sezon_garanti('2027-03-15') as id");
  assert.equal(a.id, b.id);
});

test('sezon_garanti: sezon sinirlari 1 Eylul - 31 Agustos', async () => {
  const [a] = await sor(db, "select sezon_garanti('2026-12-06') as id");
  const [s] = await sor(db, 'select baslangic::text b, bitis::text e from sezonlar where id = $1', [a.id]);
  assert.equal(s.b, '2026-09-01');
  assert.equal(s.e, '2027-08-31');
});

test('gider_kategorileri: spec listesi tohumlanmis, personel kategorileri isaretli', async () => {
  const beklenen = [
    'Tohum', 'Gübre', 'İlaç', 'Mazot',
    'İşçilik - şoför/operatör', 'İşçilik - yevmiyeli', 'Yemek ve iaşe',
    'Makine bakım-onarım ve yedek parça', 'Biçerdöver ve hizmet alımı', 'Nakliye',
    'TARSİM ve sigorta', 'Kredi faizi ve banka masrafı', 'Elektrik/su/telefon',
    'Vergi/harç/aidat', 'Makine ve ekipman yatırımı', 'Kira', 'Diğer',
  ];
  const satirlar = await sor(db, 'select ad, personel_mi from gider_kategorileri');
  const adlar = satirlar.map((s) => s.ad);
  for (const k of beklenen) assert.ok(adlar.includes(k), `eksik kategori: ${k}`);
  const personel = satirlar.filter((s) => s.personel_mi).map((s) => s.ad).sort();
  assert.deepEqual(personel, ['İşçilik - yevmiyeli', 'İşçilik - şoför/operatör'].sort());
});

test('guncelleme_zamani guncellemede degisir', async () => {
  const [m] = await sor(db, "insert into muhataplar (ad, tur) values ('Deneme', 'tedarikci') returning id, guncelleme_zamani::text z");
  await db.exec('select pg_sleep(0.05)');
  const [g] = await sor(db, "update muhataplar set ad = 'Deneme 2' where id = $1 returning guncelleme_zamani::text z", [m.id]);
  assert.notEqual(m.z, g.z);
});

test('finansman_oranlari: ayni gecerli_tarih iki kez girilemez, oran pozitif olmali', async () => {
  await db.exec("insert into finansman_oranlari (gecerli_tarih, yillik_yuzde) values ('2026-11-01', 25)");
  await assert.rejects(db.exec("insert into finansman_oranlari (gecerli_tarih, yillik_yuzde) values ('2026-11-01', 30)"));
  await assert.rejects(db.exec("insert into finansman_oranlari (gecerli_tarih, yillik_yuzde) values ('2026-12-01', -1)"));
});

test('mahsul_satis_tarihleri: sezon + mahsul tekil', async () => {
  const [a] = await sor(db, "select sezon_garanti('2026-12-06') as id");
  await db.query("insert into mahsul_satis_tarihleri (sezon_id, mahsul, satis_tarihi) values ($1, 'Buğday', '2027-07-20')", [a.id]);
  await assert.rejects(db.query("insert into mahsul_satis_tarihleri (sezon_id, mahsul, satis_tarihi) values ($1, 'Buğday', '2027-08-01')", [a.id]));
});

test('kullaniciOlarak: rol ve kullanici gecerlidir, sonra geri alinir', async () => {
  const { kullaniciOlarak } = await import('./yardimci.mjs');
  const uid = '11111111-1111-1111-1111-111111111111';
  const ic = await kullaniciOlarak(db, uid, async (d) => (await sor(d, 'select current_user as r, auth.uid()::text as u'))[0]);
  assert.deepEqual(ic, { r: 'authenticated', u: uid });
  const anon = await kullaniciOlarak(db, null, async (d) => (await sor(d, 'select current_user as r, auth.uid()::text as u'))[0]);
  assert.deepEqual(anon, { r: 'anon', u: null });
  const [dis] = await sor(db, 'select current_user as r');
  assert.notEqual(dis.r, 'anon');
});

test('gider_kategorileri.maliyete_girer: yatirim, kredi faizi ve kira mahsul maliyetine girmez', async () => {
  const satirlar = await sor(db, 'select ad, maliyete_girer from gider_kategorileri');
  const girmeyen = satirlar.filter((s) => !s.maliyete_girer).map((s) => s.ad).sort();
  assert.deepEqual(girmeyen, ['Kira', 'Kredi faizi ve banka masrafı', 'Makine ve ekipman yatırımı'].sort());
});
