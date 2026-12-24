// Kayit yeri anahtari (sheet | gecis | vt) ve veritabani gecidi (13-copy.md, 01-platform-api.md).
const test = require('node:test');
const assert = require('node:assert');
const { createHash } = require('node:crypto');
const { ortamKur } = require('./sahte-sheet');

const sha = (s) => createHash('sha256').update(s, 'utf8').digest('hex');
const YT = 'yonetici-anahtari-uzun-deger', DT = 'deneme-yonetici-anahtari-uzun';
const KISI = 'aaaaaaaa-0000-0000-0000-0000000000a1', DKISI = 'aaaaaaaa-0000-0000-0000-0000000000b1', SKISI = 'aaaaaaaa-0000-0000-0000-00000000000a';

function kur(yer, ek = {}) {
  const o = ortamKur();
  const { g, sekme } = o;
  const ozellik = { SUPABASE_URL: 'https://x.test', SUPABASE_SERVICE_KEY: 'sb_secret_x', YONETICI_TOKEN: YT, YONETICI_KISI_ID: KISI, DENEME_YONETICI_TOKEN: DT, DENEME_YONETICI_KISI_ID: DKISI, ...ek };
  if (yer) ozellik.KAYIT_YERI = yer;
  g.PropertiesService = { getScriptProperties: () => ({ getProperty: (k) => ozellik[k] ?? null, getProperties: () => ({ ...ozellik }), setProperty: (k, v) => { ozellik[k] = String(v); }, deleteProperty: (k) => { delete ozellik[k]; } }) };
  g.CacheService = { getScriptCache: () => ({ get: () => null, put() {}, remove() {} }) };
  g.ContentService = { MimeType: { JSON: 'json' }, createTextOutput: (s) => ({ setMimeType: () => s }) };
  const gunluk = [];
  g.Logger = { log: (...a) => gunluk.push(a.join(' ')) };
  g.console = { log: (...a) => gunluk.push(a.join(' ')), error: (...a) => gunluk.push(a.join(' ')) };
  g.Utilities.DigestAlgorithm = { MD5: 'md5', SHA_256: 'sha256' };
  g.Utilities.Charset = { UTF_8: 'utf8' };
  g.Utilities.computeDigest = (alg, s) => [...createHash(alg).update(s, 'utf8').digest()].map((b) => (b > 127 ? b - 256 : b));
  g.Utilities.getUuid = () => require('node:crypto').randomUUID();
  g.Utilities.newBlob = (veri, tip, ad) => ({ veri, tip, ad });
  g.Utilities.base64Decode = (s) => 'cozulmus:' + s;
  g.Utilities.base64Encode = (b) => 'kodlu:' + b;
  const dosyalar = [];
  const klasor = { getFoldersByName: () => ({ hasNext: () => true, next: () => klasor }), createFile: (blob) => { const f = { blob, cop: false, getId: () => 'dosya-' + dosyalar.length, setTrashed(x) { f.cop = x; } }; dosyalar.push(f); return f; } };
  g.DriveApp = { getRootFolder: () => klasor, getFolderById: () => klasor, getFileById: (id) => ({ getBlob: () => ({ getContentType: () => 'image/jpeg', getBytes: () => id }) }) };
  const cagrilar = [], yanitlar = {};
  g.UrlFetchApp = { fetch(url, s) {
    const c = { yol: url.replace('https://x.test', ''), ad: url.split('/rpc/')[1], govde: s && s.payload ? JSON.parse(s.payload) : {} };
    cagrilar.push(c);
    const y = yanitlar[c.ad] ?? yanitlar[c.yol];
    const r = typeof y === 'function' ? y(c.govde) : y;
    return { getResponseCode: () => (r === undefined ? 500 : 200), getContentText: () => JSON.stringify(r ?? {}) };
  } };
  sekme('Soforler', [{ ad: 'Hakkı', token: 'sofor-anahtari', aktif: 'Evet', kod: '0427', kisi_id: SKISI }]);
  sekme('Is_Emirleri', [{ is_id: 'IE-1', tarla: 'Dere', is_turu: 'Ekim', durum: 'Yapılacak' }]);
  sekme('Is_Turleri', [{ is_turu: 'Ekim' }]);
  ['Tarlalar', 'Kayitlar', 'Konumlar', 'Girdiler', 'Ayarlar', 'Makineler', 'Is_Makineleri', 'Servisler', 'Saat_Okumalari', 'Bakim_Planlari', 'Bakim_Kayitlari', 'Is_Hizlari', 'Makine_Belgeleri', 'Bakim_Anlatimlari'].forEach((s) => sekme(s, []));
  const get = (p) => JSON.parse(g.doGet({ parameter: p })), post = (p) => JSON.parse(g.doPost({ postData: { contents: JSON.stringify(p) } }));
  return Object.assign(o, { ozellik, cagrilar, yanitlar, gunluk, dosyalar, get, post, sheet: () => JSON.stringify(Object.fromEntries(Object.entries(o.sayfalar).map(([k, v]) => [k, v.d]))) });
}
const basla = { action: 'basla', token: 'sofor-anahtari', is_id: 'IE-1', istemci_islem_id: 'x-1' };

