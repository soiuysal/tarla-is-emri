import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { yeniVeritabani, kullaniciOlarak, sor } from './yardimci.mjs';

const YONETICI = '11111111-1111-1111-1111-111111111111';
let db, tarla;

before(async () => {
  db = await yeniVeritabani();
  await db.exec(`insert into yoneticiler (kullanici_id, eposta) values ('${YONETICI}', 'iso@example.com')`);
  [tarla] = await sor(db, "insert into tarlalar (tarla_id, ad, alan_da) values ('T1', 'A', 100) returning id");
});

const olarak = (sql, p = []) => kullaniciOlarak(db, YONETICI, (d) => sor(d, sql, p));
const ekle = (sira, mahsul) =>
  olarak('insert into tarla_mahsul_gecmisi (tarla_id, yil, sira, mahsul) values ($1, 2028, $2, $3)', [tarla.id, sira, mahsul]);

test('ayni yila art arda ikinci urun yazilir; ayni sira iki kez yazilamaz', async () => {
  await olarak("insert into tarla_mahsul_gecmisi (tarla_id, yil, mahsul) values ($1, 2028, 'Buğday')", [tarla.id]);
  await ekle(2, 'Ayçiçeği');
  await assert.rejects(ekle(2, 'Fiğ'), /unique|duplicate/i);
  await assert.rejects(ekle(4, 'Fiğ'), /check/i);
  const kayitlar = await olarak('select sira, mahsul from tarla_mahsul_gecmisi order by sira');
  assert.deepEqual(kayitlar, [{ sira: 1, mahsul: 'Buğday' }, { sira: 2, mahsul: 'Ayçiçeği' }]);
});

test('toplu plan yazimi yalniz secilen sirayi gunceller', async () => {
  await olarak(`insert into tarla_mahsul_gecmisi (tarla_id, yil, sira, mahsul) values ($1, 2028, 2, 'Fiğ')
    on conflict (tarla_id, yil, sira) do update set mahsul = excluded.mahsul`, [tarla.id]);
  const kayitlar = await olarak('select mahsul from tarla_mahsul_gecmisi order by sira');
  assert.deepEqual(kayitlar.map((k) => k.mahsul), ['Buğday', 'Fiğ']);
});
