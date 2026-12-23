import { test } from 'node:test';
import assert from 'node:assert/strict';
import { yeniVeritabani, goclerUygula, kullaniciOlarak, sor, tabloKurallariniDogrula } from '../yardimci.mjs';

const YONETICI = '11111111-1111-1111-1111-111111111111';
const YABANCI = '22222222-2222-2222-2222-222222222222';
const PAY_ASIMI = /paylarının toplamı 1/;

const gunAyarla = (db, gun) => db.exec(`create or replace function bugun() returns date language sql stable as $$ select '${gun}'::date $$`);

async function ortam({ sonGoc } = {}) {
  const db = await yeniVeritabani({ sonGoc });
  await gunAyarla(db, '2026-12-23');
  await db.exec(`insert into yoneticiler (kullanici_id, eposta) values ('${YONETICI}', 'iso@example.com')`);
  const o = { db };
  o.sezon = (await sor(db, "select sezon_garanti('2026-12-23') id"))[0].id;
  o.kisi = async (ad) => (await sor(db, "insert into muhataplar (ad, tur) values ($1, 'mal_sahibi') returning id", [ad]))[0].id;
  o.tarla = async (kod, alan, tur = 'icar') => (await sor(db, 'insert into tarlalar (tarla_id, ad, mahsul, alan_da, yonetim_turu) values ($1, $1, $2, $3, $4) returning id', [kod, 'Buğday', alan, tur]))[0].id;
  o.ac = async (kisi, tarlalar, { tutar = null, tur = 'kira', sezon = o.sezon } = {}) => (await sor(db,
    'select kira_sozlesmesi_ac($1, $2, $3, $4, null, null, null, $5) id',
    [sezon, kisi, tur, tutar, JSON.stringify(tarlalar.map(([t, h = 1]) => ({ tarla_id: t, hisse_orani: h })))]))[0].id;
  o.ode = (kira, tutar = 100) => db.query("insert into kira_odemeleri (kira_id, tarih, tutar, yontem) values ($1, '2026-12-01', $2, 'nakit')", [kira, tutar]);
  o.ekle = async (t, k, h = 1) => (await sor(db, 'select tarla_alici_ekle($1, $2, $3) s', [t, k, h]))[0].s;
  o.degistir = async (t, e, y, h = 1) => (await sor(db, 'select tarla_alici_degistir($1, $2, $3, $4) s', [t, e, y, h]))[0].s;
  o.cikar = async (t, k) => (await sor(db, 'select tarla_alici_cikar($1, $2) s', [t, k]))[0].s;
  o.kiraCikar = async (k, t) => (await sor(db, 'select kira_tarla_cikar($1, $2) s', [k, t]))[0].s;
  o.kiraEkle = (k, t, h = 1) => db.query('select kira_tarla_ekle($1, $2, $3)', [k, t, h]);
  // Sezonun etkin satirlari: [kisi, tarla, pay, alan]
  o.satirlar = async (sezon = o.sezon) => (await sor(db, `select s.muhatap_id m, kt.tarla_id t, kt.hisse_orani::float h, kt.kira_alani_da::float a
    from kira_tarlalari kt join kira_sozlesmeleri s on s.id = kt.kira_id where not s.iptal and s.sezon_id = $1 order by 1, 2`, [sezon])).map((r) => [r.m, r.t, r.h, r.a]);
  o.kayit = async () => (await sor(db, 'select muhatap_id m, tarla_id t, hisse_orani::float h from tarla_kira_alicilari where aktif order by 1, 2')).map((r) => [r.m, r.t, r.h]);
  o.sozlesmeler = (sezon = o.sezon) => sor(db, 'select id, muhatap_id m, tur, anlasilan_tutar::float t from kira_sozlesmeleri where not iptal and sezon_id = $1 order by id', [sezon]);
  o.yeniSezon = async () => { await gunAyarla(db, '2027-09-02'); return (await sor(db, "select sezon_garanti('2027-09-02') id"))[0].id; };
  return o;
}

test('kart: kisi eklenince sozlesme acilir; ikinci tarla ayni sozlesmeye girer', async () => {
  const o = await ortam();
  const a = await o.kisi('A'), t1 = await o.tarla('T1', 20), t2 = await o.tarla('T2', 18.2, 'musterek');
  assert.equal(await o.ekle(t1, a), 'simdi');
  assert.equal(await o.ekle(t2, a, 0.25), 'simdi');
  assert.deepEqual(await o.satirlar(), [[a, t1, 1, 20], [a, t2, 0.25, 4.55]]);
  assert.equal((await o.sozlesmeler()).length, 1);
  await assert.rejects(o.ekle(t1, a), /zaten/);
});