test('sheet: bugunku yol, veritabanina gidilmez; bilinmeyen deger de sheet sayilmaz', () => {
  const o = kur('sheet');
  assert.strictEqual(o.get({ action: 'durum', token: 'sofor-anahtari' }).ok, true);
  assert.strictEqual(o.post(basla).ok, true);
  assert.strictEqual(o.oku('Is_Emirleri', 1, 'durum'), 'Başlandı');
  assert.ok(!o.cagrilar.some((c) => c.ad === 'eylem_adina'));
  assert.strictEqual(kur().get({ action: 'durum', token: 'sofor-anahtari' }).ok, true, 'ozellik yoksa sheet');
  assert.strictEqual(kur('bozuk').post(basla).hata, 'sunucu_hatasi');
});

test('gecis: okuma surer, yazma ve elle duzenleme bekler, Sheet degismez', () => {
  const o = kur('gecis', { DENEME_YONETICI_TOKEN: null }), once = o.sheet();
  assert.strictEqual(o.get({ action: 'durum', token: 'sofor-anahtari' }).ok, true);
  assert.deepStrictEqual(o.post(basla), { ok: false, hata: 'sunucu_yogun' });
  assert.deepStrictEqual(o.post({ action: 'is_iptal', token: YT, is_id: 'IE-1' }), { ok: false, hata: 'sunucu_yogun' });
  assert.deepStrictEqual(o.post({ ...basla, token: 'yanlis' }), { ok: false, hata: 'yetkisiz' });
  o.g.onEdit({ range: o.sayfalar.Is_Emirleri.getRange(2, 1) });
  for (const f of ['aynaKontrol', 'aynaGeceKarsilastir', 'gunSonuRaporuGonder', 'bakimUyarisiGonder', 'gunlukMahsulYenile', 'havaDoldur']) o.g[f]();
  o.g.aynaDuzenlendi({ range: o.sayfalar.Is_Emirleri.getRange(2, 1) });
  assert.strictEqual(o.sheet(), once);
  assert.deepStrictEqual(o.cagrilar, []);
});

test('gecis: kilit beklerken anahtar degisirse yazma yapilmaz', () => {
  const o = kur('sheet'), once = o.sheet();
  o.kilit.beklerken = () => { o.ozellik.KAYIT_YERI = 'gecis'; };
  assert.deepStrictEqual(o.post(basla), { ok: false, hata: 'sunucu_yogun' });
  assert.strictEqual(o.sheet(), once);
});

test('vt: okuma ve yazma kisinin ozetiyle veritabanina gider; anahtar, kod ve govde loglanmaz', () => {
  const o = kur('vt'), once = o.sheet();
  o.yanitlar.eylem_adina = (g) => ({ ok: true, eylem: g.p_eylem });
  assert.deepStrictEqual(o.post(basla), { ok: true, eylem: 'basla' });
  assert.deepStrictEqual(o.cagrilar[0].govde, { p_ciftlik_kod: 'pilot', p_token_ozet: sha('sofor-anahtari'), p_kisi: null, p_eylem: 'basla', p_params: { is_id: 'IE-1', istemci_islem_id: 'x-1' } });
  assert.deepStrictEqual(o.get({ action: 'durum', token: YT, tumu: '1' }), { ok: true, eylem: 'durum' });
  assert.deepStrictEqual(o.cagrilar[1].govde, { p_ciftlik_kod: 'pilot', p_token_ozet: null, p_kisi: KISI, p_eylem: 'durum', p_params: { tumu: '1' } });
  assert.deepStrictEqual(o.get({ action: 'listeler', token: YT }), { ok: true, eylem: 'listeler' });
  assert.deepStrictEqual(o.get(basla), { ok: false, hata: 'yontem_hatali' });
  assert.deepStrictEqual(o.get({ action: 'yok', token: YT }), { ok: false, hata: 'bilinmeyen_eylem' });
  assert.deepStrictEqual(o.get({ action: 'toString', token: YT }), { ok: false, hata: 'bilinmeyen_eylem' });
  assert.deepStrictEqual(o.get({ action: 'durum' }), { ok: false, hata: 'yetkisiz' });
  assert.strictEqual(o.cagrilar.length, 3);
  assert.strictEqual(o.sheet(), once);
  assert.ok(!JSON.stringify(o.cagrilar).includes('sofor-anahtari') && !o.gunluk.join().match(/anahtari|IE-1|0427/));
});

