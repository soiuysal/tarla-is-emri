import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { yeniVeritabani, kullaniciOlarak, sor } from '../yardimci.mjs';

// 040: taahhutname ve kira belgeleri (docs/features/14-cks.md 14.5). Liste ekili
// tarlalarin Taahhutname/Kira parsellerini kisileriyle verir; yenileme tarihleri parsele yazar.
const YONETICI = '11111111-1111-1111-1111-111111111111';
const BASKASI = '22222222-2222-2222-2222-222222222222';
let db, t1, t2, t3, p1, p2, p3;

const olarak = (uid, sql, p = []) => kullaniciOlarak(db, uid, (d) => sor(d, sql, p));
const satirlar = (uid = YONETICI) => olarak(uid, 'select * from cks_taahhut_satirlari(2028) order by ada, parsel');
const yenile = (ids, tur, bas, bit, uid = YONETICI) =>
  olarak(uid, 'select cks_belge_yenile($1::bigint[], $2, $3::date, $4::date) n', [ids, tur, bas, bit]);
const parsel = (id) => sor(db, 'select tasarruf_sekli, sozlesme_baslangic::text b, sozlesme_bitis::text s from tarla_kadastro where id = $1', [id]).then((r) => r[0]);

before(async () => {
  db = await yeniVeritabani();
  await db.exec(`insert into yoneticiler (kullanici_id, eposta) values ('${YONETICI}', 'iso@example.com')`);
  [t1] = await sor(db, "insert into tarlalar (tarla_id, ad, alan_da, yonetim_turu) values ('T1', 'Kendi', 10, 'kendi_yeri') returning id");
  [t2] = await sor(db, "insert into tarlalar (tarla_id, ad, alan_da, yonetim_turu) values ('T2', 'Hisseli', 10, 'musterek') returning id");
  [t3] = await sor(db, "insert into tarlalar (tarla_id, ad, alan_da, yonetim_turu) values ('T3', 'Kiralik', 5, 'icar') returning id");
  const ekle = `insert into tarla_kadastro (tarla_id, koy, mahalle, ada, parsel, tapu_cinsi, tapu_alani_m2, kullanilan_alan_m2,
                  tasarruf_sekli, sozlesme_baslangic, sozlesme_bitis) values ($1, 'Evreşe', 'Keşanoğlu', $2, $3, $4, $5, $6, $7, $8, $9) returning id`;
  [p1] = await sor(db, ekle, [t1.id, '143', '36', 'Tarla', 7515, 7515, null, null, null]);
  await sor(db, ekle, [t2.id, '143', '37', 'Tarla + MERA', 3000, 3000, 'Taahhütname', null, null]);
  [p2] = await sor(db, ekle, [t2.id, '208', '226', 'Tarla', 27368, 27368, 'Taahhütname', '2026-10-01', '2030-09-30']);
  [p3] = await sor(db, ekle, [t3.id, '114', '33', 'Tarla', 5000, 5000, null, null, null]);
  const mahsul = 'insert into tarla_mahsul_gecmisi (tarla_id, yil, sira, mahsul) values ($1, 2028, 1, $2)';
  for (const t of [t1, t2, t3]) await sor(db, mahsul, [t.id, 'Buğday']);
  const kisi = (ad, tc) => sor(db, "insert into muhataplar (ad, tur, tc_no) values ($1, 'mal_sahibi', $2) returning id", [ad, tc]).then((r) => r[0].id);
  const ayse = await kisi('Ayşe Yılmaz', '10000000146'), ali = await kisi('Ali Kaya', null), veli = await kisi('Veli Demir', null);
  await sor(db, 'insert into tarla_hissedarlari (tarla_id, muhatap_id, hisse, hisse_m2) values ($1, $2, $3, $4)', [t2.id, ayse, '1/2', 13684]);
  await sor(db, 'insert into tarla_hissedarlari (tarla_id, muhatap_id, hisse, hisse_m2) values ($1, $2, $3, $4)', [t2.id, ali, '1/2', 13684]);
  await sor(db, 'insert into tarla_kira_alicilari (tarla_id, muhatap_id) values ($1, $2)', [t3.id, veli]);
});

