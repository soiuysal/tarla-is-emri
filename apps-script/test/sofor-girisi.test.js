// Sofor girisi (profil+kod) eylemleri, kaba kuvvet kilidi ve sheet basligi
// tamamlama icin testler.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

function sahteSayfa(ad, satirlar) {
  const d = satirlar.map((r) => r.slice());
  const bicimler = {};
  const hucre = (r, c) => (d[r] && d[r][c] !== undefined ? d[r][c] : '');
  const yaz = (r, c, v) => { while (d.length <= r) d.push([]); d[r][c] = v; };
  return {
    d,
    bicimler,
    getName: () => ad,
    getLastRow: () => d.length,
    getMaxColumns: () => 26,
    getMaxRows: () => 1000,
    appendRow: (r) => d.push(r.slice()),
    getRange(satir, sutun, ns = 1, nc = 1) {
      const aralik = {
        getSheet: () => this,
        getRow: () => satir,
        getColumn: () => sutun,
        getNumRows: () => ns,
        getNumColumns: () => nc,
        getValue: () => hucre(satir - 1, sutun - 1),
        getValues: () => Array.from({ length: ns }, (_, i) => Array.from({ length: nc }, (_, j) => hucre(satir - 1 + i, sutun - 1 + j))),
        setValue(v) { yaz(satir - 1, sutun - 1, v); return aralik; },
        setValues(v) { v.forEach((r, i) => r.forEach((x, j) => yaz(satir - 1 + i, sutun - 1 + j, x))); return aralik; },
        setFormula(v) { yaz(satir - 1, sutun - 1, v); return aralik; },
        setNumberFormat(b) { bicimler[satir + ',' + sutun] = b; return aralik; },
        setFontWeight: () => aralik,
        setBackground: () => aralik
      };
      return aralik;
    }
  };
}

function sahteCache() {
  const veri = {};
  return {
    get: (k) => (k in veri ? veri[k] : null),
    put: (k, v) => { veri[k] = v; },
    remove: (k) => { delete veri[k]; }
  };
}

// cache tek bir instance olarak uretilir ve kur()'un dondurdugu g.CacheService.getScriptCache()
// her cagrildiginda AYNI nesneyi dondurur (gercek CacheService'in davranisi budur; testte de
// ayni nesne olmazsa deneme sayaci ve kilit durumu cagrilar arasinda kaybolur).
function kur(soforSatirlari) {
  const sayfalar = {};
  const cache = sahteCache();
  const kilit = { tutuluyor: false, alinamaz: false };
  const saat = { gun: '2026-12-09' };
  const ozellikler = {};
  const g = vm.createContext({
    console,
    SpreadsheetApp: { getActiveSpreadsheet: () => ({ getSheetByName: (ad) => sayfalar[ad] }), getUi: () => ({}) },
    CacheService: { getScriptCache: () => cache },
    Logger: { log: () => {} },
    Utilities: { formatDate: () => saat.gun, getUuid: () => '00000000-0000-0000-0000-000000000000' },
    PropertiesService: { getScriptProperties: () => ({
      getProperty: (k) => (k in ozellikler ? ozellikler[k] : null),
      setProperty: (k, v) => { ozellikler[k] = String(v); },
      deleteProperty: (k) => { delete ozellikler[k]; }
    }) },
    LockService: { getScriptLock: () => ({
      tryLock: () => { if (kilit.alinamaz) return false; kilit.tutuluyor = true; return true; },
      releaseLock: () => { kilit.tutuluyor = false; }
    }) }
  });
  const kok = path.join(__dirname, '..');
  fs.readdirSync(kok).filter((f) => f.endsWith('.gs')).forEach((f) => {
    vm.runInContext(fs.readFileSync(path.join(kok, f), 'utf8'), g, { filename: f });
  });
  const B = JSON.parse(JSON.stringify(g.BASLIKLAR));
  const satir = (o) => B.Soforler.map((k) => (o[k] === undefined ? '' : o[k]));
  sayfalar.Soforler = sahteSayfa('Soforler', [B.Soforler].concat((soforSatirlari || []).map(satir)));
  return { g, sayfalar, cache, kilit, saat, ozellikler };
}