test('vt: veritabanina ulasilamazsa ya da ciftlik henuz gecmediyse telefon istegi saklar', () => {
  const o = kur('vt');
  assert.deepStrictEqual(o.post(basla), { ok: false, hata: 'sunucu_yogun' });
  o.yanitlar.eylem_adina = { ok: false, hata: 'kayit_yeri' };
  assert.deepStrictEqual(o.post(basla), { ok: false, hata: 'sunucu_yogun' });
  o.yanitlar.eylem_adina = { ok: false, hata: 'is_bulunamadi' };
  assert.deepStrictEqual(o.post(basla), { ok: false, hata: 'is_bulunamadi' });
});

test('vt: giris; anahtari Apps Script uretir, veritabanina yalniz ozeti gider', () => {
  const o = kur('vt');
  o.yanitlar.profiller = { ok: true, profiller: [{ ad: 'Hakkı' }] };
  assert.deepStrictEqual(o.get({ action: 'sofor_profilleri' }), { ok: true, profiller: [{ ad: 'Hakkı' }] });
  o.yanitlar.giris_dene = { ok: true };
  const y = o.post({ action: 'sofor_girisi', ad: 'Hakkı', kod: '0427' }), son = o.cagrilar.at(-1).govde;
  assert.ok(y.ok && /^[0-9a-f]{64}$/.test(y.token));
  assert.deepStrictEqual(son, { p_ciftlik_kod: 'pilot', p_ad: 'Hakkı', p_kod: '0427', p_token_ozet: sha(y.token) });
  o.yanitlar.giris_dene = { ok: false, hata: 'kilitli', kalan_saniye: 40 };
  assert.deepStrictEqual(o.post({ action: 'sofor_girisi', ad: 'Hakkı', kod: 427 }), { ok: false, hata: 'kilitli', kalan_saniye: 40 });
});

test('deneme ciftligi: kendi anahtariyla, pilot sheet iken de veritabanina; anahtarlar karismaz', () => {
  const o = kur('sheet');
  o.yanitlar.eylem_adina = (g) => ({ ok: true, c: g.p_ciftlik_kod, k: g.p_kisi });
  assert.deepStrictEqual(o.get({ action: 'durum', token: DT, cift: 'deneme' }), { ok: true, c: 'deneme', k: DKISI });
  assert.ok(!('cift' in o.cagrilar[0].govde.p_params));
  // Pilotun yonetici anahtari denemede siradan bir ozettir; veritabani onu tanimaz.
  o.get({ action: 'durum', token: YT, cift: 'deneme' });
  assert.deepStrictEqual([o.cagrilar[1].govde.p_kisi, o.cagrilar[1].govde.p_token_ozet], [null, sha(YT)]);
  assert.deepStrictEqual(o.get({ action: 'durum', token: DT }), { ok: false, hata: 'yetkisiz' });
  assert.deepStrictEqual(o.get({ action: 'durum', token: DT, cift: 'baska' }), { ok: false, hata: 'yetkisiz' });
  o.get({ action: 'durum', token: DT, cift: 'pilot' });
  assert.strictEqual(o.cagrilar.length, 2);
  o.ozellik.KAYIT_YERI = 'gecis';
  assert.strictEqual(o.get({ action: 'durum', token: DT, cift: 'deneme' }).ok, true, 'pilotun gecisi denemeyi durdurmaz');
});

