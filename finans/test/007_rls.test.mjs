import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { yeniVeritabani, kullaniciOlarak, sor } from './yardimci.mjs';

const YONETICI = '11111111-1111-1111-1111-111111111111';
const BASKASI = '22222222-2222-2222-2222-222222222222';
let db, sezonId;

/** Veri dolu bir veritabani: her tabloda en az bir satir (superuser olarak). */
before(async () => {
  db = await yeniVeritabani();
  await db.exec(`insert into yoneticiler (kullanici_id, eposta) values ('${YONETICI}', 'iso@example.com')`);
  const [ted] = await sor(db, "insert into muhataplar (ad, tur) values ('Tedarikçi', 'tedarikci') returning id");
  const [sof] = await sor(db, "insert into muhataplar (ad, tur) values ('Ahmet', 'sofor') returning id");
  const [sahip] = await sor(db, "insert into muhataplar (ad, tur) values ('Mehmet', 'mal_sahibi') returning id");
  const [t] = await sor(db, "insert into tarlalar (tarla_id, ad, mahsul, alan_da, yonetim_turu) values ('T1', 'A', 'Buğday', 100, 'icar') returning id");
  const [g] = await sor(db, "insert into girdiler (ad, kategori, birim, stoklu) values ('DAP', 'Gübre', 'kg', true) returning id");
  await db.query("insert into girdi_dozlari (girdi_id, mahsul, doz_da) values ($1, 'Buğday', 10)", [g.id]);
  await db.exec("insert into mazot_katsayilari (mahsul, islem, litre_da) values ('Buğday', 'Pulluk', 1.8)");
  await db.exec("insert into ayarlar (anahtar, deger) values ('son_yedek_zamani', 'x')");
  await db.exec("insert into finansman_oranlari (gecerli_tarih, yillik_yuzde) values ('2026-10-01', 25)");
  const [s] = await sor(db, "select sezon_garanti('2026-11-20') as id");
  sezonId = s.id;
  await db.query("insert into mahsul_satis_tarihleri (sezon_id, mahsul, satis_tarihi) values ($1, 'Buğday', '2027-07-10')", [s.id]);
  const kat = (await sor(db, "select id from gider_kategorileri where ad = 'Gübre'"))[0].id;
  const [a] = await sor(db, `select alim_kaydet($1::jsonb) as id`, [JSON.stringify({ tarih: '2026-11-20', muhatap_id: ted.id, odeme_sekli: 'nakit',
    kalemler: [{ girdi_id: g.id, kategori_id: kat, miktar: 1000, birim: 'kg', taban_miktar: 1000, birim_fiyat: 60, tutar: 60000, mahsul: 'Genel' }] })]);
  await db.query("insert into odemeler (alim_id, tarih, tutar, yontem) values ($1, '2026-11-20', 60000, 'havale')", [a.id]);
  await db.query('select sayim_kaydet($1, $2, $3)', [g.id, '2027-03-01', 500]);
  const [k] = await sor(db, "insert into kira_sozlesmeleri (muhatap_id, sezon_id, anlasilan_tutar, baslangic, bitis) values ($1, $2, 15000, '2026-09-01', '2027-08-31') returning id", [sahip.id, s.id]);
  await db.query('insert into kira_tarlalari (kira_id, tarla_id, kira_alani_da) values ($1, $2, 100)', [k.id, t.id]);
  await db.query("insert into kira_odemeleri (kira_id, tarih, tutar, yontem) values ($1, '2026-10-10', 15000, 'havale')", [k.id]);
  void sof;
});

/** {hata} ya da {satirlar}: izin hatasi da "veri yok" kadar guvenlidir. */
async function dene(uid, sql, parametreler = []) {
  try {
    const satirlar = await kullaniciOlarak(db, uid, (d) => sor(d, sql, parametreler));
    return { satirlar };
  } catch (e) {
    return { hata: String(e.message ?? e) };
  }
}
const tablolar = async () => (await sor(db, "select tablename t from pg_tables where schemaname = 'public' order by 1")).map((r) => r.t);
const gorunumler = async () => (await sor(db, "select viewname v from pg_views where schemaname = 'public' order by 1")).map((r) => r.v);

test('her tabloda satir duzeyi guvenlik acik, her gorunum security_invoker', async () => {
  const kapali = await sor(db, "select relname from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity");
  assert.deepEqual(kapali, []);
  const guvensiz = await sor(db, `select relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind = 'v' and not coalesce(c.reloptions @> array['security_invoker=true'], false)`);
  assert.deepEqual(guvensiz, []);
});

test('anon hicbir tablo ve gorunumden satir okuyamaz', async () => {
  for (const ad of [...(await tablolar()), ...(await gorunumler())]) {
    const r = await dene(null, `select * from ${ad}`);
    assert.ok(r.hata || r.satirlar.length === 0, `anon ${ad} okudu`);
  }
});

test('yonetici olmayan oturum acmis kullanici hicbir tablo ve gorunumden satir okuyamaz', async () => {
  for (const ad of [...(await tablolar()), ...(await gorunumler())]) {
    const r = await dene(BASKASI, `select * from ${ad}`);
    assert.ok(r.hata || r.satirlar.length === 0, `${ad}: yonetici olmayan okudu`);
  }
});