test('basliklariYazCiz_: var olan (kod kolonu henuz olmayan) sayfada eksik basliklari sona ekler, veriyi bozmaz', () => {
  const { g } = kur();
  const eskiSayfa = sahteSayfa('Soforler', [
    ['ad', 'telefon', 'token', 'aktif', 'link'],
    ['Hüsnü', '', 'tok1', 'Evet', '']
  ]);
  g.basliklariYazCiz_(eskiSayfa, g.BASLIKLAR.Soforler); // ['ad','telefon','token','aktif','link','kod']
  assert.strictEqual(eskiSayfa.d[0][5], 'kod');
  assert.deepStrictEqual(eskiSayfa.d[1], ['Hüsnü', '', 'tok1', 'Evet', '']); // veri satiri bozulmadi
});

test('girisKilitliMi_/girisDenemesiKaydet_: 5 yanlistan sonra 60sn kilitlenir', () => {
  const { g } = kur();
  for (let i = 0; i < 4; i++) g.girisDenemesiKaydet_('Hüsnü');
  assert.strictEqual(g.girisKilitliMi_('Hüsnü').kilitli, false);
  g.girisDenemesiKaydet_('Hüsnü'); // 5. yanlis
  const kilit = g.girisKilitliMi_('Hüsnü');
  assert.strictEqual(kilit.kilitli, true);
  assert.ok(kilit.kalanSaniye > 0 && kilit.kalanSaniye <= 60);
});

test('girisDenemeSifirla_: dogru kod sonrasi sayac ve kilit temizlenir', () => {
  const { g } = kur();
  for (let i = 0; i < 5; i++) g.girisDenemesiKaydet_('Hüsnü');
  g.girisDenemeSifirla_('Hüsnü');
  assert.strictEqual(g.girisKilitliMi_('Hüsnü').kilitli, false);
});

test('girisKilitliMi_: kilit suresi (gecmise cekilince) dolunca tekrar denenebilir', () => {
  const { g, cache } = kur();
  for (let i = 0; i < 5; i++) g.girisDenemesiKaydet_('Hüsnü');
  assert.strictEqual(g.girisKilitliMi_('Hüsnü').kilitli, true);
  cache.put('giris_kilit_Hüsnü', String(Math.floor(Date.now() / 1000) - 1)); // suresi dolmus gibi ayarla
  assert.strictEqual(g.girisKilitliMi_('Hüsnü').kilitli, false);
});

test('rastgeleKod_: her zaman 4 haneli rakam dizesi doner', () => {
  const { g } = kur();
  for (let i = 0; i < 20; i++) assert.match(g.rastgeleKod_(), /^\d{4}$/);
});

test('eylemSoforProfilleri_: yalniz aktif soforlerin adini doner, baska alan yok', () => {
  const { g } = kur([
    { ad: 'Hüsnü', kod: '2468', aktif: 'Evet' },
    { ad: 'Hakkı', kod: '2222', aktif: 'Evet' },
    { ad: 'Eski', kod: '9999', aktif: 'Hayır' }
  ]);
  const y = JSON.parse(JSON.stringify(g.eylemSoforProfilleri_()));
  assert.deepStrictEqual(y.profiller, [{ ad: 'Hüsnü' }, { ad: 'Hakkı' }]);
});

test('eylemSoforGirisi_: dogru ad+kod token doner', () => {
  const { g } = kur([{ ad: 'Hüsnü', token: 'gercek-token', kod: '2468', aktif: 'Evet' }]);
  const y = JSON.parse(JSON.stringify(g.eylemSoforGirisi_({ ad: 'Hüsnü', kod: '2468' })));
  assert.deepStrictEqual(y, { ok: true, token: 'gercek-token' });
});

