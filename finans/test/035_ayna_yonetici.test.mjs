import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { yeniVeritabani, kullaniciOlarak, sor } from './yardimci.mjs';

const A = 'aaaaaaaa-0000-0000-0000-00000000000a'; // Hakkı
const B = 'aaaaaaaa-0000-0000-0000-00000000000b'; // Ali
const AUTH = { sofor: 'eeeeeeee-0000-0000-0000-00000000000a', yonetici: 'eeeeeeee-0000-0000-0000-0000000000a1',
  ziraat: 'eeeeeeee-0000-0000-0000-0000000000a2', muhasebeci: 'eeeeeeee-0000-0000-0000-0000000000a3' };
const YENI_TABLOLAR = ['ayna_servisler', 'ayna_tarla_kadastro', 'ayna_bakim_durumlari', 'ayna_makine_saatleri'];
const YENI_SEKMELER = ['Makine_Saatleri', 'Bakim_Durumlari', 'Servisler', 'Tarla_Kadastro'];
let db, pilot, G; // G: Istanbul gunleri {bugun, dun}

async function servis(fn) {
  await db.exec('set role service_role');
  try { return await fn(db); } finally { await db.exec('reset role'); }
}
const rpc = (ad, ...p) => servis(async (d) =>
  (await sor(d, `select api.${ad}(${p.map((_, i) => '$' + (i + 1)).join(', ')}) as r`, p))[0].r);
const yaz = (sekme, satirlar, ms = null) => rpc('ayna_yaz', 'pilot', sekme, JSON.stringify(satirlar), ms);
const hassasYaz = (sekme, satirlar, ms = null) => rpc('ayna_hassas_yaz', 'pilot', sekme, JSON.stringify(satirlar), ms);
const no = async (kapi) => (await sor(db, 'select no from isletme.degisiklikler where ciftlik_id = $1 and kapi = $2', [pilot, kapi]))[0]?.no ?? 0;
const deger = async (sql, p = [pilot]) => (await sor(db, `select ${sql} as r`, p))[0].r;

const servisSatiri = (id, ek = {}) => ({ anahtar: id, veri: { servis_id: id, ad: 'Usta', tur: 'Servis', telefon: '0500 000 00 00',
  sofor_gorebilir: 'Hayır', not: 'deneme', kisiler: [{ ad: 'Kisi', telefon: '0500 000 00 01', rol: 'usta' }], sira: 0, ...ek } });
const kadastroSatiri = (id, ek = {}) => ({ anahtar: id, veri: { tarla_id: id, ada: '101', parsel: '', sira: 0, ...ek } });
const saatSatiri = (id) => ({ anahtar: id, veri: { makine_id: id, son_saat: 10, son_saat_tarihi: '2026-12-01', tahmini_saat: 12.5, sira: 0 } });
const bakimSatiri = (plan, ek = {}) => ({ anahtar: `plan|M1|${plan}`, veri: { tur: 'plan', makine_id: 'M1', plan_id: plan, ad: 'Yağ',
  durum: 'geldi', kalan_saat: -2, gun: G.bugun, anlatim: true, sira: 0, ...ek } });
const soforSatiri = (id, ad, sira) => ({ anahtar: id, veri: { kisi_id: id, ad, aktif: 'Evet', sira } });

before(async () => {
  db = await yeniVeritabani();
  pilot = await deger("(select ciftlik_id from isletme.ciftlikler where kod = 'pilot')", []);
  [G] = await sor(db, `select to_char(s, 'YYYY-MM-DD') as bugun, to_char(s - interval '1 day', 'YYYY-MM-DD') as dun
    from (select now() at time zone 'Europe/Istanbul' as s) x`);
  const kisiler = [[A, 'Hakkı', 'sofor', AUTH.sofor], ['aaaaaaaa-0000-0000-0000-0000000000a1', 'Iso', 'yonetici', AUTH.yonetici],
    ['aaaaaaaa-0000-0000-0000-0000000000a2', 'Zeki', 'ziraat_muhendisi', AUTH.ziraat],
    ['aaaaaaaa-0000-0000-0000-0000000000a3', 'Mali', 'muhasebeci', AUTH.muhasebeci]];
  for (const [id, ad, rol, auth] of kisiler) {
    assert.equal((await rpc('kisi_auth', 'pilot', id, null, ad, rol)).ok, true);
    assert.equal((await rpc('kisi_auth', 'pilot', id, auth, null, null)).ok, true);
  }
});

