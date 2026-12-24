// Goc 042: urun listesinin asli veritabaninda; Apps Script Sheet "Girdiler" sekmesini bu listeden doldurur.
import test from 'node:test';
import assert from 'node:assert/strict';
import { yeniVeritabani, kullaniciOlarak, sor } from '../yardimci.mjs';

const ALANLAR = ['aktif', 'birim', 'doz_aycicegi', 'doz_bugday', 'doz_kanola', 'girdi_adi', 'kategori'];
const db = await yeniVeritabani();
await db.exec(`insert into girdiler (ad, kategori, birim, analiz) values
    ('Üre %46', 'Gübre', 'kg', 'N 46'), ('DAP', 'Gübre', 'kg', null), ('Hamza', 'Tohum', 'kg', null), ('Bor', 'Yaprak gübresi', 'L', null),
    ('Defi', 'Herbisit', 'L', null), ('Tebu', 'Fungisit', 'L', null), ('Yeni ilaç', 'İlaç', 'L', null), ('Lambda', 'İnsektisit', 'L', null),
    ('Avukat ücreti', 'Avukat', 'adet', null), ('Motorin', 'Mazot', 'L', null), ('Belirsiz', null, 'kg', null);
  insert into girdi_dozlari (girdi_id, mahsul, doz_da) select id, 'Buğday', 20.5 from girdiler where ad = 'Hamza';
  insert into girdi_dozlari (girdi_id, mahsul, doz_da) select id, 'Kanola', 0 from girdiler where ad = 'Hamza';
  insert into girdi_dozlari (girdi_id, mahsul, doz_da) select id, 'Arpa', 9 from girdiler where ad = 'Hamza';`);

const servis = async (sql, p = []) => {
  await db.exec('set role service_role');
  try { return (await sor(db, sql, p))[0].y; } finally { await db.exec('reset role'); }
};
const liste = async () => (await servis("select api.girdi_listesi('pilot') as y")).satirlar;
const satir = async (ad) => (await liste()).filter((s) => s.girdi_adi === ad);
const iz = async () => (await servis("select api.ayna_nabiz('pilot', '{}') as y")).girdi_ozet;

test('yalniz yedi kategori, sabit sira, tam yedi alan', async () => {
  const l = await liste();
  assert.deepEqual(l.map((s) => s.girdi_adi), ['Hamza', 'DAP', 'Üre %46', 'Bor', 'Yeni ilaç', 'Defi', 'Tebu', 'Lambda']);
  for (const s of l) assert.deepEqual(Object.keys(s).sort(), ALANLAR, s.girdi_adi);
});

test('dozlar: uc mahsul; doz yoksa ya da 0 ise null (0 gercek doz sayilirdi); baska mahsul alan eklemez', async () => {
  const [h] = await satir('Hamza');
  assert.deepEqual(h, { girdi_adi: 'Hamza', kategori: 'Tohum', birim: 'kg', doz_bugday: 20.5, doz_aycicegi: null, doz_kanola: null, aktif: 'Evet' });
});

test('pasif urun listede "Hayır" olarak kalir', async () => {
  await db.exec("update girdiler set aktif = false where ad = 'Tebu'");
  assert.equal((await satir('Tebu'))[0].aktif, 'Hayır');
});

test('ad degisince eski ad ayni birimle pasif satir olur; geri alininca kalkar', async () => {
  await db.exec("update girdiler set ad = 'Defi (Syngenta)' where ad = 'Defi'");
  assert.equal((await satir('Defi (Syngenta)'))[0].aktif, 'Evet');
  const [eski] = await satir('Defi');
  assert.deepEqual([eski.aktif, eski.birim, eski.kategori], ['Hayır', 'L', 'Herbisit']);
  assert.equal((await liste()).at(-1).girdi_adi, 'Defi', 'eski adlar sonda');
  await db.exec("update girdiler set ad = 'Defi' where ad = 'Defi (Syngenta)'");
  assert.equal((await satir('Defi')).length, 1);
  assert.equal((await satir('Defi'))[0].aktif, 'Evet');
  assert.equal((await satir('Defi (Syngenta)'))[0].aktif, 'Hayır');
});