test('eylemSoforGirisi_: yanlis kod, pasif sofor ve eksik parametre reddedilir', () => {
  const { g } = kur([{ ad: 'Hüsnü', token: 'gercek-token', kod: '2468', aktif: 'Evet' },
    { ad: 'Eski', token: 'baska', kod: '9999', aktif: 'Hayır' }]);
  assert.strictEqual(g.eylemSoforGirisi_({ ad: 'Hüsnü', kod: '0000' }).hata, 'kod_yanlis');
  assert.strictEqual(g.eylemSoforGirisi_({ ad: 'Eski', kod: '9999' }).hata, 'kod_yanlis');
  assert.strictEqual(g.eylemSoforGirisi_({ ad: '', kod: '2468' }).hata, 'eksik_parametre');
  assert.strictEqual(g.eylemSoforGirisi_({ ad: 'Hüsnü', kod: '' }).hata, 'eksik_parametre');
});

test('eylemSoforGirisi_: 5 yanlistan sonra dogru kod bile kilitliyken reddedilir', () => {
  const { g } = kur([{ ad: 'Hüsnü', token: 'gercek-token', kod: '2468', aktif: 'Evet' }]);
  for (let i = 0; i < 5; i++) g.eylemSoforGirisi_({ ad: 'Hüsnü', kod: '0000' });
  const y = g.eylemSoforGirisi_({ ad: 'Hüsnü', kod: '2468' });
  assert.strictEqual(y.hata, 'kilitli');
  assert.ok(y.kalan_saniye > 0);
});

// ---- Final inceleme bulgulari ----

test('sofor_girisi: Sheets kodu sayiya cevirse de bastaki sifirli kod calisir', () => {
  const { g } = kur([{ ad: 'A', token: 't', kod: 427, aktif: 'Evet' }]);
  assert.strictEqual(g.eylemSoforGirisi_({ ad: 'A', kod: '0427' }).ok, true);
});

test('sofor_girisi: kod hucresi bos olan sofor 0000 ile giremez', () => {
  const { g } = kur([{ ad: 'A', token: 't', kod: '', aktif: 'Evet' }]);
  assert.strictEqual(g.eylemSoforGirisi_({ ad: 'A', kod: '0000' }).ok, false);
});

test('sofor_girisi: kilit kontrolu ve deneme sayaci script kilidi altinda yapilir', () => {
  const { g, cache, kilit } = kur([{ ad: 'A', token: 't', kod: '2468', aktif: 'Evet' }]);
  const kilitsizErisim = [];
  ['get', 'put', 'remove'].forEach((ad) => {
    const asil = cache[ad];
    cache[ad] = (...a) => { if (!kilit.tutuluyor) kilitsizErisim.push(ad); return asil(...a); };
  });
  g.eylemSoforGirisi_({ ad: 'A', kod: '1111' });
  g.eylemSoforGirisi_({ ad: 'A', kod: '2468' });
  assert.deepStrictEqual(kilitsizErisim, []);
  assert.strictEqual(kilit.tutuluyor, false); // her iki yolda da birakildi
});

test('sofor_girisi: script kilidi alinamazsa kod denenmeden mesgul doner', () => {
  const { g, kilit } = kur([{ ad: 'A', token: 't', kod: '2468', aktif: 'Evet' }]);
  kilit.alinamaz = true;
  const y = g.eylemSoforGirisi_({ ad: 'A', kod: '2468' });
  assert.strictEqual(y.hata, 'mesgul');
  assert.strictEqual(y.token, undefined);
});

function sahteArayuz(g, cevaplar) {
  const ui = {
    ButtonSet: { OK_CANCEL: 'x' },
    Button: { OK: 'ok' },
    prompt: () => { const m = cevaplar.shift(); return { getSelectedButton: () => 'ok', getResponseText: () => m }; },
    alert: () => {}
  };
  g.SpreadsheetApp.getUi = () => ui;
}

