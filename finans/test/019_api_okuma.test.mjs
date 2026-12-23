import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { yeniVeritabani, kullaniciOlarak, sor } from './yardimci.mjs';

// Anahtar listeleri apps-script/test/duman.test.js IZINLI ile ayni (elle kopya; o liste degisirse burasi da).
const IZINLI = {
  tarlaYaniti: ['ok', 'surum', 'tarlalar'],
  tarla: ['tarla_id', 'ad', 'koy', 'mahsul', 'alan_da', 'merkez', 'yol_tarifi_url', 'geometri'],
  durumYaniti: ['ok', 'sunucu_zamani', 'yenileme_saniye', 'kullanici_adi', 'is_emirleri', 'konumlar'],
  isEmri: ['is_id', 'tarla_id', 'planlanan_tarih', 'is_turu', 'kisaltma', 'alt_tur', 'alan_da', 'girdiler', 'plan_notu',
    'durum', 'ilerleme_yuzde', 'baslayanlar', 'baslama_zamani', 'tamamlayan', 'tamamlanma_zamani', 'sofor_notu', 'su_lt_da'],
  girdi: ['ad', 'doz', 'birim', 'toplam'],
  konum: ['sofor', 'enlem', 'boylam', 'zaman'],
};
const EK = ['okuma_kaynagi', 'kopya_guncel'];
const MAKINE_ALANLARI = ['planli_makineler', 'makinem'];
const anahtarlar = (nesne, izinli, ad) => assert.deepEqual(Object.keys(nesne).sort(), izinli.slice().sort(), ad);
const yuvarla1 = (x) => Math.round(x * 10) / 10; // apps-script/platform/Yardimci.gs yuvarla1_

const SOFOR_A = 'aaaaaaaa-0000-0000-0000-00000000000a'; // Hakki
const SOFOR_B = 'aaaaaaaa-0000-0000-0000-00000000000b'; // Ali
const YONETICI = 'aaaaaaaa-0000-0000-0000-0000000000a1';
const ZIRAAT = 'aaaaaaaa-0000-0000-0000-0000000000a2';
const IKINCI = 'aaaaaaaa-0000-0000-0000-0000000000a3'; // ikinci ciftligin soforu
const AUTH = { A: 'eeeeeeee-0000-0000-0000-00000000000a', B: 'eeeeeeee-0000-0000-0000-00000000000b',
  Y: 'eeeeeeee-0000-0000-0000-0000000000a1', Z: 'eeeeeeee-0000-0000-0000-0000000000a2', I: 'eeeeeeee-0000-0000-0000-0000000000a3' };
let db, pilot, G; // G: Istanbul gunleri ve zamanlari

async function servis(fn) {
  await db.exec('set role service_role');
  try { return await fn(db); } finally { await db.exec('reset role'); }
}
const yaz = async (sekme, satirlar, kod = 'pilot') => {
  const r = await servis(async (d) => (await sor(d, 'select api.ayna_yaz($1, $2, $3::jsonb) as r', [kod, sekme, JSON.stringify(satirlar)]))[0].r);
  assert.equal(r.ok, true, sekme + ' itmesi: ' + JSON.stringify(r));
};
const kisiAuth = (kod, ...a) => servis(async (d) => (await sor(d, 'select api.kisi_auth($1, $2, $3, $4, $5) as r', [kod, ...a]))[0].r);
const satirlar = (anahtarAlani, liste) => liste.map((v, i) => ({ anahtar: String(v[anahtarAlani]), veri: { ...v, sira: i } }));
const soforler = (aliAktif = 'Evet') => yaz('Soforler', [
  { anahtar: SOFOR_A, veri: { kisi_id: SOFOR_A, ad: 'Hakki', aktif: 'Evet', sira: 0 } },
  { anahtar: SOFOR_B, veri: { kisi_id: SOFOR_B, ad: 'Ali', aktif: aliAktif, sira: 1 } },
]);
const cagir = (auth, sql, p = []) => kullaniciOlarak(db, auth, async (d) => (await sor(d, sql, p))[0].r);
const durum = (auth, a = {}) => cagir(auth, 'select api.durum(p_ciftlik => $1, p_tumu => $2, p_baslangic => $3, p_bitis => $4) as r',
  [a.ciftlik ?? null, a.tumu ?? false, a.baslangic ?? null, a.bitis ?? null]);
