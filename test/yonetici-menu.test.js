// Yoneticinin yan menu satirlari: sira, gruplar, baglantilar.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const KOD = fs.readFileSync(path.join(__dirname, '..', 'web', 'js', 'uygulama', 'yonetici-menu.js'), 'utf8');

function kur(sheetUrl, vt = false) {
  const kayitlar = [];
  const ctx = vm.createContext({ Kabuk: { ekranEkle: (k) => kayitlar.push(k) } });
  vm.runInContext(KOD, ctx);
  const bos = () => {};
  ctx.YoneticiMenu.kaydet({
    ana: { ac: bos, kapat: bos },
    tarlalar: bos,
    cks: bos,
    isler: { ac: bos, kapat: bos },
    soforler: bos,
    makineler: { ac: bos, geri: () => false },
    sheetUrl: () => sheetUrl, listeler: bos, kayitVt: () => vt
  });
  return kayitlar;
}

test('on satir (CKS menude gizli), dogru sira, baslik ve grup', () => {
  const k = kur(null);
  assert.deepStrictEqual(
    k.map((s) => [s.kod, s.baslik, s.grup || null]),
    [
      ['', 'Ana ekran', null],
      ['tarlalar', 'Tarlalarım', null],
      ['cks', 'ÇKS hazırla', null],
      ['isler', 'İşler', null],
      ['soforler', 'Şoförler', 'Ekip ve ekipman'],
      ['makineler', 'Makineler', 'Ekip ve ekipman'],
      ['finans', 'Finans', 'Para'],
      ['hava', 'Hava tahmini', 'Diğer'],
      ['listeler', 'Ayarlar ve listeler', 'Diğer'],
      ['sheet', "Sheet'i aç", 'Diğer']
    ]
  );
  const siralar = k.map((s) => s.sira);
  assert.deepStrictEqual(siralar, siralar.slice().sort((a, b) => a - b));
});

test('Finans ve Hava ayri sayfa, Sheet yeni sekmede', () => {
  const k = kur(null);
  const bul = (kod) => k.find((s) => s.kod === kod);
  assert.strictEqual(bul('finans').href, 'finans.html');
  assert.strictEqual(bul('hava').href, 'hava.html');
  assert.strictEqual(bul('sheet').yeniSekme, true);
});

test('kayit veritabanindayken Ayarlar ve listeler gorunur, Sheet satiri gizlenir', () => {
  const gorunen = (vt) => kur('https://docs.google.com/x', vt).filter((s) => ['listeler', 'sheet'].includes(s.kod) && s.gorunur()).map((s) => s.kod);
  assert.deepStrictEqual([gorunen(false), gorunen(true)], [['sheet'], ['listeler']]);
});

test('Sheet satiri yalniz adres bilinince gorunur', () => {
  assert.strictEqual(kur(null).find((s) => s.kod === 'sheet').gorunur(), false);
  const k = kur('https://docs.google.com/x');
  const sheet = k.find((s) => s.kod === 'sheet');
  assert.strictEqual(sheet.gorunur(), true);
  assert.strictEqual(typeof sheet.href === 'function' ? sheet.href() : sheet.href, 'https://docs.google.com/x');
});

test('ana ekran ve Isler kabugun kutusunu kullanmaz; Makineler geri kancasini tasir', () => {
  const k = kur(null);
  const bul = (kod) => k.find((s) => s.kod === kod);
  assert.strictEqual(bul('').kapKullan, false);
  assert.strictEqual(bul('isler').kapKullan, false);
  assert.strictEqual(typeof bul('makineler').geri, 'function');
});

test('CKS ekrani menude gorunmez, Tarlalarim dugmesiyle acilir', () => {
  const cks = kur(null).find((s) => s.kod === 'cks');
  assert.strictEqual(cks.gorunur(), false);
  assert.strictEqual(typeof cks.ac, 'function');
});
