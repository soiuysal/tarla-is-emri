// Goc 044: Sheet'te kalan her seyin asil tablolari. Ciftlik `sheet` iken kimse okumaz; yazma yalniz fonksiyonlarla.
import test from 'node:test';
import assert from 'node:assert/strict';
import { yeniVeritabani, kullaniciOlarak, sor } from '../yardimci.mjs';

const TABLOLAR = ['tarlalar', 'is_turleri', 'is_hizlari', 'is_emirleri', 'is_girdileri', 'kayitlar', 'islemler', 'konumlar',
  'makineler', 'servisler', 'saat_okumalari', 'bakim_planlari', 'bakim_kayitlari', 'bakim_anlatimlari', 'makine_belgeleri',
  'is_makineleri', 'ayarlar', 'sofor_bilgileri', 'cihaz_oturumlari'];
const K = (n) => 'aaaaaaaa-0000-4000-8000-00000000000' + n;
const db = await yeniVeritabani();
const [{ c: PILOT }] = await sor(db, "select ciftlik_id as c from isletme.ciftlikler where kod = 'pilot'");
const [{ c: DIGER }] = await sor(db, "insert into isletme.ciftlikler (kod, ad) values ('diger', 'Diger') returning ciftlik_id as c");
for (const [n, c, rol] of [[1, PILOT, 'yonetici'], [2, PILOT, 'sofor'], [3, DIGER, 'yonetici']]) {
  await sor(db, 'insert into isletme.kisiler (kisi_id, auth_kullanici_id, ad) values ($1, $1, $2)', [K(n), 'Kisi ' + n]);
  await sor(db, 'insert into isletme.uyelikler (ciftlik_id, kisi_id, rol) values ($1, $2, $3)', [c, K(n), rol]);
}

test('ciftlikler: kayit yeri varsayilan sheet, baska deger olmaz', async () => {
  assert.deepEqual(await sor(db, 'select distinct kayit_yeri as y from isletme.ciftlikler'), [{ y: 'sheet' }]);
  await assert.rejects(sor(db, "update isletme.ciftlikler set kayit_yeri = 'gecis'"), /check/);
});

test('her tablo: RLS acik, oturum yazamaz, anon hic goremez', async () => {
  for (const t of TABLOLAR) {
    const [r] = await sor(db, `select c.relrowsecurity as rls,
        has_table_privilege('anon', c.oid, 'select') or has_any_column_privilege('anon', c.oid, 'select') as anon,
        has_table_privilege('authenticated', c.oid, 'insert, update, delete, truncate') as yaz
      from pg_class c where c.oid = to_regclass($1)`, ['isletme.' + t]);
    assert.deepEqual(r, { rls: true, anon: false, yaz: false }, t);
  }
});

test('hassas sutun ve tablolar hicbir oturuma acik degil', async () => {
  const kapali = [['tarlalar', 'ic_not'], ['makineler', 'ic_not'], ['makineler', 'seri_no'], ['makineler', 'foto'],
    ['makineler', 'ruhsat_dosya_id'], ['konumlar', 'kisi_id']];
  for (const [t, s] of kapali) {
    const [r] = await sor(db, "select has_column_privilege('authenticated', $1, $2, 'select') as v", ['isletme.' + t, s]);
    assert.equal(r.v, false, t + '.' + s);
  }
  for (const t of ['sofor_bilgileri', 'cihaz_oturumlari', 'kayitlar', 'islemler', 'bakim_kayitlari', 'saat_okumalari',
    'bakim_planlari', 'bakim_anlatimlari', 'makine_belgeleri', 'is_hizlari']) {
    const [r] = await sor(db, "select has_any_column_privilege('authenticated', $1, 'select') as v", ['isletme.' + t]);
    assert.equal(r.v, false, t);
  }
});