test('kart: iki kisi ayni tarlada; paylar 1i gecemez', async () => {
  const o = await ortam();
  const a = await o.kisi('A'), b = await o.kisi('B'), c = await o.kisi('C'), t = await o.tarla('T1', 20, 'musterek');
  await o.ekle(t, a, 0.25); await o.ekle(t, b, 0.25);
  assert.deepEqual(await o.satirlar(), [[a, t, 0.25, 5], [b, t, 0.25, 5]]);
  await assert.rejects(o.ekle(t, c, 0.6), PAY_ASIMI);
  await assert.rejects(o.degistir(t, a, a, 0.8), PAY_ASIMI);
  assert.equal((await o.kayit()).length, 2);
});

test('uc kisi 1/3: yuvarlama reddettirmez', async () => {
  const o = await ortam();
  const t = await o.tarla('T1', 27, 'musterek');
  for (const ad of ['A', 'B', 'C']) await o.ekle(t, await o.kisi(ad), 0.3333);
  assert.deepEqual((await o.satirlar()).map((s) => s[3]), [9, 9, 9]);
});

test('kart: odemesiz kisi degisimi hemen; tek tarlali sozlesme tutarini korur', async () => {
  const o = await ortam();
  const a = await o.kisi('A'), b = await o.kisi('B'), t = await o.tarla('T1', 20);
  const k = await o.ac(a, [[t]], { tutar: 5000 });
  assert.equal(await o.degistir(t, a, b), 'simdi');
  assert.deepEqual(await o.sozlesmeler(), [{ id: k, m: b, tur: 'kira', t: 5000 }]);
  assert.deepEqual(await o.kayit(), [[b, t, 1]]);
});

test('kart: cok tarlali sozlesmede yalniz o tarla yeni kisiye gecer, tutarlar degismez', async () => {
  const o = await ortam();
  const a = await o.kisi('A'), b = await o.kisi('B'), t1 = await o.tarla('T1', 20), t2 = await o.tarla('T2', 30), t3 = await o.tarla('T3', 5);
  const ka = await o.ac(a, [[t1], [t2]], { tutar: 5000 }), kb = await o.ac(b, [[t3]], { tutar: 700 });
  assert.equal(await o.degistir(t1, a, b), 'simdi');
  assert.deepEqual(await o.satirlar(), [[a, t2, 1, 30], [b, t1, 1, 20], [b, t3, 1, 5]]);
  assert.deepEqual((await o.sozlesmeler()).map((s) => [s.id, s.t]), [[ka, 5000], [kb, 700]]);
});

test('kart: odeme varsa bu sezon eskide kalir, yeni sezon yeni kisiyle acilir', async () => {
  const o = await ortam();
  const a = await o.kisi('A'), b = await o.kisi('B'), t = await o.tarla('T1', 20);
  const k = await o.ac(a, [[t]], { tutar: 5000 }); await o.ode(k);
  assert.equal(await o.degistir(t, a, b), 'yeni_sezon');
  assert.deepEqual(await o.satirlar(), [[a, t, 1, 20]]);
  assert.deepEqual(await o.kayit(), [[b, t, 1]]);
  const s2 = await o.yeniSezon();
  assert.deepEqual(await o.satirlar(s2), [[b, t, 1, 20]]);
  assert.equal((await o.sozlesmeler(s2))[0].t, null);
  assert.deepEqual(await o.satirlar(), [[a, t, 1, 20]]);
});

test('kart: odemeli kisi degisip geri donerse ikinci satir acilmaz', async () => {
  const o = await ortam();
  const a = await o.kisi('A'), b = await o.kisi('B'), t = await o.tarla('T1', 20);
  await o.ode(await o.ac(a, [[t]], { tutar: 5000 }));
  await o.degistir(t, a, b);
  assert.equal(await o.degistir(t, b, a), 'simdi');
  assert.deepEqual(await o.satirlar(), [[a, t, 1, 20]]);
  assert.equal((await o.sozlesmeler()).length, 1);
});

