import { test } from 'node:test';
import assert from 'node:assert/strict';
import { yeniVeritabani, sor } from './yardimci.mjs';

const KREDI = `insert into krediler (banka, tutar, faiz_yillik_yuzde, kullanim_tarihi, vade_tarihi, masraf_tutari, kullanim_amaci)
               values ('Ziraat Bankası', 1000000, 25, '2026-10-01', '2027-07-01', 5000, 'Gübre ve tohum alımı') returning id`;

test('kredi kaydedilir; masraf ve vade isteğe bağlı', async () => {
  const db = await yeniVeritabani();
  const [k] = await sor(db, KREDI);
  assert.ok(k.id);
  const [m] = await sor(db, "insert into krediler (banka, tutar, faiz_yillik_yuzde, kullanim_tarihi) values ('Halkbank', 200000, 18, '2026-11-01') returning masraf_tutari::float m, vade_tarihi v, iptal");
  assert.equal(m.m, 0);
  assert.equal(m.v, null);
  assert.equal(m.iptal, false);
});

test('kredi kısıtları: tutar pozitif, faiz ve masraf negatif olamaz, vade kullanımdan önce olamaz', async () => {
  const db = await yeniVeritabani();
  const ekle = (alanlar) => db.exec(`insert into krediler (banka, tutar, faiz_yillik_yuzde, kullanim_tarihi, vade_tarihi, masraf_tutari) values ${alanlar}`);
  await assert.rejects(ekle("('B', 0, 10, '2026-10-01', null, 0)"), /check/i);
  await assert.rejects(ekle("('B', 100, -1, '2026-10-01', null, 0)"), /check/i);
  await assert.rejects(ekle("('B', 100, 10, '2026-10-01', null, -5)"), /check/i);
  await assert.rejects(ekle("('B', 100, 10, '2026-10-01', '2026-09-01', 0)"), /check/i);
  await assert.rejects(ekle("(' ', 100, 10, '2026-10-01', null, 0)"), /check/i);
});

test('krediler tablosu da satır düzeyi güvenlikle korunur (yönetici olmayan okuyamaz)', async () => {
  const db = await yeniVeritabani();
  await sor(db, KREDI);
  const [r] = await sor(db, "select relrowsecurity r from pg_class where relname = 'krediler'");
  assert.equal(r.r, true);
  const [p] = await sor(db, "select count(*)::int n from pg_policies where tablename = 'krediler' and policyname = 'yonetici_hepsi'");
  assert.equal(p.n, 1);
});

test('güncelleme zamanı değişir', async () => {
  const db = await yeniVeritabani();
  const [k] = await sor(db, KREDI);
  const [once] = await sor(db, 'select guncelleme_zamani z from krediler where id = $1', [k.id]);
  await db.exec(`update krediler set masraf_tutari = 6000 where id = ${k.id}`);
  const [sonra] = await sor(db, 'select guncelleme_zamani z from krediler where id = $1', [k.id]);
  assert.ok(sonra.z > once.z);
});
