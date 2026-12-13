import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { yeniVeritabani, kullaniciOlarak, sor } from './yardimci.mjs';

const SOFOR_AUTH = 'aaaaaaaa-0000-0000-0000-000000000001';
const YONETICI_AUTH = 'aaaaaaaa-0000-0000-0000-000000000002';
const YABANCI_AUTH = 'aaaaaaaa-0000-0000-0000-000000000003';
const IKI_AUTH = 'aaaaaaaa-0000-0000-0000-000000000004';
let db, pilot, diger, sofor, yonetici, iki;

before(async () => {
  db = await yeniVeritabani();
  [{ ciftlik_id: pilot }] = await sor(db, "select ciftlik_id from isletme.ciftlikler where kod = 'pilot'");
  [{ ciftlik_id: diger }] = await sor(db, "insert into isletme.ciftlikler (kod, ad) values ('diger', 'Diger') returning ciftlik_id");
  const k = async (ad, auth) => (await sor(db, 'insert into isletme.kisiler (ad, auth_kullanici_id) values ($1, $2) returning kisi_id', [ad, auth]))[0].kisi_id;
  sofor = await k('Hakki', SOFOR_AUTH);
  yonetici = await k('Iso', YONETICI_AUTH);
  iki = await k('Iki', IKI_AUTH);
  await k('Yabanci', YABANCI_AUTH);
  await db.query("insert into isletme.uyelikler (ciftlik_id, kisi_id, rol) values ($1, $2, 'sofor')", [pilot, sofor]);
  await db.query("insert into isletme.uyelikler (ciftlik_id, kisi_id, rol) values ($1, $2, 'yonetici')", [pilot, yonetici]);
  await db.query("insert into isletme.uyelikler (ciftlik_id, kisi_id, rol) values ($1, $2, 'yonetici')", [pilot, iki]);
  await db.query("insert into isletme.uyelikler (ciftlik_id, kisi_id, rol) values ($1, $2, 'sofor')", [diger, iki]);
});

const kapsam = (uid, c, kapi, erisim) =>
  kullaniciOlarak(db, uid, async (d) => (await sor(d, 'select isletme.izin_kapsami($1, $2, $3) as k', [c, kapi, erisim]))[0].k);

test('rol_izinleri tohumu spec tablosuyla uyumlu', async () => {
  const [{ n }] = await sor(db, 'select count(*)::int as n from isletme.rol_izinleri');
  assert.equal(n, 52);
  const var_ = async (r, kapi, e, kp) => (await sor(db, 'select 1 from isletme.rol_izinleri where rol=$1 and izin_kapisi=$2 and erisim=$3 and kapsam=$4', [r, kapi, e, kp])).length;
  assert.equal(await var_('sofor', 'konum', 'yazar', 'kendi'), 1);
  assert.equal(await var_('muhasebeci', 'hassas.sahiplik', 'okur', 'hepsi'), 1);
  assert.equal(await var_('muhasebeci', 'hassas.kadastro', 'okur', 'hepsi'), 1);
  assert.equal((await sor(db, "select 1 from isletme.rol_izinleri where rol='sofor' and izin_kapisi='hassas.para'")).length, 0);
  assert.equal((await sor(db, "select 1 from isletme.rol_izinleri where rol='sofor' and izin_kapisi='finans'")).length, 0);
});

test('izin_kapsami: sofor', async () => {
  assert.equal(await kapsam(SOFOR_AUTH, pilot, 'isler.havuz', 'okur'), 'hepsi');
  assert.equal(await kapsam(SOFOR_AUTH, pilot, 'isler.plan', 'okur'), null);
  assert.equal(await kapsam(SOFOR_AUTH, pilot, 'finans', 'okur'), null);
  assert.equal(await kapsam(SOFOR_AUTH, pilot, 'isler.ilerlet', 'okur'), 'hepsi'); // yazar okuru kapsar
  assert.equal(await kapsam(SOFOR_AUTH, pilot, 'isler.havuz', 'yazar'), null);
  assert.equal(await kapsam(SOFOR_AUTH, diger, 'isler.havuz', 'okur'), null); // baska ciftlik
});

test('izin_kapsami: pasif uye, uyeliksiz kisi, anon', async () => {
  assert.equal(await kapsam(YABANCI_AUTH, pilot, 'isler.havuz', 'okur'), null);
  await db.query("update isletme.uyelikler set aktif = false where kisi_id = $1", [sofor]);
  assert.equal(await kapsam(SOFOR_AUTH, pilot, 'isler.havuz', 'okur'), null);
  assert.equal(await kapsam(SOFOR_AUTH, pilot, 'hava', 'okur'), null);
  await db.query("update isletme.uyelikler set aktif = true where kisi_id = $1", [sofor]);
  assert.equal(await kapsam(SOFOR_AUTH, pilot, 'hava', 'okur'), 'hepsi');
});

test('ben: cagiranin kisi_id si, anon icin null', async () => {
  const b = await kullaniciOlarak(db, SOFOR_AUTH, async (d) => (await sor(d, 'select isletme.ben($1) as b', [pilot]))[0].b);
  assert.equal(b, sofor);
  const a = await kullaniciOlarak(db, null, async (d) => (await sor(d, 'select isletme.ben($1) as b', [pilot]))[0].b);
  assert.equal(a, null);
});

test('aktif_ciftlik: verilen, tek uyelik, ciftlik_sec', async () => {
  const ac = (uid, c) => kullaniciOlarak(db, uid, async (d) => (await sor(d, 'select isletme.aktif_ciftlik($1) as c', [c]))[0].c);
  assert.equal(await ac(SOFOR_AUTH, null), pilot);
  assert.equal(await ac(SOFOR_AUTH, pilot), pilot);
  assert.equal(await ac(IKI_AUTH, diger), diger);
  await assert.rejects(ac(IKI_AUTH, null), /ciftlik_sec/);
  await assert.rejects(ac(YABANCI_AUTH, null), /ciftlik_sec/);
  assert.equal(await ac(SOFOR_AUTH, diger), pilot); // uye degil: tek aktif uyelik doner
});

test('anon isletme tablolarini okuyamaz; authenticated yalniz kendi satirlarini gorur', async () => {
  for (const t of ['ciftlikler', 'kisiler', 'uyelikler', 'rol_izinleri']) {
    await assert.rejects(kullaniciOlarak(db, null, (d) => sor(d, `select * from isletme.${t}`)), /permission denied/);
  }
  const kisiler = await kullaniciOlarak(db, SOFOR_AUTH, (d) => sor(d, 'select kisi_id from isletme.kisiler'));
  assert.deepEqual(kisiler.map((r) => r.kisi_id), [sofor]);
  const uye = await kullaniciOlarak(db, SOFOR_AUTH, (d) => sor(d, 'select kisi_id from isletme.uyelikler'));
  assert.deepEqual(uye.map((r) => r.kisi_id), [sofor]);
  const izin = await kullaniciOlarak(db, SOFOR_AUTH, (d) => sor(d, 'select 1 from isletme.rol_izinleri'));
  assert.equal(izin.length, 52);
});
