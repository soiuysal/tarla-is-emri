import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { yeniVeritabani, kullaniciOlarak, sor } from './yardimci.mjs';

const YONETICI = '11111111-1111-1111-1111-111111111111';
const BASKASI = '22222222-2222-2222-2222-222222222222';
let db, tarla, kisi;

before(async () => {
  db = await yeniVeritabani();
  await db.exec(`insert into yoneticiler (kullanici_id, eposta) values ('${YONETICI}', 'iso@example.com')`);
  [tarla] = await sor(db, "insert into tarlalar (tarla_id, ad, alan_da) values ('T1', 'A', 100) returning id");
  [kisi] = await sor(db, "insert into muhataplar (ad, tur) values ('Örnek Kişi', 'diger') returning id");
});

const olarak = (uid, sql, p = []) => kullaniciOlarak(db, uid, (d) => sor(d, sql, p));

test('kisi kartinda TC 11 rakam olmali, bos olabilir', async () => {
  await olarak(YONETICI, "update muhataplar set tc_no = '12345678901' where id = $1", [kisi.id]);
  await assert.rejects(olarak(YONETICI, "update muhataplar set tc_no = '123' where id = $1", [kisi.id]), /check/i);
  await assert.rejects(olarak(YONETICI, "update muhataplar set tc_no = '1234567890a' where id = $1", [kisi.id]), /check/i);
  await olarak(YONETICI, 'update muhataplar set tc_no = null where id = $1', [kisi.id]);
});

test('kadastroda ilce, koy, mahalle, hisse ve alanlar tutulur; eksi alan reddedilir', async () => {
  await olarak(YONETICI, "insert into tarla_kadastro (tarla_id, ilce, koy, mahalle, hisseli, tapu_alani_m2, kullanilan_alan_m2) values ($1, 'Gelibolu', 'Evreşe', 'Merkez', true, 12500.5, 6000)", [tarla.id]);
  const [k] = await olarak(YONETICI, 'select ilce, koy, mahalle, hisseli, tapu_alani_m2::float8 as tapu, kullanilan_alan_m2::float8 as kul from tarla_kadastro');
  assert.deepEqual(k, { ilce: 'Gelibolu', koy: 'Evreşe', mahalle: 'Merkez', hisseli: true, tapu: 12500.5, kul: 6000 });
  await assert.rejects(olarak(YONETICI, 'update tarla_kadastro set tapu_alani_m2 = -1'), /check/i);
});

test('hissedar: ayni kisi bir tarlaya bir kez; iletisim kisisi baglanir', async () => {
  await olarak(YONETICI, "insert into tarla_hissedarlari (tarla_id, muhatap_id, hisse) values ($1, $2, '1/4')", [tarla.id, kisi.id]);
  await assert.rejects(olarak(YONETICI, 'insert into tarla_hissedarlari (tarla_id, muhatap_id) values ($1, $2)', [tarla.id, kisi.id]), /unique|duplicate/i);
  await olarak(YONETICI, 'update tarlalar set iletisim_muhatap_id = $2 where id = $1', [tarla.id, kisi.id]);
});

test('anon ve yonetici olmayan hissedarlari okuyamaz, yazamaz, silemez', async () => {
  for (const uid of [null, BASKASI]) {
    let satir = [];
    try { satir = await olarak(uid, 'select * from tarla_hissedarlari'); } catch { /* izin yok */ }
    assert.equal(satir.length, 0);
    try { await olarak(uid, 'delete from tarla_hissedarlari'); } catch { /* izin yok */ }
  }
  await assert.rejects(olarak(BASKASI, 'insert into tarla_hissedarlari (tarla_id, muhatap_id) values ($1, $2)', [tarla.id, kisi.id]));
  assert.equal((await sor(db, 'select 1 from tarla_hissedarlari')).length, 1);
});

test('yonetici hissedari listeden cikarabilir; kisi karti kalir', async () => {
  await olarak(YONETICI, 'delete from tarla_hissedarlari where tarla_id = $1', [tarla.id]);
  assert.equal((await sor(db, 'select 1 from tarla_hissedarlari')).length, 0);
  assert.equal((await sor(db, 'select 1 from muhataplar where id = $1', [kisi.id])).length, 1);
});