test('vt: dosya kaydinin yaniti kaybolursa ayni istek yinelenir; kaydedilmis dosya cope atilmaz', () => {
  const o = kur('vt'), dosya = 'data:image/jpeg;base64,QUJD';
  let n = 0;
  const yanit = (ikinci) => (p) => (p.p_eylem === 'makine_detay' ? { ok: true, makine: { makine_id: 'M001', ad: 'Traktör' } } : ++n === 1 ? undefined : ikinci);
  const iste = () => { n = 0; return o.post({ action: 'makine_ruhsat', token: YT, makine_id: 'M001', dosya, istemci_islem_id: 'r-9' }); };
  o.yanitlar.eylem_adina = yanit({ ok: true, tekrar: true });
  assert.strictEqual(iste().ok, true);
  o.yanitlar.eylem_adina = yanit(undefined);
  assert.strictEqual(iste().hata, 'sunucu_yogun');
  o.yanitlar.eylem_adina = yanit({ ok: false, hata: 'makine_yok' });
  assert.strictEqual(iste().hata, 'makine_yok');
  assert.deepStrictEqual(o.dosyalar.map((f) => f.cop), [false, false, true]);
});

test('vt: ruhsat ve kilavuz; once yetki, sonra Drive, veritabanina yalniz dosya kimligi', () => {
  const o = kur('vt'), dosya = 'data:application/pdf;base64,QUJD';
  o.yanitlar.eylem_adina = (g) => (g.p_eylem === 'makine_detay' ? { ok: true, makine: { makine_id: 'M001', ad: 'MF' } } : { ok: true });
  assert.deepStrictEqual(o.post({ action: 'makine_ruhsat', token: YT, makine_id: 'M001', dosya, istemci_islem_id: 'r-1' }), { ok: true });
  assert.strictEqual(o.dosyalar[0].blob.ad, 'Ruhsat M001 MF.pdf');
  assert.deepStrictEqual(o.cagrilar.at(-1).govde.p_params, { makine_id: 'M001', istemci_islem_id: 'r-1', dosya_id: 'dosya-1' });
  assert.deepStrictEqual(o.post({ action: 'makine_kilavuz', token: YT, makine_id: 'M001', dosya, dosya_adi: 'Kitap.pdf' }), { ok: true });
  assert.strictEqual(o.dosyalar[1].blob.ad, 'Kilavuz M001 MF - Kitap.pdf');
  assert.deepStrictEqual(o.post({ action: 'makine_kilavuz', token: YT, makine_id: 'M001', belge_id: 'B0001' }), { ok: true });
  assert.deepStrictEqual(o.post({ action: 'makine_ruhsat', token: YT, makine_id: 'M001', dosya: '' }), { ok: true });
  assert.strictEqual(o.cagrilar.at(-1).govde.p_params.dosya_id, '');
  assert.strictEqual(o.dosyalar.length, 2);
  // Istemciden gelen dosya kimligi kullanilmaz; bozuk dosya Drive'a gitmez.
  o.post({ action: 'makine_ruhsat', token: YT, makine_id: 'M001', dosya: '', dosya_id: 'baskasinin' });
  assert.strictEqual(o.cagrilar.at(-1).govde.p_params.dosya_id, '');
  assert.deepStrictEqual(o.post({ action: 'makine_ruhsat', token: YT, makine_id: 'M001', dosya: 'data:text/html;base64,QUJD' }), { ok: false, hata: 'dosya_gecersiz' });
  // Yetkisiz: dosya yazilmaz. Kayit kesin reddedilirse ya da istek tekrarsa yeni dosya copte.
  o.yanitlar.eylem_adina = { ok: false, hata: 'yetkisiz' };
  assert.deepStrictEqual(o.post({ action: 'makine_ruhsat', token: 'sofor-anahtari', makine_id: 'M001', dosya }), { ok: false, hata: 'yetkisiz' });
  assert.strictEqual(o.dosyalar.length, 2);
  for (const son of [{ ok: false, hata: 'makine_yok' }, { ok: true, tekrar: true }]) {
    o.yanitlar.eylem_adina = (g) => (g.p_eylem === 'makine_detay' ? { ok: true, makine: { makine_id: 'M001', ad: 'MF' } } : son);
    o.post({ action: 'makine_ruhsat', token: YT, makine_id: 'M001', dosya });
    assert.strictEqual(o.dosyalar.at(-1).cop, true);
  }
  assert.ok(!o.dosyalar[0].cop);
});

