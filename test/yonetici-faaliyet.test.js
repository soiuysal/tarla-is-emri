// Faaliyetler sekmesinin saf yardimcilari. Calistirma: node --test "test/*.test.js"
const test = require('node:test');
const assert = require('node:assert');
const YF = require('../web/js/isler/yonetici-faaliyet.js');

const isler = [
  { is_id: '1', tarla_id: 'T1', is_turu: 'Gübreleme', durum: 'Yapılacak' },
  { is_id: '2', tarla_id: 'T2', is_turu: 'Gübreleme', durum: 'Başlandı' },
  { is_id: '3', tarla_id: 'T3', is_turu: 'Gübreleme', durum: 'Tamamlandı' },
  { is_id: '4', tarla_id: 'T4', is_turu: 'İlaçlama', durum: 'Yapılacak' },
  { is_id: '5', tarla_id: 'T5', is_turu: 'İlaçlama', durum: 'Yarım kaldı' }
];

function idler(liste) { return liste.map((i) => i.is_id); }

test('filtrele: plan grubu sadece Yapılacak', () => {
  assert.deepStrictEqual(idler(YF.filtrele(isler, 'plan', '')), ['1', '4']);
});

test('filtrele: devam grubu Başlandı ve Yarım kaldı', () => {
  assert.deepStrictEqual(idler(YF.filtrele(isler, 'devam', '')), ['2', '5']);
});

test('filtrele: is turu suzer', () => {
  assert.deepStrictEqual(idler(YF.filtrele(isler, 'plan', 'Gübreleme')), ['1']);
});

test('odakBul: tek is', () => {
  assert.deepStrictEqual(YF.odakBul([{ is_id: 'a', tarla_id: 'T1' }], 'T1'), { isId: 'a', grupId: null });
});

test('odakBul: ilk eslesen', () => {
  const l = [{ is_id: 'a', tarla_id: 'T1' }, { is_id: 'b', tarla_id: 'T1' }];
  assert.deepStrictEqual(YF.odakBul(l, 'T1'), { isId: 'a', grupId: null });
});

test('odakBul: grup en az iki uyeli', () => {
  const l = [{ is_id: 'a', tarla_id: 'T1', grup_id: 'g1' }, { is_id: 'b', tarla_id: 'T2', grup_id: 'g1' }];
  assert.deepStrictEqual(YF.odakBul(l, 'T1'), { isId: 'a', grupId: 'g1' });
});

test('odakBul: listede tek kalan grup uyesi grup sayilmaz', () => {
  const l = [{ is_id: 'a', tarla_id: 'T1', grup_id: 'g1' }, { is_id: 'b', tarla_id: 'T2' }];
  assert.deepStrictEqual(YF.odakBul(l, 'T1'), { isId: 'a', grupId: null });
});

test('odakBul: tarlada is yok', () => {
  assert.strictEqual(YF.odakBul([{ is_id: 'a', tarla_id: 'T1' }], 'T9'), null);
});

test('tarihAraligi: Bugün, Yarın, Bu hafta (Pazartesi–Pazar), seçilen gün; Tümü süzmez', () => {
  const bugun = '2026-12-11'; // Cuma
  const ara = (a, s) => { const r = YF.tarihAraligi(a, bugun, s); return r && [r.baslangic, r.bitis, r.etiket]; };
  assert.deepStrictEqual(ara('bugun'), ['2026-12-11', '2026-12-11', 'Bugün']);
  assert.deepStrictEqual(ara('yarin'), ['2026-12-12', '2026-12-12', 'Yarın']);
  assert.deepStrictEqual(ara('hafta'), ['2026-12-07', '2026-12-13', 'Bu hafta']);
  assert.deepStrictEqual(ara('sec', '2026-12-20'), ['2026-12-20', '2026-12-20', '20.12.2026']);
  assert.deepStrictEqual(ara('sec', ''), ['2026-12-11', '2026-12-11', '11.12.2026']);
  assert.deepStrictEqual(ara('ay'), ['2026-12-01', '2026-12-31', 'Bu ay']);
  assert.deepStrictEqual(YF.tarihAraligi('ay', '2026-02-10').bitis, '2026-02-28');
  assert.strictEqual(ara('tumu'), null);
});

