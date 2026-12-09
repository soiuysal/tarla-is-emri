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
  let maxKolon = 26;
  return {
    d,
    getName: () => ad,
    getLastRow: () => d.length,
    getMaxColumns: () => maxKolon,
    insertColumnsAfter: (sonra, adet) => { maxKolon += adet; },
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
    Utilities: {
      formatDate: (d, tz, bicim) => d.toISOString().slice(0, bicim.length > 12 ? 19 : 10)
    }
  });
  // Tarih, betik baglamindaki Date olmali (instanceof Date).
  g.Utilities.parseDate = vm.runInContext("(function (s) { return new Date(s.replace(' ', 'T') + ':00Z'); })", g);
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
  ], 2);
  sekme('Girdiler', [{ girdi_adi: 'Ilac', birim: 'L', doz_bugday: 3 }, { girdi_adi: 'Eski', birim: 'L', aktif: 'Hayır' }]);
  sekme('Is_Turleri', [{ is_turu: 'İlaçlama', girdi_gerekir: 'Evet' }]);
  ['Kayitlar', 'Konumlar', 'Ayarlar'].forEach((ad) => sekme(ad, []));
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

const istek = (ek) => Object.assign({
  tarla_idler: ['T001', 'T002'], planlanan_tarih: '2030-03-05', is_turu: 'İlaçlama', alt_tur: '=1+1',
  girdiler: [{ ad: 'Ilac', doz: '' }], plan_notu: 'not', istemci_islem_id: 'b1'
}, ek);

test('is_secenekleri: pasif girdi gelmez', () => {
  const { g } = kur();
  const s = JSON.parse(JSON.stringify(g.eylemIsSecenekleri_()));
  assert.deepStrictEqual(s.girdiler.map((x) => x.ad), ['Ilac']);
  assert.deepStrictEqual(s.is_turleri, [{ is_turu: 'İlaçlama', girdi_gerekir: true }]);
});

test('is_olustur: tarla basina bir satir; doz tarlanin mahsulunden; ayni istek ikinci kez acmaz', () => {
  const { g, sayfalar, oku, isler } = kur();
  sayfalar.Tarlalar.d[1][2] = 'Buğday';
  const yazilan = () => sayfalar.Is_Emirleri.d.length - 1;
  const y = g.isOlusturIsle_(istek(), { ad: 'Y' });
  assert.strictEqual(JSON.stringify(y), JSON.stringify({ ok: true, adet: 2 }));
  assert.strictEqual(yazilan(), 4);
  assert.strictEqual(oku('Is_Emirleri', 3, 'is_id'), 'IE-0003');
  assert.strictEqual(oku('Is_Emirleri', 3, 'doz_1'), 3);
  assert.strictEqual(oku('Is_Emirleri', 4, 'doz_1'), '');
  assert.strictEqual(oku('Is_Emirleri', 3, 'toplam_ozet'), 'Ilac 3 L/da x 10 da = 30 L');
  assert.strictEqual(oku('Is_Emirleri', 3, 'alt_tur'), "'=1+1");
  assert.strictEqual(oku('Is_Emirleri', 4, 'tarla_id'), 'T002');
  const yeni = isler().filter((i) => i.is_id === 'IE-0004')[0];
  assert.strictEqual(yeni.planlanan_tarih, '2030-03-05');
  assert.strictEqual(yeni.tarla_id, 'T002');
  assert.strictEqual(g.kayitVarMi_('b1'), true);
});

test('is_olustur: gecersiz istek hic satir yazmaz', () => {
  const { g, sayfalar } = kur();
  const hata = (ek) => g.isOlusturIsle_(istek(ek), { ad: 'Y' }).hata;
  assert.strictEqual(hata({ planlanan_tarih: '2030-02-31' }), 'tarih_gecersiz');
  assert.strictEqual(hata({ is_turu: 'Yok' }), 'is_turu_gecersiz');
  assert.strictEqual(hata({ girdiler: [{ ad: 'Eski' }] }), 'girdi_gecersiz');
  assert.strictEqual(hata({ girdiler: [{ ad: 'Ilac', doz: -1 }] }), 'doz_gecersiz');
  assert.strictEqual(hata({ tarla_idler: [] }), 'tarla_gerekli');
  assert.strictEqual(hata({ tarla_idler: ['T001', 'T999'] }), 'tarla_bulunamadi');
  assert.strictEqual(sayfalar.Is_Emirleri.d.length, 3);
});