test('yeniSoforEkle: link herkes icin ortaktir ve gizli tokeni icermez; kod duz metin yazilir', () => {
  const { g, sayfalar } = kur([]);
  sahteArayuz(g, ['Yeni Kisi', '']);
  g.yeniSoforEkle();
  const B = JSON.parse(JSON.stringify(g.BASLIKLAR.Soforler));
  const satir = sayfalar.Soforler.d[1];
  assert.strictEqual(satir[B.indexOf('link')], 'https://soiuysal.github.io/tarla-is-emri/?s=sofor');
  assert.strictEqual(sayfalar.Soforler.bicimler['2,' + (B.indexOf('kod') + 1)], '@');
});

test('soforKoduYenile: yeni kod duz metin bicimli hucreye yazilir', () => {
  const { g, sayfalar } = kur([{ ad: 'A', token: 't', kod: '2468', aktif: 'Evet' }]);
  sahteArayuz(g, ['A']);
  g.soforKoduYenile();
  const sutun = JSON.parse(JSON.stringify(g.BASLIKLAR.Soforler)).indexOf('kod') + 1;
  assert.strictEqual(sayfalar.Soforler.bicimler['2,' + sutun], '@');
});

function apiCagir(g, yontem, params) {
  let metin;
  g.ContentService = { MimeType: { JSON: 'json' }, createTextOutput: (t) => { metin = t; return { setMimeType() { return this; } }; } };
  if (yontem === 'GET') g.doGet({ parameter: params });
  else g.doPost({ postData: { contents: JSON.stringify(params) } });
  return JSON.parse(metin);
}

test('API: yalniz iki giris eylemi tokensiz calisir ve yontemleri zorunludur', () => {
  const { g } = kur([{ ad: 'A', telefon: '555', token: 't', kod: '2468', aktif: 'Evet' }]);
  assert.deepStrictEqual(apiCagir(g, 'GET', { action: 'sofor_profilleri' }), { ok: true, profiller: [{ ad: 'A' }] });
  assert.strictEqual(apiCagir(g, 'GET', { action: 'sofor_girisi', ad: 'A', kod: '2468' }).hata, 'yontem_hatali');
  assert.strictEqual(apiCagir(g, 'GET', { action: 'durum' }).hata, 'yetkisiz');
  assert.strictEqual(apiCagir(g, 'POST', { action: 'tamamla', is_id: 'x' }).hata, 'yetkisiz');
});

// ---- Gunluk yanlis deneme siniri ----

// 60 sn'lik kilidin her seferinde dolmus oldugunu varsayarak n yanlis dener.
function yanlisDene(o, ad, n) {
  for (let i = 0; i < n; i++) {
    o.cache.remove('giris_kilit_' + ad);
    o.g.eylemSoforGirisi_({ ad, kod: '1111' });
  }
  o.cache.remove('giris_kilit_' + ad);
}
const soforA = () => kur([{ ad: 'A', token: 't', kod: '2468', aktif: 'Evet' }]);

test('gunluk sinir: 19 yanlistan sonra dogru kod hala girer', () => {
  const o = soforA();
  yanlisDene(o, 'A', 19);
  assert.strictEqual(o.g.eylemSoforGirisi_({ ad: 'A', kod: '2468' }).ok, true);
});

test('gunluk sinir: 20 yanlistan sonra o gun dogru kod bile reddedilir', () => {
  const o = soforA();
  yanlisDene(o, 'A', 20);
  const y = o.g.eylemSoforGirisi_({ ad: 'A', kod: '2468' });
  assert.strictEqual(y.hata, 'gunluk_sinir');
  assert.strictEqual(y.token, undefined);
});

test('gunluk sinir: ertesi gun sayac sifirdan baslar', () => {
  const o = soforA();
  yanlisDene(o, 'A', 20);
  o.saat.gun = '2026-12-10';
  assert.strictEqual(o.g.eylemSoforGirisi_({ ad: 'A', kod: '2468' }).ok, true);
});

test('gunluk sinir: arada basarili giris sayaci sifirlamaz', () => {
  const o = soforA();
  yanlisDene(o, 'A', 12);
  o.g.eylemSoforGirisi_({ ad: 'A', kod: '2468' });
  yanlisDene(o, 'A', 8);
  assert.strictEqual(o.g.eylemSoforGirisi_({ ad: 'A', kod: '2468' }).hata, 'gunluk_sinir');
});