test('kart: ortak tarlada yalniz odemesiz kisi degisir', async () => {
  const o = await ortam();
  const a = await o.kisi('A'), b = await o.kisi('B'), c = await o.kisi('C'), d = await o.kisi('D'), t = await o.tarla('T1', 20, 'musterek');
  await o.ode(await o.ac(a, [[t, 0.5]], { tutar: 5000 })); await o.ac(b, [[t, 0.5]]);
  assert.equal(await o.degistir(t, b, c, 0.5), 'simdi');
  assert.equal(await o.degistir(t, a, d, 0.5), 'yeni_sezon');
  assert.deepEqual(await o.satirlar(), [[a, t, 0.5, 10], [c, t, 0.5, 10]]);
  assert.deepEqual(await o.kayit(), [[c, t, 0.5], [d, t, 0.5]]);
});

test('kart: baska tarlada odemesi olan kisi eklenince tarla hemen girer', async () => {
  const o = await ortam();
  const a = await o.kisi('A'), t1 = await o.tarla('T1', 20), t2 = await o.tarla('T2', 10);
  await o.ode(await o.ac(a, [[t1]], { tutar: 5000 }));
  assert.equal(await o.ekle(t2, a), 'simdi');
  assert.equal((await o.satirlar()).length, 2);
});

test('kart: tarladan cikar; bos kalan odemesiz sozlesme iptal, odemeli olan sezon sonuna kadar kalir', async () => {
  const o = await ortam();
  const a = await o.kisi('A'), b = await o.kisi('B'), t1 = await o.tarla('T1', 20), t2 = await o.tarla('T2', 10);
  await o.ac(a, [[t1]]); await o.ode(await o.ac(b, [[t2]], { tutar: 900 }));
  assert.equal(await o.cikar(t1, a), 'simdi');
  assert.equal(await o.cikar(t2, b), 'yeni_sezon');
  assert.deepEqual(await o.satirlar(), [[b, t2, 1, 10]]);
  assert.deepEqual(await o.kayit(), []);
  assert.deepEqual(await o.satirlar(await o.yeniSezon()), []);
});

test('yonetim sekli kendi yeri ya da bos olunca kisiler cikar', async () => {
  const o = await ortam();
  const a = await o.kisi('A'), t1 = await o.tarla('T1', 20), t2 = await o.tarla('T2', 10);
  await o.ac(a, [[t1], [t2]]);
  await o.db.query("update tarlalar set yonetim_turu = 'kendi_yeri' where id = $1", [t1]);
  assert.deepEqual(await o.satirlar(), [[a, t2, 1, 10]]);
  await o.db.query('update tarlalar set yonetim_turu = null where id = $1', [t2]);
  assert.deepEqual([await o.satirlar(), await o.kayit()], [[], []]);
  await assert.rejects(o.ekle(t1, a), /Yönetim şekli/);
});

test('icar ile musterek arasi gecis kisilere dokunmaz', async () => {
  const o = await ortam();
  const a = await o.kisi('A'), t = await o.tarla('T1', 20);
  await o.ac(a, [[t]]);
  await o.db.query("update tarlalar set yonetim_turu = 'musterek' where id = $1", [t]);
  assert.deepEqual(await o.satirlar(), [[a, t, 1, 20]]);
});

test('Kira sekmesi: tarla ekle ve cikar karttaki kaydi da degistirir; odemeli sozlesmede de olur', async () => {
  const o = await ortam();
  const a = await o.kisi('A'), t1 = await o.tarla('T1', 20), t2 = await o.tarla('T2', 10), t3 = await o.tarla('T3', 10, 'kendi_yeri');
  const k = await o.ac(a, [[t1]], { tutar: 5000 }); await o.ode(k);
  await o.kiraEkle(k, t2, 0.5);
  assert.deepEqual(await o.kayit(), [[a, t1, 1], [a, t2, 0.5]]);
  assert.equal(await o.kiraCikar(k, t1), 'cikti');
  assert.deepEqual([await o.satirlar(), await o.kayit()], [[[a, t2, 0.5, 5]], [[a, t2, 0.5]]]);
  await assert.rejects(o.kiraCikar(k, t2), /son tarla/);
  await assert.rejects(o.kiraEkle(k, t3), /Yönetim şekli/);
  await assert.rejects(o.kiraEkle(k, t2), /zaten/);
  assert.equal((await o.sozlesmeler())[0].t, 5000);
});

test('Kira sekmesi: odemesiz sozlesmenin son tarlasi cikinca sozlesme iptal', async () => {
  const o = await ortam();
  const a = await o.kisi('A'), t = await o.tarla('T1', 20), k = await o.ac(a, [[t]]);
  assert.equal(await o.kiraCikar(k, t), 'iptal');
  assert.deepEqual([await o.sozlesmeler(), await o.kayit()], [[], []]);
});