test('vt: bakim resmi; dosya kimligi uygulamaya gitmez', () => {
  const o = kur('vt');
  o.yanitlar.eylem_adina = { ok: true, dosya_id: 'resim-1' };
  assert.deepStrictEqual(o.get({ action: 'bakim_resim', token: 'sofor-anahtari', plan_id: 'P0001', no: '0' }), { ok: true, veri: 'data:image/jpeg;base64,kodlu:resim-1' });
  o.g.DriveApp.getFileById = () => { throw new Error('resim-1 yok'); };
  assert.deepStrictEqual(o.get({ action: 'bakim_resim', token: 'sofor-anahtari', plan_id: 'P0001', no: '0' }), { ok: false, hata: 'resim_yok' });
});

test('vt: oturum koprusu yalniz veritabaninda duran anahtari da tanir', () => {
  const o = kur('vt');
  o.yanitlar.eylem_adina = (g) => (g.p_token_ozet === sha('yeni-cihaz') ? { ok: true, kisi_id: SKISI } : { ok: false, hata: 'yetkisiz' });
  o.yanitlar.kisi_auth = { ok: true, auth_kullanici_id: SKISI };
  o.yanitlar['/auth/v1/admin/users/' + SKISI] = { id: SKISI };
  o.yanitlar['/auth/v1/token?grant_type=password'] = { access_token: 'E', refresh_token: 'Y', expires_at: 1800000000 };
  assert.deepStrictEqual(o.post({ action: 'oturum_koprusu', token: 'yeni-cihaz' }), { ok: true, erisim: 'E', yenileme: 'Y', bitis_ms: 1800000000000, ciftlik_kodu: 'pilot' });
  assert.deepStrictEqual(o.post({ action: 'oturum_koprusu', token: 'olmayan' }), { ok: false, hata: 'yetkisiz' });
  o.yanitlar.eylem_adina = { ok: true, kisi_id: DKISI };
  o.yanitlar['/auth/v1/admin/users/' + DKISI] = { id: DKISI };
  assert.strictEqual(o.post({ action: 'oturum_koprusu', token: DT, cift: 'deneme' }).ciftlik_kodu, 'deneme');
  assert.deepStrictEqual([...new Set(o.cagrilar.filter((c) => c.ad === 'kisi_auth').map((c) => c.govde.p_ciftlik_kod + ' ' + c.govde.p_kisi_id))], ['pilot ' + SKISI, 'deneme ' + DKISI]);
  assert.ok(!o.cagrilar.some((c) => c.ad === 'ayna_yaz'));
});

test('vt: Sheet isleri ve menuleri durur, urun her gece veritabaninda yenilenir', () => {
  const o = kur('vt'), once = o.sheet(), uyari = [];
  o.g.SpreadsheetApp.getUi = () => ({ alert: (m) => uyari.push(m) });
  for (const f of ['ilkKurulum', 'tarlalariIceAktar', 'girdileriYenile', 'isEmriKodlariniYazMenu', 'yeniSoforEkle', 'soforKoduYenile', 'bugununOzeti', 'kopyayiKur', 'kopyayiBastanKur']) o.g[f]();
  assert.strictEqual(uyari.length, 9);
  o.g.onEdit({ range: o.sayfalar.Is_Emirleri.getRange(2, 1) });
  o.g.aynaDuzenlendi({ range: o.sayfalar.Is_Emirleri.getRange(2, 1) });
  o.g.aynaKontrol(); o.g.aynaGeceKarsilastir();
  assert.deepStrictEqual(o.cagrilar, []);
  o.yanitlar.guncel_mahsul_yenile = {};
  o.g.gunlukMahsulYenile();
  assert.deepStrictEqual(o.cagrilar.map((c) => c.ad), ['guncel_mahsul_yenile']);
  assert.strictEqual(o.sheet(), once);
});