test('eski adi baska bir urun alirsa ad bir kez gorunur ve gercek urun kazanir', async () => {
  await db.exec("insert into girdiler (ad, kategori, birim) values ('Defi (Syngenta)', 'Fungisit', 'kg')");
  const s = await satir('Defi (Syngenta)');
  assert.equal(s.length, 1);
  assert.deepEqual([s[0].aktif, s[0].birim], ['Evet', 'kg']);
});

test('iki urunun eski adi ayniysa ad yine bir kez gorunur', async () => {
  await db.exec("update girdiler set eski_adlar = array['Ortak ad'] where ad in ('DAP', 'Bor')");
  assert.equal((await satir('Ortak ad')).length, 1);
});

test('nabizdaki iz listenin izidir: ad, birim, doz, aktif ile degisir; alim ve analiz ile degismez', async () => {
  let onceki = await iz();
  assert.match(onceki, /^[0-9a-f]{32}$/);
  assert.equal((await servis("select api.girdi_listesi('pilot') as y")).ozet, onceki);
  for (const sql of ["update girdiler set ad = 'Üre' where ad = 'Üre %46'", "update girdiler set birim = 'kg' where ad = 'Lambda'",
    "update girdiler set birim = 'L' where ad = 'Lambda'", 'update girdi_dozlari set doz_da = 21 where doz_da = 20.5', "update girdiler set aktif = true where ad = 'Tebu'"]) {
    await db.exec(sql);
    const yeni = await iz();
    assert.notEqual(yeni, onceki, sql);
    onceki = yeni;
  }
  await db.exec("update girdiler set analiz = 'x' where ad = 'DAP'; insert into girdiler (ad, kategori, birim) values ('Noter', 'Avukat', 'adet')");
  assert.equal(await iz(), onceki);
});

test('nabiz eskisi gibi calisir; bilinmeyen ciftlik reddedilir', async () => {
  assert.equal((await servis("select api.ayna_nabiz('pilot', array['Tarlalar']) as y")).ok, true);
  assert.equal((await sor(db, "select kirli from isletme.ayna_durumu where sekme = 'Tarlalar'"))[0].kirli, true);
  assert.deepEqual(await servis("select api.ayna_nabiz('pilot', array['Yok']) as y"), { ok: false, hata: 'bilinmeyen_sekme' });
  assert.deepEqual(await servis("select api.girdi_listesi('yok') as y"), { ok: false, hata: 'ciftlik_yok' });
});

test('oturumlu kullanici ve anon listeyi dogrudan cagiramaz', async () => {
  for (const uid of ['bbbbbbbb-0000-4000-8000-000000000002', null]) {
    for (const c of ["select api.girdi_listesi('pilot')", 'select isletme.girdi_listesi()']) {
      await assert.rejects(kullaniciOlarak(db, uid, (d) => sor(d, c)), /permission denied/);
    }
  }
});

test('kullanimdan cikan kalemin kalan stogu envanterde ve stok degerinde kalir; stogu 0 olan gizlenir', async () => {
  await db.exec(`insert into girdiler (ad, kategori, birim) values ('Kalan ilaç', 'İlaç', 'L'), ('Biten ilaç', 'İlaç', 'L');
    insert into stok_hareketleri (girdi_id, tarih, tur, miktar, birim_maliyet) select id, '2026-01-01', 'giris', 5, 10 from girdiler where ad = 'Kalan ilaç';
    update girdiler set aktif = false where ad in ('Kalan ilaç', 'Biten ilaç')`);
  const s = await sor(db, "select ad, miktar::float as m, deger::float as d from stok_ozeti where ad in ('Kalan ilaç', 'Biten ilaç')");
  assert.deepEqual(s, [{ ad: 'Kalan ilaç', m: 5, d: 50 }]);
  const [{ o }] = await sor(db, "select array_to_string(reloptions, ',') as o from pg_class where oid = 'stok_ozeti'::regclass");
  assert.match(o, /security_invoker=true/);
});