const tarlalar = (auth) => cagir(auth, 'select api.tarlalar() as r');
const idler = (r) => r.is_emirleri.map((i) => i.is_id);

// Bos Sheet hucresi '' olarak itilir (payload-contract.md).
function isEmri(o) {
  const bos = ['tarla', 'planlanan_tarih', 'bitis_tarihi', 'is_turu', 'alt_tur', 'alan_da', 'girdi_1', 'doz_1', 'girdi_2', 'doz_2',
    'girdi_3', 'doz_3', 'plan_notu', 'durum', 'ilerleme_yuzde', 'baslayanlar', 'baslama_zamani', 'tamamlayan', 'tamamlanma_zamani',
    'sofor_notu', 'su_lt_da', 'hava_durumu', 'hava_sicaklik_c', 'hava_ruzgar_kmh', 'hava_ruzgar_yonu', 'hava_hamle_kmh',
    'hava_yagis_mm', 'hava_nem_yuzde', 'planli_makineler', '_tarla_id', '_grup_id', '_baslama_kaynagi', '_tamamlama_kaynagi'];
  const v = {};
  bos.forEach((k) => { v[k] = ''; });
  return { ...v, ...o };
}

before(async () => {
  db = await yeniVeritabani();
  [{ ciftlik_id: pilot }] = await sor(db, "select ciftlik_id from isletme.ciftlikler where kod = 'pilot'");
  [G] = await sor(db, `select to_char(s, 'YYYY-MM-DD') as bugun, to_char(s - interval '1 day', 'YYYY-MM-DD') as dun,
      to_char(s - interval '2 day', 'YYYY-MM-DD') as onceki, to_char(s + interval '1 day', 'YYYY-MM-DD') as yarin,
      to_char(s - interval '30 minutes', 'YYYY-MM-DD"T"HH24:MI:SS') as yarim_saat,
      to_char(s - interval '3 hours', 'YYYY-MM-DD"T"HH24:MI:SS') as uc_saat
    from (select now() at time zone 'Europe/Istanbul' as s) x`);

  await soforler();
  for (const [id, auth] of [[SOFOR_A, AUTH.A], [SOFOR_B, AUTH.B]]) assert.deepEqual(await kisiAuth('pilot', id, auth, null, null), { ok: true });
  await kisiAuth('pilot', YONETICI, null, 'Iso', 'yonetici');
  await kisiAuth('pilot', YONETICI, AUTH.Y, null, null);
  await kisiAuth('pilot', ZIRAAT, null, 'Zeki', 'ziraat_muhendisi');
  await kisiAuth('pilot', ZIRAAT, AUTH.Z, null, null);
  await db.exec("insert into isletme.ciftlikler (kod, ad) values ('ikinci', 'Ikinci')");
  await kisiAuth('ikinci', IKINCI, null, 'Veli', 'sofor');
  await kisiAuth('ikinci', IKINCI, AUTH.I, null, null);

  await yaz('Tarlalar', satirlar('tarla_id', [
    { tarla_id: 'T2', ad: 'Dere', koy: 'Evrese', mahsul: 'Arpa', alan_da: 8, merkez_enlem: 40.6, merkez_boylam: 26.8,
      yol_tarifi_url: 'https://maps.example/2', geometri: { type: 'Polygon', coordinates: [[[1, 2], [3, 4], [1, 2]]] }, aktif: 'Evet' },
    { tarla_id: 'T1', ad: 'Kuyu', koy: 'Evrese', mahsul: 'Buğday', alan_da: '12.5', merkez_enlem: '', merkez_boylam: '',
      yol_tarifi_url: '', geometri: null, aktif: 'Evet' },
    { tarla_id: 'T3', ad: 'Eski', koy: 'Evrese', mahsul: '', alan_da: 3, merkez_enlem: 1, merkez_boylam: 2,
      yol_tarifi_url: '', geometri: null, aktif: 'Hayır' },
  ]));
  await yaz('Is_Turleri', satirlar('is_turu', [{ is_turu: 'Gübreleme', kisaltma: 'GB' }, { is_turu: 'Sürüm', kisaltma: '' }]));
  await yaz('Girdiler', satirlar('girdi_adi', [{ girdi_adi: 'Üre', birim: 'kg' }, { girdi_adi: 'İlaç', birim: 'lt' }]));
  await yaz('Is_Emirleri', satirlar('is_id', [
    isEmri({ is_id: 'I1', tarla: 'Kuyu', _tarla_id: 'T1', planlanan_tarih: G.bugun, is_turu: 'Gübreleme', alan_da: '12.5',
      girdi_1: 'Üre', doz_1: 10, girdi_2: 'Fosfor', doz_2: '', girdi_3: 'İlaç', doz_3: 0.15, durum: 'Yapılacak',
      planli_makineler: 'M001, M002', _grup_id: 'G1', plan_notu: 'dikkat', su_lt_da: 20 }),
    isEmri({ is_id: 'I2', planlanan_tarih: G.yarin, is_turu: 'Sürüm', durum: 'Yapılacak', alan_da: 5 }),
    isEmri({ is_id: 'I3', planlanan_tarih: G.dun, is_turu: 'Sürüm', durum: 'İptal' }),
    isEmri({ is_id: 'I4', planlanan_tarih: G.dun, durum: 'Tamamlandı', tamamlanma_zamani: G.dun + 'T10:00:00' }),
    isEmri({ is_id: 'I5', planlanan_tarih: G.dun, durum: 'Tamamlandı', tamamlanma_zamani: G.bugun + 'T09:15:00',
      tamamlayan: 'Hakki', alan_da: 'abc', girdi_1: 'Üre', doz_1: 'x',
      hava_durumu: 'Açık', hava_sicaklik_c: 12.3, hava_ruzgar_kmh: 10, hava_ruzgar_yonu: 'KD', hava_hamle_kmh: 20,
      hava_yagis_mm: 0, hava_nem_yuzde: 60 }),
    isEmri({ is_id: 'I6', planlanan_tarih: 'yarın', durum: 'Yapılacak' }),
    isEmri({ is_id: 'I7', planlanan_tarih: G.onceki, bitis_tarihi: G.yarin, durum: 'Başlandı', ilerleme_yuzde: 40,
      baslayanlar: 'Ali', baslama_zamani: G.onceki + 'T08:00:00', _baslama_kaynagi: 'yonetici', _grup_id: 'G1' }),
    isEmri({ is_id: 'I8', planlanan_tarih: '', durum: '' }),
  ]));
  await yaz('Makineler', satirlar('makine_id', [
    { makine_id: 'M001', ad: 'MF 5455', tur: 'Traktör', durum: 'Çalışıyor', aktif: 'Evet', sayac: 'saat' },
    { makine_id: 'M002', ad: 'Gübre serpme', tur: 'Ekipman', durum: 'Çalışıyor', aktif: 'Evet', sayac: '' },
    { makine_id: 'M003', ad: 'NH', tur: 'Traktör', durum: 'Çalışıyor', aktif: 'Evet', sayac: 'saat' },
    { makine_id: 'M004', ad: 'Eski', tur: 'Traktör', durum: 'Satıldı', aktif: 'Evet', sayac: 'saat' },
  ]));
  await yaz('Is_Makineleri', [
    { anahtar: 'I1|Hakki', veri: { is_id: 'I1', sofor: 'Hakki', traktor_id: 'M001', ekipman_id: 'M002', sira: 0 } },
    { anahtar: 'I1|Ali', veri: { is_id: 'I1', sofor: 'Ali', traktor_id: 'M003', ekipman_id: '', sira: 1 } },
  ]);
  await yaz('Saat_Sorulari', [{ anahtar: 'M001', veri: { son_saat: 1200, son_saat_tarihi: '2026-10-01', bakima_kalan_saat: 15 } }]);
  await yaz('Konumlar', satirlar('sofor', [
    { sofor: 'Hakki', enlem: 40.4, boylam: 26.6, zaman: G.yarim_saat },
    { sofor: 'Ali', enlem: 40.5, boylam: 26.7, zaman: G.uc_saat },
    { sofor: 'Bozuk', enlem: 1, boylam: 2, zaman: 'dun aksam' },
  ]));
  await yaz('Ayarlar', [
    { anahtar: 'yenileme_saniye', veri: { deger: '30', sira: 0 } },
    { anahtar: 'okuma_kaynagi', veri: { deger: 'golge', sira: 1 } },
    { anahtar: 'sheet_url', veri: { deger: 'https://sheet.example/x', sira: 2 } },
  ]);
});

