// Esitlik (yonetici okumalari): ayni Sheet'ten gercek itme yoluyla (aynaKontrol) dolan kopya, dort okumada Apps Script'in
// yanitiyla ayni anahtar ve degerleri verir. Fark yalniz foto (Apps Script) ve kopya_guncel (kopya). Sheet: ortak/ayna-yonetici-veri.mjs.
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { yeniVeritabani, kullaniciOlarak, sor } from './yardimci.mjs';
import { yoneticiSheetKur } from './ortak/ayna-yonetici-veri.mjs';

const YONETICI = 'aaaaaaaa-0000-0000-0000-0000000000a1';
const AUTH = 'eeeeeeee-0000-0000-0000-0000000000a1';
const KIMLIK = { rol: 'yonetici', ad: 'Yonetici' };
const d = (x) => JSON.parse(JSON.stringify(x)); // doGet yaniti gibi JSON'a cevrilir

let db, o;

/** api fonksiyonunu servis rolu ile, parametre adlariyla cagirir (PostgREST gibi). */
async function servis(ad, govde) {
  const adlar = Object.keys(govde);
  const degerler = adlar.map((k) => (k === 'p_satirlar' ? JSON.stringify(govde[k]) : govde[k]));
  await db.exec('set role service_role');
  try {
    return (await sor(db, `select api.${ad}(${adlar.map((k, i) => `${k} => $${i + 1}`).join(', ')}) as r`, degerler))[0].r;
  } finally { await db.exec('reset role'); }
}
const kopya = (ifade, p = []) => kullaniciOlarak(db, AUTH, async (x) => (await sor(x, `select api.${ifade} as r`, p))[0].r);

before(async () => {
  o = yoneticiSheetKur();
  assert.deepEqual(d(o.g.aynaKontrol()), { ok: true });
  const itilen = o.cagrilar.filter((c) => c.ad !== 'ayna_nabiz');
  assert.deepEqual(itilen.map((c) => c.govde.p_sekme), d(o.g.aynaTumSekmeler_()));
  assert.deepEqual(itilen.filter((c) => c.ad === 'ayna_hassas_yaz').map((c) => c.govde.p_sekme), ['Servisler', 'Tarla_Kadastro']);
  assert.deepEqual(o.cagrilar.at(-1), { ad: 'ayna_nabiz', govde: { p_ciftlik_kod: 'pilot', p_kirli: [] } });

  db = await yeniVeritabani();
  for (const c of o.cagrilar) {
    const r = await servis(c.ad, c.govde);
    assert.equal(r.ok, true, `${c.ad} ${c.govde.p_sekme}: ${JSON.stringify(r)}`);
  }
  const kisi = { p_ciftlik_kod: 'pilot', p_kisi_id: YONETICI };
  assert.equal((await servis('kisi_auth', { ...kisi, p_auth_id: null, p_ad: 'Iso', p_rol: 'yonetici' })).ok, true);
  assert.equal((await servis('kisi_auth', { ...kisi, p_auth_id: AUTH, p_ad: null, p_rol: null })).ok, true);
});

/** Kopya guncel olmali; kopya_guncel cikarilinca iki yanit ayni. Donus: Apps Script yaniti. */
function esit(apps, k, ad) {
  assert.equal(apps.ok, true, ad);
  assert.equal(apps.yonetici_okuma_kaynagi, 'golge', ad); // Ayarlar'daki deger; kopyada da ayni olmali
  assert.ok(!('kopya_guncel' in apps), ad);
  assert.equal(k.kopya_guncel, true, ad);
  delete k.kopya_guncel;
  assert.deepEqual(k, apps, ad);
  return apps;
}

