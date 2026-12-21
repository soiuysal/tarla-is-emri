import { test } from 'node:test';
import assert from 'node:assert/strict';
import { yeniVeritabani, goclerUygula, sor } from '../yardimci.mjs';

const BUGUN = '2026-12-15';
const X = 2493.15;  // 50.000 x %10 x 182 gun / 365
const F = 9972.6;   // 100.000 x %20 x 182 gun / 365
const yuvarla = (n) => Math.round(Number(n) * 100) / 100;

async function hazir() {
  const db = await yeniVeritabani({ sonGoc: '031' });
  await goclerUygula(db, { ilkGoc: '032' });
  const [bayi] = await sor(db, "insert into muhataplar (ad, tur) values ('Bayi A', 'tedarikci') returning id");
  const [banka] = await sor(db, "insert into muhataplar (ad, tur) values ('Banka B', 'kurum') returning id");
  const [sahip] = await sor(db, "insert into muhataplar (ad, tur) values ('Sahip C', 'mal_sahibi') returning id");
  const kat = async (ad) => (await sor(db, 'select id from gider_kategorileri where ad = $1', [ad]))[0].id;
  const [sezon] = await sor(db, "select sezon_garanti('2026-12-01') as id");
  const h = { db, bayi: bayi.id, banka: banka.id, sahip: sahip.id, sezon: sezon.id,
    gubre: await kat('Gübre'), tohum: await kat('Tohum'), yatirim: await kat('Makine ve ekipman yatırımı') };
  h.alim = async (taslak) => (await sor(db, 'select alim_kaydet($1::jsonb) as id', [JSON.stringify({ muhatap_id: h.bayi, ...taslak })]))[0].id;
  h.ode = (id, tarih, tutar) => sor(db, "select alim_odemesi_ekle($1, $2, $3, 'havale', null, null)", [id, tarih, tutar]);
  h.rapor = async (bugun = BUGUN) => (await sor(db, 'select rapor_ana_sayfa($1, $2) as j', [h.sezon, bugun]))[0].j;
  return h;
}
const kalem = (kategori_id, tutar) => ({ kategori_id, aciklama: 'Kalem', tutar });

async function kaynaklar(h) {
  const gubre = await h.alim({ tarih: '2026-10-01', odeme_sekli: 'vadeli', vade_tarihi: '2027-04-01',
    kalemler: [kalem(h.gubre, 100000)] });
  const tohum = await h.alim({ tarih: '2026-10-01', odeme_sekli: 'vadeli', vade_tarihi: '2027-04-01', faiz_yillik_yuzde: 10,
    kalemler: [kalem(h.tohum, 50000)] });
  const yat = await h.alim({ tarih: '2026-10-05', odeme_sekli: 'vadeli', vade_tarihi: '2027-04-01',
    kalemler: [kalem(h.yatirim, 300000)] });
  const [kira] = await sor(h.db, "insert into kira_sozlesmeleri (muhatap_id, sezon_id, anlasilan_tutar) values ($1, $2, 20000) returning id", [h.sahip, h.sezon]);
  const [kredi] = await sor(h.db,
    `insert into krediler (banka, tutar, faiz_yillik_yuzde, kullanim_tarihi, vade_tarihi, masraf_tutari)
     values ('Banka B', 100000, 20, '2026-12-01', '2027-06-01', 1000) returning id`);
  return { gubre, tohum, yat, kira: kira.id, kredi: kredi.id };
}

test('ana sayfa: harcama kaynaklari', async () => {
  const h = await hazir();
  await kaynaklar(h);
  const r = (await h.rapor()).harcama;
  assert.equal(yuvarla(r.toplam), yuvarla(150000 + X + 20000 + F + 1000));
  assert.equal(yuvarla(r.yatirim), 300000);
  assert.equal(r.kalemler[0].ana_kalem, 'Gübre');
  assert.equal(yuvarla(r.kalemler.find((k) => k.ana_kalem === 'Faiz ve banka').tutar), yuvarla(X + F + 1000));
  assert.equal(yuvarla(r.kalemler.find((k) => k.ana_kalem === 'Kira').tutar), 20000);
  assert.ok(!r.kalemler.some((k) => k.ana_kalem === 'Yatırım'));
  const t = r.kalemler.map((k) => Number(k.tutar));
  assert.deepEqual(t, [...t].sort((a, b) => b - a));
  assert.equal(yuvarla(r.odenen), 0);
  assert.equal(yuvarla(r.odenecek), yuvarla(r.toplam));
});