test('driver durum keys', async () => {
  const r = await durum(AUTH.A);
  assert.equal(r.ok, true);
  anahtarlar(r, [...IZINLI.durumYaniti, ...EK, 'makineler'], 'durum yaniti');
  for (const i of r.is_emirleri) {
    const ek = Object.keys(i).filter((k) => !IZINLI.isEmri.includes(k));
    assert.ok(ek.every((k) => MAKINE_ALANLARI.includes(k)), i.is_id + ': ' + ek);
    anahtarlar(i, [...IZINLI.isEmri, ...ek], 'is emri');
    i.girdiler.forEach((g) => anahtarlar(g, IZINLI.girdi, 'girdi'));
  }
  r.konumlar.forEach((k) => anahtarlar(k, IZINLI.konum, 'konum'));
  const metin = JSON.stringify(r);
  for (const yasak of ['bitis_tarihi', 'hava', 'sheet_url', 'makine_kullanimi', 'grup_id', 'baslama_kaynagi', 'tamamlama_kaynagi', 'sheet.example']) {
    assert.ok(!metin.includes(yasak), yasak);
  }
  assert.equal(r.kullanici_adi, 'Hakki');
  assert.equal(r.yenileme_saniye, 30);
  assert.equal(r.okuma_kaynagi, 'golge');
  assert.equal(r.kopya_guncel, false);
  assert.match(r.sunucu_zamani, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/);
  assert.equal(r.sunucu_zamani.slice(0, 10), G.bugun);
});

