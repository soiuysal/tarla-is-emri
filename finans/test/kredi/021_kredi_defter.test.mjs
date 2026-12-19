import { test } from 'node:test';
import assert from 'node:assert/strict';
import { yeniVeritabani, kullaniciOlarak, sor, tabloKurallariniDogrula } from '../yardimci.mjs';
import { krediMaliyeti } from '../../../web/js/finans/kredi-hesap.js';

const YONETICI = '11111111-1111-1111-1111-111111111111';
const BASKASI = '22222222-2222-2222-2222-222222222222';
const ISLEM = '33333333-3333-3333-3333-333333333333';

async function hazirla() {
  const db = await yeniVeritabani();
  await db.exec(`insert into yoneticiler (kullanici_id, eposta) values ('${YONETICI}', 'iso@example.com')`);
  return db;
}
const krediEkle = async (db, banka = 'Banka D', ekstra = {}) => {
  const k = { tutar: 100000, faiz: 20, kullanim: '2026-12-01', vade: '2027-06-01', masraf: 0, ...ekstra };
  const [r] = await sor(db,
    `insert into krediler (banka, tutar, faiz_yillik_yuzde, kullanim_tarihi, vade_tarihi, masraf_tutari)
     values ($1, $2, $3, $4, $5, $6) returning id`, [banka, k.tutar, k.faiz, k.kullanim, k.vade, k.masraf]);
  return r.id;
};

test('kredi bankayi kisi olarak baglar', async () => {
  const db = await hazirla();
  const a = await krediEkle(db, 'Banka D');
  const b = await krediEkle(db, ' banka d ');
  const [r] = await sor(db, `select a.muhatap_id as ma, b.muhatap_id as mb from krediler a, krediler b where a.id = $1 and b.id = $2`, [a, b]);
  assert.ok(r.ma);
  assert.equal(r.ma, r.mb);
  const kisi = await sor(db, 'select tur, ad from muhataplar where id = $1', [r.ma]);
  assert.deepEqual(kisi, [{ tur: 'kurum', ad: 'Banka D' }]);
  assert.equal((await sor(db, "select count(*)::int as n from muhataplar where tur = 'kurum'"))[0].n, 1);
});

test('kredi_borcu kredi-hesap.js ile ayni', async () => {
  const db = await hazirla();
  const id = await krediEkle(db);
  const [r] = await sor(db, 'select kredi_borcu($1)::text as b', [id]);
  assert.equal(r.b, '109972.60');
  const js = krediMaliyeti({ tutar: 100000, faiz_yillik_yuzde: 20, kullanim_tarihi: '2026-12-01', vade_tarihi: '2027-06-01', masraf_tutari: 0 });
  assert.equal(js.faiz, 9972.6);
  const vadesiz = await krediEkle(db, 'Banka D', { vade: null });
  const [v] = await sor(db, 'select kredi_borcu($1)::text as b', [vadesiz]);
  assert.equal(v.b, '100000.00');
});

test('fazla odeme ve erken tarih reddedilir', async () => {
  const db = await hazirla();
  const id = await krediEkle(db);
  await assert.rejects(sor(db, "select kredi_odemesi_ekle($1, '2027-01-01', 109972.61, 'havale', null, null)", [id]),
    /Ödeme, kalan kredi borcunu aşıyor\./);
  await assert.rejects(sor(db, "select kredi_odemesi_ekle($1, '2026-11-30', 100, 'havale', null, null)", [id]),
    /Ödeme tarihi kredinin kullanım tarihinden önce olamaz\./);
  await sor(db, "select kredi_odemesi_ekle($1, '2027-01-01', 109972.60, 'havale', null, null)", [id]);
  await assert.rejects(sor(db, "select kredi_odemesi_ekle($1, '2027-01-02', 0.01, 'nakit', null, null)", [id]),
    /Ödeme, kalan kredi borcunu aşıyor\./);
});

const SIRA = (a, b) => `${a.kaynak}${a.durum}`.localeCompare(`${b.kaynak}${b.durum}${b.ne}`) || a.ne.localeCompare(b.ne);

