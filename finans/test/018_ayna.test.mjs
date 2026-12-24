import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { yeniVeritabani, kullaniciOlarak, sor } from './yardimci.mjs';

const OTH_AUTH = 'bbbbbbbb-0000-0000-0000-000000000001';
const SOFOR_AUTH = 'bbbbbbbb-0000-0000-0000-000000000002';
const YONETICI_AUTH = 'bbbbbbbb-0000-0000-0000-000000000003';
const S1 = 'cccccccc-0000-0000-0000-000000000001';
const S2 = 'cccccccc-0000-0000-0000-000000000002';
let db, pilot;

before(async () => {
  db = await yeniVeritabani();
  [{ ciftlik_id: pilot }] = await sor(db, "select ciftlik_id from isletme.ciftlikler where kod = 'pilot'");
});

// Servis rolu (service_role) olarak calistir; hata olsa da rol geri alinir.
async function servis(fn) {
  await db.exec('set role service_role');
  try { return await fn(db); } finally { await db.exec('reset role'); }
}
const yaz = (sekme, satirlar) =>
  servis(async (d) => (await sor(d, 'select api.ayna_yaz($1, $2, $3::jsonb) as r', ['pilot', sekme, JSON.stringify(satirlar)]))[0].r);
const satir = (a, ek = {}) => ({ anahtar: a, veri: { tarla_id: a, ad: 'T' + a, sira: 0, ...ek } });
const no = async (kapi) => (await sor(db, 'select no from isletme.degisiklikler where ciftlik_id = $1 and kapi = $2', [pilot, kapi]))[0]?.no ?? null;

test('ayna_yaz tam degistirme', async () => {
  let r = await yaz('Tarlalar', [satir('1'), satir('2'), satir('3')]);
  assert.deepEqual(r, { ok: true, satir_sayisi: 3, degisti: true });
  r = await yaz('Tarlalar', [satir('1'), satir('2')]);
  assert.equal(r.degisti, true);
  assert.equal((await sor(db, 'select count(*)::int as n from isletme.ayna_tarlalar'))[0].n, 2);
  const n1 = await no('tarlalar');
  r = await yaz('Tarlalar', [satir('1'), satir('2')]);
  assert.deepEqual(r, { ok: true, satir_sayisi: 2, degisti: false });
  assert.equal(await no('tarlalar'), n1);
  const [d] = await sor(db, "select satir_sayisi, kirli, son_itme is not null as itme from isletme.ayna_durumu where sekme = 'Tarlalar'");
  assert.deepEqual(d, { satir_sayisi: 2, kirli: false, itme: true });
  r = await yaz('Tarlalar', [satir('1', { ad: 'Yeni' }), satir('2')]);
  assert.equal(r.degisti, true);
  assert.equal(await no('tarlalar'), n1 + 1);
});

test('ayna_yaz dogru kapiyi arttirir', async () => {
  const t = await no('tarlalar');
  const i = await no('isler') ?? 0; // goclerdeki hazir kayitlar sayaci ilerletmis olabilir
  await yaz('Is_Turleri', [{ anahtar: 'Sürüm', veri: { is_turu: 'Sürüm', kisaltma: 'SR', sira: 0 } }]);
  assert.equal(await no('isler'), i + 1);
  assert.equal(await no('tarlalar'), t);
  await yaz('Konumlar', [{ anahtar: 'Hakki', veri: { sofor: 'Hakki', enlem: 1, boylam: 2, zaman: 'x', sira: 0 } }]);
  assert.equal(await no('konum'), 1);
  await yaz('Saat_Sorulari', [{ anahtar: 'M001', veri: { son_saat: 10, son_saat_tarihi: 'x' } }]);
  await yaz('Ayarlar', [{ anahtar: 'okuma_kaynagi', veri: { deger: 'sheet', sira: 0 } }]);
  assert.equal(await no('makineler'), 1);
  assert.equal(await no('ayarlar'), 1);
});

test('bilinmeyen sekme ve ciftlik', async () => {
  assert.deepEqual(await yaz('Yok', []), { ok: false, hata: 'bilinmeyen_sekme' });
  const r = await servis(async (d) => (await sor(d, "select api.ayna_yaz('yok', 'Tarlalar', '[]'::jsonb) as r"))[0].r);
  assert.equal(r.ok, false);
});