test('driver job values match the Apps Script rules', async () => {
  const r = await durum(AUTH.A);
  const i1 = r.is_emirleri.find((i) => i.is_id === 'I1');
  assert.deepEqual(i1, {
    is_id: 'I1', tarla_id: 'T1', planlanan_tarih: G.bugun, is_turu: 'Gübreleme', kisaltma: 'GB', alt_tur: '', alan_da: 12.5,
    girdiler: [
      { ad: 'Üre', doz: 10, birim: 'kg', toplam: 125 },
      { ad: 'Fosfor', doz: '', birim: '', toplam: '' },
      { ad: 'İlaç', doz: 0.15, birim: 'lt', toplam: yuvarla1(0.15 * 12.5) },
    ],
    plan_notu: 'dikkat', durum: 'Yapılacak', ilerleme_yuzde: '', baslayanlar: '', baslama_zamani: '', tamamlayan: '',
    tamamlanma_zamani: '', sofor_notu: '', su_lt_da: 20,
    planli_makineler: ['M001', 'M002'], makinem: { traktor_id: 'M001', ekipman_id: 'M002' },
  });
  // Number('abc') || 0 = 0; Number('x') * 0 = NaN -> JSON null (JSON.stringify(NaN)).
  const i5 = r.is_emirleri.find((i) => i.is_id === 'I5');
  assert.equal(i5.alan_da, 0);
  assert.deepEqual(i5.girdiler, [{ ad: 'Üre', doz: 'x', birim: 'kg', toplam: null }]);
  assert.equal(i5.tamamlayan, 'Hakki');
  assert.ok(!('planli_makineler' in i5));
  // Bos durum 'Yapılacak' olur; bos tarih '' <= bugun oldugu icin soforde gorunur (JS ile ayni).
  const i8 = r.is_emirleri.find((i) => i.is_id === 'I8');
  assert.equal(i8.durum, 'Yapılacak');
  assert.equal(i8.tarla_id, '');
  // Sira Sheet sirasi (sira alani).
  assert.deepEqual(idler(r), ['I1', 'I5', 'I7', 'I8']);
  // Sofor: yalniz secilebilir makineler; saat sorusu alanlari.
  assert.deepEqual(r.makineler, [
    { makine_id: 'M001', ad: 'MF 5455', tur: 'Traktör', saat_sor: true, son_saat: 1200, son_saat_tarihi: '2026-10-01', bakima_kalan_saat: 15 },
    { makine_id: 'M002', ad: 'Gübre serpme', tur: 'Ekipman' },
    { makine_id: 'M003', ad: 'NH', tur: 'Traktör' },
  ]);
});