test('is_iptal: yalniz baslanmamis is; tumu=1 listesinde iptal gorunur', () => {
  const { g, oku, isler } = kur();
  assert.strictEqual(g.isIptalIsle_({ is_id: 'IE-0002' }, { ad: 'Y' }).hata, 'is_baslamis');
  assert.strictEqual(g.isIptalIsle_({ is_id: 'IE-0001' }, { ad: 'Y' }).ok, true);
  assert.strictEqual(oku('Is_Emirleri', 1, 'durum'), 'İptal');
  const tumu = g.eylemDurum_({ tumu: '1' }, { rol: 'yonetici', ad: 'Y' }).is_emirleri;
  assert.strictEqual(tumu.length, 2);
  assert.strictEqual(isler().length, 2);
});

test('tarih araligi: yoneticide aralikta gorunur, sofor bitis tarihini gormez', () => {
  const { g, B, sayfalar, oku } = kur();
  assert.strictEqual(g.isOlusturIsle_(istek({ bitis_tarihi: '2030-03-04' }), { ad: 'Y' }).hata, 'bitis_gecersiz');
  assert.strictEqual(g.isOlusturIsle_(istek({ bitis_tarihi: '2030-03-12' }), { ad: 'Y' }).ok, true);
  assert.strictEqual(sayfalar.Is_Emirleri.d[0][B.Is_Emirleri.indexOf('bitis_tarihi')], 'bitis_tarihi');
  assert.ok(oku('Is_Emirleri', 3, 'bitis_tarihi'));
  const gunde = (gun) => g.eylemDurum_({ baslangic: gun, bitis: gun }, { rol: 'yonetici', ad: 'Y' }).is_emirleri;
  assert.strictEqual(gunde('2030-03-08').length, 2);
  assert.strictEqual(gunde('2030-03-08')[0].bitis_tarihi, '2030-03-12');
  assert.strictEqual(gunde('2030-03-13').length, 0);
  const sofor = g.eylemDurum_({}, { rol: 'sofor', ad: 'S' }).is_emirleri;
  assert.ok(sofor.every((i) => !('bitis_tarihi' in i)));
});

test('tek gunluk iste bitis tarihi bos kalir', () => {
  const { g, oku } = kur();
  g.isOlusturIsle_(istek({ bitis_tarihi: '2030-03-05' }), { ad: 'Y' });
  assert.strictEqual(oku('Is_Emirleri', 3, 'bitis_tarihi'), '');
});

const Y = { rol: 'yonetici', ad: 'Y' };

test('birlikte acilan isler ayni grupta gorunur; sofore grup gitmez', () => {
  const { g } = kur();
  g.isOlusturIsle_(istek(), Y);
  const tumu = g.eylemDurum_({ tumu: '1' }, Y).is_emirleri;
  const grup = (id) => tumu.filter((i) => i.is_id === id)[0].grup_id;
  assert.strictEqual(grup('IE-0003'), 'b1');
  assert.strictEqual(grup('IE-0004'), 'b1');
  assert.strictEqual(grup('IE-0001'), '');
  assert.ok(g.eylemDurum_({}, { rol: 'sofor', ad: 'S' }).is_emirleri.every((i) => !('grup_id' in i)));
});

