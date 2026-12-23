import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { yeniVeritabani, kullaniciOlarak, sor } from '../yardimci.mjs';

// 038: CKS beyani (docs/features/14-cks.md). Ekili tarlalarin parselleri beyana
// girer, mera girmez; onceki yilin kayitli beyanina gore eklenecek/cikarilacak bulunur.
const YONETICI = '11111111-1111-1111-1111-111111111111';
const BASKASI = '22222222-2222-2222-2222-222222222222';
let db, t1, t2, t3;

const olarak = (uid, sql, p = []) => kullaniciOlarak(db, uid, (d) => sor(d, sql, p));
const hazirla = (yil) => olarak(YONETICI, 'select * from cks_hazirla($1)', [yil]);
const bul = (satirlar, ada, parsel) => satirlar.find((s) => s.ada === ada && s.parsel === parsel);
const gun = (fark) => `(now() at time zone 'Europe/Istanbul')::date + ${fark}`;

before(async () => {
  db = await yeniVeritabani();
  await db.exec(`insert into yoneticiler (kullanici_id, eposta) values ('${YONETICI}', 'iso@example.com')`);
  [t1] = await sor(db, "insert into tarlalar (tarla_id, ad, alan_da, yonetim_turu) values ('T1', 'Bir', 10, 'kendi_yeri') returning id");
  [t2] = await sor(db, "insert into tarlalar (tarla_id, ad, alan_da, yonetim_turu) values ('T2', 'Iki', 10, 'icar') returning id");
  [t3] = await sor(db, "insert into tarlalar (tarla_id, ad, alan_da) values ('T3', 'Uc', 5) returning id");
  const parsel = `insert into tarla_kadastro (tarla_id, koy, mahalle, ada, parsel, tapu_cinsi, tapu_alani_m2, kullanilan_alan_m2)
                  values ($1, 'Evreşe', 'Keşanoğlu', $2, $3, $4, $5, $6)`;
  await sor(db, parsel, [t1.id, '143', '36', 'Tarla', 7515, 7515]);
  await sor(db, parsel, [t1.id, '143', '37', 'Tarla + MERA', 3000, null]);
  await sor(db, parsel, [t2.id, '205', '78', 'Tarla', 9655, null]);
  await sor(db, parsel, [t2.id, '205', '79', 'Tarla', 1827, 1827]);
  const mahsul = `insert into tarla_mahsul_gecmisi (tarla_id, yil, sira, mahsul, ekim_tarihi) values ($1, 2028, $2, $3, $4::date)`;
  const [dun] = await sor(db, `select ${gun(-1)} as g`);
  const [sonra] = await sor(db, `select ${gun(30)} as g`);
  await sor(db, mahsul, [t1.id, 1, 'Buğday', dun.g]);
  await sor(db, mahsul, [t1.id, 2, 'Domates', null]);
  await sor(db, mahsul, [t2.id, 1, 'Arpa', sonra.g]);
  await sor(db, mahsul, [t3.id, 1, 'Buğday', null]);
  const eski = "insert into cks_beyanlari (yil, koy, mahalle, ada, parsel, kullanilan_m2) values (2027, $1, $2, $3, $4, 1000)";
  await sor(db, eski, ['EVREŞE ', 'KEŞANOĞLU', '143', ' 36']);
  await sor(db, eski, ['Evreşe', 'Keşanoğlu', '999', '1']);
});

test('anahtar: buyuk/kucuk harf, Turkce harf ve bosluk farki ayni parseli bulur', async () => {
  const [r] = await sor(db, "select cks_anahtar('Evreşe', 'Keşanoğlu', '143', '36') = cks_anahtar(' EVREŞE ', 'KEŞANOĞLU', '143 ', ' 36') as ayni");
  assert.equal(r.ayni, true);
  const [f] = await sor(db, "select cks_anahtar('Evreşe', 'Çeşme', '1', '2') = cks_anahtar('Evreşe', 'Keşanoğlu', '1', '2') as ayni");
  assert.equal(f.ayni, false);
});