test('hassas_yaz beyaz liste: baska sekme ve sutun reddedilir, ayni veri degisti saymaz', async () => {
  const yasak = { ok: false, hata: 'yasak_sutun' };
  assert.deepEqual(await hassasYaz('Servisler', [servisSatiri('S1', { ic_not: 'x' })]), yasak);
  assert.deepEqual(await hassasYaz('Servisler', [servisSatiri('S1'), servisSatiri('S2', { ada: '1' })]), yasak);
  assert.deepEqual(await hassasYaz('Tarla_Kadastro', [kadastroSatiri('T1', { telefon: '1' })]), yasak);
  // Satirin kendisinde fazla alan da sessizce atilmaz.
  assert.deepEqual(await hassasYaz('Tarla_Kadastro', [{ ...kadastroSatiri('T1'), ic_not: 'x' }]), yasak);
  for (const s of ['Tarlalar', 'Bakim_Durumlari', 'Soforler', 'Yok', null]) {
    assert.deepEqual(await hassasYaz(s, []), { ok: false, hata: 'sekme_gecersiz' }, String(s));
  }
  for (const t of YENI_TABLOLAR) assert.equal(await deger(`(select count(*)::int from isletme.${t})`, []), 0, t);

  const makineNo = await no('makineler');
  assert.deepEqual(await hassasYaz('Servisler', [servisSatiri('S1')]), { ok: true, satir_sayisi: 1, degisti: true });
  assert.equal(await no('makineler'), makineNo + 1);
  assert.deepEqual(await hassasYaz('Servisler', [servisSatiri('S1')]), { ok: true, satir_sayisi: 1, degisti: false });
  assert.equal(await no('makineler'), makineNo + 1);
  const tarlaNo = await no('tarlalar');
  assert.deepEqual(await hassasYaz('Tarla_Kadastro', [kadastroSatiri('T1'), kadastroSatiri('T2')]), { ok: true, satir_sayisi: 2, degisti: true });
  assert.equal(await no('tarlalar'), tarlaNo + 1);
  // Eksik satir silinir.
  assert.deepEqual(await hassasYaz('Tarla_Kadastro', [kadastroSatiri('T2')]), { ok: true, satir_sayisi: 1, degisti: true });
  assert.deepEqual(await rpc('ayna_oku', 'pilot', 'Tarla_Kadastro'), [kadastroSatiri('T2')]);
});

test('hassas_yaz: eski goruntu, bozuk ve tekrar satir yazilmaz; itme kiri temizler', async () => {
  await hassasYaz('Servisler', [servisSatiri('S1')], 2000);
  assert.deepEqual(await hassasYaz('Servisler', [], 1000), { ok: true, satir_sayisi: 1, degisti: false, eski: true });
  assert.deepEqual(await hassasYaz('Servisler', [servisSatiri('S2'), servisSatiri('S2')]), { ok: false, hata: 'tekrar_anahtar' });
  for (const kotu of [[{ anahtar: '', veri: {} }], [{ anahtar: 'a', veri: [] }], ['x'], {}]) {
    assert.deepEqual(await hassasYaz('Servisler', kotu), { ok: false, hata: 'satir_gecersiz' }, JSON.stringify(kotu));
  }
  assert.deepEqual(await rpc('ayna_oku', 'pilot', 'Servisler'), [servisSatiri('S1')]);
  await rpc('ayna_kirli', 'pilot', ['Servisler'], null);
  await hassasYaz('Servisler', [servisSatiri('S1')], 3000);
  assert.deepEqual(await sor(db, "select satir_sayisi, kirli, son_okuma_ms::int as ms from isletme.ayna_durumu where sekme = 'Servisler'"),
    [{ satir_sayisi: 1, kirli: false, ms: 3000 }]);
  assert.deepEqual(await rpc('ayna_hassas_yaz', 'yok', 'Servisler', '[]', null), { ok: false, hata: 'ciftlik_yok' });
});