test('vt: gun sonu ve bakim e-postasi veritabanindan; hata olursa isaret ilerlemez', () => {
  const o = kur('vt'), giden = [];
  o.g.MailApp = { sendEmail: (...a) => giden.push(a) };
  assert.throws(() => o.g.gunSonuRaporuGonder());
  assert.strictEqual(o.ozellik.GUN_SONU_SON_RAPOR, undefined);
  const simdi = new Date().toISOString().slice(0, 19);
  const is = { is_id: 'IE-1', tarla: 'Dere', tarla_id: 'T001', is_turu: 'Ekim', durum: 'Tamamlandı', tamamlayan: 'Hakkı', tamamlanma: simdi, planlanan: simdi.slice(0, 10), alan_da: 5 };
  o.yanitlar.gun_sonu_verisi = { ok: true, ayarlar: { yonetici_eposta: 'y@ornek.test' }, birimler: {}, tarlalar: [], isler: [is], kayitlar: [{ zaman: simdi, is_id: 'IE-1', eylem: 'tamamla' }] };
  o.ozellik.GUN_SONU_SON_RAPOR = '2020-01-01T00:00:00';
  o.g.gunSonuRaporuGonder();
  assert.strictEqual(giden[0][0].to, 'y@ornek.test');
  assert.strictEqual(o.cagrilar.find((c) => c.ad === 'gun_sonu_verisi' && c.govde.p_onceki === '2020-01-01T00:00:00').govde.p_ciftlik_kod, 'pilot');
  assert.ok(o.ozellik.GUN_SONU_SON_RAPOR > '2020-01-02');
  o.yanitlar.bakim_acil = { ok: true, ayarlar: { eposta_bildirimi: 'Evet', yonetici_eposta: 'y@ornek.test' }, maddeler: [{ makine_ad: 'MF', ad: 'Yağ', durum: 'geldi', kalan_saat: -5, kalan_dekar: null, kalan_gun: null, anahtar: 'a|1' }] };
  o.g.bakimUyarisiGonder(); o.g.bakimUyarisiGonder();
  assert.strictEqual(giden.length, 2, 'ayni madde bir kez');
  assert.ok(giden[1][2].includes('Zamanı geldi: MF - Yağ (5 saat geçti)'));
});

test('havaDoldur: is yoksa hava istegi yok; ayni gun bir kez cekilir; alinamayan is sonraki calismaya kalir', () => {
  const o = kur('vt'), ms = Date.UTC(2026, 11, 20, 9, 10);
  const asilBicim = o.g.Utilities.formatDate; // sahte bicimleyici saat dilimini ve "HH:00"i bilmez
  o.g.Utilities.formatDate = (t, tz, b) => (b.endsWith("HH:00") ? new Date(t.getTime() + 3 * 3600000).toISOString().slice(0, 13) + ':00' : asilBicim(t, tz, b));
  o.yanitlar.hava_bekleyenler = { ok: true, isler: [] };
  o.g.havaDoldur();
  assert.deepStrictEqual(o.cagrilar.map((c) => c.ad), ['hava_bekleyenler', 'hava_bekleyenler']); // pilot ve deneme
  o.cagrilar.length = 0;
  o.ozellik.DENEME_YONETICI_TOKEN = undefined;
  o.yanitlar.hava_bekleyenler = { ok: true, isler: [{ is_id: 'IE-1', tamamlanma_ms: ms }, { is_id: 'IE-2', tamamlanma_ms: ms + 60000 }, { is_id: 'IE-3', tamamlanma_ms: ms + 86400000 }] };
  o.yanitlar.hava_yaz = { ok: true, yazildi: true };
  const asil = o.g.UrlFetchApp.fetch; let hava = 0;
  o.g.UrlFetchApp.fetch = (url, s) => {
    if (!url.includes('open-meteo')) return asil(url, s);
    hava++;
    if (url.includes('2026-12-21')) return { getResponseCode: () => 503, getContentText: () => '' };
    const saatler = Array.from({ length: 24 }, (_, i) => '2026-12-20T' + String(i).padStart(2, '0') + ':00'), dizi = (v) => saatler.map(() => v);
    return { getResponseCode: () => 200, getContentText: () => JSON.stringify({ hourly: { time: saatler, temperature_2m: dizi(11.26), relative_humidity_2m: dizi(60), precipitation: dizi(0), weather_code: dizi(0), wind_speed_10m: dizi(7.6), wind_direction_10m: dizi(0), wind_gusts_10m: dizi(12) } }) };
  };
  o.g.havaDoldur();
  assert.strictEqual(hava, 2);
  assert.deepStrictEqual(o.cagrilar.filter((c) => c.ad === 'hava_yaz').map((c) => c.govde), ['IE-1', 'IE-2'].map((id, i) => ({ p_ciftlik_kod: 'pilot', p_is_id: id, p_tamamlanma_ms: ms + i * 60000,
    p_hava: { durum: 'Açık', sicaklik_c: 11.3, ruzgar_kmh: 8, ruzgar_yonu: 'K', hamle_kmh: 12, yagis_mm: 0, nem_yuzde: 60 } })));
});