test('visibility', async () => {
  const goren = idler(await durum(AUTH.A));
  assert.ok(goren.includes('I1'), 'bugun yapilacak');
  assert.ok(!goren.includes('I2'), 'yarin');
  assert.ok(!goren.includes('I3'), 'iptal');
  assert.ok(!goren.includes('I4'), 'dun tamamlandi');
  assert.ok(goren.includes('I5'), 'bugun tamamlandi');
  assert.ok(!goren.includes('I6'), "'yarın' <= '2026-...' yanlis");
  assert.equal('yarın' <= G.bugun, false);
  assert.ok(goren.includes('I7'), 'aralikli is basladi');
  // Yonetici varsayilan gorunumu ayni isleri gorur.
  assert.deepEqual(idler(await durum(AUTH.Y)), goren);
});

test('manager fields, range and tumu', async () => {
  const r = await durum(AUTH.Y);
  assert.equal(r.kullanici_adi, 'Yonetici');
  assert.equal(r.sheet_url, 'https://sheet.example/x');
  const i1 = r.is_emirleri.find((i) => i.is_id === 'I1');
  assert.equal(i1.bitis_tarihi, '');
  assert.equal(i1.hava, null);
  assert.ok(!('makinem' in i1));
  assert.deepEqual(i1.makine_kullanimi, [
    { sofor: 'Hakki', traktor_id: 'M001', ekipman_id: 'M002' }, { sofor: 'Ali', traktor_id: 'M003', ekipman_id: '' }]);
  assert.ok(!('grup_id' in i1));
  assert.deepEqual(r.is_emirleri.find((i) => i.is_id === 'I5').hava,
    { durum: 'Açık', sicaklik_c: 12.3, ruzgar_kmh: 10, ruzgar_yonu: 'KD', hamle_kmh: 20, yagis_mm: 0, nem_yuzde: 60 });
  assert.equal(r.is_emirleri.find((i) => i.is_id === 'I7').bitis_tarihi, G.yarin);
  assert.deepEqual(r.makineler.map((m) => m.makine_id), ['M001', 'M002', 'M003', 'M004']);
  assert.ok(r.makineler.every((m) => !('saat_sor' in m)));

  // Aralik: cok gunluk is ortadaki gunde gorunur; tarihsiz is gorunmez; iptal de gorunur (JS ile ayni).
  const dun = await durum(AUTH.Y, { baslangic: G.dun });
  assert.deepEqual(idler(dun).sort(), ['I3', 'I4', 'I5', 'I7']);
  const aralik = await durum(AUTH.Y, { baslangic: G.yarin, bitis: G.yarin });
  assert.deepEqual(idler(aralik).sort(), ['I2', 'I7']);

  const tumu = await durum(AUTH.Y, { tumu: true });
  assert.deepEqual(idler(tumu), ['I1', 'I2', 'I3', 'I4', 'I5', 'I6', 'I7', 'I8']);
  const t1 = tumu.is_emirleri.find((i) => i.is_id === 'I1');
  assert.deepEqual([t1.grup_id, t1.baslama_kaynagi, t1.tamamlama_kaynagi], ['G1', '', '']);
  const t7 = tumu.is_emirleri.find((i) => i.is_id === 'I7');
  assert.deepEqual([t7.grup_id, t7.baslama_kaynagi, t7.tamamlama_kaynagi], ['G1', 'yonetici', '']);
  assert.equal(tumu.is_emirleri.find((i) => i.is_id === 'I2').grup_id, '');

  // Sofor tumu ve aralik verse de normal gorunumu alir.
  const normal = idler(await durum(AUTH.A));
  assert.deepEqual(idler(await durum(AUTH.A, { tumu: true })), normal);
  assert.deepEqual(idler(await durum(AUTH.A, { baslangic: G.yarin })), normal);
  assert.ok(!JSON.stringify(await durum(AUTH.A, { tumu: true })).includes('grup_id'));
});