test('gunluk sinir: olmayan isim icin kalici kayit yazilmaz', () => {
  const o = soforA();
  yanlisDene(o, 'uydurma', 3);
  assert.deepStrictEqual(Object.keys(o.ozellikler), []);
});

test('soforKoduYenile: gunluk siniri ve kilidi kaldirir', () => {
  const o = soforA();
  for (let i = 0; i < 20; i++) { o.cache.remove('giris_kilit_A'); o.g.eylemSoforGirisi_({ ad: 'A', kod: '1111' }); }
  sahteArayuz(o.g, ['A']);
  o.g.soforKoduYenile();
  const sutun = JSON.parse(JSON.stringify(o.g.BASLIKLAR.Soforler)).indexOf('kod');
  assert.strictEqual(o.g.eylemSoforGirisi_({ ad: 'A', kod: o.sayfalar.Soforler.d[1][sutun] }).ok, true);
});

// ---- Sofor ayarlari (kendi fotografi, telefonu, kodu) ----

const FOTO = 'data:image/jpeg;base64,' + 'A'.repeat(100);

function ayarKur() {
  const o = kur([
    { ad: 'A', telefon: '555 11', token: 'tokA', kod: '2468', aktif: 'Evet' },
    { ad: 'B', telefon: '555 22', token: 'tokB', kod: '1357', aktif: 'Evet' }
  ]);
  o.sayfalar.Kayitlar = sahteSayfa('Kayitlar', [JSON.parse(JSON.stringify(o.g.BASLIKLAR.Kayitlar))]);
  o.g.Session = { getScriptTimeZone: () => 'Europe/Istanbul' };
  o.hucre = (satir, alan) => o.sayfalar.Soforler.d[satir][o.g.BASLIKLAR.Soforler.indexOf(alan)];
  return o;
}
let islemSayaci = 0;
const ayarGonder = (o, action, params, token = 'tokA') =>
  apiCagir(o.g, 'POST', Object.assign({ action, token, istemci_islem_id: 'ayar-' + (++islemSayaci) }, params));

test('ayarlarim: yalniz kendi adi, telefonu ve fotografi doner', () => {
  const o = ayarKur();
  assert.deepStrictEqual(apiCagir(o.g, 'GET', { action: 'ayarlarim', token: 'tokA' }),
    { ok: true, ad: 'A', telefon: '555 11', foto: '' });
});

test('ayar eylemleri yonetici tokeniyle ve tokensiz reddedilir', () => {
  const o = ayarKur();
  o.ozellikler.YONETICI_TOKEN = 'tokY';
  assert.strictEqual(apiCagir(o.g, 'GET', { action: 'ayarlarim', token: 'tokY' }).hata, 'yetkisiz');
  assert.strictEqual(ayarGonder(o, 'ayar_telefon', { telefon: '1' }, 'tokY').hata, 'yetkisiz');
  assert.strictEqual(ayarGonder(o, 'ayar_kod', { eski_kod: '2468', yeni_kod: '1111' }, '').hata, 'yetkisiz');
});

test('ayar_telefon: yalniz kendi satirina, duz metin olarak yazar', () => {
  const o = ayarKur();
  assert.deepStrictEqual(ayarGonder(o, 'ayar_telefon', { telefon: ' +90 (532) 000-00-00 ' }), { ok: true });
  assert.strictEqual(o.hucre(1, 'telefon'), "'+90 (532) 000-00-00"); // duzMetin_: formul sayilmaz
  assert.strictEqual(apiCagir(o.g, 'GET', { action: 'ayarlarim', token: 'tokA' }).telefon, '+90 (532) 000-00-00');
  assert.strictEqual(o.hucre(2, 'telefon'), '555 22');
  const sutun = o.g.BASLIKLAR.Soforler.indexOf('telefon') + 1;
  assert.strictEqual(o.sayfalar.Soforler.bicimler['2,' + sutun], '@');
});