test('satirlar: taahhutname ve kira parselleri gelir, kendi mali ve mera gelmez', async () => {
  const r = await satirlar();
  assert.deepEqual(r.map((s) => s.ada + '/' + s.parsel), ['114/33', '208/226']);
  const kira = r.find((s) => s.ada === '114');
  assert.equal(kira.tasarruf_sekli, 'Kira');
  assert.equal(kira.kadastro_id, p3.id);
  assert.equal(kira.parsel_sayisi, 1);
  const th = r.find((s) => s.ada === '208');
  assert.equal(th.tasarruf_sekli, 'Taahhütname');
  assert.equal(th.parsel_sayisi, 1, 'mera parseli sayilmaz');
  assert.equal(String(th.sozlesme_bitis instanceof Date ? th.sozlesme_bitis.toISOString().slice(0, 10) : th.sozlesme_bitis).slice(0, 10), '2030-09-30');
});

test('satirlar: hissedarlar TC ile, alicilar isimle', async () => {
  const r = await satirlar();
  const th = r.find((s) => s.ada === '208');
  assert.deepEqual(th.hissedarlar.map((h) => h.ad), ['Ali Kaya', 'Ayşe Yılmaz']);
  assert.deepEqual(Object.keys(th.hissedarlar[1]).sort(), ['ad', 'hisse', 'hisse_m2', 'id', 'tc']);
  assert.equal(th.hissedarlar[1].tc, '10000000146');
  assert.equal(Number(th.hissedarlar[1].hisse_m2), 13684);
  assert.deepEqual(th.alicilar, []);
  assert.deepEqual(r.find((s) => s.ada === '114').alicilar, ['Veli Demir']);
});

test('yenile: yalniz verilen parseller degisir', async () => {
  const [r] = await yenile([p3.id], 'Taahhütname', '2027-10-01', '2031-09-30');
  assert.equal(r.n, 1);
  assert.deepEqual(await parsel(p3.id), { tasarruf_sekli: 'Taahhütname', b: '2027-10-01', s: '2031-09-30' });
  assert.deepEqual(await parsel(p2.id), { tasarruf_sekli: 'Taahhütname', b: '2026-10-01', s: '2030-09-30' });
  assert.deepEqual(await parsel(p1.id), { tasarruf_sekli: null, b: null, s: null });
});

test('yenile: bilinmeyen id, bitis basliktan once, 5 yili asan taahhutname, bos liste, yanlis tur reddedilir', async () => {
  await assert.rejects(yenile([p2.id, 999999], 'Kira', '2027-10-01', '2028-09-30'), /bulunamadı/);
  await assert.rejects(yenile([p2.id], 'Kira', '2027-10-01', '2027-09-30'), /başlangıçtan sonra/);
  await assert.rejects(yenile([p2.id], 'Taahhütname', '2027-10-01', '2032-10-01'), /en fazla 5 yıl/);
  await assert.rejects(yenile([], 'Kira', '2027-10-01', '2028-09-30'), /seçilmedi/);
  await assert.rejects(yenile([p2.id], 'Muvafakatname', '2027-10-01', '2028-09-30'), /Taahhütname ya da Kira/);
  assert.deepEqual(await parsel(p2.id), { tasarruf_sekli: 'Taahhütname', b: '2026-10-01', s: '2030-09-30' });
  const [r] = await yenile([p2.id], 'Taahhütname', '2027-10-01', '2032-09-30');
  assert.equal(r.n, 1);
  const [k] = await yenile([p2.id], 'Kira', '2027-10-01', '2037-09-30');
  assert.equal(k.n, 1);
});

test('yenile ve satirlar: yonetici olmayan bir sey goremez/degistiremez', async () => {
  assert.equal((await satirlar(BASKASI)).length, 0);
  await assert.rejects(yenile([p1.id], 'Kira', '2027-10-01', '2028-09-30', BASKASI), /bulunamadı/);
  assert.equal((await parsel(p1.id)).tasarruf_sekli, null);
});

test('ayar: ciftci kisisi baglanir, kisi silinince bos kalir', async () => {
  const [k] = await sor(db, "insert into muhataplar (ad, tur) values ('Hakkı Uysal', 'diger') returning id");
  await sor(db, 'insert into cks_ayarlari (id, ciftci_muhatap_id) values (1, $1) on conflict (id) do update set ciftci_muhatap_id = excluded.ciftci_muhatap_id', [k.id]);
  assert.equal((await sor(db, 'select ciftci_muhatap_id from cks_ayarlari'))[0].ciftci_muhatap_id, k.id);
  await sor(db, 'delete from muhataplar where id = $1', [k.id]);
  assert.equal((await sor(db, 'select ciftci_muhatap_id from cks_ayarlari'))[0].ciftci_muhatap_id, null);
});