test('ayna_yaz hassas sekmeleri ve sutunlari hala reddeder', async () => {
  for (const s of ['Servisler', 'Tarla_Kadastro']) {
    assert.deepEqual(await yaz(s, []), { ok: false, hata: 'bilinmeyen_sekme' }, s);
  }
  for (const k of ['telefon', 'ada', 'parsel', 'not', 'ic_not']) {
    for (const [s, satir] of [['Makine_Saatleri', saatSatiri('M9')], ['Bakim_Durumlari', bakimSatiri('P9')]]) {
      satir.veri[k] = 'x';
      assert.deepEqual(await yaz(s, [satir]), { ok: false, hata: 'yasak_sutun' }, `${s} ${k}`);
    }
  }
});

test('sofor hassas ve hesaplanan satirlari gormez; yonetici gorur, muhasebeci yalniz kadastroyu', async () => {
  const makineNo = await no('makineler');
  assert.deepEqual(await yaz('Makine_Saatleri', [saatSatiri('M1'), saatSatiri('M2')]), { ok: true, satir_sayisi: 2, degisti: true });
  assert.deepEqual(await yaz('Bakim_Durumlari', ['P1', 'P2', 'P3'].map(bakimSatiri)), { ok: true, satir_sayisi: 3, degisti: true });
  assert.equal(await no('makineler'), makineNo + 2);
  await hassasYaz('Servisler', [servisSatiri('S1')]);
  await hassasYaz('Tarla_Kadastro', [kadastroSatiri('T1'), kadastroSatiri('T2')]);
  const say = (auth) => kullaniciOlarak(db, auth, async (d) => {
    const sonuc = [];
    for (const t of YENI_TABLOLAR) sonuc.push((await sor(d, `select count(*)::int as n from isletme.${t}`))[0].n);
    return sonuc;
  });
  assert.deepEqual(await say(AUTH.sofor), [0, 0, 0, 0]);
  assert.deepEqual(await say(AUTH.ziraat), [0, 0, 0, 0]);
  assert.deepEqual(await say(AUTH.yonetici), [1, 2, 3, 2]);
  assert.deepEqual(await say(AUTH.muhasebeci), [0, 2, 0, 0]);
  // Tablolara yazma hakki kimsede yok, anon okuyamaz.
  for (const t of YENI_TABLOLAR) {
    for (const hak of ['INSERT', 'UPDATE', 'DELETE', 'TRUNCATE']) {
      assert.equal(await deger('has_table_privilege($1, $2, $3)', ['authenticated', 'isletme.' + t, hak]), false, `${t} ${hak}`);
    }
    assert.equal(await deger('has_table_privilege($1, $2, $3)', ['anon', 'isletme.' + t, 'SELECT']), false, t);
  }
});