test('satirlar ciftlige ve role gore ayrilir', async () => {
  await db.exec(`insert into isletme.tarlalar (ciftlik_id, tarla_id, sira, ad) values ('${PILOT}', 'T001', 0, 'Dere'), ('${DIGER}', 'T001', 0, 'Dere');
    insert into isletme.servisler (ciftlik_id, servis_id, sira, ad, telefon) values ('${PILOT}', 'S001', 0, 'Usta', '0500');
    insert into isletme.ayarlar (ciftlik_id, anahtar, deger) values ('${PILOT}', 'yenileme_saniye', '20'), ('${PILOT}', 'yonetici_eposta', 'x@y.test')`);
  const say = (n, t) => kullaniciOlarak(db, K(n), async (d) => (await sor(d, `select count(*)::int as n from isletme.${t}`))[0].n);
  assert.deepEqual([await say(1, 'tarlalar'), await say(2, 'tarlalar'), await say(3, 'tarlalar')], [1, 1, 1]);
  assert.deepEqual([await say(1, 'servisler'), await say(2, 'servisler'), await say(3, 'servisler')], [1, 0, 0]);
  assert.deepEqual([await say(1, 'ayarlar'), await say(2, 'ayarlar'), await say(3, 'ayarlar')], [2, 1, 0]);
});

test('tarla adi ciftlik icinde buyuk/kucuk harf farkiyla da tekrarlanamaz', async () => {
  await assert.rejects(sor(db, "insert into isletme.tarlalar (ciftlik_id, tarla_id, sira, ad) values ($1, 'T002', 1, 'DERE')", [PILOT]), /unique|duplicate/);
  assert.deepEqual(await sor(db, "select isletme.ad_anahtari('  IŞIK  İğde ') as a"), [{ a: 'ışık iğde' }]);
});

test('yazma, kapi numarasini cumle basina bir kez arttirir; diger ciftlik degismez', async () => {
  const no = async () => Object.fromEntries((await sor(db, 'select kapi, no::int as no from isletme.degisiklikler where ciftlik_id = $1', [PILOT])).map((r) => [r.kapi, r.no]));
  const once = await no();
  await sor(db, `insert into isletme.is_turleri (ciftlik_id, is_turu, sira) values ($1, 'A', 0), ($1, 'B', 1), ($1, 'C', 2)`, [PILOT]);
  const sonra = await no();
  assert.equal(sonra.isler, (once.isler ?? 0) + 1);
  assert.equal(sonra.tarlalar, once.tarlalar);
  await sor(db, "delete from isletme.is_turleri where ciftlik_id = $1 and is_turu = 'C'", [PILOT]);
  await sor(db, "update isletme.is_turleri set kisaltma = 'BB' where ciftlik_id = $1 and is_turu = 'B'", [PILOT]);
  assert.equal((await no()).isler, sonra.isler + 2);
  await sor(db, "insert into isletme.is_emirleri (ciftlik_id, is_id, sira, durum) values ($1, 'IE-0001', 0, 'Yapılacak')", [PILOT]);
  const is = await no();
  assert.ok(is.isler > sonra.isler && is.makineler >= 1, 'is, makine hesaplarini da etkiler');
  assert.deepEqual(await sor(db, "select count(*)::int as n from isletme.degisiklikler where ciftlik_id = $1 and kapi = 'isler'", [DIGER]), [{ n: 0 }]);
});

test('yedek okumasi kod ozetini vermez; cihaz ve islem tablolarini hic okumaz', async () => {
  await sor(db, "insert into isletme.sofor_bilgileri (ciftlik_id, kisi_id, kod_tuz, kod_ozet) values ($1, $2, 'gizlituz', 'gizliozet')", [PILOT, K(2)]);
  const oku = async (t) => (await sor(db, 'select api.yedek_oku($1) as y', [t]))[0].y;
  const y = await oku('sofor_bilgileri');
  assert.equal(y.satirlar.length, 1);
  assert.ok(!JSON.stringify(y).includes('gizli'));
  for (const t of ['cihaz_oturumlari', 'islemler']) assert.deepEqual(await oku(t), { ok: false, hata: 'bilinmeyen_tablo' }, t);
});