test('is_guncelle: yalniz gonderilen alan degisir, bireysel degisiklik korunur', () => {
  const { g, sayfalar, oku } = kur();
  sayfalar.Tarlalar.d[1][2] = 'Buğday';
  g.isOlusturIsle_(istek(), Y);
  // Tek isin notu ayrica degisir.
  assert.strictEqual(g.isGuncelleIsle_({ is_id: 'IE-0004', plan_notu: 'yalniz bu', istemci_islem_id: 'g1' }, Y).adet, 1);
  assert.strictEqual(oku('Is_Emirleri', 3, 'plan_notu'), 'not');
  // Grup tarihi degisince notlar oldugu gibi kalir.
  const y = g.isGuncelleIsle_({ is_idler: ['IE-0003', 'IE-0004'], planlanan_tarih: '2030-04-01', bitis_tarihi: '2030-04-09', istemci_islem_id: 'g2' }, Y);
  assert.strictEqual(JSON.stringify(y), JSON.stringify({ ok: true, adet: 2, atlanan: 0 }));
  assert.strictEqual(oku('Is_Emirleri', 3, 'plan_notu'), 'not');
  assert.strictEqual(oku('Is_Emirleri', 4, 'plan_notu'), 'yalniz bu');
  const isler = g.eylemDurum_({ tumu: '1' }, Y).is_emirleri.filter((i) => i.grup_id === 'b1');
  assert.deepStrictEqual(JSON.parse(JSON.stringify(isler.map((i) => [i.planlanan_tarih, i.bitis_tarihi]))),
    [['2030-04-01', '2030-04-09'], ['2030-04-01', '2030-04-09']]);
});

test('is_guncelle: bos doz isin dozunu korur, yeni girdi mahsulden dolar, toplam yenilenir', () => {
  const { g, sayfalar, oku } = kur();
  sayfalar.Tarlalar.d[1][2] = 'Buğday';
  g.isOlusturIsle_(istek({ girdiler: [] }), Y);
  g.isGuncelleIsle_({ is_idler: ['IE-0003', 'IE-0004'], girdiler: [{ ad: 'Ilac', doz: '' }], istemci_islem_id: 'g3' }, Y);
  assert.strictEqual(oku('Is_Emirleri', 3, 'doz_1'), 3);
  assert.strictEqual(oku('Is_Emirleri', 4, 'doz_1'), '');
  assert.strictEqual(oku('Is_Emirleri', 3, 'toplam_ozet'), 'Ilac 3 L/da x 10 da = 30 L');
  g.isGuncelleIsle_({ is_id: 'IE-0003', girdiler: [{ ad: 'Ilac', doz: 5 }], istemci_islem_id: 'g4' }, Y);
  g.isGuncelleIsle_({ is_idler: ['IE-0003', 'IE-0004'], girdiler: [{ ad: 'Ilac', doz: '' }], istemci_islem_id: 'g5' }, Y);
  assert.strictEqual(oku('Is_Emirleri', 3, 'doz_1'), 5);
});

test('is_guncelle ve toplu iptal baslanan ise dokunmaz; gecersiz istek hic yazmaz', () => {
  const { g, oku } = kur();
  const hata = (p) => g.isGuncelleIsle_(Object.assign({ is_id: 'IE-0001', istemci_islem_id: 'g6' }, p), Y).hata;
  assert.strictEqual(hata({}), 'degisiklik_yok');
  assert.strictEqual(hata({ planlanan_tarih: '' }), 'tarih_gecersiz');
  assert.strictEqual(hata({ bitis_tarihi: '2025-01-01' }), 'bitis_gecersiz');
  assert.strictEqual(hata({ girdiler: [{ ad: 'Yok' }] }), 'girdi_gecersiz');
  assert.strictEqual(hata({ is_id: 'IE-9999', plan_notu: 'x' }), 'is_bulunamadi');
  const y = g.isGuncelleIsle_({ is_idler: ['IE-0001', 'IE-0002'], plan_notu: 'x', istemci_islem_id: 'g7' }, Y);
  assert.strictEqual(JSON.stringify(y), JSON.stringify({ ok: true, adet: 1, atlanan: 1 }));
  assert.strictEqual(oku('Is_Emirleri', 2, 'plan_notu'), '');
  const iptal = g.isIptalIsle_({ is_idler: ['IE-0001', 'IE-0002'], istemci_islem_id: 'g8' }, Y);
  assert.strictEqual(JSON.stringify(iptal), JSON.stringify({ ok: true, adet: 1, atlanan: 1 }));
  assert.strictEqual(oku('Is_Emirleri', 2, 'durum'), 'Tamamlandı');
});

