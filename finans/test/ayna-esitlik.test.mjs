// Esitlik: ayni Sheet'ten itilen kopya (api.durum / api.tarlalar) Apps Script'in kendi yanitiyla
// (eylemDurum_ / eylemTarlalar_) ayni anahtar ve degerleri verir. Fark yalniz sunucu_zamani (durum),
// kopya_guncel (ikisi) ve surum (tarlalar). Yukler aynaSatirlari_ ile sahte Sheet'ten uretilir; elle kopya yok.
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import vm from 'node:vm';
import { yeniVeritabani, kullaniciOlarak, sor } from './yardimci.mjs';

const require = createRequire(import.meta.url);
const { ortamKur } = require('../../apps-script/test/sahte-sheet.js');

const SOFOR_A = 'aaaaaaaa-0000-0000-0000-00000000000a'; // Hakkı
const SOFOR_B = 'aaaaaaaa-0000-0000-0000-00000000000b'; // Ali
const YONETICI = 'aaaaaaaa-0000-0000-0000-0000000000a1';
const AUTH = { A: 'eeeeeeee-0000-0000-0000-00000000000a', B: 'eeeeeeee-0000-0000-0000-00000000000b',
  Y: 'eeeeeeee-0000-0000-0000-0000000000a1' };
const KIMLIK = { A: { rol: 'sofor', ad: 'Hakkı' }, B: { rol: 'sofor', ad: 'Ali' }, Y: { rol: 'yonetici', ad: 'Yonetici' } };
const d = (x) => JSON.parse(JSON.stringify(x)); // doGet yaniti gibi JSON'a cevrilir