test('ayar_telefon: formul ya da harf kabul edilmez', () => {
  const o = ayarKur();
  ['=1+1', 'abc', '1'.repeat(21)].forEach((telefon) => {
    assert.strictEqual(ayarGonder(o, 'ayar_telefon', { telefon }).hata, 'telefon_gecersiz', telefon);
  });
  assert.strictEqual(o.hucre(1, 'telefon'), '555 11');
});

test('ayar_foto: kucuk JPEG kaydedilir ve giris profillerinde gorunur; bos deger kaldirir', () => {
  const o = ayarKur();
  assert.deepStrictEqual(ayarGonder(o, 'ayar_foto', { foto: FOTO }), { ok: true });
  assert.deepStrictEqual(apiCagir(o.g, 'GET', { action: 'sofor_profilleri' }).profiller,
    [{ ad: 'A', foto: FOTO }, { ad: 'B' }]);
  ayarGonder(o, 'ayar_foto', { foto: '' });
  assert.deepStrictEqual(apiCagir(o.g, 'GET', { action: 'sofor_profilleri' }).profiller, [{ ad: 'A' }, { ad: 'B' }]);
});

test('ayar_foto: JPEG olmayan ya da buyuk veri reddedilir', () => {
  const o = ayarKur();
  ['https://ornek/x.jpg', 'data:image/svg+xml;base64,AAAA', 'data:image/jpeg;base64,AA"<',
    'data:image/jpeg;base64,' + 'A'.repeat(40001)].forEach((foto) => {
    assert.strictEqual(ayarGonder(o, 'ayar_foto', { foto }).hata, 'foto_gecersiz');
  });
});

test('sofor_profilleri: sayfadaki gecersiz foto degeri yayinlanmaz', () => {
  const o = ayarKur();
  o.sayfalar.Soforler.d[1][o.g.BASLIKLAR.Soforler.indexOf('foto')] = 'not: gizli';
  assert.deepStrictEqual(apiCagir(o.g, 'GET', { action: 'sofor_profilleri' }).profiller, [{ ad: 'A' }, { ad: 'B' }]);
});

test('ayar_kod: dogru eski kodla degisir ve yeni kod giriste calisir', () => {
  const o = ayarKur();
  assert.deepStrictEqual(ayarGonder(o, 'ayar_kod', { eski_kod: '2468', yeni_kod: '0912' }), { ok: true });
  assert.strictEqual(o.hucre(1, 'kod'), '0912');
  assert.strictEqual(o.g.eylemSoforGirisi_({ ad: 'A', kod: '0912' }).ok, true);
});

test('ayar_kod: yanlis eski kod degistirmez ve giris sinirlarina sayilir', () => {
  const o = ayarKur();
  for (let i = 0; i < 5; i++) {
    assert.strictEqual(ayarGonder(o, 'ayar_kod', { eski_kod: '0000', yeni_kod: '1111' }).hata, 'kod_yanlis');
  }
  assert.strictEqual(ayarGonder(o, 'ayar_kod', { eski_kod: '2468', yeni_kod: '1111' }).hata, 'kilitli');
  assert.strictEqual(o.hucre(1, 'kod'), '2468');
  assert.strictEqual(JSON.parse(o.ozellikler.giris_gun_A).sayi, 5);
});

test('ayar_kod: yeni kod 4 rakam olmali', () => {
  const o = ayarKur();
  ['123', '12345', '12a4', ''].forEach((yeni_kod) => {
    assert.strictEqual(ayarGonder(o, 'ayar_kod', { eski_kod: '2468', yeni_kod }).hata, 'yeni_kod_gecersiz');
  });
});

test('ayar kayitlari Kayitlar sekmesine kod, numara ya da foto yazmaz', () => {
  const o = ayarKur();
  ayarGonder(o, 'ayar_telefon', { telefon: '999 99' });
  ayarGonder(o, 'ayar_foto', { foto: FOTO });
  ayarGonder(o, 'ayar_kod', { eski_kod: '2468', yeni_kod: '0912' });
  const metin = JSON.stringify(o.sayfalar.Kayitlar.d);
  assert.strictEqual(o.sayfalar.Kayitlar.d.length, 4);
  ['999 99', 'base64', '2468', '0912', 'tokA'].forEach((gizli) => assert.ok(!metin.includes(gizli), gizli));
});

