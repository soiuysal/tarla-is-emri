import { test } from 'node:test';
import assert from 'node:assert/strict';
import { yeniVeritabani, goclerUygula, kullaniciOlarak, sor } from '../yardimci.mjs';

const YONETICI = '11111111-1111-1111-1111-111111111111';
const BASKASI = '22222222-2222-2222-2222-222222222222';

async function hazirla() {
  const db = await yeniVeritabani();
  await db.exec(`insert into yoneticiler (kullanici_id, eposta) values ('${YONETICI}', 'iso@example.com')`);
  return db;
}

test('finans_ciftlik pilot ciftligi verir', async () => {
  const db = await hazirla();
  const [pilot] = await sor(db, "select ciftlik_id from isletme.ciftlikler where kod = 'pilot'");
  const [r] = await kullaniciOlarak(db, YONETICI, (d) => sor(d, 'select finans_ciftlik() as c'));
  assert.equal(r.c, pilot.ciftlik_id);
});

test('finans_kapisi yalniz yonetici ve pilot ciftlik', async () => {
  const db = await hazirla();
  // anon icin execute yetkisi yok: izin hatasi da "true degil" demektir.
  const kapi = (uid, c) => kullaniciOlarak(db, uid, async (d) => {
    try {
      const [r] = await sor(d, `select finans_kapisi(${c}, 'finans.defter') as k`);
      return r.k;
    } catch { return false; }
  });
  assert.equal(await kapi(YONETICI, 'finans_ciftlik()'), true);
  assert.equal(await kapi(YONETICI, 'gen_random_uuid()'), false);
  assert.equal(await kapi(BASKASI, 'finans_ciftlik()'), false);
  assert.notEqual(await kapi(null, 'finans_ciftlik()'), true);
});

test('yeniVeritabani sonGoc ile durur', async () => {
  const db = await yeniVeritabani({ sonGoc: '016' });
  const [a] = await sor(db, "select count(*)::int as n from pg_namespace where nspname = 'isletme'");
  assert.equal(a.n, 0);
  await goclerUygula(db, { ilkGoc: '017' });
  const [b] = await sor(db, "select count(*)::int as n from pg_namespace where nspname = 'isletme'");
  assert.equal(b.n, 1);
});

test('020 pilot ciftlik yoksa hata verir', async () => {
  const db = await yeniVeritabani({ sonGoc: '019' });
  await db.exec("delete from isletme.ciftlikler where kod = 'pilot'");
  await assert.rejects(goclerUygula(db, { ilkGoc: '020' }), /Pilot ciftlik bulunamadi/);
});
