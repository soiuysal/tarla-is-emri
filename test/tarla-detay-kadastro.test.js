// Tarla detayi: finans bolumleri is listesini beklemez; kadastro formu once
// finans kaydina, yoksa Sheet'in ada/parsel'ine bakar.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const Arayuz = require('./arayuz-yukle');

const oku = (g) => fs.readFileSync(path.join(__dirname, '..', 'web', 'js', 'tarlalar', g), 'utf8');
const bekle = () => new Promise((r) => setImmediate(r));

// Secici basina tek sahte oge; icerik innerHTML metni olarak incelenir.
function oge() {
  const siniflar = new Set();
  let cocuklar = {};
  let html = '';
  const o = {
    dinleyiciler: {}, value: '', disabled: false,
    classList: {
      add: (s) => siniflar.add(s), remove: (s) => siniflar.delete(s), contains: (s) => siniflar.has(s),
      toggle: (s, var_) => (var_ ? siniflar.add(s) : siniflar.delete(s))
    },
    setAttribute() {}, addEventListener(t, f) { o.dinleyiciler[t] = f; },
    insertAdjacentHTML(yer, ek) { html = ek + html; },
    querySelector: (s) => cocuklar[s] || (cocuklar[s] = oge()),
    querySelectorAll: () => [],
    get innerHTML() { return html; },
    set innerHTML(v) { html = v; cocuklar = {}; },
    get textContent() { return html; },
    set textContent(v) { html = v; cocuklar = {}; }
  };
  return o;
}

const TARLA = { tarla_id: 'T001', ad: 'Tarla A', koy: 'Köy A', alan_da: 10 };
const BASKA = { tarla_id: 'T002', ad: 'Tarla B', koy: 'Köy B', alan_da: 20 };
const detayOlustur = (kadastro) => ({ yonetimTuru: '', iletisimId: null, parseller: kadastro ? [Object.assign({ id: 1 }, kadastro)] : [], gecmis: [], kiralar: [], sezonKiralari: [], hissedarlar: [], kisiler: [] });

// isler ve detayGetir yanitlari elle verilir.
function kur({ oturum = true } = {}) {
  const kap = oge();
  const istek = { isler: [], detay: [] };
  const soz = (liste, id) => new Promise((coz, reddet) => liste.push({ id, coz, reddet }));
  let B;
  const ctx = vm.createContext({
    console, Arayuz, Api: { kayitVt: () => false },
    document: { getElementById: () => kap },
    TarlaDetaySinir: { kur: (b) => { B = b; return { haritaKur() {}, adFormu() {} }; } },
    TarlaVeri: {
      isler: (id) => soz(istek.isler, id),
      oturumVarMi: () => Promise.resolve(oturum),
      detayGetir: (t) => soz(istek.detay, t.tarla_id)
    }
  });
  ['tarla-detay-urun.js', 'tarla-detay-yonetim.js', 'tarla-detay-kisiler.js', 'tarla-detay-isler.js', 'tarla-detay-not.js', 'tarla-detay.js'].forEach((f) => vm.runInContext(oku(f), ctx, { filename: f }));
  const metin = (ad) => kap.querySelector('#td-' + ad).innerHTML;
  const alan = (ad) => { const m = kap.querySelector('#td-kadastro').querySelector('#td-parseller').innerHTML.match(new RegExp('data-kadastro="' + ad + '"[^>]*value="([^"]*)"')); return m && m[1]; };
  return {
    ctx, istek, metin, alan, B: () => B,
    formVar: () => metin('kadastro').includes('td-kad-kaydet'),
    ac: async (tarla) => { ctx.TarlaDetay.ac(tarla || TARLA, { toast() {} }); await bekle(); }
  };
}
const ISLER = { isler: [], kadastro: { ada: '12', parsel: '3' } };

test('finans okumasi is listesini beklemez, bolumleri hemen cizilir', async () => {
  const t = kur();
  await t.ac();
  assert.deepStrictEqual([t.istek.isler.length, t.istek.detay.length], [1, 1]);
  t.istek.detay[0].coz(detayOlustur());
  await bekle();
  assert.ok(t.metin('gecmis').includes('td-serit'));
  assert.ok(t.metin('yonetim').includes('td-tur'));
  assert.notStrictEqual(t.metin('iletisim'), 'Yükleniyor…');
});

test('finans kaydi yoksa form Sheet degeri gelene kadar cizilmez, sonra dolu gelir', async () => {
  const t = kur();
  await t.ac();
  t.istek.detay[0].coz(detayOlustur());
  await bekle();
  assert.strictEqual(t.formVar(), false); // Kaydet yok: Sheet yaniti yazilanlari silemez
  assert.strictEqual(t.metin('kadastro'), 'Yükleniyor…');
  t.B().kadastroCiz(); // kisi formundaki Vazgec bunu cagirir: form yine erken cizilmez
  assert.strictEqual(t.formVar(), false);
  t.istek.isler[0].coz(ISLER);
  await bekle();
  assert.deepStrictEqual([t.alan('ada'), t.alan('parsel'), t.alan('koy')], ['12', '3', 'Köy A']);
  assert.ok(t.metin('kad-ozet').includes('Ada 12'));
});