test('yonetici olmayan yazamaz', async () => {
  const r = await dene(BASKASI, "insert into muhataplar (ad, tur) values ('Sızıntı', 'diger')");
  assert.ok(r.hata, 'yazma kabul edildi');
  const r2 = await dene(BASKASI, "update muhataplar set ad = 'x'");
  assert.ok(r2.hata || (await sor(db, "select count(*)::int c from muhataplar where ad = 'x'"))[0].c === 0);
  const r3 = await dene(BASKASI, `insert into yoneticiler (kullanici_id, eposta) values ('${BASKASI}', 'kotu@example.com')`);
  assert.ok(r3.hata, 'yoneticiler tablosuna kendini ekledi');
  assert.equal((await sor(db, 'select count(*)::int c from yoneticiler'))[0].c, 1);
});

test('yonetici tablolari ve gorunumleri okur', async () => {
  for (const ad of ['muhataplar', 'tarlalar', 'girdiler', 'alimlar', 'alim_kalemleri', 'odemeler', 'stok_hareketleri',
    'kullanim_dagitimlari', 'kira_sozlesmeleri', 'kira_odemeleri', 'finansman_oranlari', 'yoneticiler',
    'alim_ozeti', 'girdi_fiyat_gecmisi', 'guncel_fiyat', 'stok_ozeti', 'kira_ozeti', 'mahsul_alanlari']) {
    const r = await dene(YONETICI, `select * from ${ad}`);
    assert.ok(!r.hata, `${ad}: ${r.hata}`);
    assert.ok(r.satirlar.length > 0, `${ad}: yonetici satir goremedi`);
  }
});

test('yonetici yazar: alim_kaydet, odeme, sayim (silme grant gerektiren dagitim dahil)', async () => {
  const r = await kullaniciOlarak(db, YONETICI, async (d) => {
    const kat = (await sor(d, "select id from gider_kategorileri where ad = 'Tohum'"))[0].id;
    const g = (await sor(d, "insert into girdiler (ad, kategori, birim, stoklu) values ('Tohum X', 'Tohum', 'kg', true) returning id"))[0].id;
    const id = (await sor(d, 'select alim_kaydet($1::jsonb) as id', [JSON.stringify({ tarih: '2026-12-01', odeme_sekli: 'nakit',
      kalemler: [{ girdi_id: g, kategori_id: kat, miktar: 100, birim: 'kg', taban_miktar: 100, birim_fiyat: 10, tutar: 1000, mahsul: 'Genel' }] })]))[0].id;
    await sor(d, "insert into odemeler (alim_id, tarih, tutar, yontem) values ($1, '2026-12-01', 1000, 'nakit')", [id]);
    await sor(d, "select sayim_kaydet($1, '2027-02-01', 40)", [g]);
    return (await sor(d, 'select count(*)::int c from kullanim_dagitimlari')).at(0).c;
  });
  assert.ok(r >= 1);
});

test('fonksiyonlar: anon hicbirini calistiramaz; yonetici olmayan veri sizdiramaz', async () => {
  const cagrilar = [
    ['mahsul_maliyet_raporu', `select * from mahsul_maliyet_raporu(${'$1'})`],
    ['kategori_ozeti', 'select * from kategori_ozeti($1)'],
    ['personel_ozeti', 'select * from personel_ozeti($1)'],
    ['stokta_bekleyen_para', 'select stokta_bekleyen_para($1) as v'],
    ['kira_firsat_maliyeti', 'select * from kira_firsat_maliyeti($1)'],
    ['rapor_dogrudan', 'select * from rapor_dogrudan($1)'],
  ];
  for (const [ad, sql] of cagrilar) {
    const anon = await dene(null, sql, [sezonId]);
    assert.ok(anon.hata, `anon ${ad} calistirdi`);
    const baskasi = await dene(BASKASI, sql, [sezonId]);
    const bos = baskasi.hata || baskasi.satirlar.length === 0 || baskasi.satirlar.every((s) => Object.values(s).every((v) => v === 0 || v === '0' || v === null));
    assert.ok(bos, `${ad}: yonetici olmayan veri gordu`);
  }
  const yas = await dene(BASKASI, 'select * from borc_yaslandirma()');
  assert.ok(yas.hata || yas.satirlar.every((s) => Number(s.alim_sayisi) === 0 && Number(s.borc) === 0));
  const bos = await dene(null, 'select * from borc_yaslandirma()');
  assert.ok(bos.hata);
});

test('yonetici raporlari gorur', async () => {
  const r = await dene(YONETICI, 'select * from mahsul_maliyet_raporu($1)', [sezonId]);
  assert.ok(!r.hata, r.hata);
  assert.ok(r.satirlar.length > 0);
  const k = await dene(YONETICI, 'select * from kategori_ozeti($1)', [sezonId]);
  assert.ok(k.satirlar.length > 0);
});

test('service_role (yedek betigi) tablolari okuyabilir: yeni Supabase projelerinde otomatik yetki yok', async () => {
  const db = await yeniVeritabani();
  await db.exec('set role service_role');
  const r = await db.query('select count(*)::int n from sezonlar');
  await db.exec('reset role');
  assert.equal(typeof r.rows[0].n, 'number');
});