test('ana sayfa: odenen ve odenecek', async () => {
  const h = await hazir();
  const k = await kaynaklar(h);
  await h.ode(k.gubre, '2026-11-01', 50000);
  await sor(h.db, "select kira_odemesi_ekle($1, '2026-11-02', 5000, 'havale', null, null)", [k.kira]);
  await sor(h.db, "select kredi_odemesi_ekle($1, '2026-12-05', 100000, 'havale', null, null)", [k.kredi]);
  await sor(h.db, "select kredi_odemesi_ekle($1, '2026-12-06', $2, 'havale', null, null)", [k.kredi, F / 2]);
  const r = (await h.rapor()).harcama;
  assert.equal(yuvarla(r.odenen), yuvarla(50000 + 5000 + F / 2));
  assert.equal(yuvarla(r.odenecek), yuvarla(r.toplam - r.odenen));
});

test('ana sayfa: yatirim payi', async () => {
  const h = await hazir();
  const id = await h.alim({ tarih: '2026-10-01', odeme_sekli: 'vadeli', vade_tarihi: '2027-04-01',
    kalemler: [kalem(h.gubre, 100), kalem(h.yatirim, 300)] });
  await h.ode(id, '2026-10-02', 400);
  const r = (await h.rapor()).harcama;
  assert.equal(yuvarla(r.toplam), 100);
  assert.equal(yuvarla(r.odenen), 100);
  assert.equal(yuvarla(r.yatirim), 300);
  assert.equal(yuvarla(r.odenecek), 0);
});

test('ana sayfa: yaklasanlar', async () => {
  const h = await hazir();
  const al = (vade, tutar, ek = {}) => h.alim({ tarih: '2026-11-01', odeme_sekli: 'vadeli', vade_tarihi: vade,
    kalemler: [{ ...kalem(h.gubre, tutar), aciklama: 'V' + vade }], ...ek });
  await al('2026-12-01', 1000);   // gecikmis
  await al('2027-01-14', 2000);   // tam 30 gun
  await al('2027-01-15', 3000);   // 31 gun: disarida
  await al('2026-12-15', 4000);   // bugun: gecikmedi
  // onceki sezonun acik borcu
  await h.alim({ tarih: '2026-03-01', odeme_sekli: 'vadeli', vade_tarihi: '2026-06-01', kalemler: [kalem(h.gubre, 500)] });
  // vadesiz: kira (tarihi yok) ve alacak
  await sor(h.db, "insert into kira_sozlesmeleri (muhatap_id, sezon_id, anlasilan_tutar) values ($1, $2, 20000)", [h.sahip, h.sezon]);
  const [alici] = await sor(h.db, "insert into muhataplar (ad, tur) values ('Alıcı D', 'diger') returning id");
  await sor(h.db,
    `insert into satislar (sezon_id, mahsul, tarih, alici_id, miktar_ton, birim_fiyat, stopaj_yuzde, diger_kesinti, beklenen_tahsilat)
     values ($1, 'Buğday', '2026-11-20', $2, 10, 8500, 0, 0, '2027-01-10')`, [h.sezon, alici.id]);
  const r = await h.rapor();
  assert.deepEqual(r.odemeler.map((o) => Number(o.kalan)), [500, 1000, 4000, 2000]);
  assert.deepEqual(r.odemeler.map((o) => o.gecikti), [true, true, false, false]);
  assert.equal(r.odemeler[0].muhatap_ad, 'Bayi A');
  assert.ok(r.odemeler[0].kod.startsWith('alim:'));
  assert.equal(r.odemeler[0].vade_tarihi, '2026-06-01');
  assert.equal(r.tarihsiz.borc, 1);
  assert.equal(r.alacaklar.length, 1);
  assert.equal(r.alacaklar[0].muhatap_ad, 'Alıcı D');
  assert.equal(r.alacaklar[0].gecikti, false);
  assert.equal(r.tarihsiz.alacak, 0);
});

