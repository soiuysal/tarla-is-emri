import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { yeniVeritabani, kullaniciOlarak, sor } from './yardimci.mjs';

const YONETICI = '11111111-1111-1111-1111-111111111111';
let db;

before(async () => {
  db = await yeniVeritabani();
  await db.exec(`insert into yoneticiler (kullanici_id, eposta) values ('${YONETICI}', 'iso@example.com')`);
});

const olarak = (sql, p = []) => kullaniciOlarak(db, YONETICI, (d) => sor(d, sql, p));
const tarlaAc = async (kod, mahsul = null) =>
  (await sor(db, 'insert into tarlalar (tarla_id, ad, alan_da, mahsul) values ($1, $1, 10, $2) returning id', [kod, mahsul]))[0].id;
const ekle = (tarla, yil, sira, mahsul, tarih) =>
  olarak('insert into tarla_mahsul_gecmisi (tarla_id, yil, sira, mahsul, ekim_tarihi) values ($1,$2,$3,$4,$5) returning id', [tarla, yil, sira, mahsul, tarih]);
const mahsul = async (tarla) => (await sor(db, 'select mahsul from tarlalar where id = $1', [tarla]))[0].mahsul;

test('tarihli kayit mahsulu degistirir; ileri tarih gunu gelince', async () => {
  const t = await tarlaAc('T1', 'Kanola');
  await ekle(t, 2027, 1, 'Arpa', '2020-12-10');
  assert.equal(await mahsul(t), 'Arpa');
  await ekle(t, 2027, 2, 'Ayçiçeği', '2099-05-01');
  assert.equal(await mahsul(t), 'Arpa');
  await olarak("select guncel_mahsul_yenile($1, date '2099-05-01')", [t]);
  assert.equal(await mahsul(t), 'Ayçiçeği');
});

test('tarihsiz kayit plan sayilir', async () => {
  const t = await tarlaAc('T2', 'Buğday');
  await ekle(t, 2028, 1, 'Kanola', null);
  assert.equal(await mahsul(t), 'Buğday');
});

test('ayni tarihte yuksek sira kazanir', async () => {
  const t = await tarlaAc('T3');
  await ekle(t, 2027, 2, 'Fiğ', '2020-01-01');
  await ekle(t, 2027, 1, 'Arpa', '2020-01-01');
  assert.equal(await mahsul(t), 'Fiğ');
});

test('silinince onceki tarihliye doner, hic kalmazsa bos', async () => {
  const t = await tarlaAc('T4', 'Buğday');
  const [a] = await ekle(t, 2027, 1, 'Arpa', '2020-01-01');
  const [b] = await ekle(t, 2027, 2, 'Fiğ', '2020-02-01');
  await olarak('delete from tarla_mahsul_gecmisi where id = $1', [b.id]);
  assert.equal(await mahsul(t), 'Arpa');
  await olarak('delete from tarla_mahsul_gecmisi where id = $1', [a.id]);
  assert.equal(await mahsul(t), null);
});

test('kaydi olmayan tarlaya dokunulmaz', async () => {
  const t = await tarlaAc('T5', 'Buğday');
  await olarak('select guncel_mahsul_yenile()');
  assert.equal(await mahsul(t), 'Buğday');
});

test('ice aktarma sezonu dosyadakiyle degistirir, sonraki sezona dokunmaz', async () => {
  const t = await tarlaAc('T6', 'Arpa');
  await ekle(t, 2027, 1, 'Arpa', '2020-01-01');
  await ekle(t, 2027, 2, 'Fiğ', '2020-02-01');
  await ekle(t, 2028, 1, 'Ayçiçeği', null);
  const satirlar = JSON.stringify([
    { tarla_id: 'T6', ad: 'T6', alan_da: 10, mahsul: 'Kanola' },
    { tarla_id: 'T7', ad: 'T7', alan_da: 5, mahsul: 'Buğday' }
  ]);
  const [{ n }] = await olarak('select mahsul_ice_aktar(2027, $1::jsonb) as n', [satirlar]);
  assert.equal(n, 2);
  assert.deepEqual(
    await olarak('select yil, sira, mahsul, ekim_tarihi::text from tarla_mahsul_gecmisi where tarla_id = $1 order by yil, sira', [t]),
    [{ yil: 2027, sira: 1, mahsul: 'Kanola', ekim_tarihi: '2026-09-01' }, { yil: 2028, sira: 1, mahsul: 'Ayçiçeği', ekim_tarihi: null }]);
  assert.equal(await mahsul(t), 'Kanola');
  assert.equal((await sor(db, "select mahsul from tarlalar where tarla_id = 'T7'"))[0].mahsul, 'Buğday');
});

test('geri doldurma: tarihsiz bu sezon kaydi ve kaydi olmayan tarla tarih alir', async () => {
  const eski = await tarlaAc('T8', 'Kanola');
  const yalin = await tarlaAc('T9', 'Buğday');
  await ekle(eski, 2027, 1, 'Arpa', null);
  await sor(db, "select mahsul_geri_doldur(date '2026-12-11')");
  assert.equal(await mahsul(eski), 'Arpa');
  const k = await sor(db, 'select yil, mahsul, ekim_tarihi::text from tarla_mahsul_gecmisi where tarla_id = $1', [yalin]);
  assert.deepEqual(k, [{ yil: 2027, mahsul: 'Buğday', ekim_tarihi: '2026-09-01' }]);
});

test('girissiz kullanici mahsul fonksiyonlarini cagiramaz', async () => {
  for (const sql of ['select guncel_mahsul_yenile()', "select mahsul_ice_aktar(2027, '[]'::jsonb)", 'select mahsul_geri_doldur()']) {
    await assert.rejects(kullaniciOlarak(db, null, (d) => sor(d, sql)), /permission denied/i);
  }
});

test('sunucu anahtari (service_role) fonksiyonlari acikca calistirabilir', async () => {
  const { readFileSync } = await import('node:fs');
  const sql = readFileSync(new URL('../supabase/migrations/015_ekim_tarihi.sql', import.meta.url), 'utf8');
  assert.match(sql, /grant execute[\s\S]*to service_role/);
});