test('Soforler itmesi kisi ve uyelik yazar, eksik kisi pasif olur', async () => {
  const sf = (id, ad, aktif, sira) => ({ anahtar: id, veri: { kisi_id: id, ad, aktif, sira } });
  let r = await yaz('Soforler', [sf(S1, 'Hakki', 'Evet', 0), sf(S2, 'Ali', 'Hayır', 1)]);
  assert.deepEqual(r, { ok: true, satir_sayisi: 2, degisti: true });
  const u = async (id) => (await sor(db, 'select rol, aktif from isletme.uyelikler where kisi_id = $1', [id]))[0];
  assert.deepEqual(await u(S1), { rol: 'sofor', aktif: true });
  assert.deepEqual(await u(S2), { rol: 'sofor', aktif: false });
  const n = await no('ekip');
  r = await yaz('Soforler', [sf(S1, 'Hakki', 'Evet', 0), sf(S2, 'Ali', 'Hayır', 1)]);
  assert.equal(r.degisti, false);
  assert.equal(await no('ekip'), n);
  r = await yaz('Soforler', [sf(S2, 'Ali', 'Evet', 0)]);
  assert.equal(r.degisti, true);
  assert.equal((await u(S1)).aktif, false);
  assert.equal((await u(S2)).aktif, true);
  assert.equal((await sor(db, 'select count(*)::int as n from isletme.kisiler where kisi_id = $1', [S1]))[0].n, 1);
});

test('yalniz servis rolu: authenticated ve anon calistiramaz', async () => {
  const cagrilar = [
    "select api.ayna_yaz('pilot', 'Tarlalar', '[]'::jsonb)",
    "select api.ayna_oku('pilot', 'Tarlalar')",
    "select api.ayna_nabiz('pilot', '{}')",
    "select api.ayna_kirli('pilot', '{}', 0)",
    "select api.kisi_auth('pilot', '" + S1 + "')",
  ];
  for (const uid of [OTH_AUTH, null]) {
    for (const c of cagrilar) {
      await assert.rejects(kullaniciOlarak(db, uid, (d) => sor(d, c)), /permission denied/);
    }
  }
});

test('kopya_guncel', async () => {
  const kg = async () => (await sor(db, 'select isletme.kopya_guncel($1) as k', [pilot]))[0].k;
  await db.exec('delete from isletme.nabiz');
  await db.exec('delete from isletme.ayna_durumu');
  assert.equal(await kg(), false);
  const nabiz = (kirli) => servis((d) => sor(d, 'select api.ayna_nabiz($1, $2::text[])', ['pilot', kirli]));
  await nabiz([]);
  assert.equal(await kg(), true);
  await nabiz(['Tarlalar']);
  assert.equal(await kg(), false);
  await yaz('Tarlalar', [satir('1')]); // itme kirliligi temizler
  assert.equal(await kg(), true);
  await db.exec("update isletme.nabiz set son_kontrol = now() - interval '11 minutes'");
  assert.equal(await kg(), false);
});

test('ayna_oku satirlari dondurur', async () => {
  await yaz('Tarlalar', [satir('1'), satir('2')]);
  const r = await servis(async (d) => (await sor(d, "select api.ayna_oku('pilot', 'Tarlalar') as r"))[0].r);
  assert.equal(r.length, 2);
  assert.deepEqual(Object.keys(r[0]).sort(), ['anahtar', 'veri']);
});

test('yasak sutun aynaya girmez', async () => {
  for (const k of ['ic_not', 'telefon', 'token', 'kod', 'link', 'foto', 'not', 'yonetici_eposta', 'ada', 'parsel', 'yonetim_turu']) {
    const onceki = (await sor(db, 'select count(*)::int as n from isletme.ayna_tarlalar'))[0].n;
    const r = await yaz('Tarlalar', [satir('9', { [k]: 'x' })]);
    assert.deepEqual(r, { ok: false, hata: 'yasak_sutun' }, k);
    assert.equal((await sor(db, 'select count(*)::int as n from isletme.ayna_tarlalar'))[0].n, onceki);
  }
  // ic ice anahtar da yakalanir
  assert.deepEqual(await yaz('Tarlalar', [satir('9', { geometri: { a: { telefon: '1' } } })]), { ok: false, hata: 'yasak_sutun' });
  assert.deepEqual(await yaz('Soforler', [{ anahtar: S1, veri: { kisi_id: S1, ad: 'x', aktif: 'Evet', telefon: '5' } }]), { ok: false, hata: 'yasak_sutun' });
});

test('ada, parsel, yonetim_turu aynaya girmez (Tarlalar satiri)', async () => {
  await yaz('Tarlalar', [satir('1')]); // bilinen temiz durum
  const once = await sor(db, 'select anahtar, veri from isletme.ayna_tarlalar order by anahtar');
  for (const k of ['ada', 'parsel', 'yonetim_turu']) {
    const r = await yaz('Tarlalar', [satir('1', { [k]: '12' })]);
    assert.deepEqual(r, { ok: false, hata: 'yasak_sutun' }, k);
    assert.deepEqual(await sor(db, 'select anahtar, veri from isletme.ayna_tarlalar order by anahtar'), once, k);
  }
});