test('yonetici sekmesi kirliyse sofor yavaslamaz', async () => {
  const no = (auth) => kullaniciOlarak(db, auth, async (d) => (await sor(d, 'select api.degisiklik_no() as r'))[0].r);
  const taze = async () => [await deger('isletme.kopya_guncel($1)'), await deger('isletme.kopya_guncel_yonetici($1)')];
  const sekmeler = (liste) => deger('isletme.sekmeler_guncel($1, $2::text[])', [pilot, liste]);
  await rpc('ayna_nabiz', 'pilot', []);
  for (const s of ['Makineler', 'Ayarlar']) await yaz(s, []);
  assert.deepEqual(await taze(), [true, true]);
  assert.deepEqual(await rpc('ayna_kirli', 'pilot', ['Bakim_Durumlari', 'Servisler'], null), { ok: true });
  assert.deepEqual(await taze(), [true, false]);
  for (const auth of [AUTH.sofor, AUTH.yonetici]) {
    const r = await no(auth);
    assert.deepEqual(Object.keys(r).sort(), ['kopya_guncel', 'kopya_guncel_yonetici', 'no', 'ok']);
    assert.deepEqual([r.kopya_guncel, r.kopya_guncel_yonetici], [true, false]);
  }
  assert.equal(await sekmeler(['Makineler', 'Servisler']), false);
  assert.equal(await sekmeler(['Makineler', 'Ayarlar']), true);
  await yaz('Bakim_Durumlari', [bakimSatiri('P1')]);
  await hassasYaz('Servisler', [servisSatiri('S1')]);
  assert.deepEqual(await taze(), [true, true]);
  // Dort sekme de nabizla kirlenebilir; ortak sekme herkesi etkiler.
  for (const s of YENI_SEKMELER) assert.deepEqual(await rpc('ayna_nabiz', 'pilot', [s]), { ok: true }, s);
  assert.deepEqual(await taze(), [true, false]);
  await rpc('ayna_nabiz', 'pilot', ['Tarlalar']);
  assert.deepEqual(await taze(), [false, false]);
  await db.exec('update isletme.ayna_durumu set kirli = false');
  await db.exec("update isletme.nabiz set son_kontrol = now() - interval '11 minutes'");
  assert.deepEqual(await taze(), [false, false]);
  assert.equal(await sekmeler(['Makineler']), false);
});

test('sekmeler_guncel: hic itilmemis sekme guncel sayilmaz', async () => {
  const guncel = (liste) => deger('isletme.sekmeler_guncel($1, $2::text[])', [pilot, liste]);
  await rpc('ayna_nabiz', 'pilot', []);
  await db.exec("delete from isletme.ayna_durumu where sekme in ('Makineler', 'Is_Turleri')");
  await yaz('Makineler', []);
  assert.equal(await guncel(['Makineler']), true);
  assert.equal(await guncel(['Makineler', 'Is_Turleri']), false);
  // Satiri olan ama hic itilmemis sekme (yalniz kirli isaretlenmis, kiri sonradan silinmis) de guncel degil.
  await rpc('ayna_kirli', 'pilot', ['Is_Turleri'], null);
  await db.exec("update isletme.ayna_durumu set kirli = false where sekme = 'Is_Turleri'");
  assert.equal(await guncel(['Makineler', 'Is_Turleri']), false);
  assert.equal(await deger('isletme.kopya_guncel($1)'), true); // sofor tazeligi eskisi gibi
  await yaz('Is_Turleri', []);
  assert.equal(await guncel(['Makineler', 'Is_Turleri']), true);
});

test('bakim_bugun: bugun itilse de satirlarin gunu bugun olmali; yonetici oturumunda da calisir', async () => {
  const bugun = (auth) => kullaniciOlarak(db, auth, async (d) => (await sor(d, 'select isletme.bakim_bugun($1) as r', [pilot]))[0].r);
  const bekle = async (satirlar, beklenen, ad) => {
    assert.equal((await yaz('Bakim_Durumlari', satirlar)).ok, true, ad);
    assert.equal(await bugun(AUTH.yonetici), beklenen, ad);
    // Sofor satirlari goremez; yanit onun RLS'ine gore degismez (bos sekme sanilip true donmez).
    assert.equal(await bugun(AUTH.sofor), beklenen, ad + ' (sofor)');
  };
  await bekle([bakimSatiri('P1'), bakimSatiri('P2')], true, 'bugun');
  await bekle([bakimSatiri('P1', { gun: G.dun })], false, 'dun');
  await bekle([bakimSatiri('P1'), bakimSatiri('P2', { gun: G.dun })], false, 'biri dun');
  await bekle([bakimSatiri('P1', { gun: undefined })], false, 'gun yok');
  await bekle([bakimSatiri('P1', { gun: null })], false, 'gun null');
  await bekle([], true, 'bos');
});

