import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { yeniVeritabani, kullaniciOlarak, sor } from '../yardimci.mjs';

// 037: bir tarlanin birden cok tapusu (parseli) olur; yanlis eklenen parsel silinir.
const YONETICI = '11111111-1111-1111-1111-111111111111';
const BASKASI = '22222222-2222-2222-2222-222222222222';
let db, tarla;

before(async () => {
  db = await yeniVeritabani();
  await db.exec(`insert into yoneticiler (kullanici_id, eposta) values ('${YONETICI}', 'iso@example.com')`);
  [tarla] = await sor(db, "insert into tarlalar (tarla_id, ad, alan_da) values ('T1', 'A', 100) returning id");
});

const olarak = (uid, sql, p = []) => kullaniciOlarak(db, uid, (d) => sor(d, sql, p));
const sayi = async () => Number((await sor(db, 'select count(*) as n from tarla_kadastro where tarla_id = $1', [tarla.id]))[0].n);

test('iki parsel ayni tarlaya eklenir ve yonetici birini silebilir', async () => {
  await olarak(YONETICI, "insert into tarla_kadastro (tarla_id, ada, parsel) values ($1, '143', '36')", [tarla.id]);
  await olarak(YONETICI, "insert into tarla_kadastro (tarla_id, ada, parsel) values ($1, '143', '37')", [tarla.id]);
  assert.equal(await sayi(), 2);
  await olarak(YONETICI, "delete from tarla_kadastro where parsel = '37'");
  assert.equal(await sayi(), 1);
});

test('yonetici olmayan parsel ekleyemez ve silemez', async () => {
  await assert.rejects(olarak(BASKASI, "insert into tarla_kadastro (tarla_id, ada) values ($1, '9')", [tarla.id]));
  try { await olarak(BASKASI, 'delete from tarla_kadastro'); } catch { /* izin yok: yeterli */ }
  assert.equal(await sayi(), 1);
});