test('kisi_auth: kayit, baglama, pasif', async () => {
  const ka = (...a) => servis(async (d) => (await sor(d, 'select api.kisi_auth($1, $2, $3, $4, $5) as r', ['pilot', ...a]))[0].r);
  const Y = 'dddddddd-0000-0000-0000-000000000001';
  assert.deepEqual(await ka(Y, null, 'Iso', 'yonetici'), { ok: true, auth_kullanici_id: null });
  assert.deepEqual(await ka(Y, YONETICI_AUTH, null, null), { ok: true });
  assert.deepEqual(await ka(Y, null, null, null), { ok: true, auth_kullanici_id: YONETICI_AUTH });
  assert.deepEqual(await ka(S1, null, null, null), { ok: false, hata: 'kisi_pasif' }); // pasif sofor
  assert.deepEqual(await ka('dddddddd-0000-0000-0000-000000000099', null, null, null), { ok: false, hata: 'kisi_pasif' });
  assert.equal((await ka(Y, null, 'Iso', 'olmayan_rol')).ok, false);
});

test('RLS: okuma izne bagli, sheet_url yalniz yetkide, yazma yok', async () => {
  const bagla = async (auth, ad, rol) => {
    const [{ kisi_id }] = await sor(db, 'insert into isletme.kisiler (ad, auth_kullanici_id) values ($1, $2) returning kisi_id', [ad, auth]);
    await db.query('insert into isletme.uyelikler (ciftlik_id, kisi_id, rol) values ($1, $2, $3)', [pilot, kisi_id, rol]);
  };
  await bagla(SOFOR_AUTH, 'SofX', 'sofor');
  await yaz('Ayarlar', [
    { anahtar: 'okuma_kaynagi', veri: { deger: 'sheet', sira: 0 } },
    { anahtar: 'sheet_url', veri: { deger: 'https://x', sira: 1 } },
  ]);
  const sofor = await kullaniciOlarak(db, SOFOR_AUTH, (d) => sor(d, 'select anahtar from isletme.ayna_ayarlar order by 1'));
  assert.deepEqual(sofor.map((r) => r.anahtar), ['okuma_kaynagi']);
  const yon = await kullaniciOlarak(db, YONETICI_AUTH, (d) => sor(d, 'select anahtar from isletme.ayna_ayarlar order by 1'));
  assert.deepEqual(yon.map((r) => r.anahtar), ['okuma_kaynagi', 'sheet_url']);
  // sofor konumlari (tum satirlar) ve tarlalari okur
  assert.ok((await kullaniciOlarak(db, SOFOR_AUTH, (d) => sor(d, 'select 1 from isletme.ayna_konumlar'))).length >= 1);
  assert.ok((await kullaniciOlarak(db, SOFOR_AUTH, (d) => sor(d, 'select 1 from isletme.ayna_tarlalar'))).length >= 1);
  // uyeligi olmayan hicbir sey gormez
  assert.equal((await kullaniciOlarak(db, OTH_AUTH, (d) => sor(d, 'select 1 from isletme.ayna_tarlalar'))).length, 0);
  // yazma yok
  await assert.rejects(kullaniciOlarak(db, SOFOR_AUTH, (d) => sor(d, "insert into isletme.ayna_tarlalar values ($1, 'z', '{}')", [pilot])), /permission denied/);
  await assert.rejects(kullaniciOlarak(db, SOFOR_AUTH, (d) => sor(d, 'select * from isletme.nabiz')), /permission denied/);
  await assert.rejects(kullaniciOlarak(db, null, (d) => sor(d, 'select * from isletme.ayna_tarlalar')), /permission denied/);
});

const yazMs = (sekme, satirlar, ms) =>
  servis(async (d) => (await sor(d, 'select api.ayna_yaz($1, $2, $3::jsonb, $4) as r', ['pilot', sekme, JSON.stringify(satirlar), ms]))[0].r);

test('eski goruntu yoksayilir', async () => {
  await yazMs('Girdiler', [{ anahtar: 'Gubre', veri: { girdi_adi: 'Gubre', birim: 'kg', sira: 0 } }], 2000);
  const n = await no('isler');
  const r = await yazMs('Girdiler', [{ anahtar: 'Tohum', veri: { girdi_adi: 'Tohum', birim: 'kg', sira: 0 } }], 1000);
  assert.deepEqual(r, { ok: true, satir_sayisi: 1, degisti: false, eski: true });
  assert.deepEqual((await sor(db, 'select anahtar from isletme.ayna_girdiler')).map((x) => x.anahtar), ['Gubre']);
  assert.equal(await no('isler'), n);
});