// ---- Yonetici: sofor listesi ve kod yenileme ----

function yonKur() {
  const o = ayarKur();
  o.ozellikler.YONETICI_TOKEN = 'tokY';
  o.sayfalar.Soforler.d.push(o.g.BASLIKLAR.Soforler.map((k) => ({ ad: 'Eski', token: 'tokE', kod: '9999', aktif: 'Hayır' }[k] || '')));
  return o;
}

test('sofor_listesi: yalniz etkin soforlerin adi, telefonu, fotografi ve notu doner', () => {
  const o = yonKur();
  ayarGonder(o, 'ayar_foto', { foto: FOTO });
  o.sayfalar.Soforler.d[2][o.g.BASLIKLAR.Soforler.indexOf('telefon')] = "'+90 500";
  assert.deepStrictEqual(apiCagir(o.g, 'GET', { action: 'sofor_listesi', token: 'tokY' }), {
    ok: true,
    soforler: [{ ad: 'A', telefon: '555 11', foto: FOTO, not: '' }, { ad: 'B', telefon: '+90 500', foto: '', not: '' }]
  });
});

test('sofor_listesi ve sofor_kod_yenile sofor tokeniyle reddedilir', () => {
  const o = yonKur();
  ['sofor_ekle', 'sofor_guncelle'].forEach((e) => assert.strictEqual(ayarGonder(o, e, { ad: 'Zed' }, 'tokA').hata, 'yetkisiz'));
  assert.strictEqual(apiCagir(o.g, 'GET', { action: 'sofor_listesi', token: 'tokA' }).hata, 'yetkisiz');
  assert.strictEqual(ayarGonder(o, 'sofor_kod_yenile', { ad: 'B' }, 'tokA').hata, 'yetkisiz');
  assert.strictEqual(o.hucre(2, 'kod'), '1357');
});

test('sofor_kod_yenile: yeni kod doner, giriste calisir, kilit ve gunluk sinir kalkar', () => {
  const o = yonKur();
  for (let i = 0; i < 20; i++) { o.cache.remove('giris_kilit_A'); o.g.eylemSoforGirisi_({ ad: 'A', kod: '1111' }); }
  const y = ayarGonder(o, 'sofor_kod_yenile', { ad: 'A' }, 'tokY');
  assert.strictEqual(y.ok, true);
  assert.match(y.kod, /^\d{4}$/);
  assert.strictEqual(o.hucre(1, 'kod'), y.kod);
  assert.strictEqual(o.g.eylemSoforGirisi_({ ad: 'A', kod: y.kod }).ok, true);
});

test('sofor_kod_yenile: kayda kod yazilmaz; olmayan ya da pasif sofor bulunamaz', () => {
  const o = yonKur();
  o.g.rastgeleKod_ = () => '8642';
  ayarGonder(o, 'sofor_kod_yenile', { ad: 'A' }, 'tokY');
  assert.ok(!JSON.stringify(o.sayfalar.Kayitlar.d).includes('8642'));
  ['Yok', 'Eski', ''].forEach((ad) => {
    assert.strictEqual(ayarGonder(o, 'sofor_kod_yenile', { ad }, 'tokY').hata, 'sofor_bulunamadi', ad);
  });
});

// ---- Yonetici: sofor ekle / guncelle / liste ----

function yonetimKur(satirlar) {
  const k = kur(satirlar);
  vm.runInContext("var Session = { getScriptTimeZone: function () { return 'Europe/Istanbul'; } };", k.g);
  const B = JSON.parse(JSON.stringify(k.g.BASLIKLAR));
  k.sayfalar.Kayitlar = sahteSayfa('Kayitlar', [B.Kayitlar]);
  return k;
}
const YON = { rol: 'yonetici', ad: 'Iso' };
const duz = (x) => JSON.parse(JSON.stringify(x));