test('bakim_bugun: son itme Istanbul bugunu mu', async () => {
  const bugun = () => deger('isletme.bakim_bugun($1)');
  const itmeyiAyarla = (sql) => db.query(`update isletme.ayna_durumu set son_itme =
    (date_trunc('day', now() at time zone 'Europe/Istanbul') ${sql}) at time zone 'Europe/Istanbul' where sekme = 'Bakim_Durumlari'`);
  await db.exec("delete from isletme.ayna_durumu where sekme = 'Bakim_Durumlari'");
  assert.equal(await bugun(), false);
  await yaz('Bakim_Durumlari', [bakimSatiri('P1')]);
  assert.equal(await bugun(), true);
  await itmeyiAyarla("- interval '1 minute'");
  assert.equal(await bugun(), false);
  await itmeyiAyarla('');
  assert.equal(await bugun(), true);
  await itmeyiAyarla("- interval '1 minute'");
  await yaz('Bakim_Durumlari', []);
  assert.equal(await bugun(), true);
});

test('Soforler itmesi Sheet sirasini uyelige yazar', async () => {
  const siralar = async () => Object.fromEntries((await sor(db,
    "select kisi_id, sira from isletme.uyelikler where rol = 'sofor'")).map((u) => [u.kisi_id, u.sira]));
  assert.equal((await yaz('Soforler', [soforSatiri(B, 'Ali', 0), soforSatiri(A, 'Hakkı', 1)])).degisti, true);
  assert.deepEqual(await siralar(), { [B]: 0, [A]: 1 });
  const ekip = await no('ekip');
  assert.equal((await yaz('Soforler', [soforSatiri(B, 'Ali', 0), soforSatiri(A, 'Hakkı', 1)])).degisti, false);
  assert.equal(await no('ekip'), ekip);
  // Yalniz sira degisse de numara artar (isim listesi sirali doner).
  assert.equal((await yaz('Soforler', [soforSatiri(A, 'Hakkı', 0), soforSatiri(B, 'Ali', 1)])).degisti, true);
  assert.deepEqual(await siralar(), { [B]: 1, [A]: 0 });
  assert.equal(await no('ekip'), ekip + 1);
});

test('golge_fark dort yeni eylemi kabul eder, makine_detay reddedilir', async () => {
  const fark = (eylem) => kullaniciOlarak(db, AUTH.yonetici, async (d) =>
    (await sor(d, "select api.golge_fark($1, '{sayi}') as r", [eylem]))[0].r);
  const eylemler = ['durum', 'tarlalar', 'makine_listesi', 'bakim_ozet', 'is_secenekleri', 'tarla_isleri'];
  for (const e of eylemler) assert.deepEqual(await fark(e), { ok: true }, e);
  assert.deepEqual(await fark('makine_detay'), { ok: false, hata: 'eylem_gecersiz' });
  assert.deepEqual((await sor(db, 'select eylem from isletme.golge_farklari order by fark_id')).map((r) => r.eylem), eylemler);
  await assert.rejects(kullaniciOlarak(db, AUTH.yonetici, (d) => sor(d, `insert into isletme.golge_farklari (ciftlik_id, kisi_id, eylem, yollar)
    values ($1, 'aaaaaaaa-0000-0000-0000-0000000000a1', 'makine_detay', '{sayi}')`, [pilot])), /golge_farklari_eylem_check/);
});

test('yalniz servis: hassas yazma ve ic yardimcilar istemciye kapali', async () => {
  const cagrilar = ["select api.ayna_hassas_yaz('pilot', 'Servisler', '[]'::jsonb)",
    "select isletme.ayna_tablo_yaz(null, 'ayna_servisler', '[]'::jsonb)",
    "select isletme.ayna_itme_kaydet(null, 'Servisler', 'makineler', 0, null, true)"];
  for (const auth of [AUTH.sofor, AUTH.yonetici, null]) {
    for (const c of cagrilar) await assert.rejects(kullaniciOlarak(db, auth, (d) => sor(d, c)), /permission denied/, c);
  }
});
