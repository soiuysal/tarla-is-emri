// Bellekteki sahte Sheet ve Apps Script ortami (uctan uca testler icin).
const fs = require('fs');
const path = require('path');
const vm = require('vm');

function sahteSayfa(ad, satirlar, siki = false) {
  const d = satirlar.map((r) => r.slice());
  const hucre = (r, c) => (d[r] && d[r][c] !== undefined ? d[r][c] : '');
  const yaz = (r, c, v) => { while (d.length <= r) d.push([]); d[r][c] = v; };
  let maxKolon = 26, maxSatir = Math.max(1000, d.length);
  const bicimler = {}; // 'satir:sutun' -> sayi bicimi (1 tabanli)
  return {
    d,
    bicimler,
    getName: () => ad,
    setFrozenRows() {},
    getLastRow: () => d.length,
    getMaxColumns: () => maxKolon,
    insertColumnsAfter: (sonra, adet) => { maxKolon += adet; },
    getMaxRows: () => maxSatir,
    insertRowsAfter: (sonra, adet) => { maxSatir += adet; },
    satirSiniri: (n) => { maxSatir = n; },
    appendRow: (r) => { d.push(r.slice()); maxSatir = Math.max(maxSatir, d.length); },
    deleteRow: (no) => { d.splice(no - 1, 1); },
    getRange(satir, sutun, ns = 1, nc = 1) {
      // siki: canli Sheet gibi sayfa genisligi disindaki aralik hata verir.
      if (siki && sutun + nc - 1 > maxKolon) throw new Error('aralik sayfanin disinda');
      if (satir + ns - 1 > Math.max(maxSatir, d.length)) throw new Error('aralik sayfanin disinda');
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
        // Canlidaki gibi: bosaltilan son satirlar getLastRow'dan duser.
        clearContent() {
          for (let i = 0; i < ns; i++) for (let j = 0; j < nc; j++) if (d[satir - 1 + i]) d[satir - 1 + i][sutun - 1 + j] = '';
          while (d.length && d[d.length - 1].every((x) => x === '' || x === undefined)) d.pop();
          return aralik;
        },
        clearDataValidations: () => aralik,
        setFontWeight: () => aralik,
        setBackground: () => aralik,
        setNumberFormat(b) {
          for (let i = 0; i < ns; i++) for (let j = 0; j < nc; j++) bicimler[(satir + i) + ':' + (sutun + j)] = b;
          return aralik;
        }
      };
      return aralik;
    }
  };
}

// Butun .gs dosyalarini (kapi klasorleri dahil, test/ ve node_modules/ haric)
// yol sirasiyla sahte servislerle yukler; secenek.sira === 'ters' ise tersten.
// Sekmeleri cagiran test kurar.
function gsDosyalari(kok) {
  return fs.readdirSync(kok, { recursive: true })
    .map((f) => f.split(path.sep).join('/'))
    .filter((f) => f.endsWith('.gs') && !/^(test|node_modules)\//.test(f))
    .sort();
}

function ortamKur(secenek = {}) {
  const sayfalar = {};
  const olaylar = [];
  // beklerken: kilit alinmadan hemen once baska bir yazanin yaptigi is.
  const kilit = {
    musait: true,
    beklerken: null,
    tryLock() { if (this.beklerken) this.beklerken(); if (this.musait) olaylar.push('kilit'); return this.musait; },
    releaseLock() { olaylar.push('birak'); }
  };
  const g = vm.createContext({
    console,
    LockService: { getScriptLock: () => kilit },
    SpreadsheetApp: {
      flush() { olaylar.push('flush'); },
      getActiveSpreadsheet: () => ({
        getSheetByName: (ad) => sayfalar[ad],
        insertSheet: (ad) => (sayfalar[ad] = sahteSayfa(ad, [])),
        getUrl: () => 'url',
        getSpreadsheetTimeZone: () => 'Europe/Istanbul',
        toast() {}
      })
    },
    Session: { getScriptTimeZone: () => 'Europe/Istanbul' },
    // Bos ozellikler; deger isteyen test kendi sahtesini koyar.
    PropertiesService: { getScriptProperties: () => ({ getProperty: () => null, getProperties: () => ({}), setProperty() {}, deleteProperty() {} }) },
    Utilities: {
      formatDate: (d, tz, bicim) => d.toISOString().slice(0, bicim.length > 12 ? 19 : 10)
    }
  });
  // Tarih, betik baglamindaki Date olmali (instanceof Date).
  g.Utilities.parseDate = vm.runInContext("(function (s) { return new Date(s.replace(' ', 'T') + ':00Z'); })", g);
  const kok = path.join(__dirname, '..');
  const dosyalar = gsDosyalari(kok);
  if (secenek.sira === 'ters') dosyalar.reverse();
  dosyalar.forEach((f) => {
    vm.runInContext(fs.readFileSync(path.join(kok, f), 'utf8'), g, { filename: f });
  });
  const B = JSON.parse(JSON.stringify(g.BASLIKLAR));
  const satir = (sekmeAdi, o) => B[sekmeAdi].map((k) => (o[k] === undefined ? '' : o[k]));
  // eksik: canli sheet'teki gibi son sutunlarin basliklari henuz yok.
  const sekme = (ad, kayitlar, eksik = 0) => {
    sayfalar[ad] = sahteSayfa(ad, [B[ad].slice(0, B[ad].length - eksik)].concat(kayitlar.map((o) => satir(ad, o))));
  };
  const oku = (ad, i, k) => sayfalar[ad].d[i][B[ad].indexOf(k)];
  return { g, B, sayfalar, sekme, oku, kilit, olaylar, dosyalar };
}

module.exports = { sahteSayfa, ortamKur, gsDosyalari };