test('makinem only own', async () => {
  const a = (await durum(AUTH.A)).is_emirleri.find((i) => i.is_id === 'I1');
  const b = (await durum(AUTH.B)).is_emirleri.find((i) => i.is_id === 'I1');
  assert.deepEqual(a.makinem, { traktor_id: 'M001', ekipman_id: 'M002' });
  assert.deepEqual(b.makinem, { traktor_id: 'M003', ekipman_id: '' });
  // B'nin yanitinda A'nin secimi (M001 + M002) hicbir iste makinem olarak yok.
  const bMakinem = (await durum(AUTH.B)).is_emirleri.filter((i) => i.makinem).map((i) => i.makinem);
  assert.deepEqual(bMakinem, [{ traktor_id: 'M003', ekipman_id: '' }]);
  assert.equal((await durum(AUTH.B)).kullanici_adi, 'Ali');
});

test('konum older than 2 h dropped', async () => {
  const r = await durum(AUTH.A);
  assert.deepEqual(r.konumlar, [
    { sofor: 'Hakki', enlem: 40.4, boylam: 26.6, zaman: G.yarim_saat },
    { sofor: 'Bozuk', enlem: 1, boylam: 2, zaman: 'dun aksam' }, // cozulemeyen zaman: JS NaN > 2 yanlis, kalir
  ]);
});

test('no machine jobs: no makineler key', async () => {
  const r = await durum(AUTH.Y, { baslangic: G.dun });
  assert.ok(!('makineler' in r));
  assert.ok(r.is_emirleri.every((i) => !('planli_makineler' in i)));
});

test('tarlalar', async () => {
  const r = await tarlalar(AUTH.A);
  anahtarlar(r, [...IZINLI.tarlaYaniti, 'kopya_guncel'], 'tarla yaniti');
  assert.equal(r.kopya_guncel, false); // nabiz yok
  r.tarlalar.forEach((t) => anahtarlar(t, IZINLI.tarla, 'tarla'));
  assert.deepEqual(r.tarlalar, [
    { tarla_id: 'T2', ad: 'Dere', koy: 'Evrese', mahsul: 'Arpa', alan_da: 8, merkez: { enlem: 40.6, boylam: 26.8 },
      yol_tarifi_url: 'https://maps.example/2', geometri: { type: 'Polygon', coordinates: [[[1, 2], [3, 4], [1, 2]]] } },
    { tarla_id: 'T1', ad: 'Kuyu', koy: 'Evrese', mahsul: 'Buğday', alan_da: '12.5', merkez: { enlem: '', boylam: '' },
      yol_tarifi_url: '', geometri: null },
  ]);
  // surum: tarlalar jsonb metninin md5'inin ilk 16 karakteri (icerik degisince degisir).
  const [{ beklenen }] = await sor(db, 'select left(md5($1::jsonb::text), 16) as beklenen', [JSON.stringify(r.tarlalar)]);
  assert.equal(r.surum, beklenen);
  assert.match(r.surum, /^[0-9a-f]{16}$/);
  assert.deepEqual(await tarlalar(AUTH.Y), r);
  assert.deepEqual((await tarlalar(AUTH.I)).tarlalar, []);
});