test('sozlesme iptali ve tur degisikligi kayda yansir; sonraki kart islemi geri getirmez', async () => {
  const o = await ortam();
  const a = await o.kisi('A'), b = await o.kisi('B'), c = await o.kisi('C'), t = await o.tarla('T1', 20, 'musterek');
  const ka = await o.ac(a, [[t, 0.25]]), kb = await o.ac(b, [[t, 0.25]], { tutar: 400 });
  await o.db.query('update kira_sozlesmeleri set iptal = true where id = $1', [ka]);
  await o.db.query("update kira_sozlesmeleri set tur = 'muvafakatname' where id = $1", [kb]);
  await o.ekle(t, c, 0.25);
  assert.deepEqual(await o.satirlar(), [[b, t, 0.25, 5], [c, t, 0.25, 5]]);
  assert.deepEqual((await o.sozlesmeler()).map((s) => [s.id === kb, s.tur, s.t]), [[true, 'muvafakatname', 400], [false, 'kira', null]]);
});

test('yeni sozlesme ya hep ya hic', async () => {
  const o = await ortam();
  const a = await o.kisi('A'), t1 = await o.tarla('T1', 20), t2 = await o.tarla('T2', 10, 'kendi_yeri');
  await assert.rejects(o.ac(a, [[t1], [t2]]), /Yönetim şekli/);
  await assert.rejects(o.ac(a, []), /En az bir tarla/);
  assert.deepEqual([await o.sozlesmeler(), await o.kayit()], [[], []]);
});

test('alan degisince payli satir da uyar, ozel alan ve gecmis sezon kalir', async () => {
  const o = await ortam();
  const a = await o.kisi('A'), b = await o.kisi('B'), c = await o.kisi('C'), t = await o.tarla('T1', 20), t2 = await o.tarla('T2', 8, 'musterek');
  await o.ac(a, [[t]]); await o.ac(b, [[t2, 0.25]]); const kc = await o.ac(c, [[t2, 0.4]]);
  await o.db.query('update kira_tarlalari set hisse_orani = 1, kira_alani_da = 3, ozel_alan = true where kira_id = $1', [kc]);
  await o.db.query('update tarlalar set alan_da = alan_da + 4');
  assert.deepEqual((await o.satirlar()).map((s) => s[3]), [24, 3, 3]);
  await o.yeniSezon();
  await o.db.query('update tarlalar set alan_da = 50 where id = $1', [t]);
  assert.equal((await o.satirlar())[0][3], 24);
});

test('gecmis sezon kapali: tarla, kisi, iptal ve dogrudan yazma reddedilir; odeme ve tutar serbest', async () => {
  const o = await ortam();
  const a = await o.kisi('A'), b = await o.kisi('B'), t = await o.tarla('T1', 20), t2 = await o.tarla('T2', 10);
  const k = await o.ac(a, [[t]], { tutar: 1000 });
  const s2 = await o.yeniSezon();
  for (const [sql, p] of [['select kira_tarla_ekle($1, $2, 1)', [k, t2]], ['select kira_tarla_cikar($1, $2)', [k, t]],
    ['update kira_tarlalari set kira_alani_da = 1 where kira_id = $1', [k]], ['delete from kira_tarlalari where kira_id = $1', [k]],
    ['update kira_sozlesmeleri set iptal = true where id = $1', [k]], ['update kira_sozlesmeleri set muhatap_id = $2 where id = $1', [k, b]]]) {
    await assert.rejects(o.db.query(sql, p), /[Bb]iten sezon/, sql);
  }
  await o.ode(k, 500);
  await o.db.query('update kira_sozlesmeleri set anlasilan_tutar = 2000 where id = $1', [k]);
  await o.degistir(t, a, b);
  assert.deepEqual(await o.satirlar(), [[a, t, 1, 20]]);
  assert.deepEqual(await o.satirlar(s2), [[b, t, 1, 20]]);
  assert.ok(await o.ac(b, [[t2]])); // unutulan sozlesme gecmis sezona girilebilir, karttaki kaydi degistirmez
  assert.deepEqual(await o.kayit(), [[b, t, 1]]);
});