test('kredi_defteri satirlari', async () => {
  const db = await hazirla();
  const [sezon] = await sor(db, "select sezon_garanti('2026-12-01') as id");
  const id = await krediEkle(db, 'Banka D', { masraf: 500 });
  const [{ oid }] = await sor(db, "select kredi_odemesi_ekle($1, '2027-01-15', 20000, 'havale', 'not', $2) as oid", [id, ISLEM]);
  const satirlar = (await sor(db, `select * from kredi_defteri`)).sort(SIRA);
  assert.equal(satirlar.length, 4);
  const [pilot] = await sor(db, "select ciftlik_id from isletme.ciftlikler where kod = 'pilot'");
  const [muh] = await sor(db, 'select muhatap_id from krediler where id = $1', [id]);
  for (const s of satirlar) {
    assert.equal(s.ciftlik_id, pilot.ciftlik_id);
    assert.equal(s.birim, 'TL');
    assert.equal(String(s.tl_karsilik), String(s.miktar));
    assert.equal(s.muhatap_id, muh.muhatap_id);
    assert.equal(s.tarla_id, null);
    assert.equal(s.sezon_id, sezon.id);
  }
  const ne = (n) => satirlar.find((s) => s.kaynak === 'kredi' && s.ne === n);
  const vade = ne('kredi');
  assert.deepEqual([vade.kaynak, vade.durum, vade.yon, Number(vade.miktar), vade.yukumluluk, vade.kaynak_id],
    ['kredi', 'beklenen', 'cikis', 109972.6, `kredi:${id}`, id]);
  assert.equal(new Date(vade.tarih).toISOString().slice(0, 10), '2027-06-01');
  const kul = ne('kredi_kullanimi');
  assert.deepEqual([kul.kaynak, kul.durum, kul.yon, Number(kul.miktar), kul.yukumluluk], ['kredi', 'gerceklesen', 'giris', 100000, null]);
  assert.equal(new Date(kul.tarih).toISOString().slice(0, 10), '2026-12-01');
  const mas = ne('kredi_masrafi');
  assert.deepEqual([mas.kaynak, mas.durum, mas.yon, Number(mas.miktar), mas.yukumluluk], ['kredi', 'gerceklesen', 'cikis', 500, null]);
  const od = satirlar.find((s) => s.kaynak === 'kredi_odeme');
  assert.deepEqual([od.durum, od.yon, Number(od.miktar), od.yontem, od.islem_no, od.kaynak_id, od.yukumluluk],
    ['gerceklesen', 'cikis', 20000, 'havale', ISLEM, oid, `kredi:${id}`]);
  assert.equal(Object.keys(satirlar[0]).length, 18);
});

test('iptal kredi ve odeme defterde yok', async () => {
  const db = await hazirla();
  const id = await krediEkle(db, 'Banka D', { masraf: 500 });
  await sor(db, "select kredi_odemesi_ekle($1, '2027-01-15', 20000, 'havale', null, $2)", [id, ISLEM]);
  const [r] = await sor(db, 'select kredi_islem_iptal($1) as n', [ISLEM]);
  assert.equal(r.n, 1);
  assert.equal((await sor(db, "select 1 from kredi_defteri where kaynak = 'kredi_odeme'")).length, 0);
  assert.equal((await sor(db, 'select count(*)::int as n from kredi_defteri'))[0].n, 3);
  await db.exec('update krediler set iptal = true');
  assert.equal((await sor(db, 'select count(*)::int as n from kredi_defteri'))[0].n, 0);
});

test('kredi_odemeleri tablo kurallari', async () => {
  const db = await hazirla();
  await tabloKurallariniDogrula(db, 'kredi_odemeleri', 'finans.kredi');
  const id = await krediEkle(db);
  await sor(db, "select kredi_odemesi_ekle($1, '2027-01-15', 100, 'nakit', null, null)", [id]);
  const yon = await kullaniciOlarak(db, YONETICI, (d) => sor(d, 'select * from kredi_odemeleri'));
  assert.equal(yon.length, 1);
  const bas = await kullaniciOlarak(db, BASKASI, async (d) => {
    try { return await sor(d, 'select * from kredi_odemeleri'); } catch { return []; }
  });
  assert.equal(bas.length, 0);
});