test('soforEkleIsle_: yeni sofor satiri, 4 haneli kod, aktif; token yanita girmez', () => {
  const { g, sayfalar } = yonetimKur([]);
  const y = duz(g.soforEkleIsle_({ ad: 'Yeni Usta', telefon: '+90 555 111 22 33', not: 'Ehliyet: C', istemci_islem_id: 'a1' }, YON));
  assert.strictEqual(y.ok, true);
  assert.match(y.kod, /^\d{4}$/);
  assert.deepStrictEqual(Object.keys(y).sort(), ['kod', 'ok']);
  const B = duz(g.BASLIKLAR).Soforler;
  const r = sayfalar.Soforler.d[1];
  assert.strictEqual(r[B.indexOf('ad')], 'Yeni Usta');
  assert.strictEqual(r[B.indexOf('aktif')], 'Evet');
  assert.strictEqual(r[B.indexOf('not')], 'Ehliyet: C');
  assert.ok(r[B.indexOf('token')].length >= 24);
  assert.strictEqual(sayfalar.Kayitlar.d[1][duz(g.BASLIKLAR).Kayitlar.indexOf('eylem')], 'sofor_ekle');
});

test('soforEkleIsle_: gecersiz ad, ayni ad (buyuk/kucuk harf) ve kotu telefon reddedilir', () => {
  const { g, sayfalar } = yonetimKur([{ ad: 'Hüsnü', aktif: 'Evet' }]);
  const hata = (p) => duz(g.soforEkleIsle_(Object.assign({ ad: 'Ali', istemci_islem_id: 'x' }, p), YON)).hata;
  assert.strictEqual(hata({ ad: '' }), 'ad_gecersiz');
  assert.strictEqual(hata({ ad: '=1+1' }), 'ad_gecersiz');
  assert.strictEqual(hata({ ad: 'hüsnü' }), 'ad_kullanimda');
  assert.strictEqual(hata({ telefon: 'abc' }), 'telefon_gecersiz');
  assert.strictEqual(hata({ not: 'x'.repeat(301) }), 'not_cok_uzun');
  assert.strictEqual(sayfalar.Soforler.d.length, 2); // hicbiri yazilmadi
});

test('soforGuncelleIsle_: telefon ve not degisir, ad ve token degismez', () => {
  const { g, sayfalar } = yonetimKur([{ ad: 'Hakkı', token: 'tok-hakki', telefon: '1', aktif: 'Evet' }]);
  const y = duz(g.soforGuncelleIsle_({ ad: 'Hakkı', telefon: '0532 000 00 00', not: '=HYPERLINK("x")', istemci_islem_id: 'g1' }, YON));
  assert.strictEqual(y.ok, true);
  const B = duz(g.BASLIKLAR).Soforler;
  const r = sayfalar.Soforler.d[1];
  assert.strictEqual(r[B.indexOf('telefon')], '0532 000 00 00');
  assert.strictEqual(r[B.indexOf('not')], "'=HYPERLINK(\"x\")"); // formul olmaz
  assert.strictEqual(r[B.indexOf('token')], 'tok-hakki');
  assert.strictEqual(duz(g.soforGuncelleIsle_({ ad: 'Yok', istemci_islem_id: 'g2' }, YON)).hata, 'sofor_bulunamadi');
});

test('eylemSoforListesi_: not yoneticiye gelir; sofor profilleri ve ayarlarim not icermez', () => {
  const { g } = yonetimKur([{ ad: 'Hakkı', token: 'tok', not: 'gizli not', aktif: 'Evet' }]);
  assert.strictEqual(duz(g.eylemSoforListesi_()).soforler[0].not, 'gizli not');
  assert.ok(!JSON.stringify(g.eylemSoforProfilleri_()).includes('gizli not'));
  assert.ok(!JSON.stringify(g.eylemAyarlarim_({ token: 'tok' })).includes('gizli not'));
});