test('makine_listesi equals Apps Script (foto haric)', async () => {
  const apps = d(o.g.eylemMakineListesi_());
  for (const m of apps.makineler) {
    assert.ok(m.foto, m.makine_id);
    delete m.foto;
  }
  esit(apps, await kopya('makine_listesi()'), 'makine_listesi');

  // Esitlik bos listede anlamsiz olur: her kural gercekten calismis mi.
  assert.deepEqual(apps.makineler.map((m) => m.makine_id), ['M003', 'M001', 'M004', 'M002', 'M005', 'M006', 'M007']);
  assert.deepEqual(apps.makineler.map((m) => [m.son_saat, m.son_saat_tarihi, m.tahmini_saat]),
    [[470, o.gun(-10), 475], [null, '', null], [null, '', null], [null, '', null], [null, '', null], [3210.5, o.gun(-400), null], [null, '', null]]);
  assert.deepEqual(apps.ekipman_turleri.slice(8), ['Silaj', 'Çapa']);
  assert.deepEqual(apps.servisler.map((s) => [s.servis_id, s.telefon, s.kisiler.length]), [['S002', '0500 000 00 00', 2], ['S001', '5000000002', 0]]);
  const bakim = Object.fromEntries(apps.yaklasanlar.map((y) => [y.plan_id || `${y.tur} ${y.makine_id}`, y]));
  assert.deepEqual(Object.fromEntries(Object.entries(bakim).map(([k, y]) => [k, y.durum])), {
    P0001: 'yaklasiyor', P0002: 'yaklasiyor', P0003: 'yaklasiyor', P0004: 'yaklasiyor', P0007: 'geldi', P0008: 'bilinmiyor', P0010: 'sonra',
    'sigorta M003': 'geldi', 'muayene M003': 'yaklasiyor', 'garanti M003': 'sonra', 'sigorta M001': 'sonra', 'muayene M004': 'geldi',
  });
  assert.deepEqual([bakim.P0001.kalan_saat, bakim.P0002.kalan_saat, bakim.P0004.kalan_dekar, bakim.P0007.kalan_saat], [5, 35, 55, -120]);
  assert.deepEqual(apps.yaklasanlar.filter((y) => y.anlatim).map((y) => y.plan_id).sort(), ['P0001', 'P0004']);
});

test('bakim_ozet equals Apps Script', async () => {
  assert.equal(esit(d(o.g.eylemBakimOzet_()), await kopya('bakim_ozet()'), 'bakim_ozet').sayi, 8);
});

test('is_secenekleri equals Apps Script', async () => {
  const apps = esit(d(o.g.eylemIsSecenekleri_()), await kopya('is_secenekleri()'), 'is_secenekleri');
  assert.deepEqual(apps.is_turleri, [{ is_turu: 'Sürüm', girdi_gerekir: false }, { is_turu: 'Ekim', girdi_gerekir: true },
    { is_turu: 'İlaçlama', girdi_gerekir: true }]);
  assert.deepEqual(apps.girdiler.map((x) => [x.ad, x.kategori]), [['DAP', 'Gübre'], ['İlaç', 'Herbisit']]);
  assert.deepEqual(apps.soforler, ['Veli', 'Hakkı', 'Ali']);
  assert.deepEqual(apps.makineler.map((m) => m.makine_id), ['M003', 'M001', 'M004', 'M002', 'M007']);
});

test('tarla_isleri equals Apps Script: adi degisen, adasiz, pasif, bilinmeyen ve bos tarla', async () => {
  const beklenen = {
    T001: [['IE-11', 'IE-9', 'IE-10', 'IE-14', 'IE-12'], { ada: '101', parsel: '7' }],
    T002: [['IE-15'], { ada: '', parsel: '' }],
    T003: [['IE-16'], { ada: '55', parsel: '3/A' }],
    ' T001 ': [['IE-11', 'IE-9', 'IE-10', 'IE-14', 'IE-12'], { ada: '101', parsel: '7' }],
    T999: [[], null],
  };
  for (const [id, [isler, kadastro]] of Object.entries(beklenen)) {
    const apps = esit(d(o.g.eylemTarlaIsleri_({ tarla_id: id }, KIMLIK)), await kopya('tarla_isleri($1)', [id]), id);
    assert.deepEqual([apps.isler.map((i) => i.is_id), apps.kadastro], [isler, kadastro], id);
  }
  const bos = d(o.g.eylemTarlaIsleri_({ tarla_id: '' }, KIMLIK));
  assert.deepEqual(bos, { ok: false, hata: 'tarla_gerekli' });
  assert.deepEqual(await kopya('tarla_isleri($1)', ['']), bos);
});

test('ekipman turleri same constant', async () => {
  const oneriler = d(o.g.EKIPMAN_TURU_ONERILERI);
  assert.equal(oneriler.length, 8);
  assert.deepEqual((await kopya('makine_listesi()')).ekipman_turleri.slice(0, 8), oneriler);
});