test('yeni sezon bir kez acilir; pasif ve kendi yeri atlanir; iptal edilen geri gelmez', async () => {
  const o = await ortam();
  const a = await o.kisi('A'), t1 = await o.tarla('T1', 20), t2 = await o.tarla('T2', 10), t3 = await o.tarla('T3', 5);
  await o.ac(a, [[t1], [t2, 0.5], [t3]], { tutar: 900 });
  await o.db.query('update tarlalar set aktif = false where id = $1', [t3]);
  const s2 = await o.yeniSezon();
  assert.deepEqual(await o.satirlar(s2), [[a, t1, 1, 20], [a, t2, 0.5, 5]]);
  const [k] = await o.sozlesmeler(s2);
  assert.equal(k.t, null);
  const [z] = await sor(o.db, 'select baslangic::text b, bitis::text s from kira_sozlesmeleri where id = $1', [k.id]);
  assert.deepEqual(z, { b: '2027-09-01', s: '2028-08-31' });
  await o.db.query('update kira_sozlesmeleri set iptal = true where id = $1', [k.id]);
  await o.yeniSezon();
  assert.deepEqual(await o.sozlesmeler(s2), []);
});

test('ileri tarihli kayit yeni sezonu erken acmaz', async () => {
  const o = await ortam();
  const a = await o.kisi('A'), t = await o.tarla('T1', 20);
  await o.ac(a, [[t]]);
  const [{ id }] = await sor(o.db, "select sezon_garanti('2027-10-01') id");
  assert.deepEqual(await o.satirlar(id), []);
  assert.equal(await o.yeniSezon(), id);
  assert.deepEqual(await o.satirlar(id), [[a, t, 1, 20]]);
});

test('goc: mevcut sozlesmeler kayda doner, ozel alan isaretlenir, eskimis payli alan duzelir, bu sezon yeniden acilmaz', async () => {
  const o = await ortam({ sonGoc: '038' });
  const a = await o.kisi('A'), b = await o.kisi('B'), t1 = await o.tarla('T1', 17.7, 'musterek'), t2 = await o.tarla('T2', 8);
  for (const [m, t, h, alan] of [[a, t1, 0.25, 4.55], [b, t2, 1, 3]]) {
    const [k] = await sor(o.db, 'insert into kira_sozlesmeleri (muhatap_id, sezon_id) values ($1, $2) returning id', [m, o.sezon]);
    await o.db.query('insert into kira_tarlalari (kira_id, tarla_id, kira_alani_da, hisse_orani) values ($1, $2, $3, $4)', [k.id, t, alan, h]);
  }
  const once = [[a, t1, 0.25, 4.43], [b, t2, 1, 3]];
  await goclerUygula(o.db, { ilkGoc: '039' });
  await sor(o.db, "select sezon_garanti('2026-12-23')");
  assert.deepEqual(await o.satirlar(), once);
  assert.deepEqual(await sor(o.db, 'select tarla_id t, hisse_orani::float h, ozel_alan_da::float o from tarla_kira_alicilari order by 1'), [{ t: t1, h: 0.25, o: null }, { t: t2, h: 1, o: 3 }]);
  assert.deepEqual(await o.satirlar(await o.yeniSezon()), once);
  // Ozel alan payi alana gore sayilir: 3/8 dolu, yarisi daha eklenebilir.
  const c = await o.kisi('C');
  assert.equal(await o.ekle(t2, c, 0.5), 'simdi');
  await assert.rejects(o.ekle(t2, await o.kisi('D'), 0.5), PAY_ASIMI);
});

test('erisim: yonetici kullanir, yabanci ve anon goremez, yazamaz', async () => {
  const o = await ortam();
  await tabloKurallariniDogrula(o.db, 'tarla_kira_alicilari', 'finans.kira');
  const a = await o.kisi('A'), t = await o.tarla('T1', 20), t2 = await o.tarla('T2', 20);
  await kullaniciOlarak(o.db, YONETICI, async () => {
    assert.equal(await o.ekle(t, a), 'simdi');
    assert.equal(await o.cikar(t, a), 'simdi');
    const k = await o.ac(a, [[t], [t2]]);
    assert.equal(await o.kiraCikar(k, t2), 'cikti');
  });
  await kullaniciOlarak(o.db, YABANCI, async () => {
    assert.deepEqual(await o.kayit(), []);
    await assert.rejects(o.ekle(t2, a));
  });
  await kullaniciOlarak(o.db, null, async () => {
    await assert.rejects(o.kayit(), /permission denied/);
    await assert.rejects(o.ekle(t2, a), /permission denied/);
  });
  assert.deepEqual(await o.kayit(), [[a, t, 1]]);
});