test('basla ve tamamla: cevrimdisi gonderimde dokunulan an kaydedilir, uydurma zaman yok sayilir', () => {
  const { g, oku } = kur();
  const S = { rol: 'sofor', ad: 'Hakkı' };
  const ms = (v) => new Date(v).getTime();
  const saatOnce = Date.now() - 2 * 3600000;
  g.baslaIsle_({ is_id: 'IE-0001', istemci_islem_id: 'z1', istemci_zamani: saatOnce - 3600000 }, S);
  assert.strictEqual(ms(oku('Is_Emirleri', 1, 'baslama_zamani')), saatOnce - 3600000);
  g.tamamlaIsle_({ is_id: 'IE-0001', istemci_islem_id: 'z2', istemci_zamani: saatOnce }, S);
  assert.strictEqual(ms(oku('Is_Emirleri', 1, 'tamamlanma_zamani')), saatOnce);
  // Kayitlar sunucuya ulasma zamanini tutar (geri al suresi buna gore).
  assert.ok(Math.abs(ms(oku('Kayitlar', 2, 'zaman') + 'Z') - Date.now()) < 120000);

  // Gelecek ya da 7 gunden eski zaman: sunucu saati kullanilir.
  for (const [no, zaman] of [['IE-0001', Date.now() + 3600000], ['IE-0001', Date.now() - 8 * 24 * 3600000], ['IE-0001', 'abc']]) {
    g.geriAlIsle_({ is_id: no, istemci_islem_id: 'g' + Math.random() }, { rol: 'yonetici', ad: 'Y' });
    g.tamamlaIsle_({ is_id: no, istemci_islem_id: 'z' + Math.random(), istemci_zamani: zaman }, S);
    assert.ok(Math.abs(ms(oku('Is_Emirleri', 1, 'tamamlanma_zamani')) - Date.now()) < 120000);
  }
});

// ---- Tamamlama havasi (04 bolum 4.9) ----
// Istanbul saatiyle "yyyy-MM-ddTHH:00" (havaSaati_ bicimi).
const istSaat = (ms) => {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Istanbul', year: 'numeric', month: '2-digit',
    day: '2-digit', hour: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(ms)).map((x) => [x.type, x.value]));
  return p.year + '-' + p.month + '-' + p.day + 'T' + p.hour + ':00';
};

function havaKur(yanitFn) {
  const k = kur();
  const istekler = [];
  const loglar = [];
  const eskiBicim = k.g.Utilities.formatDate;
  k.g.Utilities.formatDate = (d, tz, bicim) => (bicim === "yyyy-MM-dd'T'HH:00" ? istSaat(d.getTime()) : eskiBicim(d, tz, bicim));
  k.g.LockService = { getScriptLock: () => ({ tryLock: () => true, releaseLock() {} }) };
  k.g.Logger = { log: (m) => loglar.push(m) };
  k.g.UrlFetchApp = {
    fetch(url) {
      istekler.push(url);
      const y = yanitFn(url);
      return { getResponseCode: () => y.kod, getContentText: () => JSON.stringify(y.govde) };
    }
  };
  return Object.assign(k, { istekler, loglar });
}

const saatlik = (saat) => ({
  hourly: {
    time: ['2000-01-01T00:00', saat], temperature_2m: [0, 18.44], relative_humidity_2m: [0, 61.6], precipitation: [0, 0.04],
    weather_code: [0, 2], wind_speed_10m: [0, 12.6], wind_direction_10m: [0, 316], wind_gusts_10m: [0, 25.2]
  }
});

test('havaSatiri_: saatin degerleri Turkce ve yuvarlanmis; saat yoksa null', () => {
  const { g } = kur();
  const saat = '2026-12-09T15:00';
  assert.deepStrictEqual(JSON.parse(JSON.stringify(g.havaSatiri_(saatlik(saat), saat))),
    ['Parçalı bulutlu', 18.4, 13, 'KB', 25, 0, 62]);
  assert.strictEqual(g.havaSatiri_(saatlik(saat), '2026-12-09T16:00'), null);
  assert.strictEqual(g.havaSatiri_({}, saat), null);
  assert.strictEqual(g.havaKodMetni_(1234), 'Bilinmiyor');
});

