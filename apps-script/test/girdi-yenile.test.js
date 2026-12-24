// Girdiler sekmesi veritabanindan dolar (veri/GirdiYenile.gs): nabizdaki iz, bilinmeyen urunde tek yenileme, gece onarimi.
const test = require('node:test');
const assert = require('node:assert');
const { kur, yazilar, S } = require('./ayna-ortam');

const Y = { rol: 'yonetici', ad: 'Yönetici' };
const d = (x) => JSON.parse(JSON.stringify(x));
const urun = (ad, ek) => Object.assign({ girdi_adi: ad, kategori: 'Gübre', birim: 'kg', doz_bugday: 0, doz_aycicegi: 0, doz_kanola: 0, aktif: 'Evet' }, ek);
const LISTE = [urun('10-10-10', { doz_bugday: 20.5 }), urun('Bor', { kategori: 'Yaprak gübresi', birim: 'L' }), urun('Eski ad', { aktif: 'Hayır' })];
const ESKI = [urun('Üre'), urun('Kireç'), urun('Dap'), urun('Can')];

/** cevap: api.girdi_listesi yaniti (ya da fonksiyon); iz: nabizdaki girdi_ozet. */
function ortam({ cevap = { ok: true, ozet: 'iz-2', satirlar: LISTE }, iz = 'iz-2', satirlar = ESKI } = {}) {
  const o = kur();
  o.sekme('Girdiler', satirlar);
  o.sekme('Is_Turleri', [{ is_turu: 'Gübreleme', girdi_gerekir: 'Evet', kisaltma: 'GÜ' }]);
  const asil = o.g.UrlFetchApp.fetch;
  o.yaniti = { cevap, iz };
  o.g.UrlFetchApp.fetch = (url, sec) => {
    const y = asil(url, sec);
    const ad = url.split('/rpc/')[1];
    if (ad !== 'girdi_listesi' && ad !== 'ayna_nabiz') return y;
    const govde = ad === 'girdi_listesi' ? o.yaniti.cevap : { ok: true, girdi_ozet: o.yaniti.iz };
    return { getResponseCode: () => 200, getContentText: () => JSON.stringify(govde) };
  };
  o.tablo = () => {
    const [baslik, ...r] = o.sayfalar.Girdiler.d;
    return r.filter((x) => x.some((h) => h !== '')).map((x) => Object.fromEntries(baslik.map((k, i) => [k, x[i]])));
  };
  const range = o.sayfalar.Girdiler.getRange;
  o.yazma = 0;
  o.sayfalar.Girdiler.getRange = function (...a) {
    const r = range.apply(this, a), yaz = r.setValues;
    r.setValues = (v) => { o.yazma++; return yaz(v); };
    return r;
  };
  return o;
}
const istek = (o) => yazilar(o, 'girdi_listesi').length;

test('liste sutun sirasina gore yazilir, artan satirlar bosalir, ad metin bicimindedir', () => {
  const o = ortam();
  assert.deepStrictEqual(d(o.g.girdiSheetiYenile_()), { ok: true, degisti: true, ozet: 'iz-2' });
  assert.deepStrictEqual(o.tablo(), LISTE);
  assert.strictEqual(o.sayfalar.Girdiler.bicimler['2:1'], '@', '"10-10-10" tarihe donmesin');
  assert.deepStrictEqual(d(o.g.isSecenekleriOku_()).girdiler.map((x) => x.ad), ['10-10-10', 'Bor']);
});

test('degisiklik yoksa yazilmaz', () => {
  const o = ortam({ satirlar: LISTE });
  assert.deepStrictEqual(d(o.g.girdiSheetiYenile_()), { ok: true, degisti: false, ozet: 'iz-2' });
  assert.strictEqual(o.yazma, 0);
});

test('bozuk ya da bos cevap sekmeyi asla bosaltmaz', () => {
  for (const cevap of [null, { ok: false, hata: 'x' }, { ok: true, ozet: 'a', satirlar: [] }, { ok: true, ozet: 'a' },
    { ok: true, ozet: 'a', satirlar: [urun('A'), urun('')] }, { ok: true, ozet: 'a', satirlar: [urun('A', { birim: '' })] },
    { ok: true, ozet: 'a', satirlar: [urun('A'), null] }]) {
    const o = ortam({ cevap });
    assert.deepStrictEqual(d(o.g.girdiSheetiYenile_()), { ok: false, degisti: false }, JSON.stringify(cevap));
    assert.deepStrictEqual(o.tablo(), ESKI);
  }
});

test('denetci: iz ayniysa istek yok; degisince bir istek, sekme yazilir ve kopyaya gider', () => {
  const o = ortam();
  assert.deepStrictEqual(d(o.g.aynaKontrol()), { ok: true });
  assert.strictEqual(istek(o), 1);
  assert.deepStrictEqual(o.tablo(), LISTE);
  assert.strictEqual(o.ozellik.girdi_ozet, 'iz-2');
  const son = o.cagrilar.at(-1);
  assert.deepStrictEqual([son.ad, son.govde.p_sekme], ['ayna_yaz', 'Girdiler']);
  assert.ok(son.govde.p_satirlar.some((s) => s.anahtar === 'Bor'));
  o.cagrilar.length = 0;
  o.g.aynaKontrol();
  assert.deepStrictEqual(o.cagrilar.map((c) => c.ad), ['ayna_nabiz']);
});