test('degisiklik_no', async () => {
  const r = await cagir(AUTH.A, 'select api.degisiklik_no() as r');
  assert.equal(r.ok, true);
  assert.deepEqual(Object.keys(r.no).sort(), ['ayarlar', 'ekip', 'isler', 'konum', 'makineler', 'tarlalar']);
  assert.ok(Object.values(r.no).every((n) => typeof n === 'number' && n >= 1));
  assert.equal(r.kopya_guncel, false); // nabiz yok
  const bos = await cagir(AUTH.I, 'select api.degisiklik_no() as r');
  assert.deepEqual(bos, { ok: true, no: { tarlalar: 0, isler: 0, konum: 0, makineler: 0, ayarlar: 0, ekip: 0 }, kopya_guncel: false, kopya_guncel_yonetici: false });
});

test('farm separation', async () => {
  const r = await durum(AUTH.I);
  assert.equal(r.ok, true);
  assert.deepEqual(r.is_emirleri, []);
  assert.deepEqual(r.konumlar, []);
  assert.equal(r.kullanici_adi, 'Veli');
  assert.equal(r.yenileme_saniye, 20);
  assert.equal(r.okuma_kaynagi, 'sheet');
  // Baska ciftligin kimligini vermek de kendi ciftligini dondurur.
  assert.deepEqual((await durum(AUTH.I, { ciftlik: pilot })).is_emirleri, []);
});

test('other roles and strangers are refused', async () => {
  assert.deepEqual(await durum(AUTH.Z), { ok: false, hata: 'yetkisiz' });
  assert.deepEqual(await tarlalar(AUTH.Z), { ok: false, hata: 'yetkisiz' });
  assert.deepEqual(await durum('eeeeeeee-0000-0000-0000-0000000000ff'), { ok: false, hata: 'yetkisiz' });
});

test('member of two farms must choose', async () => {
  await kisiAuth('ikinci', YONETICI, null, 'Iso', 'yonetici');
  try {
    assert.deepEqual(await durum(AUTH.Y), { ok: false, hata: 'ciftlik_sec' });
    assert.equal((await durum(AUTH.Y, { ciftlik: pilot })).ok, true);
  } finally {
    await db.exec(`update isletme.uyelikler set aktif = false where kisi_id = '${YONETICI}'
      and ciftlik_id = (select ciftlik_id from isletme.ciftlikler where kod = 'ikinci')`);
  }
  assert.equal((await durum(AUTH.Y)).ok, true);
});

test('anon cannot call the read functions', async () => {
  for (const c of ['select api.durum()', 'select api.tarlalar()', 'select api.degisiklik_no()',
    "select api.golge_fark('durum', array['a'])", "select api.golge_ozet('pilot')"]) {
    await assert.rejects(kullaniciOlarak(db, null, (d) => sor(d, c)), /permission denied/, c);
  }
  await assert.rejects(kullaniciOlarak(db, AUTH.A, (d) => sor(d, "select api.golge_ozet('pilot')")), /permission denied/);
});

