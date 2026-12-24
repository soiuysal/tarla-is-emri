// Goc 049 kopya tablolarinin politikalarini satir basina denetimden sorgu basina denetime cevirir: gorunen satirlar ayni kalir.
import test from 'node:test';
import assert from 'node:assert/strict';
import { yeniVeritabani, goclerUygula, kullaniciOlarak, sor } from '../yardimci.mjs';

test('her rol, pasif ve baska ciftlik uyesi: kopya tablolarinda gorunen satirlar 049 oncesi ve sonrasi ayni', async () => {
  const db = await yeniVeritabani({ sonGoc: '048' });
  const tablolar = (await sor(db, "select tablename as t from pg_policies where schemaname = 'isletme' and policyname = 'oku' and tablename like 'ayna\\_%' order by 1")).map((r) => r.t);
  assert.ok(tablolar.length >= 13);
  const { id: pilot } = (await sor(db, "select ciftlik_id as id from isletme.ciftlikler where kod = 'pilot'"))[0];
  const { id: baska } = (await sor(db, "insert into isletme.ciftlikler (kod, ad) values ('baska', 'Baska') returning ciftlik_id as id"))[0];
  const kisiler = [['sofor', pilot, true], ['yonetici', pilot, true], ['ziraat_muhendisi', pilot, true], ['muhasebeci', pilot, true], ['yonetici', pilot, false], ['yonetici', baska, true], [null, pilot, true]];
  for (const [i, [rol, c, aktif]] of kisiler.entries()) {
    const id = `cccccccc-0000-0000-0000-00000000000${i}`;
    await sor(db, 'insert into auth.users (id) values ($1) on conflict do nothing', [id]).catch(() => {});
    await sor(db, 'insert into isletme.kisiler (kisi_id, ad, auth_kullanici_id) values ($1, $2, $1)', [id, 'K' + i]);
    if (rol) await sor(db, 'insert into isletme.uyelikler (ciftlik_id, kisi_id, rol, aktif) values ($1, $2, $3, $4)', [c, id, rol, aktif]);
  }
  for (const t of tablolar) for (const c of [pilot, baska]) for (const a of ['yenileme_saniye', 'sheet_url']) await sor(db, `insert into isletme.${t} (ciftlik_id, anahtar, veri) values ($1, $2, '{}')`, [c, a]);
  const bak = async () => {
    const r = {};
    for (const i of kisiler.keys()) for (const t of tablolar) r[i + t] = (await kullaniciOlarak(db, `cccccccc-0000-0000-0000-00000000000${i}`, () => sor(db, `select ciftlik_id, anahtar from isletme.${t} order by 1, 2`)));
    return r;
  };
  const once = await bak();
  assert.ok(once['0ayna_tarlalar'].length === 2 && once['0ayna_servisler'].length === 0 && once['1ayna_servisler'].length === 2 && once['4ayna_tarlalar'].length === 0);
  await goclerUygula(db, { ilkGoc: '049' });
  assert.ok(!(await sor(db, "select 1 from pg_policies where schemaname = 'isletme' and policyname = 'oku' and qual like '%izin_kapsami%'")).length);
  assert.deepEqual(await bak(), once);
});