test('is listesi once gelse de sonuc ayni', async () => {
  const t = kur();
  await t.ac();
  t.istek.isler[0].coz(ISLER);
  await bekle();
  assert.strictEqual(t.formVar(), false);
  t.istek.detay[0].coz(detayOlustur());
  await bekle();
  assert.deepStrictEqual([t.alan('ada'), t.alan('parsel')], ['12', '3']);
});

test('finans kaydi Sheet degerinden once gelir; Sheet yaniti acik formu bastan cizmez', async () => {
  for (const once of ['detay', 'isler']) {
    const t = kur();
    await t.ac();
    const coz = { detay: () => t.istek.detay[0].coz(detayOlustur({ ada: '99', parsel: '7' })), isler: () => t.istek.isler[0].coz(ISLER) };
    coz[once]();
    await bekle();
    const kaydet = once === 'detay' ? t.B().bolum('kadastro').querySelector('#td-kad-kaydet') : null;
    coz[once === 'detay' ? 'isler' : 'detay']();
    await bekle();
    assert.deepStrictEqual([t.alan('ada'), t.alan('parsel')], ['99', '7'], once);
    if (kaydet) assert.strictEqual(t.B().bolum('kadastro').querySelector('#td-kad-kaydet'), kaydet); // yazilan silinmez
  }
});

test('is listesi alinamazsa form yalniz finanstan dolar, mesaj Isler bolumunde', async () => {
  for (const kayit of [{ ada: '99' }, null]) {
    const t = kur();
    await t.ac();
    t.istek.detay[0].coz(detayOlustur(kayit));
    await bekle();
    t.istek.isler[0].reddet(new Error('İşler alınamadı.'));
    await bekle();
    assert.strictEqual(t.metin('isler'), 'İşler alınamadı.');
    assert.deepStrictEqual([t.formVar(), t.alan('ada'), t.alan('koy')], [true, kayit ? '99' : '', kayit ? '' : 'Köy A']); // kayitli parsel oldugu gibi gosterilir
  }
});

test('finans okunamazsa ya da giris yoksa bugunku mesajlar kalir, is listesi sonra gelince form cizilmez', async () => {
  const hata = kur();
  await hata.ac();
  hata.istek.detay[0].reddet(new Error('Veritabanına ulaşılamadı.'));
  await bekle();
  const giris = kur({ oturum: false });
  await giris.ac();
  for (const [t, mesaj] of [[hata, 'Veritabanına ulaşılamadı.'], [giris, 'veritabanı girişi gerekli']]) {
    t.istek.isler[0].coz(ISLER);
    await bekle();
    ['gecmis', 'yonetim', 'iletisim', 'kadastro'].forEach((b) => assert.ok(t.metin(b).includes(mesaj), b));
    assert.strictEqual(t.metin('isler'), 'Bu tarlada henüz iş emri yok.');
  }
});

test('beklerken yapilan kayittan sonra finans yeniden okunurken form cizilmez; okuma bitince cizilir', async () => {
  const t = kur();
  await t.ac();
  t.istek.detay[0].coz(detayOlustur());
  await bekle();
  t.B().kaydet({ disabled: false }, () => Promise.resolve(), 'Kaydedildi.');
  await bekle();
  assert.strictEqual(t.istek.detay.length, 2);
  t.istek.isler[0].coz(ISLER);
  await bekle();
  assert.strictEqual(t.formVar(), false); // cizilseydi yazilanlar ikinci okumada silinirdi
  t.istek.detay[1].coz(detayOlustur());
  await bekle();
  assert.strictEqual(t.alan('ada'), '12');
});

test('baska tarla acildiysa gec yanitlar onun formuna yazilmaz', async () => {
  const t = kur();
  await t.ac();
  t.istek.detay[0].coz(detayOlustur());
  await bekle();
  await t.ac(BASKA);
  t.istek.isler[0].coz(ISLER);
  await bekle();
  assert.strictEqual(t.formVar(), false);
  t.istek.detay[1].coz(detayOlustur());
  await bekle();
  assert.strictEqual(t.formVar(), false); // kendi Sheet degerini bekler
  t.istek.isler[1].coz({ isler: [], kadastro: { ada: '55', parsel: '6' } });
  await bekle();
  assert.deepStrictEqual([t.alan('ada'), t.alan('koy')], ['55', 'Köy B']);
});

test('ayni tarla kapatilip yeniden acilinca eski acilisin yaniti yeni formu cizmez', async () => {
  const t = kur();
  await t.ac();
  t.ctx.TarlaDetay.kapat();
  await t.ac();
  t.istek.detay[0].coz(detayOlustur({ ada: 'eski' }));
  t.istek.isler[0].coz(ISLER);
  await bekle();
  assert.strictEqual(t.formVar(), false);
  t.istek.detay[1].coz(detayOlustur({ ada: '99' }));
  await bekle();
  assert.strictEqual(t.alan('ada'), '99');
});