test('tamamla: dokunulan saatin havasi Evrese noktasindan alinip yaziliyor; yalniz yonetici goruyor', () => {
  const dokunma = Date.now() - 3 * 3600000; // cevrimdisi: 3 saat once basildi
  const { g, oku, isler, istekler, sayfalar } = havaKur(() => ({ kod: 200, govde: saatlik(istSaat(Math.round(dokunma / 3600000) * 3600000)) }));
  const S = { rol: 'sofor', ad: 'Hakkı' };
  const y = g.yaziEylemi_('tamamla', { is_id: 'IE-0001', istemci_islem_id: 'h1', istemci_zamani: dokunma }, S);
  assert.strictEqual(JSON.stringify(y), '{"ok":true}');
  assert.strictEqual(istekler.length, 1);
  assert.ok(istekler[0].includes('latitude=40.66528&longitude=26.88028'));
  assert.ok(istekler[0].includes('start_date=' + istSaat(Math.round(dokunma / 3600000) * 3600000).slice(0, 10)));
  assert.ok(!/Dere|IE-0001|Hak/.test(istekler[0]));
  assert.strictEqual(oku('Is_Emirleri', 1, 'hava_durumu'), 'Parçalı bulutlu');
  assert.strictEqual(oku('Is_Emirleri', 1, 'hava_ruzgar_kmh'), 13);
  assert.strictEqual(oku('Is_Emirleri', 1, 'hava_nem_yuzde'), 62);
  assert.strictEqual(sayfalar.Is_Emirleri.d[0][g.BASLIKLAR.Is_Emirleri.indexOf('hava_nem_yuzde')], 'hava_nem_yuzde');
  assert.deepStrictEqual(isler()[0].hava, { durum: 'Parçalı bulutlu', sicaklik_c: 18.4, ruzgar_kmh: 13, ruzgar_yonu: 'KB',
    hamle_kmh: 25, yagis_mm: 0, nem_yuzde: 62 });
  assert.strictEqual(isler()[1].hava, null);
  const sofor = JSON.parse(JSON.stringify(g.eylemDurum_({}, S).is_emirleri));
  assert.ok(sofor.length > 0 && sofor.every((i) => !('hava' in i)));

  // Ayni istek tekrar gelirse ya da is zaten tamamsa hava yeniden alinmaz.
  g.yaziEylemi_('tamamla', { is_id: 'IE-0001', istemci_islem_id: 'h1' }, S);
  g.yaziEylemi_('tamamla', { is_id: 'IE-0001', istemci_islem_id: 'h2' }, S);
  assert.strictEqual(istekler.length, 1);

  // Geri al havayi siler.
  assert.strictEqual(JSON.stringify(g.yaziEylemi_('geri_al', { is_id: 'IE-0001', istemci_islem_id: 'h3' }, { rol: 'yonetici', ad: 'Y' })), '{"ok":true}');
  assert.strictEqual(oku('Is_Emirleri', 1, 'hava_durumu'), '');
  assert.strictEqual(oku('Is_Emirleri', 1, 'hava_sicaklik_c'), '');
});

test('tamamla: Open-Meteo hatasi tamamlamayi bozmaz, hava bos kalir', () => {
  for (const yanit of [{ kod: 500, govde: {} }, { kod: 200, govde: { hourly: { time: [] } } }]) {
    const { g, oku, loglar } = havaKur(() => yanit);
    const y = g.yaziEylemi_('tamamla', { is_id: 'IE-0001', istemci_islem_id: 'e1' }, { rol: 'sofor', ad: 'Hakkı' });
    assert.strictEqual(y.ok, true);
    assert.strictEqual(oku('Is_Emirleri', 1, 'durum'), 'Tamamlandı');
    assert.ok(!oku('Is_Emirleri', 1, 'hava_durumu'));
    assert.strictEqual(loglar.length, 1);
  }
});
