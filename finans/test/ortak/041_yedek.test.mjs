// Goc 041: gunluk yedek icin `isletme` semasindaki asil tablolarin servis okumasi (api.yedek_oku).
import test from 'node:test';
import assert from 'node:assert/strict';
import { yeniVeritabani, sor } from '../yardimci.mjs';

const TABLOLAR = ['ciftlikler', 'kisiler', 'uyelikler', 'rol_izinleri'];
const db = await yeniVeritabani();
await db.exec(`insert into isletme.kisiler (kisi_id, ad) values ('aaaaaaaa-0000-4000-8000-000000000001', 'Deneme');
  insert into isletme.uyelikler (ciftlik_id, kisi_id, rol) select ciftlik_id, 'aaaaaaaa-0000-4000-8000-000000000001', 'sofor' from isletme.ciftlikler`);

async function oku(tablo) {
  await db.exec('set role service_role');
  try { return (await sor(db, 'select api.yedek_oku($1) as y', [tablo]))[0].y; } finally { await db.exec('reset role'); }
}

test('dort asil tablonun butun satirlarini doner', async () => {
  for (const t of TABLOLAR) {
    const y = await oku(t);
    assert.equal(y.ok, true, t);
    const [{ n }] = await sor(db, `select count(*)::int as n from isletme.${t}`);
    assert.ok(n > 0, t);
    assert.equal(y.satirlar.length, n, t);
  }
  assert.equal((await oku('kisiler')).satirlar[0].ad, 'Deneme');
});

test('baska hicbir tabloyu okumaz', async () => {
  for (const t of ['ayna_tarlalar', 'nabiz', 'kisiler; drop table x', '', null]) {
    assert.deepEqual(await oku(t), { ok: false, hata: 'bilinmeyen_tablo' }, String(t));
  }
});

test('yalniz servis rolu calistirir', async () => {
  const [y] = await sor(db, `select has_function_privilege('anon', 'api.yedek_oku(text)', 'execute') as anon,
    has_function_privilege('authenticated', 'api.yedek_oku(text)', 'execute') as oturum,
    has_function_privilege('service_role', 'api.yedek_oku(text)', 'execute') as servis`);
  assert.deepEqual(y, { anon: false, oturum: false, servis: true });
});