test('golge_fark stores paths only', async () => {
  const gf = (eylem, yollar) => cagir(AUTH.A, 'select api.golge_fark($1, $2::text[]) as r', [eylem, yollar]);
  assert.deepEqual(await gf('durum', ['is_emirleri[3].durum', 'konumlar']), { ok: true });
  const satirlar = await sor(db, 'select ciftlik_id, kisi_id, eylem, yollar, zaman is not null as z from isletme.golge_farklari');
  assert.deepEqual(satirlar, [{ ciftlik_id: pilot, kisi_id: SOFOR_A, eylem: 'durum', yollar: ['is_emirleri[3].durum', 'konumlar'], z: true }]);
  const yirmibir = Array.from({ length: 21 }, (_, i) => 'is_emirleri[' + i + ']');
  assert.deepEqual(await gf('durum', yirmibir), { ok: false, hata: 'yollar_gecersiz' });
  assert.equal((await gf('durum', yirmibir.slice(0, 20))).ok, true);
  assert.deepEqual(await gf('durum', ['a'.repeat(81)]), { ok: false, hata: 'yollar_gecersiz' });
  assert.deepEqual(await gf('durum', ['is_emirleri[0].plan_notu=Gizli not']), { ok: false, hata: 'yollar_gecersiz' });
  assert.deepEqual(await gf('sil', ['a']), { ok: false, hata: 'eylem_gecersiz' });
  assert.deepEqual(await gf('tarlalar', []), { ok: true });
  assert.equal((await sor(db, 'select count(*)::int as n from isletme.golge_farklari'))[0].n, 2);
  // Sofor tabloyu dogrudan okuyamaz.
  await assert.rejects(kullaniciOlarak(db, AUTH.A, (d) => sor(d, 'select * from isletme.golge_farklari')), /permission denied/);

  const oz = (kod) => servis(async (d) => (await sor(d, 'select api.golge_ozet($1) as r', [kod]))[0].r);
  assert.deepEqual(await oz('pilot'), { ok: true, son_24_saat: 2 });
  await db.exec("update isletme.golge_farklari set zaman = now() - interval '25 hours' where cardinality(yollar) = 2");
  assert.deepEqual(await oz('pilot'), { ok: true, son_24_saat: 1 });
  assert.deepEqual(await oz('ikinci'), { ok: true, son_24_saat: 0 });
  assert.deepEqual(await oz('yok'), { ok: false, hata: 'ciftlik_yok' });
});

test('inactive driver sees nothing', async () => {
  assert.equal((await durum(AUTH.B)).ok, true);
  await soforler('Hayır');
  try {
    assert.deepEqual(await durum(AUTH.B), { ok: false, hata: 'yetkisiz' });
    assert.deepEqual(await tarlalar(AUTH.B), { ok: false, hata: 'yetkisiz' });
    assert.deepEqual(await cagir(AUTH.B, "select api.golge_fark('durum', array['a']) as r"), { ok: false, hata: 'yetkisiz' });
  } finally {
    await soforler('Evet');
  }
});

test('kopya_guncel follows the copy state in durum, tarlalar and degisiklik_no', async () => {
  const uc = async () => [(await durum(AUTH.A)).kopya_guncel, (await tarlalar(AUTH.A)).kopya_guncel,
    (await cagir(AUTH.A, 'select api.degisiklik_no() as r')).kopya_guncel];
  const nabiz = (kirli) => servis((d) => sor(d, 'select api.ayna_nabiz($1, $2::text[])', ['pilot', kirli]));
  try {
    await nabiz([]);
    assert.deepEqual(await uc(), [true, true, true]);
    // Hizli basarisiz itme: sekme hemen kirli, her okuma yedege duser.
    await servis((d) => sor(d, "select api.ayna_kirli('pilot', array['Tarlalar'], null)"));
    assert.deepEqual(await uc(), [false, false, false]);
  } finally {
    await db.exec('update isletme.ayna_durumu set kirli = false');
    await db.exec('delete from isletme.nabiz');
  }
});