test('tarihAraligi: Tarih seç iki gun arasi; ters girilirse duzeltilir', () => {
  const ara = (bas, son) => { const r = YF.tarihAraligi('sec', '2026-12-11', bas, son); return [r.baslangic, r.bitis, r.etiket]; };
  assert.deepStrictEqual(ara('2026-12-01', '2026-12-20'), ['2026-12-01', '2026-12-20', '01.12.2026 – 20.12.2026']);
  assert.deepStrictEqual(ara('2026-12-20', '2026-12-01'), ['2026-12-01', '2026-12-20', '01.12.2026 – 20.12.2026']);
  assert.deepStrictEqual(ara('2026-12-05', ''), ['2026-12-05', '2026-12-05', '05.12.2026']);
});

test('tarihteMi: aralikli is her gununde gorunur, tarihsiz is yalniz Tümü’nde', () => {
  const r = YF.tarihAraligi('bugun', '2026-12-11');
  assert.ok(YF.tarihteMi({ planlanan_tarih: '2026-12-09', bitis_tarihi: '2026-12-12' }, r));
  assert.ok(!YF.tarihteMi({ planlanan_tarih: '2026-12-12' }, r));
  assert.ok(!YF.tarihteMi({ planlanan_tarih: '' }, r));
  assert.ok(YF.tarihteMi({ planlanan_tarih: '' }, null));
});

test('filtrele: Hepsi grubu iptal disindaki butun durumlar', () => {
  assert.deepStrictEqual(idler(YF.filtrele(isler.concat({ is_id: '6', durum: 'İptal' }), 'hepsi', '')), ['1', '2', '3', '4', '5']);
});

test('yonetici ana ekran haritasi: tarih suzgeci ve is rengi yok, mahsul lejanti var', () => {
  const fs = require('node:fs'), path = require('node:path');
  const oku = (f) => fs.readFileSync(path.join(__dirname, '..', 'web', f), 'utf8');
  const html = oku('index.html'), app = oku('js/uygulama/yonetici-ana.js');
  // Sekme cubugu kalkti: harita ana ekrandir, digerleri yan menuden acilir (spec 2026-12-11-uygulama-kabugu).
  assert.ok(!html.includes('data-y-sekme') && html.includes('id="yonetici-harita"'));
  assert.ok(!html.includes('yonetici-tarih') && !html.includes('yonetici-ozet-satir'));
  assert.ok(html.includes('id="yonetici-lejant"'));
  assert.ok(app.includes('HaritaYonetici.ciz(hal.tarlalar, {}, yoneticiTarlaTiklandi)'));
  assert.match(oku('js/tarlalar/harita.js'), /MAHSUL_SIRA = \[[^\]]*'Arpa'/);
});

const FS = require('../web/js/isler/filtre-secici.js');

test('filtrele: secim nesnesi ile is turu', () => {
  const sec = Object.assign(FS.bos(), { tur: ['Gübreleme'] });
  assert.deepStrictEqual(idler(YF.filtrele(isler, 'plan', sec)), ['1']);
});

test('filtrele: eski metin argumani hala calisir', () => {
  assert.deepStrictEqual(idler(YF.filtrele(isler, 'plan', 'Gübreleme')), ['1']);
});

test('filtrele: birden fazla is turu, devam grubu', () => {
  const sec = Object.assign(FS.bos(), { tur: ['Gübreleme', 'İlaçlama'] });
  assert.deepStrictEqual(idler(YF.filtrele(isler, 'devam', sec)), ['2', '5']);
});