// Sahte Utilities.formatDate saat dilimini yok sayar (UTC). Burada gercek dilimle bicimlenir; boylece
// Apps Script "bugun"u ve zaman metinleri SQL'in Istanbul gunuyle her saatte ayni olur. Uretim koduna dokunulmaz.
function bicimle(tarih, tz, bicim) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit',
    day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' })
    .formatToParts(tarih).map((x) => [x.type, x.value]));
  const gun = p.year + '-' + p.month + '-' + p.day;
  if (bicim === 'yyyy-MM-dd') return gun;
  if (bicim === "yyyy-MM-dd'T'HH:mm:ss") return gun + 'T' + p.hour + ':' + p.minute + ':' + p.second;
  throw new Error('test: bilinmeyen bicim ' + bicim);
}
const IST = 'Europe/Istanbul';
const gunKaydir = (gun, n) => new Date(Date.parse(gun + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10);

let db, o, G, D;

async function servis(fn) {
  await db.exec('set role service_role');
  try { return await fn(db); } finally { await db.exec('reset role'); }
}
const servisCagir = (sql, p) => servis(async (x) => (await sor(x, sql, p))[0].r);
const kisiAuth = (...a) => servisCagir('select api.kisi_auth($1, $2, $3, $4, $5) as r', ['pilot', ...a]);
const cagir = (auth, sql, p = []) => kullaniciOlarak(db, auth, async (x) => (await sor(x, sql, p))[0].r);
const sqlDurum = (auth, a = {}) => cagir(auth, 'select api.durum(p_tumu => $1, p_baslangic => $2, p_bitis => $3) as r',
  [a.tumu ?? false, a.baslangic ?? null, a.bitis ?? null]);
const sqlTarlalar = (auth) => cagir(auth, 'select api.tarlalar() as r');
// Apps Script parametreleri URL'den metin gelir (tumu=1).
const asDurum = (kim, a = {}) => {
  const p = {};
  if (a.tumu) p.tumu = '1';
  if (a.baslangic) p.baslangic = a.baslangic;
  if (a.bitis) p.bitis = a.bitis;
  return d(o.g.eylemDurum_(p, KIMLIK[kim]));
};

function sheetKur() {
  o = ortamKur();
  const g = o.g;
  g.Utilities.formatDate = bicimle;
  g.Utilities.DigestAlgorithm = { MD5: 'MD5' };
  g.Utilities.computeDigest = () => [0];
  g.Utilities.base64EncodeWebSafe = () => 'surum-test-disi-xxxxxxxx';
  const GDate = vm.runInContext('Date', g); // hucre tarihleri betik baglaminin Date'i olmali
  const simdi = Date.now();
  const bugun = bicimle(new Date(simdi), IST, 'yyyy-MM-dd');
  G = { bugun, dun: gunKaydir(bugun, -1), onceki: gunKaydir(bugun, -2), yarin: gunKaydir(bugun, 1) };
  // Tarih hucresi: o gunun Istanbul gece yarisi; zaman hucresi: Istanbul duvar saati.
  const gunH = (gun) => new GDate(gun + 'T00:00:00+03:00');
  const anH = (gun, saat) => new GDate(gun + 'T' + saat + '+03:00');
  const once = (dk) => new GDate(simdi - dk * 60000);
  D = { gunH, anH };

  o.sekme('Tarlalar', [
    // Adi Sheet'te degistirilmis tarla: is emri eski adi tasir ama tarla_id ile baglidir.
    { tarla_id: 'T001', ad: 'Kuyu Başı', kaynak_ad: 'Kuyu', mahsul: 'Buğday', koy: 'Evreşe', ada: '101', parsel: '7',
      alan_da: 12.5, merkez_enlem: 40.61, merkez_boylam: 26.83, yol_tarifi_url: 'https://maps.example/1',
      geometri: '{"type":"Polygon","coordinates":[[[26.8,40.6],[26.81,40.6],[26.81,40.61],[26.8,40.6]]]}',
      aktif: 'Evet', ic_not: 'GIZLI' },
    { tarla_id: 'T002', ad: 'Dere', mahsul: 'Arpa', koy: 'Evreşe', alan_da: 8, aktif: 'Evet' },
    { tarla_id: 'T003', ad: 'Eski', alan_da: 3, aktif: 'Hayır' },
    { tarla_id: 'T004', ad: 'Bozuk', alan_da: '5', geometri: '{bozuk', aktif: 'Evet' },
  ]);
  // Elle eklenmis tekrar anahtarlar (Gübreleme, Üre): iki tarafta da son satir kazanir.
  o.sekme('Is_Turleri', [{ is_turu: 'Gübreleme', kisaltma: 'GX' }, { is_turu: 'Sürüm', kisaltma: '' },
    { is_turu: 'İlaçlama', kisaltma: 'İL' }, { is_turu: 'Gübreleme', kisaltma: 'GB' }]);
  o.sekme('Girdiler', [{ girdi_adi: 'Üre', birim: 'lt' }, { girdi_adi: 'İlaç', birim: 'lt' }, { girdi_adi: 'Üre', birim: 'kg' }]);
  o.sekme('Is_Emirleri', [
    { is_id: 'IE-0001', tarla: 'Kuyu', tarla_id: 'T001', planlanan_tarih: gunH(G.bugun), is_turu: 'Gübreleme', alan_da: 12.5,
      girdi_1: 'Üre', doz_1: 10, girdi_2: 'Fosfor', doz_2: '', girdi_3: 'İlaç', doz_3: 0.15, plan_notu: 'dikkat',
      durum: 'Yapılacak', su_lt_da: 20, planli_makineler: 'M001, M002', ic_not: 'GIZLI' },
    { is_id: 'IE-0002', tarla: 'Dere', planlanan_tarih: gunH(G.yarin), is_turu: 'Sürüm', alan_da: 8, durum: 'Yapılacak' },
    { is_id: 'IE-0003', tarla: 'Dere', tarla_id: 'T002', planlanan_tarih: gunH(G.dun), is_turu: 'Sürüm', durum: 'İptal' },
    { is_id: 'IE-0004', tarla: 'Dere', tarla_id: 'T002', planlanan_tarih: gunH(G.dun), durum: 'Tamamlandı',
      tamamlayan: 'Ali', tamamlanma_zamani: anH(G.dun, '10:00:00') },
    { is_id: 'IE-0005', tarla: 'Kuyu Başı', planlanan_tarih: gunH(G.dun), is_turu: 'Gübreleme', alan_da: 12.5,
      girdi_1: 'Üre', doz_1: 'x', durum: 'Tamamlandı', tamamlayan: 'Hakkı', tamamlanma_zamani: anH(G.bugun, '00:05:00'),
      sofor_notu: 'bitti', su_lt_da: '20,5', hava_durumu: 'Açık', hava_sicaklik_c: 12.3, hava_ruzgar_kmh: 10,
      hava_ruzgar_yonu: 'KD', hava_hamle_kmh: 20, hava_yagis_mm: 0, hava_nem_yuzde: 60 },
    { is_id: 'IE-0006', tarla: 'Dere', planlanan_tarih: 'yarın', is_turu: 'Sürüm', durum: 'Yapılacak' },
    { is_id: 'IE-0007', tarla: 'Bozuk', planlanan_tarih: gunH(G.onceki), bitis_tarihi: gunH(G.yarin), is_turu: 'Sürüm',
      alan_da: 5, durum: 'Başlandı', ilerleme_yuzde: 40, baslayanlar: 'Ali', baslama_zamani: anH(G.onceki, '08:00:00') },
    { is_id: 'IE-0008', planlanan_tarih: '', durum: '' },
    { is_id: 'IE-0009', tarla: 'Kuyu', planlanan_tarih: gunH(G.bugun), is_turu: 'İlaçlama', alan_da: 12.5, durum: 'Yarım kaldı',
      ilerleme_yuzde: 60, baslayanlar: 'Hakkı, Ali', baslama_zamani: 'sabah', girdi_1: 'İlaç', doz_1: 0.2 },
    { is_id: 'IE-0010', tarla: 'Dere', planlanan_tarih: gunH(G.dun), durum: 'Tamamlandı', tamamlanma_zamani: 'dün' },
    // Saat tahmini icin: dun M001 ile 350 da ilaclama (35 da/saat = 10 saat).
    { is_id: 'IE-0011', tarla: 'Dere', tarla_id: 'T002', planlanan_tarih: gunH(G.dun), is_turu: 'İlaçlama', alan_da: 350,
      durum: 'Tamamlandı', tamamlayan: 'Hakkı', tamamlanma_zamani: anH(G.dun, '16:00:00'), planli_makineler: 'M001' },
  ]);
  o.sekme('Kayitlar', [
    { is_id: 'IE-0001', eylem: 'is_olustur', istemci_islem_id: 'G1' },
    { is_id: 'IE-0007', eylem: 'is_olustur', istemci_islem_id: 'G1' },
    { is_id: 'IE-0007', eylem: 'yonetici_basla' },
    { is_id: 'IE-0005', eylem: 'basla' }, { is_id: 'IE-0005', eylem: 'tamamla' },
    { is_id: 'IE-0004', eylem: 'yonetici_tamamla' }, { is_id: 'IE-0004', eylem: 'geri_al' },
    { is_id: 'IE-0004', eylem: 'tamamla' },
  ]);
  o.sekme('Soforler', [
    { ad: 'Hakkı', telefon: '05000000000', token: 'gizli-token-a', aktif: 'Evet', kod: '1234', kisi_id: SOFOR_A },
    { ad: 'Ali', telefon: '05000000001', token: 'gizli-token-b', aktif: 'Evet', kod: '5678', not: 'n', kisi_id: SOFOR_B },
  ]);
  o.sekme('Konumlar', [
    { sofor: 'Hakkı', enlem: 40.4, boylam: 26.6, dogruluk_m: 9, zaman: once(30) },
    { sofor: 'Ali', enlem: 40.5, boylam: 26.7, dogruluk_m: 12, zaman: once(180) },
  ]);
  o.sekme('Ayarlar', [
    { anahtar: 'yonetici_eposta', deger: 'x@y.z' }, { anahtar: 'yenileme_saniye', deger: '30' },
    { anahtar: 'konum_saniye', deger: '60' }, { anahtar: 'okuma_kaynagi', deger: 'golge' },
  ]);
  const makine = (id, ad, tur, ek) => ({ makine_id: id, ad, tur, durum: 'Çalışıyor', aktif: 'Evet',
    sayac: tur === 'Traktör' ? 'saat' : 'dekar', seri_no: 'GIZLI-SERI', plaka: 'GIZLI-PLAKA', ic_not: 'GIZLI', ...ek });
  o.sekme('Makineler', [makine('M001', 'MF 5455', 'Traktör'), makine('M002', 'Gübre serpme', 'Ekipman'),
    makine('M003', 'NH', 'Traktör'), makine('M004', 'Eski', 'Traktör', { durum: 'Satıldı' }),
    makine('M005', 'Pasif', 'Traktör', { aktif: 'Hayır' })]);
  // M001 iki sofor tarafindan ayni iste kullanildi.
  o.sekme('Is_Makineleri', [
    { is_id: 'IE-0001', sofor: 'Hakkı', traktor_id: 'M001', ekipman_id: 'M002' },
    { is_id: 'IE-0001', sofor: 'Ali', traktor_id: 'M003', ekipman_id: '' },
    { is_id: 'IE-0011', sofor: 'Hakkı', traktor_id: 'M001', ekipman_id: '' },
  ]);
  // M001: 400 saatlik bakima tahmini 20 saat kaldi -> saat sorulur (bakima_kalan_saat). M003: hic okuma yok -> sorulur.
  o.sekme('Saat_Okumalari', [
    { okuma_id: 'O1', zaman: once(30 * 1440), makine_id: 'M001', saat: 100, giren: 'Y', kaynak: 'elle' },
    { okuma_id: 'O2', zaman: once(7 * 1440), makine_id: 'M001', saat: 470, giren: 'Y', kaynak: 'elle' },
  ]);
  o.sekme('Bakim_Planlari', [{ plan_id: 'P0001', makine_id: 'M001', bakim_adi: 'Yağ', aralik_saat: 400, onayli: 'Evet', aktif: 'Evet' }]);
  o.sekme('Is_Hizlari', [{ is_turu: 'İlaçlama', alt_tur: '', dekar_saat: 35 }]);
  ['Bakim_Kayitlari', 'Servisler', 'Makine_Belgeleri'].forEach((ad) => o.sekme(ad, []));
}

before(async () => {
  sheetKur();
  db = await yeniVeritabani();
  // Her sekme Apps Script'in kendi yukuyle itilir (Soforler once: kisi + uyelik).
  const sekmeler = ['Soforler', ...Object.keys(o.g.AYNA_SEKMELERI).filter((s) => s !== 'Soforler'), 'Saat_Sorulari'];
  for (const sekme of sekmeler) {
    const satirlar = d(o.g.aynaSatirlari_(sekme));
    const r = await servisCagir('select api.ayna_yaz($1, $2, $3::jsonb, $4) as r', ['pilot', sekme, JSON.stringify(satirlar), Date.now()]);
    assert.equal(r.ok, true, sekme + ' itmesi: ' + JSON.stringify(r));
  }
  for (const [id, auth] of [[SOFOR_A, AUTH.A], [SOFOR_B, AUTH.B]]) assert.deepEqual(await kisiAuth(id, auth, null, null), { ok: true });
  await kisiAuth(YONETICI, null, 'Iso', 'yonetici');
  assert.deepEqual(await kisiAuth(YONETICI, AUTH.Y, null, null), { ok: true });
});

// durum: iki tarafta da okuma_kaynagi var ve ayni; sunucu_zamani ikisinde, kopya_guncel yalniz kopyada.
async function durumEsit(kim, a = {}) {
  const apps = asDurum(kim, a);
  const kopya = await sqlDurum(AUTH[kim], a);
  const ad = kim + ' ' + JSON.stringify(a);
  assert.equal(apps.ok, true, ad);
  assert.ok('okuma_kaynagi' in apps && 'okuma_kaynagi' in kopya, ad + ': okuma_kaynagi');
  assert.equal(kopya.okuma_kaynagi, apps.okuma_kaynagi, ad);
  assert.ok('sunucu_zamani' in apps && 'sunucu_zamani' in kopya && 'kopya_guncel' in kopya, ad);
  assert.ok(!('kopya_guncel' in apps), ad);
  for (const k of ['sunucu_zamani', 'kopya_guncel']) { delete apps[k]; delete kopya[k]; }
  assert.deepEqual(kopya, apps, ad);
  return apps;
}
const idler = (r) => r.is_emirleri.map((i) => i.is_id);

test('fixture exercises the cases', () => {
  // Esitlik bos listede anlamsiz olur: once fixture'in gercekten dolu oldugunu gor.
  const a = asDurum('A');
  assert.deepEqual(idler(a), ['IE-0001', 'IE-0005', 'IE-0007', 'IE-0008', 'IE-0009']);
  assert.equal(a.okuma_kaynagi, 'golge');
  assert.deepEqual(a.is_emirleri[0].makinem, { traktor_id: 'M001', ekipman_id: 'M002' });
  assert.equal(a.is_emirleri[0].tarla_id, 'T001');
  assert.equal(a.is_emirleri[0].kisaltma, 'GB'); // tekrar is_turu: son satir
  assert.equal(a.is_emirleri[0].girdiler[0].birim, 'kg'); // tekrar girdi_adi: son satir
  assert.deepEqual(a.konumlar.map((k) => k.sofor), ['Hakkı']);
  const m001 = a.makineler.find((m) => m.makine_id === 'M001');
  assert.deepEqual([m001.saat_sor, m001.son_saat, m001.bakima_kalan_saat], [true, 470, 20]);
  const m003 = a.makineler.find((m) => m.makine_id === 'M003');
  assert.deepEqual([m003.saat_sor, m003.son_saat, m003.son_saat_tarihi], [true, null, '']);
  const tumu = asDurum('Y', { tumu: true });
  assert.equal(tumu.is_emirleri.length, 11);
  assert.deepEqual(tumu.is_emirleri.find((i) => i.is_id === 'IE-0007').baslama_kaynagi, 'yonetici');
  assert.deepEqual(tumu.is_emirleri.find((i) => i.is_id === 'IE-0004').tamamlama_kaynagi, 'sofor');
  assert.equal(tumu.is_emirleri.find((i) => i.is_id === 'IE-0002').tarla_id, 'T002');
});

test('durum: driver A equals Apps Script', async () => {
  await durumEsit('A');
  await durumEsit('A', { tumu: true });
  await durumEsit('A', { baslangic: G.yarin, bitis: G.yarin });
});

test('durum: driver B equals Apps Script (own machine choice only)', async () => {
  const r = await durumEsit('B');
  assert.deepEqual(r.is_emirleri[0].makinem, { traktor_id: 'M003', ekipman_id: '' });
  assert.equal(r.kullanici_adi, 'Ali');
});

test('durum: manager default view equals Apps Script', async () => {
  const r = await durumEsit('Y');
  assert.equal(r.sheet_url, 'url');
  assert.deepEqual(r.makineler.map((m) => m.makine_id), ['M001', 'M002', 'M003', 'M004', 'M005']);
});

test('durum: manager tumu equals Apps Script', async () => {
  const r = await durumEsit('Y', { tumu: true });
  assert.equal(r.is_emirleri.length, 11);
});

test('durum: manager date ranges equal Apps Script', async () => {
  assert.deepEqual(idler(await durumEsit('Y', { baslangic: G.dun })).sort(),
    ['IE-0003', 'IE-0004', 'IE-0005', 'IE-0007', 'IE-0010', 'IE-0011']);
  assert.deepEqual(idler(await durumEsit('Y', { baslangic: G.yarin, bitis: G.yarin })).sort(), ['IE-0002', 'IE-0007']);
  assert.ok(idler(await durumEsit('Y', { baslangic: G.onceki, bitis: G.bugun })).length >= 8);
});

test('tarlalar equals Apps Script for every role', async () => {
  for (const kim of ['A', 'B', 'Y']) {
    const apps = d(o.g.eylemTarlalar_(KIMLIK[kim]));
    const kopya = await sqlTarlalar(AUTH[kim]);
    assert.ok('surum' in apps && 'surum' in kopya && 'kopya_guncel' in kopya, kim);
    assert.ok(!('kopya_guncel' in apps), kim);
    for (const k of ['surum', 'kopya_guncel']) { delete apps[k]; delete kopya[k]; }
    assert.deepEqual(kopya, apps, kim);
    assert.deepEqual(kopya.tarlalar.map((t) => t.tarla_id), ['T001', 'T002', 'T004'], kim);
  }
});
