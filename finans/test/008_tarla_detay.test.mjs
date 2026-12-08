import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { yeniVeritabani, kullaniciOlarak, sor } from './yardimci.mjs';

const YONETICI = '11111111-1111-1111-1111-111111111111';
const BASKASI = '22222222-2222-2222-2222-222222222222';
const TABLOLAR = ['tarla_mahsul_gecmisi', 'tarla_kadastro'];
let db, tarla;

before(async () => {
  db = await yeniVeritabani();
  await db.exec(`insert into yoneticiler (kullanici_id, eposta) values ('${YONETICI}', 'iso@example.com')`);
  [tarla] = await sor(db, "insert into tarlalar (tarla_id, ad, alan_da) values ('T1', 'A', 100) returning id");
});

const olarak = (uid, sql, p = []) => kullaniciOlarak(db, uid, (d) => sor(d, sql, p));
/** Izin hatasi ya da bos sonuc: ikisi de "veri yok". */
async function bosMu(uid, sql, p = []) {
  try { return (await olarak(uid, sql, p)).length === 0; } catch { return true; }
}

test('yonetici mahsul gecmisi ve kadastro ekler, okur, gunceller', async () => {
  await olarak(YONETICI, "insert into tarla_mahsul_gecmisi (tarla_id, yil, mahsul, cins) values ($1, 2025, 'Buğday', 'Esperia')", [tarla.id]);
  await olarak(YONETICI, "insert into tarla_mahsul_gecmisi (tarla_id, yil, mahsul) values ($1, 2028, 'Kanola')", [tarla.id]);
  await olarak(YONETICI, "insert into tarla_kadastro (tarla_id, ada, parsel, tapu_cinsi) values ($1, '101', '7', 'Tarla')", [tarla.id]);
  await olarak(YONETICI, "update tarla_kadastro set pafta = 'H17' where tarla_id = $1", [tarla.id]);
  const gecmis = await olarak(YONETICI, 'select yil, mahsul, cins from tarla_mahsul_gecmisi order by yil');
  assert.deepEqual(gecmis, [{ yil: 2025, mahsul: 'Buğday', cins: 'Esperia' }, { yil: 2028, mahsul: 'Kanola', cins: null }]);
  const [k] = await olarak(YONETICI, 'select ada, parsel, pafta from tarla_kadastro');
  assert.deepEqual(k, { ada: '101', parsel: '7', pafta: 'H17' });
});

test('yil basina tek mahsul kaydi, tarla basina tek kadastro', async () => {
  await assert.rejects(olarak(YONETICI, "insert into tarla_mahsul_gecmisi (tarla_id, yil, mahsul) values ($1, 2025, 'Kanola')", [tarla.id]), /unique|duplicate/i);
  await assert.rejects(olarak(YONETICI, "insert into tarla_kadastro (tarla_id, ada) values ($1, '5')", [tarla.id]), /unique|duplicate/i);
});

test('bos mahsul ve sacma yil reddedilir', async () => {
  await assert.rejects(olarak(YONETICI, "insert into tarla_mahsul_gecmisi (tarla_id, yil, mahsul) values ($1, 2024, '  ')", [tarla.id]), /check/i);
  await assert.rejects(olarak(YONETICI, "insert into tarla_mahsul_gecmisi (tarla_id, yil, mahsul) values ($1, 26, 'Buğday')", [tarla.id]), /check/i);
});

test('anon ve yonetici olmayan kullanici okuyamaz ve yazamaz', async () => {
  for (const t of TABLOLAR) {
    assert.equal(await bosMu(null, `select * from ${t}`), true, `anon ${t}`);
    assert.equal(await bosMu(BASKASI, `select * from ${t}`), true, `baskasi ${t}`);
    await assert.rejects(olarak(BASKASI, `insert into ${t} (tarla_id${t === 'tarla_kadastro' ? '' : ', yil, mahsul'}) values ($1${t === 'tarla_kadastro' ? '' : ", 2020, 'x'"})`, [tarla.id]));
  }
});

test('yonetici yanlis girilen mahsul yilini silebilir, baskasi silemez', async () => {
  await bosMu(BASKASI, 'delete from tarla_mahsul_gecmisi where yil = 2028 returning id');
  assert.equal((await sor(db, 'select 1 from tarla_mahsul_gecmisi where yil = 2028')).length, 1);
  await olarak(YONETICI, 'delete from tarla_mahsul_gecmisi where yil = 2028');
  assert.equal((await sor(db, 'select 1 from tarla_mahsul_gecmisi where yil = 2028')).length, 0);
});