test('yeni goruntu uygulanir', async () => {
  await yazMs('Makineler', [{ anahtar: 'M1', veri: { makine_id: 'M1', sira: 0 } }], 1000);
  const r = await yazMs('Makineler', [{ anahtar: 'M2', veri: { makine_id: 'M2', sira: 0 } }], 2000);
  assert.deepEqual(r, { ok: true, satir_sayisi: 1, degisti: true });
  assert.deepEqual((await sor(db, 'select anahtar from isletme.ayna_makineler')).map((x) => x.anahtar), ['M2']);
});

test('tekrar anahtar ve gecersiz satir: hicbir sey yazilmaz', async () => {
  await yaz('Tarlalar', [satir('1')]);
  assert.deepEqual(await yaz('Tarlalar', [satir('1'), satir('2'), satir('1', { ad: 'X' })]), { ok: false, hata: 'tekrar_anahtar' });
  assert.deepEqual(await yaz('Is_Turleri', [{ anahtar: 'A', veri: { is_turu: 'A', sira: 0 } }, { anahtar: 'A', veri: { is_turu: 'A', sira: 1 } }]),
    { ok: false, hata: 'tekrar_anahtar' });
  for (const kotu of [[{ anahtar: '', veri: {} }], [{ anahtar: 1, veri: {} }], [{ anahtar: 'a', veri: [] }], ['x']]) {
    assert.deepEqual(await yaz('Tarlalar', kotu), { ok: false, hata: 'satir_gecersiz' }, JSON.stringify(kotu));
  }
  const r = await sor(db, 'select anahtar from isletme.ayna_tarlalar where ciftlik_id = $1', [pilot]);
  assert.deepEqual(r.map((x) => x.anahtar), ['1']);
});

test('ayna_kirli: sekme hemen kirli, nabiz degismez; daha yeni okunmus itme varsa dokunmaz', async () => {
  const kg = async () => (await sor(db, 'select isletme.kopya_guncel($1) as k', [pilot]))[0].k;
  const kirliMi = async (s) => (await sor(db, 'select kirli from isletme.ayna_durumu where ciftlik_id = $1 and sekme = $2', [pilot, s]))[0]?.kirli;
  const kirli = (sekmeler, ms) => servis(async (d) => (await sor(d, 'select api.ayna_kirli($1, $2::text[], $3) as r', ['pilot', sekmeler, ms]))[0].r);
  const yazMs = (sekme, satirlar, ms) => servis(async (d) => (await sor(d, 'select api.ayna_yaz($1, $2, $3::jsonb, $4) as r',
    ['pilot', sekme, JSON.stringify(satirlar), ms]))[0].r);
  await db.exec('delete from isletme.ayna_durumu');
  await servis((d) => sor(d, "select api.ayna_nabiz('pilot', '{}')"));
  await db.exec("update isletme.nabiz set son_kontrol = now() - interval '3 minutes'");
  const once = (await sor(db, 'select son_kontrol::text as s from isletme.nabiz where ciftlik_id = $1', [pilot]))[0].s;
  assert.equal(await kg(), true);
  await yazMs('Tarlalar', [satir('1')], 1000);
  // Itme denemesi 2000'de basladi, kopyadaki son okuma 1000: kirli olur (yeni sekme satiri da acilir).
  assert.deepEqual(await kirli(['Tarlalar', 'Is_Emirleri'], 2000), { ok: true });
  assert.equal(await kirliMi('Tarlalar'), true);
  assert.equal(await kirliMi('Is_Emirleri'), true);
  assert.equal(await kg(), false);
  assert.equal((await sor(db, 'select son_kontrol::text as s from isletme.nabiz where ciftlik_id = $1', [pilot]))[0].s, once);
  // Basarili itme temizler; ardindan gelen daha eski denemenin bildirimi yok sayilir.
  await yazMs('Tarlalar', [satir('1')], 3000);
  await yazMs('Is_Emirleri', [], 3000);
  assert.equal(await kg(), true);
  assert.deepEqual(await kirli(['Tarlalar'], 2500), { ok: true });
  assert.equal(await kirliMi('Tarlalar'), false);
  assert.equal(await kg(), true);
  assert.deepEqual(await kirli(['Bilinmeyen'], 4000), { ok: false, hata: 'bilinmeyen_sekme' });
  assert.deepEqual(await servis(async (d) => (await sor(d, "select api.ayna_kirli('yok', '{}', 0) as r"))[0].r), { ok: false, hata: 'ciftlik_yok' });
});
