import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { yeniVeritabani, kullaniciOlarak, sor } from './yardimci.mjs';

const YONETICI = '11111111-1111-1111-1111-111111111111';
let db, tarla, kisi;

before(async () => {
  db = await yeniVeritabani();
  await db.exec(`insert into yoneticiler (kullanici_id, eposta) values ('${YONETICI}', 'iso@example.com')`);
  [tarla] = await sor(db, "insert into tarlalar (tarla_id, ad, alan_da) values ('T1', 'A', 100) returning id");
  [kisi] = await sor(db, "insert into muhataplar (ad, tur) values ('Örnek Hissedar', 'hissedar') returning id");
});

const olarak = (sql, p = []) => kullaniciOlarak(db, YONETICI, (d) => sor(d, sql, p));

test('hissedarin m2 payi tutulur, bos olabilir, eksi olamaz', async () => {
  await olarak("insert into tarla_hissedarlari (tarla_id, muhatap_id, hisse, hisse_m2) values ($1, $2, '1/4', 749.22)", [tarla.id, kisi.id]);
  const [h] = await olarak('select hisse_m2::float8 as m2 from tarla_hissedarlari');
  assert.equal(h.m2, 749.22);
  await olarak('update tarla_hissedarlari set hisse_m2 = null');
  await assert.rejects(olarak('update tarla_hissedarlari set hisse_m2 = -1'), /check/i);
});

test('kisi turleri: eskiler gecerli, bilinmeyen reddedilir', async () => {
  for (const tur of ['tedarikci', 'mal_sahibi', 'sofor', 'isci', 'kurum', 'diger', 'alici']) {
    await olarak('insert into muhataplar (ad, tur) values ($1, $2)', [`kisi ${tur}`, tur]);
  }
  await assert.rejects(olarak("insert into muhataplar (ad, tur) values ('x', 'baska')"), /check/i);
});