test('denetci: yenileme basarisizsa iz saklanmaz, sonraki calisma yeniden dener', () => {
  const o = ortam({ cevap: { ok: false } });
  assert.deepStrictEqual(d(o.g.aynaKontrol()), { ok: true });
  assert.strictEqual(o.ozellik.girdi_ozet, undefined);
  o.g.aynaKontrol();
  assert.strictEqual(istek(o), 2);
});

test('denetci: kilit mesgulse sessizce atlar; nabizda iz yoksa (eski goc) hic sormaz', () => {
  const o = ortam();
  o.kilit.musait = false;
  o.g.aynaKontrol();
  assert.strictEqual(istek(o), 0);
  assert.strictEqual(o.ozellik.girdi_ozet, undefined);
  const o2 = ortam({ iz: null });
  o2.g.aynaKontrol();
  assert.strictEqual(istek(o2), 0);
});

const yeniIs = (ad) => ({ planlanan_tarih: '2026-12-24', is_turu: 'Gübreleme', girdiler: [{ ad, doz: 2 }], tarla_idler: ['T001'], istemci_islem_id: 'i-' + ad });

test('is_olustur: az once eklenen urun bir yenilemeyle kabul edilir', () => {
  const o = ortam();
  assert.strictEqual(o.g.yaziEylemi_('is_olustur', yeniIs('Bor'), Y).ok, true);
  assert.strictEqual(istek(o), 1);
  assert.strictEqual(o.oku('Is_Emirleri', 3, 'girdi_1'), 'Bor');
});

test('is_olustur: yenilemeden sonra da yoksa reddedilir; bilinen urunde istek yok', () => {
  const o = ortam();
  assert.deepStrictEqual(d(o.g.yaziEylemi_('is_olustur', yeniIs('Yok'), Y)), { ok: false, hata: 'girdi_gecersiz' });
  assert.strictEqual(istek(o), 1);
  const o2 = ortam();
  assert.strictEqual(o2.g.yaziEylemi_('is_olustur', yeniIs('Üre'), Y).ok, true);
  assert.strictEqual(istek(o2), 0);
});

test('is_guncelle: ayni kural; isin kendi eski urunu yenileme istemez', () => {
  const duzelt = (o, ad) => d(o.g.yaziEylemi_('is_guncelle', { is_idler: ['IE-0001'], girdiler: [{ ad, doz: 1 }], istemci_islem_id: 'g-' + ad }, Y));
  const o = ortam();
  assert.strictEqual(duzelt(o, 'Bor').ok, true);
  assert.strictEqual(istek(o), 1);
  assert.strictEqual(duzelt(o, 'Yok').hata, 'girdi_gecersiz');
  assert.strictEqual(istek(o), 2);
  const o2 = ortam();
  o2.sayfalar.Is_Emirleri.d[1][o2.B.Is_Emirleri.indexOf('girdi_1')] = 'Listede olmayan';
  assert.strictEqual(duzelt(o2, 'Listede olmayan').ok, true);
  assert.strictEqual(duzelt(o2, 'Üre').ok, true);
  assert.strictEqual(istek(o2), 0);
});

test('gece calismasi elle degistirilen satiri iz ayni olsa da onarir; mahsul hatasi urunleri engellemez', () => {
  const o = ortam({ satirlar: [urun('Elle yazilan')] });
  o.ozellik.girdi_ozet = 'iz-2';
  o.g.mahsulSheetiYenile_ = () => { throw new Error('mahsul okunamadi'); };
  assert.throws(() => o.g.gunlukMahsulYenile(), /mahsul okunamadi/);
  assert.deepStrictEqual(o.tablo(), LISTE);
});

test('hazir dozu olmayan urun: hucre bos kalir, is 0 dozla degil dozsuz acilir', () => {
  const o = ortam({ cevap: { ok: true, ozet: 'iz-2', satirlar: [urun('Znp', { doz_bugday: null, doz_aycicegi: null, doz_kanola: null })] } });
  o.sayfalar.Tarlalar.d[1][o.B.Tarlalar.indexOf('mahsul')] = 'Buğday';
  const p = Object.assign(yeniIs('Znp'), { girdiler: [{ ad: 'Znp', doz: '' }] });
  assert.strictEqual(o.g.yaziEylemi_('is_olustur', p, Y).ok, true);
  assert.strictEqual(o.oku('Girdiler', 1, 'doz_bugday'), '');
  assert.strictEqual(o.oku('Is_Emirleri', 3, 'doz_1'), '');
});

test('= ya da + ile baslayan ad formul olmaz', () => {
  const o = ortam({ cevap: { ok: true, ozet: 'a', satirlar: [urun('=1+1')] } });
  o.g.girdiSheetiYenile_();
  assert.strictEqual(o.oku('Girdiler', 1, 'girdi_adi'), "'=1+1");
});