test('ekili parsel beyana girer: iki urun tek satir, tasarruf yonetimden, ekim tarihi', async () => {
  const s = bul(await hazirla(2028), '143', '36');
  assert.equal(s.durum, 'beyan');
  assert.equal(s.urun, 'BUĞDAY / EKMEKLİK + DOMATES / SOFRALIK (2. ürün)');
  assert.equal(s.tasarruf_sekli, 'Kendi Malı');
  assert.ok(s.ekim_tarihi);
  assert.equal(s.onceki_yil, 2027);
});

test('mera, kullanilan alani bos parsel ve parselsiz tarla beyana girmez, nedeniyle', async () => {
  const r = await hazirla(2028);
  const mera = bul(r, '143', '37');
  assert.equal(mera.durum, 'girmez');
  assert.match(mera.uyari, /mera/i);
  const bos = bul(r, '205', '78');
  assert.equal(bos.durum, 'girmez');
  assert.match(bos.uyari, /kullanılan alan/i);
  const parselsiz = r.filter((s) => s.tarla_ad === 'Uc');
  assert.equal(parselsiz.length, 1);
  assert.equal(parselsiz[0].durum, 'girmez');
  assert.match(parselsiz[0].uyari, /ada\/parsel/i);
});

test('CKS adi olmayan urun kendi adiyla yazilir ve uyari alir; ilerideki ekim tarihi bos', async () => {
  const s = bul(await hazirla(2028), '205', '79');
  assert.equal(s.durum, 'ekle');
  assert.equal(s.urun, 'ARPA');
  assert.match(s.uyari, /ÇKS ürün adı/);
  assert.equal(s.ekim_tarihi, null);
  assert.equal(s.tasarruf_sekli, 'Kira');
});

test('onceki beyanda olup bu yil ekilmeyen cikar, yeni parsel ekle', async () => {
  const r = await hazirla(2028);
  assert.equal(bul(r, '999', '1').durum, 'cikar');
  await sor(db, "insert into tarla_kadastro (tarla_id, koy, mahalle, ada, parsel, tapu_cinsi, tapu_alani_m2, kullanilan_alan_m2) values ($1, 'Evreşe', 'Keşanoğlu', '143', '40', 'Tarla', 1000, 1000)", [t1.id]);
  assert.equal(bul(await hazirla(2028), '143', '40').durum, 'ekle');
});

test('onceki beyan yoksa karsilastirma yapilmaz', async () => {
  await sor(db, "insert into tarla_mahsul_gecmisi (tarla_id, yil, sira, mahsul) values ($1, 2027, 1, 'Buğday')", [t1.id]);
  const r = await hazirla(2027);
  assert.ok(r.length > 0);
  assert.ok(r.every((s) => s.durum === 'beyan' || s.durum === 'girmez'));
  assert.ok(r.every((s) => s.onceki_yil === null));
});

test('beyani kaydet ayni yili yeniden yazar, ustune eklemez', async () => {
  const beklenen = (await hazirla(2028)).filter((s) => s.durum === 'beyan' || s.durum === 'ekle').length;
  const [ilk] = await olarak(YONETICI, 'select cks_beyan_kaydet(2028) as n');
  const [ikinci] = await olarak(YONETICI, 'select cks_beyan_kaydet(2028) as n');
  assert.equal(ilk.n, beklenen);
  assert.equal(ikinci.n, beklenen);
  const [say] = await sor(db, 'select count(*)::int as n from cks_beyanlari where yil = 2028');
  assert.equal(say.n, beklenen);
});

test('yonetici olmayan hicbir sey gormez ve ayar yazamaz', async () => {
  assert.equal((await olarak(BASKASI, 'select * from cks_hazirla(2028)')).length, 0);
  await assert.rejects(olarak(BASKASI, "insert into cks_ayarlari (il) values ('X')"));
  assert.equal((await olarak(BASKASI, 'select * from cks_beyanlari')).length, 0);
});

test('yonetici ayari tek satir olarak yazar', async () => {
  await olarak(YONETICI, "insert into cks_ayarlari (il, makam) values ('ÇANAKKALE', 'GELİBOLU ZİRAAT ODASI BAŞKANLIĞINA') on conflict (id) do update set il = excluded.il");
  await assert.rejects(olarak(YONETICI, "insert into cks_ayarlari (id, il) values (2, 'X')"));
});
