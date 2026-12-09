// Sheet'e dokunan eylemlerin bellekteki sahte bir Sheet ile uctan uca denemesi.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

function sahteSayfa(ad, satirlar) {
  const d = satirlar.map((r) => r.slice());
  const hucre = (r, c) => (d[r] && d[r][c] !== undefined ? d[r][c] : '');
  const yaz = (r, c, v) => { while (d.length <= r) d.push([]); d[r][c] = v; };
  return {
    d,
    getName: () => ad,
    getLastRow: () => d.length,
    getMaxColumns: () => 26,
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
        setFontWeight: () => aralik,
        setBackground: () => aralik
      };
      return aralik;
    }
  };
}

function kur() {
  const sayfalar = {};
  const g = vm.createContext({
    console,
    SpreadsheetApp: {
      flush() {},
      getActiveSpreadsheet: () => ({ getSheetByName: (ad) => sayfalar[ad], getUrl: () => 'url' })
    },
    Session: { getScriptTimeZone: () => 'Europe/Istanbul' },
    Utilities: { formatDate: (d, tz, bicim) => d.toISOString().slice(0, bicim.length > 12 ? 19 : 10) }
  });
  const kok = path.join(__dirname, '..');
  fs.readdirSync(kok).filter((f) => f.endsWith('.gs')).forEach((f) => {
    vm.runInContext(fs.readFileSync(path.join(kok, f), 'utf8'), g, { filename: f });
  });
  const B = JSON.parse(JSON.stringify(g.BASLIKLAR));
  const satir = (sekme, o) => B[sekme].map((k) => (o[k] === undefined ? '' : o[k]));
  // Canli sheet'teki gibi: yeni sutunlarin basliklari henuz yok.
  const sekme = (ad, kayitlar, eksik = 0) => {
    sayfalar[ad] = sahteSayfa(ad, [B[ad].slice(0, B[ad].length - eksik)].concat(kayitlar.map((o) => satir(ad, o))));
  };
  sekme('Tarlalar', [
    { tarla_id: 'T001', ad: 'Dere', alan_da: 10, aktif: 'Evet' },
    { tarla_id: 'T002', ad: 'Tepe', alan_da: 20, aktif: 'Evet' }
  ], 2);
  sekme('Is_Emirleri', [
    { is_id: 'IE-0001', planlanan_tarih: '2026-01-01', tarla: 'Dere', girdi_1: 'Ilac', doz_1: 2, alan_da: 10, durum: 'Yapılacak' },
    { is_id: 'IE-0002', planlanan_tarih: '2026-01-01', tarla: 'Dere', alan_da: 10, durum: 'Tamamlandı' }
  ], 1);
  sekme('Girdiler', [{ girdi_adi: 'Ilac', birim: 'L' }]);
  ['Is_Turleri', 'Kayitlar', 'Konumlar', 'Ayarlar'].forEach((ad) => sekme(ad, []));
  const oku = (ad, i, k) => sayfalar[ad].d[i][B[ad].indexOf(k)];
  const isler = () => JSON.parse(JSON.stringify(g.eylemDurum_({ baslangic: '2000-01-01', bitis: '2999-01-01' }, { rol: 'yonetici', ad: 'Y' }).is_emirleri));
  return { g, B, sayfalar, oku, isler };
}

const KARE = { type: 'Polygon', coordinates: [[[26.6, 40.4], [26.601, 40.4], [26.601, 40.401], [26.6, 40.401], [26.6, 40.4]]] };

test('kodu henuz yazilmamis is emirleri durum yanitinda tarlasini bulur', () => {
  const { isler } = kur();
  assert.deepStrictEqual(isler().map((i) => i.tarla_id), ['T001', 'T001']);
});

test('tarla_duzenle: ad ve sinir degisince is emirleri, toplam ve kayit guncellenir', () => {
  const { g, sayfalar, oku, isler } = kur();
  const y = g.tarlaDuzenleIsle_({ tarla_id: 'T001', ad: 'Yeni Dere', geometri: KARE, istemci_islem_id: 'a1' }, { ad: 'Y' });
  assert.strictEqual(y.ok, true);
  assert.strictEqual(y.guncellenen_is, 1);
  assert.strictEqual(oku('Tarlalar', 1, 'kaynak_ad'), 'Dere');
  assert.strictEqual(sayfalar.Tarlalar.d[0][14], 'kaynak_ad');
  assert.strictEqual(oku('Is_Emirleri', 1, 'tarla'), 'Yeni Dere');
  assert.strictEqual(oku('Is_Emirleri', 2, 'tarla'), 'Yeni Dere');
  assert.strictEqual(oku('Is_Emirleri', 1, 'alan_da'), y.alan_da);
  assert.strictEqual(oku('Is_Emirleri', 2, 'alan_da'), 10);
  assert.ok(String(oku('Is_Emirleri', 1, 'toplam_ozet')).includes('x ' + y.alan_da + ' da'));
  assert.deepStrictEqual(isler().map((i) => i.tarla_id), ['T001', 'T001']);
  assert.strictEqual(sayfalar.Kayitlar.d.length, 2);
});

test('Tarlalar sekmesinde elle ad degisikligi is emirlerini koparmaz', () => {
  const { g, sayfalar, oku, isler } = kur();
  sayfalar.Tarlalar.d[1][1] = 'Elle Ad';
  g.onEdit({ range: sayfalar.Tarlalar.getRange(2, 2), oldValue: 'Dere' });
  assert.strictEqual(oku('Is_Emirleri', 1, 'tarla'), 'Elle Ad');
  assert.strictEqual(oku('Tarlalar', 1, 'kaynak_ad'), 'Dere');
  assert.deepStrictEqual(isler().map((i) => i.tarla_id), ['T001', 'T001']);
});

test('is emrinde tarla degisince kod ve alan yenilenir', () => {
  const { g, B, sayfalar, oku } = kur();
  g.isEmriKodlariniDoldur_();
  const sutun = B.Is_Emirleri.indexOf('tarla') + 1;
  sayfalar.Is_Emirleri.d[1][sutun - 1] = 'Tepe';
  g.onEdit({ range: sayfalar.Is_Emirleri.getRange(2, sutun) });
  assert.strictEqual(oku('Is_Emirleri', 1, 'tarla_id'), 'T002');
  assert.strictEqual(oku('Is_Emirleri', 1, 'alan_da'), 20);
});