test('ana sayfa: kart borcu bankada', async () => {
  const h = await hazir();
  await sor(h.db, 'select harcama_kaydet($1::jsonb)', [JSON.stringify({
    tarih: '2026-12-01', muhatap_id: h.bayi, odeme_sekli: 'vadeli', vade_tarihi: '2027-01-10',
    odeme_kanali: 'kart', alacakli_id: h.banka, kalemler: [kalem(h.gubre, 8000)] })]);
  const r = await h.rapor();
  assert.equal(r.odemeler.length, 1);
  assert.equal(r.odemeler[0].muhatap_ad, 'Banka B');
  assert.equal(r.odemeler[0].muhatap_id, h.banka);
  assert.equal(yuvarla(r.harcama.toplam), 8000);
});

test('ana sayfa: bos sezon', async () => {
  const h = await hazir();
  const r = await h.rapor();
  assert.equal(Number(r.harcama.toplam), 0);
  assert.equal(Number(r.harcama.odenen), 0);
  assert.equal(Number(r.harcama.odenecek), 0);
  assert.equal(Number(r.harcama.yatirim), 0);
  assert.deepEqual(r.harcama.kalemler, []);
  assert.deepEqual(r.odemeler, []);
  assert.deepEqual(r.alacaklar, []);
  assert.deepEqual(r.tarihsiz, { borc: 0, alacak: 0 });
  assert.equal(r.son_yedek, null);
});

test('ana sayfa: son yedek', async () => {
  const h = await hazir();
  await sor(h.db, "insert into ayarlar (anahtar, deger) values ('son_yedek_zamani', '2026-12-14T03:00:00Z')");
  assert.equal((await h.rapor()).son_yedek, '2026-12-14T03:00:00Z');
});

test('ana sayfa: bugun bos ise Istanbul gunu, yetki', async () => {
  const h = await hazir();
  const [r] = await sor(h.db, 'select rapor_ana_sayfa($1) as j', [h.sezon]);
  assert.ok(r.j.harcama);
  const [y] = await sor(h.db,
    "select has_function_privilege('anon', 'rapor_ana_sayfa(bigint, date)', 'execute') as a, has_function_privilege('authenticated', 'rapor_ana_sayfa(bigint, date)', 'execute') as b");
  assert.equal(y.a, false);
  assert.equal(y.b, true);
});

test('ana sayfa: faizli alim tam odenince kalan 0', async () => {
  const h = await hazir();
  const duz = await h.alim({ tarih: '2026-10-01', odeme_sekli: 'vadeli', vade_tarihi: '2027-04-01', faiz_yillik_yuzde: 10,
    kalemler: [kalem(h.tohum, 50000)] });
  await h.ode(duz, '2026-10-02', 50000 + X);
  const karma = await h.alim({ tarih: '2026-10-01', odeme_sekli: 'vadeli', vade_tarihi: '2027-04-01', faiz_yillik_yuzde: 10,
    kalemler: [kalem(h.gubre, 100), kalem(h.yatirim, 300)] });
  const faiz = yuvarla(400 * 0.1 * 182 / 365); // 19,95
  await h.ode(karma, '2026-10-02', yuvarla(400 + faiz));
  const r = (await h.rapor()).harcama;
  assert.equal(yuvarla(r.odenecek), 0);
  assert.equal(yuvarla(r.yatirim), yuvarla(300 + faiz * 300 / 400));
  assert.equal(yuvarla(r.toplam), yuvarla(50000 + X + 100 + faiz * 100 / 400));
});

test('ana sayfa: kredi anaparadan az odenirse 0', async () => {
  const h = await hazir();
  const k = await kaynaklar(h);
  await sor(h.db, "select kredi_odemesi_ekle($1, '2026-12-05', 60000, 'havale', null, null)", [k.kredi]);
  assert.equal(yuvarla((await h.rapor()).harcama.odenen), 0);
});

test('ana sayfa: urunle (kg) alim toplamda sayilir, odenecek TL borcuna girmez (9.14)', async () => {
  const h = await hazir();
  const once = (await h.rapor()).harcama;
  await h.alim({ tarih: '2026-10-01', odeme_sekli: 'urunle', urun_borcu_adi: 'Buğday', urun_borcu_kg: 5000, kalemler: [kalem(h.gubre, 40000)] });
  const r = (await h.rapor()).harcama;
  assert.equal(yuvarla(r.toplam - once.toplam), 40000);
  assert.equal(yuvarla(r.odenen), yuvarla(once.odenen));
  assert.equal(yuvarla(r.odenecek), yuvarla(once.odenecek));
  const kalemler = Object.fromEntries(r.kalemler.map((k) => [k.ana_kalem, k.tutar]));
  assert.equal(yuvarla(kalemler['Gübre']), 40000);
});
